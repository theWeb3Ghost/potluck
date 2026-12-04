// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {RaffleV2} from "../src/RaffleV2.sol";
import {RaffleFactory} from "../src/RaffleFactory.sol";
import {
    VRFCoordinatorV2_5Mock
} from "lib/chainlink-brownie-contracts/contracts/src/v0.8/vrf/mocks/VRFCoordinatorV2_5Mock.sol";

/// @notice Player that can toggle whether it accepts ETH, used to prove the
///         pull-payment fallback works for hostile winners.
contract Claimer {
    RaffleV2 public immutable raffle;
    bool public accept = false;

    constructor(RaffleV2 _raffle) {
        raffle = _raffle;
    }

    function enter() external {
        raffle.enterRaffle{value: 0.1 ether}();
    }

    function setAccept(bool _accept) external {
        accept = _accept;
    }

    function claim() external {
        raffle.claimPendingPrize();
    }

    receive() external payable {
        require(accept, "rejecting");
    }
}

contract RaffleV2Test is Test {
    VRFCoordinatorV2_5Mock internal vrfCoordinator;
    RaffleFactory internal factory;
    RaffleV2 internal raffle;

    uint256 internal constant ENTRY_FEE = 0.1 ether;
    uint256 internal constant INTERVAL = 1 days;
    bytes32 internal constant KEY_HASH = bytes32(uint256(1));
    uint256 internal s_subscriptionId;
    uint32 internal constant CALLBACK_GAS_LIMIT = 200_000;
    uint256 internal constant FEE_BPS = 500; // 5 percent
    uint256 internal constant BPS_DENOM = 10_000;

    address internal constant PLAYER1 = address(100);
    address internal constant PLAYER2 = address(200);
    address internal constant PLAYER3 = address(300);
    address internal constant FEE_WALLET = address(999);
    address internal constant PLATFORM_OWNER = address(1234);

    function setUp() public {
        vrfCoordinator = new VRFCoordinatorV2_5Mock(0, 1, 1e18);
        s_subscriptionId = vrfCoordinator.createSubscription();
        vrfCoordinator.fundSubscription(s_subscriptionId, 10 ether);

        vm.startPrank(PLATFORM_OWNER);
        factory = new RaffleFactory(address(vrfCoordinator), KEY_HASH, s_subscriptionId, FEE_WALLET, FEE_BPS);
        vm.stopPrank();

        raffle = RaffleV2(
            factory.createRaffle(
                RaffleFactory.RaffleParams({entryFee: ENTRY_FEE, interval: INTERVAL, callbackGasLimit: CALLBACK_GAS_LIMIT})
            )
        );
        vrfCoordinator.addConsumer(s_subscriptionId, address(raffle));

        vm.deal(PLAYER1, 1 ether);
        vm.deal(PLAYER2, 1 ether);
        vm.deal(PLAYER3, 1 ether);
    }

    function test_FactoryOwnership() public view {
        assertEq(factory.owner(), PLATFORM_OWNER);
        assertEq(factory.feeWallet(), FEE_WALLET);
        assertEq(factory.defaultFeeBps(), FEE_BPS);
    }

    function test_EnterAndPot() public {
        vm.prank(PLAYER1);
        raffle.enterRaffle{value: ENTRY_FEE}();
        vm.prank(PLAYER2);
        raffle.enterRaffle{value: ENTRY_FEE}();
        assertEq(raffle.getNumberOfPlayers(), 2);
        assertEq(raffle.getPotBalance(), 0.2 ether);
    }

    function test_BelowFeeReverts() public {
        vm.prank(PLAYER1);
        vm.expectRevert();
        raffle.enterRaffle{value: 0.01 ether}();
    }

    function test_DrawSplitsFeeAndPrize() public {
        vm.prank(PLAYER1);
        raffle.enterRaffle{value: ENTRY_FEE}();
        vm.prank(PLAYER2);
        raffle.enterRaffle{value: ENTRY_FEE}();
        vm.prank(PLAYER3);
        raffle.enterRaffle{value: ENTRY_FEE}();

        uint256 potBefore = 0.3 ether;
        uint256 expectedFee = (potBefore * FEE_BPS) / BPS_DENOM;
        uint256 expectedPrize = potBefore - expectedFee;

        vm.warp(block.timestamp + INTERVAL + 1);
        vm.recordLogs();
        raffle.performUpkeep("");
        _fulfillVrf();

        assertEq(raffle.getNumberOfPlayers(), 0);
        assertEq(FEE_WALLET.balance, expectedFee);
        address winner = raffle.s_lastWinner();
        assertEq(winner.balance, 1 ether + expectedPrize);
    }

    function test_HostileWinnerGetsPullPaymentFallback() public {
        Claimer claimer = new Claimer(raffle);
        vm.deal(address(claimer), 1 ether);

        claimer.enter();
        vm.prank(PLAYER1);
        raffle.enterRaffle{value: ENTRY_FEE}();

        vm.warp(block.timestamp + INTERVAL + 1);
        vm.recordLogs();
        raffle.performUpkeep("");
        _fulfillVrf();

        uint256 expectedFee = (0.2 ether * FEE_BPS) / BPS_DENOM;
        uint256 expectedPrize = 0.2 ether - expectedFee;

        // Winner ends up either pushed directly or parked; both are safe.
        address winner = raffle.s_lastWinner();
        if (winner == address(claimer)) {
            // The claimer rejected the push (accept=false): prize parked.
            assertEq(raffle.pendingPrize(address(claimer)), expectedPrize);
            assertEq(raffle.getPotBalance(), 0);

            // Winner flips to accepting and claims.
            claimer.setAccept(true);
            claimer.claim();
            assertEq(address(claimer).balance, 1 ether - ENTRY_FEE + expectedPrize);
            assertEq(raffle.pendingPrize(address(claimer)), 0);
        } else {
            assertEq(winner.balance, 1 ether + expectedPrize);
        }
        assertEq(FEE_WALLET.balance, expectedFee);
    }

    function test_OnlyOwnerCanPauseRaffles() public {
        vm.prank(PLAYER1);
        raffle.enterRaffle{value: ENTRY_FEE}();

        vm.prank(PLAYER2);
        vm.expectRevert();
        factory.pauseRaffle(address(raffle), true);

        vm.prank(PLATFORM_OWNER);
        factory.pauseRaffle(address(raffle), true);

        vm.prank(PLAYER2);
        vm.expectRevert();
        raffle.enterRaffle{value: ENTRY_FEE}();
    }

    function test_FeeCapEnforced() public {
        vm.prank(PLATFORM_OWNER);
        vm.expectRevert();
        factory.setFeeConfig(FEE_WALLET, 5_000); // 50 percent is above the cap
    }

    function _fulfillVrf() internal {
        Vm.Log[] memory entries = vm.getRecordedLogs();
        for (uint256 i = 0; i < entries.length; i++) {
            if (
                entries[i].topics[0]
                    == keccak256("RandomWordsRequested(bytes32,uint256,uint256,uint256,uint32,uint16,uint32,address)")
            ) {
                uint256 requestId = uint256(entries[i].topics[1]);
                vrfCoordinator.fulfillRandomWords(requestId, address(raffle));
            }
        }
    }

    receive() external payable {}
}
