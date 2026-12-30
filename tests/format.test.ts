import { describe, expect, it } from "vitest";

import { avatarColor, dayLabel, initials, plural, timeAgo } from "@/lib/format";

describe("avatars", () => {
  it("gives each demo person their own colour, the same everywhere", () => {
    const colors = ["Ava Patel", "Ben Okafor", "Chloe Martin"].map(avatarColor);
    expect(new Set(colors).size).toBe(3);
    expect(avatarColor("  ava patel ")).toBe(avatarColor("Ava Patel"));
  });

  it("always returns a colour from the palette", () => {
    for (let i = 0; i < 500; i++) expect(avatarColor(`Person ${i} ${"x".repeat(i % 7)}`)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("spreads many names across every colour", () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => avatarColor(`Name ${i}`)));
    expect(used.size).toBe(7);
  });

  it.each([
    ["Ava Patel", "AP"],
    ["Mary Ann de la Cruz", "MC"],
    ["Prince", "PR"],
    ["  ", "?"],
  ])("initials of %j are %s", (name, expected) => expect(initials(name)).toBe(expected));
});

describe("times", () => {
  const now = new Date("2027-03-10T15:00:00Z").getTime();
  it.each([
    ["2027-03-10T14:59:40Z", "just now"],
    ["2027-03-10T14:55:00Z", "5 minutes ago"],
    ["2027-03-10T12:00:00Z", "3 hours ago"],
    ["2027-03-09T14:00:00Z", "yesterday"],
    ["2027-03-01T15:00:00Z", "Mar 1"],
    ["2026-12-25T15:00:00Z", "Dec 25, 2026"],
  ])("%s is %j", (iso, expected) => expect(timeAgo(iso, now)).toBe(expected));

  it("labels history days", () => {
    expect(dayLabel(new Date(now - 60_000).toISOString(), now)).toBe("Today");
  });

  it("pluralises", () => {
    expect(plural(1, "word")).toBe("1 word");
    expect(plural(1200, "word")).toBe("1,200 words");
  });
});
