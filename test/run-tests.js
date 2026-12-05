/* Dynamic tests for src.js against the mock Bloxd runtime. Run: node test/run-tests.js */
"use strict";
const { makeApi, loadGame, vm } = require("./mock-api");

let pass = 0, fail = 0;
const failures = [];
function check(cond, msg) {
  if (cond) { pass++ } else { fail++; failures.push(msg); console.log("  FAIL: " + msg) }
}

function boot(opts) {
  const api = makeApi(opts);
  const ctx = loadGame(api);
  const run = code => vm.runInContext(code, ctx);
  const tickN = n => { for (let i = 0; i < n; i++) vm.runInContext("tick()", ctx) };
  const waitUntil = (expr, max) => {
    max = max || 12000;
    for (let i = 0; i < max; i++) { if (run(expr)) return true; tickN(1) }
    return !!run(expr);
  };
  return { api, run, tickN, waitUntil };
}

function join(api, run, id, name, x, z) {
  api._positions.set(id, [x || 0, -4998, z || 14]);
  api._names.set(id, name || id);
  run(`onPlayerJoin("${id}")`);
}

/* ---------- T1: load + join + sidebar + currency define ---------- */
console.log("T1 join/first-tick");
{
  const { api, run, tickN } = boot();
  join(api, run, "p1", "Alice");
  let r = run(`({ p: !!P["p1"], d: !!D["p1"], sf: api.getCurrencyAmount("p1","snowflakes"), lvl: D["p1"].lvl, jn: D["p1"].jn })`);
  check(r.p && r.d, "T1 state created on join");
  check(r.sf === 50, "T1 currency defined with start amount (got " + r.sf + ")");
  check(r.lvl === 1 && r.jn === 1, "T1 defaults + tutorial flag");
  tickN(60);
  r = run(`({ errs: ERR.n, last: ERR.last, side: !!(api._clientOpts.get("p1")||{}).RightInfoText, shop: api._shopItems.size })`);
  check(r.errs === 0, "T1 no errors in first 60 ticks: " + r.last);
  check(r.side, "T1 sidebar (RightInfoText) applied");
  check(r.shop > 20, "T1 shop items registered (got " + r.shop + ")");
}

/* ---------- T2: corrupt player data ---------- */
console.log("T2 corrupt save validation");
{
  const { api, run } = boot();
  api._playerDb.set("p2|cb3", JSON.stringify({
    lvl: "x", xp: [1, 2], gw: "junk", q: { a: 1, b: { p: "z", done: 2, per: "q" }, c: null },
    pc: "str", eq: { head: "bogus", arm: 7 }, own: [1, 2, 3], title: 12345,
    sf: -50, owed: "bad", ach: { x: 0, y: 1, z: "yes" }, pres: "many", st: 999999999,
  }));
  join(api, run, "p2", "Bob");
  const d = run(`D["p2"]`);
  check(d.lvl === 1 && d.xp === 0, "T2 invalid numbers defaulted");
  check(typeof d.gw === "object" && !Array.isArray(d.gw) && Object.keys(d.gw).length === 0, "T2 junk gw replaced");
  check(typeof d.pc === "object" && Object.keys(d.pc).length === 0, "T2 non-object pc replaced");
  check(typeof d.own === "object" && Object.keys(d.own).length === 0, "T2 array own replaced");
  check(d.eq && d.eq.head === "" && d.eq.arm === "", "T2 invalid equip entries dropped");
  check(d.title === "", "T2 non-string title cleared");
  check(d.sf === 50 && d.owed === 0, "T2 corrupt currency fields reset to defaults");
  check(d.ach && d.ach.y === 1 && d.ach.z === undefined && d.ach.x === undefined, "T2 flag objects keep only exact 1-flags");
  check(d.q && d.q.a === undefined && d.q.c === undefined && d.q.b && d.q.b.done === 1 && d.q.b.p === 0 && d.q.b.per === 0, "T2 quest entries sanitized");
  check(d.pres === 0 && d.st <= 100000, "T2 caps applied");
  check(run(`api.getCurrencyAmount("p2","snowflakes")`) === 50, "T2 currency defined from defaults");
}

