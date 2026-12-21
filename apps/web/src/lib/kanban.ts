// The board's columns, in the order they appear from left to right.
import type { Application, ApplicationStatus } from "@jobpilot/shared-types";

export const KANBAN_COLUMNS: { status: ApplicationStatus; label: string }[] = [
  { status: "wishlist", label: "Wishlist" },
  { status: "applied", label: "Applied" },
  { status: "interview", label: "Interview" },
  { status: "offer", label: "Offer" },
  { status: "rejected", label: "Rejected" },
];

export function groupApplicationsByStatus(
  applications: Application[],
): Record<ApplicationStatus, Application[]> {
  return {
    wishlist: applications.filter((a) => a.status === "wishlist"),
    applied: applications.filter((a) => a.status === "applied"),
    interview: applications.filter((a) => a.status === "interview"),
    offer: applications.filter((a) => a.status === "offer"),
    rejected: applications.filter((a) => a.status === "rejected"),
  };
}
