/* ==========================================================================
   CHRISTMAS BLOXD 3.0  -  World Code (single file)
   Admin: BoyzGamingClub
   Sections: 1 Config | 2 Helpers | 3 Player data | 4 Economy | 5 Progression
             6 Quests | 7 Achievements | 8 Leaderboards | 9 Sidebar | 10 Shop
   ========================================================================== */

/* ---------------- 1. CONFIG ---------------- */
const CFG = {
  ADMIN: "BoyzGamingClub",
  CUR: "snowflakes",
  START_SF: 50,
  SAVE_TICKS: 200,          // autosave / sidebar refresh interval
  WIN_SF: 20, WIN_XP: 30,   // base rewards per game win (first win of each game pays double Snowflakes)
  PRESENT_XP: 5,
  LUCKY_COST: 25, LUCKY_COOLDOWN: 60,
  /* Lucky Present tiers: [name, weight, snowflakes]. Expected value (22.5) is below the 25 price, so it cannot mint currency. */
  LUCKY: [["Common", 55, 8], ["Uncommon", 25, 16], ["Rare", 12, 36], ["Epic", 6, 90], ["Legendary", 2, 220]],
  XP_NEED: l => 80 + l * 40
};
const Y = -5000, L = 16, SP = 130, J = [], P = {}, ab = Math.abs;
const RW = "Red Wool", WW = "White Wool", GW = "Green Wool", BG = "Block of Gold", PL = "Pine Leaves", PG = "Pine Log",
      SN = "Snow", IC = "Ice", IB = "Ice Bricks", AR = "Air", LB = "Light Blue Wool";

/* ---------------- 2. HELPERS ---------------- */
const ERR = { n: 0, last: "", list: [], logs: 0 };
const errRec = (name, e) => {
  ERR.n++;
  const msg = name + ": " + (e && e.stack ? String(e.stack).slice(0, 400) : String(e));
  ERR.last = msg;
  ERR.list.push(msg); if (ERR.list.length > 8) ERR.list.shift();
  if (ERR.logs < 10) { ERR.logs++; try { api.log("[CB3] " + msg.slice(0, 180)) } catch (e2) {} }
};
const ty = f => { try { return f() } catch (e) { return undefined } };
const guard = (name, f) => (...a) => { try { return f(...a) } catch (e) { errRec(name, e) } };
const nm = id => ty(() => api.getEntityName(id)) || "A player";
const m = (id, t, c) => ty(() => api.sendMessage(id, t, { color: c || "gold" }));
const bc = (t, c) => ty(() => api.broadcastMessage(t, { color: c || "gold" }));
const hud = (id, t) => ty(() => api.sendTopRightHelper(id, "star", t, { color: "white", duration: 1.2 }));
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const near = (x, c, a, b, r) => ab(x - a) < r && ab(c - b) < r;
const isAdmin = id => nm(id) === CFG.ADMIN;
const give = (id, n, c) => { try { return api.giveItem(id, n, c) } catch (e) { errRec("giveItem:" + n, e) } };
const F = (a, b, c, d, e, f, n) => {                                             // queued fill (a..d, b..e, c..f)
  if (J.length > 120000) { if (!F.warn) { F.warn = 1; errRec("F", "block queue overflow, drop rejected") } return }
  J.push([a, b, c, d, e, f, n, a, b, c]);
};
const hb = (a, b, c, d, e, f, n) => { F(a, b, c, d, e, f, n); F(a + 1, b, c + 1, d - 1, e, f - 1, AR) }; // hollow box
let PB = 600; const BM = {};                                                      // PB = blocks per tick (adaptive), BM = block-name fallbacks found by the validator
const pump = () => {
  let k = PB;
  while (J.length && k-- > 0) {
    const j = J[0];
    if (typeof j == "function") { j(); J.shift(); continue }
    try { api.setBlock(j[7], j[8], j[9], BM[j[6]] || j[6]) } catch (e) {
      if (!BM[j[6]]) { BM[j[6]] = (typeof FALL != "undefined" && FALL[j[6]] && FALL[j[6]][0]) || SN; errRec("setBlock:" + j[6], e) }
    }
    if (++j[9] > j[5]) { j[9] = j[2]; if (++j[8] > j[4]) { j[8] = j[1]; if (++j[7] > j[3]) J.shift() } }
  }
};

/* ---------------- 3. PLAYER DATA (persistent via player DB) ---------------- */
const D = {};
const dflt = () => ({ lvl: 1, xp: 0, sf: CFG.START_SF, wins: 0, pres: 0, earned: 0, gw: {}, dn: {}, q: {}, ach: {}, pc: {}, fish: 0, deliv: 0, quests: 0, own: {}, eq: { head: "", arm: "" }, title: "", x2: 0, dl: 0, st: 0, sp: 0, lk: 0, sg: 0, sec: 0, pay: 0, pet: 0, fires: 0, jn: 0, owed: 0, spd: 0 });
const num = (v, lo, hi, def) => { const n = Math.floor(+v); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def };
const flagObj = (v, cap) => {
  const o = {};
  if (v && typeof v == "object" && !Array.isArray(v)) {
    let n = 0;
    for (const k in v) { if (n++ >= cap) break; if (typeof k == "string" && k.length <= 64 && (v[k] === 1 || v[k] === true)) o[k] = 1 }
  }
  return o;
};
const numObj = (v, cap) => {
  const o = {};
  if (v && typeof v == "object" && !Array.isArray(v)) {
    let n = 0;
    for (const k in v) {
      if (n++ >= cap) break;
      const kk = k.length <= 8 && /^\d+$/.test(k) ? +k : k, val = Math.floor(+v[k]);
      if (isFinite(val) && val > 0 && val < 1e7) o[kk] = val;
    }
  }
  return o;
};
const qObj = v => {
  const o = {};
  if (v && typeof v == "object" && !Array.isArray(v)) {
    let n = 0;
    for (const k in v) {
      if (n++ >= 200) break;
      const s = v[k];
      if (s && typeof s == "object" && !Array.isArray(s)) o[k] = { p: num(s.p, 0, 1e7, 0), done: s.done ? 1 : 0, per: num(s.per, 0, 1e9, 0) };
    }
  }
  return o;
};
/* validate every field: unknown/corrupt JSON can never overwrite live structures */
const loadD = id => {
  const d = dflt(), raw = ty(() => api.getPlayerDbValue(id, "cb3"));
  let p = null;
  if (raw) { try { p = typeof raw == "string" ? JSON.parse(raw) : raw } catch (e) { errRec("loadD:" + id, e) } }
  if (p && typeof p == "object" && !Array.isArray(p)) {
    d.lvl = num(p.lvl, 1, 100, 1); d.xp = num(p.xp, 0, 1000000, 0);
    d.wins = num(p.wins, 0, 1e7, 0); d.pres = num(p.pres, 0, 1e6, 0);
    d.earned = num(p.earned, 0, 1e9, 0); d.quests = num(p.quests, 0, 1e6, 0);
    d.fish = num(p.fish, 0, 1e6, 0); d.deliv = num(p.deliv, 0, 1e6, 0);
    d.sp = num(p.sp, 0, 1e6, 0); d.sg = num(p.sg, 0, 1e6, 0); d.sec = num(p.sec, 0, 1e6, 0);
    d.pay = num(p.pay, 0, 1e6, 0); d.fires = num(p.fires, 0, 1e6, 0); d.jn = num(p.jn, 0, 1, 0);
    d.st = num(p.st, 0, 100000, 0); d.lk = num(p.lk, 0, 1e6, 0);
    d.sf = typeof p.sf == "number" && isFinite(p.sf) && p.sf >= 0 ? Math.min(1e9, Math.floor(p.sf)) : CFG.START_SF;
    d.owed = num(p.owed, 0, 1e7, 0);
    d.dl = num(p.dl, 0, 1e9, 0); d.pet = p.pet ? 1 : 0;
    d.x2 = 0; d.spd = 0;                                          // time-based buffs never carry across sessions (T resets)
    d.title = typeof p.title == "string" ? p.title.slice(0, 40) : "";
    d.gw = numObj(p.gw, 200); d.dn = flagObj(p.dn, 200);
    d.pc = flagObj(p.pc, 500); d.ach = flagObj(p.ach, 500); d.own = flagObj(p.own, 500);
    d.q = qObj(p.q);
    const e = p.eq && typeof p.eq == "object" && !Array.isArray(p.eq) ? p.eq : {};
    d.eq = { head: typeof e.head == "string" && HEADS[e.head] ? e.head : "", arm: typeof e.arm == "string" && ARMS[e.arm] ? e.arm : "" };
  }
  return d;
};
const saveD = id => {
  const d = D[id]; if (!d) return;
  const a = ty(() => api.getCurrencyAmount(id, CFG.CUR));            // cache holds the real balance, not pending top-ups
  if (typeof a == "number") d.sf = a;
  d.owed = (typeof PEND != "undefined" && PEND[id]) || 0;
  ty(() => api.setPlayerDbValue(id, "cb3", JSON.stringify(d)));
};
const dirty = {}, sbd = {};
const touch = id => { dirty[id] = 1; sbd[id] = 1 };

/* ---------------- 4. ECONOMY (Snowflakes) ---------------- */
/* Bloxd rules (verified): getCurrencyAmount returns null for an undefined currency; setCurrency
   DEFINES a currency and RESETS its balance (never call it to update); giveCurrencyAmount may be
   negative. The player-DB mirror is only a cache/fallback - the live currency is the source of truth. */
const EV = { mult: 1, until: 0, name: "", key: "", last: 0 };                // active world event state
const PEND = {};                                                             // id -> credits the API has not accepted yet (retried, never dropped)
const readBal = id => { const v = ty(() => api.getCurrencyAmount(id, CFG.CUR)); return typeof v == "number" && isFinite(v) ? v : null };
const sfDefine = (id, amt) => {
  amt = Math.max(0, Math.floor(+amt) || 0);
  for (const ic of ["snowflake", "gift", "star"]) if (ty(() => { api.setCurrency(id, CFG.CUR, { amount: amt, icon: ic, persistent: true }); return 1 })) return 1;
  return 0;
};
const bal = id => { const a = readBal(id); return a !== null ? a + (PEND[id] || 0) : (D[id] ? D[id].sf : 0) };
const syncSF = id => { const d = D[id]; if (!d) return; const a = readBal(id); if (a !== null) d.sf = a + (PEND[id] || 0) };
/* creditSF: the ONLY way the script adds Snowflakes. Verified; on failure the amount is queued and retried. */
const creditSF = (id, n) => {
  n = Math.floor(n);
  if (!D[id] || !(n > 0)) return false;
  const before = readBal(id);
  if (before === null) {                                                    // currency not defined this session
    const cached = D[id].sf || 0;
    if (typeof api.setCurrency == "function" && sfDefine(id, cached + n)) { delete PEND[id]; syncSF(id); return true }
    if (typeof api.giveCurrencyAmount == "function") {                      // no read API: best effort, mirror stays authoritative
      try { api.giveCurrencyAmount(id, CFG.CUR, n); D[id].sf = cached + n; syncSF(id); return true } catch (e) {}
    }
    D[id].sf = cached + n;                                                  // no currency API at all: internal ledger
    return true;
  }
  let applied = 0;
  try { api.giveCurrencyAmount(id, CFG.CUR, n); const a = readBal(id); if (a !== null && a >= before + n) applied = 1 } catch (e) {}
  if (!applied) { try { api.setCurrencyAmount(id, CFG.CUR, before + n); const a = readBal(id); if (a !== null && a >= before + n) applied = 1 } catch (e) {} }
  if (applied) { syncSF(id); return true }
  PEND[id] = (PEND[id] || 0) + n;
  syncSF(id);
  errRec("creditSF", "credit of " + n + " for " + id + " failed - queued (" + PEND[id] + " pending)");
  return false;
};
const flushPend = id => {
  const p = PEND[id];
  if (!p) return;
  if (!D[id]) { delete PEND[id]; return }
  const before = readBal(id);
  if (before === null) { if (sfDefine(id, p)) { delete PEND[id]; syncSF(id) } return }
  let applied = 0;
  try { api.giveCurrencyAmount(id, CFG.CUR, p); const a = readBal(id); if (a !== null && a >= before + p) applied = 1 } catch (e) {}
  if (!applied) { try { api.setCurrencyAmount(id, CFG.CUR, before + p); const a = readBal(id); if (a !== null && a >= before + p) applied = 1 } catch (e) {} }
  if (applied) { delete PEND[id]; syncSF(id) }
};
/* setSF: absolute set with read-back verification. Returns success. */
const setSF = (id, n) => {
  n = Math.max(0, Math.floor(+n) || 0);
  if (!D[id]) return false;
  if (typeof api.setCurrencyAmount != "function") { D[id].sf = n; return true }
  try { api.setCurrencyAmount(id, CFG.CUR, n) } catch (e) { errRec("setSF", e); return false }
  const a = readBal(id);
  if (a === null) { D[id].sf = n; delete PEND[id]; return true }
  if (a !== n) { errRec("setSF", "verify failed: wanted " + n + " got " + a); syncSF(id); return false }
  delete PEND[id];                                                              // an absolute set is the new truth: pending top-ups are absorbed
  syncSF(id); return true;
};
/* earn(): integer, positive, event-multiplied, verified credit */
const earn = (id, n, why) => {
  n = Math.floor(+n); if (!D[id] || !(n > 0)) return 0;
  n = Math.floor(n * (EV.mult || 1));
  creditSF(id, n);
  D[id].earned += n; syncSF(id); touch(id);
  qp(id, "earn", n); lbSet("earned", id, D[id].earned);
  if (why) m(id, "+" + n + " Snowflakes (" + why + ")", "aqua");
  return n;
};

/* ---------------- 5. PROGRESSION ---------------- */
const RANKS = [[1, "New Elf"], [5, "Junior Elf"], [10, "Elf"], [15, "Senior Elf"], [20, "Reindeer Trainer"], [30, "Toy Maker"], [40, "Christmas Guardian"], [50, "North Pole Hero"], [100, "Christmas Legend"]];
const LVR = { 2: 25, 5: 50, 10: 100, 15: 150, 20: 250, 25: 400, 30: 500, 40: 800, 50: 1200, 75: 2000, 100: 5000 };
const LVT = { 15: "Special Elf", 50: "Master of Christmas", 100: "Christmas Legend" };
const rank = d => { let r = RANKS[0][1]; for (const [l, n] of RANKS) if (d.lvl >= l) r = n; return r };
const addXp = (id, n) => {
  const d = D[id]; if (!d || !(n > 0)) return;
  n *= (d.x2 > T ? 2 : 1) * (EV.xm || 1);
  d.xp += Math.floor(n);
  while (d.xp >= CFG.XP_NEED(d.lvl) && d.lvl < 100) {
    d.xp -= CFG.XP_NEED(d.lvl); d.lvl++;
    m(id, "LEVEL UP! You are now level " + d.lvl + " (" + rank(d) + ")", "yellow");
    if (LVR[d.lvl]) earn(id, LVR[d.lvl], "level " + d.lvl + " reward");
    if (LVT[d.lvl]) { d.title = LVT[d.lvl]; d.own["t:" + LVT[d.lvl]] = 1; m(id, "New title unlocked: " + d.title, "yellow") }
    lbSet("level", id, d.lvl);
  }
  touch(id); chkAch(id);
};

/* ---------------- 6. QUESTS ---------------- */
const QS = [
  { id: "d_win3", n: "Triple Winner", d: "Win 3 games", k: "win", t: 3, r: 30, p: "d" },
  { id: "d_pres5", n: "Gift Finder", d: "Collect 5 presents", k: "present", t: 5, r: 25, p: "d" },
  { id: "d_earn100", n: "Snowflake Saver", d: "Earn 100 Snowflakes", k: "earn", t: 100, r: 20, p: "d" },
  { id: "w_win15", n: "Weekly Champion", d: "Win 15 games", k: "win", t: 15, r: 150, p: "w" },
  { id: "w_pres30", n: "Present Hunter", d: "Collect 30 presents", k: "present", t: 30, r: 120, p: "w" },
  { id: "e_fish", n: "Angler", d: "Win Frozen Fishing", k: "win:15", t: 1, r: 40, p: "e" },
  { id: "e_deliv", n: "Postman", d: "Win Santa's Delivery", k: "win:23", t: 1, r: 40, p: "e" },
  { id: "s1", n: "Missing Santa I", d: "Win Missing Santa (find the clues)", k: "win:9", t: 1, r: 50, p: "s" },
  { id: "s2", n: "Missing Santa II", d: "Win Grinch's Hideout", k: "win:25", t: 1, r: 75, p: "s", req: "s1" },
  { id: "s3", n: "Missing Santa III", d: "Win Frozen Kingdom", k: "win:8", t: 1, r: 75, p: "s", req: "s2" },
  { id: "s4", n: "Restore Christmas", d: "Win Santa's Workshop", k: "win:6", t: 1, r: 200, p: "s", req: "s3" }
];
const dayN = () => Math.floor(Date.now() / 864e5);
const perKey = p => p == "d" ? dayN() : p == "w" ? Math.floor(dayN() / 7) : 0;
const qget = (d, q) => { let s = d.q[q.id]; if (!s || s.per !== perKey(q.p)) s = d.q[q.id] = { p: 0, done: 0, per: perKey(q.p) }; return s };
const qp = (id, k, n) => {
  const d = D[id]; if (!d) return;
  for (const q of QS) {
    if (q.k !== k) continue;
    if (q.req && !(d.q[q.req] && d.q[q.req].done)) continue;
    const s = qget(d, q); if (s.done) continue;
    s.p += n;
    if (s.p >= q.t) {                                    // completion is flagged BEFORE paying, so a reward can only be paid once
      s.done = 1; d.quests++; touch(id);
      m(id, "QUEST COMPLETE: " + q.n, "yellow");
      earn(id, q.r * (EV.qm || 1), "quest"); addXp(id, 15); lbSet("quests", id, d.quests);
    }
  }
};
const questText = id => {
  const d = D[id]; if (!d) return [];
  return QS.map(q => { const s = qget(d, q), lock = q.req && !(d.q[q.req] && d.q[q.req].done); return (s.done ? "[done] " : lock ? "[locked] " : "[" + Math.min(s.p, q.t) + "/" + q.t + "] ") + q.n + " - " + q.d + " (+" + q.r + ")" });
};

/* ---------------- 7. ACHIEVEMENTS ---------------- */
const nGames = d => Object.keys(d.gw).length;
const ACH = [
  ["first_win", "First Victory", d => d.wins >= 1, 20], ["wins10", "Ten Wins", d => d.wins >= 10, 60], ["wins50", "Fifty Wins", d => d.wins >= 50, 200],
  ["parkour", "Parkour Master", d => d.gw[0] >= 3, 50], ["racer", "Racing Legend", d => (d.gw[4] || 0) + (d.gw[20] || 0) >= 3, 50],
  ["spleef", "Spleef Survivor", d => d.gw[12] >= 1, 30], ["snowball", "Snowball Champion", d => d.gw[2] >= 1, 30], ["builder", "Build Battle Winner", d => d.gw[3] >= 1, 30],
  ["castle", "Ice Castle Explorer", d => d.gw[8] >= 1 || d.gw[24] >= 1, 40], ["sky", "Sky Island Explorer", d => d.gw[16] >= 1, 40], ["climb", "Mountain Climber", d => d.gw[28] >= 1, 40],
  ["firstp", "First Present", d => d.pres >= 1, 10], ["pres25", "Rare Collector", d => d.pres >= 25, 80], ["pc10", "Present Master", d => Object.keys(d.pc).length >= 10, 120],
  ["clue", "Find the First Clue", d => d.gw[9] >= 1, 30], ["grinch", "Discover the Grinch's Hideout", d => d.gw[25] >= 1, 40],
  ["santa", "Rescue Santa", d => d.q.s3 && d.q.s3.done, 80], ["restore", "Restore Christmas", d => d.q.s4 && d.q.s4.done, 200],
  ["lvl10", "Level 10", d => d.lvl >= 10, 50], ["lvl50", "Reach Level 50", d => d.lvl >= 50, 500],
  ["allgames", "Complete Every Available Minigame", d => nGames(d) >= 29, 1000], ["twelve", "12 Days Challenge", d => nGames(d) >= 12, 300]
];
const chkAch = id => {
  const d = D[id]; if (!d) return;
  for (const [aid, name, f, r] of ACH) if (!d.ach[aid] && ty(() => f(d))) {
    d.ach[aid] = 1; touch(id); m(id, "ACHIEVEMENT: " + name, "yellow"); earn(id, r, "achievement");
    lbSet("ach", id, Object.keys(d.ach).length);
  }
};

/* ---------------- 8. LEADERBOARDS (lobby DB; per-lobby, NOT global) ---------------- */
const LBD = {}, lbdDirty = {};
const lbLoad = s => {
  if (!LBD[s]) {
    const r = ty(() => api.getLobbyDbValue("lb_" + s));
    let a = [];
    try { a = r ? (typeof r == "string" ? JSON.parse(r) : r) : [] } catch (e) { errRec("lbLoad:" + s, e) }
    if (!Array.isArray(a)) a = [];
    LBD[s] = a.filter(e => Array.isArray(e) && typeof e[0] == "string" && e[0].length <= 32 && typeof e[1] == "number" && isFinite(e[1]));
  }
  return LBD[s];
};
const lbWrite = s => { lbdDirty[s] = 1 };                    // in-memory now, API write batched on the save tick
const lbFlush = () => {
  for (const s of Object.keys(lbdDirty)) {
    delete lbdDirty[s];
    ty(() => api.setLobbyDbValue("lb_" + s, JSON.stringify(lbLoad(s))));
  }
};
const lbSet = (s, id, v) => {
  const a = lbLoad(s), n = nm(id), i = a.findIndex(x => x[0] === n);
  if (i >= 0) a[i][1] = Math.max(a[i][1], v); else a.push([n, v]);
  a.sort((x, y) => y[1] - x[1]); if (a.length > 10) a.length = 10;
  lbWrite(s);
};
const lbBest = (s, id, v) => {                                  // lower-is-better (times)
  const a = lbLoad(s), n = nm(id), i = a.findIndex(x => x[0] === n);
  if (i >= 0) { if (v >= a[i][1]) return; a[i][1] = v } else a.push([n, v]);
  a.sort((x, y) => x[1] - y[1]); if (a.length > 10) a.length = 10;
  lbWrite(s);
};
const LBN = { level: "Highest level", earned: "Most Snowflakes earned", pres: "Most presents found", quests: "Most quests", wins: "Most wins", ach: "Most achievements", deliv: "Most deliveries", parkour: "Best parkour times (s)", race: "Best race times (s)", surv: "Most survival wins" };

