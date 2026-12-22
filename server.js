"use strict";
/**
 * サティスファクションバトル オンライン対戦 — Render等に載せられる単体Nodeサーバー。
 * 依存パッケージなし（Node標準モジュールのみ）。
 * フロント（index.html + assets.json）の配信と、ルーム対戦API（POST /actions）を担当する。
 * ゲームルール本体は game.js / cards.js（src/*.ts からコンパイル）。
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { CARDS, applyAction, applyDisconnectWin, createGame, deckIdsFor, validateDeckIds, validateDraftDeckIds, viewFor } = require("./game");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_DIR = __dirname;
let ASSETS={}; try{ASSETS=JSON.parse(fs.readFileSync(path.join(__dirname,"assets.json"),"utf8"));}catch{}
// ルームとカスタムデッキの保存先。Render無料枠では再起動・再デプロイで消える。
// DATA_FILE=off でメモリのみ（テスト用）。
const DATA_FILE = process.env.DATA_FILE === "off"
  ? null
  : (process.env.DATA_FILE || path.join(__dirname, "data.json"));
const ROOM_TTL_MS = 7 * 24 * 3600 * 1000;
const MAX_BODY = 8 * 1024 * 1024; // カスタムカードのイラスト(data URL)を含むため
/** 相手の接続がこの時間確認できなければ、不戦勝を請求できる */
const DISCONNECT_CLAIM_AFTER_MS = 90_000;

// ---------------------------------------------------------------- state
/** @type {Map<string, object>} code -> room */
const rooms = new Map();
/** @type {Map<string, object>} deckId -> deck */
const customDecks = new Map();
/** @type {Map<string, object>} `${ownerHash}:${cardId}` -> custom card */
const customCards = new Map();
/** @type {Map<string, object>} ownerHash -> 挑戦モードの記録 {tempo,strongest,haryu} */
const challengeRecords = new Map();
/** いま遊んでいる人数：tokenHash -> {activity, lastSeenAt}（保存はしない） */
const presences = new Map();
const PRESENCE_WINDOW_MS = 45_000;
const PRESENCE_ACTIVITIES = new Set([
  "menu", "lobby", "waiting", "online_battle", "cpu_battle", "tutorial",
]);
function presenceCounts() {
  const cutoff = Date.now() - PRESENCE_WINDOW_MS;
  let online = 0, battling = 0, waiting = 0;
  for (const rec of presences.values()) {
    if (rec.lastSeenAt < cutoff) continue;
    online++;
    if (rec.activity === "online_battle" || rec.activity === "cpu_battle") battling++;
    if (rec.activity === "waiting") waiting++;
  }
  return { online, battling, waiting };
}

function loadData() {
  if (!DATA_FILE) return;
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const data = JSON.parse(raw);
    for (const room of data.rooms || []) rooms.set(room.code, room);
    for (const deck of data.decks || []) customDecks.set(deck.id, deck);
    for (const card of data.cards || []) customCards.set(`${card.ownerHash}:${card.def.id}`, card);
    for (const rec of data.challenge || []) challengeRecords.set(rec.ownerHash, rec.state);
    console.log(`loaded ${rooms.size} rooms, ${customDecks.size} custom decks, ${customCards.size} custom cards, ${challengeRecords.size} challenge records`);
  } catch (err) {
    if (err.code !== "ENOENT") console.warn("data load failed:", err.message);
  }
}
let saveTimer = null;
function saveData() {
  if (!DATA_FILE) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const tmp = DATA_FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify({
        rooms: [...rooms.values()],
        decks: [...customDecks.values()],
        cards: [...customCards.values()],
        challenge: [...challengeRecords.entries()].map(([ownerHash, state]) => ({ ownerHash, state })),
      }));
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.warn("data save failed:", err.message);
    }
  }, 100);
}

