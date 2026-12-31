// サティスファクションバトル公開版サーバー（Ver1.3.174）
// オンライン版スペースの最新ゲームエンジン（game.js / cards.js）と
// クライアントバンドル（index.html + assets.json）を配信する。
// ルーム・デッキ・挑戦記録はプロセス内メモリに保持する。
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CARDS,
  applyAction,
  applyDisconnectWin,
  createGame,
  deckIdsFor,
  validateDeckIds,
  validateDraftDeckIds,
  viewFor,
} from "./game.js";

const VERSION = "1.3.174";
const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DISCONNECT_CLAIM_AFTER_MS = 90_000;
const MAX_BODY_BYTES = 16 * 1024 * 1024;
// オンライン対戦の1ターン制限時間は2分。期限を過ぎたらその人の負けになる。
// テストで短くできるよう環境変数でも変えられるが、2分より長くはできない
// （Renderの通常設定では未設定のまま使う）。
const TURN_TIME_LIMIT_MS = (() => {
  const fromEnv = Number(process.env.TURN_TIME_LIMIT_MS);
  if (!Number.isFinite(fromEnv) || fromEnv <= 0) return 120_000;
  return Math.min(120_000, Math.max(250, Math.floor(fromEnv)));
})();

// オンライン対戦のターン残り時間表示。
// サーバーが期限を持ち、ここではルーム応答に入る turnTimer を表示するだけ。
// 真ん中の「あなたのターン／相手のターン」表示の横に並べるので、
// カードや盤面に重ならない。狭い画面ではその下へ回り込む。
// ガード・迎撃の選択中は、選んでいる側の残り時間が減る。CPU対戦では出ない。
const turnTimerTools = `
(() => {
  if (window.__onlineTurnTimerInstalled) return;
  window.__onlineTurnTimerInstalled = true;
  const style = document.createElement("style");
  style.textContent =
    "#online-turn-timer{flex:none;align-self:center;pointer-events:none;" +
    "padding:5px 11px;border-radius:999px;white-space:nowrap;" +
    "color:#ffe9a8;background:rgba(20,12,24,.88);" +
    "border:1.5px solid rgba(255,215,106,.9);" +
    "box-shadow:0 4px 14px rgba(0,0,0,.55);" +
    "font:900 13.5px/1.25 system-ui,sans-serif;letter-spacing:.04em}" +
    "#online-turn-timer[hidden]{display:none}" +
    "#online-turn-timer.is-low{color:#fff;background:rgba(122,31,43,.94);border-color:#ffb3ab}";
  document.head.append(style);
  const turnTimerEl = document.createElement("div");
  turnTimerEl.id = "online-turn-timer";
  turnTimerEl.hidden = true;
  turnTimerEl.setAttribute("role", "timer");
  // 真ん中のターン表示（.mid-turn）のすぐ横へ置く。
  // 盤面が描き直されて外れたら、次の更新で置き直す。
  function placeTurnTimer() {
    const midTurn = document.querySelector(".battle-arena-wrap .arena .midbar .mid-turn");
    if (!midTurn || !midTurn.parentElement) return false;
    if (turnTimerEl.parentElement !== midTurn.parentElement ||
        turnTimerEl.previousElementSibling !== midTurn) {
      midTurn.after(turnTimerEl);
    }
    return true;
  }
  let turnTimerState = null;
  function updateTurnTimerFromRoom(room) {
    if (!room || typeof room !== "object" || !("turnTimer" in room)) return;
    if (!room.turnTimer || room.status !== "playing" || !room.view || room.view.phase !== "main") {
      turnTimerState = null;
      turnTimerEl.hidden = true;
      return;
    }
    turnTimerState = {
      seat: room.seat,
      timerSeat: room.turnTimer.seat,
      pendingKind: (room.view.pending && room.view.pending.kind) || null,
      expiresAt: performance.now() + Math.max(0, room.turnTimer.remainingMs || 0),
      receivedAt: performance.now(),
    };
    refreshTurnTimer();
  }
  function refreshTurnTimer() {
    if (!turnTimerState) { turnTimerEl.hidden = true; return; }
    const stale = performance.now() - turnTimerState.receivedAt > 10000;
    if (stale || !document.querySelector(".battle-arena-wrap .arena")) {
      turnTimerEl.hidden = true;
      return;
    }
    const remainSec = Math.max(0, Math.ceil((turnTimerState.expiresAt - performance.now()) / 1000));
    const clock = Math.floor(remainSec / 60) + ":" + String(remainSec % 60).padStart(2, "0");
    // どちらのターンかは横の表示で分かるので、ここは残り時間だけにする。
    const label = "ターン残り " + clock;
    if (turnTimerEl.textContent !== label) turnTimerEl.textContent = label;
    turnTimerEl.classList.toggle("is-low", remainSec <= 10);
    turnTimerEl.hidden = !placeTurnTimer();
  }
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const response = await nativeFetch(...args);
    try {
      const input = args[0];
      const url = typeof input === "string" ? input : (input && input.url) || "";
      if (new URL(url, location.href).pathname.endsWith("/actions")) {
        response.clone().json().then((body) => updateTurnTimerFromRoom(body && body.data)).catch(() => {});
      }
    } catch {}
    return response;
  };
  window.setInterval(refreshTurnTimer, 250);
})();
`;

// 最終点検（2026-12-30）で残った改行・重なりの直し。
// 本体バンドルは変えず、表示だけをこの層で整える。ルール・カード・レシピは不変。
const displayFixes = `
<style id="display-fixes-20261230">
/* 文節の途中で改行しない（対応ブラウザでは文節単位で折る） */
.menu-panel p,.cc-sub,.starter-banner p,.tutorial-popup-body,
.challenge-stage-desc,.keyword-desc,.deck-picker-desc{
  word-break:auto-phrase;line-break:strict;overflow-wrap:anywhere}
/* 設定のホーム曲ボタン：説明を1行に収める（「夕方の／城門」で割れていた） */
button[aria-label^="ホーム曲"] span:last-child{
  white-space:nowrap;font-size:11px;letter-spacing:-.03em}
/* バトル入口：固定の「バトル開始」に案内文の下部が隠れないよう、
   スクロールで最後まで読める余白を足す */
.setup-panel{padding-bottom:calc(170px + env(safe-area-inset-bottom,0px))!important}
.starter-banner{margin-bottom:28px}
/* デッキ編成：下部固定バーに最後の行や絞り込みが隠れないよう余白を足す */
.builder-panel{padding-bottom:calc(120px + env(safe-area-inset-bottom,0px))!important}
</style>`;

