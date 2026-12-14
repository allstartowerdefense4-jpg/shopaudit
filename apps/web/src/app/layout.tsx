import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShopAudit | Shopify storefront audits",
  description:
    "Check public Shopify stores for search, product, performance and accessibility issues. Review evidence, prioritize fixes and compare results with an open-source auditor.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