/* ---------------- 9. SIDEBAR ---------------- */
/* Uses the documented "RightInfoText" client option (string or styled array). If it throws, falls back to plain text, then to a helper message. */
let sbBroken = 0;
const xmasDays = () => { const n = Date.now(), y = new Date(n).getUTCFullYear(); let t = Date.UTC(y, 11, 25); if (n > t + 864e5) t = Date.UTC(y + 1, 11, 25); return Math.max(0, Math.ceil((t - n) / 864e5)) };
const sidebar = id => {
  const d = D[id]; if (!d) return;
  const S = (str, color, size, bold) => ({ str, style: { color, fontSize: size || "14px", fontWeight: bold ? "bold" : "normal" } });
  const arr = [S("CHRISTMAS BLOXD\n", "gold", "22px", 1), S("WINTER KINGDOM\n", "lightblue", "13px"), S("\n", "white"),
    S("Player: " + nm(id) + "\n", "white"), S("Rank: " + rank(d) + (d.title ? " [" + d.title + "]" : "") + "\n", "yellow"), S("Level: " + d.lvl + "   XP " + d.xp + "/" + CFG.XP_NEED(d.lvl) + "\n", "white"), S("\n", "white"),
    S("Snowflakes: " + bal(id) + "\n", "aqua", "16px", 1), S("Presents: " + Object.keys(d.pc).length + "/" + PRES.length + "\n", "lightgreen"), S("Quests: " + d.quests + "   Wins: " + d.wins + "\n", "white"),
    S("Christmas in " + xmasDays() + " days\n", "tomato"), S("Event: " + (EV.name || "none"), "orange")];
  if (!sbBroken) { try { api.setClientOption(id, "RightInfoText", arr); return } catch (e) { try { api.setClientOption(id, "RightInfoText", arr.map(x => x.str).join("")); return } catch (e2) { sbBroken = 1 } } }
  hud(id, "Lv" + d.lvl + " | " + bal(id) + " Snowflakes | Wins " + d.wins);
};

/* ==========================================================================
   PRESENT COLLECTION REGISTRY  (per-player progress; the blocks stay visible for everyone)
   [id, rarity, zone, x, dy, z]   zone 30 = hub (absolute x,z); other zones = offset from the arena origin
   ========================================================================== */
const RAR = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythical"];
const RBLK = ["Red Neon", "Green Neon", "Cyan Neon", "Yellow Neon", BG, "Block of Diamond"];
const RSF = [5, 10, 25, 60, 150, 400], RXP = [5, 8, 15, 30, 60, 100];
const PRES = [
  ["h01", 0, 30, -7, 1, -2], ["h02", 0, 30, 7, 1, 6], ["h03", 0, 30, -30, 1, -28], ["h04", 0, 30, 30, 1, 28], ["h05", 0, 30, 24, 1, -40],
  ["h06", 1, 30, 0, 1, 45], ["h07", 1, 30, -20, 1, 50], ["h08", 1, 30, 50, 1, 0], ["h09", 1, 30, -44, 1, 30],
  ["h10", 2, 30, -56, 1, 12], ["h11", 2, 30, 62, 1, -24], ["h12", 2, 30, 0, 13, -60],
  ["h13", 3, 30, -58, 1, -4], ["h14", 3, 30, 0, 7, -52],
  ["k01", 2, 8, 0, 1, -8], ["k02", 3, 8, 2, 1, 1],
  ["c01", 3, 24, 11, 1, 11], ["c02", 4, 24, 0, 1, -1],
  ["g01", 1, 25, -24, 1, -24],
  ["s01", 5, 30, 0, -7, -58]                       /* secret room beneath the headquarters */
];
const ppos = p => p[2] == 30 ? [p[3], Y + p[4], p[5]] : [Z[p[2]].ox + p[3], Y + p[4], Z[p[2]].oz + p[5]];
const placePres = zi => PRES.forEach(p => { if (p[2] == zi) { const q = ppos(p); F(q[0], q[1], q[2], q[0], q[1], q[2], RBLK[p[1]]) } });
const presCheck = (id, zi, x, y, c) => {
  const d = D[id]; if (!d) return;
  for (const p of PRES) {
    if (p[2] != zi || d.pc[p[0]]) continue;
    const q = ppos(p);
    if (near(x, c, q[0] + .5, q[2] + .5, 1.6) && ab(y - q[1] - .5) < 2.4) {
      d.pc[p[0]] = 1; d.pres++; touch(id);
      m(id, RAR[p[1]] + " present found! (" + Object.keys(d.pc).length + "/" + PRES.length + ")", "yellow");
      earn(id, RSF[p[1]], "present"); addXp(id, RXP[p[1]]); qp(id, "present", 1); qp(id, "pres:" + p[0], 1); lbSet("pres", id, d.pres); chkAch(id);
      if (p[1] >= 4) { bc(nm(id) + " found a " + RAR[p[1]] + " present!"); fw(id, "yellowFirecrackerLarge") }
    }
  }
};
const bookText = id => {
  const d = D[id], out = [];
  for (let r = 0; r < 6; r++) { const all = PRES.filter(p => p[1] == r), got = all.filter(p => d.pc[p[0]]).length; if (all.length) out.push(RAR[r] + ": " + got + "/" + all.length) }
  out.push("Total: " + Object.keys(d.pc).length + "/" + PRES.length + " (" + Math.floor(100 * Object.keys(d.pc).length / PRES.length) + "%)");
  return out;
};

/* ==========================================================================
   WORLD CONSTRUCTION
   ========================================================================== */
const tree = (x, z, b) => { b = b || Y; for (let k = 0; k < 4; k++) { const r = k < 2 ? 2 : 1; F(x - r, b + 3 + k, z - r, x + r, b + 3 + k, z + r, PL) } F(x, b + 7, z, x, b + 7, z, PL); F(x, b + 1, z, x, b + 3, z, PG) };
const roof = (x1, z1, x2, z2, y, n, col) => { for (let k = 0; k < n; k++) if (x1 + k <= x2 - k && z1 + k <= z2 - k) F(x1 + k, y + k, z1 + k, x2 - k, y + k, z2 - k, col) };
const arena = (z, w) => { const { ox, oz } = z; F(ox - w, Y, oz - w, ox + w, Y, oz + w, SN); hb(ox - w, Y + 1, oz - w, ox + w, Y + 3, oz + w, IC) };
const deco = (z, r, w, nt, nc) => {
  z.cb = [];
  for (let k = 0; k < nt; k++) tree(z.ox + (r() * 2 * w - w | 0), z.oz + (r() * 2 * w - w | 0));
  for (let k = 0; k < nc; k++) { const a = z.ox + (r() * 2 * w - w | 0), c = z.oz + (r() * 2 * w - w | 0); F(a, Y + 1, c, a + 2, Y + 3, c + 2, k % 2 ? RW : GW); F(a - 1, Y + 4, c - 1, a + 3, Y + 4, c + 3, WW); z.cb.push([a, c]) }
};

/* shop buildings: id, category, colour */
const SHOPS = [["Collectibles Shop", "Collectibles", RW], ["Cosmetics Shop", "Cosmetics", "Purple Wool"], ["Special Items Shop", "Special Items", GW],
               ["Lucky Presents Shop", "Lucky Presents", BG], ["Factory Supplies", "Factory Supplies", LB], ["Limited-Time Shop", "Limited-Time", "Pink Wool"]];
const SHOPPOS = [[40, -11], [51, -11], [62, -11], [40, 11], [51, 11], [62, 11]];

const hub = () => {
  /* ground, roads, fence */
  F(-70, Y, -70, 70, Y, 70, SN); F(-1, Y, -70, 1, Y, 70, IB); F(-70, Y, -1, 70, Y, 1, IB);
  [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => F(69 * a - (b ? 69 : 0), Y + 1, 69 * b - (a ? 69 : 0), 69 * a + (b ? 69 : 0), Y + 1, 69 * b + (a ? 69 : 0), "Pine Fence"));
  /* Grand Christmas Plaza: checker ring, giant tree, ornaments, gifts, lamps */
  F(-10, Y, -10, 10, Y, 10, RW); F(-9, Y, -9, 9, Y, 9, WW);
  for (let k = 0; k < 8; k++) F(-7 + k, Y + 4 + k, -7 + k, 7 - k, Y + 4 + k, 7 - k, PL);
  F(0, Y + 1, 0, 0, Y + 11, 0, PG); F(0, Y + 12, 0, 0, Y + 12, 0, BG);
  for (let k = 0; k < 7; k++) { const r = 7 - k; [[-r, -r], [r, -r], [-r, r], [r, r], [0, r], [0, -r], [r, 0], [-r, 0]].forEach(([a, b], i) => F(a, Y + 4 + k, b, a, Y + 4 + k, b, (k + i) % 3 == 0 ? BG : (k + i) % 3 == 1 ? RW : LB)) }
  giftPiles();
  [[12, 3], [12, -3], [-12, 3], [-12, -3], [3, 12], [-3, 12], [3, -12], [-3, -12]].forEach(([a, b], i) => candyLamp(a, b, i % 2 ? 1 : -1));
  /* event stage (south-west of plaza) */
  stage();
  /* four corner cabins around the plaza */
  [[13, 13], [-13, 13], [13, -13], [-13, -13]].forEach(([x, c]) => cabin(x, c));
  [[19, 6], [-19, -6], [6, -19], [-6, 19]].forEach(([x, c]) => snowman(x, c));

  /* ---- Christmas Headquarters (north): 3 floors + basement secret, stairs, windows ---- */
  hb(-14, Y + 1, -66, 14, Y + 17, -50, IB);
  roof(-14, -66, 14, -50, Y + 18, 9, RW); F(0, Y + 27, -58, 0, Y + 30, -58, BG);
  F(-13, Y + 6, -65, 13, Y + 6, -51, IB); F(-13, Y + 12, -65, 13, Y + 12, -51, IB);
  F(10, Y + 6, -57, 12, Y + 6, -51, AR); F(-12, Y + 12, -57, -10, Y + 12, -51, AR);
  for (let k = 0; k < 6; k++) { F(10, Y + 1, -52 - k, 12, Y + 1 + k, -52 - k, IB); F(-12, Y + 7, -52 - k, -10, Y + 7 + k, -52 - k, IB) }
  F(-2, Y + 1, -50, 2, Y + 4, -50, AR);                                                  // main entrance (south face)
  [-10, -5, 5, 10].forEach(x => [3, 9, 15].forEach(h => F(x, Y + h, -66, x + 1, Y + h + 1, -66, IC)));
  F(-2, Y, -60, 2, Y, -51, RW);                                                           // reception carpet
  F(-13, Y + 6, -65, -7, Y + 6, -61, RW); F(7, Y + 6, -65, 13, Y + 6, -61, GW);           // leaderboard hall / gallery floors
  hb(-6, Y + 13, -64, 6, Y + 16, -56, BG);                                                // sealed admin room (admin-only teleport)
  F(13, Y, -52, 13, Y, -52, BG);                                                          // hidden mechanism tile -> secret basement
  F(-5, Y - 9, -62, 5, Y - 3, -54, IB); F(-4, Y - 8, -61, 4, Y - 4, -55, AR); F(-1, Y - 8, -58, 1, Y - 8, -58, RW);
  F(0, Y - 7, -58, 0, Y - 7, -58, RBLK[5]);

  /* ---- Marketplace (east): six shops ---- */
  SHOPS.forEach((s, i) => {
    const [x, c] = SHOPPOS[i], d = c < 0 ? c + 3 : c - 3;
    hb(x - 3, Y + 1, c - 3, x + 3, Y + 4, c + 3, s[2]); roof(x - 4, c - 4, x + 4, c + 4, Y + 5, 4, i % 2 ? RW : GW); F(x - 1, Y + 1, d, x, Y + 2, d, AR); shopDecor(i, x, c);
  });
  stalls();
  /* ---- Santa's Mansion (west) ---- */
  hb(-68, Y + 1, -9, -46, Y + 11, 9, WW); F(-68, Y + 6, -9, -46, Y + 6, 9, RW); roof(-68, -9, -46, 9, Y + 12, 10, RW); F(-46, Y + 1, -2, -46, Y + 4, 2, AR);
  F(-60, Y + 12, -2, -60, Y + 17, -2, IB); hb(-68, Y + 1, 12, -52, Y + 4, 20, "Pine Wood Planks"); F(-52, Y + 1, 14, -52, Y + 3, 17, AR);     // reindeer stable
  /* ---- Toy Factory (south) ---- */
  hb(-14, Y + 1, 52, 14, Y + 9, 66, IB); F(-14, Y + 10, 52, 14, Y + 10, 66, RW); F(-8, Y + 11, 56, -8, Y + 18, 56, IB); F(8, Y + 11, 56, 8, Y + 18, 56, IB); F(-1, Y + 1, 52, 1, Y + 4, 52, AR);
  F(-12, Y, 59, 12, Y, 59, LB); F(-12, Y + 2, 57, -9, Y + 3, 61, GW); F(9, Y + 2, 57, 12, Y + 3, 61, RW);
  hqDecor(); mansionDecor(); factoryDecor();
  /* ---- Portals: 30 portal arches in a ring (the Minigame District) ---- */
  for (let i = 0; i < 30; i++) portal(i);
  /* forest in the four corners */
  const r = rng(77);
  for (let k = 0; k < 60; k++) { const e = (r() < .5 ? -1 : 1) * (42 + (r() * 24 | 0)), o = (r() < .5 ? -1 : 1) * (36 + (r() * 30 | 0)); r() < .5 ? tree(e, o) : tree(o, e) }
  hub2();
  placePres(30);
  J.push(() => Z[30].ok = 1);
};

const castle = z => {
  const { ox, oz } = z, R = 14;
  [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => F(ox + R * a - (b ? R : 0), Y + 1, oz + R * b - (a ? R : 0), ox + R * a + (b ? R : 0), Y + 8, oz + R * b + (a ? R : 0), IB));
  for (let i = -R; i <= R; i += 2) { F(ox + i, Y + 9, oz - R, ox + i, Y + 9, oz - R, IB); F(ox + i, Y + 9, oz + R, ox + i, Y + 9, oz + R, IB); F(ox - R, Y + 9, oz + i, ox - R, Y + 9, oz + i, IB); F(ox + R, Y + 9, oz + i, ox + R, Y + 9, oz + i, IB) }
  F(ox - 2, Y + 1, oz - R, ox + 2, Y + 5, oz - R, AR);                                      // gatehouse opening
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
    const x = ox + R * a, c = oz + R * b; hb(x - 2, Y + 1, c - 2, x + 2, Y + 13, c + 2, IB);
    for (let k = 0; k < 3; k++) F(x - 2 + k, Y + 14 + k, c - 2 + k, x + 2 - k, Y + 14 + k, c + 2 - k, RW);
    F(x, Y + 17, c, x, Y + 18, c, BG); F(x, Y + 9, c - 2 * b, x, Y + 10, c - 2 * b, IC);
  });
  hb(ox - 5, Y + 1, oz - 4, ox + 5, Y + 14, oz + 4, IB); F(ox, Y + 1, oz - 4, ox + 1, Y + 3, oz - 4, AR);
  F(ox - 5, Y + 3, oz, ox - 5, Y + 4, oz, IC); F(ox + 5, Y + 3, oz, ox + 5, Y + 4, oz, IC);
  for (let k = 0; k < 5; k++) F(ox - 5 + k, Y + 15 + k, oz - 4 + k, ox + 5 - k, Y + 15 + k, oz + 4 - k, RW);
  F(ox, Y + 20, oz, ox, Y + 22, oz, BG); F(ox, Y, oz - 3, ox + 1, Y, oz + 3, RW); F(ox, Y + 1, oz + 3, ox + 1, Y + 2, oz + 3, BG);   // carpet + throne
};

/* ==========================================================================
   THE 30 GAMES  (zone table, portal ring, engines)
   Engines: R race/parkour | M maze | C collect | Q clue chain | S survive | D defend | F fish | T tycoon | B build | P arena
   ========================================================================== */
