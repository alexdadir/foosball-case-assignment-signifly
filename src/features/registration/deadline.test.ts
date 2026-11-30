import { describe, expect, it } from "vitest";
import { deadlinePresets, formatCountdown, formatDeadline, fromLocalInput, toLocalInput } from "./deadline";

// Local times on purpose: deadlines are shown in the viewer's own time zone.
const monday = new Date(2026, 10, 30, 9, 30); // Mon 30 Nov 2026, 09:30

describe("formatDeadline", () => {
  it("speaks in days people use", () => {
    expect(formatDeadline(new Date(2026, 10, 30, 16).toISOString(), monday)).toBe("Today, 16:00");
    expect(formatDeadline(new Date(2026, 11, 1, 12).toISOString(), monday)).toBe("Tomorrow, 12:00");
    expect(formatDeadline(new Date(2026, 11, 4, 16).toISOString(), monday)).toBe("Fri 4 Dec, 16:00");
    expect(formatDeadline(new Date(2027, 0, 8, 9).toISOString(), monday)).toBe("Fri 8 Jan 2027, 09:00");
  });
});

describe("formatCountdown", () => {
  const now = monday.getTime();
  it("is coarse, from days down to minutes", () => {
    expect(formatCountdown(new Date(now + 3.5 * 86_400_000).toISOString(), now)).toBe("in 3 days");
    expect(formatCountdown(new Date(now + 26 * 3_600_000).toISOString(), now)).toBe("in 1 day");
    expect(formatCountdown(new Date(now + 5.5 * 3_600_000).toISOString(), now)).toBe("in 5 h");
    expect(formatCountdown(new Date(now + 11.2 * 60_000).toISOString(), now)).toBe("in 12 min");
    expect(formatCountdown(new Date(now + 20_000).toISOString(), now)).toBe("in under a minute");
    expect(formatCountdown(new Date(now - 1).toISOString(), now)).toBe("now");
  });
});

describe("deadlinePresets", () => {
  it("offers tomorrow at noon, Friday afternoon and a week out", () => {
    expect(deadlinePresets(monday).map((p) => p.label)).toEqual([
      "Tomorrow, 12:00",
      "Fri 4 Dec, 16:00",
      "Mon 7 Dec, 12:00",
    ]);
  });

  it("rolls Friday over to next week once this one has passed", () => {
    const fridayEvening = new Date(2026, 11, 4, 17);
    expect(deadlinePresets(fridayEvening).map((p) => p.label)).toEqual([
      "Tomorrow, 12:00",
      "Fri 11 Dec, 12:00",
      "Fri 11 Dec, 16:00",
    ]);
  });
});

describe("datetime-local round trip", () => {
  it("keeps the local wall-clock time", () => {
    const iso = new Date(2026, 11, 4, 16, 5).toISOString();
    expect(toLocalInput(iso)).toBe("2026-12-04T16:05");
    expect(fromLocalInput("2026-12-04T16:05")).toBe(iso);
    expect(fromLocalInput("")).toBeNull();
  });
});
