// Stage 1B (1): 取り込んだ ai/cpu/ai.mjs と Ver1.3.98 公開バンドルCPUの行動一致率。
// assets.json 内のJSバンドルを vm + DOMスタブで読み込み、cpuNextAction 相当
// (ミニファイ名 jq) にフックを差し込んで同一局面・同一探索シードで比較する。
// バンドル側の探索乱数状態 (Fb) と計画キャッシュ (Wb/P5) も毎回初期化する。
// 注意: 探索は壁時計デッドライン (1プラン最大2.6秒) で打ち切られるため、
// 同一シードでも実行タイミングで探索量が変わり不一致が出る可能性がある。
// その場合は不一致例として記録する (同一性の反証とは限らない)。
// 完全照合できない間、基準は「同時期ソース代理基準」と呼ぶ。
// 使い方: node ai/scripts/bundle-identity.mjs [--seeds-per-position 2]
//         [--out-prefix ai/results/bundle-identity-v1398]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import vm from "node:vm";
import { cpuNextAction, cpuNextActionLegacy, setCpuSearchSeed, resetCpuSearchStats } from "../cpu/ai.mjs";
import { collectPositions, arg, toCsv } from "./lib-match.mjs";

const seedsPerPosition = Number(arg("seeds-per-position", "2"));
const outPrefix = arg("out-prefix", "ai/results/bundle-identity-v1398");
const seedBase = Number(arg("seed-base", "555000"));

function makeEl(tag = "div") {
  const el = {
    tagName: String(tag).toUpperCase(), children: [],
    style: { setProperty() {}, removeProperty() {} }, dataset: {},
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    value: "", textContent: "", innerHTML: "", disabled: false, checked: false,
    href: "", src: "", width: 0, height: 0, offsetWidth: 100, offsetHeight: 100,
    clientWidth: 390, clientHeight: 700,
    addEventListener() {}, removeEventListener() {},
    appendChild(c) { this.children.push(c); return c; },
    prepend() {}, insertBefore(c) { return c; }, remove() {},
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    hasAttribute() { return false; },
    querySelector() { return makeEl(); }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, right: 390, top: 0, bottom: 700, width: 390, height: 700 }; },
    getContext() { return new Proxy({}, { get: (t, p) => (p === "canvas" ? el : () => {}), set: () => true }); },
    focus() {}, blur() {}, click() {}, select() {}, scrollIntoView() {},
    closest() { return null; }, matches() { return false; },
  };
  return el;
}