// ---------------------------------------------------------------- helpers
function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}
function isValidToken(t) {
  return typeof t === "string" && t.length >= 8 && t.length <= 80;
}
function cleanText(v, fallback, max) {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
  return s || fallback;
}
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newCode() {
  let code = "";
  for (let i = 0; i < 6; i++) code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return code;
}
// オンライン版ではカスタムカードは作れず、デッキにも入れられない。
function resolveDeck(deck) {
  if (!deck || typeof deck !== "object") return { error: "デッキが指定されていません" };
  const deckType = cleanText(deck.deckType, "", 40);
  const deckLabel = cleanText(deck.deckLabel, "デッキ", 30);
  if (!deckType) return { error: "デッキが指定されていません" };
  // ドラフト（2ピック）デッキ。将来のオンライン対戦用の下地で画面の入口はまだない
  if (deckType === "draft") {
    const ids = Array.isArray(deck.deckIds)
      ? deck.deckIds.filter((x) => typeof x === "string" && x.length <= 60).slice(0, 40) : [];
    if (Array.isArray(deck.customCards) && deck.customCards.length > 0) {
      return { error: "カスタムカードはオンライン版では使えません" };
    }
    const err = validateDraftDeckIds(ids);
    if (err) return { error: err };
    return { deckType, deckLabel, ids, customCards: [] };
  }
  if (deckType === "custom") {
    const ids = Array.isArray(deck.deckIds)
      ? deck.deckIds.filter((x) => typeof x === "string" && x.length <= 60).slice(0, 40) : [];
    if ((Array.isArray(deck.customCards) && deck.customCards.length > 0) || ids.some((id) => !CARDS[id])) {
      return { error: "カスタムカード入りのデッキはオンライン版では使えません。デッキ編成で直してください" };
    }
    const err = validateDeckIds(ids);
    if (err) return { error: err };
    return { deckType, deckLabel, ids, customCards: [] };
  }
  return { deckType, deckLabel, ids: deckIdsFor(deckType), customCards: [] };
}
function seatOf(room, tokenHash) {
  if (room.hostTokenHash === tokenHash) return 0;
  if (room.guestTokenHash && room.guestTokenHash === tokenHash) return 1;
  return null;
}
function opponentIdleMs(room, seat) {
  if (room.status !== "playing") return null;
  const seen = seat === 0 ? room.guestSeenAt : room.hostSeenAt;
  // 接続時刻が無い旧ルームは最終更新時刻から数える
  const since = seen ?? room.updatedAt;
  return Math.max(0, Date.now() - since);
}
function roomResult(room, seat, error = null) {
  const idleMs = seat !== null ? opponentIdleMs(room, seat) : null;
  return {
    ok: !error,
    error,
    code: room.code,
    seat,
    status: room.status,
    matchKind: room.matchKind || "code",
    version: room.version,
    hostName: room.hostName,
    guestName: room.guestName,
    rematchMine: seat === 0 ? room.rematchHost === 1 : room.rematchGuest === 1,
    rematchTheirs: seat === 0 ? room.rematchGuest === 1 : room.rematchHost === 1,
    opponentIdleSec: idleMs === null ? null : Math.floor(idleMs / 1000),
    disconnectClaimInSec: idleMs === null
      ? null
      : Math.max(0, Math.ceil((DISCONNECT_CLAIM_AFTER_MS - idleMs) / 1000)),
    // 自分の視点の盤面だけ返す（相手の手札・デッキの中身は含まない）
    view: room.state && seat !== null ? viewFor(room.state, seat) : null,
  };
}
function emptyResult(error) {
  return {
    ok: false, error, code: null, seat: null, status: null, matchKind: null, version: 0,
    hostName: null, guestName: null, rematchMine: false, rematchTheirs: false,
    opponentIdleSec: null, disconnectClaimInSec: null, view: null,
  };
}
function touch(room) {
  room.version += 1;
  room.updatedAt = Date.now();
  saveData();
  return room;
}
/** 自分の接続時刻だけを進める（version は上げない）。 */
function touchPresence(room, seat) {
  const now = Date.now();
  const prev = seat === 0 ? room.hostSeenAt : room.guestSeenAt;
  if (prev && now - prev < 5_000) return room;
  if (seat === 0) room.hostSeenAt = now; else room.guestSeenAt = now;
  saveData();
  return room;
}
function markSeen(room, seat) {
  if (seat === 0) room.hostSeenAt = Date.now(); else room.guestSeenAt = Date.now();
}
function loadRoom(code) {
  if (typeof code !== "string") return null;
  const room = rooms.get(code.trim().toUpperCase());
  if (!room) return null;
  if (Date.now() - room.updatedAt > ROOM_TTL_MS) {
    rooms.delete(room.code);
    saveData();
    return null;
  }
  return room;
}
function startState(room) {
  const custom = [...(room.hostCustomCards || []), ...(room.guestCustomCards || [])];
  return createGame(
    [room.hostName, room.guestName || "ゲスト"],
    [room.hostDeckType, room.guestDeckType || "normal"],
    [room.hostDeckLabel, room.guestDeckLabel || "通常デッキ"],
    [room.hostDeckIds, room.guestDeckIds || []],
    Math.random,
    custom,
  );
}

