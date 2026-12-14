import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClaudeHub | Global P2P Claude Account Marketplace (USDT Escrow)",
  description:
    "Cut out middlemen. Buy and sell Claude Pro, Claude Max, and Claude Team accounts directly worldwide with non-custodial USDT smart contract escrow.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh">
      <body className="min-h-screen antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
