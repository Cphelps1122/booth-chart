// Solutions pregame simulation: plays our offense against this week's opponent defense thousands of times.
// Their looks come from their Hudl defense film; our call results come from games we've charted.
// Shared by reports.html (pregame forecast) and impact.html (forecast vs what happened).
(function () {
  "use strict";
  var V = 2, DRIVES = 11;
  var BUCKETS = ["P&10", "1st", "2nd & 7+", "2nd & 3-6", "2nd & 1-2", "3rd & 7+", "3rd & 3-6", "3rd & 1-2", "4th & 1-2", "4th & 3+"];
  var BDN = { "P&10": 0, "1st": 1, "2nd & 7+": 2, "2nd & 3-6": 2, "2nd & 1-2": 2, "3rd & 7+": 3, "3rd & 3-6": 3, "3rd & 1-2": 3, "4th & 1-2": 4, "4th & 3+": 4 };
  var BDIST = { "P&10": 10, "1st": 10, "2nd & 7+": 8, "2nd & 3-6": 5, "2nd & 1-2": 2, "3rd & 7+": 9, "3rd & 3-6": 5, "3rd & 1-2": 2, "4th & 1-2": 2, "4th & 3+": 5 };
  function bucket(dn, dist) {
    if (dn == null || dn === 0) return "P&10"; if (dn === 1) return "1st";
    if (dn === 2) return dist >= 7 ? "2nd & 7+" : dist >= 3 ? "2nd & 3-6" : "2nd & 1-2";
    if (dn === 3) return dist >= 7 ? "3rd & 7+" : dist >= 3 ? "3rd & 3-6" : "3rd & 1-2";
    return dist >= 3 ? "4th & 3+" : "4th & 1-2";
  }
  // formation family from any team's naming: what the defense sees, not what we call it
  function famOf(form, pers) {
    var f = up(form) || "", p = String(pers || "").replace(/\D/g, "");
    if (/EMPTY|5 ?WIDE|NAKED ?EMPTY|\bMT\b/.test(f) || p === "00" || p === "10" && /EMP/.test(f)) return "Empty";
    if (/TRIP|TREY|TRIO|3X1|BUNCH|TRE\b|STACK 3/.test(f)) return "3x1";
    if (/\bI\b|I-FORM|IFORM|PRO|SPLIT|PISTOL ?(STRONG|WEAK)|WISHBONE|\bDBL ?BACK|\bTWINS ?I|OFFSET|POWER I|FULL/.test(f) || /^2/.test(p)) return "2-back";
    if (/DOUBLE|DBLS|DUBS|DEUCE|2X2|SPREAD|ACE|TWIN|SLOT|DOUBLES/.test(f)) return "2x2";
    if (/HEAVY|JUMBO|GOAL ?LINE|TITE|TIGHT|\b13\b|\b22\b|\b23\b/.test(f) || p === "13" || p === "22" || p === "23") return "Heavy";
    if (p === "11" || p === "10") return "2x2"; if (p === "12") return "Heavy";
    return null;
  }
  var ZONES = ["Backed up", "Open field", "Fringe", "Red zone", "Goal line"];
  function zoneOf(y) { return y == null ? "Open field" : y <= 10 ? "Backed up" : y < 60 ? "Open field" : y < 80 ? "Fringe" : y < 95 ? "Red zone" : "Goal line" }
  function wmean(A) { var t = 0, w = 0; A.forEach(function (p) { var k = p.w == null ? 1 : p.w; t += p.gain * k; w += k }); return w ? t / w : null }
  function gainsW(A) { var o = []; A.forEach(function (p) { o.push(p.gain); if ((p.w == null ? 1 : p.w) >= 0.99) o.push(p.gain) }); return o }
  // recent games count fully, older ones half: rank 0 is the most recent game
  function recency(list, key, order) {
    var ids = []; list.forEach(function (p) { var k = p[key]; if (k != null && ids.indexOf(k) < 0) ids.push(k) });
    if (order) ids.sort(function (a, b) { return String(order[b] || "").localeCompare(String(order[a] || "")) }); else ids.reverse();
    var rank = {}; ids.forEach(function (k, i) { rank[k] = i });
    list.forEach(function (p) { var r = p[key] == null ? 0 : rank[p[key]]; p.w = ids.length <= 3 || r < 3 ? 1 : 0.5 });
  }
  function up(v) { return v == null || v === "" ? null : String(v).trim().toUpperCase() }
  function shellN(v) { v = up(v); if (!v) return null; if (/^1|MFC|ONE/.test(v)) return "1-HIGH"; if (/^2|MFO|TWO/.test(v)) return "2-HIGH"; if (/^0|ZERO/.test(v)) return "ZERO"; return v }
  function covN(v) { v = up(v); if (!v) return null; v = v.replace(/^COV(ER)?\s*/, ""); var m = /^(\d)/.exec(v); return m ? m[1] : v }
  function blzN(v) { if (v == null || v === "") return null; if (v === true || v === false) return v; v = up(v); return !/^(NO|NONE|N|-|0|FALSE)$/.test(v) }
  function concept(call) {
    if (!call) return null;
    var c = String(call).toUpperCase().replace(/\(Q\)/g, " ").replace(/\s+Q$/, "").replace(/\([^)]*\)/g, " ").replace(/^\s*[#*]?\s*\d+(\s*[*/-]\s*\d+)?\s+/, "").replace(/\s+/g, " ").trim();
    return c || null;
  }
  function need(dn) { return dn <= 1 ? 0.4 : dn === 2 ? 0.5 : 1 }
  function goLimit(y) { return y <= 10 ? 3 : y <= 59 ? 4 : y <= 64 ? 7 : y <= 89 ? 10 : 99 }
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v }, 0) / a.length : null }
  function shrink(m, n, prior, k) { return m == null ? prior : (m * n + prior * k) / (n + k) }
  function pct(arr, p) { if (!arr.length) return null; var a = arr.slice().sort(function (x, y) { return x - y }); return a[Math.min(a.length - 1, Math.max(0, Math.floor(p * (a.length - 1))))] }
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }
  function pick(arr, r) { return arr[Math.floor(r() * arr.length)] }
  function wpick(pairs, r) { var t = 0; pairs.forEach(function (p) { t += p[1] }); var x = r() * t; for (var i = 0; i < pairs.length; i++) { x -= pairs[i][1]; if (x <= 0) return pairs[i][0] } return pairs.length ? pairs[pairs.length - 1][0] : null }

  // ---------- normalize the two data sources into one play shape ----------
  // opponent defense rows from the Report Builder (Hudl): {dn, dist, y (from the offense's own goal), run, gain, shell, cov, front, blitz, res, td}
  function fromHudl(rows) {
    // a blank BLITZ cell means no blitz, as long as the film has a blitz column at all
    var hasBlz = (rows || []).some(function (r) { return r && r.blitz != null && r.blitz !== "" });
    return (rows || []).filter(function (r) { return r && r.run != null && r.dn != null }).map(function (r) {
      var bz = blzN(r.blitz); if (bz == null && hasBlz) bz = false;
      return { b: bucket(r.dn, r.dist), rz: r.y != null && r.y >= 80, z: zoneOf(r.y), y: r.y, run: !!r.run, gain: +r.gain || 0, shell: shellN(r.shell), cov: covN(r.cov), front: up(r.front), blz: bz, to: /Interception|Fumble/i.test(r.res || ""), td: !!r.td,
        fam: famOf(r.form, r.pers), gid: r.gid == null ? null : String(r.gid), qtr: r.qtr == null ? null : +r.qtr };
    });
  }
  function toY(yl) { yl = +yl; return yl < 0 ? -yl : (yl === 50 ? 50 : 100 - yl) }
  // our charted snaps from the Solutions Chart
  function fromChart(snaps) {
    return (snaps || []).filter(function (s) { return s && s.kind !== "try" && s.res !== "Penalty" && !s.vic && s.pt && s.gain != null && s.callType !== "freeze" }).map(function (s) {
      return { b: bucket(s.dn, s.dist), rz: toY(s.yl) >= 80, z: zoneOf(toY(s.yl)), run: s.pt === "Run", gain: +s.gain || 0, c: concept(s.call), call: s.call || null, dn: s.dn, dist: s.dist, y: toY(s.yl),
        shell: shellN(s.shell), cov: covN(s.cov), front: up(s.front), blz: blzN(s.blitz), to: s.res === "Interception" || s.res === "Fumble", td: !!s.td,
        fam: famOf(s.form, s.pers), gid: s.gid == null ? null : String(s.gid), who: [s.carrier, s.target].filter(function (x) { return x != null && x !== "" }).map(function (x) { return String(x).replace(/^#/, "").trim() }) };
    });
  }
  function eff(p) { return p.td || p.gain >= Math.ceil(need(p.dn == null ? 1 : p.dn) * (p.dist || 10)) }

  // what the predictor learned from our finished games: yards a play (g), and now also efficient-play rate (ef),
  // 3rd-down rate (t3) and explosive / turnover rates per play (ex, to), each as "real minus forecast"
  function calOf(c) { var f = function (v, lim) { v = +v; return isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0 };
    return c && isFinite(c.g) ? { g: +c.g, n: c.n || 0, ef: f(c.ef, 25), t3: f(c.t3, 30), ex: f(c.ex, 0.08), to: f(c.to, 0.04), pd: f(c.pd, 1.5) } : { g: 0, n: 0, ef: 0, t3: 0, ex: 0, to: 0, pd: 0 } }
  // ---------- model ----------
  function build(oppRows, ourSnaps, cal, opt) {
    opt = opt || {};
    var O = fromHudl(oppRows), U = fromChart(ourSnaps), M = { v: V, cal: calOf(cal), oppN: O.length, ourN: U.length };
    // who's out: leave out the plays where an injured player carried or was targeted, so the backups' results stand in
    var OUT = (opt.out || []).map(function (x) { return String(x).replace(/^#/, "").trim() }).filter(Boolean);
    var UF = U;   // every play: our calling habits don't change when a player is out, only the results do
    if (OUT.length) { U = U.filter(function (p) { return !p.who || !p.who.some(function (x) { return OUT.indexOf(x) >= 0 }) }); M.outN = M.ourN - U.length; M.ourN = U.length }
    // recent games count more than early-season ones (ours by date, theirs by the order of their film)
    recency(O, "gid", null); recency(U, "gid", opt.gameDates || null);
    // who it was against: yards against a stingy defense count for more, against a soft one for less
    var LG = opt.league || { run: 4.5, pass: 6.5 }; M.oppAdjN = 0;
    if (opt.oppStr) U.forEach(function (p) {
      var st = opt.oppStr[p.gid], k = p.run ? "run" : "pass"; if (!st || st[k] == null || p.td) return;
      var a = Math.max(-3, Math.min(3, 0.5 * (LG[k] - st[k]))); if (a) { p.gain = Math.round((p.gain + a) * 10) / 10; M.oppAdjN++ }
    });
    // our results are put on a typical-defense scale above, so this defense is compared with a typical high school defense
    M.base = { run: LG.run, pass: LG.pass };
    M.ourGames = U.reduce(function (o, p) { if (p.gid != null && o.indexOf(p.gid) < 0) o.push(p.gid); return o }, []).length;
    M.oppGames = O.reduce(function (o, p) { if (p.gid != null && o.indexOf(p.gid) < 0) o.push(p.gid); return o }, []).length;
    var typeMean = function (A, run) { return wmean(A.filter(function (p) { return p.run === run })) };
    // their looks by situation (empirical joint draws), red zone separately when there's enough
    M.looks = {}; BUCKETS.forEach(function (b) { M.looks[b] = O.filter(function (p) { return p.b === b && (p.shell || p.cov || p.front || p.blz != null) }) });
    M.looksRZ = O.filter(function (p) { return p.rz && (p.shell || p.cov || p.front || p.blz != null) });
    M.looksAll = O.filter(function (p) { return p.shell || p.cov || p.front || p.blz != null });
    // their looks by our formation family and by field zone, used when there's enough film
    M.looksFam = {}; BUCKETS.forEach(function (b) { var m = {}; M.looks[b].forEach(function (p) { if (p.fam) (m[p.fam] = m[p.fam] || []).push(p) }); M.looksFam[b] = m });
    M.looksFamAll = {}; M.looksAll.forEach(function (p) { if (p.fam) (M.looksFamAll[p.fam] = M.looksFamAll[p.fam] || []).push(p) });
    M.looksZ = {}; ZONES.forEach(function (z) { M.looksZ[z] = M.looksAll.filter(function (p) { return p.z === z }) });
    // what they allow, by situation and run/pass, shrunk toward their overall
    var oR = typeMean(O, true), oP = typeMean(O, false), uR = typeMean(U, true), uP = typeMean(U, false);
    M.oppAll = { run: oR == null ? 4.5 : oR, pass: oP == null ? 6 : oP };
    M.usAll = { run: uR == null ? M.oppAll.run : uR, pass: uP == null ? M.oppAll.pass : uP };
    M.oppB = {}; M.usB = {};
    BUCKETS.forEach(function (b) {
      [true, false].forEach(function (run) {
        var k = run ? "run" : "pass", A = O.filter(function (p) { return p.b === b && p.run === run }), Bq = U.filter(function (p) { return p.b === b && p.run === run });
        (M.oppB[b] = M.oppB[b] || {})[k] = shrink(wmean(A), A.length, M.oppAll[k], 10);
        (M.usB[b] = M.usB[b] || {})[k] = shrink(wmean(Bq), Bq.length, M.usAll[k], 10);
      });
    });
    M.oppPool = {}; BUCKETS.forEach(function (b) { M.oppPool[b] = { run: gainsW(O.filter(function (p) { return p.b === b && p.run })), pass: gainsW(O.filter(function (p) { return p.b === b && !p.run })) } });
    M.usPool = {}; BUCKETS.forEach(function (b) { M.usPool[b] = { run: gainsW(U.filter(function (p) { return p.b === b && p.run })), pass: gainsW(U.filter(function (p) { return p.b === b && !p.run })) } });
    M.usPoolAll = { run: gainsW(U.filter(function (p) { return p.run })), pass: gainsW(U.filter(function (p) { return !p.run })) };
    M.oppPoolAll = { run: gainsW(O.filter(function (p) { return p.run })), pass: gainsW(O.filter(function (p) { return !p.run })) };
    var toR = function (A, run) { var Q = A.filter(function (p) { return p.run === run }); return Q.length ? Q.filter(function (p) { return p.to }).length / Q.length : null };
    M.to = { run: shrink(toR(U, true), U.filter(function (p) { return p.run }).length, 0.012, 40), pass: shrink(toR(U, false), U.filter(function (p) { return !p.run }).length, 0.03, 40) };
    M.oppRZ = {}; [true, false].forEach(function (run) { var k = run ? "run" : "pass", A = O.filter(function (p) { return p.rz && p.run === run }); M.oppRZ[k] = A.length ? (wmean(A) - M.oppAll[k]) * A.length / (A.length + 12) : 0 });
    // the same idea for every field zone: how much better or worse they play there than everywhere else
    M.oppZ = {}; ZONES.forEach(function (z) { M.oppZ[z] = {}; [true, false].forEach(function (run) { var k = run ? "run" : "pass", A = O.filter(function (p) { return p.z === z && p.run === run });
      M.oppZ[z][k] = z === "Open field" || !A.length ? 0 : (wmean(A) - M.oppAll[k]) * A.length / (A.length + 12) }) });
    // how much this defense adjusts during a game: what it allows after halftime vs before, from its own film
    var hv = []; (function () { var G = {}; O.forEach(function (p) { if (p.qtr == null || p.gid == null) return; var g = G[p.gid] = G[p.gid] || { a: [], b: [] }; (p.qtr <= 2 ? g.a : g.b).push(p) });
      Object.keys(G).forEach(function (k) { var g = G[k]; if (g.a.length >= 12 && g.b.length >= 12) hv.push(wmean(g.a) - wmean(g.b)) }) })();
    M.adaptK = Math.max(0.1, Math.min(0.9, 0.35 + 0.2 * (hv.length ? mean(hv) : 0))); M.adaptN = hv.length;
    M.oppTo = { run: shrink(toR(O, true), O.filter(function (p) { return p.run }).length, 0.012, 40), pass: shrink(toR(O, false), O.filter(function (p) { return !p.run }).length, 0.03, 40) };
    // how our yards move with their look (from our charted snaps that have the look tagged)
    M.lookAdj = { run: { shell: {}, blz: {} }, pass: { shell: {}, blz: {} } };
    [true, false].forEach(function (run) {
      var k = run ? "run" : "pass", A = U.filter(function (p) { return p.run === run }), base = M.usAll[k];
      ["shell", "blz"].forEach(function (f) {
        var g = {}; A.forEach(function (p) { if (p[f] == null) return; (g[p[f]] = g[p[f]] || []).push(p.gain) });
        Object.keys(g).forEach(function (v) { var m = mean(g[v]); M.lookAdj[k][f][v] = (m - base) * g[v].length / (g[v].length + 8) });
      });
    });
    // our concepts
    M.concepts = {}; M.freqB = {}; M.freqAll = {}; M.cRun = {};
    UF.forEach(function (p) { if (!p.c) return; (M.freqB[p.b] = M.freqB[p.b] || {})[p.c] = (M.freqB[p.b][p.c] || 0) + 1; M.freqAll[p.c] = (M.freqAll[p.c] || 0) + 1; var q = M.cRun[p.c] = M.cRun[p.c] || [0, 0]; q[0]++; if (p.run) q[1]++ });
    Object.keys(M.cRun).forEach(function (k) { M.cRun[k] = M.cRun[k][1] / M.cRun[k][0] >= 0.5 });
    U.forEach(function (p) {
      if (!p.c) return;
      var c = M.concepts[p.c] = M.concepts[p.c] || { c: p.c, run: 0, n: 0, gains: [], effs: 0, byB: {}, fams: {} };
      c.n++; if (p.run) c.run++; c.gains.push(p.gain); if ((p.w == null ? 1 : p.w) >= 0.99) c.gains.push(p.gain); if (eff(p)) c.effs++; if (p.fam) c.fams[p.fam] = (c.fams[p.fam] || 0) + 1;
      var bb = c.byB[p.b] = c.byB[p.b] || { n: 0, gains: [], effs: 0 }; bb.n++; bb.gains.push(p.gain); if (eff(p)) bb.effs++;
    });
    Object.keys(M.concepts).forEach(function (k) { var c = M.concepts[k]; c.isRun = c.run / c.n >= 0.5; var fk = Object.keys(c.fams).sort(function (a, b) { return c.fams[b] - c.fams[a] }); c.fam = fk[0] || null });
    // how sure the forecast can be, from how much film and how many of our games it stands on
    M.conf = M.oppN >= 250 && M.ourN >= 300 && M.ourGames >= 4 ? "High" : M.oppN >= 120 && M.ourN >= 120 ? "Medium" : "Low";
    M.runShareB = {}; BUCKETS.forEach(function (b) { var A = UF.filter(function (p) { return p.b === b }), Bo = O.filter(function (p) { return p.b === b }); M.runShareB[b] = A.length >= 4 ? A.filter(function (p) { return p.run }).length / A.length : (Bo.length ? Bo.filter(function (p) { return p.run }).length / Bo.length : 0.55) });
    // drive starts from our charted games
    var st = {}; (ourSnaps || []).forEach(function (s) { if (s && s.kind !== "try" && s.series != null && st[s.gid + "|" + s.series] == null) st[s.gid + "|" + s.series] = toY(s.yl) });
    M.starts = Object.keys(st).map(function (k) { return st[k] }).filter(function (y) { return y >= 1 && y <= 99 });
    if (M.starts.length < 5) M.starts = M.starts.concat([25, 30, 30, 35, 20, 28, 32, 40]);
    // best calls for each situation against their look mix
    M.best = {}; BUCKETS.forEach(function (b) { M.best[b] = rankCalls(M, b) });
    return M;
  }
  function expLookAdj(M, b, run) {
    var L = M.looks[b].length >= 6 ? M.looks[b] : M.looksAll, k = run ? "run" : "pass"; if (!L.length) return 0;
    var t = 0; L.forEach(function (l) { t += (l.shell != null && M.lookAdj[k].shell[l.shell] || 0) + (l.blz != null && M.lookAdj[k].blz[l.blz] || 0) }); return t / L.length;
  }
  // our own results, moved by how much better or worse this defense is than the defenses we got those results against
  // (overall, plus how they play this down and distance compared with their own average)
  function oppAdj(M, b, run) { var k = run ? "run" : "pass"; return 0.5 * (M.oppB[b][k] - M.oppAll[k]) + (M.oppAll[k] - M.base[k]) }
  function rankCalls(M, b) {
    var out = [];
    Object.keys(M.concepts).forEach(function (k) {
      var c = M.concepts[k]; if (c.n < 5) return;
      var bb = c.byB[b] || { n: 0, gains: [], effs: 0 }, adj = oppAdj(M, b, c.isRun) + expLookAdj(M, b, c.isRun);
      // what it takes to succeed here, applied to everything this play has gained for us
      var needY = Math.ceil(need(BDN[b]) * BDIST[b]), prior = c.gains.filter(function (g0) { return g0 + adj >= needY }).length / c.gains.length;
      var e = shrink(bb.n ? bb.effs / bb.n : null, bb.n, prior, 10);
      var g = shrink(shrink(mean(bb.gains), bb.n, mean(c.gains), 5), c.n, M.usAll[c.isRun ? "run" : "pass"], 15) + adj;
      out.push({ c: k, eff: e, ypp: g, n: c.n, nb: bb.n, run: c.isRun, score: e + 0.02 * g });
    });
    out.sort(function (a, b2) { return b2.score - a.score });
    return out.slice(0, 5);
  }

  // ---------- one play, one drive, one game ----------
  // their look: by field zone when there's film for it, then by our formation family, then by down and distance.
  // gs.hurt tracks what has been hurting them tonight; a defense that adjusts leans toward its answer for it
  function drawLook(M, b, rz, r, fam, z, gs, run) {
    var L, zl = z && z !== "Open field" ? M.looksZ[z] : null;
    if (zl && zl.length >= 8) L = zl; else if (rz && M.looksRZ.length >= 8) L = M.looksRZ;
    else if (fam && M.looksFam[b] && M.looksFam[b][fam] && M.looksFam[b][fam].length >= 6) L = M.looksFam[b][fam];
    else if (M.looks[b].length >= 4) L = M.looks[b];
    else if (fam && M.looksFamAll[fam] && M.looksFamAll[fam].length >= 10) L = M.looksFamAll[fam]; else L = M.looksAll;
    if (!L.length) return {};
    if (gs && run != null) {
      var h = run ? gs.hurtRun : gs.hurtPass;
      if (h >= 3 && r() < 0.5 * M.adaptK * h / (h + 6)) { var ans = L.filter(function (l) { return run ? (l.shell === "1-HIGH" || l.shell === "ZERO" || l.blz) : l.shell === "2-HIGH" }); if (ans.length >= 3) return pick(ans, r) }
    }
    return pick(L, r);
  }
  function callTend(M, b, r) {
    var f = M.freqB[b], pairs = f ? Object.keys(f).map(function (k) { return [k, f[k]] }) : [];
    if (pairs.length < 2) pairs = pairs.concat(Object.keys(M.freqAll).map(function (k) { return [k, M.freqAll[k] * 0.3] }));
    if (!pairs.length) return r() < M.runShareB[b] ? "#RUN" : "#PASS";
    return wpick(pairs, r);
  }
  function callBest(M, b, r) {
    var L = M.best[b]; if (!L || !L.length) return callTend(M, b, r);
    var x = r(); return L[x < 0.45 || L.length < 2 ? 0 : x < 0.75 || L.length < 3 ? 1 : 2].c;
  }
  function play(M, c, b, look, r, rz, z, gs) {
    var cc = c && c.charAt(0) !== "#" ? M.concepts[c] : null, run = cc ? cc.isRun : c && M.cRun && M.cRun[c] != null ? M.cRun[c] : c === "#RUN", k = run ? "run" : "pass", pool;
    // a play's own history counts in proportion to how often we've run it; the rest comes from all our plays of that type
    // (keeps a few lucky gains from making one call look unbeatable)
    if (cc && r() < cc.n / (cc.n + 15)) { var bb = cc.byB[b]; pool = bb && bb.gains.length >= 4 ? bb.gains : cc.gains }
    if (!pool || !pool.length) pool = M.usPool[b][k].length >= 5 ? M.usPool[b][k] : M.usPoolAll[k];
    if (!pool || !pool.length) pool = M.oppPool[b][k].length >= 5 ? M.oppPool[b][k] : M.oppPoolAll[k];
    if (!pool || !pool.length) pool = run ? [3, 4, 5, 2, 0, 8, -1] : [0, 0, 8, 12, 6, -5, 20];
    var zA = z && M.oppZ && M.oppZ[z] ? M.oppZ[z][k] : 0; if (!zA && rz && M.oppRZ) zA = M.oppRZ[k];
    // the defense adjusts: every time this call has hurt them tonight, it gains a little less
    var adapt = gs && c && gs.hurt[c] >= 3 ? -M.adaptK * Math.min(2, (gs.hurt[c] - 2) * 0.5) : 0;
    var g = pick(pool, r) + oppAdj(M, b, run) + (look.shell != null && M.lookAdj[k].shell[look.shell] || 0) + (look.blz != null && M.lookAdj[k].blz[look.blz] || 0) + M.cal.g + zA + adapt;
    g = Math.round(g + (r() - 0.5));
    var to = r() < Math.max(0, (M.to[k] + M.oppTo[k]) / 2 + M.cal.to);
    return { g: g, run: run, to: to };
  }
  function drive(M, pol, r, acc, log, gs) {
    gs = gs || { hurt: {}, hurtRun: 0, hurtPass: 0 };
    var y = pick(M.starts, r), dn = 0, dist = 10, n = 0, L = log ? { start: y, plays: [], res: null } : null, out = function (pts, res) { if (L) { L.end = y; L.res = res; L.pts = pts; log.push(L) } return pts };
    while (n < 25) {
      var b = bucket(dn, dist);
      if (dn === 4) {
        if (dist > goLimit(y)) { if (y >= 75) { acc.fga++; if (r() < 0.72) { acc.fg++; acc.oFG = (acc.oFG || 0) + 1; return out(3, "FG") } acc.oMiss = (acc.oMiss || 0) + 1; return out(0, "Missed FG") } acc.punt++; return out(0, "Punt") }
        acc.go4++;
      }
      var c = pol(M, b, r), cc = c && c.charAt(0) !== "#" ? M.concepts[c] : null, z = zoneOf(y), runC = cc ? cc.isRun : c && M.cRun[c] != null ? M.cRun[c] : c === "#RUN";
      var look = drawLook(M, b, y >= 80, r, cc ? cc.fam : null, z, gs, runC), p = play(M, c, b, look, r, y >= 80, z, gs), ndn = dn === 0 ? 1 : dn, ok;
      n++; acc.pl++; if (p.run) acc.ru++;
      if (L) L.plays.push({ y: y, dn: dn, dist: dist, b: b, c: c, run: p.run, g: p.to ? 0 : Math.max(-15, Math.min(100 - y, p.g)), to: p.to, look: look });
      if (p.to) { acc.to++; acc.oTO = (acc.oTO || 0) + 1; if (dn === 3) acc.a3++; return out(0, "Turnover") }
      var gain = Math.max(-15, Math.min(100 - y, p.g)), needY = Math.ceil(need(ndn) * dist), big = p.run ? 10 : 15, C = M.cal;
      // learned rates: tip a play over (or under) the line so success, 3rd down and explosives land where our real games did
      var lift = (C.ef || 0) / 100 + (dn === 3 ? (C.t3 || 0) / 100 : 0);
      if (lift > 0 && gain < needY && r() < lift / 0.5) gain = Math.min(100 - y, needY);
      else if (lift < 0 && gain >= needY && gain < big && r() < -lift / 0.5) gain = Math.max(-15, needY - 1 - Math.floor(r() * 3));
      // learned points a drive: in scoring range, tip plays over the line so drives finish the way ours really have
      if (y >= 60 && C.pd) { var pl = C.pd / 6; if (pl > 0 && gain < needY && r() < pl) gain = Math.min(100 - y, needY); else if (pl < 0 && gain >= needY && y + gain < 100 && r() < -pl) gain = Math.max(-15, needY - 1 - Math.floor(r() * 3)) }
      if (C.ex > 0 && gain < big && r() < C.ex / 0.9) gain = Math.min(100 - y, big + Math.floor(r() * 10));
      else if (C.ex < 0 && gain >= big && r() < -C.ex / 0.1) gain = Math.min(gain, big - 1 - Math.floor(r() * 4));
      acc.yd += gain;
      ok = y + gain >= 100 || gain >= Math.ceil(need(ndn) * dist); if (ok) acc.ef++;
      if ((p.run && gain >= 10) || (!p.run && gain >= 15)) acc.ex++;
      if (dn === 3) { acc.a3++; if (y + gain >= 100 || gain >= dist) acc.c3++ }
      if (dn === 4 && (y + gain >= 100 || gain >= dist)) acc.c4++;
      if (c && (ok && gain >= 4 || gain >= big)) { gs.hurt[c] = (gs.hurt[c] || 0) + 1; if (p.run) gs.hurtRun++; else gs.hurtPass++ }
      y += gain;
      if (y >= 100) { acc.td++; acc.oTD = (acc.oTD || 0) + 1; return out(r() < 0.9 ? 7 : 6, "TD") }
      if (y <= 0) return out(-2, "Safety");
      if (gain >= dist) { dn = 1; dist = Math.min(10, 100 - y) }
      else { dn = ndn + 1; dist -= gain; if (dn > 4) { acc.oDowns = (acc.oDowns || 0) + 1; return out(0, "Downs") } }
    }
    return out(0, "Stopped");
  }
  // one full simulated game, drive by drive: the run of 300 whose points land closest to the middle
  function sampleGame(M, which, seed) {
    var r = rng(seed || 4242), pol = which === "best" ? callBest : callTend, games = [];
    for (var i = 0; i < 300; i++) { var acc = { pl: 0, ru: 0, yd: 0, ef: 0, ex: 0, a3: 0, c3: 0, to: 0, td: 0, fg: 0, fga: 0, punt: 0, go4: 0, c4: 0 }, log = [], pts = 0; var gs = { hurt: {}, hurtRun: 0, hurtPass: 0 }; for (var d = 0; d < (M.drives || DRIVES); d++) pts += Math.max(0, drive(M, pol, r, acc, log, M.noAdapt ? null : gs)); games.push({ pts: pts, drives: log }) }
    var mid = pct(games.map(function (g) { return g.pts }), 0.5); games.sort(function (a, b) { return Math.abs(a.pts - mid) - Math.abs(b.pts - mid) }); return games[0];
  }
  function run(M, which, nGames, seed) {
    var r = rng(seed || 12345), pol = which === "best" ? callBest : callTend, G = [];
    for (var i = 0; i < nGames; i++) {
      var acc = { pl: 0, ru: 0, yd: 0, ef: 0, ex: 0, a3: 0, c3: 0, to: 0, td: 0, fg: 0, fga: 0, punt: 0, go4: 0, c4: 0, pts: 0, dr: DRIVES, tdd: 0 };
      var gs = { hurt: {}, hurtRun: 0, hurtPass: 0 };
      for (var d = 0; d < (M.drives || DRIVES); d++) { var p = drive(M, pol, r, acc, null, M.noAdapt ? null : gs); acc.pts += p; if (p >= 6) acc.tdd++ }
      acc.dr = M.drives || DRIVES;
      G.push(acc);
    }
    var col = function (f) { return G.map(f) }, band = function (a) { return { m: Math.round(10 * mean(a)) / 10, lo: Math.round(10 * pct(a, 0.1)) / 10, mid: Math.round(10 * pct(a, 0.5)) / 10, hi: Math.round(10 * pct(a, 0.9)) / 10 } };
    return {
      n: nGames, drives: M.drives || DRIVES,
      pts: band(col(function (g) { return g.pts })), ppd: band(col(function (g) { return g.pts / g.dr })),
      ypp: band(col(function (g) { return g.pl ? g.yd / g.pl : 0 })), eff: band(col(function (g) { return g.pl ? 100 * g.ef / g.pl : 0 })),
      third: band(col(function (g) { return g.a3 ? 100 * g.c3 / g.a3 : 0 })), expl: band(col(function (g) { return g.ex })), to: band(col(function (g) { return g.to })),
      tdDrive: band(col(function (g) { return 100 * g.tdd / g.dr })), plays: band(col(function (g) { return g.pl })), runPct: band(col(function (g) { return g.pl ? 100 * g.ru / g.pl : 0 })),
      // how drives end, as a share of all drives
      ends: (function () { var D = G.length * (M.drives || DRIVES), t = function (k) { return Math.round(1000 * G.reduce(function (s, g) { return s + (g[k] || 0) }, 0) / D) / 10 };
        var o = { td: t("oTD"), fg: t("oFG"), miss: t("oMiss"), to: t("oTO"), downs: t("oDowns") }; o.punt = Math.max(0, Math.round(10 * (100 - o.td - o.fg - o.miss - o.to - o.downs)) / 10); return o })()
    };
  }
  // what their defense will most likely show, by situation
  function lookTable(M) {
    var out = {};
    BUCKETS.concat(["Red zone"]).forEach(function (b) {
      var L = b === "Red zone" ? M.looksRZ : M.looks[b]; if (!L.length) return;
      var top = function (f) { var m = {}, n = 0; L.forEach(function (p) { var v = p[f]; if (v == null) return; m[v] = (m[v] || 0) + 1; n++ }); var ks = Object.keys(m).sort(function (a, c) { return m[c] - m[a] }); return n ? { v: ks[0], p: Math.round(100 * m[ks[0]] / n), n: n, v2: ks[1] || null } : null };
      var bz = L.filter(function (p) { return p.blz != null }); out[b] = { n: L.length, shell: top("shell"), cov: top("cov"), front: top("front"), blitz: bz.length ? Math.round(100 * bz.filter(function (p) { return p.blz }).length / bz.length) : null, bn: bz.length };
    });
    return out;
  }
  function forecast(oppRows, ourSnaps, cal, nGames, opt) {
    opt = opt || {}; var M = build(oppRows, ourSnaps, cal, opt), n = nGames || 1500; if (opt.drives) M.drives = opt.drives; if (opt.adapt === false) M.noAdapt = true;
    var best = {}; BUCKETS.forEach(function (b) { best[b] = (M.best[b] || []).slice(0, 3).map(function (x) { return { c: x.c, eff: Math.round(100 * x.eff), ypp: Math.round(10 * x.ypp) / 10, n: x.n, nb: x.nb, run: x.run } }) });
    return { v: V, at: Date.now(), oppPlays: M.oppN, ourPlays: M.ourN, cal: M.cal, tend: run(M, "tend", n, 777), best: run(M, "best", n, 777), looks: lookTable(M), bestCalls: best, sample: opt.sample ? sampleGame(M, "tend", 4242) : null,
      conf: M.conf, ourGames: M.ourGames, oppGames: M.oppGames, outN: M.outN || 0, out: opt.out || [], oppAdjN: M.oppAdjN, adaptK: Math.round(100 * M.adaptK) / 100, adaptN: M.adaptN,
      allowed: { run: Math.round(10 * M.oppAll.run) / 10, pass: Math.round(10 * M.oppAll.pass) / 10 } };
  }
  window.SolSim = { famOf: famOf, zoneOf: zoneOf, ZONES: ZONES, forecast: forecast, bucket: bucket, concept: concept, BUCKETS: BUCKETS, shellN: shellN, covN: covN, blzN: blzN, fromChart: fromChart, eff: eff, toY: toY, goLimit: goLimit };
})();