const G=[
["Santa's Parkour","R",0,"Race to the tree, grab gifts"],
["North Pole Hide & Seek","C",2,"Find the hidden elves"],
["Snowball Showdown","P",1,"Hit rivals, 8 hits wins"],
["Build Battle","B",0,"Build something festive, 2 min","Snow,Red Wool,Green Wool,White Wool,Pine Log,Pine Leaves,Block of Gold"],
["Frozen Raceway","R",1,"Slide across the ice track"],
["North Pole Survival","S",0,"Stand on red pads to stay warm, 90s"],
["Santa's Workshop","Q",0,"Make and deliver toys","Gather wood|Craft toys|Wrap the gifts|Load the sleigh"],
["Present Hunt","C",0,"Find the hidden gifts"],
["Frozen Kingdom","Q",1,"Explore the ice castle","Castle gate|Courtyard|West yard|Throne room"],
["Missing Santa","Q",0,"Follow the clues","Footprints|Candy cane trail|Torn red hat|Santa found"],
["Gingerbread Wars","B",1,"Build a gingerbread house","Brown Wool,White Wool,Red Wool,Green Wool,Block of Gold"],
["Lucky Presents","C",3,"Open mystery gifts, reach 10"],
["Christmas Spleef","P",0,"Dig the floor, survive 40s"],
["Snow Maze","M",0,"Escape the giant maze"],
["Protect the Tree","D",0,"Stomp out the fires for 80s"],
["Frozen Fishing","F",0,"Stand on holes to fish, 60"],
["Christmas Sky Islands","R",2,"Hop the floating islands"],
["North Pole Tycoon","T",0,"Stand on pads to buy upgrades"],
["Winter Resort","T",1,"Upgrade your resort"],
["Christmas Kingdom","Q",0,"Explore the festive world","Market|Great tree|Bell tower|Feast"],
["Reindeer Racing","R",3,"Race the winter track",0,1.5],
["Elf Academy","Q",0,"Finish elf training","Jump class|Speed class|Wrapping class|Graduation"],
["Christmas Escape Room","Q",0,"Solve the clues to escape","Red key|Green door|Gold lock|Escape"],
["Santa's Delivery","Q",0,"Deliver presents fast","House 1|House 2|House 3|House 4",1.4],
["Ice Castle Survival","S",1,"Survive in the castle, 90s"],
["Grinch's Hideout","C",1,"Find the stolen presents"],
["Village Simulator","B",2,"Build a Christmas village","Pine Log,Pine Leaves,Snow,Red Wool,White Wool,Ice Bricks"],
["Candy Cane Factory","T",2,"Make candy, upgrade"],
["Mountain Expedition","R",4,"Climb the mountain"],
["12 Days Challenge","X",0,"Win 12 different games"]];
const Z=G.map((g,i)=>({i,n:g[0],t:g[1],v:g[2],tip:g[3],c:g[4],sp:g[5]||1,ox:400+i%6*SP,oz:(i/6|0)*SP,ok:0,b:0,p:[],ps:[],hp:100,tk:0,f:[],sb:-1,cps:{},cb:[]}));
Z.push({i:30,n:"Hub",t:"H",v:0,tip:"",sp:1,ox:0,oz:0,ok:0,b:0,ps:[]});
const PX=[],PZ=[],CO=[10,40,120,350,1000],GN=[1,3,8,20,50];
for(let i=0;i<30;i++){PX.push(Math.round(25*Math.cos(i*Math.PI/15)));PZ.push(Math.round(25*Math.sin(i*Math.PI/15)))}
let T = 0;
const hy = (z, i) => z.ys ? z.ys[i] : z.v == 4 ? Y + 3 * i : z.v == 2 ? Y + [0, 1, 0, -1, 0, 1][i % 6] : Y;
const sp = z => z.t == "H" ? [0, Y + 2, 14] : z.t == "M" ? [z.ox + 4.5, Y + 2, z.oz + 4.5] : z.t == "R" ? [z.ox, hy(z, 0) + 2, z.oz] : [z.ox, Y + 2, z.oz];
const maze=z=>{const r=rng(z.i+9),T2=[],{ox,oz}=z;for(let i=0;i<21;i++)T2.push(Array(21).fill(1));T2[1][1]=0;const st=[[1,1]];
while(st.length){const[x,y]=st[st.length-1],d=[[2,0],[-2,0],[0,2],[0,-2]].filter(([a,b])=>x+a>0&&x+a<20&&y+b>0&&y+b<20&&T2[y+b][x+a]);
if(!d.length){st.pop();continue}const[a,b]=d[r()*d.length|0];T2[y+b/2][x+a/2]=0;T2[y+b][x+a]=0;st.push([x+a,y+b])}
F(ox,Y,oz,ox+62,Y,oz+62,SN);
for(let j=0;j<21;j++)for(let i=0;i<21;i++)if(T2[j][i])F(ox+i*3,Y+1,oz+j*3,ox+i*3+2,Y+3,oz+j*3+2,IC);
F(ox+57,Y,oz+57,ox+59,Y,oz+59,BG);if(z.i==8||z.i==24||z.i==25)placePres(z.i);
J.push(()=>z.ok=1)};
const SC=[r=>[1,3,5,7].map(a=>[a,r()*2|0,r()*5-2|0]),
r=>{const b=[];for(let a=0;a<9;a++)for(let d=-1;d<2;d++)b.push([a,0,d,IC]);b.push([3,1,r()*3-1|0,PG],[6,1,r()*3-1|0,PG]);return b},
r=>[[1,1,0],[3,1,r()*2|0],[5,2,0],[7,2,r()*2|0]],
r=>[...Array(9)].map((_,a)=>[a,0,0,a%2?RW:WW]).filter(b=>b[0]!=4),
r=>[[1,0,-2],[3,0,0],[5,0,2],[7,0,0]],
r=>{const b=[];for(let a=0;a<9;a++)for(let d=-1;d<2;d++)b.push([a,0,d]);[2,5,7].forEach(a=>b.push([a,1,-1],[a,1,0],[a,1,1]));return b},
r=>{const b=[];[1,5].forEach(a=>{const d=r()*3-1|0;b.push([a,0,d,RW],[a+1,0,d,GW],[a,0,d+1,GW],[a+1,0,d+1,RW])});b.push([8,0,0]);return b},
r=>[1,2,4,5,7,8].map(a=>[a,0,r()*5-2|0,IC])];
const seg=(z,i)=>{const{ox,oz,v}=z,x0=ox+i*12,y0=hy(z,i),k=i%4,M=v==1||v==3?IC:SN;
if(i==L){F(x0,y0,oz-4,x0+8,y0,oz+4,SN);tree(x0+5,oz,y0);F(x0+5,y0+8,oz,x0+5,y0+8,oz,BG);return}
if(i==0)F(ox-4,y0,oz-4,ox+4,y0,oz+4,SN);
if(v==1||v==3){const w=v==3?3:2,o=i*3%5-2;F(x0,y0,oz-w,x0+11,y0,oz+w,M);if(i%3==2)F(x0+4,y0,oz-w,x0+5,y0,oz+w,AR);F(x0+7,y0+1,oz+o,x0+7,y0+1,oz+o,PL)}
else if(v==2){F(x0,y0,oz-2,x0+5,y0,oz+2,k==3?RW:SN);F(x0+2,y0+1,oz,x0+2,y0+2,oz,PG);F(x0+8,y0,oz,x0+8,y0,oz,SN)}
else{const b=v==4?[[2,1,-1],[4,2,1],[6,2,-1]]:SC[z.ty[i]](rng(i*97+3));b.forEach(([a,d,e,n])=>F(x0+a,y0+d,oz+e,x0+a,y0+d,oz+e,n||SN));
if(!v&&i%2==0){const q=b[b.length>>1],a=x0+q[0],c=y0+q[1]+2,d=oz+q[2];z.p.push([a,c,d]);F(a,c,d,a,c,d,BG)}}
if(v!=2){const py=hy(z,i+1);F(x0+9,py,oz-1,x0+11,py,oz+1,k==3?RW:M)}
if(k==3)z.cps[i]=v==2?[x0+2,y0+3,oz]:[x0+10,hy(z,i+1)+2,oz]};
const vil=z=>{const{ox,oz,v}=z,o=[];
for(let j=0;j<6;j++){const x=ox-20+j%3*15,c=oz+(j<3?-18:8),d=c+(j<3?4:0);hb(x,Y+1,c,x+4,Y+3,c+4,j%2?RW:GW);F(x-1,Y+4,c-1,x+5,Y+4,c+5,WW);F(x+2,Y+5,c+2,x+2,Y+6,c+2,IB);F(x+1,Y+1,d,x+2,Y+2,d,AR);
o.push(v?[x+2,Y+1,j<3?c-2:c+6]:[x+2,Y+1,c+2])}
tree(ox,oz);[[-10,-4],[10,-4]].forEach(([a,b])=>{F(ox+a-1,Y+1,oz+b-1,ox+a+1,Y+1,oz+b+1,SN);F(ox+a,Y+2,oz+b,ox+a,Y+3,oz+b,SN);F(ox+a,Y+4,oz+b,ox+a,Y+4,oz+b,RW)});
for(let k=0;k<4;k++)F(ox-3+k,Y+1+k,oz+19+k,ox+3-k,Y+1+k,oz+25-k,SN);
(v?[[-10,-2],[10,-2]]:[[3,1],[-12,-2],[12,-2],[-23,3],[23,3]]).forEach(([a,b])=>o.push([ox+a,Y+1,oz+b]));if(!v)o.push([ox,Y+5,oz+22]);return o};
const spawnP=z=>{const{v,ox,oz}=z,r=rng(z.i*13+5);let pl=[];
if(v%2==0)pl=vil(z);else for(let k=0;k<(v==3?14:8);k++){let a,c;do{a=ox+(r()*46-23|0);c=oz+(r()*46-23|0)}while(z.cb.some(([p,q])=>ab(a-p-1)<4&&ab(c-q-1)<4));pl.push([a,Y+1,c])}
z.N=pl.length;pl.forEach(([a,b,c])=>{F(a,b,c,a,v==2?b+1:b,c,v==2?GW:BG);z.p.push([a,b,c])})};
const build=z=>{const{ox,oz,v,t}=z,r=rng(z.i*31+7);z.p=[];z.cps={};
if(t=="H")return hub();
if(t=="R"){if(!v){const q=rng(5);let pv=-1;z.ys=[Y];z.ty=[];for(let i=0;i<=L;i++){let a;do a=q()*8|0;while(a==pv);pv=a;z.ty.push(a);z.ys.push(z.ys[i]+(a==2?2:(q()*3|0)-1))}}
for(let i=0;i<4;i++)seg(z,i);z.sb=3;return J.push(()=>z.ok=1)}
if(t=="M")return maze(z);
const w=t=="P"&&!v?16:t=="F"?18:26;arena(z,w);
if(t=="C"){if(v==1)F(ox-w,Y+5,oz-w,ox+w,Y+5,oz+w,"Obsidian");if(v%2)deco(z,r,w-3,v==1?0:8,v==1?10:0);spawnP(z)}
if(t=="Q"){if(v)castle(z);else deco(z,r,w-3,10,0);z.w=[];for(let k=0;k<4;k++){const a=k*1.7+r()*.8,d=9+k*4,x=ox+(v?[0,10,-10,0][k]:Math.round(d*Math.cos(a))),c=oz+(v?[-22,8,8,1][k]:Math.round(d*Math.sin(a)));
marker(z,k,x,c);z.w.push([x,Y+1,c])}}
if(t=="S"){z.pd=[];if(v){castle(z);[[-9,-9],[9,-9],[-9,9],[9,9],[0,0]].forEach(([a,b])=>{F(ox+a-1,Y,oz+b-1,ox+a+1,Y,oz+b+1,RW);z.pd.push([ox+a,oz+b])})}
else{deco(z,r,w-3,12,0);for(let k=0;k<6;k++){const a=ox+(r()*38-19|0),c=oz+(r()*38-19|0);F(a-1,Y,c-1,a+1,Y,c+1,RW);z.pd.push([a,c])}}}
if(t=="D"){tree(ox,oz);F(ox-3,Y,oz-3,ox+3,Y,oz+3,WW)}
if(t=="F"){F(ox-w,Y,oz-w,ox+w,Y,oz+w,IC);z.h=[];for(let k=0;k<8;k++){const a=ox+Math.round(10*Math.cos(k*.785)),c=oz+Math.round(10*Math.sin(k*.785));F(a,Y,c,a+1,Y,c+1,LB);z.h.push([a,c])}}
if(t=="T"){z.pd=[];for(let k=0;k<5;k++){const a=ox-8+4*k;F(a-1,Y,oz-9,a+1,Y,oz-7,GW);z.pd.push([a,oz-8])}}
if(t=="B"){z.pl=bbPlots();z.pl.forEach(([a,b])=>{const x=ox+a,c=oz+b;F(x-6,Y,c-6,x+6,Y,c+6,WW);F(x-6,Y,c-6,x+6,Y,c-6,RW);F(x-6,Y,c+6,x+6,Y,c+6,RW);F(x-6,Y,c-6,x-6,Y,c+6,RW);F(x+6,Y,c-6,x+6,Y,c+6,RW)})}
if(t=="P"){if(v)for(let k=0;k<10;k++){const a=ox+(r()*40-20|0),c=oz+(r()*40-20|0);F(a,Y+1,c,a+4,Y+2,c,SN)}else F(ox-w,Y-1,oz-w,ox+w,Y-1,oz+w,SN)}
if(z.i==8||z.i==24||z.i==25)placePres(z.i);
J.push(()=>z.ok=1)};
const THEMES = ["Christmas Tree", "Gingerbread House", "Santa's Sleigh", "Snowman", "Christmas Village", "Ice Castle", "Reindeer", "Candy Cane Factory"];
const enter = (id, i) => {
  const s = P[id]; if (!s) return;
  if (i == 29) { m(id, "12 Days Challenge: win 12 different games! Done: " + Math.min(nGames(D[id]), 12) + "/12"); return }
  arrow(id, null); s.z = i; s.rd = 0; s.hw = 0; s.at = 0; s.bk = 0;
};
const ready = (id, s, z) => {
  s.rd = 1; s.t0 = T; s.pts = 0; s.wp = 0; s.coins = 0; s.tot = 0; s.rate = 1; s.up = []; s.hit = 0; s.g = {}; s.cp = sp(z);
  const boost = !!(D[id] && D[id].spd > T);
  s.spdOn = boost ? 1 : 0;
  ty(() => api.setClientOption(id, "speedMultiplier", z.sp * (boost ? 1.3 : 1)));
  if (z.t == "H") return m(id, "Welcome to CHRISTMAS BLOXD 3.0! Walk into a glowing portal, visit the shops, or type !help");
  qp(id, "play", 1);
  m(id, z.n + ": " + z.tip, "lightgreen");
  if (z.t == "B") {
    if (bbJoin(id, s, z)) return;                              // bounced (voting in progress / plots full)
    z.c.split(",").forEach(n => give(id, n, 64));
    s.t0 = z.rt0;
    const pl = z.pl[z.slot[id]]; tp(id, z.ox + pl[0], Y + 2, z.oz + pl[1]);
    m(id, "Theme: " + z.theme + ". Build inside your white plot (2 min). Then vote with !vote <player>.", "aqua");
  }
  if (z.t == "P" && z.v) give(id, "Snowball", 64);
  if (z.t == "P" && !z.v && splJoin(id, z)) return;           // Spleef: eliminated / late joiners are bounced
  if (z.t == "Q") m(id, "Step 1/4: " + z.c.split("|")[0], "aqua");
};
/* Build Battle: 9 non-overlapping plots, unique slot per player, clean round lifecycle.
   Returns 1 if the player was bounced out of the zone. */
const bbPlots = () => { const a = []; for (const x of [-14, 0, 14]) for (const c of [-14, 0, 14]) a.push([x, c]); return a };
const bbFreeSlot = z => {
  for (const k of Object.keys(z.slot)) { const o = P[k]; if (!o || o.z != z.i || !o.rd || o.bk) delete z.slot[k] }
  for (let i = 0; i < z.pl.length; i++) {
    let used = 0;
    for (const k in z.slot) if (z.slot[k] === i) { used = 1; break }
    if (!used) return i;
  }
  return -1;
};
const bbReset = z => {
  z.rt0 = T; z.votes = {}; z.slot = {}; z.done = 0;
  z.theme = THEMES[Math.random() * THEMES.length | 0];
  for (const k of Object.keys(P)) {                                  // keep players already inside the zone playing
    const o = P[k];
    if (o && o.z == z.i && o.rd && !o.bk) {
      o.t0 = z.rt0;
      if (z.slot[k] === undefined) { const i = bbFreeSlot(z); if (i >= 0) z.slot[k] = i }
    }
  }
};
const bbJoin = (id, s, z) => {
  if (!z.pl) z.pl = bbPlots();
  const e2 = z.rt0 ? T - z.rt0 : -1;
  if (!z.rt0 || e2 > 3300 || (e2 >= 2400 && z.done) || (!z.ps.length && e2 > 200)) bbReset(z);
  else if (e2 >= 2400) { m(id, "Voting is still open - try again in a moment.", "tomato"); enter(id, 30); return 1 }
  if (z.slot[id] === undefined) {
    const i = bbFreeSlot(z);
    if (i < 0) { m(id, "Build Battle is full (" + z.pl.length + " plots). Try again soon.", "tomato"); enter(id, 30); return 1 }
    z.slot[id] = i;
  }
  return 0;
};
/* Spleef: one zone round with eliminations. Returns 1 if bounced. */
const splJoin = (id, z) => {
  if (!z.spl) { z.spl = { t0: T, out: {}, p: {} }; F(z.ox - 16, Y - 1, z.oz - 16, z.ox + 16, Y - 1, z.oz + 16, SN) }
  const r = z.spl;
  if (r.out[id]) { m(id, "You were eliminated from this round.", "tomato"); enter(id, 30); return 1 }
  if (!r.p[id] && T - r.t0 > 300) { m(id, "A round is already in progress - try again soon.", "tomato"); enter(id, 30); return 1 }
  r.p[id] = 1;
  return 0;
};
const spleefManage = z => {
  const r = z.spl;
  if (!r) return;
  if (!z.ps.length) { z.spl = null; return }                                     // empty round: clean up
  if (T - r.t0 > 1000) { z.spl = null; return }                                  // hard safety: a round can never be stuck
  const stand = z.ps.filter(o => r.p[o] && !r.out[o]);
  if (Object.keys(r.out).length && stand.length <= 1) {                          // last survivor wins immediately
    if (stand.length == 1 && P[stand[0]] && P[stand[0]].rd && !P[stand[0]].bk) win(stand[0], P[stand[0]], z, "Last one standing!");
    z.spl = null;
  }
};
/* win(): guarded by s.bk so one completion can only ever pay once */
const win = (id, s, z, x) => {
  if (s.bk) return; s.bk = 80;
  const secs = (T - s.t0) / 20, d = D[id];
  fw(id, ["redFirecrackerLarge", "yellowFirecrackerLarge", "greenFirecrackerLarge"][T % 3]);
  bc(nm(id) + " won " + z.n + "! " + x + " (" + secs.toFixed(1) + "s)");
  if (!d) return;
  const first = !d.gw[z.i]; d.gw[z.i] = (d.gw[z.i] || 0) + 1; d.wins++; touch(id);
  earn(id, CFG.WIN_SF * (first ? 2 : 1) * (EV.wm || 1), "won " + z.n + (first ? " (first win bonus)" : ""));
  addXp(id, CFG.WIN_XP); qp(id, "win", 1); qp(id, "win:" + z.i, 1); lbSet("wins", id, d.wins);
  if (z.i == 0) lbBest("parkour", id, +secs.toFixed(1));
  if (z.i == 4 || z.i == 20) lbBest("race", id, +secs.toFixed(1));
  if (z.i == 5 || z.i == 24) lbSet("surv", id, (d.gw[5] || 0) + (d.gw[24] || 0));
  if (z.i == 23) { d.deliv++; lbSet("deliv", id, d.deliv) }
  if (z.i == 15) d.fish++;
  const n = Math.min(nGames(d), 12);
  m(id, "12 Days Challenge: " + n + "/12", "lightgreen");
  if (first && nGames(d) <= 12) earn(id, 20, "day " + nGames(d) + " of the 12 Days");
  if (nGames(d) >= 12 && !d.own["t:Twelfth Night"]) { d.own["t:Twelfth Night"] = 1; d.title = "Twelfth Night"; earn(id, 500, "12 Days Challenge complete"); bc(nm(id) + " finished the 12 DAYS CHALLENGE!") }
  chkAch(id);
};
const pick = (id, s, z, x, y, c) => {
  for (let k = z.p.length; k--;) {
    const [a, b, d] = z.p[k], q = z.i + "." + k;
    if (near(x, c, a + .5, d + .5, 1.5) && ab(y - b - .5) < 2.2) { if (s.g[q]) { if (!(T % 40)) m(id, "Already collected!", "tomato"); return } s.g[q] = 1; return 1 }
  }
};
const resetD = z => { z.f.forEach(([a, b]) => F(a, Y + 1, b, a, Y + 1, b, AR)); z.f = []; z.tk = 0; z.hp = 100 };
const tp = (id, x, y, c) => ty(() => api.setPosition(id, x, y, c));
/* Hide & Seek (2+ players in the zone): first player seeks, 15s head start, 105s round */
const hsAlive = (h, o) => o != h.sk && !h.tg[o] && !(h.late && h.late[o]);
const hsEnd = (z, h, msg) => {
  if (h.end) return;
  h.end = T;
  z.ps.forEach(o => { if (hsAlive(h, o) && P[o] && P[o].rd && !P[o].bk) win(o, P[o], z, msg) });
};
const hsStep = (id, s, z, x, y, c) => {
  let h = z.hs;
  if (h && h.end && T - h.end < 200) { if (!s.bk) s.bk = 60; return }
  if (h && !h.end && z.ps.length < 2) return;                   // round continues via hsManage; never start solo
  if (!h || h.end) {
    if (z.ps.length < 2) return;
    h = z.hs = { t0: T, sk: z.ps[0], tg: {}, late: {}, seen: {}, end: 0 };
    z.ps.forEach(o => { h.seen[o] = 1; m(o, o == h.sk ? "You are the SEEKER! Frozen for 15s, then find everyone." : "You are a HIDER! Hide for 105s. Stay away from " + nm(h.sk) + "!", "yellow") });
  }
  const e2 = T - h.t0;
  if (id == h.sk) {
    if (e2 < 300) { tp(id, z.ox, Y + 2, z.oz); return }
    for (const o of z.ps) { if (!hsAlive(h, o)) continue; const p = ty(() => api.getPosition(o)); if (p && near(x, c, p[0], p[2], 2.5) && ab(y - p[1]) < 3) { h.tg[o] = 1; m(o, "You were found!", "tomato"); bc(nm(o) + " was found by " + nm(id) + "!") } }
    if (!z.ps.some(o => o != id && hsAlive(h, o))) { h.end = T; win(id, s, z, "Found everyone!") }
  } else if (e2 > 2100 && !h.end) {
    hsEnd(z, h, "Survived as a hider!");
  }
};
/* runs every tick for the Hide & Seek zone: joiner bookkeeping, seeker disconnects, stale rounds */
const hsManage = z => {
  const h = z.hs;
  if (!h) return;
  if (!z.ps.length) { z.hs = null; return }
  if (h.end) { if (T - h.end > 260) z.hs = null; return }
  if (T - h.t0 > 2400) { hsEnd(z, h, "Time ran out - survived!"); return }
  h.seen = h.seen || {}; h.late = h.late || {};
  for (const o of z.ps) {
    if (h.seen[o]) continue;
    h.seen[o] = 1;
    if (o == h.sk) continue;
    if (T - h.t0 > 400) { h.late[o] = 1; m(o, "This round already started - you are sitting out.", "tomato") }
    else m(o, "Round in progress: you are a HIDER! Hide from " + nm(h.sk), "yellow");
  }
  if (z.ps.indexOf(h.sk) < 0) {                                    // seeker disconnected / left the zone
    const hiders = z.ps.filter(o => hsAlive(h, o));
    if (z.ps.length >= 2 && hiders.length) {
      h.sk = hiders[0];
      z.ps.forEach(o => m(o, nm(h.sk) + " is the new seeker!", "yellow"));
    } else if (hiders.length) {
      hsEnd(z, h, "Seeker left - survived!");
    } else {
      h.end = T;                                                   // nobody eligible left: end quietly
    }
  }
};
const step = (id, s) => {
  const z = Z[s.z], p = ty(() => api.getPosition(id)); if (!p) return; const [x, y, c] = p;
  if (!s.rd) {
    if (z.ok) {
      const q = sp(z), b = ty(() => api.getBlock(Math.floor(q[0]), q[1] - 2, Math.floor(q[2])));
      if ((b && b != AR && b != "Unloaded") || s.at > 2) { tp(id, q[0], q[1], q[2]); return ready(id, s, z) }
      z.ok = 0; z.b = 0; s.at++; s.hw = 0;
    }
    tp(id, z.ox, Y + 30, z.oz); ty(() => api.setVelocity(id, 0, 0, 0));
    if (s.hw % 20 == 0 && J.length) hud(id, "Building the world... " + J.length + " blocks left");
    if (!z.b && ++s.hw > 25) { if (!validateBlocks() && s.hw < 150) return; z.b = 1; build(z) }
    return;
  }
  if (s.bk) { if (--s.bk == 0) enter(id, 30); return }
  const el = T - s.t0;
  if (y > Y + 300 || y < Y - (z.t == "R" ? 999 : 60)) {
    if (z.t == "H") { const q = sp(z); return tp(id, q[0], q[1], q[2]) }
    if (z.t == "P" && !z.v && z.spl && z.spl.p[id]) z.spl.out[id] = 1;   // void death counts as eliminated
    return enter(id, 30);
  }
  if (el % 4 == 0) presCheck(id, z.i, x, y, c);
  if (z.t == "H") {
    grinchCheck(id, x, y, c);
    if (y < Y - 3 && near(x, c, -59.5, .5, 1.3) && T - (s.cd || 0) > 40) { s.cd = T; tp(id, -44, Y + 2, 0) }
    if (near(x, c, 13.5, -51.5, 1.3) && y < Y + 4 && T - (s.cd || 0) > 40) { s.cd = T; tp(id, 0, Y - 7, -61); m(id, "A hidden mechanism hums... you found the Secret Elf Room!", "yellow"); D[id].sec++; qp(id, "secret", 1); chkAch(id) }
    if (y < Y - 3 && near(x, c, 0, -61, 1.2) && T - (s.cd || 0) > 40) { s.cd = T; tp(id, 0, Y + 2, -48) }
    let nr = -1;
    for (let i = 0; i < 30; i++) {
      const dx = x - PX[i], dz = c - PZ[i]; if (dx * dx + dz * dz < 36) nr = i;
      if (ab(dx) < 2.4 && ab(dz) < 2.4 && y < Y + 4 && y > Y - 2) { if (i == 29) { if (T - (s.cd || 0) > 60) { s.cd = T; enter(id, 29) } } else enter(id, i); return }
    }
    if (nr != s.nr) { s.nr = nr; if (nr >= 0) ty(() => api.sendFlyingMiddleMessage(id, (nr + 1) + ". " + Z[nr].n + " - " + Z[nr].tip, 60, 3000)) }
    return;
  }
  if (ab(x - z.ox) > 260 || ab(c - z.oz) > 260) return enter(id, 30);
  if (z.t == "R") {
    const idx = Math.floor((x - z.ox) / 12); while (z.sb < idx + 3 && z.sb < L) seg(z, ++z.sb);
    const k = z.cps[idx]; if (k && near(x, c, k[0], k[2], 2.5) && y > k[1] - 3 && s.cp !== k) { s.cp = k; m(id, "Checkpoint!", "lightgreen") }
    if (y < s.cp[1] - 14) { tp(id, s.cp[0], s.cp[1], s.cp[2]); m(id, "Back to checkpoint", "tomato") }
    if (pick(id, s, z, x, y, c)) { s.pts++; m(id, "+1 present (" + s.pts + ")") }
    if (x > z.ox + L * 12 + 1 && y > hy(z, L) - 1) win(id, s, z, "Presents: " + s.pts);
  } else if (z.t == "M") { if (near(x, c, z.ox + 58, z.oz + 58, 3)) win(id, s, z, "Escaped!") }
  else if (z.t == "C" && z.v == 2 && (z.ps.length >= 2 || (z.hs && z.hs.end && T - z.hs.end < 200))) hsStep(id, s, z, x, y, c);
  else if (z.t == "C" && z.v != 2) {
    if (pick(id, s, z, x, y, c)) {
      let g = 1;
      if (z.v == 3) { const r = Math.random(); g = r < .2 ? -1 : r < .6 ? 1 : r < .9 ? 2 : 3; m(id, ["Coal! -1", "+1", "+2", "Jackpot +3"][g < 0 ? 0 : g]) }
      else m(id, "Found! (" + (s.pts + 1) + "/" + Math.ceil(z.N * .6) + ")");
      s.pts += g;
    }
    if (s.pts >= (z.v == 3 ? 10 : Math.ceil(z.N * .6))) win(id, s, z, "Found " + s.pts);
  } else if (z.t == "Q") {
    const w = z.w[s.wp], cl = z.c.split("|");
    if (w) {
      if (near(x, c, w[0] + .5, w[2] + .5, 2.5) && ab(y - w[1]) < 4) { s.wp++; if (s.wp >= 4) win(id, s, z, "Mission done"); else m(id, "Step " + (s.wp + 1) + "/4: " + cl[s.wp], "aqua") }
      else if (el % 20 == 0) { hud(id, cl[s.wp] + " " + Math.round(Math.hypot(x - w[0], c - w[2])) + "m"); arrow(id, [w[0] + .5, w[1], w[2] + .5]) }
    }
  } else if (z.t == "S") {
    if (el % 20 == 0) { const h = ty(() => api.getHealth(id)) || 100, wm = z.pd.some(([a, b]) => near(x, c, a, b, 2.5)); ty(() => api.setHealth(id, Math.min(100, h + (wm ? 4 : -3)))); hud(id, (wm ? "Warm " : "COLD ") + Math.max(0, 90 - el / 20 | 0) + "s") }
    if (el > 1800) win(id, s, z, "Survived!");
  } else if (z.t == "D") {
    for (let k = z.f.length; k--;) { const [a, b] = z.f[k]; if (near(x, c, a + .5, b + .5, 1.8)) { z.f.splice(k, 1); F(a, Y + 1, b, a, Y + 1, b, AR); m(id, "Fire out!", "aqua") } }
  } else if (z.t == "F") {
    if (z.h.find(([a, b]) => near(x, c, a + 1, b + 1, 2)) && el % 60 == 0) { const r = Math.random(), f = r < .6 ? [1, "Cod"] : r < .9 ? [3, "Salmon"] : r < .99 ? [10, "Golden Fish"] : [50, "Ice Whale"]; s.pts += f[0]; m(id, f[1] + " +" + f[0] + " (" + s.pts + "/60)") }
    if (s.pts >= 60) win(id, s, z, "Master angler");
  } else if (z.t == "T") {
    if (el % 20 == 0) { s.coins += s.rate; s.tot += s.rate }
    z.pd.forEach(([a, b], k) => {
      if (!s.up[k] && near(x, c, a, b, 2)) {
        if (s.coins >= CO[k]) { s.coins -= CO[k]; s.rate += GN[k]; s.up[k] = 1; F(a - 1, Y + 1, z.oz + 5, a + 1, Y + 2 + k, z.oz + 7, [RW, IB, k % 2 ? RW : WW][z.v]); m(id, "Upgrade " + (k + 1) + " +" + GN[k] + "/s", "lightgreen") }
        else if (el % 40 == 0) hud(id, "Need " + CO[k] + " coins");
      }
    });
    if (el % 100 == 0) hud(id, "Coins " + s.coins + " (+" + s.rate + "/s) " + s.tot + "/3000");
    if (s.tot >= 3000) win(id, s, z, "Tycoon!");
  } else if (z.t == "B") {
    const e2 = z.rt0 ? T - z.rt0 : -1, multi = z.ps.length > 1;
    if (e2 < 2400 && e2 % 100 == 0) hud(id, Math.max(0, 120 - e2 / 20 | 0) + "s left - " + z.theme);
    if (e2 == 2400 && multi) m(id, "VOTING! Walk around, then type !vote <player>: " + z.ps.map(nm).join(", "), "yellow");
    if (e2 >= 2400 + (multi ? 500 : 0)) {
      if (multi && !z.done) {                                          // tally once per round
        z.done = 1; const cnt = {}; let best = null;
        Object.values(z.votes).forEach(t => { if (P[t] && P[t].z == z.i && z.slot[t] !== undefined && P[t].rd && !P[t].bk) { cnt[t] = (cnt[t] || 0) + 1; if (!best || cnt[t] > cnt[best]) best = t } });
        if (best) { bc(nm(best) + " won the " + z.n + " vote with " + cnt[best] + " vote(s)! Theme: " + z.theme); earn(best, 40, "build vote winner"); addXp(best, 20) }
        else bc("No votes were cast in " + z.n + ".");
      }
      win(id, s, z, "Build finished");
    }
  }
  else if (z.t == "P") {
    if (z.v == 0) {
      const r = z.spl;
      if (y < Y - 3) { if (r && r.p[id]) r.out[id] = 1; m(id, "You fell!", "tomato"); enter(id, 30) }
      else if (r && r.p[id] && !r.out[id] && T - r.t0 > 800) win(id, s, z, "Last one standing!");
    }
    else { if (el % 600 == 599) give(id, "Snowball", 64); if (s.hit >= 8) win(id, s, z, "8 snowball hits!") }
  }
};

