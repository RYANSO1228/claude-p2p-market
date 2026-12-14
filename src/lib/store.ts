import { EscrowOrder, Listing } from "./mockData";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://vgqgmkppswwkvofvdkkr.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZncWdta3Bwc3d3a3ZvZnZka2tyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyMzI4NzgsImV4cCI6MjExMjgwODg3OH0.Pn0-SC-g4q9p3OUD3eI1f3CjlW-2WcvKIZUfaFoQggw";

function sbHeaders(extra?: Record<string, string>) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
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
  seller_name: string;
  seller_telegram: string;
  seller_rating: number;
  seller_deals: number;
  verified_seller: boolean;
  created_at: string;
  expires_in_days: number;
}

interface OrderRow {
  id: number;
  on_chain_order_id: number | null;
  listing: Listing;
  buyer_address: string;
  amount_usdt: number;
  status: EscrowOrder["status"];
  created_at: string;
  delivered_at: string | null;
  credentials: string | null;
  dispute_evidence_url: string | null;
  tx_hash: string;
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
    sellerName: r.seller_name,
    sellerTelegram: r.seller_telegram || "",
    sellerRating: Number(r.seller_rating),
    sellerDeals: Number(r.seller_deals),
    verifiedSeller: Boolean(r.verified_seller),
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
    amountUsdt: Number(r.amount_usdt),
    status: r.status,
    createdAt: r.created_at,
    deliveredAt: r.delivered_at ?? undefined,
    credentials: r.credentials ?? undefined,
    disputeEvidenceUrl: r.dispute_evidence_url ?? undefined,
    txHash: r.tx_hash,
  };
}

export async function getListings(): Promise<Listing[]> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/listings?select=*&order=created_at.desc`,
      { headers: sbHeaders(), cache: "no-store" }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as ListingRow[];
    return rows.map(mapListingRow);
  } catch {
    return [];
  }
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
    seller_name: listing.sellerName,
    seller_telegram: listing.sellerTelegram || "",
    seller_rating: listing.sellerRating,
    seller_deals: listing.sellerDeals,
    verified_seller: listing.verifiedSeller,
    expires_in_days: listing.expiresInDays,
  };

  const res = await fetch(`${SUPABASE_URL}/rest/v1/listings`, {
    method: "POST",
    headers: sbHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify(row),
  });
  if (res.ok) {
    const inserted = (await res.json()) as ListingRow[];
    if (inserted[0]) return mapListingRow(inserted[0]);
  }
  return listing;
}

export async function getOrders(): Promise<EscrowOrder[]> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/orders?select=*&order=id.desc`,
      { headers: sbHeaders(), cache: "no-store" }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as OrderRow[];
    return rows.map(mapOrderRow);
  } catch {
    return [];
  }
}

export async function addOrder(
  order: Omit<EscrowOrder, "id">
): Promise<EscrowOrder> {
  const row = {
    on_chain_order_id: order.onChainOrderId ?? null,
    listing: order.listing,
    buyer_address: order.buyerAddress,
    amount_usdt: order.amountUsdt,
    status: order.status,
    tx_hash: order.txHash,
  };

  const res = await fetch(`${SUPABASE_URL}/rest/v1/orders`, {
    method: "POST",
    headers: sbHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify(row),
  });
  if (res.ok) {
    const inserted = (await res.json()) as OrderRow[];
    if (inserted[0]) return mapOrderRow(inserted[0]);
  }
  return { ...order, id: Date.now() };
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
