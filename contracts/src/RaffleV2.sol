// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {VRFConsumerBaseV2Plus} from "@chainlink/contracts/src/v0.8/vrf/dev/VRFConsumerBaseV2Plus.sol";
import {VRFV2PlusClient} from "@chainlink/contracts/src/v0.8/vrf/dev/libraries/VRFV2PlusClient.sol";

/**
 * @title RaffleV2
 * @author theWeb3Ghost
 * @notice Production raffle for the PotLuck platform.
 *         Extends the classic raffle with:
 *         1. Platform fee (rake) taken from the pot on every draw
 *         2. Pull-payment fallback so a failing winner transfer can never
 *            brick the round (the pot is claimable instead of stuck)
 *         3. Owner-only emergency pause and fee-wallet rotation
 * @dev Deployed by RaffleFactory. Winner selection stays provably fair
 *      through Chainlink VRF v2+.
 */
contract RaffleV2 is VRFConsumerBaseV2Plus {
    /* ========== Errors ========== */
    error Raffle_NotEnoughEth(uint256 required, uint256 provided);
    error Raffle_NotOpen();
    error Raffle_UpkeepNotNeeded(uint256 balance, uint256 numPlayers, uint256 state);
    error Raffle_OnlyVRF();
    error Raffle_Paused();
    error Raffle_NoPendingPrize();
    error Raffle_TransferFailed(address recipient, uint256 amount);
    error Raffle_InvalidFeeBps();

    /* ========== Types ========== */
    enum RaffleState {
        OPEN,
        CALCULATING
    }

    /* ========== Constants ========== */
    uint16 private constant REQUEST_CONFIRMATIONS = 3;
    uint32 private constant NUM_WORDS = 1;
    // 10_000 basis points = 100 percent. Fees are capped at 20 percent.
    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant MAX_FEE_BPS = 2_000;

    /* ========== Immutable Constructor Args ========== */
    uint256 public immutable i_entryFee;
    uint256 public immutable i_interval;
    bytes32 public immutable i_keyHash;
    uint256 public immutable i_subscriptionId;
    uint32 public immutable i_callbackGasLimit;
    address public immutable i_factory;

    /* ========== Mutable State ========== */
    uint256 private s_lastTimestamp;
    address payable[] private s_players;
    address public s_lastWinner;
    RaffleState private s_raffleState;

    // Fee configuration (set by factory, rotatable by platform owner)
    address public feeWallet;
    uint256 public feeBps;

    // Pull-payment bookkeeping: if the winner cannot receive the pot
    // directly, the amount is parked here and claimable by them.
    mapping(address => uint256) public pendingPrize;
    uint256 public totalPendingPrizes;

    bool public paused;

    /* ========== Events ========== */
    event RaffleEntered(address indexed player, uint256 amount);
    event WinnerSelected(address indexed winner, uint256 amount, uint256 requestId);
    event FeePaid(address indexed feeWallet, uint256 amount);
    event PrizeClaimed(address indexed claimant, uint256 amount);
    event Paused(bool status);
    event FeeConfigUpdated(address feeWallet, uint256 feeBps);

    /* ========== Constructor ========== */
    constructor(
        uint256 entryFee,
        uint256 interval,
        address vrfCoordinator,
        bytes32 keyHash,
        uint256 subscriptionId,
        uint32 callbackGasLimit,
        address _feeWallet,
        uint256 _feeBps,
        address _factory
    ) VRFConsumerBaseV2Plus(vrfCoordinator) {
        i_entryFee = entryFee;
        i_interval = interval;
        s_lastTimestamp = block.timestamp;
        i_keyHash = keyHash;
        i_subscriptionId = subscriptionId;
        i_callbackGasLimit = callbackGasLimit;
        i_factory = _factory;
        feeWallet = _feeWallet;
        feeBps = _feeBps;
        s_raffleState = RaffleState.OPEN;
    }

    /* ========== Modifiers ========== */
    modifier whenNotPaused() {
        if (paused) revert Raffle_Paused();
        _;
    }

    /* ========== Core Functions ========== */

    /**
     * @notice Enter the raffle by paying the entry fee.
     */
    function enterRaffle() external payable whenNotPaused {
        if (msg.value < i_entryFee) {
            revert Raffle_NotEnoughEth(i_entryFee, msg.value);
        }
        if (s_raffleState != RaffleState.OPEN) {
            revert Raffle_NotOpen();
        }
        s_players.push(payable(msg.sender));
        emit RaffleEntered(msg.sender, msg.value);
    }

    /**
     * @notice Automation-check function: determines if a winner should be picked.
     */
    function checkUpKeep(
        bytes memory /* checkData */
    )
        public
        view
        returns (
            bool upkeepNeeded,
            bytes memory /* performData */
        )
    {
        bool isOpen = (s_raffleState == RaffleState.OPEN);
        bool timePassed = ((block.timestamp - s_lastTimestamp) >= i_interval);
        bool hasPlayers = (s_players.length > 0);
        bool hasBalance = (address(this).balance > totalPendingPrizes);
        upkeepNeeded = (isOpen && timePassed && hasPlayers && hasBalance);
        return (upkeepNeeded, "0x0");
    }

    /**
     * @notice Automation function: triggers VRF random winner selection.
     */
    function performUpkeep(
        bytes memory /* performData */
    )
        external
        whenNotPaused
    {
        (bool upkeepNeeded,) = checkUpKeep("");
        if (!upkeepNeeded) {
            revert Raffle_UpkeepNotNeeded(address(this).balance, s_players.length, uint256(s_raffleState));
        }

        s_raffleState = RaffleState.CALCULATING;
        s_lastTimestamp = block.timestamp;

        VRFV2PlusClient.RandomWordsRequest memory request = VRFV2PlusClient.RandomWordsRequest({
            keyHash: i_keyHash,
            subId: i_subscriptionId,
            requestConfirmations: REQUEST_CONFIRMATIONS,
            callbackGasLimit: i_callbackGasLimit,
            numWords: NUM_WORDS,
            extraArgs: VRFV2PlusClient._argsToBytes(VRFV2PlusClient.ExtraArgsV1({nativePayment: false}))
        });

        s_vrfCoordinator.requestRandomWords(request);
    }

    /**
     * @notice VRF callback: takes the platform fee from the pot, selects the
     *         winner and pays them. If the winner cannot receive ETH, the
     *         prize is parked in pendingPrize for a pull-based claim, so a
     *         hostile winner contract can never block the round.
     */
    function fulfillRandomWords(uint256 requestId, uint256[] calldata randomWords) internal virtual override {
        // Guard: only the VRF coordinator can drive this state machine.
        // VRFConsumerBaseV2Plus already enforces msg.sender == coordinator.

        uint256 indexOfWinner = randomWords[0] % s_players.length;
        address payable winner = s_players[indexOfWinner];

        s_lastWinner = winner;
        s_raffleState = RaffleState.OPEN;
        s_players = new address payable[](0);
        s_lastTimestamp = block.timestamp;

        // - Split the pot: platform fee first, remainder to the winner -
        uint256 pot = address(this).balance - totalPendingPrizes;
        uint256 fee = (pot * feeBps) / BPS_DENOMINATOR;
        uint256 prize = pot - fee;

        if (fee > 0 && feeWallet != address(0)) {
            (bool feeOk,) = feeWallet.call{value: fee}("");
            if (!feeOk) {
                // Never let a fee hiccup break a draw: park it and retry later.
                pendingPrize[feeWallet] += fee;
                totalPendingPrizes += fee;
            }
            emit FeePaid(feeWallet, fee);
        }

        (bool success,) = winner.call{value: prize}("");
        if (!success) {
            // Pull-payment fallback: winner claims at their leisure.
            pendingPrize[winner] += prize;
            totalPendingPrizes += prize;
        }

        emit WinnerSelected(winner, prize, requestId);
    }

    /**
     * @notice Claim a prize that could not be pushed automatically.
     */
    function claimPendingPrize() external {
        uint256 amount = pendingPrize[msg.sender];
        if (amount == 0) revert Raffle_NoPendingPrize();

        pendingPrize[msg.sender] = 0;
        totalPendingPrizes -= amount;

        (bool success,) = msg.sender.call{value: amount}("");
        if (!success) {
            pendingPrize[msg.sender] = amount;
            totalPendingPrizes += amount;
            revert Raffle_TransferFailed(msg.sender, amount);
        }
        emit PrizeClaimed(msg.sender, amount);
    }

    /* ========== Platform owner controls (factory owner) ========== */

    function setPaused(bool _paused) external {
        if (msg.sender != i_factory) revert Raffle_OnlyVRF();
        paused = _paused;
        emit Paused(_paused);
    }

    function setFeeConfig(address _feeWallet, uint256 _feeBps) external {
        if (msg.sender != i_factory) revert Raffle_OnlyVRF();
        if (_feeBps > MAX_FEE_BPS) revert Raffle_InvalidFeeBps();
        feeWallet = _feeWallet;
        feeBps = _feeBps;
        emit FeeConfigUpdated(_feeWallet, _feeBps);
    }

    /* ========== View / Getters ========== */

    function getEntryFee() external view returns (uint256) {
        return i_entryFee;
    }

    function getPlayers() external view returns (address payable[] memory) {
        return s_players;
    }

    function getRaffleState() external view returns (RaffleState) {
        return s_raffleState;
    }

    function getNumberOfPlayers() external view returns (uint256) {
        return s_players.length;
    }

    function getPotBalance() external view returns (uint256) {
        return address(this).balance - totalPendingPrizes;
    }
}