/* ==========================================================================
   SHOP  (real Bloxd Shop API: createShopItem / openShop / onPlayerBoughtShopItem; currency = Snowflakes)
   The engine deducts the currency; the script then delivers the item.
   Anti-exploit: one-time items refund on duplicate purchase, Lucky Presents have a cooldown and EV < price.
   ========================================================================== */
const LUCKY_CD = {};
const luckyRoll = id => {
  if (!D[id]) return;
  if (T - (LUCKY_CD[id] || -999) < CFG.LUCKY_COOLDOWN) { creditSF(id, CFG.LUCKY_COST); m(id, "Slow down! Lucky Presents have a short cooldown (refunded).", "tomato"); return }
  LUCKY_CD[id] = T; D[id].lk++; qp(id, "lucky", 1);
  let tot = 0; CFG.LUCKY.forEach(t => tot += t[1]);
  let r = Math.random() * tot, tier = CFG.LUCKY[0];
  for (const t of CFG.LUCKY) { if (r < t[1]) { tier = t; break } r -= t[1] }
  if (!creditSF(id, tier[2])) m(id, "Lucky Present: " + tier[0] + "! Your " + tier[2] + " Snowflakes are queued and will arrive shortly.", "aqua");
  else m(id, "Lucky Present: " + tier[0] + "! You got " + tier[2] + " Snowflakes", tier[0] == "Legendary" ? "yellow" : "aqua");
  if (tier[0] == "Legendary") bc(nm(id) + " opened a LEGENDARY Lucky Present!");
};
const HEADS = {
  hat: [{ width: .62, height: .4, depth: .62, diffuseColor: [200, 20, 20] }, [0, .55, 0]], halo: [{ width: .8, height: .06, depth: .8, emissiveColor: [255, 215, 0] }, [0, .95, 0]],
  crown: [{ width: .7, height: .3, depth: .7, emissiveColor: [255, 190, 0] }, [0, .6, 0]], elf: [{ width: .6, height: .5, depth: .6, diffuseColor: [20, 150, 40] }, [0, .6, 0]],
  cap: [{ width: .66, height: .3, depth: .66, diffuseColor: [245, 245, 255] }, [0, .55, 0]], antlers: [{ width: .95, height: .5, depth: .1, diffuseColor: [150, 100, 50] }, [0, .75, 0]]
};
const ARMS = { candy: [RW, .3], gift: [GW, .35], ornament: [BG, .3] };
const cosApply = id => {
  const d = D[id]; if (!d) return;
  const at = (n, t, o, off) => ty(() => api.updateEntityNodeMeshAttachment(id, n, t, o, off));
  const h = HEADS[d.eq.head]; if (h) at("HeadMesh", "Box", h[0], h[1]); else at("HeadMesh", null);
  const a = ARMS[d.eq.arm]; if (a) at("ArmRightMesh", "BloxdBlock", { blockName: a[0], size: a[1] }, [0, -.5, 0]); else at("ArmRightMesh", null);
};
/* [category, key, title, cost, image, description, deliver(id,d)->false to refuse, once?] */
const SHOP = [
  ["Collectibles", "tree", "Mini Christmas Tree", 20, "gift", "16 Pine Leaves + 4 Pine Log", id => { give(id, PL, 16); give(id, PG, 4) }],
  ["Collectibles", "cane", "Candy Cane Set", 15, "gift", "16 Red Wool + 16 White Wool", id => { give(id, RW, 16); give(id, WW, 16) }],
  ["Collectibles", "bell", "Golden Bell Pair", 40, "star", "2 Block of Gold", id => give(id, BG, 2)],
  ["Cosmetics", "hat", "Santa Hat (worn)", 100, "star", "A real red hat on your head", (id, d) => { d.own.hat = 1; d.eq.head = "hat"; cosApply(id) }, 1],
  ["Cosmetics", "halo", "Golden Halo (worn)", 200, "star", "A glowing halo", (id, d) => { d.own.halo = 1; d.eq.head = "halo"; cosApply(id) }, 1],
  ["Cosmetics", "candy", "Candy Cane Arm", 80, "star", "A red block on your arm", (id, d) => { d.own.candy = 1; d.eq.arm = "candy"; cosApply(id) }, 1],
  ["Cosmetics", "t_hunter", "Title: Snowflake Hunter", 150, "star", "Shown on your sidebar", (id, d) => { d.own["t:Snowflake Hunter"] = 1; d.title = "Snowflake Hunter" }, 1],
  ["Cosmetics", "t_helper", "Title: Santa's Helper", 300, "star", "Shown on your sidebar", (id, d) => { d.own["t:Santa's Helper"] = 1; d.title = "Santa's Helper" }, 1],
  ["Special Items", "speed", "Speed Boost (5 min)", 60, "star", "+30% speed in every game", (id, d) => { d.spd = T + 6000; if (P[id]) P[id].spdOn = 1; ty(() => api.setClientOption(id, "speedMultiplier", 1.3)) }],
  ["Special Items", "xp", "Double XP (10 min)", 80, "star", "2x XP from every source", (id, d) => { d.x2 = T + 12000 }],
  ["Lucky Presents", "lucky", "Lucky Present", CFG.LUCKY_COST, "gift", "Tiers: Common 55%, Uncommon 25%, Rare 12%, Epic 6%, Legendary 2%", id => luckyRoll(id)],
  ["Factory Supplies", "build", "Building Kit", 30, "gift", "32 Ice Bricks + 32 Snow", id => { give(id, IB, 32); give(id, SN, 32) }],
  ["Factory Supplies", "candy", "Candy Factory Kit", 30, "gift", "32 Red Wool + 32 White Wool", id => { give(id, RW, 32); give(id, WW, 32) }],
  ["Limited-Time", "crate", "Event Crate", 50, "gift", "3 Block of Gold + 3 Snowflake bonus", id => { give(id, BG, 3); ty(() => api.giveCurrencyAmount(id, CFG.CUR, 3)) }]
];
const shopInit = () => {
  if (typeof api.createShopItem != "function") return 0;
  let ok = 1;
  SHOP.forEach(s => { try { api.createShopItem(s[0], s[1], { image: s[4], cost: s[3], currency: CFG.CUR, customTitle: s[2], description: s[5], onBoughtMessage: "Purchased " + s[2] + "!" }) } catch (e) { ok = 0; errRec("createShopItem:" + s[1], e) } });
  return ok;
};
onPlayerBoughtShopItem = guard("bought", (id, cat, key) => {
  const d = D[id], s = SHOP.find(x => x[0] === cat && x[1] === key); if (!d || !s) return;
  const st = P[id];
  if (st) {                                                                        // same-tick duplicate callback = one purchase
    if (st.bT === T && st.bK === cat + "|" + key) return;
    st.bT = T; st.bK = cat + "|" + key;
  }
  if ((s[7] && d.own[s[1]]) || (s[7] && d.own["t:" + s[2].replace(/^Title: /, "")])) {   // duplicate one-time purchase: refund
    creditSF(id, s[3]); m(id, "You already own that - refunded " + s[3] + " Snowflakes.", "tomato"); syncSF(id); return;
  }
  let ok = 1;
  try { s[6](id, d) } catch (e) { ok = 0; errRec("shopDeliver:" + s[1], e) }
  if (!ok) {                                                                        // deliver failed: full refund, nothing partial
    creditSF(id, s[3]); syncSF(id); touch(id);
    m(id, "Purchase failed while delivering " + s[2] + " - " + s[3] + " Snowflakes refunded.", "tomato");
    return;
  }
  d.sp++; qp(id, "buy", 1); syncSF(id); touch(id); chkAch(id);
});

/* ==========================================================================
   NPCs (Person mesh entities, interactable)
   ========================================================================== */
const NPC = {}; let npcMade = 0;
const lbShow = (id, st) => {
  const keys = st ? [st] : ["level", "earned", "wins", "pres", "quests", "parkour", "race"];
  keys.forEach(k => { if (!LBN[k]) return; m(id, "== " + LBN[k] + " ==", "yellow"); const a = lbLoad(k); if (!a.length) m(id, "(no entries yet)", "white"); a.slice(0, 5).forEach((r, i) => m(id, (i + 1) + ". " + r[0] + " - " + r[1], "white")) });
};
const NPCDEF = [
  ["Quest Master", -6, 1, -55, id => { m(id, "== QUESTS ==", "yellow"); questText(id).forEach(t => m(id, t, "white")) }],
  ["Present Keeper", 6, 1, -55, id => { m(id, "== PRESENT BOOK ==", "yellow"); bookText(id).forEach(t => m(id, t, "white")); m(id, "Presents glow around the kingdom. Find them all!", "aqua") }],
  ["Information Desk", 0, 1, -55, id => { m(id, "Portals ring the plaza (the Minigame District). Shops are east, Santa's Mansion west, Toy Factory south, HQ north. Type !help.", "aqua") }],
  ["Leaderboard Keeper", 0, 7, -61, id => lbShow(id)],
  ["Santa Claus", -57, 1, 0, id => { m(id, "Ho ho ho! Someone has been stealing presents... Win Missing Santa, then the Grinch's Hideout, then Frozen Kingdom, then my Workshop to restore Christmas!", "yellow") }],
  ["Factory Foreman", 0, 1, 56, id => { m(id, "Toy Factory tips: Santa's Workshop (portal 7), Candy Cane Factory (28) and North Pole Tycoon (18) all pay Snowflakes.", "aqua") }]
].concat(SHOPS.map((s, i) => [s[0], SHOPPOS[i][0], 1, SHOPPOS[i][1], id => ty(() => api.openShop(id, false, s[1]))]));
const spawnNPCs = () => {
  if (npcMade || !Z[30].ok || ty(() => api.getBlock(0, Y, 14)) === "Unloaded") return;
  spawnLabels();
  NPCDEF.forEach(n => {
    const e = ty(() => api.attemptCreateMeshEntity("Person", { size: 1, pose: "standing", textures: { head: "trader_black" } }, n[0]));
    if (e === null || e === undefined) return;
    ty(() => api.setPosition(e, n[1] + .5, Y + n[2], n[3] + .5));
    ty(() => api.setTargetedPlayerSettingForEveryone(e, "canAttack", false)); ty(() => api.setTargetedPlayerSettingForEveryone(e, "interactable", true)); ty(() => api.setTargetedPlayerSettingForEveryone(e, "interactionPrompt", n[0]));
    NPC[e] = n;
  });
  npcMade = 1;
};
onPlayerAltAction = guard("alt", (id, x, y, z, block, target) => { const n = NPC[target], s = P[id]; if (n && s && T - (s.ncd || 0) > 10) { s.ncd = T; n[4](id) } });

/* ==========================================================================
   SANTA'S FLYING SLEIGH  (mesh entities; see limits in notes)
   Entity counts are tracked separately: Box / BloxdBlock / Person meshes, plus node attachments on Santa.
   ========================================================================== */
