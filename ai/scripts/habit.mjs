// 癖の測定: 同じ公開盤面を複数シードで再実行し、最強アグロCPUが
// どの行動を何回選ぶかを記録する。
//
// 局面の作り方 (再現可能): 固定シードのアグロ vs コントロールを旧CPU
// (cpuNextActionLegacy, master) 同士で進め、アグロ側の判断局面で
// 前衛ユニットが2体以上いる最初の局面をスナップショットにする。
// その局面を複製し、探索シードだけ変えて cpuNextAction(master) を実行する。
//
// 候補評価について: CPU内部の初手評価 (rootScores) は現状exportされていないため、
// ここでは「選ばれた各行動を適用した直後の evaluateState 値」を代理評価として記録する。
// 内部評価そのものではない点に注意。内部評価の公開は次の候補作業。
//
// 使い方: node ai/scripts/habit.mjs [--runs 12] [--seed-base 777000]
//         [--out-prefix ai/results/habit-v1398]
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createGame, applyAction, decisionPlayer, deckIdsFor } from "../../game.js";
import {
  cpuNextAction, cpuNextActionLegacy, evaluateState, setCpuSearchSeed,
} from "../cpu/ai.mjs";
import { publicState } from "../logs/consent-log.mjs";

function arg(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
const runs = Number(arg("runs", "12"));
const seedBase = Number(arg("seed-base", "777000"));
const outPrefix = arg("out-prefix", "ai/results/habit-v1398");
const gameSeed = 424242;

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

// --- 局面スナップショットを作る ---
const rng = mulberry(gameSeed);
let firstCall = true;
const gameRng = () => {
  if (firstCall) { firstCall = false; return 0.25; } // アグロ (seat0) 先攻
  return rng();
};
const s = createGame(
  ["CPU-A", "CPU-B"], ["aggro", "control"], ["aggro", "control"],
  [deckIdsFor("aggro"), deckIdsFor("control")], gameRng,
);
let snapshot = null;
let snapshotStep = 0;
let steps = 0;
while (s.phase !== "over" && steps++ < 4000) {
  const decider = s.phase === "mulligan"
    ? (s.players[0].mulliganDone ? 1 : 0)
    : decisionPlayer(s);
  if (decider === null || decider === undefined) break;
  if (
    decider === 0 && s.phase !== "mulligan" && !s.pending
    && s.turnNumber >= 5 && s.players[0].front.length >= 2
    && s.players[0].hand.length >= 2
  ) {
    snapshot = structuredClone(s);
    snapshotStep = steps;
    break;
  }
  const action = cpuNextActionLegacy(s, decider, "master");
  if (!action) break;
  const err = applyAction(s, decider, action, gameRng);
  if (err) throw new Error(`legacy action rejected: ${err}`);
}
if (!snapshot) throw new Error("snapshot position not found");
console.log(`snapshot: turn=${snapshot.turnNumber} step=${snapshotStep} phase=${snapshot.phase} aggroFront=${snapshot.players[0].front.length} aggroHand=${snapshot.players[0].hand.length}`);

// --- 同じ局面を複数シードで再実行 ---
const rows = [];
for (let i = 0; i < runs; i++) {
  const seed = seedBase + i;
  const state = structuredClone(snapshot);
  setCpuSearchSeed(seed);
  const t0 = Date.now();
  const action = cpuNextAction(state, 0, "master");
  const ms = Date.now() - t0;
  // 代理評価: 行動適用直後の盤面評価 (CPU内部の初手評価ではない)
  let proxyScore = null;
  if (action) {
    const clone = structuredClone(snapshot);
    const err = applyAction(clone, 0, action, mulberry(seed ^ 0x9e37));
    proxyScore = err ? null : +evaluateState(clone, 0).toFixed(3);
  }
  rows.push({ run: i, seed, action: JSON.stringify(action), actionType: action?.type ?? "none", thinkingMs: ms, proxyScore });
  console.log(`run=${i} seed=${seed} action=${JSON.stringify(action)} ms=${ms} proxy=${proxyScore}`);
}

const counts = new Map();
for (const r of rows) counts.set(r.action, (counts.get(r.action) ?? 0) + 1);
const distinct = [...counts.entries()]
  .map(([action, count]) => {
    const rs = rows.filter((r) => r.action === action);
    return { action, count, share: +(count / rows.length).toFixed(3), proxyScore: rs[0].proxyScore, meanMs: Math.round(rs.reduce((a, r) => a + r.thinkingMs, 0) / rs.length) };
  })
  .sort((a, b) => b.count - a.count);
const proxyScores = distinct.map((d) => d.proxyScore).filter((v) => v !== null);
const proxySpread = proxyScores.length > 1 ? +(Math.max(...proxyScores) - Math.min(...proxyScores)).toFixed(3) : 0;

mkdirSync(dirname(outPrefix), { recursive: true });
writeFileSync(`${outPrefix}.csv`,
  "run,seed,action_type,action_json,thinking_ms,proxy_score_after_action\n"
  + rows.map((r) => [r.run, r.seed, r.actionType, `"${r.action.replaceAll('"', '""')}"`, r.thinkingMs, r.proxyScore ?? ""].join(",")).join("\n") + "\n");
const report = {
  baselineCommit: "bcaf4abd94692938da7ec7482beb97062efef355",
  positionRecipe: {
    decks: ["aggro", "control"], aggroSeat: 0, aggroFirst: true, gameSeed,
    advanceWith: "cpuNextActionLegacy(master) both sides",
    snapshotCondition: "aggro decision, no pending, turn>=5, aggro front>=2, aggro hand>=2",
    snapshotStep, snapshotTurn: snapshot.turnNumber,
  },
  publicState: publicState(snapshot, 0),
  runs, seedBase,
  distinctActions: distinct,
  proxyScoreSpread: proxySpread,
  note: "proxyScoreは行動適用直後のevaluateState値で、CPU内部の初手評価(rootScores)ではない。内部評価は未export。",
  policy: "行動の幅は、代理/内部評価で十分に有力な行動が複数ある局面だけ検討する。弱い行動をランダムに選ばせない。",
};
writeFileSync(`${outPrefix}.json`, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ distinctActions: distinct, proxyScoreSpread: proxySpread }, null, 2));
