// Stage 1B (5): 合法手一覧・root候補評価・選択手・時間を実値で記録するログ例。
// Candidate Aモジュール (ゲートOFF=基準挙動) の master 判断を数手記録する。
// 相手手札内容・山札順・個人情報は含めない。外部送信なし。
// 使い方: node ai/scripts/log-example-stage1b.mjs
//         [--out ai/logs/example-consent-log-stage1b.jsonl]
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import assert from "node:assert/strict";
import { createGame, applyAction, decisionPlayer, deckIdsFor } from "../../game.js";
import {
  cpuNextAction, cpuLegalActions, getLastRootCandidates,
  setCpuSearchSeed, resetCpuSearchStats, setCandidateAEnabled,
} from "../cpu/candidate-a.mjs";
import { createConsentLogger } from "../logs/consent-log.mjs";
import { mulberry, arg } from "./lib-match.mjs";

const out = arg("out", "ai/logs/example-consent-log-stage1b.jsonl");
setCandidateAEnabled(false);
const logger = createConsentLogger({ enabled: true, sessionId: "example-stage1b" });
const rng = mulberry(20261225);
const s = createGame(["CPU-A", "CPU-B"], ["aggro", "control"], ["aggro", "control"],
  [deckIdsFor("aggro"), deckIdsFor("control")], rng);
setCpuSearchSeed(4242); resetCpuSearchStats();
let steps = 0;
let recorded = 0;
while (s.phase !== "over" && steps++ < 4000 && recorded < 6) {
  const decider = s.phase === "mulligan"
    ? (s.players[0].mulliganDone ? 1 : 0)
    : decisionPlayer(s);
  if (decider === null || decider === undefined) break;
  const legal = decider === 0 && s.phase !== "mulligan" && !s.pending ? cpuLegalActions(s, 0) : null;
  const t0 = performance.now();
  const action = cpuNextAction(s, decider, "master");
  const ms = performance.now() - t0;
  if (!action) break;
  if (legal && recorded < 6) {
    const root = getLastRootCandidates();
    logger.recordDecision({
      state: s, cpuSeat: 0,
      legalActions: legal,
      candidates: root.candidates.map((c) => ({ action: c.action, score: c.avgScore, count: c.count })),
      candidatesSource: root.lethal ? "root:lethal-plan" : root.cached ? "root:cached-plan" : "root:rootScores-avg (読み取り専用API)",
      chosenAction: action, thinkingMs: ms,
    });
    recorded++;
    console.log(`recorded turn=${s.turnNumber} legal=${legal.length} candidates=${root.candidates.length} chosen=${JSON.stringify(action)} ms=${Math.round(ms)}`);
  }
  const err = applyAction(s, decider, action, rng);
  if (err) throw new Error(`action rejected: ${err}`);
}
logger.recordResult({ winnerSeat: s.winner, winReason: s.winReason ?? "example-truncated", turns: s.turnNumber });
for (const r of logger.records()) {
  if (r.kind !== "decision") continue;
  assert.ok(r.legalActions.length > 0, "legalActions must not be empty");
  assert.equal(r.publicState.players[1].hand, undefined);
  assert.equal(typeof r.publicState.players[1].handCount, "number");
}
const withCandidates = logger.records().filter((r) => r.kind === "decision" && r.candidates.length >= 2);
console.log(`decisions=${recorded} with>=2candidates=${withCandidates.length}`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, logger.toJsonl());
console.log(`wrote ${out}`);
logger.clear();
assert.equal(logger.records().length, 0);
console.log("clear() OK");
