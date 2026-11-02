import { defineChain, type Address } from 'viem'
import { ChallengeFactoryTestnetAbi } from './abis/ChallengeFactoryTestnet'
import { ChallengeFactoryMainnetAbi } from './abis/ChallengeFactoryMainnet'
import { SimulationEngineTestnetAbi } from './abis/SimulationEngineTestnet'
import { SimulationEngineMainnetAbi } from './abis/SimulationEngineMainnet'
import { VaultManagerTestnetAbi } from './abis/VaultManagerTestnet'
import { VaultManagerMainnetAbi } from './abis/VaultManagerMainnet'

export type Network = 'testnet' | 'mainnet'

export const hyperEvmTestnet = defineChain({
  id: 998,
  name: 'HyperEVM Testnet',
  nativeCurrency: { name: 'HYPE', symbol: 'HYPE', decimals: 18 },
  // Tried in order; the client falls back to the next only when one errors. Hyperliquid's own
  // node is the failover for Chainlink's (Chainlink was down 2026-10-17, 500 on every call).
  rpcUrls: { default: { http: ['https://rpcs.chain.link/hyperevm/testnet', 'https://rpc.hyperliquid-testnet.xyz/evm'] } },
  blockExplorers: { default: { name: 'HyperEVM Testnet Explorer', url: 'https://testnet.hyperevm-explorer.xyz' } },
  contracts: { multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' } },
  testnet: true,
})

export const hyperEvmMainnet = defineChain({
  id: 999,
  name: 'HyperEVM',
  nativeCurrency: { name: 'HYPE', symbol: 'HYPE', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.hyperliquid.xyz/evm'] } },
  blockExplorers: { default: { name: 'HyperEVMScan', url: 'https://hyperevmscan.io' } },
  contracts: { multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' } },
})

// Contract addresses as deployed. Keep in sync with the FairProp app on every redeploy
// (scripts/sync-abis.sh copies the matching ABIs).
export const NETWORKS = {
  testnet: {
    chain: hyperEvmTestnet,
    firebaseProject: 'fairprop-ee3a1',
    // Admin model + FAIR contracts, 2026-11-02.
    challengeFactory: '0x22b82AF8c2C6488cC96607f3D8Ae4fc85c8f0660' as Address,
    simulationEngine: '0x159d0DA0a78f7c9E27714A74f295969F54500a39' as Address,
    vaultManager: '0x0F5A8FE68C9616F079dfb81C38043D9C3f2C201D' as Address,
    abis: {
      challengeFactory: ChallengeFactoryTestnetAbi,
      simulationEngine: SimulationEngineTestnetAbi,
      vaultManager: VaultManagerTestnetAbi,
    },
  },
  mainnet: {
    chain: hyperEvmMainnet,
    firebaseProject: 'fairprop-prod',
    challengeFactory: '0xeb6e01eb0Cd2e99CD0FaF7Ea67957b5f66AA6c0f' as Address,
    simulationEngine: '0x8DfFc96F0831bFD2346C1f185b8F3e3A490E8628' as Address,
    vaultManager: '0x58C52d04C223377053Ad4D6d74Cbf9b74123c20d' as Address,
    abis: {
      challengeFactory: ChallengeFactoryMainnetAbi,
      simulationEngine: SimulationEngineMainnetAbi,
      vaultManager: VaultManagerMainnetAbi,
    },
  },
} as const

export function ordersApiUrl(network: Network): string {
  return `https://us-central1-${NETWORKS[network].firebaseProject}.cloudfunctions.net/orders`
}

export function firestoreDocsUrl(network: Network): string {
  return `https://firestore.googleapis.com/v1/projects/${NETWORKS[network].firebaseProject}/databases/(default)/documents`
}

// Prices always come from Hyperliquid MAINNET, on both FairProp networks: the testnet engine is
// a simulation of real markets, not of Hyperliquid's testnet.
export const HL_INFO_URL = 'https://api.hyperliquid.xyz/info'
export const HL_WS_URL = 'wss://api.hyperliquid.xyz/ws'

// Mainnet market orders: fillPx is a slippage bound around mark, as in the app.
export const DEFAULT_SLIPPAGE_BPS = 50
