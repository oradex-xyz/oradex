import Link from "next/link";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { Mark, Wordmark } from "@/components/site/Mark";
import { CaPill } from "@/components/site/CaPill";
import { GithubIcon, XIcon } from "@/components/site/Icons";

type Col = { title: string; links: [string, string][] };

/* Footer (reference: black, three link columns, a large green square with the mark, a legal row). */
export function SiteFooter() {
  const cols: Col[] = [
    { title: "Markets", links: [["/board", "Board"], ["/board?kind=twap", "TWAP markets"], ["/method", "Method and limits"]] },
    { title: "Proof", links: [["/evidence", "Evidence"], ["/api/proof", "/api/proof"], ["/api/health", "/api/health"], ["/llms.txt", "llms.txt"]] },
    { title: "Project", links: [["/roadmap", "Roadmap"], ["/token", `${BRAND.symbol} token`]] },
  ];
  return (
    <footer className="ox-footer">
      <div className="ox-wrap grid gap-12 py-12 md:py-20">
        <div className="grid gap-12 lg:grid-cols-[1fr_auto]">
          <div className="grid content-start gap-10">
            <Wordmark size={18} />
            <div className="grid gap-10 sm:grid-cols-3">
              {cols.map((c) => (
                <div key={c.title} className="grid content-start gap-3">
                  <p className="ox-foot-h">{c.title}</p>
                  {c.links.map(([href, label]) => (
                    <Link key={href} href={href} className="ox-foot-a w-fit">
                      {label}
                    </Link>
                  ))}
                </div>
              ))}
            </div>
            <div className="grid max-w-[520px] gap-4">
              <CaPill testid="footer-ca" />
              {BRAND.hasX || hasGithub ? (
                <div className="flex gap-4 text-muted">
                  {BRAND.hasX ? (
                    <a href={BRAND.x} target="_blank" rel="noreferrer" aria-label={`${BRAND.name} on X`} className="hover:text-lime">
                      <XIcon size={16} />
                    </a>
                  ) : null}
                  {hasGithub ? (
                    <a href={BRAND.github} target="_blank" rel="noreferrer" aria-label="Source code" className="hover:text-lime">
                      <GithubIcon size={16} />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          <div className="ox-square" aria-hidden="true">
            <Mark size={96} />
          </div>
        </div>
        <div className="ox-rule flex flex-wrap justify-between gap-3 pt-6 text-[13px] text-faint">
          <span>
            © {new Date().getUTCFullYear()} {BRAND.name}. Prices are read from public contracts; a calm market here is not a safety guarantee.
          </span>
          <span className="ox-mono">
            {CHAIN.name} · chain id {CHAIN.id}
          </span>
        </div>
      </div>
    </footer>
  );
}
