// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src", "styles.css"), "utf8");
const rule = css.split("\n").find((line) => line.includes("[data-chathead-tabs]") && line.includes("{ display: none; }") && line.includes("data-chathead-identity"));

afterEach(() => { document.head.innerHTML = ""; document.body.innerHTML = ""; });

it("keeps the thread tabs and their + shown inside the header's name row, and hides the name and menu beside them", () => {
  expect(rule).toBeDefined();
  document.head.innerHTML = `<style>.contents { display: contents; }\n${rule}</style>`;
  document.body.innerHTML = `
    <div data-chathead-tabs="advanced">
      <div data-chathead-identity>
        <div data-chathead-name-row class="contents">
          <div data-thread-tabs><button data-thread-tabs-new>+</button></div>
          <span data-chathead-name>Scout</span>
          <span data-chathead-status></span>
          <button data-chathead-menu>⋯</button>
        </div>
      </div>
    </div>`;
  const display = (selector: string) => getComputedStyle(document.querySelector(selector)!).display;
  expect(display("[data-chathead-name-row]")).toBe("contents");
  expect(display("[data-thread-tabs]")).not.toBe("none");
  expect(display("[data-thread-tabs-new]")).not.toBe("none");
  expect(display("[data-chathead-name]")).toBe("none");
  expect(display("[data-chathead-menu]")).toBe("none");
});
