import { NextResponse } from "next/server";
import {
  addOrder,
  getOrders,
  notifyTelegram,
  updateOrderById,
} from "@/lib/store";
import { EscrowOrder } from "@/lib/mockData";

export async function GET() {
  const orders = await getOrders();
  return NextResponse.json({ orders });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      listing?: EscrowOrder["listing"];
      buyerAddress?: string;
      txHash?: string;
      onChainOrderId?: number;
    };

    if (!body.listing || !body.buyerAddress) {
      return NextResponse.json({ error: "Missing listing or buyerAddress" }, { status: 400 });
    }

    const saved = await addOrder({
      onChainOrderId: body.onChainOrderId,
      listing: body.listing,
      buyerAddress: body.buyerAddress,
      amountUsdt: body.listing.priceUsdt,
      status: "Funded",
      createdAt: new Date().toISOString(),
      txHash:
        body.txHash ||
        `0x${Math.random().toString(16).slice(2, 12)}...${Math.random()
          .toString(16)
          .slice(2, 6)}`,
    });

    await notifyTelegram(
      `💰 [ClaudeHub 新担保订单 #${saved.id}]\n商品: ${saved.listing.planName}\n金额: ${saved.amountUsdt} USDT\n买家: ${saved.buyerAddress}\nTxHash: ${saved.txHash}`
    );

    return NextResponse.json({ order: saved }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id?: number;
      patch?: Partial<EscrowOrder>;
    };

    if (!body.id || !body.patch) {
      return NextResponse.json({ error: "Missing order id or patch" }, { status: 400 });
    }

    const updated = await updateOrderById(body.id, body.patch);
    if (!updated) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (body.patch.status === "Disputed") {
      await notifyTelegram(
        `⚠️ [ClaudeHub 争议仲裁提醒 #${updated.id}]\n买家已提交录屏发起争议！\n金额: ${updated.amountUsdt} USDT\n录屏链接: ${updated.disputeEvidenceUrl || "未提供"}`
      );
    } else if (body.patch.status === "Completed") {
      await notifyTelegram(
        `✅ [ClaudeHub 订单成交 #${updated.id}]\n金额: ${updated.amountUsdt} USDT\n状态: 已完成链上结算`
      );
    }

    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json({ error: "Failed to update order" }, { status: 500 });
  }
}