/** クライアントから来た1手を、許可した形だけに絞る。 */
function sanitizeGameAction(a) {
  if (!a || typeof a !== "object") return null;
  const int = (v) => (Number.isInteger(v) ? v : null);
  switch (a.type) {
    case "mulligan": {
      if (!Array.isArray(a.uids) || a.uids.length > 3 || a.uids.some((u) => !Number.isInteger(u))) return null;
      return { type: "mulligan", uids: a.uids };
    }
    case "summon":
    case "convert":
    case "counterTarget": {
      const uid = int(a.uid);
      return uid === null ? null : { type: a.type, uid };
    }
    case "cast": {
      const uid = int(a.uid);
      if (uid === null || !Array.isArray(a.targets) || a.targets.length > 2 ||
          a.targets.some((u) => !Number.isInteger(u))) return null;
      return { type: "cast", uid, targets: a.targets };
    }
    case "attack": {
      const uid = int(a.uid);
      const t = a.target;
      if (uid === null || !t || typeof t !== "object") return null;
      if (t.kind === "unit" && Number.isInteger(t.uid)) return { type: "attack", uid, target: { kind: "unit", uid: t.uid } };
      if (t.kind === "base" && (t.idx === 0 || t.idx === 1)) return { type: "attack", uid, target: { kind: "base", idx: t.idx } };
      if (t.kind === "hq") return { type: "attack", uid, target: { kind: "hq" } };
      return null;
    }
    case "guard": {
      if (a.uid !== null && !Number.isInteger(a.uid)) return null;
      return { type: "guard", uid: a.uid };
    }
    case "bonus": {
      if (!["e1", "d1", "e2", "d2", "e1d1"].includes(a.choice)) return null;
      return { type: "bonus", choice: a.choice };
    }
    case "selfDamage": {
      // 決戦の覇竜の召喚時効果：自傷先は前方の砦（0か1）または城（2）
      if (![0, 1, 2].includes(a.idx)) return null;
      return { type: "selfDamage", idx: a.idx };
    }
    case "endTurn":
    case "forfeit":
      return { type: a.type };
    default:
      return null;
  }
}

// ---------------------------------------------------------------- actions

// 挑戦モードの記録。段階は tempo（呪文テンポ）→ strongest（ミドルアグロ）→ haryu（覇竜デッキ）。
// ブラウザ側にも同じ記録を保持し、どちらか大きい方へマージするため、
// サーバー側のデータが消えてもブラウザ側から復旧できる。
const CHALLENGE_STAGES = ["tempo", "strongest", "haryu"];
function emptyChallengeState() {
  const stage = () => ({ cleared: false, wins: 0, losses: 0 });
  return { tempo: stage(), strongest: stage(), haryu: stage() };
}
function cleanChallengeState(input) {
  const state = emptyChallengeState();
  if (!input || typeof input !== "object") return state;
  for (const id of CHALLENGE_STAGES) {
    const rec = input[id];
    if (!rec || typeof rec !== "object") continue;
    const wins = Number.isInteger(rec.wins) ? Math.min(Math.max(rec.wins, 0), 100000) : 0;
    const losses = Number.isInteger(rec.losses) ? Math.min(Math.max(rec.losses, 0), 100000) : 0;
    state[id] = { cleared: rec.cleared === true || wins > 0, wins, losses };
  }
  return state;
}
function mergeChallengeState(a, b) {
  const merged = emptyChallengeState();
  for (const id of CHALLENGE_STAGES) {
    const wins = Math.max(a[id].wins, b[id].wins);
    merged[id] = {
      cleared: a[id].cleared || b[id].cleared || wins > 0,
      wins,
      losses: Math.max(a[id].losses, b[id].losses),
    };
  }
  return merged;
}

