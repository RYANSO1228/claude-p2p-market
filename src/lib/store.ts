import { EscrowOrder, Listing } from "./mockData";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://vgqgmkppswwkvofvdkkr.supabase.co";

function getServiceKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY server environment variable");
  }
  return key;
}

function sbHeaders(extra?: Record<string, string>) {
  const key = getServiceKey();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

interface ListingRow {
  id: string;
  tier: Listing["tier"];
  plan_name: string;
  region: string;
  price_usdt: number;
  original_price_usdt: number;
  expiry_date: string;
  delivery_type: Listing["deliveryType"];
  warranty: Listing["warranty"];
  seller_address: string;
  seller_user_id: string | null;
  seller_name: string;
  seller_telegram: string;
  seller_rating: number;
  seller_deals: number;
  verified_seller: boolean;
  status: string;
  created_at: string;
  expires_in_days: number;
}

interface OrderRow {
  id: number;
  on_chain_order_id: number | null;
  listing: Listing;
  buyer_address: string;
  buyer_user_id: string | null;
  seller_user_id: string | null;
  pay_method: "contract" | "direct";
  amount_usdt: number;
  status: EscrowOrder["status"];
  created_at: string;
  delivered_at: string | null;
  credentials: string | null;
  dispute_evidence_url: string | null;
  tx_hash: string;
  seller_paid_tx: string | null;
}

function mapListingRow(r: ListingRow): Listing {
  return {
    id: r.id,
    tier: r.tier,
    planName: r.plan_name,
    region: r.region,
    priceUsdt: Number(r.price_usdt),
    originalPriceUsdt: Number(r.original_price_usdt),
    expiryDate: r.expiry_date,
    deliveryType: r.delivery_type,
    warranty: r.warranty,
    sellerAddress: r.seller_address,
    sellerUserId: r.seller_user_id ?? undefined,
    sellerName: r.seller_name,
    sellerTelegram: r.seller_telegram || "",
    sellerRating: Number(r.seller_rating),
    sellerDeals: Number(r.seller_deals),
    verifiedSeller: Boolean(r.verified_seller),
    status: r.status || "active",
    createdAt: r.created_at,
    expiresInDays: Number(r.expires_in_days),
  };
}

function mapOrderRow(r: OrderRow): EscrowOrder {
  return {
    id: r.id,
    onChainOrderId: r.on_chain_order_id ?? undefined,
    listing: r.listing,
    buyerAddress: r.buyer_address,
    buyerUserId: r.buyer_user_id ?? undefined,
    sellerUserId: r.seller_user_id ?? undefined,
    payMethod: r.pay_method || "contract",
    amountUsdt: Number(r.amount_usdt),
    status: r.status,
    createdAt: r.created_at,
    deliveredAt: r.delivered_at ?? undefined,
    credentials: r.credentials ?? undefined,
    disputeEvidenceUrl: r.dispute_evidence_url ?? undefined,
    txHash: r.tx_hash,
    sellerPaidTx: r.seller_paid_tx ?? undefined,
  };
}

export async function getActiveListings(): Promise<Listing[]> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/listings?select=*&status=eq.active&order=created_at.desc`,
      { headers: sbHeaders(), cache: "no-store" }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as ListingRow[];
    return rows.map(mapListingRow);
  } catch {
    return [];
  }
}

export async function getListingById(id: string): Promise<Listing | null> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/listings?select=*&id=eq.${encodeURIComponent(id)}&limit=1`,
    { headers: sbHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as ListingRow[];
  return rows[0] ? mapListingRow(rows[0]) : null;
}

export async function addListing(listing: Listing): Promise<Listing> {
  const row = {
    id: listing.id,
    tier: listing.tier,
    plan_name: listing.planName,
    region: listing.region,
    price_usdt: listing.priceUsdt,
    original_price_usdt: listing.originalPriceUsdt,
    expiry_date: listing.expiryDate,
    delivery_type: listing.deliveryType,
    warranty: listing.warranty,
    seller_address: listing.sellerAddress,
    seller_user_id: listing.sellerUserId || null,
    seller_name: listing.sellerName,
    seller_telegram: listing.sellerTelegram || "",
    seller_rating: listing.sellerRating,
    seller_deals: listing.sellerDeals,
    verified_seller: listing.verifiedSeller,
    status: "active",
    expires_in_days: listing.expiresInDays,
  };

  const res = await fetch(`${SUPABASE_URL}/rest/v1/listings`, {
    method: "POST",
    headers: sbHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    throw new Error(`Supabase insert listing failed: ${res.status}`);
  }
  const inserted = (await res.json()) as ListingRow[];
  return inserted[0] ? mapListingRow(inserted[0]) : listing;
}

export async function archiveListing(id: string): Promise<boolean> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/listings?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: sbHeaders(),
      body: JSON.stringify({ status: "removed" }),
    }
  );
  return res.ok;
}