const builderTools = readFileSync(join(ROOT, "builder-tools.js"), "utf8");
const indexHtml = Buffer.from(
  readFileSync(join(ROOT, "index.html"), "utf8")
    .replace("</body>", `${displayFixes}<script>${builderTools}</script><script>${turnTimerTools}</script></body>`),
);
const manifest = readFileSync(join(ROOT, "manifest.webmanifest"));
const serviceWorker = readFileSync(join(ROOT, "sw.js"));
const assetData = JSON.parse(readFileSync(join(ROOT, "assets.json"), "utf8"));
const assets = new Map(
  Object.entries(assetData).map(([name, base64]) => [name, Buffer.from(base64, "base64")]),
);
// 画面に出る「カスタムデッキ」をすべて「デッキ」にする。
// 本体バンドル（assets.json）は変えず、配信時にJSだけ置き換える。
// 内部の比較に使われている文字列も同じ置き換えを受けるので、判定はそのまま合う。
for (const [name, buffer] of assets) {
  if (!name.endsWith(".js")) continue;
  let patched = buffer.toString("utf8");
  const wordingPatches = [
    ["＋ 新しいカスタムデッキを作る", "＋ 新しいデッキ"],
    ["「新しいカスタムデッキを作る」", "「新しいデッキ」"],
    ["名前・デッキ・カスタムデッキも", "名前・デッキも"],
    // 画像まわりを下へ移したので、空の時の案内の「下で」は外す。
    ["まだありません。下で作って保存してください。", "まだありません。作って保存してください。"],
  ];
  for (const [from, to] of wordingPatches) {
    if (!patched.includes(from)) throw new Error("wording patch target not found: " + from);
    patched = patched.replaceAll(from, to);
  }
  patched = patched.replaceAll("カスタムデッキ", "デッキ");
  if (patched.includes("カスタムデッキ")) throw new Error("wording patch left a custom deck label");
  // ホームの音スイッチはBGMとSEを一緒にオン／オフする。
  // 設定画面で片方だけオフにしている場合は「音が鳴る側」として扱い、
  // 押すと両方オフ、もう一度押すと両方オンになる。設定画面側の
  // SE・BGM個別スイッチはそのまま残す。
  const soundPatches = [
    [
      'className:`home-bgm-toggle${xe.bgm?"":" is-off"}`,"aria-pressed":xe.bgm,"aria-label":xe.bgm?"BGMをオフにする":"BGMをオンにする",title:xe.bgm?"BGMをオフにする":"BGMをオンにする",onPointerDown:(e)=>e.stopPropagation(),onTouchEnd:(e)=>e.stopPropagation(),onClick:(e)=>{e.stopPropagation();let Q=!xe.bgm;if(Q)Aa();za({bgm:Q})}',
      'className:`home-bgm-toggle${xe.bgm||xe.se?"":" is-off"}`,"aria-pressed":xe.bgm||xe.se,"aria-label":xe.bgm||xe.se?"音をオフにする":"音をオンにする",title:xe.bgm||xe.se?"音をオフにする":"音をオンにする",onPointerDown:(e)=>e.stopPropagation(),onTouchEnd:(e)=>e.stopPropagation(),onClick:(e)=>{e.stopPropagation();let Q=!(xe.bgm||xe.se);if(Q)Aa();za({bgm:Q,se:Q})}',
    ],
    [
      'o("span",{"aria-hidden":"true",children:xe.bgm?"ON":"OFF"})',
      'o("span",{"aria-hidden":"true",children:xe.bgm||xe.se?"ON":"OFF"})',
    ],
  ];
  for (const [from, to] of soundPatches) {
    if (!patched.includes(from)) throw new Error("sound patch target not found: " + from.slice(0, 40));
    patched = patched.replace(from, to);
  }
  // 破壊されなかった時の着弾音。
  // 今までの damage は低い音中心でスマホでは小さく聞こえるため、
  // ユニット／砦・城／迎撃で別々の、金属・石・矢の当たる音にする。
  // 破壊時は今までの destroy / structDown のままなので区別がつく。
  const hitSoundPatches = [
    [
      'case"damage":Re(0.16,{vol:0.2,filter:700}),J(120,0.22,{type:"sine",vol:0.22,glideTo:55}),ta();break;',
      'case"unitHit":Re(0.22,{vol:0.34,filter:2800,type:"bandpass"}),Re(0.16,{vol:0.22,when:a+0.07,filter:1700,type:"bandpass"}),J(1244,0.28,{type:"square",vol:0.09,filter:3200}),J(1866,0.22,{type:"triangle",vol:0.06,when:a+0.02}),J(180,0.34,{type:"sine",vol:0.36,attack:0.004,glideTo:82}),J(330,0.3,{type:"sawtooth",vol:0.1,glideTo:165,filter:1800,filterTo:700}),ta();break;' +
        'case"structHit":Re(0.42,{vol:0.38,filter:900}),Re(0.24,{vol:0.26,filter:2300,type:"bandpass"}),Re(0.28,{vol:0.2,when:a+0.11,filter:1200,type:"bandpass"}),J(92,0.55,{type:"sine",vol:0.48,attack:0.004,glideTo:44}),J(W(45),0.5,{type:"triangle",vol:0.2,when:a+0.03}),J(740,0.3,{type:"square",vol:0.055,filter:2600}),ta();break;' +
        'case"counterHit":Re(0.2,{vol:0.32,filter:3400,type:"bandpass"}),Re(0.14,{vol:0.2,when:a+0.08,filter:2100,type:"bandpass"}),J(1174,0.26,{type:"square",vol:0.08,filter:3200}),J(1568,0.2,{type:"triangle",vol:0.06,when:a+0.02}),J(150,0.34,{type:"sine",vol:0.38,attack:0.004,glideTo:70}),J(392,0.28,{type:"sawtooth",vol:0.09,glideTo:196,filter:2000,filterTo:800}),ta();break;' +
        'case"damage":Re(0.16,{vol:0.2,filter:700}),J(120,0.22,{type:"sine",vol:0.22,glideTo:55}),ta();break;',
    ],
    // 砦・城へのアタックで残り耐久が残る時だけ structHit。
    // 耐久0の時は今までの damage の後に崩壊音 structDown が鳴る。
    // 自傷（m）は今までの struct のまま。
    [
      'se:m?"struct":"damage"',
      'se:m?"struct":Number(s[6])>0?"structHit":"damage"',
    ],
    // ユニットへのダメージは残りLPで分ける。
    // 迎撃で残る時は counterHit、アタック／ガードのぶつかり合いで
    // 残る時は unitHit、LP0の時と呪文ダメージは今までの damage。
    [
      'color:"#ff7a63",se:"damage"}),p++}}if(i.length)return i}',
      'color:"#ff7a63",se:Number(h[3])<=0?"damage":m.includes("の迎撃")?"counterHit":n.includes("アタック対象のユニットから")||n.includes("ガードしたユニットから")?"unitHit":"damage"}),p++}}if(i.length)return i}',
    ],
  ];
  for (const [from, to] of hitSoundPatches) {
    if (!patched.includes(from)) throw new Error("hit sound patch target not found: " + from.slice(0, 40));
    patched = patched.replace(from, to);
  }
  // ユニット同士のバトルで破壊されなかった側のダメージ演出（Ver1.3.174）。
  // ログ後半「「攻め手」にアタック対象のユニットから2ダメージ」は
  // 今までの判定（に＋数字／に＋◯の迎撃＋数字）に合わず、
  // 攻めた側が生き残った時に揺れ・赤い光・ダメージ数字が出なかった。
  // ガードされた時の「ガードしたユニットから」も同じ。
  const damageFxPatches = [
    [
      '/「(.+?)」に(?:.+?の迎撃)?(\\d+)ダメージ（残りLP(\\d+)）/',
      '/「(.+?)」に(?:.+?(?:の迎撃|から))?(\\d+)ダメージ（残りLP(\\d+)）/',
    ],
  ];
  for (const [from, to] of damageFxPatches) {
    if (!patched.includes(from)) throw new Error("damage fx patch target not found: " + from.slice(0, 40));
    patched = patched.replace(from, to);
  }
  // 音が二重になる問題の直し（Ver1.3.173）。
  // 曲切り替え・背景からの復帰・AudioContext再開が重なると、同じ
  // ステップを再予約し、古いGainへ予約済みの長い音と重なって聞こえる。
  // 古いGainは即切り離し、BGM予約は再入せず、背景では予約せず、
  // 同じ効果音の同時呼び出しは1回だけ鳴らす。
  const audioDoublePatches = [
    [
      'try{let e=Ua.currentTime;old.gain.cancelScheduledValues(e);old.gain.setValueAtTime(old.gain.value,e);old.gain.linearRampToValueAtTime(0,e+0.03);window.setTimeout(()=>{try{old.disconnect()}catch{}},120)}catch{try{old.disconnect()}catch{}}',
      'try{old.gain.cancelScheduledValues(Ua.currentTime);old.gain.value=0}catch{}try{old.disconnect()}catch{}',
    ],
    [
      'function wo(){let e=Ua;if(!e||e.state!=="running")return;if(Ln<e.currentTime-0.25)Ln=e.currentTime+0.06;while(Ln<e.currentTime+0.35)Zw(qo,Ln),Ln+=P8(),qo++}',
      'var __woBusy173=!1;function wo(){let e=Ua;if(!e||e.state!=="running"||document.hidden||__woBusy173)return;__woBusy173=!0;try{if(Ln<e.currentTime-0.25)Ln=e.currentTime+0.06;while(Ln<e.currentTime+0.35)Zw(qo,Ln),Ln+=P8(),qo++}finally{__woBusy173=!1}}',
    ],
    [
      'function _t(e){if(!xe.se)return;Kw(e)}',
      'var __seLast173={};function _t(e){if(!xe.se)return;let n=performance.now();if(n-(__seLast173[e]||0)<70)return;__seLast173[e]=n;Kw(e)}',
    ],
    [
      'function Zl(){let muted=!xe.bgm&&!mp;',
      'function Zl(){if(document.hidden)return;let muted=!xe.bgm&&!mp;',
    ],
    [
      'document.addEventListener("visibilitychange",()=>{if(!document.hidden)So(),resetBgmOutput164(!xe.bgm),Ln=0})',
      'document.addEventListener("visibilitychange",()=>{if(document.hidden)resetBgmOutput164(!0),Ln=0;else So(),resetBgmOutput164(!xe.bgm),Ln=0,Zl(),cr!==null&&wo()}),window.addEventListener("pagehide",()=>{resetBgmOutput164(!0),Ln=0})',
    ],
  ];
  for (const [from, to] of audioDoublePatches) {
    if (!patched.includes(from)) throw new Error("audio double patch target not found: " + from.slice(0, 40));
    patched = patched.replace(from, to);
  }
  // 背景にいる間に曲切り替え等が走っても、ミュートを解除しない。
  patched = patched.replaceAll(
    "resetBgmOutput164(!xe.bgm)",
    "resetBgmOutput164(document.hidden||!xe.bgm)",
  );
  // 時間切れ負けの結果理由。未対応だと「城を破壊しました」になってしまう。
  const timeoutReasonFrom = 'g.winReason==="disconnect"?';
  if (!patched.includes(timeoutReasonFrom)) throw new Error("timeout reason patch target not found");
  patched = patched.replace(
    timeoutReasonFrom,
    'g.winReason==="timeout"?`${g.players[1-(g.winner??0)]?.name}の制限時間（2分）が切れたため敗北しました`:g.winReason==="disconnect"?',
  );
  assets.set(name, Buffer.from(patched));
}
const icons = new Map(
  ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"].map((name) => [
    name,
    readFileSync(join(ROOT, "icons", name)),
  ]),
);

