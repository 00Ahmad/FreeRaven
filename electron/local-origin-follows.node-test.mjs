import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const PRELOAD = readFileSync(new URL("./preload.cjs", import.meta.url), "utf8");
const MAIN = readFileSync(new URL("./main.mjs", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const FIRST = "http://127.0.0.1:18799";
const OFFICE = "http://127.0.0.1:19000";

function bridgeOn(origin, told) {
  let bridge;
  vm.runInNewContext(PRELOAD, {
    process: { platform: "darwin", argv: [`--fr-local-origin=${FIRST}`, "--fr-company-desktop=1"] },
    location: { origin }, navigator: { userActivation: { isActive: false } }, TextEncoder, localStorage: { getItem: () => null },
    require: () => ({ webUtils: {}, contextBridge: { exposeInMainWorld: (_name, value) => { bridge = value; } },
      ipcRenderer: { on() {}, removeListener() {}, send() {}, sendSync: told, invoke: () => Promise.resolve() } }),
  });
  return bridge;
}

test("an office on its own port gets the full bridge once main says the window follows it", () => {
  assert.ok(bridgeOn(FIRST, () => FIRST).remoteClient, "the first office");
  assert.equal(bridgeOn(OFFICE, () => FIRST).remoteClient, undefined, "a page that is not the window's office stays restricted");
  assert.ok(bridgeOn(OFFICE, () => OFFICE).remoteClient, "the office the window now follows is this computer's own page (setup wizard, sign-in repair)");
  assert.equal(bridgeOn(OFFICE, () => undefined).remoteClient, undefined, "no answer: the launch argument stands");
});

test("main tells pages which origin is local and moves it when the window follows another office", () => {
  assert.ok(MAIN.includes('ipcMain.on("local-origin:get"'));
  assert.match(MAIN, /setLocalOrigin\(rendererOrigin\(\)\); navigateMainWindow\(rendererOrigin\(\)\)/);
});