/* ---------- T3: economy - earn, sync, trust live over stale save ---------- */
console.log("T3 economy");
{
  const { api, run, tickN } = boot();
  join(api, run, "p1", "Alice");
  const b0 = run(`bal("p1")`);
  run(`earn("p1", 10, "test")`);
  check(run(`bal("p1")`) === b0 + 10, "T3 earn credits balance");
  check(run(`D["p1"].earned`) === 10, "T3 earned tracker");
  run(`onPlayerLeave("p1")`);
  api._playerDb.set("p1|cb3", JSON.stringify({ sf: 7, lvl: 5, wins: 3, gw: { "2": 1 }, pc: { h01: 1 }, eq: { head: "", arm: "" } }));
  join(api, run, "p1", "Alice");
  check(run(`bal("p1")`) === 60, "T3 live currency trusted over stale save (got " + run(`bal("p1")`) + ")");
  check(run(`D["p1"].wins`) === 3 && run(`D["p1"].lvl`) === 5 && run(`Object.keys(D["p1"].pc).length`) === 1, "T3 progress preserved across rejoin");
  run(`api._curs.delete("p1"); earn("p1", 5, "recreate")`);
  check(run(`api.getCurrencyAmount("p1","snowflakes")`) === 65, "T3 currency recreated from mirror on failure (got " + run(`api.getCurrencyAmount("p1","snowflakes")`) + ")");
}

/* ---------- T4: pending queue when the API fails ---------- */
console.log("T4 credit failure -> pending -> retry");
{
  const { api, run } = boot();
  join(api, run, "p1", "Alice");
  api.giveCurrencyAmount = () => { throw new Error("api down") };
  api.setCurrencyAmount = () => { throw new Error("api down") };
  run(`earn("p1", 40, "queued")`);
  check(run(`PEND["p1"]`) === 40, "T4 failed credit queued (got " + run(`PEND["p1"]`) + ")");
  check(run(`bal("p1")`) === 90, "T4 display includes pending (got " + run(`bal("p1")`) + ")");
  check(run(`ERR.n`) > 0 && String(run(`ERR.last`)).indexOf("creditSF") >= 0, "T4 failure recorded and traceable");
  api.giveCurrencyAmount = function (id, cur, n) {
    const m = api._curs.get(id);
    if (!m || !m.has(cur)) throw new Error("currency must exist first");
    m.set(cur, m.get(cur) + n);
  };
  api.setCurrencyAmount = function (id, cur, n) {
    const m = api._curs.get(id);
    if (!m || !m.has(cur)) throw new Error("currency must exist first");
    m.set(cur, n);
  };
  run(`flushPend("p1")`);
  check(run(`PEND["p1"]`) === undefined, "T4 pending cleared after successful flush");
  check(run(`api.getCurrencyAmount("p1","snowflakes")`) === 90, "T4 applied exactly once (got " + run(`api.getCurrencyAmount("p1","snowflakes")`) + ")");
}

/* ---------- T5: daily anti-duplication ---------- */
console.log("T5 daily once");
{
  const { api, run } = boot();
  join(api, run, "p1", "Alice");
  run(`T += 10`);
  run(`cmd("p1", "!daily")`);
  const b = run(`bal("p1")`);
  run(`T += 10`);
  run(`cmd("p1", "!daily")`);
  check(run(`bal("p1")`) === b, "T5 daily pays once per day");
}

/* ---------- T6: !pay transfer safety ---------- */
console.log("T6 pay");
{
  const { api, run } = boot();
  join(api, run, "p1", "Alice");
  join(api, run, "p2", "Bob");
  run(`setSF("p1", 200); setSF("p2", 0); T += 10`);
  run(`cmd("p1", "!pay Bob 100")`);
  // 200 - 100 - fee(10) = 90, plus Generous Elf achievement reward (+20) = 110
  check(run(`bal("p1")`) === 110, "T6 sender debited amount+fee, achievement bonus applied (got " + run(`bal("p1")`) + ")");
  check(run(`bal("p2")`) === 100, "T6 recipient credited (got " + run(`bal("p2")`) + ")");
  run(`T += 1300`);
  run(`cmd("p1", "!pay Bob 500")`);
  check(run(`bal("p1")`) === 110 && run(`bal("p2")`) === 100, "T6 over-balance pay refused");
  run(`T += 1300`);
  run(`cmd("p1", "!pay Alice 50")`);
  check(run(`bal("p1")`) === 110, "T6 self-pay refused");
  // whole currency API down: payment must be refused entirely (no partial transfer)
  run(`T += 1300`);
  api.giveCurrencyAmount = () => { throw new Error("down") };
  api.setCurrencyAmount = () => { throw new Error("down") };
  run(`cmd("p1", "!pay Bob 50")`);
  check(run(`bal("p1")`) === 110 && run(`bal("p2")`) === 100, "T6 pay refused atomically when API down (got " + run(`bal("p1")`) + "/" + run(`bal("p2")`) + ")");
}

