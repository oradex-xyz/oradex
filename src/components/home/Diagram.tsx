import { Mark } from "@/components/site/Mark";

/*
 * Flow diagram (reference: a dark band with three source boxes in a dotted orbit on the left, a central ring with the logo,
 * three output boxes in an orbit on the right; groups fade in, boxes rise in, the ring turns, dots pulse, packets travel the
 * connectors). Ours: the three price sources of one market, read in one block, compared and recorded, and where they show up.
 * Below 768 px the same content is a stacked list.
 */

const LEFT = [
  { y: 240, label: "MORPHO ORACLE", sub: "price()" },
  { y: 340, label: "UNISWAP V3 POOL", sub: "observe() · slot0()" },
  { y: 440, label: "CHAINLINK FEED", sub: "latestRoundData()" },
];
const RIGHT = [
  { y: 240, label: "BOARD", sub: "every market, one row" },
  { y: 340, label: "MARKET PAGE", sub: "chart · cost to move" },
  { y: 440, label: "ONCHAIN READING", sub: "Reading event" },
];

const box = (x: number, y: number) => `M${x} ${y - 37}h175v75h-175z`;

export function Diagram() {
  const conn = (side: "l" | "r", y: number) => {
    // from the box edge to the small junction square, with a bend, like the reference connectors
    if (side === "l") return `M395 ${y}H430L${y === 340 ? 500 : 480} ${y === 340 ? 340 : y < 340 ? 300 : 380}L500 340`;
    return `M1045 ${y}H1010L${y === 340 ? 940 : 960} ${y === 340 ? 340 : y < 340 ? 300 : 380}L940 340`;
  };
  return (
    <section className="ox-diagram" aria-label="How a reading is made">
      <div className="ox-full hidden py-16 md:block">
        <svg viewBox="0 120 1440 440" className="h-auto w-full" role="img" aria-label="Three price sources read in one block, compared, recorded, shown on the board and market pages">
          <g data-g style={{ ["--dl" as string]: 100 }}>
            <circle cx="308" cy="340" r="205" fill="none" stroke="#2a2e2a" strokeDasharray="2 6" />
            <circle cx="1132" cy="340" r="205" fill="none" stroke="#2a2e2a" strokeDasharray="2 6" />
            <circle cx="720" cy="340" r="152" fill="none" stroke="#2a2e2a" strokeDasharray="2 6" />
            <text x="308" y="160" textAnchor="middle" className="fill-[#f5f6f3] font-mono text-[14px] tracking-[0.06em]">
              PRICE SOURCES
            </text>
            <text x="1132" y="160" textAnchor="middle" className="fill-[#ccff00] font-mono text-[14px] tracking-[0.06em]">
              WHERE IT SHOWS
            </text>
            {[
              [308, 135],
              [308, 545],
              [103, 340],
              [1132, 135],
              [1132, 545],
              [1337, 340],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="2.5" fill="#ccff00" className={`ox-pulse ${i % 2 ? "late" : ""}`} />
            ))}
          </g>
          {LEFT.map((b, i) => (
            <g key={b.label} data-pill style={{ ["--dl" as string]: 300 + i * 200 }}>
              <path d={box(220, b.y)} fill="#0a0a0a" stroke="#3a3f3a" />
              <text x="307" y={b.y - 4} textAnchor="middle" className="fill-[#f5f6f3] font-mono text-[13px] tracking-[0.04em]">
                {b.label}
              </text>
              <text x="307" y={b.y + 18} textAnchor="middle" className="fill-[#7b817b] font-mono text-[11px]">
                {b.sub}
              </text>
            </g>
          ))}
          {RIGHT.map((b, i) => (
            <g key={b.label} data-pill style={{ ["--dl" as string]: 2300 + i * 200 }}>
              <path d={box(1045, b.y)} fill="#0a0a0a" stroke="#3a3f3a" />
              <text x="1132" y={b.y - 4} textAnchor="middle" className="fill-[#f5f6f3] font-mono text-[13px] tracking-[0.04em]">
                {b.label}
              </text>
              <text x="1132" y={b.y + 18} textAnchor="middle" className="fill-[#7b817b] font-mono text-[11px]">
                {b.sub}
              </text>
            </g>
          ))}
          <g data-g style={{ ["--dl" as string]: 1000 }}>
            {LEFT.map((b) => (
              <path key={b.label} id={`in-${b.y}`} d={conn("l", b.y)} fill="none" stroke="#5a605a" strokeWidth="1" />
            ))}
            <path d="M500 324h32v32h-32z" fill="#0a0a0a" stroke="#f5f6f3" />
            <rect x="514" y="338" width="4" height="4" fill="#f5f6f3" />
            <text x="518" y="380" textAnchor="middle" className="fill-[#f5f6f3] font-mono text-[13px]">
              SAME BLOCK
            </text>
            <path id="to-ring" d="M532 340H600" stroke="#ccff00" strokeWidth="1" />
          </g>
          <g data-g style={{ ["--dl" as string]: 1500 }}>
            <text x="720" y="195" textAnchor="middle" className="fill-[#f5f6f3] font-mono text-[13px] tracking-[0.04em]">
              READ &amp; COMPARED
            </text>
            <circle cx="720" cy="340" r="120" fill="none" stroke="#3a3f3a" />
            <circle cx="720" cy="340" r="120" fill="none" stroke="#ccff00" strokeWidth="1.5" strokeDasharray="190 564" className="ox-ring" />
            <rect x="646" y="266" width="148" height="148" fill="#050605" stroke="#2a2e2a" />
            <rect x="654" y="274" width="132" height="132" fill="none" stroke="#1c1f1c" />
            <g className="ox-breath" transform="translate(690 310)" color="#f5f6f3">
              <Mark size={60} />
            </g>
            <text x="720" y="490" textAnchor="middle" className="fill-[#f5f6f3] font-mono text-[13px] tracking-[0.04em]">
              RECORDED BY ANYONE
            </text>
            <text x="720" y="520" textAnchor="middle" className="fill-[#ccff00] font-mono text-[13px] tracking-[0.04em]">
              ORADEX READING
            </text>
          </g>
          <g data-g style={{ ["--dl" as string]: 2000 }}>
            <path id="from-ring" d="M840 340H908" stroke="#ccff00" strokeWidth="1" />
            <path d="M908 324h32v32h-32z" fill="#0a1200" stroke="#ccff00" />
            <rect x="922" y="338" width="4" height="4" fill="#ccff00" />
            <text x="924" y="380" textAnchor="middle" className="fill-[#f5f6f3] font-mono text-[13px]">
              CHECKED
            </text>
            {RIGHT.map((b) => (
              <path key={b.label} d={conn("r", b.y)} fill="none" stroke="#ccff00" strokeOpacity="0.7" strokeWidth="1" />
            ))}
          </g>
          {/* travelling packets along the connectors */}
          <g aria-hidden="true">
            {LEFT.map((b, i) => (
              <circle key={b.label} r="3" fill="#ccff00" className="ox-packet" style={{ offsetPath: `path("${conn("l", b.y)}")`, ["--dl" as string]: i * 700 } as React.CSSProperties} />
            ))}
            {RIGHT.map((b, i) => (
              <circle
                key={b.label}
                r="3"
                fill="#ccff00"
                className="ox-packet"
                style={{ offsetPath: `path("${conn("r", b.y).replace(/^M(\d+) (\d+)H(\d+)L(\d+) (\d+)L(\d+) (\d+)$/, "M$6 $7L$4 $5L$3 $2H$1")}")`, ["--dl" as string]: 1200 + i * 700 } as React.CSSProperties}
              />
            ))}
          </g>
        </svg>
      </div>
      <div className="ox-wrap grid gap-3 py-12 md:hidden" data-reveal>
        <p className="ox-label">Price sources</p>
        {LEFT.map((b) => (
          <div key={b.label} className="border border-line2 bg-panel p-4">
            <p className="font-mono text-[13px]">{b.label}</p>
            <p className="font-mono text-[11px] text-faint">{b.sub}</p>
          </div>
        ))}
        <div className="grid place-items-center gap-2 py-4 text-center">
          <span className="text-lime">↓</span>
          <span className="grid h-24 w-24 place-items-center border border-lime">
            <Mark size={44} />
          </span>
          <p className="font-mono text-[12px] text-lime">READ IN ONE BLOCK · COMPARED · RECORDED BY ANYONE</p>
          <span className="text-lime">↓</span>
        </div>
        <p className="ox-label">Where it shows</p>
        {RIGHT.map((b) => (
          <div key={b.label} className="border border-line2 bg-panel p-4">
            <p className="font-mono text-[13px]">{b.label}</p>
            <p className="font-mono text-[11px] text-faint">{b.sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