const SA = { on: 1, made: 0, comps: [], gifts: [], x: 0, y: Y + 45, z: 0, h: 0, sp: 0.9, f: 0, wp: [], dest: "", last: "", boxes: 0, blocks: 0, people: 0, att: 0, fail: 0, next: 0, retry: 0, tries: 0, dead: 0 };
const FV = [[1, 0], [0, 1], [-1, 0], [0, -1]], RV = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const mkMesh = (type, opts, off, name) => {
  const e = ty(() => api.attemptCreateMeshEntity(type, opts, name || ""));
  if (e === null || e === undefined) { SA.fail++; return null }
  SA.comps.push({ e, type, opts, off, swap: type == "Box" && opts.width != opts.depth, ph: Math.random() * 6 });
  if (type == "Box") SA.boxes++; else if (type == "BloxdBlock") SA.blocks++; else SA.people++;
  return e;
};
const box = (w, h, d, col, off, emi) => mkMesh("Box", emi ? { width: w, height: h, depth: d, emissiveColor: col } : { width: w, height: h, depth: d, diffuseColor: col }, off);
const GOLD = [255, 200, 40], RED = [190, 20, 25], WHT = [250, 250, 250], BRN = [110, 70, 40], TAN = [200, 170, 110];
const santaBuild = () => {
  if (SA.made || SA.dead || T < SA.retry) return;
  SA.made = 1; SA.tries++;
  const fails0 = SA.fail;
  /* sleigh (local +x = forward) */
  box(5, .5, 2.4, RED, [0, 0, 0]); box(5, .9, .3, RED, [0, .6, -1.1]); box(5, .9, .3, RED, [0, .6, 1.1]); box(.3, 1.7, 2.4, RED, [-2.5, .9, 0]);
  box(.6, 1.3, 2.4, RED, [2.6, .75, 0]); box(.5, 1, 1.6, RED, [3.1, 1.4, 0]); box(5.2, .15, .2, GOLD, [0, 1.12, -1.15]); box(5.2, .15, .2, GOLD, [0, 1.12, 1.15]);
  box(6.4, .2, .2, GOLD, [.2, -.55, -.8]); box(6.4, .2, .2, GOLD, [.2, -.55, .8]); box(.2, .5, .2, GOLD, [3.4, -.3, -.8]); box(.2, .5, .2, GOLD, [3.4, -.3, .8]);
  box(1.2, .35, 1.6, [240, 240, 240], [-1.1, .45, 0]); box(.8, .9, .8, BRN, [-2, .7, .9]);                          // seat + gift sack
  box(.25, .25, .25, GOLD, [2.9, 2.0, -.6], 1); box(.25, .25, .25, GOLD, [2.9, 2.0, .6], 1);                        // glowing lights / bells
  box(.5, .3, .25, WHT, [-1.0, 2.0, .15]);                                                                          // Santa's beard
  box(.3, .3, .3, WHT, [-1.0, 3.0, 0]);                                                                             // hat pom-pom
  ["Red Wool", "Green Wool", "Red Wool"].forEach((b, i) => mkMesh("BloxdBlock", { blockName: b, size: .75 }, [-1.8 + i * .7, .75, -.7]));
  /* Santa (Person mesh + attached node meshes) */
  const sp = mkMesh("Person", { size: .9, pose: "standing", textures: { head: "trader_black" } }, [-1, .35, 0], "Santa Claus");
  if (sp) {
    const at = (n, o, off) => { if (ty(() => { api.updateEntityNodeMeshAttachment(sp, n, "Box", o, off); return 1 })) SA.att++ };
    at("HeadMesh", { width: .6, height: .35, depth: .6, diffuseColor: RED }, [0, .5, 0]); at("TorsoNode", { width: .72, height: .95, depth: .42, diffuseColor: RED }, [0, 0, 0]);
    at("ArmRightMesh", { width: .3, height: .8, depth: .3, diffuseColor: RED }, [0, -.3, 0]); at("ArmLeftMesh", { width: .3, height: .8, depth: .3, diffuseColor: RED }, [0, -.3, 0]);
    at("LegRightMesh", { width: .3, height: .85, depth: .3, diffuseColor: [30, 30, 30] }, [0, -.3, 0]); at("LegLeftMesh", { width: .3, height: .85, depth: .3, diffuseColor: [30, 30, 30] }, [0, -.3, 0]);
  }
  /* eight reindeer in 4 rows of 2; Rudolph (first pair) has red noses */
  [[6.5, -1.4], [6.5, 1.4], [10, -1.4], [10, 1.4], [13.5, -1.4], [13.5, 1.4], [17, -1.4], [17, 1.4]].forEach(([bx, bz], i) => {
    box(1.7, .8, .8, BRN, [bx, .3, bz]); box(.6, .6, .6, BRN, [bx + 1.05, .85, bz]); box(.1, .8, .1, TAN, [bx + 1.0, 1.55, bz - .2]); box(.1, .8, .1, TAN, [bx + 1.0, 1.55, bz + .2]);
    box(.25, 1.0, 1.0, GOLD, [bx, .3, bz]); box(.3, .75, .75, [90, 55, 30], [bx + .55, -.45, bz]); box(.3, .75, .75, [90, 55, 30], [bx - .55, -.45, bz]);
    if (i < 2) box(.25, .25, .25, [255, 0, 0], [bx + 1.4, .85, bz], 1);
  });
  const failed = SA.fail - fails0;
  if (failed >= 12) {                                                          // too many mesh failures: no half-built sleigh
    SA.comps.forEach(c => ty(() => api.deleteMeshEntity(c.e)));
    SA.comps = []; SA.made = 0; SA.boxes = SA.blocks = SA.people = SA.att = 0; SA.fail = 0;
    if (SA.tries >= 3) { SA.dead = 1; errRec("santaBuild", "giving up after " + SA.tries + " attempts (" + failed + " meshes failed)") }
    else { SA.retry = T + 600; errRec("santaBuild", failed + " meshes failed - rebuilding in 30s") }
  }
};
const santaPlace = () => {
  const f = SA.f, F2 = FV[f], R2 = RV[f], sw = f % 2;
  if (sw != SA.sw) { SA.sw = sw; SA.comps.forEach(c => { if (c.swap) ty(() => api.updateMeshEntity(c.e, "Box", Object.assign({}, c.opts, { width: sw ? c.opts.depth : c.opts.width, depth: sw ? c.opts.width : c.opts.depth }))) }) }
  const bob = Math.sin(T * .1) * .15;
  SA.comps.forEach(c => {
    const o = c.off, rein = o[0] > 5 ? Math.sin(T * .25 + c.ph) * .2 : 0;
    ty(() => api.setPosition(c.e, SA.x + o[0] * F2[0] + o[2] * R2[0], SA.y + o[1] + bob + rein, SA.z + o[0] * F2[1] + o[2] * R2[1]));
  });
};
const DEST = () => [["the Christmas Capital", 0, 0, 0], ["the Grand Christmas Tree", 0, 0, 1], ["the Headquarters", 0, -58, 0], ["the Marketplace", 52, 0, 0], ["Santa's Mansion", -56, 0, 0], ["the Toy Factory", 0, 58, 0],
  ["the Frozen Kingdom", Z[8].ox, Z[8].oz, 1], ["the Ice Castle", Z[24].ox, Z[24].oz, 1], ["the Frozen Mountains", Z[28].ox, Z[28].oz, 0], ["the Winter Resort", Z[18].ox, Z[18].oz, 0], ["the Village", Z[7].ox, Z[7].oz, 0],
  ["the Sky Islands", Z[16].ox, Z[16].oz, 0], ["the Grinch's Hideout", Z[25].ox, Z[25].oz, 0], ["the Frozen Raceway", Z[4].ox + 100, Z[4].oz, 0], ["the Snow Maze", Z[13].ox, Z[13].oz, 0], ["the Event Grounds", -18, 14, 0]];
const santaPlan = () => {
  const ds = DEST().filter(d => d[0] != SA.last), d = ds[Math.random() * ds.length | 0];
  SA.last = SA.dest = d[0]; SA.sp = 0.6 + Math.random() * 0.9;                                  // slow scenic .6 ... fast 1.5 blocks/tick
  const alt = Y + 35 + Math.random() * 45; SA.wp = [];
  if (d[3]) for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4; SA.wp.push([d[1] + Math.cos(a) * 40, alt, d[2] + Math.sin(a) * 40]) }   // circle the landmark
  SA.wp.push([d[1] + (Math.random() * 30 - 15), alt, d[2] + (Math.random() * 30 - 15)]);
  if (Math.random() < .3) SA.wp.unshift([0, Y + 30 + Math.random() * 25, 0]);                   // sometimes sweep over the main plaza
  if (D && Object.keys(P).length) bc("Santa's sleigh has been spotted heading to " + d[0] + "!", "yellow");
};
const santaStep = () => {
  if (!SA.on) return;
  if (!SA.made) { if (SA.dead || T < SA.retry) return; if (Z[30].ok && ty(() => api.getBlock(0, Y, 0)) !== "Unloaded") { santaBuild(); SA.x = 0; SA.z = 0; SA.y = Y + 45 } else return }
  if (!SA.wp.length) santaPlan();
  const w = SA.wp[0], dx = w[0] - SA.x, dz = w[2] - SA.z, dist = Math.hypot(dx, dz), want = Math.atan2(dz, dx);
  let diff = want - SA.h; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
  SA.h += Math.max(-.05, Math.min(.05, diff));                                                  // smooth turning
  SA.x += Math.cos(SA.h) * SA.sp * 2; SA.z += Math.sin(SA.h) * SA.sp * 2;                      // called every 2 ticks
  SA.y += Math.max(-.3, Math.min(.3, w[1] - SA.y));
  SA.f = ((Math.round(SA.h / (Math.PI / 2)) % 4) + 4) % 4;
  if (dist < SA.sp * 6) SA.wp.shift();
  santaPlace();
  if (T > SA.next) { SA.next = T + 1800 + Math.random() * 2400; if (Object.keys(P).length) santaDrop(1, Math.random() < .08 ? 4 : null) }
  gifts();
};
/* gift drops: collected once per player, the gift stays visible to others (fair) */
const GREG = [["Capital", 0, 0], ["North Pole Village", -40, -20], ["the Marketplace", 50, 0], ["the Toy Factory", 0, 50], ["Santa's Mansion", -50, 0], ["the Headquarters", 0, -45]];
const santaDrop = (n, forceR) => {
  for (let i = 0; i < n; i++) {
    const g = GREG[Math.random() * GREG.length | 0], x = g[1] + (Math.random() * 24 - 12 | 0), z = g[2] + (Math.random() * 24 - 12 | 0);
    const rr = Math.random() * 100, r = forceR != null ? forceR : rr < 60 ? 0 : rr < 85 ? 1 : rr < 95 ? 2 : rr < 99 ? 3 : 4;
    const e = ty(() => api.attemptCreateMeshEntity("BloxdBlock", { blockName: RBLK[r], size: .8 }));
    if (e === null || e === undefined) continue;
    SA.gifts.push({ e, x, z, r, y: SA.made ? SA.y : Y + 40, t: 0, got: {} });
    if (i == 0) bc("Santa just dropped presents near " + g[0] + "!");
  }
};
const gifts = () => {
  for (let i = SA.gifts.length; i--;) {
    const g = SA.gifts[i]; g.t += 2;
    if (g.y > Y + 1) g.y = Math.max(Y + 1, g.y - 1.2);
    ty(() => api.setPosition(g.e, g.x + .5, g.y + .4, g.z + .5));
    if (g.t > 1500) { ty(() => api.deleteMeshEntity(g.e)); SA.gifts.splice(i, 1) }
  }
};
const giftCheck = (id, x, y, c) => {
  const d = D[id]; if (!d) return;
  for (const g of SA.gifts) {
    if (g.got[id] || g.y > Y + 3 || !near(x, c, g.x + .5, g.z + .5, 2.2) || ab(y - Y - 1) > 3) continue;
    g.got[id] = 1; d.pres++; d.sg++; qp(id, "sgift", 1); touch(id);
    m(id, "You caught Santa's " + RAR[g.r] + " gift!", "yellow"); earn(id, Math.ceil(RSF[g.r] / 2), "Santa gift"); addXp(id, RXP[g.r]); qp(id, "present", 1); lbSet("pres", id, d.pres); chkAch(id);
  }
};

/* ==========================================================================
   WORLD EVENTS
   ========================================================================== */
const EVENTS = {
  giftrain: { n: "Gift Rain", dur: 0, start: () => santaDrop(14) },
  double: { n: "Double Snowflakes", dur: 6000, start: () => { EV.mult = 2 }, end: () => { EV.mult = 1 } },
  snowstorm: { n: "Snowstorm Bonus (+50% Snowflakes)", dur: 6000, start: () => { EV.mult = 1.5 }, end: () => { EV.mult = 1 } },
  blitz: { n: "Santa Gift Blitz", dur: 0, start: () => { santaDrop(8, 3); santaDrop(6) } }
};
const evStart = key => {
  const e = EVENTS[key]; if (!e) return false;
  if (EV.key) evStop();
  Object.keys(P).forEach(i => sbd[i] = 1); EV.key = key; EV.name = e.n; EV.until = e.dur ? T + e.dur : T + 200; EV.last = T; e.start();
  bc("EVENT STARTED: " + e.n + "!", "yellow"); return true;
};
const evStop = () => { Object.keys(P).forEach(i => sbd[i] = 1); const e = EVENTS[EV.key]; if (e && e.end) e.end(); if (EV.key) bc("Event ended: " + EV.name, "yellow"); EV.key = ""; EV.name = ""; EV.until = 0 };

/* ==========================================================================
   COMMANDS  (! prefix via onPlayerChat; the same text also works through playerCommand)
   ========================================================================== */
const findP = n => api.getPlayerIds().find(i => nm(i).toLowerCase() === String(n || "").toLowerCase());
const amt = v => { const n = Math.floor(+v); return n > 0 && n <= 1000000 ? n : 0 };
const admin = id => ty(() => isAdmin(id) && api.playerIsLoggedIn(id));
const cmd = (id, text) => {
  const a = String(text).replace(/^[!\/]/, "").trim().split(/\s+/), c = (a[0] || "").toLowerCase(), s = P[id], d = D[id];
  if (!s || !d) return 1;
  const need = () => { if (admin(id)) return 1; m(id, "Admin only.", "tomato"); return 0 };
  if (T - (s.cc || -99) < 5 && !admin(id)) return 1; s.cc = T;                                 // anti-spam (silently drop, but it IS ours)
  if (cmd2(id, c, a, s, d) || cmd3(id, c, a, s, d)) return 1;
  switch (c) {
    case "help": ["!stats !balance !quests !book !leaderboard [stat] !shop !games !play N !hub !map !go <place> !vote <player> !days", "!equip hat|halo|candy|none  !title [name]  !santa  !santatrack  !santagift", "!daily !countdown !profile [player] !pet !pay <player> <amt> !tips !rules !tutorial", "Admin: !diag !give !take !setbalance !setlevel !setxp !announce !event !startevent !stopevent !players !admin !err"].forEach(t => m(id, t, "aqua")); break;
    case "stats": m(id, "Lv " + d.lvl + " " + rank(d) + " | XP " + d.xp + "/" + CFG.XP_NEED(d.lvl) + " | Snowflakes " + bal(id) + " | Wins " + d.wins + " | Presents " + Object.keys(d.pc).length + "/" + PRES.length + " | Quests " + d.quests + " | Achievements " + Object.keys(d.ach).length + "/" + ACH.length); break;
    case "balance": if (a[1] && admin(id)) { const t = findP(a[1]); m(id, t ? nm(t) + ": " + bal(t) + " Snowflakes" : "Player not found.") } else m(id, "Snowflakes: " + bal(id)); break;
    case "quests": questText(id).forEach(t => m(id, t, "white")); break;
    case "book": bookText(id).forEach(t => m(id, t, "white")); break;
    case "leaderboard": case "top": lbShow(id, a[1] && LBN[a[1]] ? a[1] : null); if (a[1] && !LBN[a[1]]) m(id, "Stats: " + Object.keys(LBN).join(", "), "aqua"); break;
    case "shop": ty(() => api.openShop(id, true)); break;
    case "games": for (let k = 0; k < 30; k += 6) m(id, G.slice(k, k + 6).map((g, j) => (k + j + 1) + "." + g[0]).join("  "), "aqua"); break;
    case "play": { const n = +a[1] - 1; if (n >= 0 && n < 30) enter(id, n); else m(id, "!play 1-30", "tomato"); break }
    case "hub": enter(id, 30); break;
    case "vote": {
      const z = Z[s.z], t = findP(a[1]);
      const parts = () => Object.keys(z.slot || {}).filter(k => P[k] && P[k].z == z.i && P[k].rd && !P[k].bk).map(nm).join(", ");
      const e2 = z.t == "B" && z.rt0 ? T - z.rt0 : -1;
      if (z.t != "B" || !s.rd || s.bk || z.slot[id] === undefined) m(id, "Only players in an active Build Battle round can vote.", "tomato");
      else if (e2 < 2400 || e2 >= 2900) m(id, "Voting is only open right after a Build Battle round.", "tomato");
      else if (!t || t == id || !P[t] || P[t].z != s.z || !P[t].rd || P[t].bk || z.slot[t] === undefined) m(id, "Vote for another builder in this arena: " + parts(), "tomato");
      else { z.votes[id] = t; m(id, "Vote recorded for " + nm(t) + ".", "lightgreen") }
      break;
    }
    case "go": { const W = { plaza: [0, 14], market: [36, 0], hq: [0, -48], factory: [0, 48], mansion: [-44, 0], stage: [-18, 14] }, w = W[(a[1] || "").toLowerCase()]; if (s.z != 30 || !s.rd) m(id, "!go works in the hub. Type !hub first.", "tomato"); else if (!w) m(id, "!go " + Object.keys(W).join(" | "), "aqua"); else tp(id, w[0] + .5, Y + 2, w[1] + .5); break }
    case "map": ["HUB MAP (north is -z): Headquarters N | Toy Factory S | Marketplace E | Santa's Mansion W | Plaza + tree center", "30 portals ring the plaza (radius 25): walk into an arch to play. !go plaza|market|hq|factory|mansion|stage"].forEach(t => m(id, t, "aqua")); break;
    case "days": m(id, "12 Days: " + Math.min(nGames(d), 12) + "/12"); break;
    case "equip": { const w = a[1]; if (w == "none") { d.eq.head = ""; d.eq.arm = "" } else if (HEADS[w] && d.own[w]) d.eq.head = w; else if (ARMS[w] && d.own[w]) d.eq.arm = w; else { m(id, "Own it first. Head: " + Object.keys(HEADS).join("|") + "  Arm: " + Object.keys(ARMS).join("|") + "  or none", "tomato"); break } cosApply(id); touch(id); break }
    case "title": { const t = a.slice(1).join(" "); if (!t) { m(id, "Titles: " + Object.keys(d.own).filter(k => k[0] == "t" && k[1] == ":").map(k => k.slice(2)).join(", ")); break } if (d.own["t:" + t]) { d.title = t; touch(id) } else m(id, "You don't own that title.", "tomato"); break }
    case "santa": m(id, SA.made ? "Santa is flying at about " + Math.round(SA.x) + ", " + Math.round(SA.z) + " (altitude " + Math.round(SA.y - Y) + ")" : "Santa is getting ready...", "yellow"); break;
    case "santatrack": m(id, "Santa's destination: " + (SA.dest || "none yet"), "yellow"); break;
    case "santaevent": m(id, "Next Santa gift drop in about " + Math.max(0, Math.round((SA.next - T) / 20)) + "s", "yellow"); break;
    case "santagift": if (admin(id)) { santaDrop(3); m(id, "Dropped 3 gifts.", "lightgreen") } else m(id, "Active Santa gifts in the world: " + SA.gifts.length, "yellow"); break;
    /* ---- admin ---- */
    case "players": if (need()) m(id, api.getPlayerIds().map(nm).join(", ")); break;
    case "give": case "take": case "setbalance": {
      if (!need()) break; const t = findP(a[1]), n = c == "setbalance" ? Math.floor(+a[2]) : amt(a[2]);
      if (!t || !D[t]) { m(id, "Player not found.", "tomato"); break }
      if (!(n >= 0) || n > 1000000 || (c != "setbalance" && !n)) { m(id, "Invalid amount (1-1000000).", "tomato"); break }
      let done = 1;
      if (c == "give") { if (!creditSF(t, n)) m(id, "Credit failed and is queued for " + nm(t) + ".", "tomato") }
      else if (c == "setbalance") { if (!setSF(t, n)) { done = 0; m(id, "Currency API rejected the change - nothing was set.", "tomato") } }
      else if (!setSF(t, Math.max(0, bal(t) - n))) { done = 0; m(id, "Currency API rejected the change - nothing was taken.", "tomato") }
      if (done) { touch(t); m(id, c + " ok: " + nm(t) + " now has " + bal(t), "lightgreen") }
      break;
    }
    case "setlevel": { if (!need()) break; const t = findP(a[1]), n = Math.floor(+a[2]); if (!t || !D[t] || !(n >= 1 && n <= 100)) return m(id, "Usage: !setlevel <player> <1-100>", "tomato"); D[t].lvl = n; D[t].xp = 0; touch(t); m(id, "Level set.", "lightgreen"); break }
    case "setxp": { if (!need()) break; const t = findP(a[1]), n = Math.floor(+a[2]); if (!t || !D[t] || !(n >= 0 && n <= 100000)) return m(id, "Usage: !setxp <player> <0-100000>", "tomato"); D[t].xp = 0; addXp(t, n); m(id, "XP set.", "lightgreen"); break }
    case "announce": if (need()) bc("[ANNOUNCEMENT] " + a.slice(1).join(" "), "yellow"); break;
    case "event": case "startevent": if (need()) { if (!a[1] || a[1] == "list") m(id, "Events: " + Object.keys(EVENTS).join(", ")); else if (!evStart(a[1])) m(id, "Unknown event. Events: " + Object.keys(EVENTS).join(", "), "tomato") } break;
    case "stopevent": if (need()) evStop(); break;
    case "admin": if (need()) tp(id, 0, Y + 14, -60); break;
    case "err": if (need()) { m(id, "errors " + ERR.n + ", logged " + ERR.logs + " (showing last " + Math.min(3, ERR.list.length) + "):", "white"); ERR.list.slice(-3).forEach(e => m(id, e.slice(0, 200), "white")) } break;
    case "santastart": if (need()) SA.on = 1; break;
    case "santastop": if (need()) SA.on = 0; break;
    case "santafly": if (need()) { SA.wp = []; santaPlan() } break;
    case "santadestination": if (need()) { const q = DEST().find(x => x[0].toLowerCase().includes(a.slice(1).join(" ").toLowerCase())); if (q) { SA.wp = [[q[1], Y + 50, q[2]]]; SA.dest = q[0]; m(id, "Santa -> " + q[0]) } else m(id, "No such destination", "tomato") } break;
    case "santastatus": if (need()) m(id, "Santa on=" + SA.on + " made=" + SA.made + " dest=" + SA.dest + " Boxes=" + SA.boxes + " BloxdBlocks=" + SA.blocks + " Person=" + SA.people + " attached=" + SA.att + " failed=" + SA.fail + " gifts=" + SA.gifts.length, "white"); break;
    case "santarebuild": if (need()) { SA.comps.forEach(x => ty(() => api.deleteMeshEntity(x.e))); SA.comps = []; SA.made = 0; SA.boxes = SA.blocks = SA.people = SA.att = SA.fail = 0; SA.tries = 0; SA.retry = 0; SA.dead = 0; m(id, "Rebuilding Santa...") } break;
    default: return 0;
  }
  return 1;
};

/* ==========================================================================
   CALLBACKS
   ========================================================================== */