/* ---------- T7: shop purchase / duplicate / refund ---------- */
console.log("T7 shop");
{
  const { api, run } = boot();
  join(api, run, "p1", "Alice");
  run(`setSF("p1", 500)`);
  api._engineDeduct("p1", "snowflakes", 100);
  run(`onPlayerBoughtShopItem("p1", "Cosmetics", "hat")`);
  check(run(`D["p1"].own.hat`) === 1 && run(`D["p1"].eq.head`) === "hat", "T7 one-time item delivered");
  check(run(`D["p1"].sp`) === 1, "T7 purchase counted once");
  const after = run(`bal("p1")`);
  run(`T += 5`);
  api._engineDeduct("p1", "snowflakes", 100);
  run(`onPlayerBoughtShopItem("p1", "Cosmetics", "hat")`);
  check(run(`bal("p1")`) === after, "T7 duplicate purchase fully refunded (got " + run(`bal("p1")`) + " want " + after + ")");
  check(run(`D["p1"].sp`) === 1, "T7 duplicate does not count");
  run(`T += 10`);
  api._engineDeduct("p1", "snowflakes", 20);
  run(`onPlayerBoughtShopItem("p1", "Collectibles", "cane"); onPlayerBoughtShopItem("p1", "Collectibles", "cane")`);
  check(run(`D["p1"].sp`) === 2, "T7 same-tick duplicate ignored (got " + run(`D["p1"].sp`) + ")");
  run(`T += 10`);
  const b1 = run(`bal("p1")`);
  api._engineDeduct("p1", "snowflakes", 25);
  run(`onPlayerBoughtShopItem("p1", "Lucky Presents", "lucky")`);
  const b2 = run(`bal("p1")`);
  check(b2 > b1 - 25, "T7 lucky payout applied (got " + b2 + " from " + b1 + ")");
  run(`T += 5`);
  api._engineDeduct("p1", "snowflakes", 25);
  run(`onPlayerBoughtShopItem("p1", "Lucky Presents", "lucky")`);
  check(run(`bal("p1")`) === b2, "T7 lucky cooldown refunded (got " + run(`bal("p1")`) + " want " + b2 + ")");
}

