import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = ts.createSourceFile(
  "dragon-tiger-entry.tsx",
  readFileSync(new URL("../components/games/dragon-tiger/dragon-tiger-entry.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const bounds = source.statements.filter((node) =>
  ts.isVariableStatement(node) && /const (MIN|MAX)_LOADING_MS/.test(node.getText(source)),
);
const component = source.statements.find((node): node is ts.FunctionDeclaration =>
  ts.isFunctionDeclaration(node) && node.name?.text === "DragonTigerEntry",
);
const effect = component?.body?.statements.find((node): node is ts.ExpressionStatement =>
  ts.isExpressionStatement(node) && ts.isCallExpression(node.expression) && node.expression.expression.getText(source) === "useEffect",
);
assert.ok(effect && ts.isCallExpression(effect.expression));
const script = ts.transpileModule(
  `${bounds.map((node) => node.getText(source)).join("\n")}\n(${effect.expression.arguments[0].getText(source)})();`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText;

function simulateEntry() {
  const Game = () => null;
  const game = Promise.withResolvers<typeof Game>();
  let now = 0;
  let nextId = 0;
  let entry: { status: string; progress?: number; Game?: typeof Game } = { status: "loading", progress: 0 };
  const timers = new Map<number, { time: number; tick: () => void; interval: number }>();
  function schedule(tick: () => void, delay: number, interval = 0) {
    const id = ++nextId;
    timers.set(id, { time: now + delay, tick, interval });
    return id;
  }

  const stop = vm.runInNewContext(script, {
    performance: { now: () => now },
    setEntry: (next: typeof entry) => { entry = next; },
    loadDragonTigerGame: () => game.promise,
    window: {
      setTimeout: schedule,
      setInterval: (tick: () => void, delay: number) => schedule(tick, delay, delay),
      clearTimeout: (id: number) => timers.delete(id),
      clearInterval: (id: number) => timers.delete(id),
    },
  });

  function advance(time: number) {
    for (;;) {
      const next = [...timers.entries()].sort(([, a], [, b]) => a.time - b.time)[0];
      if (!next || next[1].time > time) break;
      const [id, timer] = next;
      now = timer.time;
      if (timer.interval) timer.time += timer.interval;
      else timers.delete(id);
      timer.tick();
    }
    now = time;
  }

  return { Game, game, advance, stop, entry: () => entry };
}

test("a cached Dragon Tiger game shows progress and opens at five seconds", async () => {
  const run = simulateEntry();
  run.game.resolve(run.Game);
  await run.game.promise;
  run.advance(2_500);
  assert.ok((run.entry().progress ?? 0) > 0);
  run.advance(4_999);
  assert.equal(run.entry().status, "loading");
  run.advance(5_000);
  assert.equal(run.entry().status, "ready");
  assert.equal(run.entry().Game, run.Game);
});

test("a slow game opens when the import is ready within the limit", async () => {
  const run = simulateEntry();
  run.advance(7_500);
  assert.equal(run.entry().status, "loading");
  run.game.resolve(run.Game);
  await run.game.promise;
  assert.equal(run.entry().status, "ready");
});

test("a stalled game stops loading at ten seconds and ignores a late import", async () => {
  const run = simulateEntry();
  run.advance(9_999);
  assert.equal(run.entry().status, "loading");
  run.advance(10_000);
  assert.equal(run.entry().status, "error");
  run.game.resolve(run.Game);
  await run.game.promise;
  assert.equal(run.entry().status, "error");
});

test("a rejected import respects the minimum and leaving cancels the timers", async () => {
  const failed = simulateEntry();
  failed.game.reject(new Error("Chunk unavailable"));
  await failed.game.promise.catch(() => {});
  failed.advance(4_999);
  assert.equal(failed.entry().status, "loading");
  failed.advance(5_000);
  assert.equal(failed.entry().status, "error");

  const left = simulateEntry();
  left.stop();
  left.advance(10_000);
  assert.equal(left.entry().progress, 0);
});
