import { describe, expect, it } from "vitest";
import { formatRelative } from "@/lib/format";

describe("formatRelative", () => {
  const now = 1_800_000_000_000;
  it("reads as just now for the last few seconds, then counts back", () => {
    expect(formatRelative(now, now)).toBe("just now");
    expect(formatRelative(now - 4_000, now)).toBe("just now");
    expect(formatRelative(now - 5_000, now)).toBe("5s ago");
    expect(formatRelative(now - 2 * 3_600_000, now)).toBe("2h ago");
  });
});
