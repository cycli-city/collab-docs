import { Crown, Eye, PenLine } from "lucide-react";

import { cn } from "@/lib/cn";
import { avatarColor, initials } from "@/lib/format";
import type { Role } from "@/lib/access-rules";

export function Avatar({
  id,
  name,
  size = "md",
  ring,
  className,
}: {
  id: string;
  name: string;
  size?: "sm" | "md" | "lg";
  ring?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none",
        size === "sm" && "size-6 text-[10px]",
        size === "md" && "size-8 text-xs",
        size === "lg" && "size-10 text-sm",
        ring && "ring-2 ring-panel",
        className,
      )}
      style={{ backgroundColor: avatarColor(name) }}
      data-person={id}
    >
      {initials(name)}
    </span>
  );
}

const ROLE_LABEL: Record<Role, string> = { owner: "Owner", editor: "Can edit", viewer: "Can view" };
const ROLE_ICON = { owner: Crown, editor: PenLine, viewer: Eye } as const;

export const roleLabel = (role: Role) => ROLE_LABEL[role];

/** Shown wherever a role matters, so "can I edit this?" is never a guess. */
export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const Icon = ROLE_ICON[role];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        role === "owner" && "bg-sunk text-ink-2",
        role === "editor" && "bg-accent-soft text-accent-ink",
        role === "viewer" && "bg-sunk text-ink-2 ring-1 ring-line-strong ring-inset",
        className,
      )}
    >
      <Icon aria-hidden className="size-3" />
      {ROLE_LABEL[role]}
    </span>
  );
}
