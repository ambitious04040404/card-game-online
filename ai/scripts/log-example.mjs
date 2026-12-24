// 同意済み対戦ログの実例を生成する。
// 生成速度のため例では level=strong (ヒューリスティック) の判断を記録するが、
// ログ形式は master でも同じ。候補評価はCPU内部評価が未exportのため、
// 選択行動の代理評価 (適用直後の evaluateState) のみを candidates に入れる。
//
// 使い方: node ai/scripts/log-example.mjs [--out ai/logs/example-consent-log.jsonl]
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import assert from "node:assert/strict";
import { createGame, applyAction, decisionPlayer, deckIdsFor } from "../../game.js";
import { cpuNextAction, evaluateState } from "../cpu/ai.mjs";
import { createConsentLogger } from "../logs/consent-log.mjs";

const outIdx = process.argv.indexOf("--out");
const out = outIdx >= 0 ? process.argv[outIdx + 1] : "ai/logs/example-consent-log.jsonl";

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// OFFでは何も記録されないことの確認
const offLogger = createConsentLogger({ enabled: false });
assert.equal(offLogger.recordDecision({
  state: { phase: "main", current: 0, firstPlayer: 0, turnNumber: 1, pending: null, players: [] },
  cpuSeat: 0, chosenAction: { type: "endTurn" }, thinkingMs: 1,
}), null);
assert.equal(offLogger.records().length, 0);

const logger = createConsentLogger({ enabled: true, sessionId: "example-session" });
const rng = mulberry(20261225);
const s = createGame(
  ["CPU-A", "CPU-B"], ["aggro", "control"], ["aggro", "control"],
  [deckIdsFor("aggro"), deckIdsFor("control")], rng,
);
let steps = 0;
let recorded = 0;
while (s.phase !== "over" && steps++ < 4000 && recorded < 12) {
  const decider = s.phase === "mulligan"
    ? (s.players[0].mulliganDone ? 1 : 0)
    : decisionPlayer(s);
  if (decider === null || decider === undefined) break;
  const t0 = Date.now();
  const action = cpuNextAction(s, decider, "strong");
  const ms = Date.now() - t0;
  if (!action) break;
  if (decider === 0 && s.phase !== "mulligan") {
    const clone = structuredClone(s);
    const err = applyAction(clone, 0, action, mulberry(steps));
    logger.recordDecision({
      state: s, cpuSeat: 0,
      legalActions: [],
      candidates: err ? [] : [{ action, score: +evaluateState(clone, 0).toFixed(3) }],
      candidatesSource: "proxy:evaluateState-after-action (CPU内部評価は未export)",
      chosenAction: action, thinkingMs: ms,
    });
    recorded++;
  }
  const err = applyAction(s, decider, action, rng);
  if (err) throw new Error(`action rejected: ${err}`);
}
logger.recordResult({ winnerSeat: s.winner, winReason: s.winReason ?? "example-truncated", turns: s.turnNumber });

// 非公開情報が混ざっていないことの確認 (相手手札は枚数だけ)
for (const r of logger.records()) {
  if (r.kind !== "decision") continue;
  assert.equal(r.publicState.players[1].hand, undefined);
  assert.equal(typeof r.publicState.players[1].handCount, "number");
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, logger.toJsonl());
console.log(`wrote ${out}: ${logger.records().length} records (decisions=${recorded})`);

// 削除方法の確認
logger.clear();
assert.equal(logger.records().length, 0);
console.log("clear() OK / consent OFF records nothing OK");
