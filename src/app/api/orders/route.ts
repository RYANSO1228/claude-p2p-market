import { NextResponse } from "next/server";
import { Interface, JsonRpcProvider, parseUnits } from "ethers";
import {
  addOrder,
  getListingById,
  getOrderById,
  getOrdersForUser,
  notifyTelegram,
  updateOrderById,
} from "@/lib/store";
import { verifyRequestUser } from "@/lib/serverAuth";

const BSC_RPC = process.env.NEXT_PUBLIC_RPC_URL || "https://bsc-dataseed.binance.org/";
const USDT_ADDR = (
  process.env.NEXT_PUBLIC_USDT_ADDRESS ||
  "0x55d398326f99059fF775485246999027B3197955"
).toLowerCase();
const ESCROW_ADDR = (
  process.env.NEXT_PUBLIC_ESCROW_ADDRESS ||
  "0x66Bb0f2dAfB4eFCAa3d748BC063700beb2507E35"
).toLowerCase();
const PLATFORM_WALLET = (
  process.env.NEXT_PUBLIC_PLATFORM_BSC_WALLET ||
  "0xd770d68447df342b9e533512f47acd2023e147a3"
).toLowerCase();

const ERC20_TRANSFER_IFACE = new Interface([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
]);
const ESCROW_IFACE = new Interface([
  "event OrderCreated(uint256 indexed orderId, address indexed buyer, address indexed seller, uint256 amount, string listingId)",
]);

async function verifyBscPayment(
  txHash: string,
  payMethod: "contract" | "direct",
  expectedAmountUsdt: number,
  expectedSellerAddress: string
): Promise<{ ok: boolean; error?: string; onChainOrderId?: number }> {
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return { ok: false, error: "请填写完整的 66 位 BSC 交易哈希 (0x 开头)" };
  }
  try {
    const provider = new JsonRpcProvider(BSC_RPC);
    const receipt = await provider.getTransactionReceipt(txHash);
    if (!receipt) {
      return { ok: false, error: "链上暂未查到该交易，请等待几秒出块后再试" };
    }
    if (receipt.status !== 1) {
      return { ok: false, error: "该链上交易已失败 (reverted)" };
    }

    const minWei = parseUnits(expectedAmountUsdt.toString(), 18);

    if (payMethod === "contract") {
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== ESCROW_ADDR) continue;
        try {
          const parsed = ESCROW_IFACE.parseLog(log);
          if (parsed && parsed.name === "OrderCreated") {
            const orderId = Number(parsed.args[0]);
            const seller = String(parsed.args[2]).toLowerCase();
            const amount = BigInt(parsed.args[3]);
            if (
              seller === expectedSellerAddress.toLowerCase() &&
              amount >= minWei
            ) {
              return { ok: true, onChainOrderId: orderId };
            }
          }
        } catch {
          // ignore
        }
      }
      return { ok: false, error: "未在该交易中匹配到有效的合约锁 U 记录" };
    } else {
      // Direct BEP20 USDT transfer to PLATFORM_WALLET
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== USDT_ADDR) continue;
        try {
          const parsed = ERC20_TRANSFER_IFACE.parseLog(log);
          if (parsed && parsed.name === "Transfer") {
            const to = String(parsed.args[1]).toLowerCase();
            const value = BigInt(parsed.args[2]);
            if (to === PLATFORM_WALLET && value >= minWei) {
              return { ok: true };
            }
          }
        } catch {
          // ignore
        }
      }
      return {
        ok: false,
        error: "未核验到向平台 BSC 地址转入足额 BEP20 USDT 的链上记录",
      };
    }
  } catch {
    return { ok: false, error: "BSC 节点核验暂时繁忙，请稍后重试" };
  }
}

export async function GET(request: Request) {
  const user = await verifyRequestUser(request);
  if (!user) {
    return NextResponse.json({ orders: [] });
  }
  const orders = await getOrdersForUser(user.id, user.isAdmin);
  return NextResponse.json({ orders, isAdmin: user.isAdmin });
}

