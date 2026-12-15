import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";
import { ROUTES } from "@/config/nav";
import { MARKETS } from "@/lib/markets";

export default function sitemap(): MetadataRoute.Sitemap {
  return [...ROUTES, ...MARKETS.map((m) => `/market/${m.id}`)].map((p) => ({ url: `${BRAND.url}${p === "/" ? "" : p}` }));
}
