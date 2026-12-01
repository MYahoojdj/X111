import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { QueryClient, QueryObserver, focusManager } from "@tanstack/react-query";

const code = ts.transpileModule(fs.readFileSync(new URL("../lib/hooks/use-aviator-open.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function mount(search: string) {
  let value: boolean | undefined;
  let effect: (() => void | (() => void)) | undefined;
  const handlers = new Map<string, () => void>();
  const context = {
    exports: {} as { useAviatorOpen: () => boolean }, URLSearchParams,
    window: {
      location: { search },
      addEventListener: (event: string, callback: () => void) => handlers.set(event, callback),
      removeEventListener: (event: string) => handlers.delete(event),
    },
    require: () => ({
      useState: (initial: boolean | (() => boolean)) => {
        value ??= typeof initial === "function" ? initial() : initial;
        return [value, (next: boolean) => { value = next; }];
      },
      useEffect: (callback: () => void | (() => void)) => { effect ??= callback; },
    }),
  };
  vm.runInNewContext(code, context);
  context.exports.useAviatorOpen();
  const cleanup = effect!();
  return { context, handlers, read: () => context.exports.useAviatorOpen(), cleanup };
}

test("background requests pause for direct Aviator links but keep NexFlight behavior", () => {
  assert.equal(mount("?game=skyrise").read(), true);
  assert.equal(mount("?game=nexflight").read(), false);
  assert.equal(mount("").read(), false);
});

test("opening, closing and browser-back events update the query pause immediately", () => {
  const session = mount("");
  assert.equal(session.read(), false);
  session.context.window.location.search = "?game=skyrise";
  session.handlers.get("nex11:game-view")!();
  assert.equal(session.read(), true);
  session.context.window.location.search = "";
  session.handlers.get("nex11:game-view")!();
  assert.equal(session.read(), false);
  session.context.window.location.search = "?game=skyrise";
  session.handlers.get("popstate")!();
  assert.equal(session.read(), true);
  if (typeof session.cleanup === "function") session.cleanup();
  assert.equal(session.handlers.size, 0);
});

test("both daily-spin observers stay silent on focus and invalidation while Aviator is open", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.mount();
  let calls = 0;
  const options = { queryKey: ["daily-spin-status"], queryFn: async () => { calls++; return { available: true }; } };
  const wheel = new QueryObserver(client, { ...options, enabled: true });
  const nav = new QueryObserver(client, { ...options, enabled: true });
  const unsubscribeWheel = wheel.subscribe(() => {});
  const unsubscribeNav = nav.subscribe(() => {});
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  await flush();
  const before = calls;
  wheel.setOptions({ ...options, enabled: false });
  nav.setOptions({ ...options, enabled: false });
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await client.invalidateQueries({ queryKey: options.queryKey });
  await flush();
  assert.equal(calls, before);
  wheel.setOptions({ ...options, enabled: true });
  await flush();
  assert.ok(calls > before, "refresh availability when the player returns to the lobby");
  unsubscribeWheel(); unsubscribeNav(); client.unmount(); client.clear(); focusManager.setFocused(undefined);
});
