import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClaudeHub — Global P2P Claude Pro Marketplace (USDT Escrow)",
  description:
    "Direct P2P Claude Pro account trading worldwide with non-custodial BSC USDT smart contract escrow and verified on-chain settlement.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh">
      <body className="min-h-screen antialiased selection:bg-[#d97757]/20 selection:text-[#141413]">
        {children}
      </body>
    </html>
  );
}
