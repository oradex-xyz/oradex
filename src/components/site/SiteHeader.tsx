"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MENUS, NAV } from "@/config/nav";
import { BRAND } from "@/config/brand";
import { Wordmark } from "@/components/site/Mark";
import { ArrowUpRight, CloseIcon, MenuIcon } from "@/components/site/Icons";
import { NavWallet } from "@/components/wallet/WalletButton";

/*
 * Header (reference: sticky 56 px bar; green logo block on the left; "+" menus; a dark block action and a green block action on
 * the right; shadow once the page scrolls; a 3 px progress bar on top). Below 1024 px: logo, wallet, burger that opens a
 * full-screen menu.
 */
export function SiteHeader() {
  const path = usePathname();
  const [menuOn, setMenuOn] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<{ i: number; path: string } | null>(null);
  // A menu closes on navigation: it is open only for the path it was opened on.
  const drop = dropOn && dropOn.path === path ? dropOn.i : null;
  const setDrop = (i: number | null) => setDropOn(i === null ? null : { i, path });
  const [scrolled, setScrolled] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const open = menuOn === path;

  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - innerHeight;
        if (bar.current) bar.current.style.width = `${max > 0 ? Math.min(100, (scrollY / max) * 100) : 0}%`;
        setScrolled(scrollY > 4);
      });
    };
    on();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
    };
  }, []);
  useEffect(() => {
    if (drop === null) return;
    const close = (e: PointerEvent) => {
      if (!nav.current?.contains(e.target as Node)) setDropOn(null);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setDropOn(null);
    document.addEventListener("pointerdown", close);
    addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      removeEventListener("keydown", key);
    };
  }, [drop]);
  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
  }, [open]);

  const inMenu = (i: number) => MENUS[i].items.some((it) => path === it.href.split("?")[0] || path.startsWith(`${it.href.split("?")[0]}/`));

  return (
    <>
      <div ref={bar} className="ox-progress" aria-hidden="true" />
      <header className={`ox-header ${scrolled ? "scrolled" : ""}`}>
        <div className="ox-full flex h-full items-stretch justify-between">
          <Link href="/" aria-label={`${BRAND.name} home`} className="ox-logo">
            <Wordmark />
          </Link>
          <nav ref={nav} aria-label="Main" className="relative hidden items-stretch lg:flex">
            {MENUS.map((m, i) => (
              <div key={m.label} className="relative">
                <button type="button" className="ox-menubtn" aria-expanded={drop === i} data-current={inMenu(i)} onClick={() => setDrop(drop === i ? null : i)}>
                  {m.label}
                  <span className="plus" aria-hidden="true">+</span>
                </button>
                {drop === i ? (
                  <div className="ox-drop left-0" role="menu">
                    {m.items.map((it) => (
                      <Link key={it.href} href={it.href} role="menuitem" onClick={() => setDrop(null)}>
                        <b className="font-medium transition-colors">{it.label}</b>
                        <span className="text-[13px] text-muted">{it.note}</span>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
            <NavWallet label="Connect wallet" />
            <Link href="/board" className="ox-launch">
              Open board <ArrowUpRight size={16} />
            </Link>
          </nav>
          <div className="flex min-w-0 items-stretch lg:hidden">
            <NavWallet label="Connect" />
            <button type="button" className="ox-burger" aria-label="Open menu" aria-expanded={open} onClick={() => setMenuOn(path)}>
              <MenuIcon size={20} />
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <div className="ox-mobile-menu lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="flex h-14 shrink-0 items-stretch justify-between border-b border-line">
            <Link href="/" className="ox-logo" onClick={() => setMenuOn(null)}>
              <Wordmark />
            </Link>
            <button type="button" className="ox-burger" aria-label="Close menu" onClick={() => setMenuOn(null)}>
              <CloseIcon size={20} />
            </button>
          </div>
          <nav aria-label="Main" className="grid overflow-y-auto">
            <Link href="/" className="big" onClick={() => setMenuOn(null)}>
              Home <span aria-hidden="true">→</span>
            </Link>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="big" onClick={() => setMenuOn(null)} aria-current={path === n.href ? "page" : undefined}>
                {n.label} <span aria-hidden="true">→</span>
              </Link>
            ))}
          </nav>
          <div className="mt-auto p-[var(--gut)]">
            <Link href="/board" className="ox-btn w-full" onClick={() => setMenuOn(null)}>
              Open board <span className="arr">→</span>
            </Link>
          </div>
        </div>
      ) : null}
    </>
  );
}
