import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";
import { JsonLd } from "@/components/site/JsonLd";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Motion } from "@/components/site/Motion";
import { MOTION_BOOT } from "@/lib/motionBoot";
import { WalletModalProvider } from "@/components/wallet/WalletButton";
import { WalletProvider } from "@/components/wallet/WalletProvider";
import { BRAND, DOMAIN_LIVE } from "@/config/brand";
import { HOME_DESCRIPTION, HOME_TITLE, siteLd } from "@/lib/seo";

// Self-hosted, SIL Open Font License (src/fonts/OFL-*.txt).
const sans = localFont({ src: [{ path: "../fonts/inter-tight-latin-wght.woff2", weight: "100 900", style: "normal" }], variable: "--font-inter-tight", display: "swap" });
const display = localFont({ src: [{ path: "../fonts/dm-sans-latin-wght.woff2", weight: "100 1000", style: "normal" }], variable: "--font-dm-sans", display: "swap" });
const mono = localFont({ src: [{ path: "../fonts/dm-mono-latin-400.woff2", weight: "400", style: "normal" }], variable: "--font-dm-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: { default: HOME_TITLE, template: `%s | ${BRAND.name}` },
  description: HOME_DESCRIPTION,
  applicationName: BRAND.name,
  icons: { icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icon.png", type: "image/png", sizes: "192x192" }], apple: "/apple-icon.png" },
  ...(DOMAIN_LIVE ? {} : { robots: { index: false, follow: true } }),
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Motion gate before first paint (skipped under reduced motion); see components/site/Motion.tsx */}
        <script dangerouslySetInnerHTML={{ __html: MOTION_BOOT }} />
      </head>
      <body>
        <a className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-lime focus:px-4 focus:py-2 focus:text-black" href="#main">
          Skip to content
        </a>
        <JsonLd data={siteLd} />
        <WalletProvider>
          <WalletModalProvider>
            <Link href="/#read-now" className="ox-announce" data-testid="announce">
              <span>One click, no wallet: read a pool-average oracle straight from the chain.</span>
              <span className="font-semibold">Read it now →</span>
            </Link>
            <SiteHeader />
            <main id="main">{children}</main>
            <SiteFooter />
            <Motion />
          </WalletModalProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
