"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  Wallet,
  Globe,
  Search,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Lock,
  FileVideo,
  Scale,
  BadgeCheck,
  KeyRound,
  X,
  ArrowRight,
  Upload,
  User,
  LogOut,
  Trash2,
  ExternalLink,
  Copy,
} from "lucide-react";
import {
  AuthUser,
  clearUserSession,
  loadUserSession,
  signInWithEmail,
  signUpWithEmail,
} from "@/lib/auth";
import {
  ClaudeTier,
  DICT,
  EscrowOrder,
  INITIAL_LISTINGS,
  Lang,
  Listing,
} from "@/lib/mockData";
import {
  ESCROW_BSCSCAN_URL,
  ESCROW_CONTRACT_ADDRESS,
  connectWalletConnect,
  disconnectWalletProvider,
  ensureTargetNetwork,
  onChainConfirmDelivery,
  onChainCreateOrder,
  onChainMarkDelivered,
  onChainRaiseDispute,
  onChainResolveDispute,
} from "@/lib/escrowContract";

const TIERS: ("All" | ClaudeTier)[] = [
  "All",
  "Claude Pro",
  "Claude Max 5x",
  "Claude Max 20x",
];

const shortAddr = (addr: string) =>
  addr.length > 14 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;

const PLATFORM_BSC_WALLET =
  process.env.NEXT_PUBLIC_PLATFORM_BSC_WALLET ||
  "0xd770d68447df342b9e533512f47acd2023e147a3";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

