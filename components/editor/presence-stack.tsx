"use client";

import { Avatar } from "@/components/people";
import { Tooltip } from "@/components/ui/tooltip";
import type { Collaborator } from "@/lib/server/presence";

/** Who else has the document open right now, and whether they're typing. */
export function PresenceStack({ people }: { people: Collaborator[] }) {
  if (people.length === 0) return null;
  const shown = people.slice(0, 3);
  const extra = people.length - shown.length;
  const summary = people.map((p) => `${p.name} (${p.mode})`).join(", ");
  return (
    <div className="flex items-center" role="group" aria-label={`Also here: ${summary}`}>
      <ul className="flex -space-x-1.5">
        {shown.map((person) => (
          <li key={person.id}>
            <Tooltip label={`${person.name} is ${person.mode === "editing" ? "editing" : "viewing"}`}>
              <span tabIndex={0} className="relative block rounded-full" data-testid="presence-avatar">
                <Avatar id={person.id} name={person.name} size="sm" ring />
                {person.mode === "editing" ? (
                  <span aria-hidden className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-ok ring-2 ring-panel" />
                ) : null}
              </span>
            </Tooltip>
          </li>
        ))}
      </ul>
      {extra > 0 ? <span className="ml-1.5 text-xs text-ink-3">+{extra}</span> : null}
    </div>
  );
}
