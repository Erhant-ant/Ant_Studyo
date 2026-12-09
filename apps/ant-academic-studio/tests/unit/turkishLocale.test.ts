import { describe, expect, it } from "vitest";
import {
  normalizeTurkishForSearch,
  toTurkishLower,
  toTurkishUpper,
} from "../../src/core/turkishLocale";

describe("turkishLocale", () => {
  it("preserves Turkish dotted and dotless I during casing conversions", () => {
    expect(toTurkishLower("İSTANBUL IŞIKLI ÇAĞRI")).toBe("istanbul ışıklı çağrı");
    expect(toTurkishUpper("istanbul ışıklı çağrı")).toBe("İSTANBUL IŞIKLI ÇAĞRI");
  });

  it("normalizes combined Unicode and trims for Turkish search", () => {
    expect(normalizeTurkishForSearch("  İstatistiksel Işık  ")).toBe("istatistiksel ışık");
  });
});