function loadBundleCpu() {
  const assets = JSON.parse(readFileSync("assets.json", "utf8"));
  let js = Object.entries(assets).filter(([n]) => n.endsWith(".js"))
    .map(([, b]) => Buffer.from(b, "base64").toString("utf8")).join("\n");
  const marker = "var ha=W1();";
  if (!js.includes(marker)) throw new Error("bundle hook marker not found (bundle structure changed)");
  js = js.replace(marker,
    'globalThis.__bundle={jq,setFb:(v)=>{Fb=v},clearCache:()=>{Wb.clear();P5=""},stats:()=>({...An})};' + marker);
  const elements = new Map();
  const document = {
    body: makeEl("body"), documentElement: makeEl("html"), head: makeEl("head"), hidden: false,
    getElementById(id) { if (!elements.has(id)) elements.set(id, makeEl()); return elements.get(id); },
    querySelector() { return makeEl(); }, querySelectorAll() { return []; },
    createElement(t) { return makeEl(t); }, createElementNS(ns, t) { return makeEl(t); },
    addEventListener() {}, removeEventListener() {}, execCommand() { return true; },
  };
  const storage = { getItem() { return null; }, setItem() {}, removeItem() {} };
  const ctx = {
    console, document, localStorage: storage, sessionStorage: storage,
    navigator: { userAgent: "node", clipboard: null },
    location: { href: "http://localhost/", search: "", pathname: "/", origin: "http://localhost" },
    history: {}, performance, Date, Math, JSON, Promise, Set, Map, WeakMap,
    Array, Object, String, Number, Boolean, RegExp, Error,
    parseInt, parseFloat, isFinite, isNaN, encodeURIComponent, decodeURIComponent,
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(() => fn(0), 0), cancelAnimationFrame: clearTimeout,
    Image: class { constructor() { this.width = 0; this.height = 0; } },
    Audio: class { constructor() { this.style = {}; } play() { return Promise.resolve(); } pause() {} },
    URL, Blob: class {}, FileReader: class {},
    fetch: () => Promise.reject(new Error("no fetch in identity check")),
    WebSocket: class {},
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
    getComputedStyle: () => ({ fontSize: "16px", getPropertyValue: () => "0" }),
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  ctx.innerWidth = 390; ctx.innerHeight = 700; ctx.devicePixelRatio = 2;
  ctx.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  ctx.addEventListener = () => {}; ctx.removeEventListener = () => {}; ctx.scrollTo = () => {};
  vm.createContext(ctx);
  try { vm.runInContext(js, ctx, { filename: "bundle.js" }); }
  catch (e) { /* React描画部のエラーは想定内。CPU関数は定義済みか下で確認する */ }
  if (typeof ctx.__bundle?.jq !== "function") throw new Error("bundle CPU hook failed");
  return ctx.__bundle;
}

const bundle = loadBundleCpu();
const found = collectPositions({ legacyNextAction: cpuNextActionLegacy, perCategory: 3 });
const positions = Object.values(found).flat();
console.log(`positions: ${positions.length} (${Object.entries(found).map(([k, v]) => `${k}=${v.length}`).join(" ")})`);

const rows = [];
for (const pos of positions) {
  for (let i = 0; i < seedsPerPosition; i++) {
    const seed = seedBase + pos.index * 1000 + i * 17 + pos.category.length;
    setCpuSearchSeed(seed); resetCpuSearchStats();
    let t0 = performance.now();
    const a1 = cpuNextAction(structuredClone(pos.state), 0, "master");
    const ms1 = performance.now() - t0;
    bundle.setFb(Math.abs(Math.floor(seed)) % 2147483646 + 1);
    bundle.clearCache();
    t0 = performance.now();
    const a2 = bundle.jq(structuredClone(pos.state), 0, "master");
    const ms2 = performance.now() - t0;
    const agree = JSON.stringify(a1) === JSON.stringify(a2);
    rows.push({
      category: pos.category, index: pos.index, opponent: pos.opponent, turn: pos.turn,
      seed, agree: agree ? 1 : 0,
      aiAction: JSON.stringify(a1), bundleAction: JSON.stringify(a2),
      aiMs: Math.round(ms1), bundleMs: Math.round(ms2),
    });
    console.log(`${pos.category}#${pos.index} seed=${seed} agree=${agree} ai=${JSON.stringify(a1)} bundle=${JSON.stringify(a2)} (${Math.round(ms1)}ms/${Math.round(ms2)}ms)`);
  }
}
const agreeCount = rows.filter((r) => r.agree).length;
mkdirSync(dirname(outPrefix), { recursive: true });
writeFileSync(`${outPrefix}.csv`, toCsv(
  ["category", "index", "opponent", "turn", "seed", "agree", "ai_action", "bundle_action", "ai_ms", "bundle_ms"],
  rows.map((r) => [r.category, r.index, r.opponent, r.turn, r.seed, r.agree, r.aiAction, r.bundleAction, r.aiMs, r.bundleMs]),
));
const meta = {
  baselineCommit: "bcaf4abd94692938da7ec7482beb97062efef355",
  label: "同時期ソース代理基準 (ai/cpu/ai.mjs) vs Ver1.3.98公開バンドルCPU",
  method: "assets.json内JSをvm+DOMスタブで実行し、cpuNextAction相当(jq)にフック。同一局面(7カテゴリ各3局面、旧CPU進行で収集)・同一探索シード・計画キャッシュ初期化で比較。",
  positions: positions.length, seedsPerPosition, comparisons: rows.length,
  agree: agreeCount, agreementRate: +(agreeCount / rows.length).toFixed(4),
  mismatches: rows.filter((r) => !r.agree),
  caveat: "探索は壁時計デッドラインで打ち切られるため、同一シードでも実行タイミングで不一致が出うる。不一致は同一性の反証とは限らない。完全照合ではないため基準は「同時期ソース代理基準」と呼ぶ。",
  generatedAt: new Date().toISOString(),
};
writeFileSync(`${outPrefix}-meta.json`, JSON.stringify(meta, null, 2) + "\n");
console.log(JSON.stringify({ comparisons: rows.length, agree: agreeCount, rate: meta.agreementRate }, null, 2));
