import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShopAudit — Free Open-Source Shopify Storefront Auditor",
  description:
    "Audit public Shopify storefronts for SEO, Performance, Shopify best practices, and WCAG Accessibility. Free, open source, and self-hostable.",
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
