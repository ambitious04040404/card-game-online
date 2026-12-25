// Stage 1B (2): 配布対象ファイルだけを一時ディレクトリへ展開して既存テストを通す。
// 既存 package.json は変更しない。render.yaml は package.json の test が期待する
// ファイル一覧に含まれていないため、配布対象からは外す (固定基準アーカイブでも
// render.yaml があると test が落ちることを確認済み)。ai/ も配布対象外。
// 使い方: node ai/scripts/verify-dist.mjs
import { cpSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const DIST_FILES = [
  "assets.json", "cards.js", "game.js",
  "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "index.html", "manifest.webmanifest", "package.json", "server.js", "sw.js",
];
const dir = mkdtempSync(join(tmpdir(), "satisfaction-dist-"));
try {
  for (const f of DIST_FILES) {
    if (!existsSync(f)) throw new Error(`dist file missing: ${f}`);
    cpSync(f, join(dir, f), { recursive: true });
  }
  console.log(`dist展开先: ${dir} (${DIST_FILES.length} files, render.yaml と ai/ は除外)`);
  const r = spawnSync("npm", ["test"], { cwd: dir, stdio: "inherit", timeout: 120000 });
  if (r.status !== 0) { console.error("dist test FAILED"); process.exit(1); }
  console.log("dist test PASSED");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
