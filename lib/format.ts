const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const sameYear = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const otherYear = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });
const clock = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" });
const full = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/** "just now", "5 minutes ago", "yesterday", "Mar 4", "Mar 4, 2025". */
export function timeAgo(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  const diff = now - then;
  if (diff < 45_000) return "just now";
  if (diff < HOUR) return relative.format(-Math.round(diff / MINUTE), "minute");
  if (diff < DAY) return relative.format(-Math.round(diff / HOUR), "hour");
  if (diff < 7 * DAY) return relative.format(-Math.round(diff / DAY), "day");
  const date = new Date(then);
  return (date.getFullYear() === new Date(now).getFullYear() ? sameYear : otherYear).format(date);
}

export const clockTime = (iso: string) => clock.format(new Date(iso));
export const fullDate = (iso: string) => full.format(new Date(iso));

/** Groups for the history list: "Today", "Yesterday", or a date. */
export function dayLabel(iso: string, now = Date.now()): string {
  const date = new Date(iso);
  const today = new Date(now);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  if (date.getTime() >= startOfToday) return "Today";
  if (date.getTime() >= startOfToday - DAY) return "Yesterday";
  return (date.getFullYear() === today.getFullYear() ? sameYear : otherYear).format(date);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]![0], parts.at(-1)![0]] : [parts[0]?.[0], parts[0]?.[1]];
  return letters.filter(Boolean).join("").toUpperCase() || "?";
}

/**
 * Seven colours that all keep white initials readable (contrast of 4.5 or more). Seven, a
 * prime, so `hash % 7` depends on every bit of the hash rather than only the lowest few.
 */
const AVATAR_COLORS = ["#0d6b62", "#3a56c9", "#7d3fb8", "#b3401a", "#a61f5a", "#4a6b12", "#8a4b0f"];

/**
 * A person's colour, from their name, so it is the same on every screen and every deployment.
 * FNV-1a spreads similar names apart better than a simple multiply-and-add.
 * (`^` yields a signed number in JavaScript, so each step is brought back to unsigned.)
 */
export function avatarColor(name: string): string {
  let hash = 0x811c9dc5;
  for (const char of name.trim().toLowerCase()) {
    hash = (hash ^ char.codePointAt(0)!) >>> 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]!;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
}