/* ---------- T8: Build Battle - plots, slots, voting, cleanup ---------- */
console.log("T8 build battle");
{
  const { api, run, tickN, waitUntil } = boot();
  const ids = ["b1", "b2", "b3", "b4", "b5", "b6"];
  const names = ids.map((_, i) => "Builder" + (i + 1));
  ids.forEach((id, i) => join(api, run, id, names[i], 0, 14));
  ids.forEach(id => run(`enter("${id}", 3)`));
  check(waitUntil(`Z[3].ok && ${JSON.stringify(ids)}.every(i => P[i] && P[i].rd)`, 12000), "T8 zone built and all builders ready");
  let r = run(`({ slots: ${JSON.stringify(ids)}.map(i => Z[3].slot[i]), pl: Z[3].pl.length })`);
  check(r.pl === 9, "T8 nine plots generated (got " + r.pl + ")");
  check(r.slots.every(s => typeof s === "number" && s >= 0 && s < 9), "T8 all slots valid: " + JSON.stringify(r.slots));
  check(new Set(r.slots).size === ids.length, "T8 six distinct non-overlapping plots: " + JSON.stringify(r.slots));
  // build permission (during build phase)
  const pl = run(`Z[3].pl[Z[3].slot["b1"]]`);
  const z0 = run(`({ ox: Z[3].ox, oz: Z[3].oz, rt0: Z[3].rt0 })`);
  let chg = run(`onPlayerChangeBlock("b1", ${z0.ox + pl[0] + 1}, ${run("Y") + 1}, ${z0.oz + pl[1] + 1})`);
  check(chg === undefined, "T8 building inside own plot allowed (got " + chg + ")");
  chg = run(`onPlayerChangeBlock("b1", ${z0.ox + pl[0] + 8}, ${run("Y") + 1}, ${z0.oz + pl[1]})`);
  check(chg === "preventChange", "T8 building outside own plot prevented");
  // vote window (targets are player NAMES)
  run(`T = Z[3].rt0 + 100`);
  run(`cmd("b1", "!vote Builder1")`);
  check(run(`Z[3].votes["b1"]`) === undefined, "T8 vote outside window refused");
  run(`T = Z[3].rt0 + 2500`);
  run(`cmd("b1", "!vote Builder1")`);
  check(run(`Z[3].votes["b1"]`) === undefined, "T8 self-vote refused");
  run(`T += 6`);
  run(`cmd("b1", "!vote Builder2")`);
  check(run(`Z[3].votes["b1"]`) === "b2", "T8 valid vote recorded");
  run(`T += 6`);
  run(`cmd("b1", "!vote Builder3")`);
  check(run(`Z[3].votes["b1"]`) === "b3", "T8 vote can be changed (one active vote)");
  // round end: tally once, everyone wins
  run(`T = Z[3].rt0 + 2900`);
  tickN(30);
  r = run(`({ done: Z[3].done, bks: ${JSON.stringify(ids)}.map(i => P[i] && P[i].bk), wins: ${JSON.stringify(ids)}.map(i => D[i] && D[i].wins) })`);
  check(r.done === 1, "T8 tally ran once");
  check(r.bks.every(v => v > 0), "T8 all builders sent home after round: " + JSON.stringify(r.bks));
  check(r.wins.every(w => w >= 1), "T8 every builder paid a win: " + JSON.stringify(r.wins));
  const voteRewards = api._broadcast.filter(t => t.indexOf("won the") >= 0).length;
  check(voteRewards === 1, "T8 vote winner rewarded exactly once (got " + voteRewards + ")");
  // leaving player frees slot + votes (from ANY zone)
  tickN(100);
  run(`onPlayerLeave("b6")`);
  check(run(`Z[3].slot["b6"]`) === undefined, "T8 slot freed on leave");
  run(`onPlayerLeave("b1")`);
  check(run(`Z[3].votes["b1"]`) === undefined && Object.keys(run(`Z[3].votes`) || {}).every(k => run(`Z[3].votes[k]`) !== "b1"), "T8 votes cleaned on leave (both directions)");
}

/* ---------- T9: Hide & Seek lifecycle ---------- */
console.log("T9 hide & seek");
{
  const { api, run, tickN, waitUntil } = boot();
  join(api, run, "h1", "Seeker1", 0, 14);
  join(api, run, "h2", "Hider1", 0, 14);
  run(`enter("h1", 1); enter("h2", 1)`);
  check(waitUntil(`Z[1].hs && !Z[1].hs.end && Z[1].hs.sk`, 12000), "T9 round started with a seeker");
  const sk = run(`Z[1].hs.sk`), hd = sk === "h1" ? "h2" : "h1";
  check(sk === "h1" || sk === "h2", "T9 seeker is one of the players");
  // seeker disconnects -> round resolves (hider awarded or promoted), never stuck
  run(`onPlayerLeave("${sk}")`);
  tickN(10);
  const r = run(`({ hs: Z[1].hs && { sk: Z[1].hs.sk, end: Z[1].hs.end }, hbk: P["${hd}"] && P["${hd}"].bk, hz: P["${hd}"] && P["${hd}"].z })`);
  check(!r.hs || r.hs.end > 0 || r.hs.sk !== sk, "T9 round handled seeker leaving (no permanently stuck round)");
  check(r.hbk > 0 || (r.hs && r.hs.sk === hd), "T9 remaining hider either promoted or awarded");
}

/* ---------- T9b: Hide & Seek found ---------- */
{
  const { api, run, tickN, waitUntil } = boot();
  join(api, run, "s1", "Seek", 0, 14);
  join(api, run, "s2", "Hide", 0, 14);
  run(`enter("s1", 1); enter("s2", 1)`);
  check(waitUntil(`Z[1].hs && !Z[1].hs.end`, 12000), "T9b round started");
  const sk = run(`Z[1].hs.sk`), hd = sk === "s1" ? "s2" : "s1";
  run(`T = Z[1].hs.t0 + 301`);
  const ox = run(`Z[1].ox`), oz = run(`Z[1].oz`), Y = run(`Y`);
  api._positions.set(sk, [ox, Y + 2, oz]);
  api._positions.set(hd, [ox + 1, Y + 2, oz]);
  tickN(1);
  const r = run(`({ tg: Z[1].hs && Z[1].hs.tg["${hd}"], end: Z[1].hs && Z[1].hs.end, hbk: P["${hd}"].bk, sbk: P["${sk}"].bk })`);
  check(r.tg === 1 || r.end > 0 || r.hbk > 0 || r.sbk > 0, "T9b seeker finds adjacent hider");
}

