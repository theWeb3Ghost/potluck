// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {RaffleFactory} from "../src/RaffleFactory.sol";

/**
 * @title DeployBase
 * @notice Deploys the PotLuck RaffleFactory to Base or Base Sepolia.
 *
 * Required environment variables (put them in contracts/.env):
 *   PRIVATE_KEY          wallet that will own the factory (never commit it)
 *   VRF_COORDINATOR      Chainlink VRF coordinator for the target chain
 *   KEY_HASH             gas lane key hash for the target chain
 *   SUBSCRIPTION_ID      funded Chainlink VRF subscription id
 *   FEE_WALLET           address that receives the platform rake
 *   FEE_BPS              rake in basis points (500 = 5 percent)
 *
 * Chain reference values (VRF v2.5, subscription method):
 *   Base Sepolia  VRF_COORDINATOR 0x5C210eF41CD1a72de73bF76eC9695E326152b1A4
 *                 KEY_HASH       0x9e1344a1247c8a1785d0a4681a27152bffdb43666ae5bf7d14d24a5efd44bf71
 *   Base Mainnet  VRF_COORDINATOR 0xd5D517aBE5cF79B7e95eC98dB0f0277788aFF634
 *                 KEY_HASH       0x00b81b5a830cb0a4009fbd8904de511e28631e62ce5ad231373d3cdad373ccab (2 gwei)
 *
 * After deploying:
 *   1. Open https://vrf.chain.link and add the factory address as a consumer
 *      of your VRF subscription (one time; every raffle it creates inherits
 *      the subscription, add each new raffle as consumer when per-consumer
 *      validation is enabled).
 *   2. Fund the subscription with LINK.
 *   3. Register venue operator wallets with setAuthorizedDeployer().
 */
contract DeployBase is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address vrfCoordinator = vm.envAddress("VRF_COORDINATOR");
        bytes32 keyHash = vm.envBytes32("KEY_HASH");
        uint256 subscriptionId = vm.envUint("SUBSCRIPTION_ID");
        address feeWallet = vm.envAddress("FEE_WALLET");
        uint256 feeBps = vm.envOr("FEE_BPS", uint256(500));

        vm.startBroadcast(deployerKey);

        RaffleFactory factory = new RaffleFactory(
            vrfCoordinator,
            keyHash,
            subscriptionId,
            feeWallet,
            feeBps
        );

        vm.stopBroadcast();

        console.log("RaffleFactory deployed:", address(factory));
        console.log("Owner (admin):", factory.owner());
        console.log("Fee wallet:", feeWallet);
        console.log("Default fee (bps):", feeBps);
        console.log("Add this factory as VRF consumer, then register venue deployers.");
    }
}
