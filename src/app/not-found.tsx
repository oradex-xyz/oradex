import Link from "next/link";

export default function NotFound() {
  return (
    <section className="ox-wrap grid min-h-[60vh] content-center gap-6 py-24">
      <p className="ox-kicker">404</p>
      <h1 className="ox-h2">Nothing here.</h1>
      <p className="ox-body max-w-[56ch]">This page does not exist. Every stock-token market ORADEX reads is listed on the board.</p>
      <Link href="/board" className="ox-btn w-fit">
        Open the board <span className="arr">→</span>
      </Link>
    </section>
  );
}