onPlayerJoin = guard("join", id => {
  P[id] = { z: 30, rd: 0, hw: 0, at: 0, bk: 0, cd: 0, nr: -1, g: {} };
  D[id] = loadD(id); const d = D[id];
  d.x2 = 0; d.spd = 0;                                                          // session-scoped buffs (T restarts every session)
  if (d.owed > 0) { PEND[id] = d.owed; d.owed = 0 }                             // credits lost to a previous API failure
  if (readBal(id) === null) sfDefine(id, d.sf);                                 // define ONLY when undefined (setCurrency resets!)
  syncSF(id); flushPend(id);
  cosApply(id); atmos(id, true); sidebar(id);
  if (!d.jn) { d.jn = 1; tutorial(id) }
  if (d.dl !== dayN()) m(id, "Your daily reward is ready! Type !daily", "yellow");
  if (d.pet && d.own.pet) petOn(id);
});
onPlayerLeave = guard("leave", id => {
  petOff(id);
  flushPend(id);
  if (D[id]) { if (PEND[id]) { D[id].owed = PEND[id]; const a = readBal(id); if (a !== null) D[id].sf = a } syncSF(id) }
  saveD(id);
  for (const z of Z) {                                                        // clean every zone: a leaver may still be referenced by an old round
    if (z.slot) delete z.slot[id];
    if (z.votes) { delete z.votes[id]; for (const k in z.votes) if (z.votes[k] === id) delete z.votes[k] }
    if (z.spl) { delete z.spl.out[id]; delete z.spl.p[id] }
    if (z.hs) { delete z.hs.tg[id]; delete z.hs.late[id]; delete z.hs.seen[id] }
  }
  delete P[id]; delete D[id]; delete LUCKY_CD[id]; delete PEND[id]; delete dirty[id]; delete sbd[id];
});
onPlayerChat = guard("chat", (id, msg) => {
  if (typeof msg == "string" && msg[0] == "!") { if (!cmd(id, msg)) m(id, "Unknown command. Type !help", "tomato"); return false }
});
playerCommand = guard("pcmd", (id, c) => {
  if (cmd(id, c)) return true;
  if (typeof c == "string" && c[0] == "!") { m(id, "Unknown command. Type !help", "tomato"); return true }
});
onPlayerChangeBlock = guard("chg", (id, x, y, zz) => {
  const s = P[id]; if (!s || canBuild(id)) return; const z = Z[s.z];
  if (z.t == "B") {
    if (!s.rd || s.bk || !z.rt0) return "preventChange";
    const pl = z.pl && z.slot && z.pl[z.slot[id]];
    if (pl && T - z.rt0 < 2400 && ab(x - z.ox - pl[0]) <= 5 && ab(zz - z.oz - pl[1]) <= 5 && y > Y) return; return "preventChange";
  }                                                                                                   // build only inside your own plot, only while building
  if (z.t == "P" && !z.v) return;
  return "preventChange";
});
onPlayerDamagingOtherPlayer = guard("dmg", (a, b) => {
  if (a === b) return "preventDamage";                                          // engine quirk: damager may equal damaged
  const s = P[a], t = P[b];
  if (s && t && !s.bk && !t.bk && s.rd && t.rd && s.z == 2 && t.z == 2) {
    if (T - (s.hcd || -99) < 10) return "preventDamage";                        // hit cooldown: no duplicate/rapid-fire hits
    s.hcd = T; s.hit++;
    m(a, "Hit! " + s.hit + "/8", "aqua");
    return;                                                                     // undefined = allow the engine's normal damage
  }
  return "preventDamage";
});

/* ==========================================================================
   MAIN LOOP
   ========================================================================== */
let shopDone = 0;
const stepG = guard("step", step);
const gSANTA = guard("santa", () => santaStep());
const gPETS = guard("pets", () => petsTick());
const gHS = guard("hs", () => hsManage(Z[1]));
const gSPF = guard("spleef", () => spleefManage(Z[12]));
tick = guard("tick", () => {
  const t0 = ty(() => Date.now()) || 0;
  T++;
  if (!shopDone && T % 40 == 1 && shopInit()) shopDone = 1;
  pump(); spawnNPCs();
  Z.forEach(z => z.ps.length = 0);
  const ids = ty(() => api.getPlayerIds()) || [];
  for (const id of ids) { const s = P[id]; if (s && s.rd && !s.bk && Z[s.z]) Z[s.z].ps.push(id) }
  gHS(); gSPF();                                                                 // round lifecycle managers run on fresh player lists
  ids.forEach((id, i) => {
    const s = P[id]; if (!s) return;
    if (s.spdOn && (!D[id] || !(D[id].spd > T))) {                               // speed boost expired: remove the effect now
      s.spdOn = 0; if (D[id]) D[id].spd = 0;
      const zb = Z[s.z];
      ty(() => api.setClientOption(id, "speedMultiplier", zb ? zb.sp : 1));
      m(id, "Speed boost ended.", "aqua");
    }
    stepG(id, s);
    if (s.rd && s.z == 30) { const p = ty(() => api.getPosition(id)); if (p) giftCheck(id, p[0], p[1], p[2]) }
    if (D[id] && sbd[id] && (T + i) % 10 == 0) { sbd[id] = 0; sidebar(id) }                       // refresh only when something changed
    if ((T + i * 7) % CFG.SAVE_TICKS == 0 && D[id]) {
      flushPend(id); syncSF(id);
      if (dirty[id]) { saveD(id); dirty[id] = 0 } sidebar(id)
    }
  });
  if (T % CFG.SAVE_TICKS == 0) lbFlush();
  const z = Z[14];
  if (z.ps.length) {
    z.tk++;
    if (z.tk % 60 == 0 && z.f.length < 6) { const a = Math.random() * 6.28, x = Math.round(z.ox + 8 * Math.cos(a)), c = Math.round(z.oz + 8 * Math.sin(a)); F(x, Y + 1, c, x, Y + 1, c, "Magma"); z.f.push([x, c]) }
    if (z.tk % 20 == 0) { z.hp -= z.f.length * 2; z.ps.forEach(id => hud(id, "Tree " + z.hp + "% fires " + z.f.length)) }
    if (z.hp <= 0) { z.ps.forEach(id => { m(id, "Tree burned!", "tomato"); enter(id, 30) }); resetD(z) }
    else if (z.tk >= 1600) { z.ps.forEach(id => { if (P[id]) win(id, P[id], z, "Tree saved!") }); resetD(z) }
  } else if (z.tk) resetD(z);
  if (T % 2 == 0) gSANTA();
  if (T % 3 == 0) gPETS();
  if (EV.sd && T % 80 == 0) santaDrop(1);
  if (EV.gr && T % 100 == 0) grinchSpawn();
  if (T % 6000 == 0 && ids.length) bc('[Tip] ' + TIPS[Math.random() * TIPS.length | 0], 'aqua');
  if (EV.key && EV.until && T > EV.until) evStop();
  else if (!EV.key && ids.length && T - EV.last > 12000) { EV.last = T; const ks = Object.keys(EVENTS); evStart(ks[Math.random() * ks.length | 0]) }
  const dt = (ty(() => Date.now()) || 0) - t0; TMS = TMS * .95 + dt * .05;                        // adaptive build speed: stay under the tick budget
  PB = dt > 35 ? Math.max(100, PB - 100) : dt < 15 ? Math.min(600, PB + 50) : PB;
});

/* ==========================================================================
   EXTENSIONS: validator, diagnostics, content packs (achievements, quests, shop, presents, events),
   new regions (Gingerbread District, Frozen Mountains, Underground Network, landmarks), pets,
   daily rewards, transfers, tips
   ========================================================================== */

/* ---- runtime block-name validator: any name Bloxd rejects is replaced by a working fallback ---- */
const NAMES = [RW, WW, GW, BG, PL, PG, SN, IC, IB, LB, "Purple Wool", "Pink Wool", "Pine Wood Planks", "Magma", "Obsidian", "Brown Wool"];
const FALL = { "Purple Wool": ["Blue Wool", RW], "Pink Wool": [RW], "Pine Wood Planks": ["Maple Wood Planks", SN], "Magma": [RW], "Obsidian": ["Black Wool", IB, SN],
  "Ice Bricks": [IC, SN], "Light Blue Wool": ["Blue Wool", IC], "Pine Leaves": ["Pine Cone Leaves", GW], "Pine Log": ["Barkless Pine Log", RW], "Block of Gold": [BG],
  "Brown Wool": ["Orange Wool", RW], "Green Wool": ["Lime Wool", WW], "Red Wool": ["Pink Wool", WW] };
let blkOK = 0; const BADB = [];
/* Test only in confirmed-air cells and restore the exact original afterwards: real world blocks are never overwritten. */
const airSpot = () => {
  const spots = [[0, Y + 40, 0], [60, Y + 40, 60], [0, Y - 1, 0]];
  for (const s of spots) {
    const t = ty(() => api.getBlock(s[0], s[1], s[2]));
    if (t === AR) return s;
    if (t === "Unloaded" || t === undefined || t === null) continue;
  }
  return null;                                                                 // every candidate occupied/unloaded: do not touch anything
};
const validateBlocks = () => {
  if (blkOK) return 1;
  const spot = airSpot();
  if (!spot) return 0;
  const [px, py, pz] = spot, orig = AR;
  const works = n => { ty(() => api.setBlock(px, py, pz, AR)); ty(() => api.setBlock(px, py, pz, n)); const r = ty(() => api.getBlock(px, py, pz)); return !!r && r !== AR && r !== "Unloaded" };
  NAMES.forEach(n => { if (works(n)) return; BADB.push(n); BM[n] = (FALL[n] || []).find(works) || SN });
  ty(() => api.setBlock(px, py, pz, orig)); blkOK = 1;                          // restore the original air cell
  if (BADB.length) ty(() => api.log("Invalid block names replaced: " + BADB.join(", ")));
  return 1;
};

/* ---- more achievements ---- */
ACH.push(
  ["wins100", "Hundred Wins", d => d.wins >= 100, 400], ["wins250", "Legend of Winter", d => d.wins >= 250, 1000],
  ["lvl25", "Level 25", d => d.lvl >= 25, 150], ["lvl75", "Level 75", d => d.lvl >= 75, 800], ["lvl100", "Level 100", d => d.lvl >= 100, 3000],
  ["q10", "Quest Taker", d => d.quests >= 10, 80], ["q25", "Quest Master", d => d.quests >= 25, 250], ["q50", "Quest Legend", d => d.quests >= 50, 600],
  ["e1k", "Snowflake Saver", d => d.earned >= 1000, 50], ["e10k", "Snowflake Tycoon", d => d.earned >= 10000, 300], ["e100k", "Snowflake Baron", d => d.earned >= 100000, 2000],
  ["shop1", "First Purchase", d => d.sp >= 1, 20], ["shop10", "Shopaholic", d => d.sp >= 10, 100], ["lucky1", "Lucky Draw", d => d.lk >= 1, 15], ["lucky25", "High Roller", d => d.lk >= 25, 150],
  ["santa1", "Santa's Catch", d => d.sg >= 1, 25], ["santa10", "Santa's Favourite", d => d.sg >= 10, 150], ["santa50", "Sleigh Chaser", d => d.sg >= 50, 500],
  ["sec1", "Secret Finder", d => d.sec >= 1, 60], ["vault", "Vault Raider", d => d.pc.u02, 150], ["summit", "Summit Reached", d => d.pc.m02, 100], ["gingerb", "Gingerbread Explorer", d => d.pc.b01 && d.pc.b02, 60],
  ["myth", "Mythical Collector", d => d.pc.s01 && d.pc.u02, 300], ["leg", "Legendary Find", d => d.pc.c02 || d.pc.m02, 120],
  ["st3", "3-Day Streak", d => d.st >= 3, 30], ["st7", "Week of Cheer", d => d.st >= 7, 100], ["st30", "Month of Winter", d => d.st >= 30, 500],
  ["pay1", "Generous Elf", d => d.pay >= 1, 20], ["petach", "Snow Buddy", d => d.own.pet, 40], ["fires10", "Fire Fighter", d => d.fires >= 10, 60], ["fires50", "Grinch Stopper", d => d.fires >= 50, 200],
  ["pres10", "Gift Hunter", d => Object.keys(d.pc).length >= 10, 60], ["pres30", "Master Gift Hunter", d => Object.keys(d.pc).length >= 30, 300],
  ["g10", "Game Sampler", d => nGames(d) >= 10, 80], ["g20", "Game Veteran", d => nGames(d) >= 20, 250], ["pk10", "Parkour Pro", d => d.gw[0] >= 10, 150],
  ["fish10", "Fisher", d => d.gw[15] >= 10, 100], ["mz5", "Maze Runner", d => d.gw[13] >= 5, 80], ["sv5", "Survivor", d => (d.gw[5] || 0) + (d.gw[24] || 0) >= 5, 100], ["dl10", "Delivery Pro", d => d.deliv >= 10, 120]
);
/* ---- more quests ---- */
QS.push(
  { id: "d_win1", n: "Winner Winner", d: "Win a game", k: "win", t: 1, r: 10, p: "d" }, { id: "d_play3", n: "Game Sampler", d: "Join 3 games", k: "play", t: 3, r: 20, p: "d" },
  { id: "d_shop", n: "Shopper", d: "Buy something", k: "buy", t: 1, r: 15, p: "d" }, { id: "d_lucky", n: "Feeling Lucky", d: "Open a Lucky Present", k: "lucky", t: 1, r: 15, p: "d" },
  { id: "d_sgift", n: "Santa Spotter", d: "Catch a Santa gift", k: "sgift", t: 1, r: 20, p: "d" }, { id: "d_fire", n: "Fire Brigade", d: "Put out 5 Grinch fires", k: "fire", t: 5, r: 25, p: "d" },
  { id: "w_sg5", n: "Sleigh Chaser", d: "Catch 5 Santa gifts", k: "sgift", t: 5, r: 90, p: "w" }, { id: "w_lucky10", n: "High Roller", d: "Open 10 Lucky Presents", k: "lucky", t: 10, r: 80, p: "w" },
  { id: "w_earn500", n: "Snowflake Hoarder", d: "Earn 500 Snowflakes", k: "earn", t: 500, r: 100, p: "w" }, { id: "w_play15", n: "Marathon", d: "Join 15 games", k: "play", t: 15, r: 100, p: "w" },
  { id: "e_secret", n: "Hidden Knowledge", d: "Find the secret basement", k: "secret", t: 1, r: 60, p: "e" }, { id: "e_summit", n: "King of the Mountain", d: "Reach the Frozen Mountain summit", k: "pres:m02", t: 1, r: 80, p: "e" },
  { id: "e_vault", n: "Vault Raider", d: "Reach the underground vault", k: "pres:u02", t: 1, r: 120, p: "e" }, { id: "e_ginger", n: "Sweet Tooth", d: "Find a Gingerbread District present", k: "pres:b01", t: 1, r: 40, p: "e" },
  { id: "e_castle", n: "Castle Treasure", d: "Find the Ice Castle throne present", k: "pres:c02", t: 1, r: 100, p: "e" }
);
/* ---- more presents in the new regions ---- */
PRES.push(["b01", 1, 30, -60, 1, 42], ["b02", 2, 30, -36, 1, 55], ["b03", 0, 30, -50, 1, 50], ["m01", 3, 30, 50, 1, -45], ["m02", 4, 30, 50, 20, -45], ["m03", 1, 30, 60, 1, -30], ["m04", 2, 30, 40, 10, -45],
  ["l01", 1, 30, -33, 1, -33], ["l03", 2, 30, -33, 1, 34], ["u01", 3, 30, -30, -8, -58], ["u02", 5, 30, -56, -8, 0], ["l04", 0, 30, 33, 9, 33], ["l05", 1, 30, 33, 1, -26]);
/* ---- more shop items ---- */
SHOP.push(
  ["Collectibles", "snowman", "Snowman Kit", 25, "gift", "32 Snow + 2 Red Wool", id => { give(id, SN, 32); give(id, RW, 2) }],
  ["Collectibles", "lights", "Light String", 30, "star", "8 Block of Gold", id => give(id, BG, 8)],
  ["Collectibles", "wreath", "Wreath Set", 20, "gift", "16 Pine Leaves + 8 Red Wool", id => { give(id, PL, 16); give(id, RW, 8) }],
  ["Collectibles", "gingerb", "Gingerbread Kit", 35, "gift", "32 Brown Wool, 16 White Wool, 8 Red Wool", id => { give(id, "Brown Wool", 32); give(id, WW, 16); give(id, RW, 8) }],
  ["Cosmetics", "crown", "Golden Crown (worn)", 400, "star", "A glowing crown", (id, d) => { d.own.crown = 1; d.eq.head = "crown"; cosApply(id) }, 1],
  ["Cosmetics", "elf", "Elf Hat (worn)", 120, "star", "A green elf hat", (id, d) => { d.own.elf = 1; d.eq.head = "elf"; cosApply(id) }, 1],
  ["Cosmetics", "cap", "Snow Cap (worn)", 90, "star", "A frosty white cap", (id, d) => { d.own.cap = 1; d.eq.head = "cap"; cosApply(id) }, 1],
  ["Cosmetics", "antlers", "Reindeer Antlers (worn)", 150, "star", "Antlers on your head", (id, d) => { d.own.antlers = 1; d.eq.head = "antlers"; cosApply(id) }, 1],
  ["Cosmetics", "gift", "Gift Arm", 90, "star", "A green gift on your arm", (id, d) => { d.own.gift = 1; d.eq.arm = "gift"; cosApply(id) }, 1],
  ["Cosmetics", "ornament", "Gold Ornament Arm", 110, "star", "A golden ornament", (id, d) => { d.own.ornament = 1; d.eq.arm = "ornament"; cosApply(id) }, 1],
  ["Cosmetics", "pet", "Snow Buddy (pet)", 250, "heart", "A snowman that follows you (!pet)", (id, d) => { d.own.pet = 1; d.pet = 1; petOn(id) }, 1],
  ["Cosmetics", "t_frost", "Title: Frost Walker", 200, "star", "Sidebar title", (id, d) => { d.own["t:Frost Walker"] = 1; d.title = "Frost Walker" }, 1],
  ["Cosmetics", "t_giver", "Title: Gift Giver", 250, "star", "Sidebar title", (id, d) => { d.own["t:Gift Giver"] = 1; d.title = "Gift Giver" }, 1],
  ["Cosmetics", "t_champ", "Title: Winter Champion", 500, "star", "Sidebar title", (id, d) => { d.own["t:Winter Champion"] = 1; d.title = "Winter Champion" }, 1],
  ["Cosmetics", "t_king", "Title: Elf King", 1000, "star", "Sidebar title", (id, d) => { d.own["t:Elf King"] = 1; d.title = "Elf King" }, 1],
  ["Cosmetics", "t_rider", "Title: Reindeer Rider", 350, "star", "Sidebar title", (id, d) => { d.own["t:Reindeer Rider"] = 1; d.title = "Reindeer Rider" }, 1],
  ["Cosmetics", "t_cookie", "Title: Cookie Monster", 150, "star", "Sidebar title", (id, d) => { d.own["t:Cookie Monster"] = 1; d.title = "Cookie Monster" }, 1],
  ["Cosmetics", "t_jolly", "Title: Jolly Soul", 120, "star", "Sidebar title", (id, d) => { d.own["t:Jolly Soul"] = 1; d.title = "Jolly Soul" }, 1],
  ["Special Items", "speed15", "Speed Boost (15 min)", 150, "star", "+30% speed", (id, d) => { d.spd = T + 18000; if (P[id]) P[id].spdOn = 1; ty(() => api.setClientOption(id, "speedMultiplier", 1.3)) }],
  ["Special Items", "xp30", "Double XP (30 min)", 200, "star", "2x XP", (id, d) => { d.x2 = T + 36000 }],
  ["Factory Supplies", "icekit", "Ice Castle Kit", 40, "gift", "64 Ice Bricks", id => give(id, IB, 64)],
  ["Factory Supplies", "wood", "Lumber Kit", 25, "gift", "32 Pine Log + 16 Pine Leaves", id => { give(id, PG, 32); give(id, PL, 16) }],
  ["Limited-Time", "mystery", "Mystery Block Crate", 80, "gift", "A random bundle of 4 festive blocks", id => { const b = [RW, GW, WW, BG, IB, PL, SN]; for (let i = 0; i < 4; i++) give(id, b[Math.random() * b.length | 0], 16) }]
);
/* ---- more events ---- */
Object.assign(EVENTS, {
  questrush: { n: "Quest Rush (2x quest rewards)", dur: 6000, start: () => { EV.qm = 2 }, end: () => { EV.qm = 1 } },
  xprush: { n: "XP Rush (2x XP)", dur: 6000, start: () => { EV.xm = 2 }, end: () => { EV.xm = 1 } },
  megawin: { n: "Win Frenzy (3x game-win Snowflakes)", dur: 3600, start: () => { EV.wm = 3 }, end: () => { EV.wm = 1 } },
  stormdrops: { n: "Santa Gift Storm", dur: 2400, start: () => { EV.sd = 1 }, end: () => { EV.sd = 0 } },
  grinch: { n: "Grinch Invasion", dur: 2400, start: () => { EV.gr = 1; bc("The Grinch is setting the roads on fire! Stomp out the flames for Snowflakes!", "tomato") }, end: () => { EV.gr = 0; grinchClear() } }
});
Object.assign(LBN, { streak: "Longest daily streak", fires: "Most Grinch fires put out" });

/* ---- Grinch fires (event) ---- */
const GF = [];
const grinchSpawn = () => {
  if (GF.length >= 10) return;
  const t = (Math.random() < .5 ? -1 : 1) * (11 + (Math.random() * 49 | 0)), o = (Math.random() * 3 | 0) - 1, ax = Math.random() < .5, x = ax ? t : o, z = ax ? o : t;
  F(x, Y + 1, z, x, Y + 1, z, "Magma"); GF.push([x, z]);
};
const grinchClear = () => { GF.forEach(([x, z]) => F(x, Y + 1, z, x, Y + 1, z, AR)); GF.length = 0 };
const grinchCheck = (id, x, y, c) => {
  if (!GF.length) return;
  for (let k = GF.length; k--;) {
    const [a, b] = GF[k];
    if (near(x, c, a + .5, b + .5, 1.8) && ab(y - Y - 1) < 3) { GF.splice(k, 1); F(a, Y + 1, b, a, Y + 1, b, AR); const d = D[id]; if (d) { d.fires++; earn(id, 5, "fire out"); qp(id, "fire", 1); lbSet("fires", id, d.fires); chkAch(id) } }
  }
};

