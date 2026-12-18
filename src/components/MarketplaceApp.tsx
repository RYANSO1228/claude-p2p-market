"use client";

import React, { useEffect, useState } from "react";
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

const shortAddr = (addr: string) =>
  addr.length > 14 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;

const TIERS: ("All" | ClaudeTier)[] = [
  "All",
  "Claude Pro",
  "Claude Max 5x",
  "Claude Max 20x",
];

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string }) => Promise<string[]>;
    };
  }
}

export default function MarketplaceApp() {
  const [lang, setLang] = useState<Lang>("zh");
  const [activeTab, setActiveTab] = useState<"market" | "sell" | "orders">("market");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [listings, setListings] = useState<Listing[]>(INITIAL_LISTINGS);
  const [selectedTier, setSelectedTier] = useState<"All" | ClaudeTier>("All");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal states
  const [buyingListing, setBuyingListing] = useState<Listing | null>(null);
  const [payMethod, setPayMethod] = useState<"contract" | "direct">("direct");
  const [directTxHash, setDirectTxHash] = useState("");
  const [agreedRules, setAgreedRules] = useState(false);
  const [txPending, setTxPending] = useState(false);
  const [showAntiBanGuide, setShowAntiBanGuide] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [manualWalletInput, setManualWalletInput] = useState("");
  const [viewingSeller, setViewingSeller] = useState<Listing | null>(null);

  // Orders state
  const [orders, setOrders] = useState<EscrowOrder[]>([]);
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

  useEffect(() => {
    const savedUser = loadUserSession();
    if (savedUser) setUser(savedUser);

    fetch("/api/listings")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.listings)) setListings(d.listings);
      })
      .catch(() => {});

    fetch("/api/orders")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.orders)) setOrders(d.orders);
      })
      .catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleConnectWallet = async () => {
    setShowWalletModal(true);
  };

  const connectInjectedWallet = async () => {
    if (typeof window !== "undefined" && window.ethereum) {
      try {
        await ensureTargetNetwork();
        const eth = window.ethereum as {
          request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
        };
        try {
          await eth.request({
            method: "wallet_requestPermissions",
            params: [{ eth_accounts: {} }],
          });
        } catch {
          // Some wallets don't support wallet_requestPermissions; fallback to eth_requestAccounts
        }
        const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
        if (accounts && accounts[0]) {
          setWalletAddress(accounts[0]);
          setShowWalletModal(false);
          showToast(
            lang === "zh"
              ? `已连接 BSC 钱包: ${shortAddr(accounts[0])}`
              : `BSC Wallet connected: ${shortAddr(accounts[0])}`
          );
          return;
        }
      } catch {
        showToast(
          lang === "zh" ? "钱包连接已取消，请重试" : "Wallet connection cancelled"
        );
        return;
      }
    }
    showToast(
      lang === "zh"
        ? "当前浏览器未装插件，请用下方【手机扫码】或【粘贴 BSC 地址】"
        : "No browser extension found. Scan QR with mobile wallet or paste BSC address below."
    );
  };

  const connectManualAddress = () => {
    const addr = manualWalletInput.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
      showToast(
        lang === "zh"
          ? "请输入有效的 BSC 钱包地址（0x 开头，共 42 位）"
          : "Please enter a valid 42-char BSC address starting with 0x"
      );
      return;
    }
    setWalletAddress(addr);
    setShowWalletModal(false);
    showToast(
      lang === "zh"
        ? `已绑定收款地址: ${shortAddr(addr)}（可直接上架账号）`
        : `Bound payout address: ${shortAddr(addr)}`
    );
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

  const PLATFORM_BSC_WALLET =
    process.env.NEXT_PUBLIC_PLATFORM_BSC_WALLET ||
    "0xd770d68447df342b9e533512f47acd2023e147a3";

  const handleDirectTransferOrder = async () => {
    if (!buyingListing || !agreedRules || txPending) return;
    const hash = directTxHash.trim();
    if (hash.length < 6) {
      showToast(
        lang === "zh"
          ? "请先填写你的 USDT 转账哈希（或交易单号后 6 位）"
          : "Please enter your USDT transfer TxHash (at least 6 chars)"
      );
      return;
    }

    setTxPending(true);
    try {
      const buyerId = user?.email || walletAddress || "Direct_Buyer";
      let createdOrder: EscrowOrder | null = null;
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listing: buyingListing,
          buyerAddress: buyerId,
          txHash: `DIRECT-BSC:${hash}`,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        createdOrder = data.order;
      }

      const newOrder: EscrowOrder = createdOrder || {
        id: orders.length + 1,
        listing: buyingListing,
        buyerAddress: buyerId,
        amountUsdt: buyingListing.priceUsdt,
        status: "Funded",
        createdAt: new Date().toISOString(),
        txHash: `DIRECT-BSC:${hash}`,
      };
      setOrders([newOrder, ...orders]);
      setBuyingListing(null);
      setAgreedRules(false);
      setDirectTxHash("");
      setActiveTab("orders");
      showToast(
        lang === "zh"
          ? `✅ 直转担保订单已提交！平台核对到账后将立刻通知卖家发货。`
          : `✅ Direct escrow order submitted! Seller will deliver once verified.`
      );
    } catch {
      showToast(lang === "zh" ? "提交失败，请重试" : "Submission failed, please retry");
    } finally {
      setTxPending(false);
    }
  };

  const handleCreateOrder = async () => {
    if (!buyingListing || !agreedRules || txPending) return;
    if (!walletAddress) {
      await handleConnectWallet();
      return;
    }
    if (
      walletAddress.toLowerCase() === buyingListing.sellerAddress.toLowerCase()
    ) {
      showToast(
        lang === "zh"
          ? "不能购买自己上架的账号，请切换另一个钱包测试下单！"
          : "You cannot buy your own listing. Please switch to another wallet."
      );
      return;
    }

    setTxPending(true);
    try {
      const { txHash, onChainOrderId } = await onChainCreateOrder(
        buyingListing.sellerAddress,
        buyingListing.priceUsdt,
        buyingListing.id,
        (statusMsg) => showToast(statusMsg)
      );

      let createdOrder: EscrowOrder | null = null;
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            listing: buyingListing,
            buyerAddress: walletAddress,
            txHash,
            onChainOrderId,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          createdOrder = data.order;
        }
      } catch {
        // Fallback
      }

      const newOrder: EscrowOrder = createdOrder || {
        id: orders.length + 1,
        onChainOrderId,
        listing: buyingListing,
        buyerAddress: walletAddress,
        amountUsdt: buyingListing.priceUsdt,
        status: "Funded",
        createdAt: new Date().toLocaleTimeString(),
        txHash,
      };
      setOrders([newOrder, ...orders]);
      setBuyingListing(null);
      setAgreedRules(false);
      setActiveTab("orders");
      showToast(
        lang === "zh"
          ? `✅ 链上锁 U 成功！已锁入 ${newOrder.amountUsdt} USDT 到合约 #${onChainOrderId}`
          : `✅ Locked ${newOrder.amountUsdt} USDT on-chain (Order #${onChainOrderId})`
      );
    } catch (err: unknown) {
      const msg = (err as { shortMessage?: string; message?: string })?.shortMessage ||
        (err as { message?: string })?.message ||
        "Transaction failed";
      showToast(lang === "zh" ? `链上交易未完成：${msg}` : `On-chain tx failed: ${msg}`);
    } finally {
      setTxPending(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim() || authPassword.length < 6) {
      showToast(lang === "zh" ? "请输入邮箱且密码至少 6 位" : "Enter valid email & 6+ char password");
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
            ? "注册成功！请去邮箱点击确认链接后再登录"
            : "Signed up! Please check your email to confirm, then sign in."
        );
        setAuthMode("login");
      } else if (res.user) {
        setUser(res.user);
        setShowAuthModal(false);
        setAuthPassword("");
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
        showToast(lang === "zh" ? `登录成功：${res.user.email}` : `Signed in: ${res.user.email}`);
      }
    }
  };

  const handleLogout = () => {
    clearUserSession();
    setUser(null);
    showToast(lang === "zh" ? "已退出账号登录" : "Signed out");
  };

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setShowAuthModal(true);
      showToast(lang === "zh" ? "请先登录账号后再上架！" : "Please sign in first!");
      return;
    }
    const payoutAddr = (sellPayoutAddress.trim() || walletAddress || "").trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(payoutAddr)) {
      showToast(
        lang === "zh"
          ? "请填写有效的 BSC 收款钱包地址（0x 开头，共 42 位）"
          : "Please enter a valid 42-char BSC payout address"
      );
      return;
    }
    const price = parseFloat(sellPrice);
    if (isNaN(price) || price <= 0) return;

    const payload = {
      tier: sellTier,
      planName: sellPlan.trim() || sellTier,
      region: sellRegion,
      priceUsdt: price,
      expiryDate: sellExpiry,
      deliveryType: sellDelivery,
      warranty: "first_login_only" as const,
      sellerAddress: payoutAddr,
      sellerName: sellNickname.trim() || user.email.split("@")[0],
      sellerTelegram: sellTelegram.trim(),
    };

    let createdListing: Listing | null = null;
    try {
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        createdListing = data.listing;
      }
    } catch {
      // Fallback
    }

    const newListing: Listing = createdListing || {
      id: `CLD-${1006 + listings.length}`,
      ...payload,
      originalPriceUsdt: Math.round(price * 1.3),
      sellerRating: 5.0,
      sellerDeals: 1,
      verifiedSeller: true,
      createdAt: lang === "zh" ? "刚刚" : "Just now",
      expiresInDays: 7,
    };

    setListings([newListing, ...listings]);
    setActiveTab("market");
    showToast(
      lang === "zh"
        ? "账号已上架（7 天后自动下架防僵尸帖）"
        : "Listing published (auto-expires in 7 days)"
    );
  };

  const updateOrder = (id: number, updater: (o: EscrowOrder) => EscrowOrder) => {
    let patched: EscrowOrder | null = null;
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        patched = updater(o);
        return patched;
      })
    );
    if (patched) {
      const { status, deliveredAt, credentials, disputeEvidenceUrl } = patched as EscrowOrder;
      fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          patch: { status, deliveredAt, credentials, disputeEvidenceUrl },
        }),
      }).catch(() => {});
    }
  };

  const warrantyLabel = () => t.warrantyFirstLogin;

  return (
    <div className="min-h-screen liquid-bg text-[#1d1d1f]">
      {/* Liquid Glass Floating Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-full liquid-glass-strong px-5 py-3 text-sm font-medium text-[#1d1d1f]">
          <CheckCircle2 className="h-4 w-4 text-[#34c759] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Floating Liquid Glass Apple Navbar */}
      <div className="sticky top-3 z-30 mx-auto max-w-6xl px-4">
        <header className="liquid-glass rounded-full px-5 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1d1d1f] text-base font-semibold text-white shadow-sm">
                C
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-xl font-semibold tracking-tight text-[#1d1d1f]">
                  ClaudeHub
                </span>
                <span className="hidden text-sm font-medium text-[#6e6e73] sm:inline">
                  USDT Escrow
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAntiBanGuide(true)}
                className="rounded-full px-4 py-2 text-sm font-medium text-[#1d1d1f] hover:bg-white/60 transition"
              >
                {lang === "zh" ? "防封指南" : "Anti-Ban"}
              </button>

              <button
                onClick={() => setLang(lang === "zh" ? "en" : "zh")}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-[#6e6e73] hover:bg-white/60 hover:text-[#1d1d1f] transition"
              >
                <Globe className="h-4 w-4" />
                {lang === "zh" ? "EN" : "中文"}
              </button>

              {user ? (
                <>
                  <button
                    onClick={handleConnectWallet}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      walletAddress
                        ? "bg-white/75 border border-white text-[#1b5e20] shadow-sm"
                        : "bg-white/75 border border-white text-[#1d1d1f] hover:bg-white"
                    }`}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    {walletAddress ? shortAddr(walletAddress) : t.connectWallet}
                  </button>

                  <div className="flex items-center gap-1.5 rounded-full bg-white/75 border border-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f]">
                    <User className="h-3.5 w-3.5 text-[#0071e3]" />
                    <span className="max-w-[110px] truncate">{user.email}</span>
                    <button
                      type="button"
                      onClick={handleLogout}
                      title={lang === "zh" ? "退出登录" : "Sign Out"}
                      className="ml-1 flex items-center gap-0.5 rounded-full bg-black/[0.06] px-2 py-0.5 text-[11px] text-[#ff3b30] hover:bg-[#ff3b30] hover:text-white transition"
                    >
                      <LogOut className="h-3 w-3" />
                      {lang === "zh" ? "退出" : "Out"}
                    </button>
                  </div>
                </>
              ) : (
                <button
                  onClick={() => {
                    setAuthMode("login");
                    setShowAuthModal(true);
                  }}
                  className="flex items-center gap-1.5 rounded-full liquid-btn-primary px-5 py-2 text-sm font-medium text-white"
                >
                  <User className="h-4 w-4" />
                  {lang === "zh" ? "登录 / 注册" : "Sign In"}
                </button>
              )}
            </div>
          </div>
        </header>
      </div>

      <main className="mx-auto max-w-6xl px-5 py-12">
        {/* Apple-style Minimalist Hero */}
        <section className="mx-auto max-w-3xl text-center mb-10">
          <div className="mb-4 inline-flex items-center gap-1.5 rounded-full liquid-glass px-4 py-1.5 text-sm font-semibold text-[#1b5e20]">
            <ShieldCheck className="h-4 w-4 text-[#1b5e20]" />
            {t.heroBadge}
          </div>
          <h1 className="text-4xl font-semibold tracking-tight text-[#1d1d1f] sm:text-5xl leading-[1.15]">
            {t.heroTitle}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#515154] sm:text-xl">
            {t.heroDesc}
          </p>
          <div className="mt-5 flex justify-center">
            <a
              href={ESCROW_BSCSCAN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full liquid-glass px-4 py-1.5 text-xs font-medium text-[#1d1d1f] hover:bg-white/80 transition"
            >
              <span className="h-2 w-2 rounded-full bg-[#34c759]" />
              <span>
                {lang === "zh" ? "BSC 主网担保合约已上线：" : "Live BSC Escrow Contract:"}
              </span>
              <code className="font-mono text-[#0071e3]">
                {ESCROW_CONTRACT_ADDRESS.slice(0, 6)}...{ESCROW_CONTRACT_ADDRESS.slice(-4)}
              </code>
              <span className="text-[#6e6e73]">↗ BscScan</span>
            </a>
          </div>
        </section>

        {/* Security-First Highlight Strip */}
        <section className="mb-10 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Lock,
              color: "text-[#0071e3] bg-[#e3f2fd]",
              title: lang === "zh" ? "平台 0 托管资金" : "0% Platform Custody",
              desc:
                lang === "zh"
                  ? "USDT 全程锁在链上合约，无管理员提币后门，杜绝跑路。"
                  : "USDT locked on-chain with zero admin backdoors.",
            },
            {
              icon: ShieldCheck,
              color: "text-[#1b5e20] bg-[#e8f5e9]",
              title: lang === "zh" ? "不发货 24h 自助退" : "24h Auto-Refund",
              desc:
                lang === "zh"
                  ? "卖家超时未发货，买家可直接在合约自助 100% 退回 USDT。"
                  : "Self-refund 100% on-chain if seller fails to deliver in 24h.",
            },
            {
              icon: Clock,
              color: "text-[#7b1fa2] bg-[#f3e5f5]",
              title: lang === "zh" ? "确认秒到 · 最晚 60 分" : "Instant or 60m Payout",
              desc:
                lang === "zh"
                  ? "登录即完成交付，点确认立刻到账，最晚 60 分钟自动放款。"
                  : "Instant payout on confirm, or auto-release in 60m max.",
            },
            {
              icon: Scale,
              color: "text-[#e65100] bg-[#fff3e0]",
              title: lang === "zh" ? "录屏 30 秒极速仲裁" : "30s Video Arbitration",
              desc:
                lang === "zh"
                  ? "一镜到底首登录屏为唯一凭证，非黑即白，防假号防白嫖。"
                  : "Uncut first-login video proof stops both fake accounts & chargebacks.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3.5 rounded-[24px] liquid-glass p-5"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${item.color}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#1d1d1f]">{item.title}</div>
                  <div className="mt-1 text-xs leading-relaxed text-[#515154]">{item.desc}</div>
                </div>
              </div>
            );
          })}
        </section>

        {/* Visual 4-Step Trading Flow Diagram (Liquid Glass) */}
        <section className="mb-12 rounded-[32px] liquid-glass p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[#1d1d1f] sm:text-xl">
                {lang === "zh" ? "USDT 智能合约担保交易流程" : "How Non-Custodial USDT Escrow Works"}
              </h2>
              <p className="mt-1 text-sm text-[#6e6e73]">
                {lang === "zh"
                  ? "资金全程锁在链上合约，平台 0 托管，成交自动分账"
                  : "Funds stay locked on-chain with zero platform custody"}
              </p>
            </div>
            <span className="rounded-full bg-white/70 border border-white px-4 py-1.5 text-xs font-semibold text-[#1b5e20] shadow-sm">
              {lang === "zh" ? "🎉 上线首月 0% 手续费 · 100% 归卖家" : "🎉 Launch Month: 0% Fee · 100% to Seller"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4 relative">
            {[
              {
                step: "01",
                icon: Upload,
                title: lang === "zh" ? "卖家上架账号" : "Seller Lists",
                desc:
                  lang === "zh"
                    ? "结构化填写 Claude 套餐、地区、到期日与原邮信息，免费上架。"
                    : "List Claude tier, region, expiry, and original email details.",
              },
              {
                step: "02",
                icon: Lock,
                title: lang === "zh" ? "买家锁 U 担保" : "Lock USDT",
                desc:
                  lang === "zh"
                    ? "买家勾选 3 条仲裁铁律，USDT 直接锁入智能合约，不进平台口袋。"
                    : "Buyer locks USDT directly into the smart contract escrow.",
              },
              {
                step: "03",
                icon: KeyRound,
                title: lang === "zh" ? "发货 & 60 分钟验号" : "Deliver & 60m Verify",
                desc:
                  lang === "zh"
                    ? "卖家交付账密，买家开启一镜到底录屏，在 60 分钟内登录 claude.ai 核验套餐。"
                    : "Seller delivers credentials; buyer verifies with uncut video within 60 minutes.",
              },
              {
                step: "04",
                icon: CheckCircle2,
                title: lang === "zh" ? "确认秒到 / 最晚 60 分到账" : "Instant or 60m Payout",
                desc:
                  lang === "zh"
                    ? "验号点确认立刻提前到卖家手上，或最晚 60 分钟自动到账（首月 0% 手续费，100% 归卖家）；异常凭录屏 30 秒退款。"
                    : "Seller gets paid instantly on buyer confirm, or automatically within 60m max (0% launch month fee).",
              },
            ].map((node, idx) => {
              const Icon = node.icon;
              return (
                <div key={node.step} className="relative flex flex-col">
                  <div className="flex-1 rounded-2xl liquid-tile p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#0071e3] shadow-sm">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#86868b]">
                        STEP {node.step}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[#1d1d1f]">{node.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#515154]">{node.desc}</p>
                  </div>
                  {idx < 3 && (
                    <div className="hidden md:flex absolute -right-3.5 top-1/2 -translate-y-1/2 z-10 h-7 w-7 items-center justify-center rounded-full bg-white/90 border border-white text-[#6e6e73] shadow-md backdrop-blur">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Liquid Glass Segmented Control Navigation */}
        <div className="mb-8 flex justify-center">
          <div className="inline-flex rounded-full liquid-glass p-1.5">
            <button
              onClick={() => setActiveTab("market")}
              className={`rounded-full px-6 py-2.5 text-sm font-semibold transition ${
                activeTab === "market"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#515154] hover:text-[#1d1d1f]"
              }`}
            >
              {t.tabMarket} ({listings.length})
            </button>
            <button
              onClick={() => setActiveTab("sell")}
              className={`flex items-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-semibold transition ${
                activeTab === "sell"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#515154] hover:text-[#1d1d1f]"
              }`}
            >
              <Plus className="h-4 w-4" />
              {t.tabSell}
            </button>
            <button
              onClick={() => setActiveTab("orders")}
              className={`flex items-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-semibold transition ${
                activeTab === "orders"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#515154] hover:text-[#1d1d1f]"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              {t.tabOrders}
              {orders.length > 0 && (
                <span className="rounded-full bg-[#0071e3] px-2 py-0.5 text-xs text-white">
                  {orders.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* TAB 1: MARKETPLACE */}
        {activeTab === "market" && (
          <div>
            {/* Filter & Search Bar */}
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {TIERS.map((tier) => {
                  const isComingSoon = tier === "Claude Max 5x" || tier === "Claude Max 20x";
                  return (
                    <button
                      key={tier}
                      disabled={isComingSoon}
                      onClick={() => !isComingSoon && setSelectedTier(tier)}
                      className={`rounded-full px-4 py-2 text-sm font-medium transition flex items-center gap-1.5 ${
                        isComingSoon
                          ? "bg-white/40 border border-black/[0.05] text-[#86868b] cursor-not-allowed"
                          : selectedTier === tier
                            ? "bg-[#1d1d1f] text-white shadow-md"
                            : "liquid-glass text-[#515154] hover:text-[#1d1d1f]"
                      }`}
                    >
                      <span>{tier === "All" ? t.allTiers : tier}</span>
                      {isComingSoon && (
                        <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[#6e6e73]">
                          {lang === "zh" ? "待上市" : "Soon"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868b]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full rounded-full liquid-glass py-2.5 pl-11 pr-4 text-sm text-[#1d1d1f] placeholder-[#86868b] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/40 transition"
                />
              </div>
            </div>

            {/* Liquid Glass Product Cards or Launch Empty State */}
            {filteredListings.length === 0 ? (
              <div className="mx-auto max-w-2xl rounded-[32px] liquid-glass p-10 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white/80 text-[#0071e3] shadow-sm">
                  <Plus className="h-7 w-7" />
                </div>
                <span className="inline-block rounded-full bg-[#e8f5e9] px-3.5 py-1 text-xs font-semibold text-[#1b5e20]">
                  {lang === "zh" ? "🎉 首批种子卖家招募中" : "🎉 Recruiting First Sellers"}
                </span>
                <h3 className="mt-3 text-2xl font-semibold tracking-tight text-[#1d1d1f]">
                  {lang === "zh"
                    ? "上线首月 0% 手续费，成交 100% 归卖家"
                    : "Launch Month: 0% Fee · 100% Payout to Sellers"}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#515154]">
                  {lang === "zh"
                    ? "目前货架虚位以待。如果你手上有闲置的 Claude Pro 账号，立即成为第一批上架的卖家，60 分钟极速回款 USDT。"
                    : "Have an idle Claude Pro account? Be among the first sellers to list with 0% fee and 60-minute USDT payout."}
                </p>
                <button
                  onClick={() => setActiveTab("sell")}
                  className="mt-6 rounded-full liquid-btn-primary px-7 py-3 text-sm font-medium text-white"
                >
                  {lang === "zh" ? "立即免费上架我的 Claude Pro" : "List My Claude Pro Free"}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredListings.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-[28px] liquid-glass liquid-card p-6"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-block rounded-full bg-[#f5f5f7] px-3 py-1 text-xs font-semibold text-[#6e6e73]">
                            {item.tier} · {item.region}
                          </span>
                          <h3 className="mt-3 text-lg font-semibold tracking-tight text-[#1d1d1f] leading-snug">
                            {item.planName}
                          </h3>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-2xl font-semibold tracking-tight text-[#1d1d1f]">
                            {item.priceUsdt}
                            <span className="ml-1 text-sm font-medium text-[#6e6e73]">USDT</span>
                          </div>
                          <div className="text-xs text-[#86868b] line-through">
                            ${item.originalPriceUsdt}
                          </div>
                        </div>
                      </div>

                      {/* Clean Tags */}
                      <div className="mt-4 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full bg-[#f5f5f7] px-3 py-1 font-medium text-[#1d1d1f]">
                          {item.deliveryType === "original_email"
                            ? t.originalEmail
                            : t.passwordOnly}
                        </span>
                        <span className="rounded-full bg-[#e8f5e9] px-3 py-1 font-medium text-[#1b5e20]">
                          {warrantyLabel()}
                        </span>
                        <span className="rounded-full bg-[#f5f5f7] px-3 py-1 text-[#6e6e73]">
                          {t.expiry}: {item.expiryDate}
                        </span>
                      </div>
                    </div>

                    <div className="mt-6 border-t border-black/[0.06] pt-4">
                      <div className="mb-4 flex items-center justify-between text-sm text-[#6e6e73]">
                        <button
                          type="button"
                          onClick={() => setViewingSeller(item)}
                          className="flex items-center gap-1.5 rounded-full px-2 py-0.5 -ml-2 hover:bg-white/70 transition text-left"
                          title={lang === "zh" ? "点击查看卖家档案与全部在售账号" : "View seller profile"}
                        >
                          <span className="font-semibold text-[#1d1d1f] underline decoration-black/20 underline-offset-4 hover:decoration-[#0071e3] hover:text-[#0071e3]">
                            {item.sellerName}
                          </span>
                          {item.verifiedSeller && (
                            <BadgeCheck className="h-4 w-4 text-[#0071e3]" />
                          )}
                        </button>
                        <span>
                          ★ {item.sellerRating} · {item.sellerDeals} {t.deals}
                        </span>
                      </div>

                      <button
                        onClick={() => {
                          setBuyingListing(item);
                          setAgreedRules(false);
                        }}
                        className="w-full rounded-full liquid-btn-primary py-3 text-sm font-medium text-white"
                      >
                        {t.buyNow}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SELL ACCOUNT */}
        {activeTab === "sell" && (
          <div className="mx-auto max-w-xl rounded-[32px] liquid-glass p-8">
            <h2 className="text-xl font-semibold tracking-tight text-[#1d1d1f]">
              {t.sellTitle}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6e6e73]">{t.sellDesc}</p>

            {!user ? (
              <div className="mt-6 rounded-2xl liquid-tile p-8 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#0071e3] shadow-sm">
                  <User className="h-6 w-6" />
                </div>
                <h3 className="text-base font-semibold text-[#1d1d1f]">
                  {lang === "zh" ? "请先登录 / 注册账号" : "Sign In to List an Account"}
                </h3>
                <p className="mt-1.5 text-sm text-[#6e6e73]">
                  {lang === "zh"
                    ? "使用邮箱 10 秒完成注册登录，即可免费上架 Claude Pro 账号（首月 0% 手续费，100% 归卖家）。"
                    : "Sign in with email in 10 seconds to list your Claude Pro account with 0% launch fee."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setShowAuthModal(true);
                  }}
                  className="mt-5 inline-flex items-center gap-2 rounded-full liquid-btn-primary px-6 py-2.5 text-sm font-medium text-white"
                >
                  <User className="h-4 w-4" />
                  {lang === "zh" ? "立即登录 / 注册" : "Sign In / Sign Up"}
                </button>
              </div>
            ) : (
            <form onSubmit={handlePublishListing} className="mt-6 space-y-4 text-sm">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                  {lang === "zh"
                    ? "BSC 收款钱包地址（0x 开头，成交 100% 自动打入此地址）"
                    : "BSC USDT Payout Address (0x...)"}
                </label>
                <input
                  type="text"
                  required
                  placeholder="0x..."
                  value={sellPayoutAddress || walletAddress || ""}
                  onChange={(e) => setSellPayoutAddress(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm font-mono text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                    {lang === "zh" ? "卖家昵称" : "Seller Nickname"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={lang === "zh" ? "如：Alex_US" : "e.g. Alex_US"}
                    value={sellNickname}
                    onChange={(e) => setSellNickname(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                    {lang === "zh" ? "Telegram（方便发货联系）" : "Telegram Handle"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="@username"
                    value={sellTelegram}
                    onChange={(e) => setSellTelegram(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                    {lang === "zh" ? "Claude 套餐类型" : "Claude Tier"}
                  </label>
                  <select
                    value={sellTier}
                    onChange={(e) => setSellTier(e.target.value as ClaudeTier)}
                    className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
                  >
                    <option value="Claude Pro">Claude Pro</option>
                    <option value="Claude Max 5x" disabled>
                      {lang === "zh" ? "Claude Max 5x（待上市）" : "Claude Max 5x (Coming Soon)"}
                    </option>
                    <option value="Claude Max 20x" disabled>
                      {lang === "zh" ? "Claude Max 20x（待上市）" : "Claude Max 20x (Coming Soon)"}
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                    Region
                  </label>
                  <select
                    value={sellRegion}
                    onChange={(e) => setSellRegion(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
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
                <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                  {lang === "zh" ? "套餐描述" : "Plan Name"}
                </label>
                <input
                  type="text"
                  required
                  value={sellPlan}
                  onChange={(e) => setSellPlan(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                    {lang === "zh" ? "售价 (USDT)" : "Price (USDT)"}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    required
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                    {lang === "zh" ? "订阅到期日" : "Subscription Expiry"}
                  </label>
                  <input
                    type="date"
                    required
                    value={sellExpiry}
                    onChange={(e) => setSellExpiry(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                    {lang === "zh" ? "交付方式" : "Delivery Type"}
                  </label>
                  <select
                    value={sellDelivery}
                    onChange={(e) =>
                      setSellDelivery(e.target.value as "original_email" | "password_only")
                    }
                    className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none transition"
                  >
                    <option value="original_email">{t.originalEmail}</option>
                    <option value="password_only">{t.passwordOnly}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                    {lang === "zh" ? "交付标准（全站统一）" : "Delivery Standard"}
                  </label>
                  <div className="w-full rounded-xl border border-black/[0.06] bg-[#e8f5e9]/70 px-3.5 py-2.5 text-sm font-medium text-[#1b5e20]">
                    {t.warrantyFirstLogin}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="mt-2 w-full rounded-full liquid-btn-primary py-3 text-sm font-medium text-white"
              >
                {t.publishBtn}
              </button>
            </form>
            )}
          </div>
        )}

        {/* TAB 3: ESCROW ORDERS & ARBITRATION */}
        {activeTab === "orders" && (
          <div className="mx-auto max-w-4xl">
            <div className="mb-6 text-center">
              <h2 className="text-xl font-semibold tracking-tight text-[#1d1d1f]">
                {t.ordersTitle}
              </h2>
              <p className="mt-1 text-xs text-[#6e6e73]">{t.ordersDesc}</p>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-[24px] border border-black/[0.06] bg-white p-12 text-center text-sm text-[#6e6e73]">
                {t.noOrders}
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const sellerPayout = order.amountUsdt.toFixed(2);
                  const platformFee = "0.00";

                  return (
                    <div
                      key={order.id}
                      className="rounded-[24px] border border-black/[0.05] bg-white p-6 shadow-[0_4px_20px_rgba(0,0,0,0.03)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs text-[#86868b]">
                            #{order.id}
                          </span>
                          <span className="font-semibold text-[#1d1d1f]">
                            {order.listing.planName} ({order.listing.region})
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-[#1d1d1f]">
                            {order.amountUsdt} USDT
                          </span>
                          <span
                            className={`rounded-full px-3 py-0.5 text-xs font-medium ${
                              order.status === "Completed"
                                ? "bg-[#e8f5e9] text-[#1b5e20]"
                                : order.status === "Disputed"
                                  ? "bg-[#fff3e0] text-[#e65100]"
                                  : order.status === "Refunded"
                                    ? "bg-[#ffebee] text-[#c62828]"
                                    : "bg-[#e3f2fd] text-[#0d47a1]"
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-[#6e6e73] sm:grid-cols-3">
                        <div>
                          TxHash: <span className="font-mono text-[#1d1d1f]">{order.txHash}</span>
                        </div>
                        <div>
                          Buyer:{" "}
                          <span className="font-mono text-[#1d1d1f]">{order.buyerAddress}</span>
                        </div>
                        <div>
                          Seller:{" "}
                          <span className="font-mono text-[#1d1d1f]">
                            {order.listing.sellerAddress}
                          </span>
                        </div>
                      </div>

                      {/* Funded */}
                      {order.status === "Funded" && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f5f5f7] p-4">
                          <span className="text-xs text-[#6e6e73]">
                            {lang === "zh"
                              ? "USDT 已锁入智能合约，等待卖家交付账号密码..."
                              : "USDT locked in smart contract. Waiting for seller delivery..."}
                          </span>
                          <button
                            onClick={async () => {
                              try {
                                if (order.onChainOrderId) {
                                  showToast(lang === "zh" ? "请在钱包确认链上发货..." : "Confirm delivery on-chain...");
                                  await onChainMarkDelivered(order.onChainOrderId);
                                }
                                updateOrder(order.id, (o) => ({
                                  ...o,
                                  status: "Delivered",
                                  deliveredAt: new Date().toLocaleTimeString(),
                                  credentials: "demo_claude_us@proton.me / Pass#2026!AI",
                                }));
                                showToast(lang === "zh" ? "✅ 链上已标记发货，60 分钟验号倒计时开始" : "✅ Marked delivered on-chain");
                              } catch (err: unknown) {
                                showToast((err as { shortMessage?: string })?.shortMessage || "Transaction failed");
                              }
                            }}
                            className="rounded-full bg-[#1d1d1f] px-4 py-1.5 text-xs font-medium text-white hover:bg-black transition"
                          >
                            {lang === "zh" ? "卖家链上发货 (markDelivered)" : "Mark Delivered On-Chain"}
                          </button>
                        </div>
                      )}

                      {/* Delivered */}
                      {order.status === "Delivered" && (
                        <div className="mt-4 space-y-3.5 rounded-2xl bg-[#f5f5f7] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-medium text-[#1d1d1f]">
                              <KeyRound className="h-4 w-4 text-[#0071e3]" />
                              <span>
                                {lang === "zh"
                                  ? "已发货（60 分钟验号中）："
                                  : "Delivered (60m Verify):"}
                              </span>
                              <code className="rounded-lg bg-white px-2.5 py-1 font-mono text-[#1d1d1f] border border-black/[0.06]">
                                {order.credentials}
                              </code>
                            </div>
                            <button
                              onClick={() => setShowAntiBanGuide(true)}
                              className="text-[#0071e3] hover:underline font-medium"
                            >
                              {lang === "zh" ? "登录前必看：防封指南" : "Anti-Ban Guide"}
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <button
                              onClick={async () => {
                                try {
                                  if (order.onChainOrderId) {
                                    showToast(lang === "zh" ? "请在钱包确认放款..." : "Confirm payout on-chain...");
                                    await onChainConfirmDelivery(order.onChainOrderId);
                                  }
                                  updateOrder(order.id, (o) => ({ ...o, status: "Completed" }));
                                  showToast(
                                    lang === "zh"
                                      ? `✅ 链上确认收货成功！${sellerPayout} USDT 已秒到卖家钱包。`
                                      : `✅ Confirmed on-chain! ${sellerPayout} USDT sent to seller.`
                                  );
                                } catch (err: unknown) {
                                  showToast((err as { shortMessage?: string })?.shortMessage || "Transaction failed");
                                }
                              }}
                              className="rounded-full bg-[#0071e3] px-4 py-2 text-xs font-medium text-white hover:bg-[#0077ed] transition"
                            >
                              {lang === "zh"
                                ? `确认收货 (${sellerPayout}U / ${platformFee}U)`
                                : `Confirm (${sellerPayout}U / ${platformFee}U)`}
                            </button>

                            <div className="flex flex-1 items-center gap-2 min-w-[240px]">
                              <input
                                type="text"
                                placeholder={
                                  lang === "zh"
                                    ? "粘贴首登录屏链接 (如 https://loom.com/...)"
                                    : "Paste first-login video URL..."
                                }
                                value={disputeUrlInput[order.id] || ""}
                                onChange={(e) =>
                                  setDisputeUrlInput({
                                    ...disputeUrlInput,
                                    [order.id]: e.target.value,
                                  })
                                }
                                className="flex-1 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                              />
                              <button
                                onClick={async () => {
                                  const url =
                                    disputeUrlInput[order.id]?.trim() ||
                                    "https://loom.com/share/first-login-proof";
                                  try {
                                    if (order.onChainOrderId) {
                                      showToast(lang === "zh" ? "请在钱包确认发起链上争议..." : "Confirm dispute on-chain...");
                                      await onChainRaiseDispute(order.onChainOrderId, url);
                                    }
                                    updateOrder(order.id, (o) => ({
                                      ...o,
                                      status: "Disputed",
                                      disputeEvidenceUrl: url,
                                    }));
                                    showToast(
                                      lang === "zh"
                                        ? "已提交录屏发起链上争议，资金已冻结等待仲裁。"
                                        : "Dispute raised on-chain with video proof."
                                    );
                                  } catch (err: unknown) {
                                    showToast((err as { shortMessage?: string })?.shortMessage || "Transaction failed");
                                  }
                                }}
                                className="flex items-center gap-1 rounded-full border border-[#ff9500]/40 bg-[#fff3e0] px-3.5 py-1.5 text-xs font-medium text-[#e65100] hover:bg-[#ffe0b2] transition"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" />
                                {lang === "zh" ? "发起争议" : "Dispute"}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Disputed */}
                      {order.status === "Disputed" && (
                        <div className="mt-4 space-y-3 rounded-2xl border border-[#ff9500]/30 bg-[#fff8ef] p-4">
                          <div className="flex items-center gap-2 text-xs font-medium text-[#e65100]">
                            <FileVideo className="h-4 w-4" />
                            <span>
                              {lang === "zh" ? "买家录屏凭证：" : "Video Evidence:"}
                            </span>
                            <span className="underline">{order.disputeEvidenceUrl}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-[#6e6e73]">
                              {lang === "zh" ? "管理员 30 秒仲裁：" : "Arbitrator Action:"}
                            </span>
                            <button
                              onClick={async () => {
                                try {
                                  if (order.onChainOrderId) {
                                    showToast(lang === "zh" ? "请在管理员钱包确认退回买家..." : "Confirm refund on-chain...");
                                    await onChainResolveDispute(order.onChainOrderId, true);
                                  }
                                  updateOrder(order.id, (o) => ({ ...o, status: "Refunded" }));
                                  showToast(
                                    lang === "zh"
                                      ? `✅ 链上仲裁完成：已退回 ${order.amountUsdt} USDT 给买家。`
                                      : `✅ Resolved: Refunded ${order.amountUsdt} USDT to buyer.`
                                  );
                                } catch (err: unknown) {
                                  showToast((err as { shortMessage?: string })?.shortMessage || "Transaction failed");
                                }
                              }}
                              className="rounded-full bg-[#ff3b30] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 transition"
                            >
                              {lang === "zh" ? "判买家赢 (退 100%)" : "Refund Buyer (100%)"}
                            </button>
                            <button
                              onClick={async () => {
                                try {
                                  if (order.onChainOrderId) {
                                    showToast(lang === "zh" ? "请在管理员钱包确认放款卖家..." : "Confirm release on-chain...");
                                    await onChainResolveDispute(order.onChainOrderId, false);
                                  }
                                  updateOrder(order.id, (o) => ({ ...o, status: "Completed" }));
                                  showToast(
                                    lang === "zh"
                                      ? `✅ 链上仲裁完成：已放款 ${sellerPayout} U 给卖家。`
                                      : `✅ Resolved: Released ${sellerPayout} USDT to seller.`
                                  );
                                } catch (err: unknown) {
                                  showToast((err as { shortMessage?: string })?.shortMessage || "Transaction failed");
                                }
                              }}
                              className="rounded-full bg-[#34c759] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 transition"
                            >
                              {lang === "zh" ? "判卖家赢 (放款)" : "Release to Seller"}
                            </button>
                          </div>
                        </div>
                      )}

                      {order.status === "Completed" && (
                        <div className="mt-3 text-xs font-medium text-[#1b5e20]">
                          ✓{" "}
                          {lang === "zh"
                            ? `链上结算完成：卖家实收 ${sellerPayout} USDT，平台自动分账 ${platformFee} USDT。`
                            : `Settled: Seller received ${sellerPayout} USDT, Platform fee ${platformFee} USDT.`}
                        </div>
                      )}
                      {order.status === "Refunded" && (
                        <div className="mt-3 text-xs font-medium text-[#c62828]">
                          ↺{" "}
                          {lang === "zh"
                            ? `争议退款完成：${order.amountUsdt} USDT 已原路退回买家钱包。`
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

        {/* Bilingual Liquid Glass FAQ: Buyer & Seller Risk Protection */}
        <section className="mt-16 rounded-[32px] liquid-glass p-6 sm:p-8">
          <div className="mb-6 text-center">
            <span className="inline-block rounded-full bg-white/70 border border-white px-3.5 py-1 text-xs font-semibold text-[#6e6e73]">
              FAQ · {lang === "zh" ? "安全保障与风控说明" : "Buyer & Seller Protection"}
            </span>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#1d1d1f]">
              {lang === "zh"
                ? "买卖双方的核心风险，我们如何用机制兜底？"
                : "How We Protect Both Buyers & Sellers"}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Buyer Protection */}
            <div className="rounded-2xl liquid-tile p-6">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e3f2fd] text-[#0071e3]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-[#1d1d1f]">
                  {lang === "zh" ? "买家保障（防假号 / 防跑路）" : "For Buyers"}
                </h3>
              </div>
              <div className="space-y-3.5 text-sm leading-relaxed">
                <div>
                  <div className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "1. 拿到假号、密码错或套餐不符怎么办？"
                      : "1. Wrong password or mismatched plan?"}
                  </div>
                  <p className="mt-0.5 text-[#515154]">
                    {lang === "zh"
                      ? "USDT 锁在链上智能合约里，60 分钟内凭“一镜到底首登录屏”发起争议，30 秒仲裁 100% 原路退回。"
                      : "USDT stays locked on-chain. Submit an uncut first-login video within 60m for a 100% refund."}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "2. 怕卖家卖完后找回账号怎么办？"
                      : "2. Worried about account recovery?"}
                  </div>
                  <p className="mt-0.5 text-[#515154]">
                    {lang === "zh"
                      ? "优先选择标注“带独立原邮”的账号（到手立刻改邮箱与 Claude 密码），并点击卖家名字查看历史成交与 0 争议记录。"
                      : "Choose 'Original Email' listings, change both passwords immediately, and check seller deal history."}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "3. 卖家收单后一直不发货怎么办？"
                      : "3. What if the seller never delivers?"}
                  </div>
                  <p className="mt-0.5 text-[#515154]">
                    {lang === "zh"
                      ? "合约内置 24 小时未发货超时机制，超时后买家可一键自助 100% 退回 USDT，资金永不卡死。"
                      : "If undelivered after 24h, buyers can self-refund 100% directly from the smart contract."}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "4. 登录使用后被官方封号怎么办？"
                      : "4. What about bans after login?"}
                  </div>
                  <p className="mt-0.5 text-[#515154]">
                    {lang === "zh"
                      ? "请务必阅读顶部《防封指南》并使用干净住宅 IP。首登验证成功后，因买家个人网络节点导致的封号不在默认赔付范围内。"
                      : "Follow our Anti-Ban Guide with a clean residential IP. Bans caused by buyer VPN/IP after first login are not covered."}
                  </p>
                </div>
              </div>
            </div>

            {/* Seller Protection */}
            <div className="rounded-2xl liquid-tile p-6">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e8f5e9] text-[#1b5e20]">
                  <Lock className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-[#1d1d1f]">
                  {lang === "zh" ? "卖家保障（防白嫖 / 极速回款）" : "For Sellers"}
                </h3>
              </div>
              <div className="space-y-3.5 text-sm leading-relaxed">
                <div>
                  <div className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "1. 怕买家改了密码反咬“登不上”白嫖怎么办？"
                      : "1. What if a buyer falsely claims login failed?"}
                  </div>
                  <p className="mt-0.5 text-[#515154]">
                    {lang === "zh"
                      ? "硬性铁律：买家拿不出从查看密码到登录 claude.ai 的一镜到底录屏，直接判卖家赢，彻底堵死恶意退款。"
                      : "No uncut first-login screen recording = automatic win for the seller. Zero fake refund abuse."}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "2. 买家拿到号拖着不确认收货怎么办？"
                      : "2. What if the buyer forgets to confirm?"}
                  </div>
                  <p className="mt-0.5 text-[#515154]">
                    {lang === "zh"
                      ? "验号点确认立刻秒到卖家钱包；若买家不点，最晚 60 分钟自动放款，95% USDT 直接打入卖家地址。"
                      : "Instant payout when buyer confirms, or automatic 95% release after 60 minutes max."}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "3. 卖个人闲置号会不会泄露信用卡隐私？"
                      : "3. Is my personal credit card safe?"}
                  </div>
                  <p className="mt-0.5 text-[#515154]">
                    {lang === "zh"
                      ? "上架前请务必关闭自动续费并解绑个人主力卡，仅出售独立邮箱注册的干净账号。"
                      : "Always disable auto-renewal and unlink personal cards before listing. Use standalone emails."}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "4. 平台会不会卷款跑路不给结算？"
                      : "4. Can the platform run away with my funds?"}
                  </div>
                  <p className="mt-0.5 text-[#515154]">
                    {lang === "zh"
                      ? "不可能。非托管智能合约开源透明，无管理员提币后门，平台动不了正常订单的钱，成交由合约自动分账。"
                      : "No. Our open-source non-custodial smart contract has zero admin backdoors and splits funds automatically."}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Email Sign In / Sign Up Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-[32px] liquid-glass-strong p-7">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold tracking-tight text-[#1d1d1f]">
                {authMode === "login"
                  ? lang === "zh"
                    ? "邮箱登录"
                    : "Sign In"
                  : lang === "zh"
                    ? "注册新账号"
                    : "Create Account"}
              </h3>
              <button
                onClick={() => setShowAuthModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-[#6e6e73] hover:text-[#1d1d1f]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                  {lang === "zh" ? "电子邮箱" : "Email Address"}
                </label>
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#6e6e73]">
                  {lang === "zh" ? "密码（至少 6 位）" : "Password (min 6 chars)"}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-full liquid-btn-primary py-3 text-sm font-medium text-white disabled:opacity-50"
              >
                {authLoading
                  ? lang === "zh"
                    ? "处理中..."
                    : "Please wait..."
                  : authMode === "login"
                    ? lang === "zh"
                      ? "立即登录"
                      : "Sign In"
                    : lang === "zh"
                      ? "免费注册"
                      : "Create Account"}
              </button>
            </form>

            <div className="mt-4 text-center text-xs text-[#6e6e73]">
              {authMode === "login" ? (
                <button
                  type="button"
                  onClick={() => setAuthMode("register")}
                  className="text-[#0071e3] hover:underline font-medium"
                >
                  {lang === "zh" ? "还没有账号？点此免费注册" : "No account yet? Sign up free"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthMode("login")}
                  className="text-[#0071e3] hover:underline font-medium"
                >
                  {lang === "zh" ? "已有账号？返回登录" : "Already have an account? Sign in"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3-in-1 Connect Wallet Modal (Extension + Mobile QR + Manual BSC Address) */}
      {showWalletModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-[32px] liquid-glass-strong p-7 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold tracking-tight text-[#1d1d1f]">
                {lang === "zh" ? "连接 BSC 钱包" : "Connect BSC Wallet"}
              </h3>
              <button
                onClick={() => setShowWalletModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-[#6e6e73] hover:text-[#1d1d1f]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {walletAddress && (
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#e8f5e9]/80 border border-[#34c759]/30 px-4 py-3 text-xs">
                <div>
                  <div className="text-[#6e6e73]">
                    {lang === "zh" ? "当前已连接钱包" : "Currently Connected"}
                  </div>
                  <div className="font-mono font-semibold text-[#1b5e20]">
                    {shortAddr(walletAddress)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await disconnectWalletProvider();
                    setWalletAddress(null);
                    setShowWalletModal(false);
                    showToast(lang === "zh" ? "已断开钱包连接，可重新选择账号" : "Wallet disconnected");
                  }}
                  className="rounded-full bg-[#ff3b30] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 transition"
                >
                  {lang === "zh" ? "断开 / 切换" : "Disconnect"}
                </button>
              </div>
            )}

            {/* Option 1: Official WalletConnect Direct QR Scan */}
            <div className="mt-5 rounded-2xl liquid-tile p-5 text-center">
              <div className="text-sm font-semibold text-[#1d1d1f]">
                {lang === "zh"
                  ? "方式 1：手机钱包直接扫码连接（WalletConnect）"
                  : "Option 1: Scan Directly with Mobile Wallet (WalletConnect)"}
              </div>
              <p className="mt-1 text-xs text-[#6e6e73]">
                {lang === "zh"
                  ? "支持手机 币安 / OKX / MetaMask / Trust 钱包直接扫一扫连接 BSC 主网付款"
                  : "Scan directly with Binance, OKX, MetaMask, or Trust Wallet on BSC"}
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    setShowWalletModal(false);
                    showToast(
                      lang === "zh"
                        ? "正在打开 WalletConnect 二维码..."
                        : "Opening WalletConnect QR code..."
                    );
                    const addr = await connectWalletConnect();
                    setWalletAddress(addr);
                    showToast(
                      lang === "zh"
                        ? `✅ 手机钱包已直连: ${shortAddr(addr)}`
                        : `✅ Mobile wallet connected: ${shortAddr(addr)}`
                    );
                  } catch {
                    showToast(
                      lang === "zh" ? "扫码连接已取消" : "WalletConnect cancelled"
                    );
                  }
                }}
                className="mt-4 w-full rounded-full liquid-btn-primary py-3 text-sm font-medium text-white"
              >
                {lang === "zh"
                  ? "📱 弹出扫码二维码（币安 / OKX / MetaMask 直接扫）"
                  : "📱 Show WalletConnect QR Code"}
              </button>
            </div>

            {/* Option 2: Desktop Browser Extension */}
            <button
              type="button"
              onClick={connectInjectedWallet}
              className="mt-3.5 w-full flex items-center justify-center gap-2 rounded-full liquid-btn-primary py-3 text-sm font-medium text-white"
            >
              <Wallet className="h-4 w-4" />
              {lang === "zh"
                ? "方式 2：连接电脑浏览器插件 (MetaMask / OKX)"
                : "Option 2: Browser Extension (MetaMask / OKX)"}
            </button>

            {/* Option 3: Paste BSC Address (for Sellers to list quickly) */}
            <div className="mt-4 rounded-2xl liquid-tile p-4">
              <div className="text-xs font-semibold text-[#1d1d1f]">
                {lang === "zh"
                  ? "方式 3：卖家直接粘贴 BSC 收款地址（免装插件快速上架）"
                  : "Option 3: Paste BSC Payout Address (Quick Seller Listing)"}
              </div>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  placeholder="0x..."
                  value={manualWalletInput}
                  onChange={(e) => setManualWalletInput(e.target.value)}
                  className="flex-1 rounded-full border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-mono text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={connectManualAddress}
                  className="rounded-full bg-[#1d1d1f] px-4 py-2 text-xs font-medium text-white hover:bg-black transition shrink-0"
                >
                  {lang === "zh" ? "绑定" : "Bind"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Seller Profile Modal */}
      {viewingSeller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-md">
          <div className="w-full max-w-xl rounded-[32px] liquid-glass-strong p-7 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1d1d1f] text-lg font-semibold text-white shadow-sm">
                  {viewingSeller.sellerName.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-lg font-semibold text-[#1d1d1f]">
                      {viewingSeller.sellerName}
                    </h3>
                    {viewingSeller.verifiedSeller && (
                      <BadgeCheck className="h-5 w-5 text-[#0071e3]" />
                    )}
                  </div>
                  <p className="font-mono text-xs text-[#6e6e73]">
                    {viewingSeller.sellerAddress}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingSeller(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-[#6e6e73] hover:text-[#1d1d1f]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Seller Trust Stats */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl liquid-tile p-3.5 text-center">
                <div className="text-lg font-semibold text-[#1d1d1f]">
                  {viewingSeller.sellerDeals}
                </div>
                <div className="text-xs text-[#6e6e73]">
                  {lang === "zh" ? "历史成交" : "Total Deals"}
                </div>
              </div>
              <div className="rounded-2xl liquid-tile p-3.5 text-center">
                <div className="text-lg font-semibold text-[#1d1d1f]">
                  ★ {viewingSeller.sellerRating}
                </div>
                <div className="text-xs text-[#6e6e73]">
                  {lang === "zh" ? "综合评分" : "Rating"}
                </div>
              </div>
              <div className="rounded-2xl liquid-tile p-3.5 text-center">
                <div className="text-lg font-semibold text-[#1b5e20]">0.0%</div>
                <div className="text-xs text-[#6e6e73]">
                  {lang === "zh" ? "争议率" : "Dispute Rate"}
                </div>
              </div>
              <div className="rounded-2xl liquid-tile p-3.5 text-center">
                <div className="text-lg font-semibold text-[#0071e3]">&lt; 5m</div>
                <div className="text-xs text-[#6e6e73]">
                  {lang === "zh" ? "平均发货" : "Avg Delivery"}
                </div>
              </div>
            </div>

            {/* Seller's Active Listings */}
            <div className="mt-6">
              <h4 className="mb-3 text-sm font-semibold text-[#1d1d1f]">
                {lang === "zh" ? "该卖家当前在售账号" : "Active Listings by This Seller"}
              </h4>
              <div className="space-y-2.5">
                {listings
                  .filter((l) => l.sellerAddress === viewingSeller.sellerAddress)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl liquid-tile p-4"
                    >
                      <div>
                        <div className="text-xs font-semibold text-[#6e6e73]">
                          {item.tier} · {item.region} · {t.expiry}: {item.expiryDate}
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-[#1d1d1f]">
                          {item.planName}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-base font-semibold text-[#1d1d1f]">
                          {item.priceUsdt} USDT
                        </span>
                        <button
                          onClick={() => {
                            setViewingSeller(null);
                            setBuyingListing(item);
                            setAgreedRules(false);
                          }}
                          className="rounded-full liquid-btn-primary px-4 py-1.5 text-xs font-medium text-white"
                        >
                          {t.buyNow}
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Anti-Ban Guide Modal */}
      {showAntiBanGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-md">
          <div className="w-full max-w-lg rounded-[32px] liquid-glass-strong p-7">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold tracking-tight text-[#1d1d1f]">
                {lang === "zh" ? "Claude 防封登录保命指南" : "Claude Anti-Ban Login Guide"}
              </h3>
              <button
                onClick={() => setShowAntiBanGuide(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f5f5f7] text-[#6e6e73] hover:text-[#1d1d1f]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs leading-relaxed">
              <div className="rounded-2xl bg-[#f5f5f7] p-4">
                <div className="font-semibold text-[#1d1d1f]">
                  {lang === "zh" ? "1. 必须使用干净的静态住宅 IP / 独享节点" : "1. Use a Clean Static / Residential IP"}
                </div>
                <p className="mt-1 text-[#6e6e73]">
                  {lang === "zh"
                    ? "严禁使用万人骑的免费机场或公共代理登录 claude.ai，这是导致 90% 秒封的头号原因。"
                    : "Never log in using shared public VPNs or cheap datacenter proxies—this causes 90% of instant bans."}
                </p>
              </div>
              <div className="rounded-2xl bg-[#f5f5f7] p-4">
                <div className="font-semibold text-[#1d1d1f]">
                  {lang === "zh" ? "2. 节点地区尽量与账号注册地一致" : "2. Match IP Region to Account"}
                </div>
                <p className="mt-1 text-[#6e6e73]">
                  {lang === "zh"
                    ? "美国号优先用美国节点，英国号用英国节点，切勿在短时间内跨国频繁切换 IP。"
                    : "Use a US IP for US accounts and UK IP for UK accounts. Avoid switching countries rapidly."}
                </p>
              </div>
              <div className="rounded-2xl bg-[#f5f5f7] p-4">
                <div className="font-semibold text-[#1d1d1f]">
                  {lang === "zh" ? "3. 纯净浏览器环境 + 开启首登录屏" : "3. Clean Browser + First-Login Video"}
                </div>
                <p className="mt-1 text-[#6e6e73]">
                  {lang === "zh"
                    ? "建议新建 Chrome Profile 登录，避免残留之前被封号的 Cookie。查看密码前务必开启一镜到底录屏。"
                    : "Use a fresh Chrome profile to avoid banned cookies. Always record an uncut video first."}
                </p>
              </div>
              <div className="rounded-2xl bg-[#f5f5f7] p-4">
                <div className="font-semibold text-[#1d1d1f]">
                  {lang === "zh" ? "4. 首日温和养号，拿到原邮立刻改密" : "4. Warm Up Gently & Change Passwords"}
                </div>
                <p className="mt-1 text-[#6e6e73]">
                  {lang === "zh"
                    ? "登录后先正常对话几轮，带原邮的账号确认无误后请第一时间修改邮箱与 Claude 密码。"
                    : "Start with normal chats on day 1. Immediately change both email and Claude passwords once verified."}
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowAntiBanGuide(false)}
              className="mt-6 w-full rounded-full bg-[#0071e3] py-2.5 text-xs font-medium text-white hover:bg-[#0077ed] transition"
            >
              {lang === "zh" ? "我知道了" : "Got It"}
            </button>
          </div>
        </div>
      )}

      {/* Buy Escrow Modal (Dual Channel: Direct Platform Wallet + On-Chain Smart Contract) */}
      {buyingListing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/25 p-4 backdrop-blur-md">
          <div className="w-full max-w-lg rounded-[32px] liquid-glass-strong p-7 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold tracking-tight text-[#1d1d1f]">
                {t.modalTitle}
              </h3>
              <button
                onClick={() => setBuyingListing(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-[#6e6e73] hover:text-[#1d1d1f]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl bg-[#f5f5f7] p-4 text-xs">
              <div className="flex justify-between font-semibold text-[#1d1d1f] text-sm">
                <span>{buyingListing.planName}</span>
                <span className="text-[#0071e3]">{buyingListing.priceUsdt} USDT</span>
              </div>
              <div className="mt-1 text-[#6e6e73]">
                Seller: {buyingListing.sellerName} ({shortAddr(buyingListing.sellerAddress)})
              </div>
            </div>

            {/* Payment Method Switcher */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-full bg-[#e8e8ed] p-1">
              <button
                type="button"
                onClick={() => setPayMethod("direct")}
                className={`rounded-full py-2 text-xs font-semibold transition ${
                  payMethod === "direct"
                    ? "bg-white text-[#1d1d1f] shadow-sm"
                    : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                {lang === "zh" ? "交易所直转担保（免插件）" : "Direct Transfer (No Extension)"}
              </button>
              <button
                type="button"
                onClick={() => setPayMethod("contract")}
                className={`rounded-full py-2 text-xs font-semibold transition ${
                  payMethod === "contract"
                    ? "bg-white text-[#1d1d1f] shadow-sm"
                    : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                {lang === "zh" ? "智能合约自动锁 U" : "Smart Contract Escrow"}
              </button>
            </div>

            {payMethod === "direct" && (
              <div className="mt-4 rounded-2xl liquid-tile p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#1d1d1f]">
                    {lang === "zh"
                      ? "平台 BSC (BEP20) 担保收款地址："
                      : "Platform BSC (BEP20) Escrow Address:"}
                  </span>
                  <span className="rounded-full bg-[#e8f5e9] px-2.5 py-0.5 text-[11px] font-semibold text-[#1b5e20]">
                    BEP20 · 0 手续费
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white p-2 border border-black/[0.06] shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=${PLATFORM_BSC_WALLET}`}
                      alt="BSC Escrow QR"
                      width={96}
                      height={96}
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="rounded-xl bg-white px-3 py-2 font-mono text-[11px] break-all text-[#1d1d1f] border border-black/[0.06]">
                      {PLATFORM_BSC_WALLET}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(PLATFORM_BSC_WALLET);
                        showToast(lang === "zh" ? "已复制平台 BSC 收款地址" : "Escrow address copied");
                      }}
                      className="rounded-full bg-[#1d1d1f] px-3.5 py-1 text-[11px] font-medium text-white hover:bg-black transition"
                    >
                      {lang === "zh" ? "📋 一键复制地址" : "📋 Copy Address"}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-[#515154]">
                    {lang === "zh"
                      ? `请从币安/欧易提 ${buyingListing.priceUsdt} USDT (BEP20) 到上述地址，并填写转账哈希/单号：`
                      : `Transfer ${buyingListing.priceUsdt} USDT (BEP20) and paste TxHash:`}
                  </label>
                  <input
                    type="text"
                    placeholder={lang === "zh" ? "粘贴 TxHash 或转账后 6 位..." : "Paste TxHash..."}
                    value={directTxHash}
                    onChange={(e) => setDirectTxHash(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-mono text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="mt-4 space-y-2 rounded-2xl bg-[#fff8ef] border border-[#ff9500]/20 p-4 text-xs leading-relaxed text-[#7c4a00]">
              <p>{t.rule1}</p>
              <p>{t.rule2}</p>
              <p>{t.rule3}</p>
            </div>

            <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-xs text-[#1d1d1f]">
              <input
                type="checkbox"
                checked={agreedRules}
                onChange={(e) => setAgreedRules(e.target.checked)}
                className="h-4 w-4 rounded accent-[#0071e3]"
              />
              <span>
                {lang === "zh"
                  ? "我已阅读并同意以上 3 条担保与录屏仲裁规则"
                  : "I agree to the 3 escrow & video arbitration rules"}
              </span>
            </label>

            <div className="mt-6 flex gap-2.5">
              <button
                onClick={() => setBuyingListing(null)}
                className="flex-1 rounded-full bg-[#f5f5f7] py-2.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#e8e8ed] transition"
              >
                {t.cancel}
              </button>
              <button
                disabled={!agreedRules || txPending}
                onClick={
                  payMethod === "direct" ? handleDirectTransferOrder : handleCreateOrder
                }
                className="flex-1 rounded-full liquid-btn-primary py-2.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {txPending
                  ? lang === "zh"
                    ? "提交确认中..."
                    : "Confirming..."
                  : payMethod === "direct"
                    ? lang === "zh"
                      ? "我已转 U，提交担保订单"
                      : "I've Paid, Submit Order"
                    : t.lockUsdt}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