const rooms = new Map();
const customDecks = new Map(); // ownerKey -> Map(id -> deck)
const challengeRecords = new Map(); // ownerKey -> state

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newCode() {
  let code = "";
  for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function validToken(value) {
  return typeof value === "string" && value.length >= 8 && value.length <= 80;
}
function cleanName(name, fallback) {
  if (typeof name !== "string") return fallback;
  return name.replace(/\s+/g, " ").trim().slice(0, 12) || fallback;
}
function resolveDeck(input) {
  if (!isObject(input)) return { error: "デッキ情報が不正です" };
  const deckType = input.deckType;
  const deckLabel = input.deckLabel;
  const deckIds = input.deckIds;
  const customCards = input.customCards;
  if (typeof deckType !== "string" || deckType.length < 1 || deckType.length > 40) {
    return { error: "デッキ情報が不正です" };
  }
  if (typeof deckLabel !== "string" || !deckLabel.trim() || deckLabel.trim().length > 30) {
    return { error: "デッキ情報が不正です" };
  }
  if (!Array.isArray(deckIds) || deckIds.length > 40 || deckIds.some((id) => typeof id !== "string" || id.length > 60)) {
    return { error: "デッキ情報が不正です" };
  }
  if (customCards !== undefined && !Array.isArray(customCards)) {
    return { error: "デッキ情報が不正です" };
  }
  if (deckType === "draft") {
    if ((customCards?.length ?? 0) > 0) return { error: "カスタムカードはオンライン版では使えません" };
    const err = validateDraftDeckIds(deckIds);
    return err ? { error: err } : { ids: deckIds.slice() };
  }
  if (deckType === "custom") {
    if ((customCards?.length ?? 0) > 0 || deckIds.some((id) => !CARDS[id])) {
      return { error: "カスタムカード入りのデッキはオンライン版では使えません。デッキ編成で直してください" };
    }
    const err = validateDeckIds(deckIds);
    return err ? { error: err } : { ids: deckIds.slice() };
  }
  return { ids: deckIdsFor(deckType) };
}
function seatOf(room, token) {
  if (room.hostToken === token) return 0;
  if (room.guestToken && room.guestToken === token) return 1;
  return null;
}
function isDraftRoom(room) {
  return room.matchKind === "draft" || room.hostDeckType === "draft" || room.guestDeckType === "draft";
}
function opponentIdleMs(room, seat) {
  if (room.status !== "playing") return null;
  const seen = seat === 0 ? room.guestSeenAt : room.hostSeenAt;
  return Math.max(0, Date.now() - (seen ?? room.updatedAt));
}
function roomResult(room, seat, error = null) {
  // ポーリングで取りに来た時点でも、期限を過ぎていれば先に自動終了させる。
  // 通常はサーバー側のタイマーでも同じ処理が走る。
  processExpiredTurnTimer(room);
  const idleMs = seat !== null ? opponentIdleMs(room, seat) : null;
  const now = Date.now();
  const turnTimer = room.turnTimer
    ? {
        seat: room.turnTimer.seat,
        limitMs: room.turnTimer.limitMs,
        deadlineAt: room.turnTimer.deadlineAt,
        remainingMs: Math.max(0, room.turnTimer.deadlineAt - now),
        serverNow: now,
      }
    : null;
  return {
    ok: !error,
    error,
    code: room.code,
    seat,
    status: room.status,
    matchKind: room.matchKind,
    isDraft: isDraftRoom(room),
    version: room.version,
    hostName: room.hostName,
    guestName: room.guestName,
    rematchMine: seat === 0 ? room.rematchHost === 1 : room.rematchGuest === 1,
    rematchTheirs: seat === 0 ? room.rematchGuest === 1 : room.rematchHost === 1,
    opponentIdleSec: idleMs === null ? null : Math.floor(idleMs / 1000),
    disconnectClaimInSec:
      idleMs === null ? null : Math.max(0, Math.ceil((DISCONNECT_CLAIM_AFTER_MS - idleMs) / 1000)),
    turnTimer,
    view: room.state && seat !== null ? viewFor(room.state, seat) : null,
  };
}
function emptyResult(error) {
  return {
    ok: false,
    error,
    code: null,
    seat: null,
    status: null,
    matchKind: null,
    isDraft: false,
    version: 0,
    hostName: null,
    guestName: null,
    rematchMine: false,
    rematchTheirs: false,
    opponentIdleSec: null,
    disconnectClaimInSec: null,
    turnTimer: null,
    view: null,
  };
}
function loadRoom(code) {
  if (typeof code !== "string") return null;
  return rooms.get(code.trim().toUpperCase()) ?? null;
}
function saveRoom(room, patch = {}) {
  Object.assign(room, patch);
  room.version += 1;
  room.updatedAt = Date.now();
  return room;
}
function touchRoomSeen(room, seat) {
  const now = Date.now();
  const prev = seat === 0 ? room.hostSeenAt : room.guestSeenAt;
  if (!prev || now - prev >= 10_000) {
    if (seat === 0) room.hostSeenAt = now;
    else room.guestSeenAt = now;
  }
  return room;
}
function seenPatch(seat) {
  return seat === 0 ? { hostSeenAt: Date.now() } : { guestSeenAt: Date.now() };
}
function startState(room) {
  return createGame(
    [room.hostName, room.guestName ?? "ゲスト"],
    [room.hostDeckType, room.guestDeckType ?? "aggro"],
    [room.hostDeckLabel, room.guestDeckLabel ?? "アグロ"],
    [room.hostDeckIds, room.guestDeckIds ?? []],
    Math.random,
    [],
  );
}

// ---------- オンライン対戦のターン制限時間（1ターン2分） ----------
// 両者それぞれに、そのターン用の持ち時間（2分）を持つ。通常はターンプレイヤーの
// 時間が減るが、ガード・迎撃などの選択待ちでは、選んでいる側の時間だけが減り、
// もう一方は止まる。選択が終わるとターンプレイヤーの残り時間から再開する。
// どちらの時間が切れても、その人の負けになる（自動ターン終了や自動選択はしない）。
// マリガン中と対戦終了後はタイマーを出さない。
// CPU対戦には付かない。
function turnTimerKey(state) {
  const current = state.players[state.current];
  return `${state.turnNumber}:${state.current}:${current?.turnCount ?? 0}`;
}
function clearTurnTimer(room) {
  if (room.turnTimerHandle) clearTimeout(room.turnTimerHandle);
  room.turnTimerHandle = null;
  room.turnTimer = null;
}
function scheduleTurnTimer(room) {
  if (!room.turnTimer || room.turnTimerHandle) return;
  const delay = Math.max(0, room.turnTimer.deadlineAt - Date.now());
  room.turnTimerHandle = setTimeout(() => {
    room.turnTimerHandle = null;
    expireTurnTimer(room);
  }, delay);
  room.turnTimerHandle.unref?.();
}
function pendingChooserSeat(state) {
  const pend = state.pending;
  if (!pend) return null;
  switch (pend.kind) {
    case "guard": return pend.defender;
    case "counterTarget": return pend.chooser;
    case "counterGuard":
    case "bonus":
    case "selfDamage": return pend.player;
    default: return null;
  }
}
function syncTurnTimer(room) {
  if (room.status !== "playing" || !room.state ||
      room.state.phase === "mulligan" || room.state.phase === "over") {
    clearTurnTimer(room);
    return;
  }
  const key = turnTimerKey(room.state);
  const now = Date.now();
  // 選択待ちの間は選んでいる側、それ以外はターンプレイヤーの時間を減らす。
  const activeSeat = pendingChooserSeat(room.state) ?? room.state.current;
  if (room.turnTimer?.key === key && Array.isArray(room.turnTimer.remainingBySeat)) {
    if (room.turnTimer.seat === activeSeat) {
      scheduleTurnTimer(room);
      return;
    }
    // 減る側が替わるので、今まで減っていた側の残りを保存して止め、
    // 次に選ぶ側の残り時間から再開する。
    const prevSeat = room.turnTimer.seat;
    room.turnTimer.remainingBySeat[prevSeat] =
      Math.max(0, room.turnTimer.deadlineAt - now);
    if (room.turnTimerHandle) clearTimeout(room.turnTimerHandle);
    room.turnTimerHandle = null;
    room.turnTimer.seat = activeSeat;
    room.turnTimer.deadlineAt = now + room.turnTimer.remainingBySeat[activeSeat];
    scheduleTurnTimer(room);
    return;
  }
  if (room.turnTimerHandle) clearTimeout(room.turnTimerHandle);
  room.turnTimerHandle = null;
  room.turnTimer = {
    key,
    seat: activeSeat,
    turnSeat: room.state.current,
    limitMs: TURN_TIME_LIMIT_MS,
    remainingBySeat: [TURN_TIME_LIMIT_MS, TURN_TIME_LIMIT_MS],
    deadlineAt: now + TURN_TIME_LIMIT_MS,
  };
  scheduleTurnTimer(room);
}
function appendRoomLog(room, text) {
  const state = room.state;
  if (!state) return;
  state.log.push({ text, kind: "system" });
  if (state.log.length > 300) state.log.splice(0, state.log.length - 300);
  state.logSeq = (state.logSeq ?? state.log.length - 1) + 1;
  state.lastEvent = text;
}
function expireTurnTimer(room) {
  if (rooms.get(room.code) !== room) return;
  if (room.status !== "playing" || !room.state ||
      room.state.phase === "mulligan" || room.state.phase === "over") {
    syncTurnTimer(room);
    return;
  }
  if (!room.turnTimer || room.turnTimer.deadlineAt > Date.now()) {
    scheduleTurnTimer(room);
    return;
  }
  // 時間が減っていた側（ターンプレイヤー、またはガード・迎撃などを
  // 選んでいた側）の負け。自動ターン終了や自動選択はしない。
  const loserSeat = room.turnTimer.seat;
  const winnerSeat = 1 - loserSeat;
  const loserName = room.state.players[loserSeat]?.name ?? "プレイヤー";
  const winnerName = room.state.players[winnerSeat]?.name ?? "プレイヤー";
  appendRoomLog(room, `${loserName}の制限時間（2分）が切れたため敗北。${winnerName}の勝利！`);
  room.state.phase = "over";
  room.state.winner = winnerSeat;
  room.state.winReason = "timeout";
  room.state.pending = null;
  room.state.forcedSecondAttack = null;
  saveRoom(room, {
    status: "finished",
    rematchHost: 0,
    rematchGuest: 0,
  });
  syncTurnTimer(room);
}
function processExpiredTurnTimer(room) {
  if (!room?.turnTimer) return;
  if (room.turnTimer.deadlineAt <= Date.now()) expireTurnTimer(room);
}
function deleteWaitingRoomsFor(token) {
  for (const [code, room] of rooms) {
    if (room.hostToken === token && room.status === "waiting") {
      clearTurnTimer(room);
      rooms.delete(code);
    }
  }
}
function cleanupRooms() {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.updatedAt > 7 * 24 * 3600 * 1000) {
      clearTurnTimer(room);
      rooms.delete(code);
    }
  }
}
function makeWaitingRoom(args, deck, matchKind) {
  cleanupRooms();
  deleteWaitingRoomsFor(args.token);
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = newCode();
    if (rooms.has(code)) continue;
    const now = Date.now();
    const room = {
      code,
      status: "waiting",
      matchKind,
      hostToken: args.token,
      guestToken: null,
      hostName: cleanName(args.name, "ホスト"),
      guestName: null,
      hostDeckType: args.deck.deckType,
      hostDeckLabel: args.deck.deckLabel,
      hostDeckIds: deck.ids,
      guestDeckType: null,
      guestDeckLabel: null,
      guestDeckIds: null,
      state: null,
      version: 1,
      hostSeenAt: now,
      guestSeenAt: null,
      rematchHost: 0,
      rematchGuest: 0,
      turnTimer: null,
      turnTimerHandle: null,
      createdAt: now,
      updatedAt: now,
    };
    rooms.set(code, room);
    return room;
  }
  return null;
}
function joinWaitingRoom(room, args, deck) {
  deleteWaitingRoomsFor(args.token);
  saveRoom(room, {
    guestToken: args.token,
    guestName: cleanName(args.name, "ゲスト"),
    guestDeckType: args.deck.deckType,
    guestDeckLabel: args.deck.deckLabel,
    guestDeckIds: deck.ids,
    guestSeenAt: Date.now(),
    status: "playing",
  });
  room.state = startState(room);
  syncTurnTimer(room);
  return room;
}
function matchmake(args, kind) {
  const deck = resolveDeck(args.deck);
  if (deck.error) return emptyResult(deck.error);
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.status === "waiting" && room.matchKind === kind && now - room.updatedAt > 90_000) {
      clearTurnTimer(room);
      rooms.delete(code);
    }
  }
  cleanupRooms();
  const waiting = [...rooms.values()]
    .filter((room) => room.status === "waiting" && room.matchKind === kind)
    .sort((a, b) => a.createdAt - b.createdAt);
  const mine = waiting.find((room) => room.hostToken === args.token) ?? null;
  const other = waiting.find((room) => room.hostToken !== args.token) ?? null;
  if (other && (!mine || mine.createdAt > other.createdAt)) {
    return roomResult(joinWaitingRoom(other, args, deck), 1);
  }
  if (mine) {
    saveRoom(mine, {
      hostName: cleanName(args.name, "ホスト"),
      hostDeckType: args.deck.deckType,
      hostDeckLabel: args.deck.deckLabel,
      hostDeckIds: deck.ids,
      hostSeenAt: Date.now(),
    });
    return roomResult(mine, 0);
  }
  const room = makeWaitingRoom(args, deck, kind);
  return room ? roomResult(room, 0) : emptyResult("マッチングを開始できませんでした。もう一度お試しください");
}
function validRoomArgs(args) {
  return isObject(args) && validToken(args.token) && typeof args.code === "string" &&
    args.code.trim().length >= 4 && args.code.trim().length <= 10;
}
function validGameAction(action) {
  if (!isObject(action) || typeof action.type !== "string") return false;
  const int = (value) => Number.isInteger(value);
  switch (action.type) {
    case "mulligan":
      return Array.isArray(action.uids) && action.uids.length <= 3 && action.uids.every(int);
    case "summon":
    case "convert":
    case "counterTarget":
      return int(action.uid);
    case "cast":
      return int(action.uid) && Array.isArray(action.targets) && action.targets.length <= 2 &&
        action.targets.every(int);
    case "attack":
      return int(action.uid) && isObject(action.target) &&
        ((action.target.kind === "unit" && int(action.target.uid)) ||
          (action.target.kind === "base" && int(action.target.idx) && action.target.idx >= 0 && action.target.idx <= 1) ||
          action.target.kind === "hq");
    case "guard":
      return action.uid === null || int(action.uid);
    case "bonus":
      return ["e1", "d1", "e2", "d2", "e1d1"].includes(action.choice);
    case "selfDamage":
      return int(action.idx) && action.idx >= 0 && action.idx <= 2;
    case "endTurn":
    case "forfeit":
      return true;
    default:
      return false;
  }
}
function emptyChallengeState() {
  const stage = () => ({ cleared: false, wins: 0, losses: 0 });
  return { aggro: stage(), aoeTempo: stage(), haryu: stage() };
}
// 挑戦モードの段階は aggro（アグロ）→ aoeTempo（全体除去テンポ）→
// haryu（覇竜デッキ）。旧編成（tempo／strongest）の記録は相手デッキが
// 違うため新しい段階へ引き継がず、haryu だけ残す（オンライン版と同じ）
function validStage(stage) {
  return isObject(stage) && typeof stage.cleared === "boolean" &&
    Number.isInteger(stage.wins) && stage.wins >= 0 && stage.wins <= 100000 &&
    Number.isInteger(stage.losses) && stage.losses >= 0 && stage.losses <= 100000;
}
function normalizeChallengeState(state) {
  if (!isObject(state)) return null;
  if (["aggro", "aoeTempo", "haryu"].every((key) => validStage(state[key]))) {
    return { aggro: state.aggro, aoeTempo: state.aoeTempo, haryu: state.haryu };
  }
  if (["tempo", "strongest", "haryu"].every((key) => validStage(state[key]))) {
    return { ...emptyChallengeState(), haryu: state.haryu };
  }
  return null;
}
function validChallengeState(state) {
  return normalizeChallengeState(state) !== null;
}
function mergeChallengeState(a, b) {
  const mergeStage = (x, y) => ({
    cleared: x.cleared || y.cleared || x.wins > 0 || y.wins > 0,
    wins: Math.max(x.wins, y.wins),
    losses: Math.max(x.losses, y.losses),
  });
  return {
    aggro: mergeStage(a.aggro, b.aggro),
    aoeTempo: mergeStage(a.aoeTempo, b.aoeTempo),
    haryu: mergeStage(a.haryu, b.haryu),
  };
}

