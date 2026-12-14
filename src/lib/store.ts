import fs from "fs";
import path from "path";
import { EscrowOrder, INITIAL_LISTINGS, Listing } from "./mockData";

interface StoreData {
  listings: Listing[];
  orders: EscrowOrder[];
}

const DATA_FILE = path.join(process.cwd(), "data", "store.json");

let memoryStore: StoreData | null = null;

function loadStore(): StoreData {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      memoryStore = JSON.parse(raw) as StoreData;
      return memoryStore;
    }
  } catch {
    // Fallback to initial data on read-only serverless environments
  }
  memoryStore = {
    listings: [...INITIAL_LISTINGS],
    orders: [],
  };
  saveStore(memoryStore);
  return memoryStore;
}

function saveStore(data: StoreData) {
  memoryStore = data;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Serverless environments (e.g. Vercel) have read-only FS; memoryStore stays active per instance
  }
}

export function getListings(): Listing[] {
  return loadStore().listings;
}

export function addListing(listing: Listing): Listing {
  const data = loadStore();
  data.listings = [listing, ...data.listings];
  saveStore(data);
  return listing;
}

export function getOrders(): EscrowOrder[] {
  return loadStore().orders;
}

export function addOrder(order: EscrowOrder): EscrowOrder {
  const data = loadStore();
  data.orders = [order, ...data.orders];
  saveStore(data);
  return order;
}

export function updateOrderById(
  id: number,
  patch: Partial<EscrowOrder>
): EscrowOrder | null {
  const data = loadStore();
  const idx = data.orders.findIndex((o) => o.id === id);
  if (idx === -1) return null;
  data.orders[idx] = { ...data.orders[idx], ...patch };
  saveStore(data);
  return data.orders[idx];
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