// 待機列マッチング。kind ごとに待機列を分ける（random と draft が混ざらない）。
// draft は2ピック等のドラフトデッキ同士の将来用で、画面の入口はまだない。
function matchmake(args, kind) {
if (!isValidToken(args.token)) return emptyResult("不正なリクエストです");
const deck = resolveDeck(args.deck);
if (deck.error) return emptyResult(deck.error);
const now = Date.now();
const tokenHash = hashToken(args.token);
// 離脱したランダムマッチの待ちを掃除する（生存確認が90秒以上ないもの）
for (const [code, room] of rooms) {
  if (room.status === "waiting" && room.matchKind === kind && now - room.updatedAt > 90000) {
    rooms.delete(code);
  } else if (now - room.updatedAt > ROOM_TTL_MS) {
    rooms.delete(code);
  }
}
const waiting = [...rooms.values()]
  .filter((r) => r.status === "waiting" && r.matchKind === kind)
  .sort((a, b) => a.createdAt - b.createdAt);
const mine = waiting.find((r) => r.hostTokenHash === tokenHash) || null;
const other = waiting.find((r) => r.hostTokenHash !== tokenHash) || null;
// 相手が待っていて、自分が後から来た場合は相手のルームへ入る。
// 自分の方が先に待っていた場合はそのまま待ち続け、相手が入ってくる。
if (other && (!mine || mine.createdAt > other.createdAt)) {
  if (mine) rooms.delete(mine.code);
  for (const [code, room] of rooms) {
    if (room.hostTokenHash === tokenHash && room.status === "waiting") rooms.delete(code);
  }
  other.guestTokenHash = tokenHash;
  other.guestName = cleanText(args.name, "ゲスト", 12);
  other.guestDeckType = deck.deckType;
  other.guestDeckLabel = deck.deckLabel;
  other.guestDeckIds = deck.ids;
  other.guestCustomCards = deck.customCards;
  other.guestSeenAt = now;
  other.status = "playing";
  other.state = startState(other);
  touch(other);
  return roomResult(other, 1);
}
if (mine) {
  mine.hostName = cleanText(args.name, "ホスト", 12);
  mine.hostDeckType = deck.deckType;
  mine.hostDeckLabel = deck.deckLabel;
  mine.hostDeckIds = deck.ids;
  mine.hostCustomCards = deck.customCards;
  mine.hostSeenAt = now;
  touch(mine);
  return roomResult(mine, 0);
}
for (const [code, room] of rooms) {
  if (room.hostTokenHash === tokenHash && room.status === "waiting") rooms.delete(code);
}
for (let attempt = 0; attempt < 16; attempt++) {
  const code = newCode();
  if (rooms.has(code)) continue;
  const room = {
    code, status: "waiting", matchKind: kind,
    hostTokenHash: tokenHash, guestTokenHash: null,
    hostName: cleanText(args.name, "ホスト", 12), guestName: null,
    hostDeckType: deck.deckType, hostDeckLabel: deck.deckLabel, hostDeckIds: deck.ids,
    hostCustomCards: deck.customCards,
    guestDeckType: null, guestDeckLabel: null, guestDeckIds: null, guestCustomCards: null,
    state: null, version: 1, hostSeenAt: now, guestSeenAt: null, rematchHost: 0, rematchGuest: 0,
    createdAt: now, updatedAt: now,
  };
  rooms.set(code, room);
  saveData();
  return roomResult(room, 0);
}
return emptyResult("マッチングを開始できませんでした。もう一度お試しください");
}

