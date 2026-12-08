import { describe, expect, it } from "vitest";
import { applyResult, titleFor } from "./streak";

describe("win streak", () => {
  it("grows on wins and resets on a loss, keeping the best", () => {
    let s = { wins: 0, streak: 0, best: 0, games: 0 };
    s = applyResult(s, true);
    s = applyResult(s, true);
    s = applyResult(s, false);
    expect(s).toEqual({ wins: 2, streak: 0, best: 2, games: 3 });
  });
  it("unlocks titles at 3, 10, 25 and 50 wins", () => {
    expect(titleFor(2).name).toBe("Novice");
    expect(titleFor(3).name).toBe("Rhymer");
    expect(titleFor(10).name).toBe("Wordsmith");
    expect(titleFor(25).name).toBe("Grand Scholar");
    expect(titleFor(50).name).toBe("Lord of Words");
  });
});
