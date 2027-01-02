import { describe, expect, it } from "vitest";
import { frameRect, LAST_FRAME } from "@/components/marketing/sequence-frames";

describe("frameRect", () => {
  const at = (frame: number) => frameRect(frame, 600, 250);

  it("reads left to right, then down", () => {
    expect(at(0)).toEqual({ x: 0, y: 0, w: 100, h: 50 });
    expect(at(5)).toMatchObject({ x: 500, y: 0 });
    expect(at(6)).toMatchObject({ x: 0, y: 50 });
    expect(at(LAST_FRAME)).toMatchObject({ x: 500, y: 200 });
  });

  it("rounds a scrubbed value and never leaves the sheet", () => {
    expect(at(5.6)).toEqual(at(6));
    expect(at(-3)).toEqual(at(0));
    expect(at(LAST_FRAME + 4)).toEqual(at(LAST_FRAME));
  });
});
