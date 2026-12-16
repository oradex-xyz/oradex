"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Custom event the home page's ReadNow listens for: a same-page hash link uses pushState, which fires no hashchange. */
export const READ_NOW_EVENT = "oradex:read-now";

/* Top strip. From any page it goes to /#read-now (ReadNow opens on that hash); on the home page it also asks the panel to open. */
export function Announce() {
  const path = usePathname();
  return (
    <Link
      href="/#read-now"
      className="ox-announce"
      data-testid="announce"
      onClick={() => {
        if (path === "/") window.dispatchEvent(new Event(READ_NOW_EVENT));
      }}
    >
      <span>One click, no wallet: read a pool-average oracle straight from the chain.</span>
      <span className="font-semibold">Read it now →</span>
    </Link>
  );
}
