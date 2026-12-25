// Stage 1B (6): 癖測定。7カテゴリ各3局面 × 20探索シード。
// Candidate Aモジュールを使うがゲートOFF (基準版と同一挙動) で、
// root候補評価APIの実値を記録する。弱い手のランダム選択はしない方針を維持し、
// 行動分布・最多行動率・エントロピー・上位候補の評価差を出す。
// 使い方: node ai/scripts/habit-stage1b.mjs [--seeds 20] [--shard 0/4]
//         [--out-prefix ai/results/habit-stage1b]
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { cpuNextActionLegacy } from "../cpu/ai.mjs";
import {
  cpuNextAction, setCpuSearchSeed, resetCpuSearchStats,
  setCandidateAEnabled, getLastRootCandidates,
} from "../cpu/candidate-a.mjs";
import { collectPositions, arg, toCsv, summarizeMs } from "./lib-match.mjs";

const seeds = Number(arg("seeds", "20"));
const seedBase = Number(arg("seed-base", "777000"));
const outPrefix = arg("out-prefix", "ai/results/habit-stage1b");
const [shardIdx, shardCount] = arg("shard", "0/1").split("/").map(Number);
setCandidateAEnabled(false);

const found = collectPositions({ legacyNextAction: cpuNextActionLegacy, perCategory: 3 });
const positions = Object.values(found).flat()
  .filter((_, i) => i % shardCount === shardIdx);
console.log(`positions in shard ${shardIdx}/${shardCount}: ${positions.length}`);

const rows = [];
const summary = [];
for (const pos of positions) {
  const counts = new Map();
  const msList = [];
  let topDiffs = [];
  let lethalCount = 0;
  for (let i = 0; i < seeds; i++) {
    const seed = seedBase + i;
    setCpuSearchSeed(seed); resetCpuSearchStats();
    const t0 = performance.now();
    const action = cpuNextAction(structuredClone(pos.state), 0, "master");
    const ms = performance.now() - t0;
    msList.push(ms);
    const root = getLastRootCandidates();
    if (root.lethal) lethalCount++;
    const key = JSON.stringify(action);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const cands = root.candidates;
    const topDiff = cands.length >= 2 ? +(cands[0].avgScore - cands[1].avgScore).toFixed(3) : null;
    if (topDiff !== null) topDiffs.push(topDiff);
    rows.push({
      category: pos.category, index: pos.index, opponent: pos.opponent, turn: pos.turn,
      seed, action: key, ms: Math.round(ms), lethal: root.lethal ? 1 : 0,
      candidateCount: cands.length,
      topScore: cands[0]?.avgScore ?? "", secondScore: cands[1]?.avgScore ?? "",
      topDiff: topDiff ?? "",
    });
  }
  const dist = [...counts.entries()].map(([action, count]) => ({ action, count, share: count / seeds }))
    .sort((a, b) => b.count - a.count);
  const entropy = -dist.reduce((a, d) => a + d.share * Math.log2(d.share), 0);
  const m = summarizeMs(msList);
  summary.push({
    category: pos.category, index: pos.index, opponent: pos.opponent, turn: pos.turn,
    distinctActions: dist.length, topAction: dist[0].action, topShare: +dist[0].share.toFixed(3),
    entropyBits: +entropy.toFixed(3),
    meanTopDiff: topDiffs.length ? +(topDiffs.reduce((a, b) => a + b, 0) / topDiffs.length).toFixed(3) : "",
    lethalRuns: lethalCount, ...m,
  });
  console.log(`${pos.category}#${pos.index} distinct=${dist.length} topShare=${dist[0].share.toFixed(2)} entropy=${entropy.toFixed(2)} meanMs=${m.meanMs}`);
}
mkdirSync(dirname(outPrefix), { recursive: true });
const suffix = shardCount > 1 ? `-shard${shardIdx}` : "";
writeFileSync(`${outPrefix}-runs${suffix}.csv`, toCsv(
  ["category", "index", "opponent", "turn", "seed", "action", "ms", "lethal", "candidate_count", "top_score", "second_score", "top_diff"],
  rows.map((r) => [r.category, r.index, r.opponent, r.turn, r.seed, r.action, r.ms, r.lethal, r.candidateCount, r.topScore, r.secondScore, r.topDiff]),
));
writeFileSync(`${outPrefix}-summary${suffix}.csv`, toCsv(
  ["category", "index", "opponent", "turn", "distinct_actions", "top_action", "top_share", "entropy_bits", "mean_top_diff", "lethal_runs", "decisions", "mean_ms", "p95_ms", "max_ms", "over_5100"],
  summary.map((r) => [r.category, r.index, r.opponent, r.turn, r.distinctActions, r.topAction, r.topShare, r.entropyBits, r.meanTopDiff, r.lethalRuns, r.count, r.meanMs, r.p95Ms, r.maxMs, r.over5100]),
));
console.log(`wrote ${outPrefix}-runs${suffix}.csv / -summary${suffix}.csv`);
