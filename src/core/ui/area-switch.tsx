import Link from "next/link";
import { AREA_HOME, AREA_LABEL, type Area } from "@/core/area-names";

// Vælgeren øverst i computerens menu: Drift / Undervisning, hver med sin egen accentfarve.
export function AreaSwitch({ current, className = "" }: { current: Area; className?: string }) {
  return (
    <nav aria-label="Skift område" className={`flex rounded-[10px] border border-line2 bg-surface p-0.5 ${className}`}>
      {(["drift", "undervisning"] as const).map((area) => (
        <Link
          key={area}
          href={AREA_HOME[area]}
          aria-current={current === area ? "page" : undefined}
          className={`area-${area} flex-1 rounded-lg px-3 py-1.5 text-center text-sm font-bold ${
            current === area ? "bg-accent text-on-accent" : "text-accent-ink hover:bg-accent-bg"
          }`}
        >
          {AREA_LABEL[area]}
        </Link>
      ))}
    </nav>
  );
}
