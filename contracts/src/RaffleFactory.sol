// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {RaffleV2} from "./RaffleV2.sol";

/**
 * @title RaffleFactory
 * @author theWeb3Ghost
 * @notice Deploys one RaffleV2 per game and centralizes platform controls.
 *         Each restaurant, hotel, betting shop or friend group gets its own
 *         isolated raffle contract, while the platform keeps a single point
 *         of control for fees, pause and VRF configuration.
 * @dev The factory owner is the PotLuck admin (platform treasury).
 */
contract RaffleFactory {
    /* ========== Errors ========== */
    error Factory_OnlyOwner();
    error Factory_EmptyList();
    error Factory_InvalidAddress();
    error Factory_InvalidFeeBps();

    /* ========== Types ========== */
    struct RaffleParams {
        uint256 entryFee;
        uint256 interval;
        uint32 callbackGasLimit;
    }

    /* ========== Immutable ========== */
    uint256 public immutable i_subscriptionId;
    bytes32 public immutable i_keyHash;
    address public immutable i_vrfCoordinator;

    /* ========== Mutable ========== */
    address public owner;
    address public feeWallet;
    uint256 public defaultFeeBps;

    address[] public raffles;
    mapping(address => bool) public isRaffle;
    mapping(address => bool) public authorizedDeployers; // venue operator wallets

    /* ========== Events ========== */
    event RaffleCreated(address indexed raffle, address indexed deployer, uint256 entryFee, uint256 interval);
    event OwnerTransferred(address indexed previousOwner, address indexed newOwner);
    event FeeConfigUpdated(address indexed feeWallet, uint256 feeBps);
    event DeployerSet(address indexed deployer, bool authorized);

    /* ========== Modifiers ========== */
    modifier onlyOwner() {
        if (msg.sender != owner) revert Factory_OnlyOwner();
        _;
    }

    constructor(
        address _vrfCoordinator,
        bytes32 _keyHash,
        uint256 _subscriptionId,
        address _feeWallet,
        uint256 _feeBps
    ) {
        i_vrfCoordinator = _vrfCoordinator;
        i_keyHash = _keyHash;
        i_subscriptionId = _subscriptionId;
        owner = msg.sender;
        feeWallet = _feeWallet;
        defaultFeeBps = _feeBps;
    }

    /**
     * @notice Deploy a raffle for a game. Open to authorized deployers
     *         (venue operator wallets registered by the platform) and to
     *         the owner.
     */
    function createRaffle(RaffleParams calldata params) external returns (address raffleAddress) {
        if (msg.sender != owner && !authorizedDeployers[msg.sender]) revert Factory_OnlyOwner();

        raffleAddress = address(
            new RaffleV2(
                params.entryFee,
                params.interval,
                i_vrfCoordinator,
                i_keyHash,
                i_subscriptionId,
                params.callbackGasLimit,
                feeWallet,
                defaultFeeBps,
                address(this)
            )
        );

        raffles.push(raffleAddress);
        isRaffle[raffleAddress] = true;
        emit RaffleCreated(raffleAddress, msg.sender, params.entryFee, params.interval);
    }

    /* ========== Platform admin ========== */

    function setAuthorizedDeployer(address deployer, bool authorized) external onlyOwner {
        if (deployer == address(0)) revert Factory_InvalidAddress();
        authorizedDeployers[deployer] = authorized;
        emit DeployerSet(deployer, authorized);
    }

    function setFeeConfig(address _feeWallet, uint256 _feeBps) external onlyOwner {
        if (_feeWallet == address(0)) revert Factory_InvalidAddress();
        if (_feeBps > 2_000) revert Factory_InvalidFeeBps();
        feeWallet = _feeWallet;
        defaultFeeBps = _feeBps;
        emit FeeConfigUpdated(_feeWallet, _feeBps);
    }

    function pauseRaffle(address raffle, bool status) external onlyOwner {
        if (!isRaffle[raffle]) revert Factory_InvalidAddress();
        RaffleV2(raffle).setPaused(status);
    }

    function updateRaffleFees(address raffle, address _feeWallet, uint256 _feeBps) external onlyOwner {
        if (!isRaffle[raffle]) revert Factory_InvalidAddress();
        RaffleV2(raffle).setFeeConfig(_feeWallet, _feeBps);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert Factory_InvalidAddress();
        address previous = owner;
        owner = newOwner;
        emit OwnerTransferred(previous, newOwner);
    }

    /* ========== Views ========== */

    function getRaffleCount() external view returns (uint256) {
        return raffles.length;
    }

    function getRaffles(uint256 offset, uint256 limit) external view returns (address[] memory) {
        uint256 total = raffles.length;
        if (offset >= total) {
            return new address[](0);
        }
        uint256 end = offset + limit;
        if (end > total) end = total;
        address[] memory page = new address[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            page[i - offset] = raffles[i];
        }
        return page;
    }
}