const actions = {
  heartbeatPresence(args) {
    if (!isValidToken(args.token)) return { online: 0, battling: 0, waiting: 0 };
    const now = Date.now();
    const activity = PRESENCE_ACTIVITIES.has(args.activity) ? args.activity : "menu";
    presences.set(hashToken(args.token), { activity, lastSeenAt: now });
    // 古い生存確認は掃除する（閉じた端末が残り続けないように）
    for (const [hash, rec] of presences) {
      if (now - rec.lastSeenAt > 10 * 60_000) presences.delete(hash);
    }
    return presenceCounts();
  },

  createRoom(args) {
    if (!isValidToken(args.token)) return emptyResult("不正なリクエストです");
    const deck = resolveDeck(args.deck);
    if (deck.error) return emptyResult(deck.error);
    const now = Date.now();
    const hostTokenHash = hashToken(args.token);
    for (const [code, room] of rooms) {
      if (now - room.updatedAt > ROOM_TTL_MS) rooms.delete(code);
    }
    // 同じホストの参加待ちルームは無効化する。古いコードに相手が入ると
    // ホストの画面（新しいコードを監視中）に相手が現れず、対戦が始まらないため。
    for (const [code, room] of rooms) {
      if (room.hostTokenHash === hostTokenHash && room.status === "waiting") rooms.delete(code);
    }
    for (let attempt = 0; attempt < 16; attempt++) {
      const code = newCode();
      if (rooms.has(code)) continue;
      const room = {
        code, status: "waiting", matchKind: "code",
        hostTokenHash: hashToken(args.token), guestTokenHash: null,
        hostName: cleanText(args.name, "ホスト", 12), guestName: null,
        hostDeckType: deck.deckType, hostDeckLabel: deck.deckLabel, hostDeckIds: deck.ids,
        hostCustomCards: deck.customCards,
        guestDeckType: null, guestDeckLabel: null, guestDeckIds: null, guestCustomCards: null,
        state: null, version: 1, hostSeenAt: now, guestSeenAt: null, rematchHost: 0, rematchGuest: 0,
        createdAt: now, updatedAt: now,
      };
      rooms.set(code, room);
      saveData();
      return roomResult(room, 0);
    }
    return emptyResult("ルームを作成できませんでした。もう一度お試しください");
  },

  randomMatch(args) {
    if (args.deck && args.deck.deckType === "draft") return emptyResult("ドラフトデッキはランダムマッチでは使えません");
    return matchmake(args, "random");
  },

  draftMatch(args) {
    if (!args.deck || args.deck.deckType !== "draft") return emptyResult("ドラフトマッチにはドラフトデッキが必要です");
    return matchmake(args, "draft");
  },

  joinRoom(args) {
    if (!isValidToken(args.token)) return emptyResult("不正なリクエストです");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("そのコードのルームが見つかりません");
    const tokenHash = hashToken(args.token);
    const seat = seatOf(room, tokenHash);
    if (seat !== null) return roomResult(room, seat); // 再参加・復帰
    if (room.matchKind !== "code") return emptyResult("そのコードのルームが見つかりません");
    if (room.status !== "waiting" || room.guestTokenHash) return emptyResult("このルームはすでに満員です");
    const deck = resolveDeck(args.deck);
    if (deck.error) return emptyResult(deck.error);
    room.guestTokenHash = tokenHash;
    room.guestName = cleanText(args.name, "ゲスト", 12);
    room.guestDeckType = deck.deckType;
    room.guestDeckLabel = deck.deckLabel;
    room.guestDeckIds = deck.ids;
    room.guestCustomCards = deck.customCards;
    room.guestSeenAt = Date.now();
    room.status = "playing";
    room.state = startState(room);
    touch(room);
    return roomResult(room, 1);
  },

  getRoom(args) {
    if (!isValidToken(args.token)) return emptyResult("不正なリクエストです");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("ルームが見つかりません（期限切れの可能性があります）");
    const seat = seatOf(room, hashToken(args.token));
    if (seat === null) return emptyResult("このルームの参加者ではありません");
    touchPresence(room, seat);
    // ランダムマッチ待機中は生存確認として更新時刻を進める（離脱した待ちを掃除するため）
    if (room.status === "waiting" && room.matchKind !== "code" && seat === 0
      && Date.now() - room.updatedAt > 20000) {
      room.updatedAt = Date.now();
      saveData();
    }
    return roomResult(room, seat);
  },

  roomAction(args) {
    if (!isValidToken(args.token)) return emptyResult("不正なリクエストです");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("ルームが見つかりません");
    const seat = seatOf(room, hashToken(args.token));
    if (seat === null) return emptyResult("このルームの参加者ではありません");
    if (!room.state) return roomResult(room, seat, "対戦はまだ始まっていません");
    const action = sanitizeGameAction(args.action);
    if (!action) return roomResult(room, seat, "不正な操作です");
    const err = applyAction(room.state, seat, action);
    if (err) return roomResult(room, seat, err);
    markSeen(room, seat);
    room.status = room.state.phase === "over" ? "finished" : "playing";
    room.rematchHost = 0;
    room.rematchGuest = 0;
    touch(room);
    return roomResult(room, seat);
  },

  claimDisconnectWin(args) {
    if (!isValidToken(args.token)) return emptyResult("不正なリクエストです");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("ルームが見つかりません");
    const seat = seatOf(room, hashToken(args.token));
    if (seat === null) return emptyResult("このルームの参加者ではありません");
    touchPresence(room, seat);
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
    markSeen(room, seat);
    room.status = "finished";
    room.rematchHost = 0;
    room.rematchGuest = 0;
    touch(room);
    return roomResult(room, seat);
  },

  rematchRoom(args) {
    if (!isValidToken(args.token)) return emptyResult("不正なリクエストです");
    const room = loadRoom(args.code);
    if (!room) return emptyResult("ルームが見つかりません");
    const seat = seatOf(room, hashToken(args.token));
    if (seat === null) return emptyResult("このルームの参加者ではありません");
    if (room.status !== "finished") return roomResult(room, seat, "対戦終了後に再戦できます");
    markSeen(room, seat);
    if (args.deck) {
      const deck = resolveDeck(args.deck);
      if (deck.error) return roomResult(room, seat, deck.error);
      if (seat === 0) {
        room.hostDeckType = deck.deckType; room.hostDeckLabel = deck.deckLabel;
        room.hostDeckIds = deck.ids; room.hostCustomCards = deck.customCards;
      } else {
        room.guestDeckType = deck.deckType; room.guestDeckLabel = deck.deckLabel;
        room.guestDeckIds = deck.ids; room.guestCustomCards = deck.customCards;
      }
    }
    if (seat === 0) room.rematchHost = 1; else room.rematchGuest = 1;
    if (room.rematchHost === 1 && room.rematchGuest === 1) {
      room.state = startState(room);
      room.status = "playing";
      room.rematchHost = 0;
      room.rematchGuest = 0;
    }
    touch(room);
    return roomResult(room, seat);
  },

  cancelRoom(args) {
    if (!isValidToken(args.token)) return { ok: false, error: "不正なリクエストです" };
    const room = loadRoom(args.code);
    if (!room) return { ok: true, error: null };
    if (room.hostTokenHash !== hashToken(args.token)) return { ok: false, error: "ホストだけが取り消せます" };
    if (room.status !== "waiting") return { ok: false, error: "対戦開始後は取り消せません（投了してください）" };
    rooms.delete(room.code);
    saveData();
    return { ok: true, error: null };
  },

  listDecks(args) {
    if (!isValidToken(args.ownerKey)) return { decks: [] };
    const ownerHash = hashToken(args.ownerKey);
    const decks = [...customDecks.values()]
      .filter((d) => d.ownerHash === ownerHash)
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((d) => ({ id: d.id, name: d.name, counts: d.counts }));
    return { decks };
  },

  saveDeck(args) {
    if (!isValidToken(args.ownerKey)) return { ok: false, error: "不正なリクエストです", id: null };
    if (!args.counts || typeof args.counts !== "object" || Array.isArray(args.counts)) {
      return { ok: false, error: "デッキ内容が不正です", id: null };
    }
    const counts = {};
    const ids = [];
    for (const [id, n] of Object.entries(args.counts)) {
      if (typeof id !== "string" || id.length > 60 || !Number.isInteger(n) || n < 0 || n > 3) {
        return { ok: false, error: "デッキ内容が不正です", id: null };
      }
      if (n > 0) counts[id] = n;
      for (let i = 0; i < n; i++) ids.push(id);
    }
    if (ids.some((id) => !CARDS[id])) {
      return { ok: false, error: "カスタムカードはオンライン版ではデッキに入れられません", id: null };
    }
    const ownerHash = hashToken(args.ownerKey);
    const err = validateDeckIds(ids);
    if (err) return { ok: false, error: err, id: null };
    const name = cleanText(args.name, "カスタムデッキ", 24);
    const now = Date.now();
    if (args.id) {
      const deck = customDecks.get(String(args.id));
      if (!deck || deck.ownerHash !== ownerHash) return { ok: false, error: "保存済みデッキが見つかりません", id: null };
      deck.name = name;
      deck.counts = counts;
      deck.updatedAt = now;
      saveData();
      return { ok: true, error: null, id: deck.id };
    }
    const mine = [...customDecks.values()].filter((d) => d.ownerHash === ownerHash);
    if (mine.length >= 50) return { ok: false, error: "カスタムデッキは最大50個までです", id: null };
    const id = `d${now.toString(36)}${crypto.randomBytes(6).toString("hex")}`;
    customDecks.set(id, { id, ownerHash, name, counts, createdAt: now, updatedAt: now });
    saveData();
    return { ok: true, error: null, id };
  },

  getChallengeRecord(args) {
    if (!isValidToken(args.ownerKey)) return { state: emptyChallengeState() };
    const state = challengeRecords.get(hashToken(args.ownerKey));
    return { state: state ? cleanChallengeState(state) : emptyChallengeState() };
  },

  saveChallengeRecord(args) {
    if (!isValidToken(args.ownerKey)) return { ok: false, state: emptyChallengeState() };
    const ownerHash = hashToken(args.ownerKey);
    const merged = mergeChallengeState(
      cleanChallengeState(challengeRecords.get(ownerHash)),
      cleanChallengeState(args.state),
    );
    challengeRecords.set(ownerHash, merged);
    saveData();
    return { ok: true, state: merged };
  },

  listCustomCards() {
    // オンライン版ではカスタムカードは使えないため、常に空の一覧を返す
    return { cards: [] };
  },

  saveCustomCard() {
    return { ok: false, error: "オンライン版ではカスタムカードは作れません" };
  },

  deleteCustomCard(args) {
    if (!isValidToken(args.ownerKey)) return { ok: false, error: "不正なリクエストです" };
    customCards.delete(`${hashToken(args.ownerKey)}:${String(args.id || "")}`);
    saveData();
    return { ok: true, error: null };
  },

  deleteDeck(args) {
    if (!isValidToken(args.ownerKey)) return { ok: false, error: "不正なリクエストです" };
    const deck = customDecks.get(String(args.id || ""));
    if (deck && deck.ownerHash === hashToken(args.ownerKey)) {
      customDecks.delete(deck.id);
      saveData();
    }
    return { ok: true, error: null };
  },
};