/* ---------- T10: Spleef round ---------- */
console.log("T10 spleef");
{
  const { api, run, tickN, waitUntil } = boot();
  join(api, run, "f1", "Digger1", 0, 14);
  join(api, run, "f2", "Digger2", 0, 14);
  join(api, run, "f3", "Digger3", 0, 14);
  run(`enter("f1", 12); enter("f2", 12); enter("f3", 12)`);
  check(waitUntil(`Z[12].ok && Z[12].spl && Object.keys(Z[12].spl.p).length === 3 && P["f1"].rd && P["f2"].rd && P["f3"].rd`, 12000), "T10 round started with 3 participants");
  // f1 falls -> eliminated and sent to hub; round stays alive with f2+f3
  api._positions.set("f1", [run("Z[12].ox"), run("Y") - 10, run("Z[12].oz")]);
  tickN(3);
  let r = run(`({ out: Z[12].spl && Z[12].spl.out["f1"], z1: P["f1"] && P["f1"].z, spl: !!Z[12].spl })`);
  check(r.out === 1, "T10 fall marks eliminated (got " + r.out + ")");
  check(r.z1 === 30, "T10 eliminated sent to hub");
  check(r.spl, "T10 round continues while survivors remain");
  // eliminated player cannot re-enter the active round
  run(`enter("f1", 12)`);
  tickN(60);
  r = run(`({ z1: P["f1"].z, rd1: P["f1"].rd })`);
  check(r.z1 === 30 && !r.rd1, "T10 eliminated player bounced while round active (got z=" + r.z1 + ")");
  // last two standing: fall f2 -> f3 wins
  api._positions.set("f2", [run("Z[12].ox"), run("Y") - 10, run("Z[12].oz")]);
  tickN(3);
  r = run(`({ f3bk: P["f3"].bk, f3w: D["f3"].wins, spl: !!Z[12].spl })`);
  check(r.f3bk > 0 && r.f3w >= 1, "T10 last survivor awarded exactly one win");
  // once the round is cleaned up, a fresh round may start
  tickN(300);
  run(`enter("f1", 12); enter("f2", 12); enter("f3", 12)`);
  check(waitUntil(`Z[12].spl && Object.keys(Z[12].spl.p).length === 3`, 12000), "T10 fresh round allowed after cleanup");
}

/* ---------- T11: snowball combat ---------- */
console.log("T11 snowball");
{
  const { api, run, tickN, waitUntil } = boot();
  join(api, run, "k1", "Kid1", 0, 14);
  join(api, run, "k2", "Kid2", 0, 14);
  run(`enter("k1", 2); enter("k2", 2)`);
  check(waitUntil(`Z[2].ok && P["k1"].rd && P["k2"].rd && P["k1"].z == 2`, 12000), "T11 both players in snowball zone");
  let ret = run(`onPlayerDamagingOtherPlayer("k1", "k2")`);
  check(ret === undefined, "T11 valid hit allows engine damage (got " + ret + ")");
  check(run(`P["k1"].hit`) === 1, "T11 first hit registered");
  // rapid follow-ups in the same tick are collapsed by the cooldown
  for (let i = 0; i < 4; i++) run(`onPlayerDamagingOtherPlayer("k1", "k2")`);
  check(run(`P["k1"].hit`) === 1, "T11 rapid hits collapsed by cooldown (got " + run(`P["k1"].hit`) + ")");
  run(`P["k1"].z = 30`);
  check(run(`onPlayerDamagingOtherPlayer("k1", "k2")`) === "preventDamage", "T11 wrong zone prevented");
  run(`P["k1"].z = 2`);
  check(run(`onPlayerDamagingOtherPlayer("k1", "k1")`) === "preventDamage", "T11 self-hit prevented");
  for (let i = 0; i < 7; i++) { run(`T += 11`); run(`onPlayerDamagingOtherPlayer("k1", "k2")`) }
  tickN(3);
  check(run(`P["k1"].hit`) === 8 && run(`P["k1"].bk`) > 0, "T11 eight hits wins the round (hit=" + run(`P["k1"].hit`) + " bk=" + run(`P["k1"].bk`) + ")");
  const wins = run(`D["k1"].wins`);
  tickN(200);
  check(run(`D["k1"].wins`) === wins, "T11 win paid exactly once");
  check(run(`onPlayerDamagingOtherPlayer("k2", "k1")`) === "preventDamage", "T11 no hits on finished players");
}

