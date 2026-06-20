import { describe, expect, it } from "vitest";

import { hashSimilarity } from "./ImageHash.js";

describe("hashSimilarity", () => {
  it("returns one for identical hashes", () => {
    expect(hashSimilarity("ffffffffffffffff", "ffffffffffffffff")).toBe(1);
  });

  it("returns lower scores when bits differ", () => {
    expect(hashSimilarity("ffffffffffffffff", "0000000000000000")).toBe(0);
  });
});
