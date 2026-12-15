import { expect, it, vi } from "vitest";
import { matchPages } from "@/lib/palette-pages";
import { openPalettePage, PAGE_ICONS } from "./command-palette-pages";

it("⌘K's Work page opens the Work view and is found by its name", () => {
  const dispatch = vi.fn();
  openPalettePage({ id: "work", label: "Work" }, dispatch);
  expect(dispatch).toHaveBeenLastCalledWith({ type: "showWork" });
  expect(PAGE_ICONS.work).toBeDefined();
  expect(matchPages([{ id: "team-map", label: "Team map" }, { id: "work", label: "Work" }], "wor").map((page) => page.id)).toEqual(["work"]);
});
