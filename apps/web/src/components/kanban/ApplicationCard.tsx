import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Application } from "@jobpilot/shared-types";
import { GripVertical } from "lucide-react";
import { BoardingPass } from "@/components/kanban/BoardingPass";
import { cn } from "@/lib/utils";

interface ApplicationCardProps {
  application: Application;
  onSelect: (application: Application) => void;
  /** The card just moved to this column: stamp the new status on the stub. */
  stamped?: boolean;
}

export function ApplicationCard({ application, onSelect, stamped = false }: ApplicationCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: application.id,
    data: { status: application.status },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article ref={setNodeRef} style={style} className={cn("relative", isDragging && "opacity-30")}>
      <button
        type="button"
        className="block w-full rounded-md text-left"
        onClick={() => onSelect(application)}
        aria-label={`${application.roleTitle} at ${application.company}. Open details`}
      >
        <BoardingPass
          role={application.roleTitle}
          company={application.company}
          status={application.status}
          matchScore={application.matchScore}
          stamped={stamped}
          className="pl-5"
        />
      </button>
      <button
        type="button"
        className="absolute left-0 top-0 flex h-full w-5 cursor-grab items-center justify-center rounded-l-md text-muted-foreground/70 hover:text-foreground active:cursor-grabbing"
        aria-label={`Drag ${application.roleTitle} to another column`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" aria-hidden />
      </button>
    </article>
  );
}