// ---------------------------------------------------------------- http
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

function serveStatic(req, res, urlPath) {
  const rel = urlPath === "/" ? "index.html" : decodeURIComponent(urlPath).replace(/^\/+/, "");
  const filePath = path.resolve(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
    res.writeHead(403); res.end("forbidden"); return;
  }
  if (rel.startsWith("assets/") && ASSETS[path.basename(rel)]) {
    const buf=Buffer.from(ASSETS[path.basename(rel)],"base64");
    res.writeHead(200,{"content-type":MIME[path.extname(rel).toLowerCase()]||"application/octet-stream","content-length":buf.length,"cache-control":"public, max-age=31536000, immutable"});
    if(req.method==="HEAD"){res.end();return;}
    res.end(buf); return;
  }
  // PWA用ファイルはサイト直下で配信する（manifest / sw.js / icons/）。
  // それ以外の直下ファイル（server.js等）は公開しない。
  const isPwaFile = rel === "manifest.webmanifest" || rel === "sw.js"
    || /^icons\/[A-Za-z0-9._-]+\.png$/.test(rel);
  if (rel !== "index.html" && !isPwaFile) { res.writeHead(404); res.end("not found"); return; }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // SPAフォールバック（アセット以外）
      if (!path.extname(rel)) {
        serveStatic(req, res, "/");
      } else {
        res.writeHead(404); res.end("not found");
      }
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const isAsset = rel.startsWith("assets/");
    const headers = {
      "content-type": MIME[ext] || "application/octet-stream",
      "content-length": stat.size,
      // sw.js / manifest は更新をすぐ拾えるよう no-cache。アイコンは通常キャッシュ。
      "cache-control": isAsset ? "public, max-age=31536000, immutable"
        : rel.startsWith("icons/") ? "public, max-age=86400" : "no-cache",
    };
    if (rel === "sw.js") headers["service-worker-allowed"] = "/";
    res.writeHead(200, headers);
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/healthz") {
    sendJson(res, 200, { ok: true, rooms: rooms.size, online: presenceCounts().online });
    return;
  }
  if (url.pathname === "/actions") {
    if (req.method !== "POST") { sendJson(res, 405, { error: "method not allowed" }); return; }
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      let payload;
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      } catch {
        sendJson(res, 400, { error: "invalid json" });
        return;
      }
      const handler = actions[payload.action];
      if (!handler) { sendJson(res, 400, { error: `unknown action: ${payload.action}` }); return; }
      try {
        const data = handler(payload.args || {});
        sendJson(res, 200, { data });
      } catch (err) {
        console.error("action failed:", payload.action, err);
        sendJson(res, 500, { error: "server error" });
      }
    });
    return;
  }
  if (req.method === "GET" || req.method === "HEAD") {
    serveStatic(req, res, url.pathname);
    return;
  }
  res.writeHead(405); res.end("method not allowed");
});

loadData();
server.listen(PORT, HOST, () => {
  console.log(`card game online listening on http://${HOST}:${PORT}`);
});