export async function getOrdersForUser(
  userId: string,
  isAdmin: boolean
): Promise<EscrowOrder[]> {
  try {
    const query = isAdmin
      ? `${SUPABASE_URL}/rest/v1/orders?select=*&order=id.desc`
      : `${SUPABASE_URL}/rest/v1/orders?select=*&or=(buyer_user_id.eq.${userId},seller_user_id.eq.${userId})&order=id.desc`;
    const res = await fetch(query, { headers: sbHeaders(), cache: "no-store" });
    if (!res.ok) return [];
    const rows = (await res.json()) as OrderRow[];
    return rows.map(mapOrderRow);
  } catch {
    return [];
  }
}

export async function getOrderById(id: number): Promise<EscrowOrder | null> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/orders?select=*&id=eq.${id}&limit=1`,
    { headers: sbHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as OrderRow[];
  return rows[0] ? mapOrderRow(rows[0]) : null;
}

export async function addOrder(
  order: Omit<EscrowOrder, "id">
): Promise<EscrowOrder> {
  const row = {
    on_chain_order_id: order.onChainOrderId ?? null,
    listing: order.listing,
    buyer_address: order.buyerAddress,
    buyer_user_id: order.buyerUserId ?? null,
    seller_user_id: order.sellerUserId ?? null,
    pay_method: order.payMethod || "contract",
    amount_usdt: order.amountUsdt,
    status: order.status,
    tx_hash: order.txHash,
  };

  const res = await fetch(`${SUPABASE_URL}/rest/v1/orders`, {
    method: "POST",
    headers: sbHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 409 || errText.includes("orders_tx_hash_key")) {
      throw new Error("DUPLICATE_TX_HASH");
    }
    throw new Error(`Supabase insert order failed: ${res.status}`);
  }
  const inserted = (await res.json()) as OrderRow[];
  return inserted[0] ? mapOrderRow(inserted[0]) : { ...order, id: Date.now() };
}

export async function updateOrderById(
  id: number,
  patch: Partial<EscrowOrder>
): Promise<EscrowOrder | null> {
  const dbPatch: Record<string, unknown> = {};
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.deliveredAt !== undefined) dbPatch.delivered_at = patch.deliveredAt;
  if (patch.credentials !== undefined) dbPatch.credentials = patch.credentials;
  if (patch.disputeEvidenceUrl !== undefined) {
    dbPatch.dispute_evidence_url = patch.disputeEvidenceUrl;
  }
  if (patch.sellerPaidTx !== undefined) {
    dbPatch.seller_paid_tx = patch.sellerPaidTx;
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/orders?id=eq.${id}`, {
    method: "PATCH",
    headers: sbHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify(dbPatch),
  });
  if (!res.ok) return null;
  const updated = (await res.json()) as OrderRow[];
  return updated[0] ? mapOrderRow(updated[0]) : null;
}

export async function notifyTelegram(message: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
      }),
    });
  } catch {
    // Non-blocking notification
  }
}
