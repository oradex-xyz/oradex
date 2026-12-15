/** Header menus, in order (the reference's "+" menus). */
export const MENUS: { label: string; items: { href: string; label: string; note: string }[] }[] = [
  {
    label: "Markets",
    items: [
      { href: "/board", label: "Board", note: "Every stock-token market, three prices each" },
      { href: "/board?kind=twap", label: "TWAP markets", note: "Oracles that read a pool average" },
    ],
  },
  {
    label: "Proof",
    items: [
      { href: "/method", label: "Method", note: "Classes, formulas, status rules" },
      { href: "/evidence", label: "Evidence", note: "Contract, tests, addresses" },
    ],
  },
  {
    label: "Project",
    items: [
      { href: "/roadmap", label: "Roadmap", note: "Built now, planned next" },
      { href: "/token", label: "Token", note: "$ORDX, address and features" },
    ],
  },
];

/** Flat list for the mobile menu and the footer. */
export const NAV = MENUS.flatMap((m) => m.items).filter((i) => !i.href.includes("?"));

/** Every public route, for the sitemap. Market pages are added from the snapshot. */
export const ROUTES = ["/", "/board", "/method", "/evidence", "/roadmap", "/token"];
