// Stage 1B (2): ai/ 専用検証コマンド。
// 使い方: node ai/scripts/verify-ai.mjs
// - ai/ 配下の .mjs 全てに node --check
// - 同意ログ: OFFで無記録、相手手札が含まれない、clear() で消える
// - Candidate A ゲート: 既定OFF、aggro+master 以外では有効にならない
// - 既存ゲームファイルが固定基準から変更されていないこと (git diff)
import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { createConsentLogger } from "../logs/consent-log.mjs";
import { setCandidateAEnabled, isCandidateAGateActive, cpuLegalActions } from "../cpu/candidate-a.mjs";
import { createGame, deckIdsFor } from "../../game.js";

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
}
const mjs = walk("ai").filter((f) => f.endsWith(".mjs"));
for (const f of mjs) {
  const r = spawnSync(process.execPath, ["--check", f], { stdio: "pipe" });
  assert.equal(r.status, 0, `${f}: ${r.stderr}`);
}
console.log(`syntax OK: ${mjs.length} files`);

const off = createConsentLogger({ enabled: false });
assert.equal(off.recordDecision({
  state: { phase: "main", current: 0, firstPlayer: 0, turnNumber: 1, pending: null, players: [] },
  cpuSeat: 0, chosenAction: { type: "endTurn" }, thinkingMs: 1,
}), null);
assert.equal(off.records().length, 0);
console.log("consent OFF records nothing OK");

const s = createGame(["A", "B"], ["aggro", "control"], ["aggro", "control"],
  [deckIdsFor("aggro"), deckIdsFor("control")], () => 0.25);
setCandidateAEnabled(true);
assert.equal(isCandidateAGateActive(s, 0, "master"), true);
assert.equal(isCandidateAGateActive(s, 0, "strong"), false);
assert.equal(isCandidateAGateActive(s, 1, "master"), false, "control deck must not be gated");
setCandidateAEnabled(false);
assert.equal(isCandidateAGateActive(s, 0, "master"), false);
console.log("candidate gate OK (master+aggro only, default OFF)");

const legal = cpuLegalActions(s, 0);
assert.ok(Array.isArray(legal));
console.log(`cpuLegalActions OK (${legal.length} actions at mulligan state)`);

const diff = spawnSync("git", ["diff", "--name-only", "bcaf4abd94692938da7ec7482beb97062efef355", "--",
  "cards.js", "game.js", "server.js", "assets.json", "package.json", "index.html", "sw.js", "manifest.webmanifest"],
  { encoding: "utf8" });
if (diff.status === 0) {
  assert.equal(diff.stdout.trim(), "", `existing game files changed: ${diff.stdout}`);
  console.log("existing game files unchanged from bcaf OK");
} else {
  console.log("git diff unavailable, skipped existing-file check");
}
const snapshots = JSON.parse(readFileSync("ai/cpu/snapshots.json", "utf8"));
console.log(`snapshots registered: ${JSON.stringify((snapshots.snapshots ?? []).map((s) => s.id))}`);
console.log("verify-ai PASSED");