const actions = {
  createRoom(args) {
    if (!isObject(args) || !validToken(args.token)) return emptyResult("プレイヤー情報が不正です");
    const deck = resolveDeck(args.deck);
    if (deck.error) return emptyResult(deck.error);
    const room = makeWaitingRoom(args, deck, "code");
    return room ? roomResult(room, 0) : emptyResult("ルームを作成できませんでした。もう一度お試しください");
  },
  randomMatch(args) {
    if (!isObject(args) || !validToken(args.token)) return emptyResult("プレイヤー情報が不正です");
    if (args.deck?.deckType === "draft") {
      return emptyResult("2ピックデッキは通常のランダムマッチでは使えません。2ピック専用のランダムマッチを使ってください");
    }
    return matchmake(args, "random");
  },
  draftMatch(args) {
    if (!isObject(args) || !validToken(args.token)) return emptyResult("プレイヤー情報が不正です");
    if (args.deck?.deckType !== "draft") {
      return emptyResult("2ピックのランダムマッチには、2ピックで組んだデッキが必要です");
    }
    return matchmake(args, "draft");
  },
  joinRoom(args) {
    if (!validRoomArgs(args)) return emptyResult("参加情報が不正です");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("そのコードのルームが見つかりません");
    const seat = seatOf(room, args.token);
    if (seat !== null) return roomResult(room, seat);
    if (room.matchKind !== "code") return emptyResult("そのコードのルームが見つかりません");
    if (room.status !== "waiting" || room.guestToken) return emptyResult("このルームはすでに満員です");
    const deck = resolveDeck(args.deck);
    if (deck.error) return emptyResult(deck.error);
    const hostIsDraft = room.hostDeckType === "draft";
    const guestIsDraft = args.deck.deckType === "draft";
    if (hostIsDraft && !guestIsDraft) {
      return emptyResult("このコードは2ピック対戦用です。バトルの「2ピック」→「オンラインで対戦」でデッキを作ってから参加してください");
    }
    if (!hostIsDraft && guestIsDraft) {
      return emptyResult("このコードは通常デッキ同士の対戦用です。2ピックデッキでは参加できません");
    }
    return roomResult(joinWaitingRoom(room, args, deck), 1);
  },
  getRoom(args) {
    if (!validRoomArgs(args)) return emptyResult("ルーム情報が不正です");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("ルームが見つかりません（期限切れの可能性があります）");
    const seat = seatOf(room, args.token);
    if (seat === null) return emptyResult("このルームの参加者ではありません");
    touchRoomSeen(room, seat);
    if (room.status === "waiting" && room.matchKind !== "code" && seat === 0 &&
        Date.now() - room.updatedAt > 20_000) {
      room.updatedAt = Date.now();
    }
    return roomResult(room, seat);
  },
  roomAction(args) {
    if (!validRoomArgs(args) || !validGameAction(args.action)) return emptyResult("対戦情報が不正です");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("ルームが見つかりません");
    const seat = seatOf(room, args.token);
    if (seat === null) return emptyResult("このルームの参加者ではありません");
    if (!room.state) return roomResult(room, seat, "対戦はまだ始まっていません");
    // 期限を過ぎた操作は受け付けず、先に時間切れ負けを確定させる。
    processExpiredTurnTimer(room);
    const err = applyAction(room.state, seat, args.action);
    if (err) return roomResult(room, seat, err);
    saveRoom(room, {
      ...seenPatch(seat),
      status: room.state.phase === "over" ? "finished" : "playing",
      rematchHost: 0,
      rematchGuest: 0,
    });
    syncTurnTimer(room);
    return roomResult(room, seat);
  },
  claimDisconnectWin(args) {
    if (!validRoomArgs(args)) return emptyResult("ルーム情報が不正です");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("ルームが見つかりません");
    const seat = seatOf(room, args.token);
    if (seat === null) return emptyResult("このルームの参加者ではありません");
    touchRoomSeen(room, seat);
    processExpiredTurnTimer(room);
    if (room.status !== "playing" || !room.state) {
      return roomResult(room, seat, "対戦中だけ不戦勝を請求できます");
    }
    const idleMs = opponentIdleMs(room, seat) ?? 0;
    if (idleMs < DISCONNECT_CLAIM_AFTER_MS) {
      const remain = Math.ceil((DISCONNECT_CLAIM_AFTER_MS - idleMs) / 1000);
      return roomResult(room, seat,
        `相手の接続がまだ確認できています。あと約${remain}秒、接続が確認できなければ不戦勝を請求できます`);
    }
    const err = applyDisconnectWin(room.state, seat);
    if (err) return roomResult(room, seat, err);
    saveRoom(room, { ...seenPatch(seat), status: "finished", rematchHost: 0, rematchGuest: 0 });
    syncTurnTimer(room);
    return roomResult(room, seat);
  },
  rematchRoom(args) {
    if (!validRoomArgs(args)) return emptyResult("ルーム情報が不正です");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("ルームが見つかりません");
    const seat = seatOf(room, args.token);
    if (seat === null) return emptyResult("このルームの参加者ではありません");
    if (room.status !== "finished") return roomResult(room, seat, "対戦終了後に再戦できます");
    const patch = {
      ...(seat === 0 ? { rematchHost: 1 } : { rematchGuest: 1 }),
      ...seenPatch(seat),
    };
    if (args.deck) {
      const deck = resolveDeck(args.deck);
      if (deck.error) return roomResult(room, seat, deck.error);
      if (isDraftRoom(room) && args.deck.deckType !== "draft") {
        return roomResult(room, seat, "2ピック対戦の再戦では、同じデッキか、新しく2ピックしたデッキを使ってください");
      }
      if (!isDraftRoom(room) && args.deck.deckType === "draft") {
        return roomResult(room, seat, "通常デッキ同士の対戦では、2ピックデッキで再戦できません");
      }
      if (seat === 0) {
        patch.hostDeckType = args.deck.deckType;
        patch.hostDeckLabel = args.deck.deckLabel;
        patch.hostDeckIds = deck.ids;
      } else {
        patch.guestDeckType = args.deck.deckType;
        patch.guestDeckLabel = args.deck.deckLabel;
        patch.guestDeckIds = deck.ids;
      }
    }
    const next = { ...room, ...patch };
    if (next.rematchHost === 1 && next.rematchGuest === 1) {
      patch.state = startState(next);
      patch.status = "playing";
      patch.rematchHost = 0;
      patch.rematchGuest = 0;
    }
    saveRoom(room, patch);
    syncTurnTimer(room);
    return roomResult(room, seat);
  },
  cancelRoom(args) {
    if (!validRoomArgs(args)) return { ok: false, error: "ルーム情報が不正です" };
    const room = loadRoom(args.code);
    if (!room) return { ok: true, error: null };
    if (room.hostToken !== args.token) return { ok: false, error: "ホストだけが取り消せます" };
    if (room.status !== "waiting") return { ok: false, error: "対戦開始後は取り消せません（投了してください）" };
    clearTurnTimer(room);
    rooms.delete(room.code);
    return { ok: true, error: null };
  },
  readDeckRecipeImage() {
    // 公開版サーバーには画像認識APIがないため、読み取れないことを明示する。
    return {
      ok: false,
      error: "公開版では画像からレシピを読み取れません。デッキ編成で手動で組んでください。",
      deckName: null,
      counts: {},
      unmatched: [],
      converted: [],
      total: 0,
    };
  },
  listDecks(args) {
    if (!isObject(args) || !validToken(args.ownerKey)) return { decks: [] };
    const decks = [...(customDecks.get(args.ownerKey)?.values() ?? [])]
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(({ id, name, counts }) => ({ id, name, counts }));
    return { decks };
  },
  saveDeck(args) {
    if (!isObject(args) || !validToken(args.ownerKey) || !isObject(args.counts) ||
        typeof args.name !== "string" || !args.name.trim() || args.name.trim().length > 24 ||
        !(args.id === null || (typeof args.id === "string" && args.id.length <= 60))) {
      return { ok: false, error: "デッキ情報が不正です", id: null };
    }
    const ids = [];
    for (const [id, count] of Object.entries(args.counts)) {
      if (id.length > 60 || !Number.isInteger(count) || count < 0 || count > 3) {
        return { ok: false, error: "デッキ情報が不正です", id: null };
      }
      for (let i = 0; i < count; i++) ids.push(id);
    }
    if (ids.some((id) => !CARDS[id])) {
      return { ok: false, error: "カスタムカードはオンライン版ではデッキに入れられません", id: null };
    }
    const err = validateDeckIds(ids);
    if (err) return { ok: false, error: err, id: null };
    const name = args.name.replace(/\s+/g, " ").trim().slice(0, 24) || "デッキ";
    let decks = customDecks.get(args.ownerKey);
    if (!decks) {
      decks = new Map();
      customDecks.set(args.ownerKey, decks);
    }
    if (args.id && decks.has(args.id)) {
      const deck = decks.get(args.id);
      deck.name = name;
      deck.counts = args.counts;
      deck.updatedAt = Date.now();
      return { ok: true, error: null, id: args.id };
    }
    if (decks.size >= 50) return { ok: false, error: "デッキは最大50個までです", id: null };
    const id = `d${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`;
    decks.set(id, { id, name, counts: args.counts, createdAt: Date.now(), updatedAt: Date.now() });
    return { ok: true, error: null, id };
  },
  getChallengeRecord(args) {
    if (!isObject(args) || !validToken(args.ownerKey)) return { state: emptyChallengeState() };
    return { state: challengeRecords.get(args.ownerKey) ?? emptyChallengeState() };
  },
  saveChallengeRecord(args) {
    if (!isObject(args) || !validToken(args.ownerKey) || !validChallengeState(args.state)) {
      return { ok: false, state: emptyChallengeState() };
    }
    const merged = mergeChallengeState(
      challengeRecords.get(args.ownerKey) ?? emptyChallengeState(),
      normalizeChallengeState(args.state),
    );
    challengeRecords.set(args.ownerKey, merged);
    return { ok: true, state: merged };
  },
  listCustomCards() {
    return { cards: [] };
  },
  saveCustomCard() {
    return { ok: false, error: "オンライン版ではカスタムカードは作れません" };
  },
  deleteCustomCard() {
    return { ok: true, error: null };
  },
  deleteDeck(args) {
    if (isObject(args) && validToken(args.ownerKey) && typeof args.id === "string") {
      customDecks.get(args.ownerKey)?.delete(args.id);
    }
    return { ok: true, error: null };
  },
};

