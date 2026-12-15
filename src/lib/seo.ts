import type { Metadata } from "next";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { recorderSentence } from "@/config/contracts";

/** Share image version: bump when src/app/opengraph-image.jpg changes (scripts/make-assets.mjs prints it). */
export const OG_V = "f6d5f78b";
export const OG_ALT = `${BRAND.name}: oracle, pool and feed prices of every stock-token lending market on Robinhood Chain, side by side.`;

export const HOME_TITLE = `${BRAND.name} | Oracle, pool and feed prices of Robinhood Chain lending markets`;
export const HOME_DESCRIPTION = `${BRAND.slogan} ${recorderSentence()}`;

export const LIMITS =
  "Prices are what each contract answered at one block. A small gap between an oracle, a pool and a feed is normal, and a large one is not proof of manipulation. A 24/5 stock feed pauses while the US market is closed. Cost to move is a rough estimate from pool liquidity that ignores arbitrage. A green market is not a safety guarantee.";

export function pageMeta({ path, title, description, noindex = false }: { path: string; title: string; description: string; noindex?: boolean }): Metadata {
  const url = `${BRAND.url}${path === "/" ? "" : path}`;
  const images = [{ url: `/opengraph-image.jpg?v=${OG_V}`, width: 1200, height: 630, alt: OG_ALT }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: BRAND.name, title, description, locale: "en_US", images },
    twitter: {
      card: "summary_large_image",
      ...(BRAND.hasX ? { site: BRAND.xHandle, creator: BRAND.xHandle } : {}),
      title,
      description,
      images: [{ url: `/opengraph-image.jpg?v=${OG_V}`, alt: OG_ALT }],
    },
    robots: noindex ? { index: false, follow: true } : undefined,
  };
}

export const siteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: BRAND.name,
  url: BRAND.url,
  description: HOME_DESCRIPTION,
  ...(BRAND.hasX || hasGithub ? { sameAs: [...(BRAND.hasX ? [BRAND.x] : []), ...(hasGithub ? [BRAND.github] : [])] } : {}),
  about: { "@type": "Thing", name: `Price oracles of lending markets on ${CHAIN.name}` },
};

export function faqLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  };
}

/** JSON-LD as an inline script body; "<" escaped so text can never close the tag. */
export const ldJson = (data: unknown) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });
