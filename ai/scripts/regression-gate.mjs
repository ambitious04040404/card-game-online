// Stage 1B (5)(7): root候補APIが選択を変えないこと + ゲート回帰テスト。
// - 固定局面 (7カテゴリ各1局面) で、Candidate Aモジュール (ゲートOFF) の
//   行動が基準 ai.mjs と同一シードで一致すること (API記録の副作用なし)。
// - ゲートONでも deckType!=aggro / level!=master では基準と同一行動であること。
// 使い方: node ai/scripts/regression-gate.mjs [--out ai/results/regression-gate.csv]
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import * as baseline from "../cpu/ai.mjs";
import * as candidate from "../cpu/candidate-a.mjs";
import { collectPositions, arg, toCsv } from "./lib-match.mjs";

const out = arg("out", "ai/results/regression-gate.csv");
const found = collectPositions({ legacyNextAction: baseline.cpuNextActionLegacy, perCategory: 1 });
const positions = Object.values(found).flat();
const rows = [];
let failures = 0;

function compare(label, pos, mutate, level, gateOn, seed) {
  const s1 = structuredClone(pos.state); mutate?.(s1);
  baseline.setCpuSearchSeed(seed); baseline.resetCpuSearchStats();
  const a1 = baseline.cpuNextAction(s1, 0, level);
  const s2 = structuredClone(pos.state); mutate?.(s2);
  candidate.setCandidateAEnabled(gateOn);
  candidate.setCpuSearchSeed(seed); candidate.resetCpuSearchStats();
  const a2 = candidate.cpuNextAction(s2, 0, level);
  candidate.setCandidateAEnabled(false);
  const agree = JSON.stringify(a1) === JSON.stringify(a2);
  if (!agree) failures++;
  rows.push([label, pos.category, level, gateOn ? 1 : 0, seed, agree ? 1 : 0,
    JSON.stringify(a1), JSON.stringify(a2)]);
  console.log(`${label} ${pos.category} level=${level} gate=${gateOn} agree=${agree}`);
}

function selfControl(pos, seed) {
  const s1 = structuredClone(pos.state);
  baseline.setCpuSearchSeed(seed); baseline.resetCpuSearchStats();
  const a1 = baseline.cpuNextAction(s1, 0, "master");
  const s2 = structuredClone(pos.state);
  baseline.setCpuSearchSeed(seed); baseline.resetCpuSearchStats();
  const a2 = baseline.cpuNextAction(s2, 0, "master");
  const agree = JSON.stringify(a1) === JSON.stringify(a2);
  rows.push(["baseline-self-control", pos.category, "master", 0, seed, agree ? 1 : 0,
    JSON.stringify(a1), JSON.stringify(a2)]);
  console.log(`baseline-self-control ${pos.category} agree=${agree}`);
}
for (const pos of positions) {
  selfControl(pos, 880001);
  compare("gate-off-aggro", pos, null, "master", false, 880001);
  for (const deck of ["midrange", "control", "ramp", "strongest"]) {
    compare(`gate-on-${deck}`, pos, (s) => { s.players[0].deckType = deck; }, "master", true, 880002);
  }
  compare("gate-on-aggro-strong", pos, null, "strong", true, 880003);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, toCsv(
  ["case", "category", "level", "gate_on", "seed", "agree", "baseline_action", "candidate_action"], rows));
const byCase = {};
for (const r of rows) { byCase[r[0]] ??= [0,0]; byCase[r[0]][1]++; if (r[5]) byCase[r[0]][0]++; }
for (const [k,[a,n]] of Object.entries(byCase)) console.log(`${k}: ${a}/${n} agree`);
console.log(`regression: ${rows.length - failures}/${rows.length} agree (incl. self-control) -> ${out}`);
console.log("note: 探索は壁時計デッドライン (2.6秒) で打ち切られるため、同一シード・同一コードでも完了反復数が変わり行動が変わり得る。baseline-self-control がその対照。");