function contentType(name) {
  if (name.endsWith(".html")) return "text/html; charset=utf-8";
  if (name.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (name.endsWith(".css")) return "text/css; charset=utf-8";
  if (name.endsWith(".json")) return "application/json; charset=utf-8";
  if (name.endsWith(".webmanifest")) return "application/manifest+json; charset=utf-8";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}
function send(req, res, status, body, type, cacheControl = "no-cache") {
  res.writeHead(status, {
    "content-type": type,
    "content-length": body.length,
    "cache-control": cacheControl,
    "x-content-type-options": "nosniff",
  });
  res.end(req.method === "HEAD" ? undefined : body);
}
function sendJson(req, res, status, value) {
  send(req, res, status, Buffer.from(JSON.stringify(value)), "application/json; charset=utf-8");
}
async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("request too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    const pathname = decodeURIComponent(url.pathname);
    if (req.method === "GET" || req.method === "HEAD") {
      if (pathname === "/" || pathname === "/index.html") {
        send(req, res, 200, indexHtml, contentType("index.html"));
        return;
      }
      if (pathname === "/healthz") {
        sendJson(req, res, 200, {
          ok: true,
          name: "サティスファクションバトル",
          version: VERSION,
        });
        return;
      }
      if (pathname === "/manifest.webmanifest") {
        send(req, res, 200, manifest, contentType("manifest.webmanifest"));
        return;
      }
      if (pathname === "/sw.js") {
        send(req, res, 200, serviceWorker, contentType("sw.js"));
        return;
      }
      if (pathname.startsWith("/icons/")) {
        const icon = icons.get(pathname.slice("/icons/".length));
        if (icon) {
          send(req, res, 200, icon, "image/png", "public, max-age=86400");
          return;
        }
      }
      if (pathname.startsWith("/assets/")) {
        const name = pathname.slice(1);
        const asset = assets.get(name);
        if (asset) {
          send(req, res, 200, asset, contentType(name), "public, max-age=31536000, immutable");
          return;
        }
      }
      // SPAフォールバック（アセットらしいパスは404のままにする）
      if (!pathname.includes(".")) {
        send(req, res, 200, indexHtml, contentType("index.html"));
        return;
      }
      sendJson(req, res, 404, { error: { message: "not found" } });
      return;
    }
    if (req.method === "POST" && pathname === "/actions") {
      const body = await readJsonBody(req);
      const action = isObject(body) ? body.action : null;
      const handler = typeof action === "string" ? actions[action] : undefined;
      if (!handler) {
        sendJson(req, res, 400, { error: { message: `unknown action: ${String(action)}` } });
        return;
      }
      const data = handler(isObject(body.args) ? body.args : {});
      sendJson(req, res, 200, { data });
      return;
    }
    sendJson(req, res, 404, { error: { message: "not found" } });
  } catch (error) {
    const status = error?.message === "request too large" ? 413 : 500;
    if (!res.headersSent) {
      sendJson(req, res, status, {
        error: { message: status === 413 ? "request too large" : "internal server error" },
      });
    } else {
      res.end();
    }
    console.error(error);
  }
});

server.listen(PORT, () => {
  console.log(`サティスファクションバトル Ver${VERSION} listening on ${PORT}`);
});
