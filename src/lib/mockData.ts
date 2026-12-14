export type Lang = "zh" | "en";

export type ClaudeTier =
  | "Claude Pro"
  | "Claude Max 5x"
  | "Claude Max 20x";

export interface Listing {
  id: string;
  tier: ClaudeTier;
  planName: string;
  region: string;
  priceUsdt: number;
  originalPriceUsdt: number;
  expiryDate: string;
  deliveryType: "original_email" | "password_only";
  warranty: "first_login_only";
  sellerAddress: string;
  sellerName: string;
  sellerRating: number;
  sellerDeals: number;
  verifiedSeller: boolean;
  createdAt: string;
  expiresInDays: number;
}

export type OrderStatus = "Funded" | "Delivered" | "Completed" | "Disputed" | "Refunded";

export interface EscrowOrder {
  id: number;
  listing: Listing;
  buyerAddress: string;
  amountUsdt: number;
  status: OrderStatus;
  createdAt: string;
  deliveredAt?: string;
  credentials?: string;
  disputeEvidenceUrl?: string;
  txHash: string;
}

export const INITIAL_LISTINGS: Listing[] = [
  {
    id: "CLD-1001",
    tier: "Claude Pro",
    planName: "Claude Pro 月卡 · 美国独享纯净号",
    region: "US 🇺🇸",
    priceUsdt: 15.5,
    originalPriceUsdt: 20,
    expiryDate: "2027-01-08",
    deliveryType: "original_email",
    warranty: "first_login_only",
    sellerAddress: "0x71C...9A21",
    sellerName: "Alex_US",
    sellerRating: 4.9,
    sellerDeals: 42,
    verifiedSeller: true,
    createdAt: "2h ago",
    expiresInDays: 7,
  },
  {
    id: "CLD-1002",
    tier: "Claude Pro",
    planName: "Claude Pro (Individual) · 英国原生邮箱",
    region: "UK 🇬🇧",
    priceUsdt: 14.5,
    originalPriceUsdt: 20,
    expiryDate: "2027-01-05",
    deliveryType: "original_email",
    warranty: "first_login_only",
    sellerAddress: "0x9A2...1E77",
    sellerName: "DevLondon",
    sellerRating: 4.8,
    sellerDeals: 19,
    verifiedSeller: true,
    createdAt: "5h ago",
    expiresInDays: 6,
  },
  {
    id: "CLD-1003",
    tier: "Claude Pro",
    planName: "Claude Pro 月卡 · 加拿大干净独享号",
    region: "CA 🇨🇦",
    priceUsdt: 15.0,
    originalPriceUsdt: 20,
    expiryDate: "2027-01-09",
    deliveryType: "original_email",
    warranty: "first_login_only",
    sellerAddress: "0x5D1...8C04",
    sellerName: "NorthAI",
    sellerRating: 4.9,
    sellerDeals: 31,
    verifiedSeller: true,
    createdAt: "3h ago",
    expiresInDays: 7,
  },
];