export default function MarketplaceApp() {
  const [lang, setLang] = useState<Lang>("zh");
  const [activeTab, setActiveTab] = useState<"market" | "sell" | "orders">("market");

  // Auth state
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Wallet state
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [showWalletModal, setShowWalletModal] = useState(false);

  // Marketplace data
  const [listings, setListings] = useState<Listing[]>(INITIAL_LISTINGS);
  const [selectedTier, setSelectedTier] = useState<"All" | ClaudeTier>("All");
  const [searchQuery, setSearchQuery] = useState("");

  // Buy modal state
  const [buyingListing, setBuyingListing] = useState<Listing | null>(null);
  const [payMethod, setPayMethod] = useState<"contract" | "direct">("contract");
  const [directTxHash, setDirectTxHash] = useState("");
  const [agreedRules, setAgreedRules] = useState(false);
  const [txPending, setTxPending] = useState(false);

  // Info modals
  const [showAntiBanGuide, setShowAntiBanGuide] = useState(false);
  const [viewingSeller, setViewingSeller] = useState<Listing | null>(null);

  // Orders state
  const [orders, setOrders] = useState<EscrowOrder[]>([]);
  const [deliverCredsInput, setDeliverCredsInput] = useState<Record<number, string>>({});
  const [disputeUrlInput, setDisputeUrlInput] = useState<Record<number, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  // Sell form state
  const [sellTier, setSellTier] = useState<ClaudeTier>("Claude Pro");
  const [sellPlan, setSellPlan] = useState("Claude Pro 月卡 · 独享纯净号");
  const [sellRegion, setSellRegion] = useState("US 🇺🇸");
  const [sellPrice, setSellPrice] = useState("15");
  const [sellExpiry, setSellExpiry] = useState("2027-01-10");
  const [sellDelivery, setSellDelivery] = useState<"original_email" | "password_only">(
    "original_email"
  );
  const [sellNickname, setSellNickname] = useState("");
  const [sellTelegram, setSellTelegram] = useState("");
  const [sellPayoutAddress, setSellPayoutAddress] = useState("");

  const t = DICT[lang];

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const authHeaders = useCallback(
    (u: AuthUser | null): Record<string, string> =>
      u?.accessToken ? { Authorization: `Bearer ${u.accessToken}` } : {},
    []
  );

  const fetchListings = useCallback(async () => {
    try {
      const r = await fetch("/api/listings", { cache: "no-store" });
      const d = await r.json();
      if (Array.isArray(d.listings)) setListings(d.listings);
    } catch {
      // ignore
    }
  }, []);

  const fetchOrders = useCallback(
    async (u: AuthUser | null) => {
      if (!u?.accessToken) {
        setOrders([]);
        setIsAdmin(false);
        return;
      }
      try {
        const r = await fetch("/api/orders", {
          headers: authHeaders(u),
          cache: "no-store",
        });
        const d = await r.json();
        if (Array.isArray(d.orders)) setOrders(d.orders);
        setIsAdmin(Boolean(d.isAdmin));
      } catch {
        // ignore
      }
    },
    [authHeaders]
  );

  useEffect(() => {
    const saved = loadUserSession();
    if (saved) {
      setUser(saved);
      fetchOrders(saved);
    }
    fetchListings();
  }, [fetchListings, fetchOrders]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim() || authPassword.length < 6) {
      showToast(lang === "zh" ? "请输入有效邮箱且密码至少 6 位" : "Valid email & 6+ char password required");
      return;
    }
    setAuthLoading(true);
    if (authMode === "register") {
      const res = await signUpWithEmail(authEmail.trim(), authPassword);
      setAuthLoading(false);
      if (res.error) {
        showToast(res.error);
      } else if (res.needsConfirm) {
        showToast(
          lang === "zh"
            ? "注册成功，请去邮箱点击确认链接后再登录"
            : "Signed up! Please confirm your email, then sign in."
        );
        setAuthMode("login");
      } else if (res.user) {
        setUser(res.user);
        setShowAuthModal(false);
        setAuthPassword("");
        fetchOrders(res.user);
        showToast(lang === "zh" ? `欢迎加入，${res.user.email}` : `Welcome, ${res.user.email}`);
      }
    } else {
      const res = await signInWithEmail(authEmail.trim(), authPassword);
      setAuthLoading(false);
      if (res.error) {
        showToast(res.error);
      } else if (res.user) {
        setUser(res.user);
        setShowAuthModal(false);
        setAuthPassword("");
        fetchOrders(res.user);
        showToast(lang === "zh" ? `登录成功：${res.user.email}` : `Signed in: ${res.user.email}`);
      }
    }
  };

  const handleLogout = () => {
    clearUserSession();
    setUser(null);
    setOrders([]);
    setIsAdmin(false);
    showToast(lang === "zh" ? "已退出账号" : "Signed out");
  };

  const connectInjectedWallet = async () => {
    if (typeof window !== "undefined" && window.ethereum) {
      try {
        await ensureTargetNetwork();
        try {
          await window.ethereum.request({
            method: "wallet_requestPermissions",
            params: [{ eth_accounts: {} }],
          });
        } catch {
          // fallback
        }
        const accounts = (await window.ethereum.request({
          method: "eth_requestAccounts",
        })) as string[];
        if (accounts && accounts[0]) {
          setWalletAddress(accounts[0]);
          setShowWalletModal(false);
          showToast(
            lang === "zh"
              ? `已连接 BSC 钱包：${shortAddr(accounts[0])}`
              : `BSC Wallet connected: ${shortAddr(accounts[0])}`
          );
          return;
        }
      } catch {
        showToast(lang === "zh" ? "钱包连接已取消" : "Wallet connection cancelled");
        return;
      }
    }
    showToast(
      lang === "zh"
        ? "未检测到浏览器钱包插件，请改用手机 WalletConnect 扫码"
        : "No browser extension detected. Use WalletConnect QR instead."
    );
  };

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.accessToken) {
      setShowAuthModal(true);
      showToast(lang === "zh" ? "请先登录后再上架" : "Please sign in first");
      return;
    }
    const payoutAddr = (sellPayoutAddress.trim() || walletAddress || "").trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(payoutAddr)) {
      showToast(
        lang === "zh"
          ? "请填写有效的 BSC 收款地址（0x 开头，共 42 位）"
          : "Enter a valid 42-char BSC payout address"
      );
      return;
    }
    const price = parseFloat(sellPrice);
    if (isNaN(price) || price <= 0) return;

    try {
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(user),
        },
        body: JSON.stringify({
          tier: sellTier,
          planName: sellPlan.trim() || sellTier,
          region: sellRegion,
          priceUsdt: price,
          expiryDate: sellExpiry,
          deliveryType: sellDelivery,
          sellerAddress: payoutAddr,
          sellerName: sellNickname.trim() || user.email.split("@")[0],
          sellerTelegram: sellTelegram.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "上架失败");
        return;
      }
      setListings((prev) => [data.listing, ...prev]);
      setActiveTab("market");
      showToast(lang === "zh" ? "账号已上架（7 天自动过期）" : "Listing published");
    } catch {
      showToast(lang === "zh" ? "网络异常，请重试" : "Network error");
    }
  };

  const handleRemoveListing = async (id: string) => {
    if (!user?.accessToken) return;
    try {
      const res = await fetch(`/api/listings?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(user),
      });
      if (res.ok) {
        setListings((prev) => prev.filter((l) => l.id !== id));
        showToast(lang === "zh" ? "商品已下架" : "Listing removed");
      } else {
        const d = await res.json();
        showToast(d.error || "下架失败");
      }
    } catch {
      showToast("操作失败");
    }
  };

  const handleContractOrder = async () => {
    if (!buyingListing || !agreedRules || txPending) return;
    if (!user?.accessToken) {
      setShowAuthModal(true);
      showToast(lang === "zh" ? "请先登录账号，确保只有你能查看交付的账密" : "Please sign in first");
      return;
    }
    if (!walletAddress) {
      setShowWalletModal(true);
      return;
    }
    if (walletAddress.toLowerCase() === buyingListing.sellerAddress.toLowerCase()) {
      showToast(lang === "zh" ? "不能购买自己上架的账号" : "Cannot buy your own listing");
      return;
    }

    setTxPending(true);
    try {
      const { txHash } = await onChainCreateOrder(
        buyingListing.sellerAddress,
        buyingListing.priceUsdt,
        buyingListing.id,
        (m) => showToast(m)
      );

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(user),
        },
        body: JSON.stringify({
          listingId: buyingListing.id,
          buyerAddress: walletAddress,
          txHash,
          payMethod: "contract",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "订单记录核验失败");
        return;
      }
      setOrders((prev) => [data.order, ...prev]);
      setBuyingListing(null);
      setAgreedRules(false);
      setActiveTab("orders");
      showToast(
        lang === "zh"
          ? `✅ 链上核验通过！已锁入 ${data.order.amountUsdt} USDT，等待卖家发货。`
          : `✅ On-chain verified! Locked ${data.order.amountUsdt} USDT.`
      );
    } catch (err: unknown) {
      const msg =
        (err as { shortMessage?: string; message?: string })?.shortMessage ||
        (err as { message?: string })?.message ||
        "Transaction failed";
      showToast(lang === "zh" ? `链上交易未完成：${msg}` : `Tx failed: ${msg}`);
    } finally {
      setTxPending(false);
    }
  };

  const handleDirectOrder = async () => {
    if (!buyingListing || !agreedRules || txPending) return;
    if (!user?.accessToken) {
      setShowAuthModal(true);
      showToast(lang === "zh" ? "请先登录账号再提交订单" : "Please sign in first");
      return;
    }
    const cleanHash = directTxHash.trim();
    if (!/^0x[a-fA-F0-9]{64}$/.test(cleanHash)) {
      showToast(
        lang === "zh"
          ? "请粘贴完整的 66 位 BSC 交易哈希（0x 开头），系统将自动链上核验到账"
          : "Paste the full 66-char BSC TxHash (0x...) for automatic on-chain verification"
      );
      return;
    }

    setTxPending(true);
    try {
      showToast(lang === "zh" ? "正在通过 BSC 主网节点核验转账..." : "Verifying BSC transfer...");
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(user),
        },
        body: JSON.stringify({
          listingId: buyingListing.id,
          buyerAddress: walletAddress || user.email,
          txHash: cleanHash,
          payMethod: "direct",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "链上核验未通过");
        return;
      }
      setOrders((prev) => [data.order, ...prev]);
      setBuyingListing(null);
      setAgreedRules(false);
      setDirectTxHash("");
      setActiveTab("orders");
      showToast(
        lang === "zh"
          ? "✅ BSC 链上到账核验通过！已创建担保订单，等待卖家发货。"
          : "✅ BSC transfer verified! Order created."
      );
    } catch {
      showToast(lang === "zh" ? "提交失败，请重试" : "Submission failed");
    } finally {
      setTxPending(false);
    }
  };

  const callOrderAction = async (
    order: EscrowOrder,
    action: "deliver" | "confirm" | "dispute" | "resolve_refund" | "resolve_release",
    extra?: { credentials?: string; disputeEvidenceUrl?: string }
  ) => {
    if (!user?.accessToken) return;
    try {
      if (order.payMethod === "contract" && order.onChainOrderId) {
        if (action === "deliver") {
          showToast(lang === "zh" ? "请在钱包确认链上发货..." : "Confirm delivery on-chain...");
          await onChainMarkDelivered(order.onChainOrderId);
        } else if (action === "confirm") {
          showToast(lang === "zh" ? "请在钱包确认放款..." : "Confirm payout on-chain...");
          await onChainConfirmDelivery(order.onChainOrderId);
        } else if (action === "dispute" && extra?.disputeEvidenceUrl) {
          showToast(lang === "zh" ? "请在钱包确认发起争议..." : "Confirm dispute on-chain...");
          await onChainRaiseDispute(order.onChainOrderId, extra.disputeEvidenceUrl);
        } else if (action === "resolve_refund") {
          showToast(lang === "zh" ? "请在管理员钱包确认退款..." : "Confirm refund on-chain...");
          await onChainResolveDispute(order.onChainOrderId, true);
        } else if (action === "resolve_release") {
          showToast(lang === "zh" ? "请在管理员钱包确认放款..." : "Confirm release on-chain...");
          await onChainResolveDispute(order.onChainOrderId, false);
        }
      }

      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(user),
        },
        body: JSON.stringify({ id: order.id, action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "操作失败");
        return;
      }
      setOrders((prev) => prev.map((o) => (o.id === order.id ? data.order : o)));
      showToast(lang === "zh" ? "✅ 状态已更新" : "✅ Order updated");
    } catch (err: unknown) {
      const msg =
        (err as { shortMessage?: string; message?: string })?.shortMessage ||
        (err as { message?: string })?.message ||
        "操作失败";
      showToast(msg);
    }
  };

  const filteredListings = listings.filter((item) => {
    const matchTier = selectedTier === "All" || item.tier === selectedTier;
    const q = searchQuery.trim().toLowerCase();
    const matchQuery =
      !q ||
      item.tier.toLowerCase().includes(q) ||
      item.planName.toLowerCase().includes(q) ||
      item.region.toLowerCase().includes(q) ||
      item.sellerName.toLowerCase().includes(q);
    return matchTier && matchQuery;
  });

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413]">
      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border border-black/10 bg-[#141413] px-5 py-3.5 text-sm font-medium text-[#faf9f5] shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-[#d97757] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Editorial Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-black/[0.08] bg-[#faf9f5]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#d97757] font-editorial text-lg font-bold text-white">
              C
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-editorial text-xl font-semibold tracking-tight text-[#141413]">
                ClaudeHub
              </span>
              <span className="hidden rounded border border-black/10 bg-[#f2efe9] px-2 py-0.5 text-xs font-medium text-[#5e5c57] sm:inline">
                BSC USDT Escrow
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAntiBanGuide(true)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-[#5e5c57] hover:bg-black/[0.04] hover:text-[#141413] transition"
            >
              {lang === "zh" ? "防封指南" : "Anti-Ban"}
            </button>

            <button
              onClick={() => setLang(lang === "zh" ? "en" : "zh")}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-[#5e5c57] hover:bg-black/[0.04] hover:text-[#141413] transition"
            >
              <Globe className="h-4 w-4" />
              {lang === "zh" ? "EN" : "中文"}
            </button>

            {user ? (
              <>
                <button
                  onClick={() => setShowWalletModal(true)}
                  className="hidden sm:flex items-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:border-black/25 transition"
                >
                  <Wallet className="h-3.5 w-3.5 text-[#d97757]" />
                  {walletAddress ? shortAddr(walletAddress) : t.connectWallet}
                </button>
                <div className="flex items-center gap-2 rounded-lg border border-black/10 bg-white px-3 py-1.5 text-xs font-medium">
                  <span className="max-w-[110px] truncate text-[#141413]">{user.email}</span>
                  {isAdmin && (
                    <span className="rounded bg-[#d97757]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#c56546]">
                      ADMIN
                    </span>
                  )}
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-0.5 text-[#8a8780] hover:text-[#b91c1c] transition"
                    title={lang === "zh" ? "退出登录" : "Sign out"}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={() => {
                  setAuthMode("login");
                  setShowAuthModal(true);
                }}
                className="flex items-center gap-1.5 rounded-lg btn-ink px-4 py-2 text-sm font-medium"
              >
                <User className="h-4 w-4" />
                {lang === "zh" ? "登录 / 注册" : "Sign In"}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-12">
        {/* Editorial Hero */}
        <section className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d97757]/30 bg-[#d97757]/10 px-4 py-1.5 text-xs font-semibold text-[#b85637]">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t.heroBadge}
          </div>
          <h1 className="font-editorial text-4xl font-semibold tracking-tight text-[#141413] sm:text-5xl leading-[1.16]">
            {t.heroTitle}
          </h1>
          <p className="mt-5 text-base leading-relaxed text-[#5e5c57] sm:text-lg">
            {t.heroDesc}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href={ESCROW_BSCSCAN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-[#141413] hover:border-black/25 transition"
            >
              <span className="h-2 w-2 rounded-full bg-[#16a34a]" />
              <span>{lang === "zh" ? "BSC 主网开源合约" : "BSC Mainnet Escrow"}</span>
              <code className="font-mono text-[#d97757]">{shortAddr(ESCROW_CONTRACT_ADDRESS)}</code>
              <ExternalLink className="h-3 w-3 text-[#8a8780]" />
            </a>
          </div>
        </section>

        {/* 4 Core Security Guarantees (Warm Editorial Grid) */}
        <section className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Lock,
              title: lang === "zh" ? "链上真实核验" : "On-Chain Verified",
              desc:
                lang === "zh"
                  ? "每一笔下单均经 BSC 主网节点实时核验哈希，杜绝假转账与重放。"
                  : "Every order is verified directly against BSC Mainnet receipts.",
            },
            {
              icon: ShieldCheck,
              title: lang === "zh" ? "账密仅买家可见" : "Private Delivery",
              desc:
                lang === "zh"
                  ? "开启数据库行级隔离，订单与发货账密仅买卖双方本人登录后可见。"
                  : "Row-level isolated orders—credentials are visible only to the buyer & seller.",
            },
            {
              icon: Clock,
              title: lang === "zh" ? "确认秒到 · 最晚 60 分" : "Instant or 60m Payout",
              desc:
                lang === "zh"
                  ? "首登 claude.ai 确认为 Pro 即完成交付，点确认秒到账或 60 分钟自动放款。"
                  : "Instant payout on confirm, or auto-release after 60m max.",
            },
            {
              icon: Scale,
              title: lang === "zh" ? "录屏 30 秒仲裁" : "30s Video Arbitration",
              desc:
                lang === "zh"
                  ? "一镜到底首登录屏为唯一凭证；卖家 24h 不发货买家可链上自助 100% 退 U。"
                  : "Uncut first-login video proof + 24h self-refund if undelivered.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-2xl editorial-card p-5">
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-[#f2efe9] text-[#d97757]">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-[#141413]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5e5c57]">{item.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Clean 4-Step Flow Strip */}
        <section className="mt-8 rounded-2xl border border-black/[0.08] bg-[#f2efe9]/70 p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial text-lg font-semibold text-[#141413]">
              {lang === "zh" ? "交易流程（4 步完成）" : "How It Works in 4 Steps"}
            </h2>
            <span className="text-xs font-semibold text-[#b85637]">
              {lang === "zh" ? "首月 0% 手续费 · 100% 归卖家" : "Launch Month: 0% Fee"}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {[
              {
                num: "01",
                icon: Upload,
                title: lang === "zh" ? "卖家登录上架" : "Seller Lists",
                desc: lang === "zh" ? "填 BSC 收款地址免费上架 Claude Pro。" : "List Claude Pro with BSC payout address.",
              },
              {
                num: "02",
                icon: Lock,
                title: lang === "zh" ? "链上锁 U 核验" : "Verified USDT Lock",
                desc: lang === "zh" ? "智能合约锁 U 或直转 BSC 核验哈希。" : "Lock USDT on-chain or verify BEP20 TxHash.",
              },
              {
                num: "03",
                icon: KeyRound,
                title: lang === "zh" ? "私有发货 & 60 分验号" : "Deliver & 60m Verify",
                desc: lang === "zh" ? "卖家填真实账密，买家录屏登 claude.ai。" : "Seller enters credentials; buyer verifies in 60m.",
              },
              {
                num: "04",
                icon: CheckCircle2,
                title: lang === "zh" ? "秒到账 / 极速仲裁" : "Instant Settlement",
                desc: lang === "zh" ? "点确认立刻到账，异常凭录屏 30 秒退 U。" : "Instant payout on confirm, or 30s dispute refund.",
              },
            ].map((s, i) => {
              const Icon = s.icon;
              return (
                <div key={s.num} className="relative rounded-xl bg-white p-4 border border-black/[0.06]">
                  <div className="flex items-center justify-between text-xs text-[#8a8780] mb-2">
                    <Icon className="h-4 w-4 text-[#d97757]" />
                    <span className="font-mono font-semibold">{s.num}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#141413]">{s.title}</div>
                  <div className="mt-1 text-xs text-[#5e5c57] leading-relaxed">{s.desc}</div>
                  {i < 3 && (
                    <ArrowRight className="hidden md:block absolute -right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8a8780] bg-[#faf9f5] rounded-full p-0.5 z-10" />
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Clean Underline Tabs */}
        <div className="mt-12 mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.08]">
          <div className="flex gap-6">
            <button
              onClick={() => setActiveTab("market")}
              className={`pb-3.5 text-sm font-semibold border-b-2 transition ${
                activeTab === "market"
                  ? "border-[#d97757] text-[#141413]"
                  : "border-transparent text-[#8a8780] hover:text-[#141413]"
              }`}
            >
              {t.tabMarket} ({listings.length})
            </button>
            <button
              onClick={() => setActiveTab("sell")}
              className={`flex items-center gap-1.5 pb-3.5 text-sm font-semibold border-b-2 transition ${
                activeTab === "sell"
                  ? "border-[#d97757] text-[#141413]"
                  : "border-transparent text-[#8a8780] hover:text-[#141413]"
              }`}
            >
              <Plus className="h-4 w-4" />
              {t.tabSell}
            </button>
            <button
              onClick={() => setActiveTab("orders")}
              className={`flex items-center gap-1.5 pb-3.5 text-sm font-semibold border-b-2 transition ${
                activeTab === "orders"
                  ? "border-[#d97757] text-[#141413]"
                  : "border-transparent text-[#8a8780] hover:text-[#141413]"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              {lang === "zh" ? "我的担保订单" : "My Orders"}
              {orders.length > 0 && (
                <span className="rounded-full bg-[#d97757] px-2 py-0.5 text-[11px] text-white">
                  {orders.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* TAB 1: MARKETPLACE */}
        {activeTab === "market" && (
          <div>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {TIERS.map((tier) => {
                  const isSoon = tier === "Claude Max 5x" || tier === "Claude Max 20x";
                  return (
                    <button
                      key={tier}
                      disabled={isSoon}
                      onClick={() => !isSoon && setSelectedTier(tier)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-medium transition flex items-center gap-1.5 ${
                        isSoon
                          ? "border border-black/[0.05] bg-[#f2efe9]/60 text-[#8a8780] cursor-not-allowed"
                          : selectedTier === tier
                            ? "bg-[#141413] text-[#faf9f5]"
                            : "border border-black/10 bg-white text-[#5e5c57] hover:text-[#141413]"
                      }`}
                    >
                      <span>{tier === "All" ? t.allTiers : tier}</span>
                      {isSoon && (
                        <span className="rounded bg-black/[0.06] px-1.5 py-0.5 text-[10px]">
                          {lang === "zh" ? "待上市" : "Soon"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8780]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full rounded-lg border border-black/10 bg-white py-2 pl-10 pr-4 text-sm text-[#141413] placeholder-[#8a8780] focus:border-[#d97757] focus:outline-none"
                />
              </div>
            </div>

            {filteredListings.length === 0 ? (
              <div className="mx-auto max-w-xl rounded-2xl editorial-card p-10 text-center">
                <span className="inline-block rounded-full bg-[#d97757]/10 px-3 py-1 text-xs font-semibold text-[#b85637]">
                  {lang === "zh" ? "首批种子卖家招募中" : "Recruiting First Sellers"}
                </span>
                <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#141413]">
                  {lang === "zh"
                    ? "上线首月 0% 手续费，成交 100% 归卖家"
                    : "Launch Month: 0% Fee · 100% to Sellers"}
                </h3>
                <p className="mt-2 text-sm text-[#5e5c57] leading-relaxed">
                  {lang === "zh"
                    ? "目前货架虚位以待。如果你手上有闲置的 Claude Pro 账号，立即登录免费上架，60 分钟极速回款 USDT。"
                    : "Have an idle Claude Pro account? Sign in and list free with 0% fee and 60m USDT payout."}
                </p>
                <button
                  onClick={() => setActiveTab("sell")}
                  className="mt-6 rounded-lg btn-terracotta px-6 py-2.5 text-sm font-medium"
                >
                  {lang === "zh" ? "立即免费上架 Claude Pro" : "List Claude Pro Free"}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredListings.map((item) => {
                  const isOwner = Boolean(user && item.sellerUserId === user.id);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-2xl editorial-card p-6"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="inline-block rounded bg-[#f2efe9] px-2.5 py-0.5 text-xs font-medium text-[#5e5c57]">
                              {item.tier} · {item.region}
                            </span>
                            <h3 className="mt-2.5 text-base font-semibold text-[#141413] leading-snug">
                              {item.planName}
                            </h3>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-2xl font-semibold tracking-tight text-[#141413]">
                              {item.priceUsdt}
                              <span className="ml-1 text-xs font-medium text-[#8a8780]">USDT</span>
                            </div>
                            <div className="text-xs text-[#8a8780] line-through">
                              ${item.originalPriceUsdt}
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
                          <span className="rounded bg-[#f2efe9] px-2.5 py-1 text-[#141413]">
                            {item.deliveryType === "original_email"
                              ? t.originalEmail
                              : t.passwordOnly}
                          </span>
                          <span className="rounded bg-[#e8f5e9] px-2.5 py-1 font-medium text-[#1b5e20]">
                            {t.warrantyFirstLogin}
                          </span>
                          <span className="rounded bg-[#f2efe9] px-2.5 py-1 text-[#5e5c57]">
                            {t.expiry}: {item.expiryDate}
                          </span>
                        </div>
                      </div>

                      <div className="mt-6 border-t border-black/[0.06] pt-4">
                        <div className="mb-4 flex items-center justify-between text-xs text-[#5e5c57]">
                          <button
                            type="button"
                            onClick={() => setViewingSeller(item)}
                            className="flex items-center gap-1 font-semibold text-[#141413] hover:text-[#d97757] transition"
                          >
                            <span>{item.sellerName}</span>
                            {item.verifiedSeller && (
                              <BadgeCheck className="h-3.5 w-3.5 text-[#d97757]" />
                            )}
                          </button>
                          <span>
                            ★ {item.sellerRating} · {item.sellerDeals} {t.deals}
                          </span>
                        </div>

                        {isOwner ? (
                          <button
                            onClick={() => handleRemoveListing(item.id)}
                            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-black/15 bg-white py-2.5 text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {lang === "zh" ? "下架我的商品" : "Remove My Listing"}
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              if (!user) {
                                setShowAuthModal(true);
                                showToast(
                                  lang === "zh"
                                    ? "请先登录账号，确保发货账密仅你本人可见"
                                    : "Sign in first so delivered credentials stay private"
                                );
                                return;
                              }
                              setBuyingListing(item);
                              setAgreedRules(false);
                            }}
                            className="w-full rounded-lg btn-terracotta py-2.5 text-sm font-medium"
                          >
                            {t.buyNow}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SELL ACCOUNT */}
        {activeTab === "sell" && (
          <div className="mx-auto max-w-xl rounded-2xl editorial-card p-7">
            <h2 className="font-editorial text-2xl font-semibold text-[#141413]">
              {t.sellTitle}
            </h2>
            <p className="mt-1.5 text-sm text-[#5e5c57]">{t.sellDesc}</p>

            {!user ? (
              <div className="mt-6 rounded-xl bg-[#f2efe9]/70 p-8 text-center">
                <User className="mx-auto h-8 w-8 text-[#d97757]" />
                <h3 className="mt-3 text-base font-semibold text-[#141413]">
                  {lang === "zh" ? "请先登录 / 注册账号" : "Sign In to List"}
                </h3>
                <p className="mt-1 text-sm text-[#5e5c57]">
                  {lang === "zh"
                    ? "登录后即可绑定自己的 BSC 收款地址并管理发货订单。"
                    : "Sign in to bind your BSC payout address and manage deliveries."}
                </p>
                <button
                  onClick={() => {
                    setAuthMode("login");
                    setShowAuthModal(true);
                  }}
                  className="mt-5 rounded-lg btn-ink px-6 py-2.5 text-sm font-medium"
                >
                  {lang === "zh" ? "立即登录 / 注册" : "Sign In / Sign Up"}
                </button>
              </div>
            ) : (
              <form onSubmit={handlePublishListing} className="mt-6 space-y-4 text-sm">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                    {lang === "zh"
                      ? "BSC 收款钱包地址（0x 开头 42 位，成交 100% 打入此地址）"
                      : "BSC USDT Payout Address (0x...)"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="0x..."
                    value={sellPayoutAddress || walletAddress || ""}
                    onChange={(e) => setSellPayoutAddress(e.target.value)}
                    className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 font-mono text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                      {lang === "zh" ? "卖家昵称" : "Seller Nickname"}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Alex_US"
                      value={sellNickname}
                      onChange={(e) => setSellNickname(e.target.value)}
                      className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                      {lang === "zh" ? "Telegram（方便发货联系）" : "Telegram Handle"}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="@username"
                      value={sellTelegram}
                      onChange={(e) => setSellTelegram(e.target.value)}
                      className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                      {lang === "zh" ? "Claude 套餐" : "Claude Tier"}
                    </label>
                    <select
                      value={sellTier}
                      onChange={(e) => setSellTier(e.target.value as ClaudeTier)}
                      className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                    >
                      <option value="Claude Pro">Claude Pro</option>
                      <option value="Claude Max 5x" disabled>
                        Claude Max 5x ({lang === "zh" ? "待上市" : "Soon"})
                      </option>
                      <option value="Claude Max 20x" disabled>
                        Claude Max 20x ({lang === "zh" ? "待上市" : "Soon"})
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                      Region
                    </label>
                    <select
                      value={sellRegion}
                      onChange={(e) => setSellRegion(e.target.value)}
                      className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                    >
                      <option value="US 🇺🇸">US 🇺🇸</option>
                      <option value="UK 🇬🇧">UK 🇬🇧</option>
                      <option value="CA 🇨🇦">CA 🇨🇦</option>
                      <option value="EU 🇪🇺">EU 🇪🇺</option>
                      <option value="SG 🇸🇬">SG 🇸🇬</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                    {lang === "zh" ? "商品标题" : "Listing Title"}
                  </label>
                  <input
                    type="text"
                    required
                    value={sellPlan}
                    onChange={(e) => setSellPlan(e.target.value)}
                    className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                      {lang === "zh" ? "售价 (USDT)" : "Price (USDT)"}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      required
                      value={sellPrice}
                      onChange={(e) => setSellPrice(e.target.value)}
                      className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                      {lang === "zh" ? "订阅到期日" : "Expiry Date"}
                    </label>
                    <input
                      type="date"
                      required
                      value={sellExpiry}
                      onChange={(e) => setSellExpiry(e.target.value)}
                      className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                      {lang === "zh" ? "交付方式" : "Delivery"}
                    </label>
                    <select
                      value={sellDelivery}
                      onChange={(e) =>
                        setSellDelivery(e.target.value as "original_email" | "password_only")
                      }
                      className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                    >
                      <option value="original_email">{t.originalEmail}</option>
                      <option value="password_only">{t.passwordOnly}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5e5c57]">
                      {lang === "zh" ? "交付标准" : "Standard"}
                    </label>
                    <div className="rounded-lg border border-black/[0.08] bg-[#e8f5e9]/60 px-3.5 py-2.5 text-xs font-medium text-[#1b5e20]">
                      {t.warrantyFirstLogin}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full rounded-lg btn-terracotta py-3 text-sm font-medium"
                >
                  {t.publishBtn}
                </button>
              </form>
            )}
          </div>
        )}

        {/* TAB 3: PRIVATE ESCROW ORDERS */}
        {activeTab === "orders" && (
          <div className="mx-auto max-w-4xl">
            {!user ? (
              <div className="rounded-2xl editorial-card p-10 text-center">
                <Lock className="mx-auto h-8 w-8 text-[#d97757]" />
                <h3 className="mt-3 font-editorial text-xl font-semibold text-[#141413]">
                  {lang === "zh" ? "登录后查看你的私密订单" : "Sign In to View Your Private Orders"}
                </h3>
                <p className="mt-1.5 text-sm text-[#5e5c57]">
                  {lang === "zh"
                    ? "为保护账号密码安全，订单仅对买卖双方本人可见。"
                    : "For credential security, orders are strictly private to the buyer and seller."}
                </p>
                <button
                  onClick={() => {
                    setAuthMode("login");
                    setShowAuthModal(true);
                  }}
                  className="mt-5 rounded-lg btn-ink px-6 py-2.5 text-sm font-medium"
                >
                  {lang === "zh" ? "立即登录" : "Sign In"}
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl editorial-card p-10 text-center text-sm text-[#5e5c57]">
                {t.noOrders}
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const isBuyer = order.buyerUserId === user.id;
                  const isSeller = order.sellerUserId === user.id;

                  return (
                    <div key={order.id} className="rounded-2xl editorial-card p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.07] pb-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs text-[#8a8780]">#{order.id}</span>
                          <span className="font-semibold text-[#141413]">
                            {order.listing.planName}
                          </span>
                          <span className="rounded bg-[#f2efe9] px-2 py-0.5 text-[11px] font-medium text-[#5e5c57]">
                            {isBuyer
                              ? lang === "zh"
                                ? "我是买家"
                                : "Buyer"
                              : isSeller
                                ? lang === "zh"
                                  ? "我是卖家"
                                  : "Seller"
                                : "Admin"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-[#141413]">
                            {order.amountUsdt} USDT
                          </span>
                          <span
                            className={`rounded-full px-3 py-0.5 text-xs font-medium ${
                              order.status === "Completed"
                                ? "bg-[#e8f5e9] text-[#1b5e20]"
                                : order.status === "Disputed"
                                  ? "bg-[#fff3e0] text-[#e65100]"
                                  : order.status === "Refunded"
                                    ? "bg-[#fef2f2] text-[#b91c1c]"
                                    : "bg-[#f2efe9] text-[#141413]"
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#5e5c57]">
                        <a
                          href={`https://bscscan.com/tx/${order.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[#d97757] hover:underline"
                        >
                          Tx: {shortAddr(order.txHash)}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <span>
                          {order.payMethod === "contract"
                            ? lang === "zh"
                              ? "链上合约担保"
                              : "Smart Contract"
                            : lang === "zh"
                              ? "平台直转担保"
                              : "Direct BSC Escrow"}
                        </span>
                      </div>

                      {/* Funded: ONLY seller sees real credentials delivery input */}
                      {order.status === "Funded" && (
                        <div className="mt-4 rounded-xl bg-[#f2efe9]/70 p-4">
                          {isSeller || isAdmin ? (
                            <div className="space-y-3">
                              <div className="text-xs font-semibold text-[#141413]">
                                {lang === "zh"
                                  ? "买家付款已链上核验通过！请填写真实的 Claude 账号、密码（及原邮信息）交付："
                                  : "Payment verified on-chain! Enter real Claude credentials to deliver:"}
                              </div>
                              <textarea
                                rows={2}
                                placeholder={
                                  lang === "zh"
                                    ? "例如：Claude 邮箱 / 密码 / 原邮登录信息..."
                                    : "e.g. Claude email / password / original email access..."
                                }
                                value={deliverCredsInput[order.id] || ""}
                                onChange={(e) =>
                                  setDeliverCredsInput({
                                    ...deliverCredsInput,
                                    [order.id]: e.target.value,
                                  })
                                }
                                className="w-full rounded-lg border border-black/15 bg-white p-3 text-xs font-mono text-[#141413] focus:border-[#d97757] focus:outline-none"
                              />
                              <button
                                onClick={() =>
                                  callOrderAction(order, "deliver", {
                                    credentials: deliverCredsInput[order.id] || "",
                                  })
                                }
                                className="rounded-lg btn-ink px-4 py-2 text-xs font-medium"
                              >
                                {lang === "zh" ? "确认交付账密" : "Deliver Credentials"}
                              </button>
                            </div>
                          ) : (
                            <p className="text-xs text-[#5e5c57]">
                              {lang === "zh"
                                ? "USDT 已核验锁入担保，等待卖家填写真实账密发货（超时 24h 可链上自助退 U）。"
                                : "USDT verified in escrow. Waiting for seller to deliver credentials."}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Delivered: Buyer sees credentials + Confirm / Dispute */}
                      {order.status === "Delivered" && (
                        <div className="mt-4 space-y-3.5 rounded-xl bg-[#f2efe9]/70 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#141413] flex items-center gap-1.5">
                              <KeyRound className="h-4 w-4 text-[#d97757]" />
                              {lang === "zh" ? "卖家已发货（60 分钟验号期）" : "Delivered (60m Verify)"}
                            </span>
                            <button
                              onClick={() => setShowAntiBanGuide(true)}
                              className="text-[#d97757] hover:underline font-medium"
                            >
                              {lang === "zh" ? "登录前必看：防封指南" : "Read Anti-Ban Guide"}
                            </button>
                          </div>

                          <div className="rounded-lg border border-black/10 bg-white p-3 font-mono text-xs whitespace-pre-wrap text-[#141413]">
                            {order.credentials}
                          </div>

                          {(isBuyer || isAdmin) && (
                            <div className="flex flex-wrap items-center gap-2.5 pt-1">
                              <button
                                onClick={() => callOrderAction(order, "confirm")}
                                className="rounded-lg btn-terracotta px-4 py-2 text-xs font-medium"
                              >
                                {lang === "zh"
                                  ? `确认收货（${order.amountUsdt} USDT 秒到卖家）`
                                  : `Confirm Delivery (${order.amountUsdt} USDT)`}
                              </button>

                              {isBuyer && (
                                <div className="flex flex-1 items-center gap-2 min-w-[240px]">
                                  <input
                                    type="url"
                                    placeholder={
                                      lang === "zh"
                                        ? "异常请粘贴一镜到底录屏链接 (https://...)"
                                        : "Paste uncut video proof URL (https://...)"
                                    }
                                    value={disputeUrlInput[order.id] || ""}
                                    onChange={(e) =>
                                      setDisputeUrlInput({
                                        ...disputeUrlInput,
                                        [order.id]: e.target.value,
                                      })
                                    }
                                    className="flex-1 rounded-lg border border-black/15 bg-white px-3 py-2 text-xs focus:border-[#d97757] focus:outline-none"
                                  />
                                  <button
                                    onClick={() =>
                                      callOrderAction(order, "dispute", {
                                        disputeEvidenceUrl: disputeUrlInput[order.id] || "",
                                      })
                                    }
                                    className="flex items-center gap-1 rounded-lg border border-[#d97757]/40 bg-white px-3 py-2 text-xs font-medium text-[#b85637] hover:bg-[#fff8f5]"
                                  >
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    {lang === "zh" ? "发起争议" : "Dispute"}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Disputed: ONLY Admin sees Arbitrator buttons */}
                      {order.status === "Disputed" && (
                        <div className="mt-4 space-y-3 rounded-xl border border-[#d97757]/30 bg-[#fff8f5] p-4">
                          <div className="flex items-center gap-2 text-xs font-medium text-[#b85637]">
                            <FileVideo className="h-4 w-4" />
                            <span>{lang === "zh" ? "录屏凭证：" : "Video Proof:"}</span>
                            <a
                              href={order.disputeEvidenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline break-all"
                            >
                              {order.disputeEvidenceUrl}
                            </a>
                          </div>
                          {isAdmin ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => callOrderAction(order, "resolve_refund")}
                                className="rounded-lg bg-[#b91c1c] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
                              >
                                {lang === "zh" ? "管理员仲裁：退 100% 给买家" : "Refund Buyer (100%)"}
                              </button>
                              <button
                                onClick={() => callOrderAction(order, "resolve_release")}
                                className="rounded-lg bg-[#15803d] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
                              >
                                {lang === "zh" ? "管理员仲裁：放款给卖家" : "Release to Seller"}
                              </button>
                            </div>
                          ) : (
                            <p className="text-xs text-[#5e5c57]">
                              {lang === "zh"
                                ? "资金已冻结，等待平台管理员核验录屏后执行仲裁。"
                                : "Funds frozen. Waiting for arbitrator review."}
                            </p>
                          )}
                        </div>
                      )}

                      {order.status === "Completed" && (
                        <div className="mt-3 text-xs font-medium text-[#1b5e20]">
                          ✓{" "}
                          {lang === "zh"
                            ? `订单已完成结算：${order.amountUsdt} USDT（首月 0% 手续费）。`
                            : `Settled: ${order.amountUsdt} USDT (0% launch fee).`}
                        </div>
                      )}
                      {order.status === "Refunded" && (
                        <div className="mt-3 text-xs font-medium text-[#b91c1c]">
                          ↺{" "}
                          {lang === "zh"
                            ? `争议退款完成：${order.amountUsdt} USDT 已退回买家。`
                            : `Refunded: ${order.amountUsdt} USDT returned to buyer.`}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Editorial FAQ */}
        <section className="mt-16 border-t border-black/[0.08] pt-12">
          <div className="mb-8 text-center">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#d97757]">
              FAQ · {lang === "zh" ? "安全机制" : "Security"}
            </span>
            <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#141413]">
              {lang === "zh"
                ? "买卖双方的核心风险，我们如何兜底？"
                : "How We Protect Both Buyers & Sellers"}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-2xl editorial-card p-6">
              <h3 className="mb-4 font-editorial text-lg font-semibold text-[#141413]">
                {lang === "zh" ? "买家保障" : "For Buyers"}
              </h3>
              <div className="space-y-3 text-sm text-[#5e5c57] leading-relaxed">
                <p>
                  <strong className="text-[#141413]">1. 假号 / 密码错：</strong>
                  {lang === "zh"
                    ? "60 分钟内凭一镜到底首登录屏发起争议，30 秒仲裁退 100% USDT。"
                    : "Submit an uncut first-login video within 60m for a 100% refund."}
                </p>
                <p>
                  <strong className="text-[#141413]">2. 账密隐私保护：</strong>
                  {lang === "zh"
                    ? "数据库开启行级隔离（RLS），交付账密仅买家与卖家本人可见。"
                    : "Database RLS ensures credentials are private to buyer & seller."}
                </p>
                <p>
                  <strong className="text-[#141413]">3. 卖家不发货：</strong>
                  {lang === "zh"
                    ? "合约内置 24 小时超时自退，资金永不卡死。"
                    : "24h self-refund built into the smart contract."}
                </p>
              </div>
            </div>

            <div className="rounded-2xl editorial-card p-6">
              <h3 className="mb-4 font-editorial text-lg font-semibold text-[#141413]">
                {lang === "zh" ? "卖家保障" : "For Sellers"}
              </h3>
              <div className="space-y-3 text-sm text-[#5e5c57] leading-relaxed">
                <p>
                  <strong className="text-[#141413]">1. 防假付款：</strong>
                  {lang === "zh"
                    ? "每一笔订单均由后端直连 BSC 主网节点核验真实到账哈希。"
                    : "Backend verifies every BSC Mainnet payment receipt on-chain."}
                </p>
                <p>
                  <strong className="text-[#141413]">2. 防恶意白嫖：</strong>
                  {lang === "zh"
                    ? "无一镜到底首登录屏直接判卖家赢；登录即交付，后续封号与卖家无关。"
                    : "No uncut first-login video = seller wins. Login completes delivery."}
                </p>
                <p>
                  <strong className="text-[#141413]">3. 极速回款：</strong>
                  {lang === "zh"
                    ? "买家点确认秒到账，最晚 60 分钟自动放款，首月 0% 手续费。"
                    : "Instant payout on confirm, or 60m max auto-release (0% fee)."}
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-black/[0.07] py-8 text-center text-xs text-[#8a8780]">
        ClaudeHub · Non-Custodial BSC USDT Escrow ·{" "}
        <a
          href={ESCROW_BSCSCAN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-[#141413]"
        >
          {shortAddr(ESCROW_CONTRACT_ADDRESS)}
        </a>
      </footer>

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl border border-black/10">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-semibold text-[#141413]">
                {authMode === "login"
                  ? lang === "zh"
                    ? "邮箱登录"
                    : "Sign In"
                  : lang === "zh"
                    ? "免费注册账号"
                    : "Create Account"}
              </h3>
              <button
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1.5 text-[#8a8780] hover:bg-black/5 hover:text-[#141413]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5e5c57]">
                  {lang === "zh" ? "电子邮箱" : "Email"}
                </label>
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5e5c57]">
                  {lang === "zh" ? "密码（至少 6 位）" : "Password (6+ chars)"}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full rounded-lg border border-black/15 bg-[#faf9f5] px-3.5 py-2.5 text-sm focus:border-[#d97757] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg btn-terracotta py-2.5 text-sm font-medium disabled:opacity-50"
              >
                {authLoading
                  ? "..."
                  : authMode === "login"
                    ? lang === "zh"
                      ? "立即登录"
                      : "Sign In"
                    : lang === "zh"
                      ? "免费注册"
                      : "Create Account"}
              </button>
            </form>
            <div className="mt-4 text-center text-xs text-[#5e5c57]">
              <button
                type="button"
                onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
                className="text-[#d97757] font-medium hover:underline"
              >
                {authMode === "login"
                  ? lang === "zh"
                    ? "没有账号？点此免费注册"
                    : "Need an account? Sign up"
                  : lang === "zh"
                    ? "已有账号？返回登录"
                    : "Already have an account? Sign in"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wallet Modal */}
      {showWalletModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl border border-black/10">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-semibold text-[#141413]">
                {lang === "zh" ? "连接 BSC 钱包" : "Connect BSC Wallet"}
              </h3>
              <button
                onClick={() => setShowWalletModal(false)}
                className="rounded-lg p-1.5 text-[#8a8780] hover:bg-black/5 hover:text-[#141413]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {walletAddress && (
              <div className="mt-4 flex items-center justify-between rounded-xl bg-[#f2efe9] px-4 py-3 text-xs">
                <span className="font-mono font-semibold text-[#141413]">
                  {shortAddr(walletAddress)}
                </span>
                <button
                  onClick={async () => {
                    await disconnectWalletProvider();
                    setWalletAddress(null);
                    setShowWalletModal(false);
                    showToast(lang === "zh" ? "已断开钱包" : "Disconnected");
                  }}
                  className="rounded bg-[#b91c1c] px-3 py-1 text-white font-medium"
                >
                  {lang === "zh" ? "断开" : "Disconnect"}
                </button>
              </div>
            )}

            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={connectInjectedWallet}
                className="w-full rounded-lg btn-ink py-3 text-sm font-medium"
              >
                {lang === "zh"
                  ? "连接浏览器钱包插件 (MetaMask / OKX)"
                  : "Browser Extension (MetaMask / OKX)"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    setShowWalletModal(false);
                    const addr = await connectWalletConnect();
                    setWalletAddress(addr);
                    showToast(`✅ ${shortAddr(addr)}`);
                  } catch {
                    showToast(lang === "zh" ? "扫码已取消" : "Cancelled");
                  }
                }}
                className="w-full rounded-lg border border-black/15 bg-white py-3 text-sm font-medium text-[#141413] hover:bg-[#f2efe9] transition"
              >
                {lang === "zh"
                  ? "WalletConnect 手机钱包扫码连接"
                  : "WalletConnect Mobile QR"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Seller Profile Modal */}
      {viewingSeller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-7 shadow-2xl border border-black/10">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#141413] flex items-center gap-1.5">
                  {viewingSeller.sellerName}
                  {viewingSeller.verifiedSeller && (
                    <BadgeCheck className="h-5 w-5 text-[#d97757]" />
                  )}
                </h3>
                <p className="mt-1 font-mono text-xs text-[#8a8780]">
                  {viewingSeller.sellerAddress}
                </p>
              </div>
              <button
                onClick={() => setViewingSeller(null)}
                className="rounded-lg p-1.5 text-[#8a8780] hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-[#faf9f5] p-3 border border-black/[0.06]">
                <div className="text-lg font-semibold">{viewingSeller.sellerDeals}</div>
                <div className="text-xs text-[#8a8780]">{lang === "zh" ? "成交" : "Deals"}</div>
              </div>
              <div className="rounded-xl bg-[#faf9f5] p-3 border border-black/[0.06]">
                <div className="text-lg font-semibold">★ {viewingSeller.sellerRating}</div>
                <div className="text-xs text-[#8a8780]">{lang === "zh" ? "评分" : "Rating"}</div>
              </div>
              <div className="rounded-xl bg-[#faf9f5] p-3 border border-black/[0.06]">
                <div className="text-lg font-semibold text-[#1b5e20]">0.0%</div>
                <div className="text-xs text-[#8a8780]">{lang === "zh" ? "争议率" : "Disputes"}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Anti-Ban Guide Modal */}
      {showAntiBanGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-7 shadow-2xl border border-black/10">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-semibold text-[#141413]">
                {lang === "zh" ? "Claude 防封登录指南" : "Claude Anti-Ban Guide"}
              </h3>
              <button
                onClick={() => setShowAntiBanGuide(false)}
                className="rounded-lg p-1.5 text-[#8a8780] hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-[#5e5c57] leading-relaxed">
              <div className="rounded-xl bg-[#faf9f5] p-3.5 border border-black/[0.06]">
                <strong className="text-[#141413]">1. 使用干净静态住宅 IP：</strong>
                严禁使用免费公共机场或万人共享节点登录 claude.ai。
              </div>
              <div className="rounded-xl bg-[#faf9f5] p-3.5 border border-black/[0.06]">
                <strong className="text-[#141413]">2. 匹配账号地区：</strong>
                美国号用美国节点，英国号用英国节点，切勿频繁跨国切 IP。
              </div>
              <div className="rounded-xl bg-[#faf9f5] p-3.5 border border-black/[0.06]">
                <strong className="text-[#141413]">3. 纯净浏览器 + 首登录屏：</strong>
                新建独立 Chrome Profile，查看账密前务必开启一镜到底录屏。
              </div>
              <div className="rounded-xl bg-[#faf9f5] p-3.5 border border-black/[0.06]">
                <strong className="text-[#141413]">4. 拿到原邮立刻改密：</strong>
                验证无误后第一时间修改原邮箱与 Claude 密码。
              </div>
            </div>
            <button
              onClick={() => setShowAntiBanGuide(false)}
              className="mt-5 w-full rounded-lg btn-ink py-2.5 text-sm font-medium"
            >
              {lang === "zh" ? "我知道了" : "Got It"}
            </button>
          </div>
        </div>
      )}

      {/* Dual-Channel Buy Modal */}
      {buyingListing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-7 shadow-2xl border border-black/10 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-semibold text-[#141413]">
                {t.modalTitle}
              </h3>
              <button
                onClick={() => setBuyingListing(null)}
                className="rounded-lg p-1.5 text-[#8a8780] hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-[#faf9f5] p-4 border border-black/[0.07]">
              <div className="flex justify-between font-semibold text-[#141413]">
                <span>{buyingListing.planName}</span>
                <span className="text-[#d97757]">{buyingListing.priceUsdt} USDT</span>
              </div>
              <div className="mt-1 text-xs text-[#8a8780]">
                Seller: {buyingListing.sellerName} ({shortAddr(buyingListing.sellerAddress)})
              </div>
            </div>

            {/* Method Switcher */}
            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-[#f2efe9] p-1">
              <button
                type="button"
                onClick={() => setPayMethod("contract")}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  payMethod === "contract"
                    ? "bg-white text-[#141413] shadow-sm"
                    : "text-[#5e5c57] hover:text-[#141413]"
                }`}
              >
                {lang === "zh" ? "智能合约锁 U（推荐 · 0 托管）" : "Smart Contract (0% Custody)"}
              </button>
              <button
                type="button"
                onClick={() => setPayMethod("direct")}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  payMethod === "direct"
                    ? "bg-white text-[#141413] shadow-sm"
                    : "text-[#5e5c57] hover:text-[#141413]"
                }`}
              >
                {lang === "zh" ? "交易所直转 BSC（链上自动核验）" : "Direct BSC Transfer"}
              </button>
            </div>

            {payMethod === "direct" && (
              <div className="mt-4 rounded-xl border border-black/10 bg-[#faf9f5] p-4 space-y-3 text-xs">
                <div className="font-semibold text-[#141413]">
                  {lang === "zh"
                    ? `请从币安/欧易向以下 BSC (BEP20) 地址转入 ${buyingListing.priceUsdt} USDT：`
                    : `Transfer ${buyingListing.priceUsdt} USDT (BEP20) to:`}
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-lg bg-white border border-black/10 px-3 py-2 font-mono text-[11px] break-all">
                    {PLATFORM_BSC_WALLET}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(PLATFORM_BSC_WALLET);
                      showToast(lang === "zh" ? "已复制地址" : "Copied");
                    }}
                    className="rounded-lg btn-ink px-3 py-2 text-white shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div>
                  <label className="mb-1 block text-[#5e5c57]">
                    {lang === "zh"
                      ? "粘贴完整 66 位 BSC 交易哈希（后端自动链上核验，假哈希无效）："
                      : "Paste full 66-char BSC TxHash (verified on-chain):"}
                  </label>
                  <input
                    type="text"
                    placeholder="0x..."
                    value={directTxHash}
                    onChange={(e) => setDirectTxHash(e.target.value)}
                    className="w-full rounded-lg border border-black/15 bg-white px-3 py-2 font-mono text-xs focus:border-[#d97757] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="mt-4 space-y-1.5 rounded-xl bg-[#fff8f5] border border-[#d97757]/25 p-4 text-xs leading-relaxed text-[#7c3f26]">
              <p>{t.rule1}</p>
              <p>{t.rule2}</p>
              <p>{t.rule3}</p>
            </div>

            <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-[#141413]">
              <input
                type="checkbox"
                checked={agreedRules}
                onChange={(e) => setAgreedRules(e.target.checked)}
                className="h-4 w-4 rounded accent-[#d97757]"
              />
              <span>
                {lang === "zh"
                  ? "我已阅读并同意以上 3 条担保与录屏仲裁规则"
                  : "I agree to the 3 escrow & video arbitration rules"}
              </span>
            </label>

            <div className="mt-5 flex gap-2.5">
              <button
                onClick={() => setBuyingListing(null)}
                className="flex-1 rounded-lg border border-black/15 bg-white py-2.5 text-sm font-medium text-[#141413] hover:bg-[#f2efe9]"
              >
                {t.cancel}
              </button>
              <button
                disabled={!agreedRules || txPending}
                onClick={payMethod === "contract" ? handleContractOrder : handleDirectOrder}
                className="flex-1 rounded-lg btn-terracotta py-2.5 text-sm font-medium disabled:opacity-40"
              >
                {txPending
                  ? lang === "zh"
                    ? "链上核验中..."
                    : "Verifying..."
                  : payMethod === "contract"
                    ? t.lockUsdt
                    : lang === "zh"
                      ? "链上核验并创建订单"
                      : "Verify & Create Order"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