/* ---- new regions built inside the hub ---- */
const hub2 = () => {
  /* Clock tower (north-west) */
  hb(-35, Y + 1, -35, -31, Y + 16, -31, IB); roof(-36, -36, -30, -30, Y + 17, 3, RW); F(-33, Y + 20, -33, -33, Y + 24, -33, BG);
  F(-34, Y + 11, -31, -32, Y + 13, -31, WW); F(-33, Y + 12, -31, -33, Y + 12, -31, RW); F(-34, Y + 1, -31, -32, Y + 3, -31, AR);
  /* Fountain (south-east) */
  F(30, Y + 1, 30, 36, Y + 2, 36, IB); F(31, Y + 2, 31, 35, Y + 2, 35, "Water"); F(33, Y + 3, 33, 33, Y + 8, 33, IC); F(33, Y + 9, 33, 33, Y + 9, 33, BG);
  /* Giant snowman (north-east of the plaza) */
  F(30, Y + 1, -36, 36, Y + 5, -30, SN); F(31, Y + 6, -35, 35, Y + 9, -31, SN); F(32, Y + 10, -34, 34, Y + 12, -32, SN);
  F(32, Y + 11, -31, 32, Y + 11, -31, IB); F(34, Y + 11, -31, 34, Y + 11, -31, IB); F(33, Y + 10, -31, 33, Y + 10, -31, RW); F(31, Y + 13, -35, 35, Y + 13, -31, RW); F(32, Y + 14, -34, 34, Y + 16, -32, RW);
  /* Chapel (south-west of the plaza) */
  hb(-37, Y + 1, 29, -29, Y + 8, 39, WW); roof(-38, 28, -28, 40, Y + 9, 5, RW); F(-34, Y + 9, 32, -32, Y + 12, 34, WW); F(-33, Y + 13, 33, -33, Y + 18, 33, RW); F(-34, Y + 1, 29, -32, Y + 4, 29, AR);
  F(-35, Y + 1, 33, -31, Y + 1, 33, PG); F(-35, Y + 1, 35, -31, Y + 1, 35, PG); F(-37, Y + 3, 32, -37, Y + 5, 34, "Red Glass"); F(-29, Y + 3, 32, -29, Y + 5, 34, "Light Blue Glass"); F(-33, Y + 1, 38, -33, Y + 2, 38, BG);
  /* Gingerbread District (south-west) */
  for (let j = 0; j < 6; j++) {
    const x = -62 + j % 3 * 12, c = 40 + (j < 3 ? 0 : 13), d = j < 3 ? c + 4 : c;
    hb(x, Y + 1, c, x + 4, Y + 3, c + 4, "Brown Wool"); F(x - 1, Y + 4, c - 1, x + 5, Y + 4, c + 5, WW); roof(x - 1, c - 1, x + 5, c + 5, Y + 5, 3, RW);
    F(x + 1, Y + 1, d, x + 2, Y + 2, d, AR); F(x - 1, Y + 1, c - 1, x - 1, Y + 3, c - 1, RW); F(x + 5, Y + 1, c - 1, x + 5, Y + 3, c - 1, WW); F(x + 2, Y + 2, c + 2, x + 2, Y + 2, c + 2, GW);
  }
  /* Frozen Mountains (north-east): 1-block steps all the way up, a cave and a summit flag */
  for (let k = 0; k <= 18; k++) F(32 + k, Y + 1 + k, -63 + k, 68 - k, Y + 1 + k, -27 - k, k < 11 ? SN : k < 16 ? IC : WW);
  F(49, Y + 1, -45, 51, Y + 3, -27, AR); F(46, Y + 1, -48, 54, Y + 5, -42, AR); F(48, Y, -47, 52, Y, -43, BG);
  F(50, Y + 21, -45, 50, Y + 25, -45, PG); F(51, Y + 24, -45, 53, Y + 25, -45, RW);
  /* Underground Network: secret room -> west tunnel -> south tunnel -> vault under the mansion */
  F(-57, Y - 9, -60, -5, Y - 5, -56, IB); F(-6, Y - 8, -59, -5, Y - 6, -57, AR); F(-56, Y - 8, -59, -6, Y - 6, -57, AR);
  F(-58, Y - 9, -60, -54, Y - 5, 2, IB); F(-57, Y - 8, -59, -55, Y - 6, 0, AR);
  F(-61, Y - 10, -5, -51, Y - 4, 5, IB); F(-60, Y - 9, -4, -52, Y - 5, 4, AR); F(-58, Y - 9, -2, -54, Y - 9, 2, BG); F(-60, Y - 9, 0, -60, Y - 8, 0, GW);
};

/* ---- Pets: a little snowman that follows you (3-5 Box meshes each; max 15 pets) ---- */
const PETS = {};
const petOn = id => {
  if (PETS[id] || Object.keys(PETS).length >= 15 || !D[id]) return;
  const mk = (w, h, d, col, off) => { const e = ty(() => api.attemptCreateMeshEntity("Box", { width: w, height: h, depth: d, diffuseColor: col })); return e == null ? null : { e, off } };
  const parts = [mk(.7, .7, .7, WHT, [0, .35, 0]), mk(.5, .5, .5, WHT, [0, .95, 0]), mk(.12, .12, .3, [255, 120, 0], [0, .95, .3]), mk(.08, .08, .08, [0, 0, 0], [.12, 1.05, .26]), mk(.08, .08, .08, [0, 0, 0], [-.12, 1.05, .26])].filter(Boolean);
  const p = ty(() => api.getPosition(id)) || [0, Y, 0]; PETS[id] = { parts, x: p[0], z: p[2] };
};
const petOff = id => { const p = PETS[id]; if (!p) return; p.parts.forEach(q => ty(() => api.deleteMeshEntity(q.e))); delete PETS[id] };
const petsTick = () => {
  for (const id of Object.keys(PETS)) {
    const pt = PETS[id];
    if (!P[id] || !D[id] || !D[id].own.pet || !D[id].pet) { petOff(id); continue }
    const p = ty(() => api.getPosition(id)); if (!p) continue;
    const tx = p[0] + 1.6, tz = p[2] + 1.6;
    if (ab(pt.x - tx) > 40 || ab(pt.z - tz) > 40) { pt.x = tx; pt.z = tz } else { pt.x += (tx - pt.x) * .3; pt.z += (tz - pt.z) * .3 }
    const bob = Math.sin(T * .2) * .08;
    pt.parts.forEach(q => ty(() => api.setPosition(q.e, pt.x + q.off[0], p[1] + q.off[1] + bob, pt.z + q.off[2])));
  }
};

/* ---- daily reward, transfers, info commands ---- */
const TIPS = ["Walk into a glowing arch to play a minigame.", "Type !daily every day for a growing streak reward.", "Presents glow around the world. Open !book to see your collection.", "Santa drops gifts from his sleigh. Catch them in the hub!",
  "The gold tile in the Headquarters hides a secret.", "Climb the Frozen Mountains for a legendary present.", "Visit the Gingerbread District for sweet rewards.", "Lucky Presents cost 25 Snowflakes. Check the odds in the shop.",
  "Quests pay Snowflakes. Ask the Quest Master in the Headquarters.", "Build Battle: build in your own plot, then !vote for the best build.", "Win 12 different games to finish the 12 Days Challenge.",
  "Use !go market to jump to the shops.", "Buy a Snow Buddy pet in the Cosmetics shop.", "Events boost Snowflakes: watch the sidebar.", "Type !leaderboard to see the best players.", "!pay <player> <amount> sends Snowflakes (10% fee).",
  "Find the vault under Santa's Mansion through the tunnels below the Headquarters.", "Put out Grinch fires during the Grinch Invasion for bonus Snowflakes.", "Wear cosmetics with !equip.", "Hide & Seek needs 2+ players for the full game."];
const dailyClaim = (id, d) => {
  const dn = dayN(); if (d.dl === dn) return m(id, "You already claimed today's reward. Come back tomorrow! Streak: " + d.st, "tomato");
  d.st = d.dl === dn - 1 ? d.st + 1 : 1; d.dl = dn;
  earn(id, 20 + 5 * Math.min(d.st, 10), "daily reward, streak " + d.st); if (d.st % 7 == 0) earn(id, 100, "7-day streak bonus");
  lbSet("streak", id, d.st); touch(id); chkAch(id);
};
const tutorial = id => ["Welcome to CHRISTMAS BLOXD 3.0!", "1) Walk into a glowing arch around the plaza to play one of 30 games.", "2) Win games for Snowflakes and XP. Spend them in the shops to the east.",
  "3) Find presents all over the world (!book). Catch Santa's gifts when his sleigh flies over.", "4) Type !help for commands. Type !daily for your daily reward."].forEach(t => m(id, t, "aqua"));
const profile = (id, t) => { const d = D[t]; m(id, nm(t) + ": Lv " + d.lvl + " " + rank(d) + (d.title ? " [" + d.title + "]" : "") + " | Wins " + d.wins + " | Presents " + Object.keys(d.pc).length + "/" + PRES.length + " | Achievements " + Object.keys(d.ach).length + "/" + ACH.length + " | Quests " + d.quests, "white") };
const cmd2 = (id, c, a, s, d) => {
  switch (c) {
    case "daily": dailyClaim(id, d); return 1;
    case "countdown": m(id, xmasDays() + " day(s) until Christmas!", "tomato"); return 1;
    case "rules": ["1) Be kind. 2) No cheating or exploiting. 3) Have fun and spread the Christmas cheer."].forEach(t => m(id, t, "aqua")); return 1;
    case "tips": m(id, TIPS[Math.random() * TIPS.length | 0], "aqua"); return 1;
    case "tutorial": tutorial(id); return 1;
    case "profile": { const t = a[1] ? findP(a[1]) : id; if (t && D[t]) profile(id, t); else m(id, "Player not found.", "tomato"); return 1 }
    case "pet": if (!d.own.pet) m(id, "Buy a Snow Buddy in the Cosmetics shop first.", "tomato"); else { d.pet = d.pet ? 0 : 1; if (d.pet) petOn(id); else petOff(id); touch(id); m(id, d.pet ? "Your Snow Buddy is following you!" : "Your Snow Buddy is resting.", "aqua") } return 1;
    case "pay": {
      const t = findP(a[1]), n = amt(a[2]), fee = Math.ceil(n * .1);
      if (!t || !D[t] || t === id) m(id, "Usage: !pay <other player> <10-1000>", "tomato");
      else if (n < 10 || n > 1000) m(id, "Amount must be 10 to 1000.", "tomato");
      else if (T - (s.pc || -99999) < 1200) m(id, "Please wait a minute between payments.", "tomato");
      else if (bal(id) < n + fee) m(id, "You need " + (n + fee) + " Snowflakes (10% fee).", "tomato");
      else if (!setSF(id, bal(id) - n - fee)) m(id, "Currency service unavailable - payment not sent.", "tomato");
      else {
        s.pc = T;
        creditSF(t, n);                                                            // recipient credit is verified/queued - sender is already debited
        touch(t); d.pay++; touch(id);
        m(id, "Sent " + n + " Snowflakes to " + nm(t) + " (fee " + fee + ").", "lightgreen");
        m(t, nm(id) + " sent you " + n + " Snowflakes!", "yellow"); chkAch(id);
      }
      return 1;
    }
    case "diag": {
      if (!admin(id)) { m(id, "Admin only.", "tomato"); return 1 }
      const need2 = ["setBlock", "getBlock", "setPosition", "getPosition", "sendMessage", "broadcastMessage", "giveItem", "setHealth", "getHealth", "setClientOption", "createShopItem", "openShop", "setCurrency", "getCurrencyAmount", "giveCurrencyAmount", "setCurrencyAmount",
        "attemptCreateMeshEntity", "updateMeshEntity", "deleteMeshEntity", "updateEntityNodeMeshAttachment", "setTargetedPlayerSettingForEveryone", "playerIsLoggedIn", "getPlayerDbValue", "setPlayerDbValue", "getLobbyDbValue", "setLobbyDbValue", "getEntityName", "sendFlyingMiddleMessage", "sendTopRightHelper", "setVelocity", "log", "getPlayerIds", "playParticleEffect"];
      const miss = need2.filter(n => typeof api[n] != "function");
      m(id, "API missing: " + (miss.join(", ") || "none"), miss.length ? "tomato" : "lightgreen");
      m(id, "Blocks validated: " + (blkOK ? "yes" : "NOT YET") + " | replaced: " + (BADB.map(n => n + "->" + BM[n]).join(", ") || "none"), "white");
      m(id, "Queue " + J.length + " | blocks/tick " + PB + " | tick ms avg " + (TMS.toFixed(1)) + " | errors " + ERR.n + " | pending currency: " + (Object.keys(PEND).reduce((t, k) => t + PEND[k], 0)) + " | meshes: Box " + SA.boxes + ", BloxdBlock " + SA.blocks + ", Person " + SA.people + ", pets " + Object.keys(PETS).length + ", NPCs " + Object.keys(NPC).length + " | sidebar " + (sbBroken ? "BROKEN" : "ok") + " | players " + Object.keys(P).length, "white");
      if (ERR.last) m(id, "Last error: " + ERR.last.slice(0, 160), "white");
      return 1;
    }
  }
  return 0;
};
let TMS = 0;

/* ==========================================================================
   DETAIL LIBRARY + PORTALS + FLOATING TEXT + BUILDER CHEATS
   Block names below come from the official Bloxd "Block Names" docs.
   ========================================================================== */
const NEON = "Yellow Neon", WH = "Stone Bricks", PLK = "Pine Wood Planks";
NAMES.push("Red Neon", "Green Neon", "Cyan Neon", "Yellow Neon", "Light Blue Portal", "Green Portal", "Yellow Portal", "Purple Portal", "Red Portal", "Orange Portal", "Cyan Portal", "Lime Portal", "Pink Portal", "Blue Portal", "White Portal",
  NEON, "White Neon", "Stone Bricks", "Pine Wood Planks", "Pine Fence", "Light Blue Glass", "Red Glass", "Red Carpet", "Bookshelf", "Furnace", "Workbench", "Crate", "Hay Bale", "Chest", "Water", "Bricks", "Beacon", "Black Wool", "Gray Wool", "Orange Wool");
Object.assign(FALL, { "Pine Wood Planks": ["Maple Wood Planks", SN], "Yellow Neon": ["White Neon", BG], "White Neon": [WW], "Light Blue Portal": [LB, IC], "Water": [IC] });

const PORTAL = { R: "Light Blue Portal", M: "Green Portal", C: "Yellow Portal", Q: "Purple Portal", S: "Red Portal", D: "Orange Portal", F: "Cyan Portal", T: "Lime Portal", B: "Pink Portal", P: "Blue Portal", X: "White Portal" };
const PCOL = { R: [120, 200, 255], M: [80, 255, 120], C: [255, 230, 80], Q: [190, 110, 255], S: [255, 80, 80], D: [255, 160, 60], F: [80, 240, 240], T: [170, 255, 60], B: [255, 130, 200], P: [90, 130, 255], X: [255, 255, 255] };
const PRESENTS4 = ["Red Neon", "Green Neon", "Cyan Neon", "Yellow Neon"];

