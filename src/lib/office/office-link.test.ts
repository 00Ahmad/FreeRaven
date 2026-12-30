import { afterEach, expect, it } from "vitest";

import { officeLinkUrl, openOfficeLink, parseOfficeLinkUrl } from "./office-link";
import { forgetOfficeChoice, officeChoice } from "./view-choice";

afterEach(forgetOfficeChoice);

it("carries the department and goal there and back", () => {
  const link = { department: "Game development", goalId: "space" };
  expect(officeLinkUrl(link)).toBe("freeraven://office/project-map?department=Game+development&goal=space");
  expect(parseOfficeLinkUrl(officeLinkUrl(link))).toEqual(link);
  expect(parseOfficeLinkUrl(officeLinkUrl({ department: "", goalId: null }))).toEqual({ department: "", goalId: null });
  expect(parseOfficeLinkUrl(officeLinkUrl({ department: null, goalId: null }))).toEqual({ department: null, goalId: null });
});

it("reads only project map links", () => {
  expect(parseOfficeLinkUrl("freeraven://thread/a/b")).toBeNull();
  expect(parseOfficeLinkUrl("freeraven://office/project-mapper")).toBeNull();
  expect(parseOfficeLinkUrl("https://example.com/?department=x")).toBeNull();
  expect(parseOfficeLinkUrl(" FreeRaven://office/project-map?goal=bugs ")).toEqual({ department: null, goalId: "bugs" });
});

it("opens the map on the linked department and goal with no task open", () => {
  let shown = 0;
  openOfficeLink({ department: "Marketing", goalId: "spring" }, () => { shown += 1; });
  expect(officeChoice()).toMatchObject({ department: "Marketing", goalId: "spring", taskId: null });
  expect(shown).toBe(1);
});
