import assert from "node:assert/strict";
import test from "node:test";
import { rollJhandiMundaWithProbability } from "../lib/game-engine.ts";
import {
  JHANDI_SYMBOLS,
  jhandiMatchProbabilities,
  jhandiRtp,
  type JhandiSymbol,
} from "../lib/games/jhandi-munda.ts";

const NATURAL_WIN_PCT = jhandiMatchProbabilities()
  .slice(2)
  .reduce((sum, probability) => sum + probability, 0) * 100;

test("binomial probabilities sum to one and paytable RTP is 96-98%", () => {
  const total = jhandiMatchProbabilities().reduce((sum, probability) => sum + probability, 0);
  assert.ok(Math.abs(total - 1) < 1e-12);
  assert.ok(jhandiRtp() >= 0.96 && jhandiRtp() <= 0.98, `RTP was ${jhandiRtp()}`);
});

test("0% never produces a profitable tier and 100% always does", () => {
  for (let nonce = 0; nonce < 2_000; nonce++) {
    const loss = rollJhandiMundaWithProbability("server", "client", nonce, 0, "flag");
    const win = rollJhandiMundaWithProbability("server", "client", nonce, 100, "flag");
    assert.ok(loss.multiplier <= 1);
    assert.ok(win.multiplier > 1);
  }
});

test("dice are valid and contain exactly the reported matches", () => {
  const validSymbols = new Set<JhandiSymbol>(JHANDI_SYMBOLS);
  for (let nonce = 0; nonce < 2_000; nonce++) {
    const symbol = JHANDI_SYMBOLS[nonce % JHANDI_SYMBOLS.length];
    const result = rollJhandiMundaWithProbability("faces", "validation", nonce, 37, symbol);
    assert.equal(result.dice.length, 6);
    assert.ok(result.dice.every((face) => validSymbols.has(face)));
    assert.equal(result.dice.filter((face) => face === symbol).length, result.matches);
  }
});

test("same seeds and nonce produce the identical result", () => {
  const first = rollJhandiMundaWithProbability("same-server", "same-client", 42, 35, "crown");
  const second = rollJhandiMundaWithProbability("same-server", "same-client", 42, 35, "crown");
  assert.deepEqual(second, first);
});

test("natural match frequencies follow Binomial(6, 1/6) over 200k rolls", () => {
  const runs = 200_000;
  const expected = jhandiMatchProbabilities();
  const counts = expected.map(() => 0);
  for (let nonce = 0; nonce < runs; nonce++) {
    const result = rollJhandiMundaWithProbability(
      "frequency-server",
      "frequency-client",
      nonce,
      NATURAL_WIN_PCT,
      "heart",
    );
    counts[result.matches] += 1;
  }

  expected.forEach((probability, matches) => {
    const observed = counts[matches] / runs;
    const standardDeviation = Math.sqrt(probability * (1 - probability) / runs);
    const tolerance = Math.max(0.00008, standardDeviation * 6);
    assert.ok(
      Math.abs(observed - probability) <= tolerance,
      `k=${matches}: expected ${probability}, observed ${observed}`,
    );
  });
});
