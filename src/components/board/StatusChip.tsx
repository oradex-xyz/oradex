import type { Status } from "@/lib/oracle";

/** Words for each status. Colour is never the only signal: every chip carries its word. */
export const STATUS_WORD: Record<Status, string> = { green: "In line", amber: "Check", red: "Flagged", grey: "No data" };

export function StatusChip({ status }: { status: Status }) {
  return (
    <span className={`ox-chip ${status}`} data-status={status}>
      <span className="ox-sq" aria-hidden="true" />
      {STATUS_WORD[status]}
    </span>
  );
}