/* candy-cane street lamp: striped pole, curled hook, glowing lantern, holly at the base */
const candyLamp = (x, c, dir) => {
  F(x, Y + 1, c, x, Y + 1, c, WH);
  for (let k = 2; k <= 6; k++) F(x, Y + k, c, x, Y + k, c, k % 2 ? WW : RW);
  F(x, Y + 7, c, x, Y + 7, c, RW); F(x + dir, Y + 7, c, x + dir, Y + 7, c, WW); F(x + 2 * dir, Y + 7, c, x + 2 * dir, Y + 7, c, RW);
  F(x + 2 * dir, Y + 6, c, x + 2 * dir, Y + 6, c, NEON);
  F(x - 1, Y + 1, c, x - 1, Y + 1, c, PL); F(x + 1, Y + 1, c, x + 1, Y + 1, c, PL); F(x, Y + 2, c + 1, x, Y + 2, c + 1, "Red Wool");
};
const snowman = (x, c) => {
  F(x - 1, Y + 1, c - 1, x + 1, Y + 2, c + 1, SN); F(x - 1, Y + 3, c, x + 1, Y + 4, c, SN); F(x, Y + 3, c - 1, x, Y + 4, c + 1, SN);
  F(x - 1, Y + 5, c, x + 1, Y + 5, c, SN); F(x, Y + 5, c - 1, x, Y + 5, c + 1, SN); F(x, Y + 6, c, x, Y + 6, c, SN);
  F(x - 1, Y + 4, c, x + 1, Y + 4, c, RW); F(x, Y + 4, c + 1, x, Y + 4, c + 1, RW); F(x, Y + 5, c + 1, x, Y + 5, c + 1, "Orange Wool");            // scarf + carrot nose
  F(x - 1, Y + 6, c, x - 1, Y + 6, c, "Black Wool"); F(x + 1, Y + 6, c, x + 1, Y + 6, c, "Black Wool");                                          // eyes
  F(x - 1, Y + 7, c, x + 1, Y + 7, c, "Black Wool"); F(x, Y + 8, c, x, Y + 9, c, "Black Wool"); F(x - 2, Y + 3, c, x - 3, Y + 4, c, PG); F(x + 2, Y + 3, c, x + 3, Y + 4, c, PG);   // hat + stick arms
};
const giftPiles = () => [[3, 3], [-5, 3], [3, -5], [-5, -5], [-1, 6], [-1, -7], [6, -1], [-7, -1]].forEach(([a, b], i) => {
  F(a, Y + 1, b, a + 1, Y + 2, b + 1, PRESENTS4[i % 4]); F(a, Y + 3, b, a, Y + 3, b, PRESENTS4[(i + 1) % 4]);
});
const stage = () => {
  F(-22, Y + 1, 10, -14, Y + 1, 18, PLK); F(-22, Y + 2, 18, -14, Y + 8, 18, RW); F(-22, Y + 2, 10, -22, Y + 8, 17, RW); F(-14, Y + 2, 10, -14, Y + 8, 17, RW);
  F(-21, Y + 7, 18, -15, Y + 7, 18, BG); F(-18, Y + 4, 18, -18, Y + 6, 18, WW); F(-19, Y + 5, 18, -17, Y + 5, 18, WW);                                   // curtain trim + star
  F(-22, Y + 9, 10, -14, Y + 9, 10, PG); F(-22, Y + 9, 18, -14, Y + 9, 18, PG); F(-22, Y + 9, 10, -22, Y + 9, 18, PG); F(-14, Y + 9, 10, -14, Y + 9, 18, PG);
  [-21, -18, -15].forEach(x => F(x, Y + 8, 11, x, Y + 8, 11, NEON));                                                                                  // spotlights
  F(-22, Y + 2, 9, -22, Y + 3, 9, "Black Wool"); F(-14, Y + 2, 9, -14, Y + 3, 9, "Black Wool");                                                       // speakers
};
const cabin = (x, c) => {
  const d = c < 0 ? c + 3 : c - 3;
  hb(x - 3, Y + 1, c - 3, x + 3, Y + 4, c + 3, RW); [[-3, -3], [3, -3], [-3, 3], [3, 3]].forEach(([a, b]) => F(x + a, Y + 1, c + b, x + a, Y + 4, c + b, PG));
  roof(x - 4, c - 4, x + 4, c + 4, Y + 5, 4, WW); F(x + 2, Y + 5, c + 2, x + 2, Y + 8, c + 2, "Bricks");
  F(x - 1, Y + 1, d, x, Y + 2, d, AR); F(x - 2, Y + 1, d, x - 2, Y + 3, d, PG); F(x + 1, Y + 1, d, x + 1, Y + 3, d, PG); F(x - 1, Y + 3, d, x, Y + 3, d, PG); F(x - 1, Y + 4, d, x, Y + 4, d, PL);
  F(x - 3, Y + 2, c, x - 3, Y + 3, c, "Light Blue Glass"); F(x + 3, Y + 2, c, x + 3, Y + 3, c, "Light Blue Glass");
  F(x - 1, Y + 1, c - 1, x + 1, Y + 1, c + 1, "Red Carpet"); F(x + 2, Y + 1, c - 2, x + 2, Y + 1, c - 2, "Furnace"); F(x - 2, Y + 1, c + 2, x - 2, Y + 1, c + 2, "Red Bed");
  F(x - 2, Y + 1, c - 2, x - 2, Y + 2, c - 2, "Bookshelf"); F(x + 2, Y + 1, c + 2, x + 2, Y + 1, c + 2, "Chest"); F(x, Y + 3, c, x, Y + 3, c, NEON); F(x, Y + 1, c + 1, x, Y + 1, c + 1, "Green Neon");
  F(x - 3, Y + 1, d + (c < 0 ? 1 : -1), x - 3, Y + 1, d + (c < 0 ? 1 : -1), "Pine Fence"); F(x + 2, Y + 1, d + (c < 0 ? 1 : -1), x + 2, Y + 1, d + (c < 0 ? 1 : -1), NEON);
};
const stalls = () => {
  const goods = ["Crate", "Hay Bale", "Apple Block", "Green Neon", "Chest"];
  for (let x = 36, n = 0; x <= 62; x += 5, n++) for (const s of [-1, 1]) {
    const z = 3 * s, zi = z - 2 * s;
    F(x, Y + 1, z, x, Y + 3, z, PG); F(x + 3, Y + 1, z, x + 3, Y + 3, z, PG);
    for (let k = 0; k <= 3; k++) F(x + k, Y + 4, Math.min(z, zi), x + k, Y + 4, Math.max(z, zi), (k + n) % 2 ? WW : RW);
    F(x + 1, Y + 1, z, x + 2, Y + 1, z, PLK); F(x + 1, Y + 2, z, x + 1, Y + 2, z, goods[n % goods.length]); F(x + 2, Y + 2, z, x + 2, Y + 2, z, goods[(n + 2) % goods.length]);
    F(x, Y + 3, zi, x, Y + 3, zi, NEON);
  }
};
const hqDecor = () => {
  F(-2, Y + 1, -60, 2, Y + 1, -51, "Red Carpet"); F(-13, Y + 1, -65, -13, Y + 3, -53, "Bookshelf"); F(13, Y + 1, -65, 13, Y + 3, -53, "Bookshelf");
  F(-7, Y + 1, -52, -5, Y + 2, -52, "Noticeboard"); F(5, Y + 1, -52, 7, Y + 1, -52, "Workbench"); F(-2, Y + 1, -57, 2, Y + 1, -57, "Workbench");
  [-6, 6].forEach(x => { F(x, Y + 4, -58, x, Y + 5, -58, "Pine Fence"); F(x, Y + 3, -58, x, Y + 3, -58, NEON) });
  F(-13, Y + 7, -62, -9, Y + 7, -62, "Red Carpet"); F(-2, Y + 7, -64, 2, Y + 7, -64, "Gold Trophy"); F(-10, Y + 13, -60, 10, Y + 13, -60, "Red Carpet");
  [-8, 8].forEach(x => { F(x, Y + 10, -58, x, Y + 11, -58, "Pine Fence"); F(x, Y + 9, -58, x, Y + 9, -58, NEON); F(x, Y + 3, -64, x, Y + 3, -64, NEON) });
  F(-1, Y - 7, -61, 1, Y - 7, -61, "Red Carpet"); F(-3, Y - 7, -60, -3, Y - 6, -60, "Chest"); F(3, Y - 7, -60, 3, Y - 6, -60, "Bookshelf"); F(0, Y - 5, -58, 0, Y - 5, -58, NEON);   // secret room
};
const mansionDecor = () => {
  F(-66, Y + 1, -1, -48, Y + 1, 1, "Red Carpet"); F(-67, Y + 1, -3, -67, Y + 3, 3, WH); F(-67, Y + 1, 0, -67, Y + 1, 0, "Furnace"); F(-66, Y + 1, -8, -50, Y + 3, -8, "Bookshelf");
  F(-56, Y + 1, -7, -56, Y + 1, -7, "Gold Trophy"); F(-62, Y + 1, 6, -60, Y + 1, 6, "Red Bed"); F(-64, Y + 1, 5, -64, Y + 2, 5, PG); F(-65, Y + 3, 4, -63, Y + 3, 6, PL); F(-64, Y + 4, 5, -64, Y + 5, 5, PL); F(-64, Y + 6, 5, -64, Y + 6, 5, BG);
  F(-66, Y + 1, 4, -62, Y + 1, 4, "Red Neon"); F(-57, Y + 1, 0, -57, Y + 2, 0, "Red Wool"); F(-58, Y + 1, 0, -58, Y + 1, 0, BG);                         // Santa's chair
  [[-60, -4], [-60, 4], [-52, -4], [-52, 4]].forEach(([x, c]) => { F(x, Y + 4, c, x, Y + 5, c, "Pine Fence"); F(x, Y + 3, c, x, Y + 3, c, NEON) });
  F(-67, Y + 1, 13, -65, Y + 1, 19, "Hay Bale"); F(-60, Y + 1, 13, -60, Y + 1, 19, "Crate"); F(-68, Y + 1, 20, -52, Y + 1, 20, "Pine Fence");
};
const factoryDecor = () => {
  F(-12, Y + 1, 59, 12, Y + 1, 59, "Gray Wool"); for (let x = -11; x <= 11; x += 4) F(x, Y + 1, 59, x, Y + 1, 59, NEON);
  [["Workbench", -11], ["Furnace", -7], ["Potion Table", -3], ["Artisan Bench", 3], ["Kitchen Worktop", 7], ["Workbench", 11]].forEach(([b, x]) => { F(x, Y + 1, 56, x, Y + 1, 56, b); F(x, Y + 1, 62, x, Y + 1, 62, b == "Furnace" ? "Chest" : "Crate") });
  [-9, -5, -1, 3, 7].forEach((x, i) => F(x, Y + 2, 59, x, Y + 2, 59, PRESENTS4[i % 4]));                                                                // finished gifts riding the belt
  F(-13, Y + 1, 53, -13, Y + 3, 64, "Bookshelf"); F(13, Y + 1, 53, 13, Y + 3, 64, "Crate"); F(-6, Y + 8, 55, 6, Y + 8, 55, NEON);
};
const shopDecor = (i, x, c) => {
  const k = [["Chest", "Gold Trophy"], ["Bookshelf", "Red Carpet"], ["Crate", "Hay Bale"], ["Gold Trophy", "Block of Gold"], ["Workbench", "Furnace"], ["Red Neon", "Green Neon"]][i];
  F(x - 1, Y + 1, c - 1, x + 1, Y + 1, c - 1, PLK); F(x - 2, Y + 1, c - 2, x - 2, Y + 2, c - 2, k[0]); F(x + 2, Y + 1, c - 2, x + 2, Y + 2, c - 2, k[1]); F(x, Y + 3, c, x, Y + 3, c, NEON);
  F(x - 1, Y + 1, c + 1, x + 1, Y + 1, c + 1, "Red Carpet"); F(x - 3, Y + 2, c, x - 3, Y + 3, c, "Light Blue Glass"); F(x + 3, Y + 2, c, x + 3, Y + 3, c, "Light Blue Glass");
};
const portal = i => {
  const x = PX[i], c = PZ[i], a = ab(x) < ab(c) ? 1 : 0, b = 1 - a, t = G[i][1], pt = PORTAL[t] || "White Portal", base = i == 29 ? BG : i % 2 ? GW : RW;
  F(x - 3, Y, c - 3, x + 3, Y, c + 3, WH); F(x - 2, Y, c - 2, x + 2, Y, c + 2, base); F(x - 1, Y, c - 1, x + 1, Y, c + 1, "White Neon");
  for (const s of [-1, 1]) {
    const px = x + 2 * a * s, pz = c + 2 * b * s, ex = x + 3 * a * s, ez = c + 3 * b * s;
    F(px, Y + 1, pz, px, Y + 2, pz, WH); for (let k = 3; k <= 6; k++) F(px, Y + k, pz, px, Y + k, pz, k % 2 ? WW : RW); F(px, Y + 7, pz, px, Y + 7, pz, IB);   // candy-striped column
    F(ex, Y + 1, ez, ex, Y + 1, ez, IB); F(ex, Y + 2, ez, ex, Y + 2, ez, NEON); F(ex + b * s, Y + 1, ez + a * s, ex + b * s, Y + 1, ez + a * s, PL);              // buttress, lamp, holly
    F(x + a * s, Y + 6, c + b * s, x + a * s, Y + 6, c + b * s, IB);                                                                                            // rounds the arch
  }
  F(x - 2 * a, Y + 8, c - 2 * b, x + 2 * a, Y + 8, c + 2 * b, IB); F(x - a, Y + 9, c - b, x + a, Y + 9, c + b, WW); F(x, Y + 10, c, x, Y + 10, c, BG);
  F(x - a, Y + 7, c - b, x + a, Y + 7, c + b, PL); F(x, Y + 7, c, x, Y + 7, c, RW);                                                                              // holly garland
  F(x - a, Y + 1, c - b, x + a, Y + 5, c + b, pt); F(x, Y + 6, c, x, Y + 6, c, pt);                                                                              // the portal itself
};
const marker = (z, k, x, c) => {
  const kind = k == 3 ? 9 : (z.i + k) % 4;
  F(x - 2, Y, c - 2, x + 2, Y, c - 2, NEON); F(x - 2, Y, c + 2, x + 2, Y, c + 2, NEON); F(x - 2, Y, c - 1, x - 2, Y, c + 1, NEON); F(x + 2, Y, c - 1, x + 2, Y, c + 1, NEON);   // glowing pad
  if (kind == 9) { F(x - 1, Y + 1, c - 1, x + 1, Y + 3, c + 1, "Yellow Neon"); F(x, Y + 1, c - 1, x, Y + 3, c + 1, BG); F(x - 1, Y + 1, c, x + 1, Y + 3, c, BG); F(x, Y + 4, c, x, Y + 4, c, "Beacon"); F(x, Y + 5, c, x, Y + 5, c, BG) }
  else if (kind == 0) { F(x - 1, Y + 1, c - 1, x + 1, Y + 2, c + 1, "Red Neon"); F(x, Y + 3, c, x, Y + 4, c, "Green Neon"); F(x, Y + 5, c, x, Y + 5, c, BG); F(x - 1, Y + 3, c, x - 1, Y + 3, c, "Cyan Neon") }
  else if (kind == 1) snowman(x, c);
  else if (kind == 2) { candyLamp(x, c, 1); F(x - 1, Y + 1, c + 1, x - 1, Y + 2, c + 1, "Crate"); F(x - 1, Y + 1, c - 1, x - 1, Y + 1, c - 1, "Green Neon") }
  else { F(x - 1, Y + 1, c - 1, x, Y + 1, c, "Crate"); F(x + 1, Y + 1, c, x + 1, Y + 1, c, "Chest"); F(x, Y + 2, c - 1, x, Y + 2, c - 1, "Crate"); F(x - 1, Y + 1, c + 1, x - 1, Y + 1, c + 1, "Hay Bale"); F(x, Y + 3, c - 1, x, Y + 3, c - 1, NEON); F(x, Y + 1, c + 1, x + 1, Y + 2, c + 1, PRESENTS4[z.i % 4]) }
};

/* ---- floating text above portals and landmarks (nameTagInfo on an invisible Person mesh) ---- */
const holo = (name, sub, x, y, c, col, size) => {
  const e = ty(() => api.attemptCreateMeshEntity("Person", { size: .05, pose: "standing", hideDist: 90 }, name));
  if (e === null || e === undefined) return null;
  ty(() => api.setPosition(e, x, y, c));
  ty(() => api.setTargetedPlayerSettingForEveryone(e, "opacity", 0, true));
  ty(() => api.setTargetedPlayerSettingForEveryone(e, "nameTagInfo", {
    content: [{ str: name, style: { color: col || "gold", fontSize: size || "24px", fontWeight: "bold" } }],
    subtitle: sub ? [{ str: sub, style: { color: "white", fontSize: "14px" } }] : undefined,
    backgroundColor: "rgba(8,16,40,0.6)", border: { colour: col || "gold", style: "glow" }
  }, true));
  return e;
};
const emitter = (x, y, c, col, wide) => {
  const e = ty(() => api.attemptCreateMeshEntity("ParticleEmitter", {
    texture: "square_particle", minLifeTime: 1.2, maxLifeTime: 2.2, minEmitPower: .2, maxEmitPower: .6, minSize: .25, maxSize: .45, gravity: [0, .6, 0],
    velocityGradients: [{ timeFraction: 0, factor: 1, factor2: 1 }], colorGradients: [{ timeFraction: 0, minColor: [col[0], col[1], col[2], 1], maxColor: [255, 255, 255, 1] }, { timeFraction: 1, minColor: [col[0], col[1], col[2], 0] }],
    blendMode: 2, height: 5, width: wide ? 3 : .4, depth: wide ? .4 : 3, emitRate: 10, hideDist: 50
  }));
  if (e !== null && e !== undefined) ty(() => api.setPosition(e, x, y, c));
};
let labelsMade = 0; const LABEL = {};
const spawnLabels = () => {
  if (labelsMade) return; labelsMade = 1;
  for (let i = 0; i < 30; i++) {
    const t = G[i][1], col = PCOL[t] || [255, 255, 255], css = "rgb(" + col.join(",") + ")", x = PX[i] + .5, c = PZ[i] + .5, wide = ab(PX[i]) < ab(PZ[i]) ? 1 : 0;
    LABEL[i] = holo((i + 1) + ". " + G[i][0].toUpperCase(), G[i][3], x, Y + 12.5, c, css, "22px");
    emitter(x, Y + 3.5, c, col, wide);
  }
  [["CHRISTMAS BLOXD 3.0", "Welcome to the North Pole!  Type !help", 0, Y + 17, 18, "gold", "34px"], ["MARKETPLACE", "Shops, Lucky Presents, cosmetics", 36, Y + 9, 0, "lightgreen", "24px"],
   ["HEADQUARTERS", "Quests - Leaderboards - Secrets", 0, Y + 24, -48, "aqua", "26px"], ["TOY FACTORY", "Santa's workshop and candy factory", 0, Y + 21, 50, "orange", "24px"],
   ["SANTA'S MANSION", "Say hello to Santa", -44, Y + 14, 0, "tomato", "24px"], ["FROZEN MOUNTAINS", "Climb to the summit for a legendary present", 50, Y + 27, -45, "lightblue", "24px"],
   ["GINGERBREAD DISTRICT", "Sweet presents inside", -48, Y + 10, 50, "pink", "24px"], ["EVENT STAGE", "Events and announcements", -18, Y + 11, 14, "yellow", "22px"],
   ["CLOCK TOWER", "", -33, Y + 27, -33, "white", "22px"], ["WINTER FOUNTAIN", "", 33, Y + 12, 33, "aqua", "22px"], ["CHAPEL", "", -33, Y + 20, 34, "white", "22px"]].forEach(l => holo(l[0], l[1], l[2], l[3], l[4], l[5], l[6]));
};

/* ---- fireworks, arrows, atmosphere ---- */
const fw = (id, preset) => { const p = ty(() => api.getPosition(id)); if (p) ty(() => api.playParticleEffect({ presetId: preset || "redFirecrackerLarge", pos1: [p[0] - .5, p[1] + 1, p[2] - .5], pos2: [p[0] + .5, p[1] + 2, p[2] + .5] })) };
const arrow = (id, t) => ty(() => api.setClientOption(id, "groundArrowPath", t ? { target: t, colour: "gold" } : null));
const atmos = (id, on) => ty(() => api.setClientOptions(id, { fogColourOverride: on ? "#e6f2ff" : null, cantChangeError: "This world is protected. Ask an admin for builder rights." }));

/* ---- builder / cheat tools (admin and trusted builders) ---- */
let BUILDALL = 0; const BLDN = {};
const bldLoad = () => { const r = ty(() => api.getLobbyDbValue("cb3_bld")); try { (r ? (typeof r == "string" ? JSON.parse(r) : r) : []).forEach(n => BLDN[n] = 1) } catch (e) {} };
const bldSave = () => ty(() => api.setLobbyDbValue("cb3_bld", JSON.stringify(Object.keys(BLDN))));
let bldLoaded = 0;
const canBuild = id => { if (!bldLoaded) { bldLoaded = 1; bldLoad() } return !!(admin(id) || BUILDALL || (BLDN[nm(id)] && ty(() => api.playerIsLoggedIn(id)))) };
const relN = (tok, base) => { if (tok == null) return NaN; if (tok[0] == "~") return Math.floor(base + (tok.length > 1 ? +tok.slice(1) : 0)); return Math.floor(+tok) };
const blockOK = n => {
  const spot = airSpot();
  if (!spot) return true;                                                      // cannot test safely right now: allow, pump has fallbacks
  const [px, py, pz] = spot;
  ty(() => api.setBlock(px, py, pz, n));
  const r = ty(() => api.getBlock(px, py, pz));
  ty(() => api.setBlock(px, py, pz, AR));                                      // spot is verified air: restoring air is exact
  return !!r && r !== AR && r !== "Unloaded";
};
const cmd3 = (id, c, a, s, d) => {
  const isA = admin(id), ok = () => { if (isA) return 1; m(id, "Admin only.", "tomato"); return 0 };
  const set = (o, v) => ty(() => api.setClientOption(id, o, v));
  const p = ty(() => api.getPosition(id)) || [0, Y, 0];
  switch (c) {
    case "cheats": m(id, "Builder: !build !fly   Admin: !god !speed N !jump N !jet !reach N !grav N !instabreak !heal !tp x y z !tpto P !bring P !item name N !set x y z block !fill x1 y1 z1 x2 y2 z2 block !builder add|remove|list name !buildall on|off !night !day (use ~ for relative coords)", "aqua"); return 1;
    case "build": case "fly": {
      if (!canBuild(id)) { m(id, "You are not a builder. Ask an admin: !builder add " + nm(id), "tomato"); return 1 }
      s.ch = !s.ch; ty(() => api.setClientOptions(id, c == "build" ? { creative: s.ch, canChange: true, blockReach: s.ch ? 20 : 6 } : { creative: s.ch }));
      m(id, (c == "build" ? "Build mode " : "Fly mode ") + (s.ch ? "ON: place and break anywhere, infinite blocks, fly with double-tap jump." : "OFF."), "lightgreen"); return 1;
    }
    case "god": if (ok()) { s.god = !s.god; set("invincible", s.god); m(id, "God mode " + (s.god ? "ON" : "OFF"), "lightgreen") } return 1;
    case "speed": if (ok()) { const n = +a[1]; if (!(n >= .1 && n <= 10)) m(id, "!speed 0.1-10", "tomato"); else { s.spdOn = 0; set("speedMultiplier", n); m(id, "Speed x" + n, "lightgreen") } } return 1;
    case "jump": if (ok()) { const n = +a[1]; if (!(n >= 1 && n <= 40)) m(id, "!jump 1-40 (default 8)", "tomato"); else { set("jumpAmount", n); m(id, "Jump power " + n, "lightgreen") } } return 1;
    case "jet": if (ok()) { s.jet = !s.jet; set("jumpHoldThrust", s.jet ? { maxUpSpeed: 8, force: 36 } : null); m(id, "Jetpack " + (s.jet ? "ON: hold jump in the air" : "OFF"), "lightgreen") } return 1;
    case "reach": if (ok()) { const n = +a[1]; if (!(n >= 0 && n <= 20)) m(id, "!reach 0-20", "tomato"); else { set("blockReach", n); m(id, "Reach " + n, "lightgreen") } } return 1;
    case "grav": if (ok()) { const n = +a[1]; if (!(n >= 0 && n <= 3)) m(id, "!grav 0-3 (1 = normal)", "tomato"); else { set("gravityMultiplier", n); m(id, "Gravity x" + n, "lightgreen") } } return 1;
    case "instabreak": if (ok()) { s.ib = !s.ib; set("ttbMultiplier", s.ib ? 0 : 1); m(id, "Instant break " + (s.ib ? "ON" : "OFF"), "lightgreen") } return 1;
    case "heal": if (ok()) { ty(() => api.setHealth(id, 100)); m(id, "Healed.", "lightgreen") } return 1;
    case "tp": if (ok()) { const x = relN(a[1], p[0]), y = relN(a[2], p[1]), z = relN(a[3], p[2]); if ([x, y, z].some(isNaN)) m(id, "!tp x y z  (~ = relative)", "tomato"); else tp(id, x + .5, y, z + .5) } return 1;
    case "tpto": if (ok()) { const t = findP(a[1]); if (!t) m(id, "Player not found.", "tomato"); else { const q = ty(() => api.getPosition(t)); if (q) tp(id, q[0], q[1], q[2]) } } return 1;
    case "bring": if (ok()) { const t = findP(a[1]); if (!t) m(id, "Player not found.", "tomato"); else tp(t, p[0], p[1], p[2]) } return 1;
    case "item": if (ok()) { const n = Math.max(1, Math.min(999, Math.floor(+a[a.length - 1]) || 1)), nameT = (isNaN(+a[a.length - 1]) ? a.slice(1) : a.slice(1, -1)).join(" "); if (!nameT) m(id, "!item <name> [amount]", "tomato"); else { give(id, nameT, n); m(id, "Gave " + n + " " + nameT, "lightgreen") } } return 1;
    case "set": case "fill": {
      if (!ok()) return 1;
      const n = c == "set" ? 4 : 7, bn = a.slice(n).join(" "), v = [relN(a[1], p[0]), relN(a[2], p[1]), relN(a[3], p[2])];
      if (c == "fill") v.push(relN(a[4], p[0]), relN(a[5], p[1]), relN(a[6], p[2])); else v.push(v[0], v[1], v[2]);
      if (v.some(isNaN) || !bn) return m(id, c == "set" ? "!set x y z <block>" : "!fill x1 y1 z1 x2 y2 z2 <block>", "tomato"), 1;
      const x1 = Math.min(v[0], v[3]), x2 = Math.max(v[0], v[3]), y1 = Math.min(v[1], v[4]), y2 = Math.max(v[1], v[4]), z1 = Math.min(v[2], v[5]), z2 = Math.max(v[2], v[5]), vol = (x2 - x1 + 1) * (y2 - y1 + 1) * (z2 - z1 + 1);
      if (vol > 300000) return m(id, "Too big: max 300000 blocks (" + vol + ").", "tomato"), 1;
      if (!blockOK(bn)) return m(id, "Unknown block name: " + bn + " (see bloxd.io/docs/block-names)", "tomato"), 1;
      F(x1, y1, z1, x2, y2, z2, bn); m(id, "Placing " + vol + " blocks of " + bn + " (queued, builds over a few seconds).", "lightgreen"); return 1;
    }
    case "builder": {
      if (!ok()) return 1; const w = a[1], t = a.slice(2).join(" ");
      if (w == "list") m(id, "Builders: " + (Object.keys(BLDN).join(", ") || "none")); else if ((w == "add" || w == "remove") && t) { if (w == "add") BLDN[t] = 1; else delete BLDN[t]; bldSave(); m(id, w + " builder " + t + " (they must be logged in)", "lightgreen") } else m(id, "!builder add|remove|list <name>", "tomato");
      return 1;
    }
    case "buildall": if (ok()) { BUILDALL = a[1] == "on" ? 1 : 0; bc("Build rights for everyone are now " + (BUILDALL ? "ON" : "OFF"), "yellow") } return 1;
    case "night": case "day": if (ok()) { Object.keys(P).forEach(i => ty(() => c == "night" ? api.setClientOptions(i, { skyLightColourOverride: "#1a2448", ambientLightColourOverride: "#3a4a80" }) : api.setClientOptions(i, { skyLightColourOverride: null, ambientLightColourOverride: null }))); m(id, "Lighting: " + c, "lightgreen") } return 1;
    case "atmosphere": s.at2 = a[1] != "off"; atmos(id, s.at2); m(id, "Winter fog " + (s.at2 ? "on" : "off"), "aqua"); return 1;
  }
  return 0;
};
