import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, parseTheme, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "./theme";

describe("theme resolution", () => {
  it("defaults to light", () => {
    expect(DEFAULT_THEME).toBe("light");
  });

  it("only goes dark when dark was explicitly chosen", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("system")).toBe("light");
    expect(parseTheme(null)).toBe("light");
    expect(parseTheme(undefined)).toBe("light");
    expect(parseTheme("sepia")).toBe("light");
  });

  it("embeds the shared storage key in the pre-paint script and ignores the OS setting", () => {
    expect(THEME_INIT_SCRIPT).toContain(JSON.stringify(THEME_STORAGE_KEY));
    expect(THEME_INIT_SCRIPT).toContain("dataset.theme");
    expect(THEME_INIT_SCRIPT).not.toContain("prefers-color-scheme");
  });
});
