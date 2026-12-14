import { NextResponse } from "next/server";
import { addListing, getListings, notifyTelegram } from "@/lib/store";
import { Listing } from "@/lib/mockData";

export async function GET() {
  const listings = await getListings();
  return NextResponse.json({ listings });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<Listing>;
    if (!body.tier || !body.planName || !body.priceUsdt || body.priceUsdt <= 0) {
      return NextResponse.json({ error: "Invalid listing fields" }, { status: 400 });
    }

    const newListing: Listing = {
      id: `CLD-${Date.now().toString().slice(-6)}`,
      tier: body.tier,
      planName: body.planName.trim(),
      region: body.region || "US 🇺🇸",
      priceUsdt: Number(body.priceUsdt),
      originalPriceUsdt: body.originalPriceUsdt || Math.round(Number(body.priceUsdt) * 1.3),
      expiryDate: body.expiryDate || "2027-01-10",
      deliveryType: body.deliveryType || "original_email",
      warranty: "first_login_only",
      sellerAddress: body.sellerAddress || "0x88A...3F12",
      sellerName: body.sellerName?.trim() || "Verified_Seller",
      sellerTelegram: body.sellerTelegram?.trim() || "",
      sellerRating: 5.0,
      sellerDeals: 1,
      verifiedSeller: true,
      createdAt: new Date().toISOString(),
      expiresInDays: 7,
    };

    const saved = await addListing(newListing);
    await notifyTelegram(
      `🆕 [ClaudeHub 新账号上架]\n套餐: ${saved.tier} (${saved.region})\n标题: ${saved.planName}\n售价: ${saved.priceUsdt} USDT\n卖家: ${saved.sellerName} (${saved.sellerAddress})\nTelegram: ${saved.sellerTelegram || "未填写"}`
    );

    return NextResponse.json({ listing: saved }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create listing" }, { status: 500 });
  }
}
