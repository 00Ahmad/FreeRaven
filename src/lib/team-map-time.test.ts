import { describe, expect, it } from "vitest";

import { mapWhen, stateDuration } from "./team-map-time";

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

describe("team map times", () => {
  it("says how long a state lasted in its largest whole unit, and nothing under a minute", () => {
    expect(stateDuration(59_000, "en")).toBeNull();
    expect(stateDuration(Number.NaN, "en")).toBeNull();
    expect(stateDuration(4 * MINUTE + 50_000, "en")).toBe("4 min");
    expect(stateDuration(3 * HOUR + 59 * MINUTE, "en")).toBe("3 hr");
    expect(stateDuration(47 * HOUR, "en")).toBe("47 hr");
    expect(stateDuration(5 * DAY, "en")).toBe("5 days");
    expect(stateDuration(4 * MINUTE, "de")).toBe("4 Min.");
  });

  it("is relative within a week, then the date, with the year only when it is another year", () => {
    const now = Date.UTC(2026, 5, 15, 12);
    expect(mapWhen(now - 2 * HOUR, now, "en")).toBe("2 hours ago");
    expect(mapWhen(Date.UTC(2026, 2, 3, 12), now, "en")).toBe("Mar 3");
    expect(mapWhen(Date.UTC(2025, 11, 30, 12), now, "en")).toBe("Dec 30, 2025");
  });
});
