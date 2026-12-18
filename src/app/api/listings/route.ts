import { NextResponse } from "next/server";
import {
  addListing,
  archiveListing,
  getActiveListings,
  getListingById,
  notifyTelegram,
} from "@/lib/store";
import { verifyRequestUser } from "@/lib/serverAuth";
import { Listing } from "@/lib/mockData";

export async function GET() {
  const listings = await getActiveListings();
  return NextResponse.json({ listings });
}

export async function POST(request: Request) {
  try {
    const user = await verifyRequestUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "请先登录后再上架账号 (Unauthorized)" },
        { status: 401 }
      );
    }

    const body = (await request.json()) as Partial<Listing>;
    if (!body.tier || !body.planName || !body.priceUsdt || body.priceUsdt <= 0) {
      return NextResponse.json({ error: "商品信息不完整" }, { status: 400 });
    }
    const sellerAddress = (body.sellerAddress || "").trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(sellerAddress)) {
      return NextResponse.json(
        { error: "请填写有效的 BSC 收款地址 (0x 开头 42 位)" },
        { status: 400 }
      );
    }

    const newListing: Listing = {
      id: `CLD-${Date.now().toString().slice(-6)}`,
      tier: body.tier,
      planName: body.planName.trim().slice(0, 80),
      region: body.region || "US 🇺🇸",
      priceUsdt: Number(body.priceUsdt),
      originalPriceUsdt:
        body.originalPriceUsdt || Math.round(Number(body.priceUsdt) * 1.3),
      expiryDate: body.expiryDate || "2027-01-10",
      deliveryType: body.deliveryType || "original_email",
      warranty: "first_login_only",
      sellerAddress,
      sellerUserId: user.id,
      sellerName: (body.sellerName || user.email.split("@")[0]).trim().slice(0, 32),
      sellerTelegram: (body.sellerTelegram || "").trim().slice(0, 40),
      sellerRating: 5.0,
      sellerDeals: 1,
      verifiedSeller: true,
      status: "active",
      createdAt: new Date().toISOString(),
      expiresInDays: 7,
    };

    const saved = await addListing(newListing);
    await notifyTelegram(
      `🆕 [ClaudeHub 新账号上架]\n套餐: ${saved.tier} (${saved.region})\n标题: ${saved.planName}\n售价: ${saved.priceUsdt} USDT\n卖家: ${saved.sellerName} (${saved.sellerAddress})\nTelegram: ${saved.sellerTelegram || "未填写"}`
    );

    return NextResponse.json({ listing: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to create listing" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await verifyRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing listing id" }, { status: 400 });
    }
    const existing = await getListingById(id);
    if (!existing) {
      return NextResponse.json({ error: "Listing not found" }, { status: 404 });
    }
    if (existing.sellerUserId !== user.id && !user.isAdmin) {
      return NextResponse.json({ error: "无权下架他人商品" }, { status: 403 });
    }
    await archiveListing(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to remove listing" }, { status: 500 });
  }
}
