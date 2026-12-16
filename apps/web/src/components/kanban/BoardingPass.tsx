import type { ApplicationStatus } from "@jobpilot/shared-types";
import { KANBAN_COLUMNS } from "@/lib/applicationsApi";
import { cn } from "@/lib/utils";

const statusLabel = Object.fromEntries(
  KANBAN_COLUMNS.map((column) => [column.status, column.label]),
) as Record<ApplicationStatus, string>;

const stampInk: Record<ApplicationStatus, string> = {
  wishlist: "border-foreground/70 text-foreground/80",
  applied: "border-foreground text-foreground",
  interview: "border-foreground text-foreground",
  offer: "border-foreground bg-accent text-accent-foreground",
  rejected: "border-muted-foreground/70 text-muted-foreground",
};

interface BoardingPassProps {
  role: string;
  company: string;
  status: ApplicationStatus;
  matchScore?: number | null;
  /** Play the stamp animation on the stub (the card just landed in this column). */
  stamped?: boolean;
  className?: string;
}

/** One job application drawn as a small boarding pass with a tear-off status stub. */
export function BoardingPass({
  role,
  company,
  status,
  matchScore,
  stamped = false,
  className,
}: BoardingPassProps) {
  return (
    <div
      className={cn(
        "pass grid min-h-[5.5rem] grid-cols-[1fr_auto] rounded-md bg-card text-card-foreground",
        className,
      )}
    >
      <div className="min-w-0 px-3.5 py-3">
        <p className="line-clamp-2 font-display text-[1.0625rem] font-semibold leading-tight">
          {role}
        </p>
        <p className="mt-1 truncate text-sm text-muted-foreground">{company}</p>
        {matchScore != null ? (
          <p className="mt-2 text-xs font-medium text-muted-foreground">{matchScore}% match</p>
        ) : null}
      </div>
      <div className="pass-stub flex items-center justify-center px-1.5">
        <span
          key={status}
          className={cn(
            "pass-stamp inline-block rounded-[3px] border-2 px-1.5 py-0.5 font-display text-[0.8125rem] font-semibold leading-tight",
            stampInk[status],
            stamped && "pass-stamp-new",
          )}
        >
          {statusLabel[status]}
        </span>
      </div>
    </div>
  );
}
