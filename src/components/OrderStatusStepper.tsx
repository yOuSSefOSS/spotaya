import type { OrderStatus } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";

const STEPS: Array<{ key: "placed" | "confirmed" | "shipped" | "delivered"; minIndex: number }> = [
  { key: "placed", minIndex: 0 },
  { key: "confirmed", minIndex: 1 },
  { key: "shipped", minIndex: 2 },
  { key: "delivered", minIndex: 3 },
];

function getStepIndex(status: OrderStatus): number {
  switch (status) {
    case "new":
    case "pending_whatsapp":
    case "awaiting_payment":
      return 0;
    case "confirmed":
      return 1;
    case "shipped":
      return 2;
    case "delivered":
      return 3;
    default:
      return -1;
  }
}

export function OrderStatusStepper({
  status,
  locale,
}: {
  status: OrderStatus;
  locale: Locale;
}) {
  const dict = getDictionary(locale);

  if (status === "cancelled" || status === "returned") {
    return (
      <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-bold text-red-600 dark:text-red-300 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-red-500 shrink-0" />
        <span>{dict.order.statuses[status]}</span>
      </div>
    );
  }

  const currentIdx = getStepIndex(status);

  return (
    <div className="rounded-2xl border border-line bg-canvas/70 px-3 py-4 sm:px-5">
      <ol className="grid grid-cols-4 gap-1 sm:gap-2">
        {STEPS.map((step, idx) => {
          const done = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          return (
            <li key={step.key} className="relative flex flex-col items-center text-center gap-1.5">
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute top-3.5 -start-1/2 w-full h-0.5 ${
                    idx <= currentIdx ? "bg-pine" : "bg-line"
                  }`}
                />
              )}
              <span
                className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold transition-all ${
                  done
                    ? isCurrent
                      ? "bg-ochre text-[#0b130f] ring-4 ring-ochre/25"
                      : "bg-pine text-white"
                    : "border border-line bg-surface text-ink-muted"
                }`}
              >
                {idx < currentIdx ? "✓" : idx + 1}
              </span>
              <span
                className={`text-[10.5px] sm:text-xs font-bold leading-tight ${
                  done ? "text-ink" : "text-ink-muted"
                }`}
              >
                {dict.order.stepper[step.key]}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
