/* Mock Bloxd runtime for static/dynamic testing of src.js (no game client required). */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const BLOCKS = new Set(
  fs.readFileSync(path.join(__dirname, "block-names.txt"), "utf8")
    .split("\n")
    .map(s => s.replace(/ \[[A-Z,TBHO,]+\]$/, "").trim())
    .filter(s => s && s[0] !== "#")
);
BLOCKS.add("Air");

function makeApi(opts) {
  opts = opts || {};
  const blocks = new Map();                 // "x,y,z" -> block name
  const unloaded = new Set();               // "cx,cz" chunks
  const playerDb = new Map(), lobbyDb = new Map();
  const curs = new Map();                   // id -> Map(cur -> amount)
  const positions = new Map(), names = new Map(), health = new Map();
  const clientOpts = new Map();             // id -> obj
  const sent = [], broadcast = [], logs = [];
  const shopItems = new Set();
  let meshCount = 0, meshSeq = 1, setBlockCalls = 0, invalidBlockSets = 0;
  const meshLimit = opts.meshLimit || 400;
  const failSetBlock = opts.failSetBlock || null;   // (x,y,z,name) => true to force throw

  const api = {
    /* blocks */
    setBlock(x, y, z, name) {
      setBlockCalls++;
      if (failSetBlock && failSetBlock(x, y, z, name)) throw new Error("setBlock exploded");
      if (!BLOCKS.has(name)) { invalidBlockSets++; throw new Error("unknown block name: " + name) }
      blocks.set(x + "," + y + "," + z, name);
    },
    getBlock(x, y, z) {
      const cx = Math.floor(x / 16), cz = Math.floor(z / 16);
      if (unloaded.has(cx + "," + cz)) return "Unloaded";
      return blocks.get(x + "," + y + "," + z) || "Air";
    },
    /* players */
    getPlayerIds: () => [...positions.keys()],
    getEntityName: id => names.get(id) || "",
    getPosition: id => { if (!positions.has(id)) throw new Error("no such entity"); return positions.get(id).slice() },
    setPosition(id, x, y, z) { if (!positions.has(id)) throw new Error("no such entity"); positions.set(id, [x, y, z]) },
    setVelocity() {},
    getHealth: id => health.has(id) ? health.get(id) : 100,
    setHealth(id, h) { health.set(id, h) },
    playerIsLoggedIn: id => positions.has(id),
    sendMessage(id, t, s) { sent.push([id, String(t)]) },
    broadcastMessage(t, s) { broadcast.push(String(t)) },
    sendFlyingMiddleMessage(id, t) { sent.push([id, "fly:" + String(t)]) },
    sendTopRightHelper(id, icon, t) { sent.push([id, "hud:" + String(t)]) },
    playParticleEffect() {},
    giveItem() { return 1 },
    /* client options */
    setClientOption(id, k, v) { const o = clientOpts.get(id) || {}; o[k] = v; clientOpts.set(id, o) },
    setClientOptions(id, o2) { const o = clientOpts.get(id) || {}; Object.assign(o, o2); clientOpts.set(id, o) },
    /* currency (Bloxd semantics: setCurrency DEFINES and resets; get returns null when undefined) */
    setCurrency(id, cur, info) {
      if (!info || typeof info.amount !== "number" || !info.icon) throw new Error("setCurrency requires amount and icon");
      if (!curs.has(id)) curs.set(id, new Map());
      curs.get(id).set(cur, info.amount);
    },
    getCurrencyAmount(id, cur) { const m = curs.get(id); return m && m.has(cur) ? m.get(cur) : null },
    giveCurrencyAmount(id, cur, n) {
      const m = curs.get(id);
      if (!m || !m.has(cur)) throw new Error("currency must exist first");
      m.set(cur, m.get(cur) + n);
    },
    setCurrencyAmount(id, cur, n) {
      const m = curs.get(id);
      if (!m || !m.has(cur)) throw new Error("currency must exist first");
      m.set(cur, n);
    },
    /* dbs */
    getPlayerDbValue: (id, k) => playerDb.get(id + "|" + k),
    setPlayerDbValue(id, k, v) { playerDb.set(id + "|" + k, v) },
    getLobbyDbValue: k => lobbyDb.get(k),
    setLobbyDbValue(k, v) { lobbyDb.set(k, v) },
    /* shop */
    createShopItem(cat, key) { shopItems.add(cat + "|" + key) },
    openShop() {},
    /* meshes */
    attemptCreateMeshEntity(type, o2, name) {
      if (meshCount >= meshLimit) return null;
      meshCount++; return "mesh" + (meshSeq++);
    },
    deleteMeshEntity() { meshCount = Math.max(0, meshCount - 1) },
    updateMeshEntity() {},
    updateEntityNodeMeshAttachment() {},
    setTargetedPlayerSettingForEveryone() {},
    /* misc */
    log(t) { logs.push(String(t)) },
    setCallbackValueFallback() {},
    /* test helpers */
    _blocks: blocks, _unloaded: unloaded, _playerDb: playerDb, _lobbyDb: lobbyDb, _curs: curs,
    _positions: positions, _names: names, _clientOpts: clientOpts, _sent: sent, _broadcast: broadcast,
    _logs: logs, _shopItems: shopItems,
    _stats: () => ({ setBlockCalls, invalidBlockSets, meshCount }),
    _setChunk(x, z, isUnloaded) { const k = x + "," + z; if (isUnloaded) unloaded.add(k); else unloaded.delete(k) },
    _engineDeduct(id, cur, cost) {
      const m = curs.get(id);
      if (m && m.has(cur)) m.set(cur, m.get(cur) - cost);
    },
  };
  return api;
}

function loadGame(api) {
  const src = fs.readFileSync(path.join(__dirname, "..", "src.js"), "utf8");
  const ctx = vm.createContext({ api, console });
  vm.runInContext(src, ctx, { filename: "src.js" });
  return ctx;
}

module.exports = { makeApi, loadGame, vm };
