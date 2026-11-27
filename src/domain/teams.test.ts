import { describe, expect, it } from "vitest";
import {
  defaultTeamName,
  deriveShortName,
  hasDefaultName,
  resolveTeamNames,
  uniqueShortName,
} from "./teams";

describe("team names", () => {
  it("defaults to the players' first names", () => {
    expect(defaultTeamName(["Alex Dadi", "Signe Mølgaard"])).toBe("Alex & Signe");
    expect(defaultTeamName(["Maja"])).toBe("Maja");
  });

  it("uses full names when first names alone are ambiguous", () => {
    expect(defaultTeamName(["Alex Dadi", "Alex Berg"])).toBe("Alex Dadi & Alex Berg");
  });

  it("knows when a team still goes by its players' names", () => {
    expect(hasDefaultName({ name: "Alex & Signe", members: ["Alex Dadi", "Signe Mølgaard"] })).toBe(true);
    expect(hasDefaultName({ name: "Alex Dadi & Signe Mølgaard", members: ["Alex Dadi", "Signe Mølgaard"] })).toBe(true);
    expect(hasDefaultName({ name: "Pixel Pushers", members: ["Alex Dadi", "Signe Mølgaard"] })).toBe(false);
  });

  it("keeps chosen names and resolves clashes with full names", () => {
    expect(
      resolveTeamNames([
        { name: "", members: ["Alex Dadi", "Signe Mølgaard"] },
        { name: "  Pixel Pushers ", members: ["Freja", "Mads"] },
        { name: "", members: ["Alex Berg", "Signe Holm"] },
      ]),
    ).toEqual(["Alex & Signe", "Pixel Pushers", "Alex Berg & Signe Holm"]);
  });

  it("makes monograms from the players' initials and keeps them unique", () => {
    expect(deriveShortName("Alex & Signe")).toBe("AS");
    expect(uniqueShortName("Alex & Signe", ["PP"])).toBe("AS");
    expect(uniqueShortName("Alex & Signe", ["AS", "AS2"])).toBe("AS3");
  });
});