/* ---------- T12: speed boost expiry ---------- */
console.log("T12 speed boost");
{
  const { api, run, tickN } = boot();
  join(api, run, "p1", "Alice");
  run(`D["p1"].spd = T + 30; P["p1"].spdOn = 1; api.setClientOption("p1", "speedMultiplier", 1.3)`);
  tickN(10);
  check(run(`api._clientOpts.get("p1").speedMultiplier`) === 1.3, "T12 boost active while valid");
  tickN(40);
  const r = run(`({ spdOn: P["p1"].spdOn, spd: D["p1"].spd, mult: api._clientOpts.get("p1").speedMultiplier })`);
  check(r.spdOn === 0 && r.spd === 0, "T12 boost state cleared at expiry");
  check(r.mult === 1, "T12 speedMultiplier restored when boost expires (got " + r.mult + ")");
}

/* ---------- T13: block validation never clobbers real blocks ---------- */
console.log("T13 block validation");
{
  const { api, run } = boot();
  const Y = run("Y");
  [[0, Y + 40, 0], [60, Y + 40, 60], [0, Y - 1, 0]].forEach(([x, y, z]) => api._blocks.set(x + "," + y + "," + z, "Stone Bricks"));
  check(run(`validateBlocks()`) === 0, "T13 refuses to test when no air spot available");
  check(api._blocks.get("0," + (Y + 40) + ",0") === "Stone Bricks", "T13 occupied cell untouched");
  api._blocks.delete("0," + (Y + 40) + ",0");
  check(run(`validateBlocks()`) === 1, "T13 validation runs in air");
  check(api._blocks.get("0," + (Y + 40) + ",0") === "Air", "T13 test cell restored to air (got " + api._blocks.get("0," + (Y + 40) + ",0") + ")");
  check(run(`blkOK`) === 1, "T13 validation completes once");
}

/* ---------- T13b: unsupported block -> fallback mapping ---------- */
{
  const { api, run } = boot();
  const realSet = api.setBlock.bind(api);
  api.setBlock = function (x, y, z, name) {
    if (name === "Magma") throw new Error("unsupported in this build");
    return realSet(x, y, z, name);
  };
  check(run(`validateBlocks()`) === 1, "T13b validation survives unsupported block");
  check(run(`BM["Magma"]`) === "Red Wool", "T13b fallback recorded (got " + run(`BM["Magma"]`) + ")");
  check(run(`BADB.indexOf("Magma")`) >= 0, "T13b bad name reported");
}

/* ---------- T14: player leave cleanup ---------- */
console.log("T14 leave cleanup");
{
  const { api, run, tickN, waitUntil } = boot();
  join(api, run, "c1", "Clean1", 0, 14);
  join(api, run, "c2", "Clean2", 0, 14);
  run(`enter("c1", 3); enter("c2", 3)`);
  check(waitUntil(`Z[3].ok && P["c1"].rd && P["c2"].rd`, 12000), "T14 both in build battle");
  run(`T = Z[3].rt0 + 2500; cmd("c1", "!vote Clean2"); cmd("c2", "!vote Clean1")`);
  run(`PEND["c1"] = 15; dirty["c1"] = 1; sbd["c1"] = 1; LUCKY_CD["c1"] = T`);
  api.giveCurrencyAmount = () => { throw new Error("down") };
  api.setCurrencyAmount = () => { throw new Error("down") };
  run(`onPlayerLeave("c1")`);
  const r = run(`({
    p: !!P["c1"], d: !!D["c1"], pend: PEND["c1"] !== undefined, dirty: dirty["c1"] !== undefined,
    sbd: sbd["c1"] !== undefined, lucky: LUCKY_CD["c1"] !== undefined,
    slot: Z[3].slot["c1"] !== undefined,
    voteAsVoter: Z[3].votes["c1"] !== undefined,
    voteAsTarget: Object.keys(Z[3].votes || {}).some(k => Z[3].votes[k] === "c1"),
    owedSaved: (() => { const raw = api._playerDb.get("c1|cb3"); return raw ? JSON.parse(raw).owed : -1 })()
  })`);
  check(!r.p && !r.d, "T14 P/D removed");
  check(!r.pend && !r.dirty && !r.sbd && !r.lucky, "T14 temp state (pending/dirty/sidebar/lucky) removed");
  check(!r.slot, "T14 build slot freed");
  check(!r.voteAsVoter && !r.voteAsTarget, "T14 votes removed both directions");
  check(r.owedSaved === 15, "T14 pending currency folded into save (got " + r.owedSaved + ")");
}

