import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import type { ApplicationStatus } from "@jobpilot/shared-types";
import { useState, type KeyboardEvent } from "react";
import { BoardingPass } from "@/components/kanban/BoardingPass";
import { KANBAN_COLUMNS } from "@/lib/applicationsApi";
import { cn } from "@/lib/utils";

interface DemoCard {
  id: string;
  role: string;
  company: string;
  status: ApplicationStatus;
  matchScore: number | null;
}

const columns = KANBAN_COLUMNS.filter((column) => column.status !== "rejected");

const startingCards: DemoCard[] = [
  {
    id: "c1",
    role: "Product designer",
    company: "Halcyon Health",
    status: "wishlist",
    matchScore: 74,
  },
  {
    id: "c2",
    role: "Data analyst",
    company: "Tern Logistics",
    status: "wishlist",
    matchScore: null,
  },
  {
    id: "c3",
    role: "Support engineer",
    company: "Brightline Studio",
    status: "applied",
    matchScore: 81,
  },
  {
    id: "c4",
    role: "Frontend developer",
    company: "Marlow & Finch",
    status: "interview",
    matchScore: 68,
  },
  { id: "c5", role: "UX researcher", company: "Quill Books", status: "offer", matchScore: 88 },
];

function labelOf(status: ApplicationStatus) {
  return columns.find((column) => column.status === status)?.label ?? status;
}

/** A small, local-only board on the landing page. Nothing is saved. */
export function DemoBoard() {
  const [cards, setCards] = useState(startingCards);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [stampedId, setStampedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
  );

  function move(id: string, status: ApplicationStatus) {
    const card = cards.find((entry) => entry.id === id);
    if (!card || card.status === status) return;
    setCards((prev) => prev.map((entry) => (entry.id === id ? { ...entry, status } : entry)));
    setStampedId(id);
    setAnnouncement(`${card.role} moved to ${labelOf(status)}.`);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    if (event.over) move(String(event.active.id), event.over.id as ApplicationStatus);
  }

  function handleKeyDown(event: KeyboardEvent, card: DemoCard) {
    const index = columns.findIndex((column) => column.status === card.status);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const next = columns[index + step];
    if (!step || !next) return;
    event.preventDefault();
    move(card.id, next.status);
    // The card re-renders in its new column; keep keyboard focus on it.
    requestAnimationFrame(() => document.getElementById(`demo-${card.id}`)?.focus());
  }

  const activeCard = cards.find((card) => card.id === activeId) ?? null;

  return (
    <DndContext
      sensors={sensors}
      accessibility={{
        screenReaderInstructions: {
          draggable: "Press the left or right arrow key to move this card to another column.",
        },
        announcements: {
          onDragStart: () => "",
          onDragOver: () => "",
          onDragEnd: () => "",
          onDragCancel: () => "Move cancelled.",
        },
      }}
      onDragStart={(event) => setActiveId(String(event.active.id))}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={handleDragEnd}
    >
      <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
        {columns.map((column) => (
          <DemoColumn
            key={column.status}
            status={column.status}
            label={column.label}
            cards={cards.filter((card) => card.status === column.status)}
            stampedId={stampedId}
            onKeyDown={handleKeyDown}
          />
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <DragOverlay dropAnimation={null}>
        {activeCard ? (
          <div className="pass-lifted">
            <BoardingPass
              role={activeCard.role}
              company={activeCard.company}
              status={activeCard.status}
              matchScore={activeCard.matchScore}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

interface DemoColumnProps {
  status: ApplicationStatus;
  label: string;
  cards: DemoCard[];
  stampedId: string | null;
  onKeyDown: (event: KeyboardEvent, card: DemoCard) => void;
}

function DemoColumn({ status, label, cards, stampedId, onKeyDown }: DemoColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section aria-label={`${label}, ${cards.length} ${cards.length === 1 ? "job" : "jobs"}`}>
      <h3 className="flex items-baseline gap-2 font-display text-base font-semibold">
        {label}
        <span className="font-sans text-sm font-normal text-sky-foreground/70">{cards.length}</span>
      </h3>
      <div
        ref={setNodeRef}
        className={cn(
          "mt-3 flex min-h-[6.5rem] flex-col gap-2.5 rounded-lg outline-dashed outline-2 outline-offset-4 outline-transparent transition-[outline-color] duration-150",
          isOver && "outline-sky-foreground/40",
        )}
      >
        {cards.map((card) => (
          <DemoPass
            key={card.id}
            card={card}
            stamped={card.id === stampedId}
            onKeyDown={onKeyDown}
          />
        ))}
        {cards.length === 0 ? (
          <p className="px-1 py-4 text-sm text-sky-foreground/70">Drop a card here</p>
        ) : null}
      </div>
    </section>
  );
}

interface DemoPassProps {
  card: DemoCard;
  stamped: boolean;
  onKeyDown: (event: KeyboardEvent, card: DemoCard) => void;
}

function DemoPass({ card, stamped, onKeyDown }: DemoPassProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.id });

  return (
    <div
      ref={setNodeRef}
      id={`demo-${card.id}`}
      {...attributes}
      {...listeners}
      aria-roledescription="job card"
      aria-label={`${card.role} at ${card.company}, ${labelOf(card.status)}`}
      onKeyDown={(event) => onKeyDown(event, card)}
      className={cn(
        "cursor-grab touch-manipulation select-none rounded-md active:cursor-grabbing",
        isDragging && "opacity-30",
      )}
    >
      <BoardingPass
        role={card.role}
        company={card.company}
        status={card.status}
        matchScore={card.matchScore}
        stamped={stamped}
      />
    </div>
  );
}
