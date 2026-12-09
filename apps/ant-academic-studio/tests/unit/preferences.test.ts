import { beforeEach, describe, expect, it } from "vitest";
import {
  clampRightPanelWidth,
  DEFAULT_PREFERENCES,
  loadPreferences,
  RIGHT_PANEL_MAX_WIDTH,
  RIGHT_PANEL_MIN_WIDTH,
  savePreferences,
  syncColorSchemeMeta,
} from "../../src/core/preferences";

describe("preferences persistence and bounds", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("clamps right panel width strictly between 280 and 520 pixels", () => {
    expect(clampRightPanelWidth(120)).toBe(RIGHT_PANEL_MIN_WIDTH);
    expect(clampRightPanelWidth(800)).toBe(RIGHT_PANEL_MAX_WIDTH);
    expect(clampRightPanelWidth(385.6)).toBe(386);
  });

  it("saves and reloads valid UI preferences and rejects corrupted JSON gracefully", () => {
    const custom = {
      ...DEFAULT_PREFERENCES,
      theme: "scholarly-paper" as const,
      locale: "en-US" as const,
      fontProfile: "thesis" as const,
      rightWidth: 420,
    };
    savePreferences(custom);
    expect(loadPreferences()).toEqual(custom);

    window.localStorage.setItem("ant-academic-studio.ui-preferences.v1", "{invalid-json");
    expect(loadPreferences()).toEqual(DEFAULT_PREFERENCES);
  });

  it("syncs meta[name='color-scheme'] with active light/dark theme", () => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "color-scheme";
      meta.content = "light dark";
      document.head.appendChild(meta);
    }

    syncColorSchemeMeta("obsidian-slate");
    expect(meta.content).toBe("dark");

    syncColorSchemeMeta("scholarly-paper");
    expect(meta.content).toBe("light");
  });
});