export async function POST(request: Request) {
  try {
    const user = await verifyRequestUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "请先登录账号后再下单" },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      listingId?: string;
      buyerAddress?: string;
      txHash?: string;
      payMethod?: "contract" | "direct";
    };

    if (!body.listingId || !body.txHash) {
      return NextResponse.json(
        { error: "缺少商品 ID 或链上交易哈希" },
        { status: 400 }
      );
    }

    const listing = await getListingById(body.listingId);
    if (!listing || listing.status !== "active") {
      return NextResponse.json({ error: "该商品已下架或不存在" }, { status: 404 });
    }
    if (listing.sellerUserId && listing.sellerUserId === user.id) {
      return NextResponse.json(
        { error: "不能购买自己上架的账号" },
        { status: 400 }
      );
    }

    const payMethod: "contract" | "direct" =
      body.payMethod === "direct" ? "direct" : "contract";
    const cleanTxHash = body.txHash.trim();

    const verification = await verifyBscPayment(
      cleanTxHash,
      payMethod,
      listing.priceUsdt,
      listing.sellerAddress
    );
    if (!verification.ok) {
      return NextResponse.json({ error: verification.error }, { status: 400 });
    }

    const saved = await addOrder({
      onChainOrderId: verification.onChainOrderId,
      listing,
      buyerAddress: (body.buyerAddress || user.email).trim(),
      buyerUserId: user.id,
      sellerUserId: listing.sellerUserId,
      payMethod,
      amountUsdt: listing.priceUsdt,
      status: "Funded",
      createdAt: new Date().toISOString(),
      txHash: cleanTxHash,
    });

    await notifyTelegram(
      `💰 [新担保订单 #${saved.id}] (${payMethod === "contract" ? "链上合约" : "直转担保"})\n商品: ${saved.listing.planName}\n金额: ${saved.amountUsdt} USDT\n买家: ${user.email}\nTxHash: ${saved.txHash}`
    );

    return NextResponse.json({ order: saved }, { status: 201 });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "DUPLICATE_TX_HASH") {
      return NextResponse.json(
        { error: "该交易哈希已提交过订单，不能重复使用" },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: msg || "Failed to create order" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await verifyRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      id?: number;
      action?: "deliver" | "confirm" | "dispute" | "resolve_refund" | "resolve_release";
      credentials?: string;
      disputeEvidenceUrl?: string;
    };

    if (!body.id || !body.action) {
      return NextResponse.json({ error: "Missing order id or action" }, { status: 400 });
    }

    const order = await getOrderById(body.id);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const isBuyer = order.buyerUserId === user.id;
    const isSeller = order.sellerUserId === user.id;

    if (body.action === "deliver") {
      if (!isSeller && !user.isAdmin) {
        return NextResponse.json({ error: "仅卖家可发货" }, { status: 403 });
      }
      if (order.status !== "Funded") {
        return NextResponse.json({ error: "当前订单状态不可发货" }, { status: 400 });
      }
      const creds = (body.credentials || "").trim();
      if (creds.length < 5) {
        return NextResponse.json(
          { error: "请填写真实的 Claude 账号与密码（及原邮信息）" },
          { status: 400 }
        );
      }
      const updated = await updateOrderById(order.id, {
        status: "Delivered",
        deliveredAt: new Date().toISOString(),
        credentials: creds,
      });
      return NextResponse.json({ order: updated });
    }

    if (body.action === "confirm") {
      if (!isBuyer && !user.isAdmin) {
        return NextResponse.json({ error: "仅买家可确认收货" }, { status: 403 });
      }
      if (order.status !== "Delivered" && order.status !== "Funded") {
        return NextResponse.json({ error: "当前状态不可确认收货" }, { status: 400 });
      }
      const updated = await updateOrderById(order.id, { status: "Completed" });
      await notifyTelegram(
        `✅ [订单成交 #${order.id}]\n金额: ${order.amountUsdt} USDT\n方式: ${order.payMethod}`
      );
      return NextResponse.json({ order: updated });
    }

    if (body.action === "dispute") {
      if (!isBuyer) {
        return NextResponse.json({ error: "仅买家可发起争议" }, { status: 403 });
      }
      if (order.status !== "Delivered" && order.status !== "Funded") {
        return NextResponse.json({ error: "当前状态不可发起争议" }, { status: 400 });
      }
      const url = (body.disputeEvidenceUrl || "").trim();
      if (!url.startsWith("http://") && !url.startsWith("https://")) {
        return NextResponse.json(
          { error: "请提交有效的录屏链接 (https://...)" },
          { status: 400 }
        );
      }
      const updated = await updateOrderById(order.id, {
        status: "Disputed",
        disputeEvidenceUrl: url,
      });
      await notifyTelegram(
        `⚠️ [争议仲裁 #${order.id}]\n金额: ${order.amountUsdt} USDT\n录屏: ${url}`
      );
      return NextResponse.json({ order: updated });
    }

    if (body.action === "resolve_refund" || body.action === "resolve_release") {
      if (!user.isAdmin) {
        return NextResponse.json({ error: "仅管理员可执行仲裁" }, { status: 403 });
      }
      if (order.status !== "Disputed") {
        return NextResponse.json({ error: "仅争议中订单可仲裁" }, { status: 400 });
      }
      const nextStatus = body.action === "resolve_refund" ? "Refunded" : "Completed";
      const updated = await updateOrderById(order.id, { status: nextStatus });
      return NextResponse.json({ order: updated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Failed to update order" }, { status: 500 });
  }
}
