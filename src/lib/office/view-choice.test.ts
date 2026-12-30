// @vitest-environment happy-dom
import { beforeEach, expect, it } from "vitest";

import { chooseOffice, forgetOfficeChoice, OFFICE_VIEW_KEY, officeChoice, parseOfficeChoice } from "./view-choice";

beforeEach(() => { localStorage.clear(); forgetOfficeChoice(); });

it("remembers the department, range and layout, and leaves the goal and the open task behind", () => {
  chooseOffice({ department: "Marketing", range: "week", layout: "board", showFiles: true, showBlocking: true });
  chooseOffice({ goalId: "spring", taskId: "post" });
  forgetOfficeChoice();
  expect(officeChoice()).toEqual({ department: "Marketing", range: "week", layout: "board", showFinished: false, showFiles: true, showBlocking: true, goalId: null, taskId: null });
});

it("starts another department with all of its goals and no open task", () => {
  chooseOffice({ department: "Marketing", goalId: "spring", taskId: "post" });
  chooseOffice({ department: "Marketing" });
  expect(officeChoice().goalId).toBe("spring");
  chooseOffice({ department: null });
  expect(officeChoice()).toMatchObject({ department: null, goalId: null, taskId: null });
  chooseOffice({ department: "Marketing", taskId: "post" });
  expect(officeChoice().taskId).toBe("post");
});

it("tells all departments from never chosen, and drops saved words it does not know", () => {
  expect(parseOfficeChoice(null).department).toBeUndefined();
  expect(parseOfficeChoice('{"department":null}').department).toBeNull();
  expect(parseOfficeChoice('{"department":7,"range":"year","layout":"grid","showBlocking":"yes"}')).toEqual(parseOfficeChoice(null));
  expect(parseOfficeChoice("{broken")).toEqual(parseOfficeChoice(null));
  localStorage.setItem(OFFICE_VIEW_KEY, "[]");
  expect(officeChoice().range).toBe("today");
});
