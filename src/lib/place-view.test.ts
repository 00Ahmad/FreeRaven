import { describe, expect, it, vi } from "vitest";
import { openPlaceAction } from "./place-view";

describe("place actions that open Settings", () => {
  it.each(["open-vm-settings", "manage-computers"] as const)("%s opens Settings at Desktops & browser", (id) => {
    const dispatch = vi.fn();
    expect(openPlaceAction(id, { botId: "bot-1" }, dispatch)).toBe(true);
    expect(dispatch).toHaveBeenCalledWith({ type: "toggleAppSettings", open: true, section: "computer" });
  });
});