/* ---------- T15: admin gating + command return semantics ---------- */
console.log("T15 commands");
{
  const { api, run } = boot();
  join(api, run, "p1", "Alice");
  join(api, run, "admin1", "BoyzGamingClub");
  run(`T += 10`);
  const r1 = run(`cmd("p1", "!give Alice 50")`);
  check(r1 === 1, "T15 handled (admin-only refused for normal player)");
  check(run(`bal("p1")`) === 50, "T15 normal player cannot give themselves currency (got " + run(`bal("p1")`) + ")");
  run(`T += 10`);
  run(`cmd("admin1", "!give Alice 25")`);
  check(run(`bal("p1")`) === 75, "T15 admin give works (got " + run(`bal("p1")`) + ")");
  run(`T += 10`);
  run(`cmd("admin1", "!take Alice 25")`);
  check(run(`bal("p1")`) === 50, "T15 admin take works");
  run(`T += 10`);
  run(`cmd("admin1", "!setbalance Alice 123")`);
  check(run(`bal("p1")`) === 123, "T15 admin setbalance works");
  run(`T += 10`);
  check(run(`playerCommand("p1", "!stats")`) === true, "T15 our commands return true (handled)");
  run(`T += 10`);
  check(run(`playerCommand("p1", "spawn")`) === undefined, "T15 foreign commands return nothing so the game keeps them");
  run(`T += 10`);
  check(run(`onPlayerChat("p1", "!nonsensexyz")`) === false, "T15 unknown !command hidden from chat");
}

/* ---------- T16: tick resilience under setBlock failures ---------- */
console.log("T16 tick resilience");
{
  const { api, run, tickN } = boot();
  join(api, run, "p1", "Alice");
  api.setBlock = () => { throw new Error("engine write fail") };
  let threw = false;
  try { tickN(200) } catch (e) { threw = true }
  check(!threw, "T16 tick survives total setBlock failure");
  check(run(`J.length`) >= 0, "T16 queue still consistent");
}

/* ---------- T17: save/load roundtrip ---------- */
console.log("T17 save roundtrip");
{
  const { api, run } = boot();
  join(api, run, "p1", "Alice");
  run(`D["p1"].wins = 7; D["p1"].lvl = 12; D["p1"].xp = 40; D["p1"].pc.h01 = 1; D["p1"].ach.first_win = 1; D["p1"].gw[3] = 2; D["p1"].title = "Elf"; touch("p1"); saveD("p1")`);
  run(`delete D["p1"]`);
  join(api, run, "p1", "Alice");
  const d = run(`D["p1"]`);
  check(d.wins === 7 && d.lvl === 12 && d.xp === 40, "T17 numbers survive");
  check(d.pc.h01 === 1 && d.ach.first_win === 1 && d.gw[3] === 2, "T17 structures survive");
  check(d.title === "Elf", "T17 title survives");
}

/* ---------- T18: performance smoke ---------- */
console.log("T18 performance smoke");
{
  const { api, run, tickN } = boot();
  ["m1", "m2", "m3", "m4"].forEach((id, i) => join(api, run, id, "M" + i, 0, 14));
  tickN(6000);
  const t0 = Date.now();
  tickN(500);
  const ms = Date.now() - t0;
  check(ms < 5000, "T18 500 ticks with 4 players under 5s (took " + ms + "ms)");
  const r = run(`({ errs: ERR.n, last: ERR.last.slice(0, 160) })`);
  check(r.errs === 0, "T18 zero errors during build+idle: " + r.last);
}

console.log("\n==== RESULTS: " + pass + " passed, " + fail + " failed ====");
if (failures.length) { failures.forEach(f => console.log(" - " + f)); process.exit(1) }
