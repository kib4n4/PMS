import { cn } from "@/lib/utils";

/**
 * Makao geometric logo mark — combines a pitched residential roofline
 * with balanced ledger rule lines inside a crisp architectural frame.
 */
export function BrandMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
        inverted ? "bg-teal-500 text-white" : "bg-ink-900 text-mist-50",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.5 11.2L12 4.5l8.5 6.7" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.5 10.5V19h11v-8.5" />
        <path strokeLinecap="round" d="M9.5 14h5M9.5 16.6h3.5" />
      </svg>
    </span>
  );
}
