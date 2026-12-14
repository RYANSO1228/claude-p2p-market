import { BrowserProvider, Contract, parseUnits, isAddress } from "ethers";

// On-chain configuration for AIAccountEscrow (BSC Mainnet)
export const TARGET_CHAIN = {
  chainId: process.env.NEXT_PUBLIC_CHAIN_ID || "0x38", // BSC Mainnet (56)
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

export const ESCROW_ABI = [
  "function createOrder(address _seller, uint256 _amount, string calldata _listingId) external returns (uint256)",
  "function markDelivered(uint256 _orderId) external",
  "function confirmDelivery(uint256 _orderId) external",
  "function raiseDispute(uint256 _orderId, string calldata _evidenceUrl) external",
  "function cancelUnfulfilledOrder(uint256 _orderId) external",
  "function resolveDispute(uint256 _orderId, bool _refundToBuyer) external",
  "function feeBps() external view returns (uint256)",
  "event OrderCreated(uint256 indexed orderId, address indexed buyer, address indexed seller, uint256 amount, string listingId)",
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

async function getSigner() {
  if (typeof window === "undefined" || !window.ethereum) {
    throw new Error("NO_WALLET");
  }
  await ensureTargetNetwork();
  const provider = new BrowserProvider(window.ethereum as never);
  return provider.getSigner();
}

export async function onChainCreateOrder(
  sellerAddress: string,
  amountUsdt: number,
  listingId: string,
  onStatus?: (msg: string) => void
): Promise<{ txHash: string; onChainOrderId: number }> {
  if (!isAddress(sellerAddress)) {
    throw new Error("INVALID_SELLER_ADDRESS");
  }
  const signer = await getSigner();
  const buyerAddr = await signer.getAddress();
  const amountWei = parseUnits(amountUsdt.toString(), 18); // BSC USDT has 18 decimals

  const usdt = new Contract(USDT_CONTRACT_ADDRESS, ERC20_ABI, signer);
  const escrow = new Contract(ESCROW_CONTRACT_ADDRESS, ESCROW_ABI, signer);

  const currentAllowance: bigint = await usdt.allowance(buyerAddr, ESCROW_CONTRACT_ADDRESS);
  if (currentAllowance < amountWei) {
    onStatus?.("步骤 1/2：请在钱包确认 USDT 授权 (Approve)...");
    const approveTx = await usdt.approve(ESCROW_CONTRACT_ADDRESS, amountWei);
    await approveTx.wait();
  }

  onStatus?.("步骤 2/2：请在钱包确认锁 U 下单 (createOrder)...");
  const tx = await escrow.createOrder(sellerAddress, amountWei, listingId);
  const receipt = await tx.wait();

  let onChainOrderId = 1;
  for (const log of receipt.logs) {
    try {
      const parsed = escrow.interface.parseLog(log);
      if (parsed && parsed.name === "OrderCreated") {
        onChainOrderId = Number(parsed.args[0]);
        break;
      }
    } catch {
      // Ignore non-matching logs
    }
  }

  return { txHash: tx.hash as string, onChainOrderId };
}

export async function onChainMarkDelivered(onChainOrderId: number): Promise<string> {
  const signer = await getSigner();
  const escrow = new Contract(ESCROW_CONTRACT_ADDRESS, ESCROW_ABI, signer);
  const tx = await escrow.markDelivered(onChainOrderId);
  await tx.wait();
  return tx.hash as string;
}

export async function onChainConfirmDelivery(onChainOrderId: number): Promise<string> {
  const signer = await getSigner();
  const escrow = new Contract(ESCROW_CONTRACT_ADDRESS, ESCROW_ABI, signer);
  const tx = await escrow.confirmDelivery(onChainOrderId);
  await tx.wait();
  return tx.hash as string;
}

export async function onChainRaiseDispute(
  onChainOrderId: number,
  evidenceUrl: string
): Promise<string> {
  const signer = await getSigner();
  const escrow = new Contract(ESCROW_CONTRACT_ADDRESS, ESCROW_ABI, signer);
  const tx = await escrow.raiseDispute(onChainOrderId, evidenceUrl);
  await tx.wait();
  return tx.hash as string;
}

export async function onChainResolveDispute(
  onChainOrderId: number,
  refundToBuyer: boolean
): Promise<string> {
  const signer = await getSigner();
  const escrow = new Contract(ESCROW_CONTRACT_ADDRESS, ESCROW_ABI, signer);
  const tx = await escrow.resolveDispute(onChainOrderId, refundToBuyer);
  await tx.wait();
  return tx.hash as string;
}
