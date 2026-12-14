// On-chain configuration for AIAccountEscrow (BSC Mainnet by default)

export const TARGET_CHAIN = {
  chainId: process.env.NEXT_PUBLIC_CHAIN_ID || "0x38", // 0x38 = BSC Mainnet (56), 0x61 = BSC Testnet (97)
  chainName: process.env.NEXT_PUBLIC_CHAIN_NAME || "BNB Smart Chain",
  rpcUrls: [process.env.NEXT_PUBLIC_RPC_URL || "https://bsc-dataseed.binance.org/"],
  blockExplorerUrls: [process.env.NEXT_PUBLIC_EXPLORER_URL || "https://bscscan.com"],
  nativeCurrency: {
    name: "BNB",
    symbol: "BNB",
    decimals: 18,
  },
};

export const USDT_CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_USDT_ADDRESS ||
  "0x55d398326f99059fF775485246999027B3197955"; // BSC Mainnet USDT (18 decimals)

export const ESCROW_CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_ESCROW_ADDRESS ||
  "0x66Bb0f2dAfB4eFCAa3d748BC063700beb2507E35";

export const ESCROW_BSCSCAN_URL = `${TARGET_CHAIN.blockExplorerUrls[0]}/address/${ESCROW_CONTRACT_ADDRESS}`;

export const IS_LIVE_ONCHAIN = Boolean(ESCROW_CONTRACT_ADDRESS);

export const ESCROW_ABI = [
  "function createOrder(address _seller, uint256 _amount, string calldata _listingId) external returns (uint256)",
  "function markDelivered(uint256 _orderId) external",
  "function confirmDelivery(uint256 _orderId) external",
  "function raiseDispute(uint256 _orderId, string calldata _evidenceUrl) external",
  "function cancelUnfulfilledOrder(uint256 _orderId) external",
  "function resolveDispute(uint256 _orderId, bool _refundToBuyer) external",
  "function feeBps() external view returns (uint256)",
];

export const ERC20_ABI = [
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function balanceOf(address account) external view returns (uint256)",
];

export async function ensureTargetNetwork(): Promise<boolean> {
  if (typeof window === "undefined" || !window.ethereum) return false;
  const eth = window.ethereum as {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  };
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: TARGET_CHAIN.chainId }],
    });
    return true;
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [TARGET_CHAIN],
      });
      return true;
    }
    return false;
  }
}
