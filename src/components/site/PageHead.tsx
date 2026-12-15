/* Inner-page head (reference: section kicker number, giant two-tone headline, muted paragraph). */
export function PageHead({ kicker, title, muted, children }: { kicker: string; title: string; muted?: string; children?: React.ReactNode }) {
  return (
    <section className="ox-wrap grid gap-6 pb-12 pt-16 lg:pb-16 lg:pt-24">
      <p className="ox-kicker ox-rise">{kicker}</p>
      <h1 className="ox-h1 max-w-[1100px]">
        <span className="ox-in-x block">{title}</span>
        {muted ? (
          <span className="ox-in-x block text-muted" style={{ ["--d" as string]: 1 }}>
            {muted}
          </span>
        ) : null}
      </h1>
      {children ? (
        <div className="ox-lead ox-rise grid max-w-[860px] gap-3" style={{ ["--d" as string]: 2 }}>
          {children}
        </div>
      ) : null}
    </section>
  );
}