export const DICT = {
  zh: {
    brandSub: "全球 Claude 账号直连 · USDT 智能合约担保",
    tabMarket: "Claude 市场",
    tabSell: "发布 Claude 账号",
    tabOrders: "担保订单 & 仲裁",
    connectWallet: "连接钱包",
    walletConnected: "已连接",
    heroBadge: "上线首月 0% 手续费 · 非托管智能合约 · 零中间商差价",
    heroTitle: "Claude 全球直连。无中间商，零差价。",
    heroDesc:
      "首期专做小额低风险 Claude Pro 账号（Max 5x / 20x 待上市）。全球卖家直接上架，买家使用 USDT 链上智能合约担保购买，上线首月 0% 手续费（100% 归卖家）。",
    stat1: "0 资金托管",
    stat1Sub: "USDT 锁在链上合约",
    stat2: "60 分钟验号期",
    stat2Sub: "超时无争议自动放款",
    stat3: "录屏极速仲裁",
    stat3Sub: "30 秒判责，拒绝扯皮",
    searchPlaceholder: "搜索 Claude Pro、Max 5x、Max 20x 或地区...",
    allTiers: "全部套餐",
    originalEmail: "带独立原邮",
    passwordOnly: "仅账密交付",
    warrantyFirstLogin: "仅保首登 · 登录即交付",
    verified: "认证卖家",
    deals: "笔成交",
    expiry: "到期",
    buyNow: "USDT 担保购买",
    sellTitle: "发布闲置 Claude 账号（结构化防垃圾）",
    sellDesc: "仅限 Claude 账号交易，禁止纯文本广告。每个账号默认展示 7 天，到期自动下架。上线首月 0% 手续费，成交 100% 归卖家！",
    publishBtn: "立即免费上架",
    ordersTitle: "我的链上担保订单（含管理员仲裁演示）",
    ordersDesc: "你可以完整体验：锁 U 下单 → 卖家发货 → 买家录屏验号 → 确认收货（自动分账）或发起争议 → 管理员一键仲裁。",
    noOrders: "暂无担保订单，去 Claude 市场选一个账号体验 USDT 担保下单吧！",
    modalTitle: "USDT 智能合约担保下单",
    rule1: "1. 我知晓查看密码前必须开启【一镜到底录屏】（点击查看 → 登录 claude.ai → 查看订阅套餐），无录屏不支持首登失败退款。",
    rule2: "2. 资金将锁入智能合约，验号点确认可提前秒到卖家手上，否则发货后最晚 60 分钟自动放款（上线首月 0% 手续费，100% 归卖家）。",
    rule3: "3. 登录 claude.ai 成功且确认为 Claude Pro 套餐即完成交付，后续因任何原因封号均与卖家及平台无关。",
    lockUsdt: "同意规则并锁 U 下单",
    cancel: "取消",
  },
  en: {
    brandSub: "Global P2P Claude Accounts · Non-Custodial USDT Escrow",
    tabMarket: "Claude Market",
    tabSell: "Sell Claude Account",
    tabOrders: "Escrow Orders & Arbitration",
    connectWallet: "Connect Wallet",
    walletConnected: "Connected",
    heroBadge: "Launch Month: 0% Fee · Non-Custodial Smart Contract · Zero Middlemen",
    heroTitle: "Global Claude P2P. Direct. Zero Middlemen.",
    heroDesc:
      "Starting with low-risk Claude Pro accounts first (Max 5x / 20x coming soon). Global sellers list directly; buyers pay via non-custodial USDT escrow with 0% fee during launch month.",
    stat1: "0% Custody",
    stat1Sub: "USDT locked on-chain",
    stat2: "60m Verify Window",
    stat2Sub: "Auto-release if undisputed",
    stat3: "Fast Video Arbitration",
    stat3Sub: "Clear rules, zero drama",
    searchPlaceholder: "Search Claude Pro, Max 5x, Max 20x, or region...",
    allTiers: "All Plans",
    originalEmail: "Original Email",
    passwordOnly: "Credentials Only",
    warrantyFirstLogin: "First-Login Only",
    verified: "Verified",
    deals: "deals",
    expiry: "Expires",
    buyNow: "Buy with USDT Escrow",
    sellTitle: "List an Idle Claude Account (Anti-Spam Structured Form)",
    sellDesc: "Claude accounts only. No free-text ads allowed. Listings auto-expire in 7 days. Launch Month Promo: 0% platform fee (100% to seller)!",
    publishBtn: "Publish Listing",
    ordersTitle: "On-Chain Escrow Orders & Arbitrator Demo",
    ordersDesc: "Walk through the full lifecycle: Lock USDT → Seller Delivers → Buyer Verifies → Confirm (95%/5% split) or Dispute → Arbitrator Resolves.",
    noOrders: "No escrow orders yet. Pick a Claude listing in the Market to test the USDT escrow flow!",
    modalTitle: "Confirm USDT Smart Contract Escrow",
    rule1: "1. I agree to record an uncut first-login video (reveal credentials → login to claude.ai → verify plan). No video = no refund for login failure.",
    rule2: "2. USDT is locked in the smart contract and auto-releases after 60 minutes if undisputed (Launch Month: 0% fee, 100% to seller).",
    rule3: "3. Successful login to claude.ai with an active Pro plan completes delivery. Any subsequent bans are unrelated to the seller or platform.",
    lockUsdt: "Agree & Lock USDT",
    cancel: "Cancel",
  },
};
