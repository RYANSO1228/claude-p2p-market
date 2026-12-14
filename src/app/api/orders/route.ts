import { NextResponse } from "next/server";
import {
  addOrder,
  getOrders,
  notifyTelegram,
  updateOrderById,
} from "@/lib/store";
import { EscrowOrder } from "@/lib/mockData";

export async function GET() {
  return NextResponse.json({ orders: getOrders() });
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

    const existing = getOrders();
    const newOrder: EscrowOrder = {
      id: existing.length + 1,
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
    };

    addOrder(newOrder);
    await notifyTelegram(
      `💰 [ClaudeHub 新担保订单 #${newOrder.id}]\n商品: ${newOrder.listing.planName}\n金额: ${newOrder.amountUsdt} USDT\n买家: ${newOrder.buyerAddress}\n状态: 已锁 U 待发货`
    );

    return NextResponse.json({ order: newOrder }, { status: 201 });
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

    const updated = updateOrderById(body.id, body.patch);
    if (!updated) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (body.patch.status === "Disputed") {
      await notifyTelegram(
        `⚠️ [ClaudeHub 争议仲裁提醒 #${updated.id}]\n买家已提交录屏发起争议！\n金额: ${updated.amountUsdt} USDT\n录屏链接: ${updated.disputeEvidenceUrl || "未提供"}`
      );
    } else if (body.patch.status === "Completed") {
      const fee = (updated.amountUsdt * 0.05).toFixed(2);
      await notifyTelegram(
        `✅ [ClaudeHub 订单成交 #${updated.id}]\n金额: ${updated.amountUsdt} USDT\n平台自动分账手续费: ${fee} USDT`
      );
    }

    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json({ error: "Failed to update order" }, { status: 500 });
  }
}
