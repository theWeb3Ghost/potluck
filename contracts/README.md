# PotLuck Contracts - Raffle, Jackpot and Betting Engine on Base

Foundry project containing the on-chain core of the PotLuck platform.

## Contracts

| Contract | Purpose |
|----------|---------|
| `src/Raffle.sol` | Original raffle (kept for reference and tests) |
| `src/RaffleV2.sol` | Production raffle: platform fee, pull-payment fallback, pause |
| `src/RaffleFactory.sol` | Deploys one raffle per game, single point of platform control |

## Security highlights

- Checks-effects-interactions everywhere; VRF callback guarded by the state machine
- Failed winner payouts become pull-claims instead of bricking the round
- Fee capped at 20 percent (2_000 bps) by contract code, not by config
- Platform owner can pause individual raffles; fee wallet rotatable
- Factory deploys with immutable VRF config so randomness cannot be swapped

## Build and test

```bash
cd contracts
forge install foundry-rs/forge-std smartcontractkit/chainlink-brownie-contracts --no-commit
forge build
forge test -vvv
```

## Deploy to Base

```bash
cd contracts
cp .env.example .env    # fill PRIVATE_KEY, SUBSCRIPTION_ID, FEE_WALLET
forge script script/DeployBase.s.sol:DeployBase \
  --rpc-url base-sepolia \
  --broadcast --verify
```

### Chainlink VRF reference values (VRF v2.5, subscription method)

| Chain | VRF Coordinator | Key Hash |
|-------|-----------------|----------|
| Base Sepolia | `0x5C210eF41CD1a72de73bF76eC9695E326152b1A4` | `0x9e1344a1247c8a1785d0a4681a27152bffdb43666ae5bf7d14d24a5efd44bf71` (30 gwei) |
| Base Mainnet | `0xd5D517aBE5cF79B7e95eC98dB0f0277788aFF634` | `0x00b81b5a830cb0a4009fbd8904de511e28631e62ce5ad231373d3cdad373ccab` (2 gwei) |

After deployment:

1. Create and fund a VRF subscription at https://vrf.chain.link/base
2. Add the deployed factory (and each raffle it creates, if per-consumer
   validation is enabled) as consumers of the subscription
3. Register venue operator wallets with `setAuthorizedDeployer(wallet, true)`
4. Set up Chainlink Automation to call `performUpkeep` on each raffle

Source of truth for coordinator addresses: https://docs.chain.link/vrf/v2-5/supported-networks
