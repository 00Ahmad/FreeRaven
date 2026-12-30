// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { forgetOfficeFind, OFFICE_FILTERS_KEY, officeFind as state, parseOfficeFilters, setChips, setFindQuery, stepFind } from "./office-find-store";

describe("the find store", () => {
  afterEach(() => { localStorage.clear(); forgetOfficeFind(); });

  it("keeps the words in memory and the chips per department in the browser", () => {
    setFindQuery("hero");
    stepFind(2);
    expect(state()).toMatchObject({ query: "hero", cursor: 2 });
    setChips("Marketing", ["failed", "done"]);
    expect(state()).toMatchObject({ cursor: 0, chips: { Marketing: ["failed", "done"] } });
    expect(JSON.parse(localStorage.getItem(OFFICE_FILTERS_KEY)!)).toEqual({ Marketing: ["failed", "done"] });
    forgetOfficeFind();
    expect(state()).toMatchObject({ query: "", chips: { Marketing: ["failed", "done"] } });
    setChips("Marketing", []);
    expect(JSON.parse(localStorage.getItem(OFFICE_FILTERS_KEY)!)).toEqual({});
  });

  it("drops what it can't read from the browser", () => {
    expect(parseOfficeFilters("not json")).toEqual({});
    expect(parseOfficeFilters("[1]")).toEqual({});
    expect(parseOfficeFilters(JSON.stringify({ "*": ["done", "nope"], x: "done", y: [] }))).toEqual({ "*": ["done"] });
  });
});

