import assert from "node:assert/strict";
import { sourceLoader } from "./tower-source-loader.mjs";

// Exercise the actual component handlers, including state changes and the
// renderer's completion callback; no server, browser or production build.
const slots = [], effects = [];
let cursor = 0, initial = true;
const react = {
  useState(value) { const index = cursor++; if (!(index in slots)) slots[index] = typeof value === "function" ? value() : value; return [slots[index], next => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }]; },
  useRef(value) { const index = cursor++; return slots[index] ??= { current: value }; },
  useCallback: callback => callback,
  useEffect(callback) { if (initial) effects.push(callback); },
};
const Scene = () => null, Wrapper = () => null;
const noop = () => {};
globalThis.document = { hidden: false, querySelector: () => null, addEventListener: noop, removeEventListener: noop };
globalThis.window = { addEventListener: noop, removeEventListener: noop, location: { reload: noop } };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop, removeEventListener: noop });
const client = sourceLoader()("lib/games/tower-crash-client.ts");
let requests = [], steps = [];
const registered = () => ({ roundId: "round", version: 1, phase: "active", event: "active", floorsCleared: 0, risk: "normal", stake: "100.00", multiplierScaled: "0", multiplier: "0", collectablePayout: "0.00", terminalPayout: null, profit: null, latestBalance: "900.00", placements: [], localSteps: structuredClone(steps) });
const load = sourceLoader({
  react,
  "next/navigation": { useRouter: () => ({ push: noop }) },
  "lucide-react": new Proxy({}, { get: () => noop }),
  "@/components/games/games-wrapper": { default: Wrapper },
  "@/components/games/game-modal": { GameModal: noop },
  "@/components/lobby/game-exit-context": { useGameExit: () => noop },
  "./tower-scene": { TowerCrashScene: Scene },
  "./tower-audio": { TowerAudio: class { gesture() {} cue() {} setPaused() {} dispose() {} } },
  "./tower-crash.css": {},
  "@/lib/audio-manager": { toggleMasterMute: noop },
  "@/lib/sound-settings": { isSoundMuted: () => false, onSoundSettingsChange: () => noop, getSoundSettings: () => ({}) },
  "@/lib/haptics": { hapticTap: noop, hapticWin: noop, hapticLoss: noop, hapticCashout: noop },
  "@/lib/confetti": { fireCashoutConfetti: noop },
  "@/lib/games/tower-crash-client": { ...client, clearLegacyTowerStorage: noop, towerApi: async (path, body) => {
    requests.push({ path, body });
    assert(["start", "settle"].includes(path), "only start and settle may reach the backend");
    if (path === "start") { assert.equal(typeof body.sessionId, "string"); return registered(); }
    const floors = body.result === "collect" ? body.floorsPlayed : body.floorsPlayed - 1;
    return { ...registered(), localSteps: undefined, version: body.floorsPlayed + 1, phase: "completed", event: body.result === "collect" ? "collected" : "crashed", floorsCleared: floors, terminalPayout: body.result === "collect" ? "150.00" : "0.00", collectablePayout: body.result === "collect" ? "150.00" : "0.00", latestBalance: body.result === "collect" ? "1050.00" : "900.00", placements: steps.slice(0, floors) };
  } },
});
const { TowerCrashGame } = load("components/games/tower-crash/tower-crash-game.tsx");
function render() { cursor = 0; const tree = TowerCrashGame({ initialBalance: 1000 }); initial = false; return tree; }
function find(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  for (const child of [node.props?.children].flat(Infinity)) { const found = find(child, predicate); if (found) return found; }
  return null;
}
const scene = tree => find(tree, node => node.type === Scene).props;
const dock = tree => find(tree, node => node.props?.className === "tc-action-dock").props.children;
const banner = tree => find(tree, node => node.props?.className === "tc-connection-banner");
const result = tree => find(tree, node => node.props?.className === "tc-stage-result");
const flush = () => new Promise(resolve => setImmediate(resolve));
function mount(plan) {
  slots.length = 0; effects.length = 0; initial = true; requests = []; steps = plan;
  let tree = render(); effects[0](); scene(tree).onReady(); return render();
}
async function drop(tree) {
  dock(tree)[1].props.onClick(); tree = render();
  const current = scene(tree);
  current.onComplete(current.action.id); await flush(); await flush(); return render();
}
const safe = floor => ({ floor, x: 0, palette: "green", safe: true, perfect: false });

let tree = mount(Array.from({ length: 20 }, (_, i) => safe(i + 1)));
dock(tree)[1].props.onClick(); await flush(); tree = render();
assert.equal(scene(tree).placements.length, 0, "registration must not drop the first block");
assert.equal(scene(tree).action, null);
assert.equal(dock(tree)[1].props.disabled, false);
assert.equal(dock(tree)[0].props.disabled, true, "cannot collect before the first landing");
for (let i = 1; i <= 4; i++) {
  dock(tree)[1].props.onClick(); tree = render();
  const current = scene(tree);
  assert.equal(current.action.floor, i);
  current.onComplete(current.action.id); await flush(); tree = render();
  assert.equal(scene(tree).placements.length, i);
  assert.equal(dock(tree)[0].props.disabled, false, `collect unlocked after drop ${i}`);
  assert.equal(dock(tree)[1].props.disabled, false, `build unlocked after drop ${i}`);
}
assert.deepEqual(requests.map(r => r.path), ["start"]);
const previousId = "stale-render-callback";
dock(tree)[1].props.onClick(); tree = render();
scene(tree).onComplete(previousId); await flush(); tree = render();
assert.equal(dock(tree)[1].props.disabled, true, "an old callback must not finish a new drop");
await new Promise(resolve => setTimeout(resolve, 1300)); await flush(); tree = render();
assert.equal(scene(tree).placements.length, 5, "missing renderer callback cannot leave the game locked");
assert.equal(dock(tree)[0].props.disabled, false);
assert.equal(dock(tree)[1].props.disabled, false);
assert.deepEqual(requests.map(r => r.path), ["start"]);

tree = mount([safe(1), { floor: 2, x: .68, palette: "charcoal", safe: false, perfect: false }]);
dock(tree)[1].props.onClick(); await flush(); tree = render();
tree = await drop(tree); tree = await drop(tree);
assert.deepEqual(requests.map(r => r.path), ["start", "settle"], "a crash sends exactly one settlement");
assert.deepEqual([requests[1].body.result, requests[1].body.floorsPlayed, requests[1].body.sessionId], ["lose", 2, requests[0].body.sessionId]);
assert.equal(scene(tree).crashed, true);
assert.equal(banner(tree), null, "a crash never shows a connection prompt");
assert(result(tree), "crash shows the round result");

tree = mount(Array.from({ length: 20 }, (_, i) => safe(i + 1)));
dock(tree)[1].props.onClick(); await flush(); tree = render();
tree = await drop(tree); tree = await drop(tree);
dock(tree)[0].props.onClick(); tree = render();
assert.equal(scene(tree).action.kind, "collect");
scene(tree).onComplete(scene(tree).action.id); await flush(); await flush(); tree = render();
assert.deepEqual(requests.map(r => r.path), ["start", "settle"], "a collect sends exactly one settlement");
assert.deepEqual([requests[1].body.result, requests[1].body.floorsPlayed], ["collect", 2]);
assert(result(tree), "collect shows the round result");
assert.equal(banner(tree), null);
console.log("Passed: registration without auto-drop, local drops with one start request, missing/stale callback handling, crash and collect each settle exactly once with no connection prompt.");
process.exit(0);
