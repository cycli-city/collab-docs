/**
 * Who may do what, as data. The server enforces it (lib/server/access.ts); the browser uses
 * the same table only to decide what to show, never to decide what is allowed.
 */
export type Role = "owner" | "editor" | "viewer";

export type Action =
  | "read" // open, export, see who has access, see history
  | "edit" // change content, rename, restore a version
  | "comment" // start a thread, reply, resolve and reopen (reading comments is "read")
  | "share" // add people, change their role, remove them
  | "delete";

const ALLOWED: Record<Action, readonly Role[]> = {
  read: ["owner", "editor", "viewer"],
  edit: ["owner", "editor"],
  // Anchors live in the content, so commenting needs the right to change it.
  comment: ["owner", "editor"],
  share: ["owner"],
  delete: ["owner"],
};

export function can(role: Role, action: Action): boolean {
  return ALLOWED[action].includes(role);
}
