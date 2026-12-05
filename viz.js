// Solutions report visuals: 16 styles, motion, presentation mode, position views and 9 extra reports.
// Works on top of scoutkit.js (SK): reports are SK "sections" ({title, blocks}); SK.flow draws them,
// then SOLVIZ restyles the tables into charts, cards, field drawings and so on.
(function (G) {
  "use strict";
  var SK = G.SK;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] }) }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0 }
  function r1(x) { return Math.round(x * 10) / 10 }
  function isRun(r) { return r.type === "Run" }
  function isPass(r) { return r.type === "Pass" }
  function rp(r) { return (isRun(r) || isPass(r)) && !r.pen }
  function eff(r) { return SK.eff(r) }
  function expl(r) { return SK.expl(r) }
  function toGoal(r) { var y = r.yl; if (y == null || isNaN(y)) return null; return y < 0 ? 100 + y : y === 0 ? 50 : y }
  function zone(r) { var t = toGoal(r); if (t == null) return null; return t >= 90 ? "Backed up" : t >= 61 ? "Own side" : t >= 40 ? "Midfield" : t > 20 ? "Plus territory" : "Red zone" }
  var ZONES = ["Backed up", "Own side", "Midfield", "Plus territory", "Red zone"];
  function dnb(r) { var d = r.dn, x = r.dist; if (!d) return null; if (d === 1) return x >= 10 ? "1st & 10+" : "1st & short"; var b = x <= 3 ? "short (1-3)" : x <= 6 ? "medium (4-6)" : "long (7+)"; return (d === 2 ? "2nd " : d === 3 ? "3rd " : "4th ") + b }
  var DNS = ["1st & 10+", "1st & short", "2nd long (7+)", "2nd medium (4-6)", "2nd short (1-3)", "3rd long (7+)", "3rd medium (4-6)", "3rd short (1-3)", "4th long (7+)", "4th medium (4-6)", "4th short (1-3)"];
  function count(list, f) { var m = {}; list.forEach(function (r) { var k = f(r); if (k == null || k === "") return; m[k] = (m[k] || 0) + 1 }); return Object.keys(m).map(function (k) { return [k, m[k]] }).sort(function (a, b) { return b[1] - a[1] }) }
  function top(list, f) { var c = count(list, f); return c.length ? c[0] : null }
  function concept(r) { return isRun(r) ? r.runC : isPass(r) ? r.passC : null }
  function look(r) { var v = r.cov || r.shell || null; if (v == null) return null; v = String(v).trim(); return /^\d$/.test(v) ? "Cover " + v : v === "MFC" ? "1-high" : v === "MFO" ? "2-high" : v }
  function blitzed(r) { return r.blitz != null && !/^(no|none|0|-)$/i.test(String(r.blitz)) }
  // a block that SK.flow / SK.paginate already understand: head html + row html list
  function tbl(head, rows, cls) {
    // drop columns that are empty in every row (not tagged in this film)
    var keep = head.map(function (h, i) { return i === 0 || rows.some(function (r) { var c = r[i], v = c && c.v != null ? String(c.v) : String(c == null ? "" : c); return !/^(-|0%|0|<span class='gy'>.*<\/span>|)$/.test(v.trim()) }) });
    head = head.filter(function (h, i) { return keep[i] }); rows = rows.map(function (r) { return r.filter(function (c, i) { return keep[i] }) });
    return { head: "<thead><tr>" + head.map(function (h) { return "<th>" + esc(h) + "</th>" }).join("") + "</tr></thead>", rows: rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td" + (c && c.cls ? " class='" + c.cls + "'" : "") + ">" + (c && c.v != null ? c.v : c == null ? "-" : esc(c)) + "</td>" }).join("") + "</tr>" }), cls: cls || "skt" };
  }
  function note(t) { return "<p class='sknote'>" + esc(t) + "</p>" }
  function h2(t) { return "<div class='skh2'>" + esc(t) + "</div>" }

  // ---------- small SVG pieces (all scale to their box) ----------
  var C = { ok: "#1D9E75", bad: "#D85A30", mid: "#BA7517", ink: "#2C2C2A", soft: "#D3D1C7", turf: "#EAF3DE", line: "#97C459" };
  function heat(v, lo, hi, color) { var t = hi > lo ? (v - lo) / (hi - lo) : .5; t = Math.max(0, Math.min(1, t)); return "color-mix(in srgb, " + color + " " + Math.round(12 + t * 78) + "%, #fff)" }
  function fieldSVG(cells, title, opts) {
    // cells: {"Red zone|L": {v, n, txt}} ; columns are field zones (left = backed up), rows are hashes
    opts = opts || {}; var W = 600, H = 300, x0 = 30, w = (W - x0 - 10) / 5, hy = { L: 34, M: 120, R: 206 }, vals = [];
    Object.keys(cells).forEach(function (k) { if (cells[k].n >= (opts.min || 3)) vals.push(cells[k].v) });
    var lo = Math.min.apply(null, vals.concat([0])), hi = Math.max.apply(null, vals.concat([1])), s = "";
    s += "<rect x='" + x0 + "' y='26' width='" + (W - x0 - 10) + "' height='266' fill='" + C.turf + "' rx='6'/>";
    ZONES.forEach(function (z, i) {
      var x = x0 + i * w; s += "<text x='" + (x + w / 2) + "' y='18' text-anchor='middle' font-size='15' font-weight='700' fill='#444'>" + z.replace('Plus territory', 'Plus side') + "</text>";
      if (i) s += "<line x1='" + x + "' y1='22' x2='" + x + "' y2='292' stroke='" + C.line + "' stroke-dasharray='4 4'/>";
      ["L", "M", "R"].forEach(function (hh) {
        var c = cells[z + "|" + hh]; var y = hy[hh];
        if (c && c.n >= (opts.min || 3)) s += "<g class='mv-pop' style='--d:" + (i * 3 + ["L", "M", "R"].indexOf(hh)) * 40 + "ms'><rect x='" + (x + 6) + "' y='" + (y - 2) + "' width='" + (w - 12) + "' height='78' rx='8' fill='" + heat(c.v, lo, hi, opts.color || C.bad) + "'/><text x='" + (x + w / 2) + "' y='" + (y + 36) + "' text-anchor='middle' font-size='28' font-weight='700' fill='#111' data-count='" + Math.round(c.v) + "' data-suf='" + (opts.suf || "%") + "'>" + Math.round(c.v) + (opts.suf || "%") + "</text><text x='" + (x + w / 2) + "' y='" + (y + 62) + "' text-anchor='middle' font-size='15' fill='#333'>" + c.n + (c.n === 1 ? " play" : " plays") + "</text></g>";
        else s += "<text x='" + (x + w / 2) + "' y='" + (y + 42) + "' text-anchor='middle' font-size='15' fill='#8a8a8a'>" + (c ? c.n + (c.n === 1 ? " play" : " plays") : "-") + "</text>";
      });
    });
    ["Left", "Middle", "Right"].forEach(function (t, i) { s += "<text x='" + (x0 - 12) + "' y='" + (73 + i * 86) + "' text-anchor='middle' font-size='13' fill='#555' transform='rotate(-90 " + (x0 - 12) + " " + (73 + i * 86) + ")'>" + t + "</text>" });
    s += "<text x='" + (W - 12) + "' y='" + (H) + "' text-anchor='end' font-size='13' fill='#555'>→ toward their goal</text>";
    return (title ? h2(title) : "") + "<svg class='skviz' viewBox='0 0 " + W + " " + H + "' role='img' aria-label='" + esc(title || "field") + "'>" + s + "</svg>";
  }
  function fieldCells(list, val) { var m = {}; list.forEach(function (r) { var z = zone(r), h = r.hash; if (!z || !/^[LMR]$/.test(h || "")) return; var k = z + "|" + h; (m[k] = m[k] || []).push(r) }); var out = {}; Object.keys(m).forEach(function (k) { out[k] = { n: m[k].length, v: val(m[k]) } }); return out }
  function dotStrip(list, label) {
    var n = list.length; if (!n) return ""; var W = 640, step = Math.min(14, (W - 20) / n), s = "";
    list.forEach(function (r, i) { var good = eff(r), cx = 10 + i * step; s += "<circle class='mv-pop' style='--d:" + i * 12 + "ms' cx='" + cx.toFixed(1) + "' cy='" + (good ? 18 : 42) + "' r='" + Math.max(2.5, Math.min(5, step / 2.4)).toFixed(1) + "' fill='" + (expl(r) ? C.ok : good ? "#5DCAA5" : isRun(r) || isPass(r) ? C.bad : C.soft) + "'><title>" + esc((r.qtr ? "Q" + r.qtr + " " : "") + (r.dn ? r.dn + "&" + r.dist + " " : "") + (r.type || "") + " " + (r.gain != null ? r.gain + " yds" : "")) + "</title></circle>" });
    return "<div class='skflowlbl'>" + esc(label) + "</div><svg class='skviz' viewBox='0 0 " + W + " 60'><line x1='0' y1='30' x2='" + W + "' y2='30' stroke='#ccc'/>" + s + "<text x='" + (W - 4) + "' y='12' text-anchor='end' font-size='10' fill='#555'>worked</text><text x='" + (W - 4) + "' y='58' text-anchor='end' font-size='10' fill='#555'>didn't</text></svg>";
  }
  function spark(vals, color) { if (vals.length < 2) return ""; var mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals), W = 90, H = 22; var pts = vals.map(function (v, i) { return (i * W / (vals.length - 1)).toFixed(1) + "," + (H - 2 - (mx > mn ? (v - mn) / (mx - mn) : .5) * (H - 4)).toFixed(1) }).join(" "); return "<svg class='skspark' viewBox='0 0 " + W + " " + H + "' width='" + W + "' height='" + H + "'><polyline class='mv-draw' fill='none' stroke='" + (color || "#185FA5") + "' stroke-width='1.8' points='" + pts + "'/></svg>" }

  // ---------- the 9 extra reports (plus special teams) ----------
  function sit(list) { var by = {}; list.forEach(function (r) { var k = dnb(r); if (k) (by[k] = by[k] || []).push(r); var z = zone(r); if (z === "Red zone" || z === "Backed up") (by[z] = by[z] || []).push(r) }); return by }
  // plain sentences a coach can read in 10 seconds; each can open the full section behind it
  function line(t, n, sec) { return { t: t, n: n, sec: sec } }
  function bestBy(list, key, ok, min) { var g = {}; list.forEach(function (r) { var k = key(r); if (k) (g[k] = g[k] || []).push(r) }); return Object.keys(g).filter(function (k) { return g[k].length >= (min || 8) }).map(function (k) { return [k, pct(g[k].filter(ok).length, g[k].length), g[k].length] }).sort(function (a, b) { return b[1] - a[1] }) }
  var HASH = { L: "left hash", M: "middle of the field", R: "right hash" };
  function quickOpp(c) {
    var D = c.their.filter(rp), out = []; if (!D.length) return out;
    var lk = top(D.filter(look), look); if (lk) out.push(line("Base look: " + lk[0] + " " + pct(lk[1], D.filter(look).length) + "% of the time", D.filter(look).length, "Defense by down"));
    ["1st & 10+", "3rd short (1-3)", "3rd medium (4-6)", "3rd long (7+)"].forEach(function (k) { var P = D.filter(function (r) { return dnb(r) === k && look(r) }), t = top(P, look); if (t && P.length >= 6 && t[1] / P.length >= .45) out.push(line("On " + k.replace(/ \(.*\)/, "") + ": " + t[0] + " " + pct(t[1], P.length) + "%", P.length, "Defense by down")) });
    var bz = D.filter(function (r) { return r.blitz != null }); if (bz.length >= 10) { var w = bestBy(bz, dnb, blitzed, 6)[0]; out.push(line("They blitz " + pct(bz.filter(blitzed).length, bz.length) + "% overall" + (w && w[1] >= 30 ? ", most on " + w[0] + " (" + w[1] + "%)" : ""), bz.length, "Blitz report")) }
    var rz = D.filter(function (r) { return zone(r) === "Red zone" }); if (rz.length >= 8) { var rl = top(rz.filter(look), look); out.push(line("Red zone: " + (rl ? rl[0] + " " + pct(rl[1], rz.filter(look).length) + "%, " : "") + "runs work " + pct(rz.filter(function (r) { return isRun(r) && eff(r) }).length, rz.filter(isRun).length) + "%", rz.length, "Hash, field zone")) }
    var rh = bestBy(D.filter(isRun), function (r) { return HASH[r.hash] }, eff)[0]; if (rh) out.push(line("Runs work best from the " + rh[0] + " (" + rh[1] + "% success)", rh[2], "Hash, field zone"));
    var hurt = bestBy(D, concept, eff, 6).slice(0, 2); hurt.forEach(function (h) { if (h[1] >= 50) out.push(line(h[0] + " hurts them: " + h[1] + "% success", h[2], "What hurts them")) });
    var sr = pct(D.filter(isRun).filter(eff).length, D.filter(isRun).length), sp = pct(D.filter(isPass).filter(eff).length, D.filter(isPass).length); out.push(line("Against them: runs " + sr + "% success, passes " + sp + "%", D.length, "Defense by game"));
    return out;
  }
  function quickSelf(c) {
    var O = c.ours.filter(rp), out = []; if (!O.length) return out;
    out.push(line("We run " + pct(O.filter(isRun).length, O.length) + "% of the time; " + pct(O.filter(eff).length, O.length) + "% of plays succeed", O.length, "Key tendencies"));
    var t3 = O.filter(function (r) { return r.dn === 3 }); if (t3.length >= 8) out.push(line("3rd down: we convert " + pct(t3.filter(function (r) { return r.gain >= r.dist }).length, t3.length) + "%", t3.length, "3rd down calls"));
    var fs = bestBy(O, function (r) { return r.form }, isRun, 10).filter(function (x) { return x[1] >= 75 || x[1] <= 25 }).sort(function (a, b) { return Math.abs(b[1] - 50) - Math.abs(a[1] - 50) })[0]; if (fs) out.push(line("Tell: " + fs[0] + " is " + (fs[1] >= 75 ? fs[1] + "% run" : (100 - fs[1]) + "% pass"), fs[2], "R/P totals by formation"));
    var best = bestBy(O, concept, eff, 8); if (best[0]) out.push(line("Best call: " + best[0][0] + " (" + best[0][1] + "% success)", best[0][2], "Efficiency report")); if (best.length > 2) { var w = best[best.length - 1]; if (w[1] < 45) out.push(line("Struggling: " + w[0] + " (" + w[1] + "% success)", w[2], "Efficiency report")) }
    var rz = O.filter(function (r) { return zone(r) === "Red zone" }); if (rz.length >= 8) out.push(line("Red zone: " + pct(rz.filter(isRun).length, rz.length) + "% run, " + rz.filter(function (r) { return r.td }).length + " touchdowns", rz.length, "Red zone"));
    out.push(line(pct(O.filter(expl).length, O.length) + "% of our plays go for 10+ (runs) or 15+ (passes)", O.length, "Explosive plays"));
    return out;
  }
  // position Quick looks: the same plays, read for what that coach needs
  function sr(L, f) { var P = L.filter(f || function () { return true }); return [pct(P.filter(eff).length, P.length), P.length] }
  function shortY(r) { return (r.dn === 3 || r.dn === 4) && r.dist <= 2 }
  function quickPos(c, pos) {
    var self = c.side === "self", out = [], D = (self ? c.ours : c.their).filter(rp), O = (c.theirO || []).filter(rp), K = (self ? c.oursAll : c.theirAll || []).filter(function (r) { return r.odk === "K" });
    function add(t, n, sec) { if (n) out.push(line(t, n, sec)) }
    function lookOn(P, lab, sec) { var Q = P.filter(look), t = top(Q, look); if (t && Q.length >= 5) add(lab + ": " + t[0] + " " + pct(t[1], Q.length) + "%", Q.length, sec) }
    if (pos === "st") { if (!K.length) return [line("No kicking plays (K) in this film", 0, null)]; var g = count(K, function (r) { return String(r.ptRaw || "Kick").toUpperCase() }); g.slice(0, 4).forEach(function (x) { var P = K.filter(function (r) { return String(r.ptRaw || "Kick").toUpperCase() === x[0] }), w = P.filter(function (r) { return r.gain != null }); add(x[0] + ": " + x[1] + " plays" + (w.length ? ", " + r1(w.reduce(function (a, r) { return a + r.gain }, 0) / w.length) + " yds avg" : ""), x[1], "Special teams") }); var hs = top(K, function (r) { return HASH[r.hash] }); if (hs) add("Most kicks from the " + hs[0] + " (" + pct(hs[1], K.length) + "%)", K.length, "Special teams"); return out }
    if (!self && (pos === "dl" || pos === "db")) {
      if (!O.length) return [line("No offensive (O) plays of theirs in this film. Add film of their offense.", 0, null)];
      add("They run " + pct(O.filter(isRun).length, O.length) + "% of the time", O.length, "Formation");
      var f = count(O, function (r) { return r.form }).slice(0, 2); f.forEach(function (x) { var P = O.filter(function (r) { return r.form === x[0] }); add(x[0] + ": " + pct(P.filter(isRun).length, P.length) + "% run" + (top(P, concept) ? ", top play " + top(P, concept)[0] : ""), P.length, "Formation") });
      var t3 = O.filter(function (r) { return r.dn === 3 }); if (t3.length >= 6) add("3rd down: " + pct(t3.filter(isPass).length, t3.length) + "% pass", t3.length, "Formation");
      if (pos === "dl") { var rc = top(O.filter(isRun), concept); if (rc) add("Top run: " + rc[0] + " (" + rc[1] + ")", O.filter(isRun).length, "Formation"); var cr = top(O.filter(isRun), function (r) { return r.car }); if (cr && cr[1] / O.filter(isRun).length >= .15) add("Main ball carrier: " + cr[0] + " (" + pct(cr[1], O.filter(isRun).length) + "% of runs)", O.filter(isRun).length, "Personnel"); var rh = top(O.filter(isRun), function (r) { return HASH[r.hash] }); if (rh) add("Runs come most from the " + rh[0], O.filter(isRun).length, "Formation") }
      else { var pc = top(O.filter(isPass), concept); if (pc) add("Top pass: " + pc[0] + " (" + pc[1] + ")", O.filter(isPass).length, "Formation"); var tg = top(O.filter(isPass), function (r) { return r.tgt }); if (tg && tg[1] / O.filter(isPass).length >= .12) add("Top target: " + tg[0] + " (" + pct(tg[1], O.filter(isPass).length) + "% of throws)", O.filter(isPass).length, "Personnel"); var ex = O.filter(function (r) { return isPass(r) && expl(r) }).length; add(ex + " pass plays of 15+ yards", O.filter(isPass).length, "Formation") }
      return out;
    }
    if (!D.length) return out;
    var R = D.filter(isRun), P = D.filter(isPass);
    if (pos === "rb") {
      var a = sr(R); add((self ? "Our runs work " : "Runs work against them ") + a[0] + "% of the time", a[1], self ? "R/P totals by down" : "Defense by game");
      var bh = bestBy(R, function (r) { return HASH[r.hash] }, eff)[0]; if (bh) add("Best from the " + bh[0] + " (" + bh[1] + "%)", bh[2], self ? "Play calling by hash" : "Hash, field zone");
      var bz = bestBy(R, zone, eff)[0]; if (bz) add("Best in the " + bz[0].toLowerCase() + " (" + bz[1] + "%)", bz[2], self ? "Red zone" : "Hash, field zone");
      var bc = bestBy(R, concept, eff, 6)[0]; if (bc) add("Best run: " + bc[0] + " (" + bc[1] + "%)", bc[2], self ? "Efficiency report" : "What hurts them");
      var sy = sr(R, shortY); add("Short yardage runs (3rd/4th & 1-2): " + sy[0] + "% convert", sy[1], self ? "3rd down calls" : "Defense by down");
      if (!self) { var fr = top(R, function (r) { return r.front }); if (fr) add("Most common front vs runs: " + fr[0], R.filter(function (r) { return r.front }).length, "Defense by formation") }
      var ng = R.filter(function (r) { return (r.gain || 0) < 0 }).length; add(pct(ng, R.length) + "% of runs lose yards", R.length, self ? "Negative runs" : "Defense by game");
    } else if (pos === "ol") {
      var fr2 = top(D, function (r) { return r.front }); if (fr2) add("Base front: " + fr2[0] + " " + pct(fr2[1], D.filter(function (r) { return r.front }).length) + "%", D.filter(function (r) { return r.front }).length, "Defense by down");
      var sf = top(D.filter(shortY), function (r) { return r.front }); if (sf) add("Short yardage front: " + sf[0], D.filter(shortY).length, "Defense by down");
      var bl = D.filter(function (r) { return r.blitz != null }); if (bl.length >= 8) { add("Pressure on " + pct(bl.filter(blitzed).length, bl.length) + "% of snaps", bl.length, "Blitz report"); var bw = bestBy(bl, dnb, blitzed, 6)[0]; if (bw && bw[1] >= 25) add("Most pressure on " + bw[0] + " (" + bw[1] + "%)", bw[2], "Blitz report"); var bh2 = bestBy(bl, function (r) { return HASH[r.hash] }, blitzed, 6)[0]; if (bh2 && bh2[1] >= 25) add("Blitz most from the " + bh2[0] + " (" + bh2[1] + "%)", bh2[2], "Blitz report") }
      var ng2 = R.filter(function (r) { return (r.gain || 0) < 0 }).length; add(pct(ng2, R.length) + "% of runs lose yards", R.length, self ? "Negative runs" : "Defense by game");
      var sy2 = sr(R, shortY); add("Short yardage runs convert " + sy2[0] + "%", sy2[1], self ? "3rd down calls" : "Defense by down");
      if (self) { var sk = P.filter(function (r) { return /sack/i.test(r.resRaw || r.res || "") }).length; add(sk + " sacks on " + P.length + " passes", P.length, "Negative runs") }
    } else if (pos === "wr") {
      lookOn(P.length ? D : D, "Base coverage", "Defense by down"); lookOn(D.filter(function (r) { return r.dn === 3 && r.dist >= 7 }), "3rd & long coverage", "Defense by down"); lookOn(D.filter(function (r) { return zone(r) === "Red zone" }), "Red zone coverage", "Hash, field zone");
      var p0 = sr(P); add((self ? "Our passes work " : "Passes work against them ") + p0[0] + "%", p0[1], self ? "R/P totals by down" : "Defense by game");
      var bp = bestBy(P, concept, eff, 5)[0]; if (bp) add("Best pass: " + bp[0] + " (" + bp[1] + "%)", bp[2], self ? "Efficiency report" : "What hurts them");
      var hi = bestBy(D.filter(function (r) { return r.shell }), function (r) { return r.shell }, isPass, 6); if (hi.length >= 2) add("Shells: " + hi.slice(0, 2).map(function (x) { return ({ MFC: "1-high", MFO: "2-high", "0": "zero" }[x[0]] || x[0]) + " (" + x[2] + ")" }).join(", "), D.filter(function (r) { return r.shell }).length, "Defense by down");
      if (self) { var tg2 = top(P, function (r) { return r.tgt }); if (tg2 && tg2[1] / P.length >= .12) add("Top target: " + tg2[0] + " (" + pct(tg2[1], P.length) + "% of throws)", P.length, "Explosive plays") }
      add(P.filter(expl).length + " pass plays of 15+ yards", P.length, self ? "Explosive plays" : "Defense by game");
    } else if (pos === "qb") {
      lookOn(D, "Base coverage", "Defense by down"); lookOn(D.filter(function (r) { return r.dn === 3 && r.dist >= 4 && r.dist <= 6 }), "3rd & medium", "Defense by down"); lookOn(D.filter(function (r) { return r.dn === 3 && r.dist >= 7 }), "3rd & long", "Defense by down");
      var bl2 = D.filter(function (r) { return r.blitz != null }); if (bl2.length >= 8) add("Pressure on " + pct(bl2.filter(blitzed).length, bl2.length) + "% of snaps", bl2.length, "Blitz report");
      var p1 = sr(P); add((self ? "Our passes work " : "Passes work against them ") + p1[0] + "%", p1[1], self ? "R/P totals by down" : "Defense by game");
      var bp2 = bestBy(P, concept, eff, 5)[0]; if (bp2) add("Best pass: " + bp2[0] + " (" + bp2[1] + "%)", bp2[2], self ? "Efficiency report" : "What hurts them");
      var t3 = D.filter(function (r) { return r.dn === 3 }); if (t3.length >= 8) add("3rd down: " + pct(t3.filter(function (r) { return r.gain >= r.dist }).length, t3.length) + "% converted", t3.length, self ? "3rd down calls" : "Defense by down");
      if (self) { var it = P.filter(function (r) { return /intercept/i.test(r.resRaw || r.res || "") }).length; add(it + " interceptions on " + P.length + " passes", P.length, "Explosive plays") }
    } else if (pos === "hc") {
      var base = self ? quickSelf(c) : quickOpp(c); out = base.slice(0, 4);
      var t4 = D.filter(function (r) { return r.dn === 4 }); if (t4.length >= 3) add("4th down: " + pct(t4.filter(function (r) { return r.gain >= r.dist }).length, t4.length) + "% converted", t4.length, self ? "3rd down calls" : "Defense by down");
      var rz = D.filter(function (r) { return zone(r) === "Red zone" }); if (rz.length >= 6) add("Red zone: " + rz.filter(function (r) { return r.td }).length + " TDs on " + rz.length + " plays", rz.length, self ? "Red zone" : "Hash, field zone");
      add(D.filter(function (r) { return /intercept|fumble/i.test(r.resRaw || r.res || "") }).length + " turnovers in this film", D.length, self ? "Drive results" : "Defense by game");
    } else if (pos === "dl" || pos === "db") return self ? quickSelf(c) : out;
    // thin film for this position: say what's missing, then fill with the general look
    if (out.length < 4) { var miss = { ol: "fronts and blitzes", qb: "coverage and blitzes", wr: "coverage and targets", rb: "fronts" }[pos]; if (miss) out.push(line("Not tagged much in this film: " + miss + ". Tagging them in Hudl adds more here.", 0, null)); var gen = self ? quickSelf(c) : quickOpp(c), have = out.map(function (l) { return l.t }); gen.forEach(function (l) { if (out.length < 6 && have.indexOf(l.t) < 0) out.push(l) }) }
    return out;
  }
  function quickHTML(lines) { return "<ol class='skquick'>" + lines.map(function (l, i) { return "<li class='mv-pop' style='--d:" + i * 70 + "ms'" + (l.sec ? " data-sec='" + esc(l.sec) + "'" : "") + "><span>" + esc(l.t) + "</span><small>" + (l.n ? l.n + " plays" + (l.n < 10 ? " · small sample" : "") : "tip") + (l.sec ? " · details ›" : "") + "</small></li>" }).join("") + "</ol>" }
  var REPORTS = {
    quick: { name: "Quick look", who: "both", build: function (c) {
      var pos = c.pos && c.pos !== "all" ? c.pos : null, L = pos ? quickPos(c, pos) : [], P0 = pos ? POS.filter(function (p) { return p.id === pos })[0] : null;
      if (!L.length) L = c.side === "self" ? quickSelf(c) : quickOpp(c); if (!L.length) return null;
      return [{ title: "Quick look", blocks: [(P0 ? "<p class='sknote'><b>" + esc(P0.name) + "</b> · the top things for your position</p>" : "") + quickHTML(L)], quick: 1 }] } },
    matchup: { name: "Call sheet matchup", who: "opp", build: function (c) {
      var D = c.their.filter(rp), O = (c.ours || []).filter(rp), by = sit(D), ob = sit(O), keys = DNS.concat(["Red zone", "Backed up"]).filter(function (k) { return by[k] && by[k].length >= 3 });
      if (!keys.length) return null;
      var rows = keys.map(function (k) {
        var L = by[k], lk = top(L, look), fr = top(L, function (r) { return r.front }), bz = pct(L.filter(blitzed).length, L.length);
        var mine = (ob[k] || []), best = count(mine, concept).filter(function (x) { return x[1] >= 2 }).map(function (x) { var P = mine.filter(function (r) { return concept(r) === x[0] }); return [x[0], pct(P.filter(eff).length, P.length), P.length] }).sort(function (a, b) { return b[1] - a[1] || b[2] - a[2] }).slice(0, 3);
        return [k, L.length, lk ? lk[0] + " " + pct(lk[1], L.length) + "%" : "-", fr ? fr[0] : "-", { v: bz + "%", cls: bz >= 40 ? "am" : "" }, { v: best.length ? best.map(function (b) { return esc(b[0]) + " <small>(" + b[1] + "% of " + b[2] + ")</small>" }).join(", ") : "<span class='gy'>not enough of our plays</span>" }];
      });
      return [{ title: "Call sheet matchup", blocks: [note("Each situation on your call sheet: what they play there, how often they bring pressure, and our calls that have worked best in that same situation (success rate, our film)."), tbl(["Situation", "Plays", "Their coverage", "Front", "Blitz", "Our best calls"], rows, "skt wrap")] }];
    } },
    heatmaps: { name: "Field heat maps", who: "both", build: function (c) {
      var L = (c.side === "self" ? c.ours : c.their).filter(rp); if (!L.length) return null; var b = [];
      if (c.side === "self") {
        b.push(fieldSVG(fieldCells(L, function (P) { return pct(P.filter(eff).length, P.length) }), "Our success rate by field zone and hash", { color: C.ok }));
        b.push(fieldSVG(fieldCells(L, function (P) { return pct(P.filter(isRun).length, P.length) }), "Run % (how predictable we are)", { color: C.mid }));
      } else {
        var bl = L.filter(function (r) { return r.blitz != null }).length;
        if (bl) b.push(fieldSVG(fieldCells(L, function (P) { return pct(P.filter(blitzed).length, P.length) }), "Where they blitz", { color: C.bad }));
        b.push(fieldSVG(fieldCells(L.filter(isRun), function (P) { return pct(P.filter(eff).length, P.length) }), "Runs that worked against them", { color: C.ok }));
        b.push(fieldSVG(fieldCells(L.filter(isPass), function (P) { return pct(P.filter(eff).length, P.length) }), "Passes that worked against them", { color: C.ok }));
      }
      b.push(note("Each box: field zone (left to right toward the goal) by hash. Boxes need 3+ plays; darker = higher."));
      return [{ title: "Field heat maps", blocks: b }];
    } },
    tells: { name: "Tells checklist", who: "opp", build: function (c) {
      var D = c.their.filter(rp), feats = [["on", dnb], ["in the", zone], ["from the", function (r) { return r.hash ? { L: "left hash", M: "middle", R: "right hash" }[r.hash] : null }], ["vs", function (r) { return r.form }], ["vs", function (r) { return r.pers ? r.pers + " personnel" : null }], ["in", function (r) { return r.qtr ? "Q" + r.qtr : null }]];
      var targets = [["plays", look], ["brings", function (r) { return r.blitz == null ? null : blitzed(r) ? "pressure" : "no pressure" }], ["lines up in", function (r) { return r.front }]], out = [];
      feats.forEach(function (f) { var grp = {}; D.forEach(function (r) { var k = f[1](r); if (k) (grp[k] = grp[k] || []).push(r) });
        Object.keys(grp).forEach(function (k) { var P = grp[k]; if (P.length < 8) return; targets.forEach(function (t) { var tp = top(P, t[1]), known = P.filter(function (r) { return t[1](r) != null }).length; if (!tp || known < 8) return; var sh = tp[1] / known; if (sh >= .68) out.push({ t: "When " + k.replace(/^1st/, "1st") + " → " + t[0] + " " + tp[0], sh: sh, n: known, w: sh * Math.log(known) }) }) }) });
      out.sort(function (a, b) { return b.w - a.w }); var seen = {}; out = out.filter(function (x) { if (seen[x.t]) return false; seen[x.t] = 1; return true }).slice(0, 16);
      if (!out.length) return [{ title: "Tells checklist", blocks: [note("No strong tells yet: nothing they do 68%+ of the time over 8+ plays. More tagged film (coverage, front, blitz) will surface them.")] }];
      return [{ title: "Tells checklist", blocks: [note("Their most predictable habits, strongest first. Built to read from the headset."), tbl(["#", "Tell", "How sure", "Plays"], out.map(function (x, i) { return [i + 1, x.t, { v: "<b>" + Math.round(x.sh * 100) + "%</b>", cls: x.sh >= .8 ? "am" : "" }, x.n] }), "skt wrap")] }];
    } },
    flow: { name: "Game flow", who: "both", build: function (c) {
      var L = (c.side === "self" ? c.ours : c.their), P = L.filter(rp); if (!P.length) return null; var b = [], q = {};
      P.forEach(function (r) { if (r.qtr) (q[r.qtr] = q[r.qtr] || []).push(r) });
      b.push(tbl(["Quarter", "Plays", "Run %", "Success", "Big plays", c.side === "self" ? "Avg gain" : "Blitz %"], Object.keys(q).sort().map(function (k) { var Q = q[k]; return ["Q" + k, Q.length, pct(Q.filter(isRun).length, Q.length) + "%", pct(Q.filter(eff).length, Q.length) + "%", Q.filter(expl).length, c.side === "self" ? r1(Q.reduce(function (a, r) { return a + (r.gain || 0) }, 0) / Q.length) : pct(Q.filter(blitzed).length, Q.length) + "%"] })));
      var after = { big: [], neg: [] }; for (var i = 1; i < P.length; i++) { if (P[i].gid !== P[i - 1].gid) continue; if ((P[i - 1].gain || 0) >= 10) after.big.push(P[i]); else if ((P[i - 1].gain || 0) < 0) after.neg.push(P[i]) }
      b.push(h2("What happens next"));
      b.push(tbl(["After", "Plays", "Run %", c.side === "self" ? "Success" : "Blitz %"], [["a 10+ yard play", after.big.length, pct(after.big.filter(isRun).length, after.big.length) + "%", c.side === "self" ? pct(after.big.filter(eff).length, after.big.length) + "%" : pct(after.big.filter(blitzed).length, after.big.length) + "%"], ["a loss", after.neg.length, pct(after.neg.filter(isRun).length, after.neg.length) + "%", c.side === "self" ? pct(after.neg.filter(eff).length, after.neg.length) + "%" : pct(after.neg.filter(blitzed).length, after.neg.length) + "%"]]));
      var games = {}; P.forEach(function (r) { (games[r.game.name] = games[r.game.name] || []).push(r) });
      b.push(h2("Every play, in order")); Object.keys(games).forEach(function (g) { b.push(dotStrip(games[g], "vs " + g.replace(/^vs /, ""))) });
      return [{ title: "Game flow", blocks: b }];
    } },
    formmap: { name: "Formation → play map", who: "opp", build: function (c) {
      var O = c.theirO.filter(rp); if (!O.length) return null; var grp = {}; O.forEach(function (r) { if (r.form) (grp[r.form] = grp[r.form] || []).push(r) });
      var ks = Object.keys(grp).filter(function (k) { return grp[k].length >= 3 }).sort(function (a, b) { return grp[b].length - grp[a].length }).slice(0, 14);
      if (!ks.length) return [{ title: "Formation → play map", blocks: [note("Their offense has no formations tagged in this film.")] }];
      return [{ title: "Formation → play map", blocks: [note("Their offense: the top plays from each formation, and what gives it away."), tbl(["Formation", "Plays", "Run %", "Tip-off", "Top 3 plays"], ks.map(function (k) { var P = grp[k], r = pct(P.filter(isRun).length, P.length), tp = count(P, concept).slice(0, 3), mo = top(P, function (x) { return x.motion }); return [k, P.length, { v: r + "%", cls: r >= 75 || r <= 25 ? "am" : "" }, mo && mo[1] >= 3 ? "Motion " + mo[0] + " (" + mo[1] + ")" : r >= 75 ? "Run look" : r <= 25 ? "Pass look" : "-", { v: tp.length ? tp.map(function (x) { return esc(x[0]) + " (" + x[1] + ")" }).join(", ") : "-" }] }), "skt wrap")] }];
    } },
    personnel: { name: "Personnel cards", who: "opp", build: function (c) {
      var O = c.theirO.filter(rp); if (!O.length) return null; var by = function (r) { return r.pers || null }, grp = {}; O.forEach(function (r) { var k = by(r); if (k) (grp[k] = grp[k] || []).push(r) });
      var label = "personnel"; if (!Object.keys(grp).length) { label = "formation"; O.forEach(function (r) { if (r.form) (grp[r.form] = grp[r.form] || []).push(r) }) }
      var ks = Object.keys(grp).filter(function (k) { return grp[k].length >= 3 }).sort(function (a, b) { return grp[b].length - grp[a].length }).slice(0, 10);
      if (!ks.length) return null;
      var cards = ks.map(function (k) { var P = grp[k], rr = pct(P.filter(isRun).length, P.length), car = top(P.filter(isRun), function (r) { return r.car }), tg = top(P.filter(isPass), function (r) { return r.tgt }), tp = top(P, concept);
        return "<div class='skcard'><b>" + esc(k) + (label === "personnel" ? " pers." : "") + "</b><span class='big' data-count='" + rr + "' data-suf='% run'>" + rr + "% run</span><span>" + P.length + " plays · " + pct(P.filter(eff).length, P.length) + "% success</span>" + (tp ? "<span>Top play: " + esc(tp[0]) + " (" + tp[1] + ")</span>" : "") + (car ? "<span>Ball carrier: " + esc(car[0]) + " (" + car[1] + ")</span>" : "") + (tg ? "<span>Top target: " + esc(tg[0]) + " (" + tg[1] + ")</span>" : "") + "</div>" }).join("");
      return [{ title: "Personnel cards", blocks: [note(label === "personnel" ? "One card per personnel group on their offense." : "Personnel isn't tagged in this film, so these cards use formations."), "<div class='skcards'>" + cards + "</div>"] }];
    } },
    giving: { name: "What we're giving away", who: "self", build: function (c) {
      var O = c.ours.filter(rp); if (!O.length) return null; var feats = [["in", function (r) { return r.form }], ["on", dnb], ["in the", zone], ["from the", function (r) { return r.hash ? { L: "left hash", M: "middle", R: "right hash" }[r.hash] : null }], ["with RB", function (r) { return r.rb }]], out = [];
      feats.forEach(function (f) { var grp = {}; O.forEach(function (r) { var k = f[1](r); if (k) (grp[k] = grp[k] || []).push(r) });
        Object.keys(grp).forEach(function (k) { var P = grp[k]; if (P.length < 8) return; var rr = P.filter(isRun).length / P.length; if (rr < .75 && rr > .25) return; var run = rr >= .75, other = O.filter(function (r) { return f[1](r) === k && (run ? isPass(r) : isRun(r)) });
          var form = f[0] === "in" ? k : (top(P, function (r) { return r.form }) || [null])[0], pool = O.filter(function (r) { return (run ? isPass(r) : isRun(r)) && (!form || r.form === form) });
          var best = count(pool, concept).filter(function (x) { return x[1] >= 2 }).map(function (x) { var Q = pool.filter(function (r) { return concept(r) === x[0] }); return [x[0], pct(Q.filter(eff).length, Q.length)] }).sort(function (a, b) { return b[1] - a[1] })[0];
          out.push({ t: (run ? "Run " : "Pass ") + Math.round((run ? rr : 1 - rr) * 100) + "% " + f[0] + " " + k, n: P.length, w: Math.abs(rr - .5) * Math.log(P.length), fix: best ? "Mix in " + best[0] + " (" + best[1] + "% success" + (form ? " from " + form : "") + ")" : other.length ? "Mix in more " + (run ? "passes" : "runs") : "Add a " + (run ? "pass" : "run") + " from this look" }) }) });
      out.sort(function (a, b) { return b.w - a.w }); out = out.slice(0, 14);
      if (!out.length) return [{ title: "What we're giving away", blocks: [note("Nothing we do 75%+ one way over 8+ plays. Good balance.")] }];
      return [{ title: "What we're giving away", blocks: [note("Tendencies a good defensive coordinator would spot on our film, worst first, with a call to break each one."), tbl(["#", "Tendency", "Plays", "Break it with"], out.map(function (x, i) { return [i + 1, { v: "<b>" + esc(x.t) + "</b>" }, x.n, x.fix] }), "skt wrap")] }];
    } },
    weekly: { name: "Week over week", who: "self", build: function (c) {
      var O = c.ours.filter(rp); if (!O.length) return null; var g = {}, order = []; O.forEach(function (r) { var k = r.game.name; if (!g[k]) { g[k] = []; order.push(k) } g[k].push(r) });
      var rows = order.map(function (k) { var P = g[k], t3 = P.filter(function (r) { return r.dn === 3 }); return { k: k, n: P.length, run: pct(P.filter(isRun).length, P.length), eff: pct(P.filter(eff).length, P.length), re: pct(P.filter(function (r) { return isRun(r) && eff(r) }).length, P.filter(isRun).length), pe: pct(P.filter(function (r) { return isPass(r) && eff(r) }).length, P.filter(isPass).length), ex: P.filter(expl).length, t3: t3.length ? pct(t3.filter(function (r) { return r.gain >= r.dist }).length, t3.length) : null, ypp: r1(P.reduce(function (a, r) { return a + (r.gain || 0) }, 0) / P.length) } });
      var sp = "<div class='sktrend'>" + [["Success %", "eff", C.ok], ["Run %", "run", C.mid], ["Yards per play", "ypp", "#185FA5"], ["Big plays", "ex", C.bad]].map(function (m) { var v = rows.map(function (r) { return r[m[1]] }); return "<div><span>" + m[0] + "</span>" + spark(v, m[2]) + "<b>" + v[v.length - 1] + (m[1] === "eff" || m[1] === "run" ? "%" : "") + "</b><small>last game</small></div>" }).join("") + "</div>";
      return [{ title: "Week over week", blocks: [note("Our offense game by game, in the order the games are in the file."), sp, tbl(["Game", "Plays", "Run %", "Success", "Run succ.", "Pass succ.", "Yds/play", "Big plays", "3rd down"], rows.map(function (r) { return [r.k, r.n, r.run + "%", r.eff + "%", r.re + "%", r.pe + "%", r.ypp, r.ex, r.t3 == null ? "-" : r.t3 + "%"] }))] }];
    } },
    summary: { name: "One-page game summary", who: "both", build: function (c) {
      var L = (c.side === "self" ? c.ours : c.theirO.length ? c.theirO : c.their); if (!L.length) return null; var games = []; L.forEach(function (r) { if (games.indexOf(r.game.name) < 0) games.push(r.game.name) });
      var gname = c.game && games.indexOf(c.game) >= 0 ? c.game : games[games.length - 1], G0 = L.filter(function (r) { return r.game.name === gname }), P = G0.filter(rp);
      var drives = [], cur = null; G0.forEach(function (r) { if (r.odk === "K" || !rp(r) && !r.pen) return; var key = r.ser != null ? "s" + r.ser : null; if (!cur || (key ? cur.key !== key : false)) { cur = { key: key, plays: [] }; drives.push(cur) } cur.plays.push(r) });
      if (drives.length <= 1 && P.length > 12) { drives = []; cur = null; P.forEach(function (r, i) { if (!cur || (r.dn === 1 && r.dist >= 10 && i && P[i - 1].dn >= 3 && (P[i - 1].gain || 0) < P[i - 1].dist)) { cur = { plays: [] }; drives.push(cur) } cur.plays.push(r) }) }
      function end(d) { var z = d.plays[d.plays.length - 1]; if (d.plays.some(function (r) { return r.td })) return { t: "Touchdown", cls: "gr" }; if (/intercept|fumble/i.test(z.resRaw || z.res || "")) return { t: "Turnover", cls: "rd" }; if (z.dn === 4 && (z.gain || 0) < z.dist) return { t: "Turnover on downs", cls: "rd" }; return { t: "Ended", cls: "" } }
      var t3 = P.filter(function (r) { return r.dn === 3 }), conv = t3.filter(function (r) { return r.gain >= r.dist }).length, yds = P.reduce(function (a, r) { return a + (r.gain || 0) }, 0), to = P.filter(function (r) { return /intercept|fumble/i.test(r.resRaw || r.res || "") }).length, rz = drives.filter(function (d) { return d.plays.some(function (r) { return zone(r) === "Red zone" }) }).length, tds = drives.filter(function (d) { return end(d).t === "Touchdown" }).length;
      var tiles = [["Plays", P.length], ["Yards", yds], ["Yds / play", r1(yds / Math.max(1, P.length))], ["3rd down", conv + " of " + t3.length], ["Big plays", P.filter(expl).length], ["Turnovers", to], ["Red zone trips", rz], ["Touchdowns", tds]];
      var tl = "<div class='sktiles'>" + tiles.map(function (t) { return "<div><span>" + t[0] + "</span><b" + (typeof t[1] === "number" ? " data-count='" + t[1] + "'" : "") + ">" + t[1] + "</b></div>" }).join("") + "</div>";
      return [{ title: "Game summary · vs " + gname.replace(/^vs /, ""), blocks: [note((c.side === "self" ? "Our offense" : "Their offense") + " in one game. Pick another game from the Game list above the report."), tl, h2("Drive by drive"), tbl(["#", "Plays", "Yards", "Started", "Result"], drives.map(function (d, i) { var y = d.plays.reduce(function (a, r) { return a + (r.gain || 0) }, 0), e = end(d), s = toGoal(d.plays[0]); return [i + 1, d.plays.length, y, s == null ? "-" : s > 50 ? "own " + (100 - s) : "opp " + s, { v: e.t, cls: e.cls }] })), dotStrip(P, "Every play, in order")], games: games, game: gname }];
    } },
    special: { name: "Special teams", who: "both", build: function (c) {
      var K = (c.side === "self" ? c.oursAll : c.theirAll).filter(function (r) { return r.odk === "K" }); if (!K.length) return [{ title: "Special teams", blocks: [note("No kicking plays (K) in this film.")] }];
      var g = {}; K.forEach(function (r) { var k = String(r.ptRaw || r.type || "Kick").toUpperCase(); (g[k] = g[k] || []).push(r) });
      return [{ title: "Special teams", blocks: [tbl(["Unit", "Plays", "Avg yds", "Most common result", "Hash"], Object.keys(g).sort(function (a, b) { return g[b].length - g[a].length }).map(function (k) { var P = g[k], w = P.filter(function (r) { return r.gain != null }), res = top(P, function (r) { return r.resRaw || r.res }), hs = top(P, function (r) { return r.hash }); return [k, P.length, w.length ? r1(w.reduce(function (a, r) { return a + r.gain }, 0) / w.length) : "-", res ? res[0] + " (" + res[1] + ")" : "-", hs ? hs[0] + " (" + hs[1] + ")" : "-"] }))] }];
    } }
  };

  // ---------- position views ----------
  var POS = [
    { id: "all", name: "All (no position)", re: null },
    { id: "qb", name: "QB / OC", re: /key tend|down & distance|blitz|hurts|matchup|call ideas|3rd down|red zone|rpo|tendencies to break|coverage|tells|summary|giving|sequencing|p&10/i },
    { id: "rb", name: "RB", re: /key tend|down & distance|formation|hash|blitz|hurts|rb align|negative runs|explosive|red zone|heat|tells|runs/i },
    { id: "ol", name: "OL", re: /key tend|down & distance|formation faced|blitz|hash|negative runs|3rd down|tells|front|short/i },
    { id: "wr", name: "WR / TE", re: /key tend|down & distance|blitz|hurts|matchup|explosive|3rd down|red zone|pass|coverage|tells/i },
    { id: "dl", name: "DL / LB", re: /formation|personnel|flow|key tend|down|tells|hash|runs|heat/i },
    { id: "db", name: "DB", re: /formation|personnel|pass|explosive|3rd|red zone|key tend|tells/i },
    { id: "st", name: "Special teams", re: /special|kick|punt|return|game management/i },
    { id: "hc", name: "Head coach", re: /key tend|summary|matchup|call ideas|drive results|red zone|week|giving|tendencies to break|tells|game management|efficiency/i }
  ];
  function byPosition(sections, pos) {
    var P = POS.filter(function (p) { return p.id === pos })[0]; if (!P || !P.re) return { main: sections, rest: [] };
    var main = [], rest = []; sections.forEach(function (s) { (P.re.test(s.title || "") ? main : rest).push(s) });
    return { main: main, rest: rest };
  }

  // ---------- styles: restyle tables after SK.flow draws them ----------
  var STYLES = [
    ["classic", "Classic tables", "Today's look"], ["dashboard", "Dashboard", "Number tiles + bars"], ["heat", "Heat grid", "Shaded by value"], ["field", "Field view", "On a football field"],
    ["multiples", "Small multiples", "Mini chart per row"], ["deviation", "Above / below average", "Vs their normal"], ["goal", "Goal bars", "Vs the goal line"], ["waffle", "Waffle", "Squares per play"],
    ["corners", "Four corners", "Success vs volume"], ["gameflow", "Game flow", "Every play in order"], ["flow", "Flow", "Formation → play → result"], ["thennow", "Then vs now", "Early season vs lately"],
    ["trend", "Trend table", "Data bars + trend lines"], ["cards", "Cards", "One card per row"], ["ranked", "Ranked list", "Best to worst"], ["ink", "Ink saver", "Prints cheap"]
  ].map(function (s) { return { id: s[0], name: s[1], desc: s[2] } });
  STYLES.unshift({ id: "visual", name: "Visual", desc: "Charts + field", main: 1 }); STYLES.forEach(function (x) { if (/^(classic|cards|ink)$/.test(x.id)) x.main = 1 });
  STYLES.filter(function (x) { return x.id === "classic" })[0].name = "Simple"; STYLES.filter(function (x) { return x.id === "ink" })[0].name = "Print";
  function num(t) { var m = String(t).replace(/,/g, "").match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null }
  function parseTable(t) {
    var hr = t.tHead ? t.tHead.rows[t.tHead.rows.length - 1] : null; if (!hr || !t.tBodies[0]) return null;
    var head = [].map.call(hr.cells, function (c) { return c.textContent.trim() }), rows = [];
    [].forEach.call(t.tBodies[0].rows, function (tr) { var cs = [].map.call(tr.cells, function (c) { return c.textContent.trim() }); if (cs.length < 2) return; rows.push({ label: cs[0], cells: cs.slice(1), all: /^(all|season|total|per game|avg|average)$/i.test(cs[0]), gray: tr.classList.contains("gy") }) });
    if (rows.length < 2 || head.length < 2) return null;
    // the column to chart: Eff% first, then a run %, then any % column, then a count
    var hd = head.slice(1), pick = -1;
    [/^eff%?$/i, /eff/i, /^%$/, /run ?%|run$/i, /%/, /^#$|plays|rows/i].some(function (re) { for (var i = 0; i < hd.length; i++) if (re.test(hd[i]) && rows.filter(function (r) { return num(r.cells[i]) != null }).length >= 2) { pick = i; return true } return false });
    if (pick < 0) for (var i = 0; i < hd.length; i++) if (rows.filter(function (r) { return num(r.cells[i]) != null }).length >= rows.length / 2) { pick = i; break }
    if (pick < 0) return null;
    var cnt = -1; for (var j = 0; j < hd.length; j++) if (/^#$|plays|rows/i.test(hd[j])) { cnt = j; break }
    var isPct = rows.some(function (r) { return /%/.test(r.cells[pick]) }) || /%/.test(hd[pick]);
    return { head: hd, rows: rows, pick: pick, cnt: cnt, isPct: isPct, label: head[0], metric: hd[pick] || "" };
  }
  function barHTML(T, mode) {
    var data = T.rows.filter(function (r) { return !r.all && num(r.cells[T.pick]) != null }), base = T.rows.filter(function (r) { return r.all && !/per game|avg|average/i.test(r.label) })[0] || T.rows.filter(function (r) { return r.all })[0], bv = base ? num(base.cells[T.pick]) : null;
    if (mode === "ranked") data = data.slice().sort(function (a, b) { return num(b.cells[T.pick]) - num(a.cells[T.pick]) });
    var vals = data.map(function (r) { return num(r.cells[T.pick]) }), mx = Math.max.apply(null, vals.concat(T.isPct ? [100] : [1])), mn = Math.min.apply(null, vals.concat([0]));
    var h = "<div class='skbars " + mode + "'><div class='skbars-h'><span>" + esc(T.label) + "</span><span>" + esc(T.metric) + (bv != null && mode !== "ranked" ? " · all: " + esc(base.cells[T.pick]) : "") + "</span></div>";
    data.slice(0, 18).forEach(function (r, i) {
      var v = num(r.cells[T.pick]), n = T.cnt >= 0 ? num(r.cells[T.cnt]) : null, small = n != null && n < 5;
      if (mode === "deviation" && bv != null) { var dv = v - bv, span = Math.max.apply(null, vals.map(function (x) { return Math.abs(x - bv) }).concat([1])), w = Math.abs(dv) / span * 50; h += "<div class='skbar" + (small ? " gy" : "") + "'><span class='l'>" + esc(r.label) + "</span><span class='t dev'><i class='mv-grow " + (dv >= 0 ? "pos" : "neg") + "' style='--d:" + i * 45 + "ms;width:" + w.toFixed(1) + "%;" + (dv >= 0 ? "left:50%" : "right:50%") + "'></i></span><span class='v'>" + (dv >= 0 ? "+" : "") + r1(dv) + (T.isPct ? "" : "") + "</span></div>"; return }
      if (mode === "goal") { var goal = /eff/i.test(T.metric) ? 50 : bv != null ? bv : null, w2 = (v - Math.min(0, mn)) / (mx - Math.min(0, mn)) * 100; h += "<div class='skbar" + (small ? " gy" : "") + "'><span class='l'>" + esc(r.label) + "</span><span class='t goal'><i class='mv-grow' style='--d:" + i * 45 + "ms;width:" + w2.toFixed(1) + "%;background:" + (goal != null && v >= goal ? C.ok : C.bad) + "'></i>" + (goal != null ? "<b style='left:" + ((goal - Math.min(0, mn)) / (mx - Math.min(0, mn)) * 100).toFixed(1) + "%'></b>" : "") + "</span><span class='v' data-count='" + v + "' data-suf='" + (T.isPct ? "%" : "") + "'>" + esc(r.cells[T.pick]) + "</span></div>"; return }
      if (mode === "waffle") { var on = Math.round(Math.max(0, Math.min(100, v)) / 5); h += "<div class='skbar" + (small ? " gy" : "") + "'><span class='l'>" + esc(r.label) + "</span><span class='t wf'>" + Array.apply(null, Array(20)).map(function (_, k) { return "<i class='mv-pop" + (k < on ? " on" : "") + "' style='--d:" + (i * 20 + k * 12) + "ms'></i>" }).join("") + "</span><span class='v'>" + esc(r.cells[T.pick]) + "</span></div>"; return }
      var w3 = (v - Math.min(0, mn)) / ((mx - Math.min(0, mn)) || 1) * 100;
      h += "<div class='skbar" + (small ? " gy" : "") + "'><span class='l'>" + (mode === "ranked" ? "<em>" + (i + 1) + "</em>" : "") + esc(r.label) + "</span><span class='t" + (mode === "ranked" ? " lolli" : "") + "'><i class='mv-grow' style='--d:" + i * 45 + "ms;width:" + w3.toFixed(1) + "%'></i></span><span class='v' data-count='" + v + "' data-suf='" + (T.isPct ? "%" : "") + "'>" + esc(r.cells[T.pick]) + "</span></div>";
    });
    return h + (data.length > 18 ? "<div class='sknote'>Top 18 shown; all rows are in the table.</div>" : "") + "</div>";
  }
  function multiplesHTML(T) {
    var cols = []; T.head.forEach(function (h, i) { if (T.rows.filter(function (r) { return num(r.cells[i]) != null }).length >= 2 && cols.length < 4 && /%|avg|gain|eff|#/i.test(h)) cols.push(i) }); if (!cols.length) cols = [T.pick];
    var mx = cols.map(function (i) { return Math.max.apply(null, T.rows.map(function (r) { return num(r.cells[i]) || 0 }).concat([1])) });
    return "<div class='skmult'>" + T.rows.slice(0, 16).map(function (r, ri) { return "<div class='" + (r.all ? "all" : "") + "'><b>" + esc(r.label) + "</b>" + cols.map(function (i, k) { var v = num(r.cells[i]); return "<span><small>" + esc(T.head[i]) + "</small><i class='mv-grow' style='--d:" + (ri * 30 + k * 40) + "ms;width:" + (v == null ? 0 : Math.max(3, v / mx[k] * 100)).toFixed(0) + "%'></i><em>" + esc(r.cells[i]) + "</em></span>" }).join("") + "</div>" }).join("") + "</div>";
  }
  function cardsHTML(T) {
    return "<div class='skcards'>" + T.rows.slice(0, 20).map(function (r) { return "<div class='skcard" + (r.all ? " all" : "") + "'><b>" + esc(r.label) + "</b><span class='big' data-count='" + (num(r.cells[T.pick]) || 0) + "' data-suf='" + (T.isPct ? "%" : "") + "'>" + esc(r.cells[T.pick]) + "</span><small>" + esc(T.metric) + "</small>" + T.head.map(function (h, i) { return i === T.pick || !r.cells[i] || r.cells[i] === "-" ? "" : "<span>" + esc(h) + ": <b>" + esc(r.cells[i]) + "</b></span>" }).slice(0, 7).join("") + "</div>" }).join("") + "</div>";
  }
  function cornersHTML(T) {
    var xi = T.cnt >= 0 ? T.cnt : -1, yi = T.pick; if (xi < 0 || xi === yi) return null;
    var P = T.rows.filter(function (r) { return !r.all && num(r.cells[xi]) != null && num(r.cells[yi]) != null }); if (P.length < 3) return null;
    var xs = P.map(function (r) { return num(r.cells[xi]) }), ys = P.map(function (r) { return num(r.cells[yi]) }), X = Math.max.apply(null, xs), Ymin = Math.min.apply(null, ys), Ymax = Math.max.apply(null, ys), W = 600, H = 300, ym = ys.reduce(function (a, b) { return a + b }, 0) / ys.length, xm = xs.reduce(function (a, b) { return a + b }, 0) / xs.length;
    function px(v) { return 40 + v / (X || 1) * (W - 70) } function py(v) { return H - 30 - (Ymax > Ymin ? (v - Ymin) / (Ymax - Ymin) : .5) * (H - 60) }
    var s = "<line x1='" + px(xm) + "' y1='10' x2='" + px(xm) + "' y2='" + (H - 30) + "' stroke='#bbb' stroke-dasharray='4 4'/><line x1='40' y1='" + py(ym) + "' x2='" + (W - 20) + "' y2='" + py(ym) + "' stroke='#bbb' stroke-dasharray='4 4'/>";
    s += "<text x='" + (W - 22) + "' y='18' text-anchor='end' font-size='11' fill='" + C.ok + "'>used a lot, works</text><text x='44' y='" + (H - 36) + "' font-size='11' fill='" + C.bad + "'>rare, doesn't work</text>";
    P.forEach(function (r, i) { var x = px(num(r.cells[xi])), y = py(num(r.cells[yi])); s += "<g class='mv-pop' style='--d:" + i * 50 + "ms'><circle cx='" + x.toFixed(1) + "' cy='" + y.toFixed(1) + "' r='6' fill='" + (num(r.cells[yi]) >= ym ? C.ok : C.bad) + "'/><text x='" + (x + 8).toFixed(1) + "' y='" + (y + 4).toFixed(1) + "' font-size='11' fill='#222'>" + esc(r.label.slice(0, 16)) + "</text></g>" });
    s += "<text x='" + (W / 2) + "' y='" + (H - 6) + "' text-anchor='middle' font-size='11' fill='#555'>" + esc(T.head[xi]) + " (how often) →</text><text x='12' y='" + (H / 2) + "' font-size='11' fill='#555' transform='rotate(-90 12 " + (H / 2) + ")' text-anchor='middle'>" + esc(T.head[yi]) + " →</text>";
    return "<svg class='skviz' viewBox='0 0 " + W + " " + H + "'>" + s + "</svg>";
  }
  function heatTable(t, T) {
    T.head.forEach(function (h, i) { var vs = T.rows.map(function (r) { return r.all ? null : num(r.cells[i]) }).filter(function (v) { return v != null }); if (vs.length < 3) return; var lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs); if (hi === lo) return;
      [].forEach.call(t.tBodies[0].rows, function (tr, ri) { var r = T.rows[ri]; if (!r || r.all) return; var c = tr.cells[i + 1], v = num(c && c.textContent); if (c && v != null && !/^-?$/.test(c.textContent.trim())) { c.style.background = heat(v, lo, hi, "var(--sk-color,#d93732)"); c.classList.add("mv-pop"); c.style.setProperty("--d", (ri * 25 + i * 15) + "ms") } }) });
  }
  function trendTable(t, T) {
    var vs = T.rows.filter(function (r) { return !r.all }).map(function (r) { return num(r.cells[T.pick]) }).filter(function (v) { return v != null }), mx = Math.max.apply(null, vs.concat([1]));
    [].forEach.call(t.tBodies[0].rows, function (tr, ri) { var r = T.rows[ri]; if (!r) return; var c = tr.cells[T.pick + 1], v = num(c && c.textContent); if (!c || v == null) return; c.classList.add("skdatabar"); c.style.setProperty("--w", Math.max(2, v / mx * 100).toFixed(0) + "%") });
  }
  // report-wide visuals for the styles that need the plays themselves, not a table
  function topVisual(style, ctx) {
    var L = (ctx.rows || []).filter(rp); if (!L.length) return "";
    if (style === "dashboard") { var n = L.length, t3 = L.filter(function (r) { return r.dn === 3 }); var tiles = [["Plays", n, ""], ["Run %", pct(L.filter(isRun).length, n), "%"], ["Success", pct(L.filter(eff).length, n), "%"], ["Big plays", L.filter(expl).length, ""], ["Yds / play", r1(L.reduce(function (a, r) { return a + (r.gain || 0) }, 0) / n), ""], ["3rd down", t3.length ? pct(t3.filter(function (r) { return r.gain >= r.dist }).length, t3.length) : 0, "%"]]; return "<div class='sktiles'>" + tiles.map(function (t) { return "<div><span>" + t[0] + "</span><b data-count='" + t[1] + "' data-suf='" + t[2] + "'>" + t[1] + t[2] + "</b></div>" }).join("") + "</div>" }
    if (style === "visual") return topVisual("dashboard", ctx) + fieldSVG(fieldCells(L, function (P) { return pct(P.filter(eff).length, P.length) }), "Success on the field", { color: C.ok });
    if (style === "field") return fieldSVG(fieldCells(L, function (P) { return pct(P.filter(eff).length, P.length) }), "Success rate on the field", { color: C.ok }) + fieldSVG(fieldCells(L, function (P) { return pct(P.filter(isRun).length, P.length) }), "Run % on the field", { color: C.mid });
    if (style === "gameflow") { var g = {}; L.forEach(function (r) { (g[r.game.name] = g[r.game.name] || []).push(r) }); return Object.keys(g).map(function (k) { return dotStrip(g[k], "vs " + k.replace(/^vs /, "")) }).join("") }
    if (style === "flow") { var f = {}; L.forEach(function (r) { if (r.form) (f[r.form] = f[r.form] || []).push(r) }); var ks = Object.keys(f).sort(function (a, b) { return f[b].length - f[a].length }).slice(0, 8); if (!ks.length) return ""; var mx = f[ks[0]].length;
      return "<div class='skflowlbl'>Formation → run or pass → worked or not</div><div class='sksank'>" + ks.map(function (k, i) { var P = f[k], parts = [[P.filter(function (r) { return isRun(r) && eff(r) }).length, C.ok, "run, worked"], [P.filter(function (r) { return isRun(r) && !eff(r) }).length, "#9FE1CB", "run, didn't"], [P.filter(function (r) { return isPass(r) && eff(r) }).length, "#378ADD", "pass, worked"], [P.filter(function (r) { return isPass(r) && !eff(r) }).length, "#B5D4F4", "pass, didn't"]]; return "<div><b>" + esc(k) + " <small>" + P.length + "</small></b><span class='mv-grow' style='--d:" + i * 60 + "ms;width:" + Math.max(8, P.length / mx * 100).toFixed(0) + "%'>" + parts.map(function (p) { return p[0] ? "<i style='flex:" + p[0] + ";background:" + p[1] + "' title='" + p[2] + ": " + p[0] + "'></i>" : "" }).join("") + "</span></div>" }).join("") + "</div><div class='sklegend'><i style='background:" + C.ok + "'></i>run, worked <i style='background:#9FE1CB'></i>run, didn't <i style='background:#378ADD'></i>pass, worked <i style='background:#B5D4F4'></i>pass, didn't</div>" }
    if (style === "thennow") { var games = []; L.forEach(function (r) { if (games.indexOf(r.game.name) < 0) games.push(r.game.name) }); if (games.length < 4) return "<p class='sknote'>Then vs now needs 4+ games.</p>"; var last = games.slice(-3), A = L.filter(function (r) { return last.indexOf(r.game.name) < 0 }), B = L.filter(function (r) { return last.indexOf(r.game.name) >= 0 });
      var ms = [["Run %", function (P) { return pct(P.filter(isRun).length, P.length) }], ["Success", function (P) { return pct(P.filter(eff).length, P.length) }], ["Run success", function (P) { var R = P.filter(isRun); return pct(R.filter(eff).length, R.length) }], ["Pass success", function (P) { var R = P.filter(isPass); return pct(R.filter(eff).length, R.length) }], ["Big play %", function (P) { return pct(P.filter(expl).length, P.length) }]];
      return "<div class='skflowlbl'>Earlier games (" + (games.length - 3) + ") vs the last 3</div><div class='skdumb'>" + ms.map(function (m, i) { var a = m[1](A), b = m[1](B); return "<div><span>" + m[0] + "</span><span class='tr'><i class='a' style='left:" + a + "%'></i><i class='b mv-slide' style='--from:" + a + "%;left:" + b + "%;--d:" + i * 80 + "ms'></i><em style='left:" + Math.min(a, b) + "%;width:" + Math.abs(b - a) + "%'></em></span><b>" + a + "% → " + b + "%</b></div>" }).join("") + "</div><div class='sklegend'><i style='background:#888'></i>earlier <i style='background:var(--sk-color,#d93732)'></i>last 3 games</div>" }
    return "";
  }
  function applyStyle(root, style, ctx) {
    root.classList.add("st-" + style);
    var tv = ctx.noTop ? "" : topVisual(style, ctx); if (tv) { var box = document.createElement("section"); box.className = "skfsec skviztop"; box.innerHTML = "<h3>" + esc(STYLES.filter(function (s) { return s.id === style })[0].name) + "</h3>" + tv; var first = root.querySelector(".skfsec"); root.insertBefore(box, first) }
    if (/^(classic|ink|field|gameflow|flow|thennow)$/.test(style)) return;
    root.querySelectorAll(".skfsec:not(.skviztop) table.skt").forEach(function (t) {
      if (t.classList.contains("wrap") || t.closest(".skkeep")) return; var T = parseTable(t); if (!T) return; var wrap = t.closest(".skfscroll") || t, html = null;
      if (style === "heat") return heatTable(t, T); if (style === "trend") return trendTable(t, T);
      if (style === "visual") style = "goal";
      if (style === "dashboard" || style === "deviation" || style === "goal" || style === "waffle" || style === "ranked") html = barHTML(T, style === "dashboard" ? "bars" : style);
      else if (style === "multiples") html = multiplesHTML(T); else if (style === "cards") html = cardsHTML(T); else if (style === "corners") html = cornersHTML(T);
      if (style === "waffle" && !T.isPct) html = barHTML(T, "bars");
      if (style === "deviation" && !T.rows.some(function (r) { return r.all })) html = barHTML(T, "ranked");
      if (!html) return;
      var d = document.createElement("div"); d.className = "skrestyled"; d.innerHTML = html; wrap.parentNode.insertBefore(d, wrap);
      var det = document.createElement("details"); det.className = "sknums"; det.innerHTML = "<summary>Show the numbers</summary>"; wrap.parentNode.insertBefore(det, wrap); det.appendChild(wrap);
      var hint = det.previousElementSibling && det.previousElementSibling.previousElementSibling; if (hint && hint.classList && hint.classList.contains("skfmore")) hint.remove();
    });
  }

  // ---------- easier reading ----------
  var WORDS = [[/^Eff ?%$/i, "Success"], [/^Eff allowed$/i, "Success allowed"], [/\bEff%/g, "Success"], [/\bMFC\b/g, "1-high"], [/\bMFO\b/g, "2-high"], [/\bP&10\b/g, "1st play of drive"], [/\bR\/P\b/g, "Run/pass"], [/\bYPC\b/g, "Yds/run"], [/\bYPA\b/g, "Yds/pass"], [/\bYPP\b/g, "Yds/play"]];
  function plain(root) {
    root.querySelectorAll("th, .skfsec > h3, .skh2, .skbars-h span").forEach(function (el) { if (el.children.length) return; var t = el.textContent; WORDS.forEach(function (w) { t = t.replace(w[0], w[1]) }); if (t !== el.textContent) el.textContent = t });
    // small samples say so
    root.querySelectorAll("table.skt tr.gy td:first-child").forEach(function (td) { if (!/small sample/.test(td.textContent)) td.insertAdjacentHTML("beforeend", " <small class='sksm'>small sample</small>") });
  }
  function trim(root) {
    root.querySelectorAll("table.skt").forEach(function (t) { var hr = t.tHead && t.tHead.rows[t.tHead.rows.length - 1]; if (!hr || hr.cells.length <= 6 || t.classList.contains("wrap") || t.tHead.rows.length > 1) return; t.classList.add("sktrim"); var b = document.createElement("button"); b.type = "button"; b.className = "skmore"; b.textContent = "More columns (" + (hr.cells.length - 6) + ")"; b.addEventListener("click", function () { var on = t.classList.toggle("sktrim"); b.textContent = on ? "More columns (" + (hr.cells.length - 6) + ")" : "Fewer columns" }); var w = t.closest(".skfscroll") || t; w.parentNode.insertBefore(b, w.nextSibling) });
  }
  function headline(sec) { var t = sec.querySelector("table.skt"); if (!t) return ""; var T = parseTable(t); if (!T) return ""; var a = T.rows.filter(function (r) { return r.all })[0]; if (!a) return ""; var v = String(a.cells[T.pick] || "").trim(); if (!v || /^(-|0%?|0\.0)$/.test(v)) return ""; var m = T.metric.replace(/\s+/g, " ").trim(); WORDS.forEach(function (w) { m = m.replace(w[0], w[1]) }); m = m.replace(/^Effallowed$/i, "Success allowed"); return m + ": " + v }
  function fold(root) {
    var secs = [].slice.call(root.querySelectorAll(":scope > .skfsec:not(.skviztop)")); if (secs.length < 2) return;
    secs.forEach(function (sec, i) { if (sec.classList.contains("skquicksec")) return; var h = sec.querySelector(":scope > h3"); if (!h) return; var hl = headline(sec); sec.classList.add("skfold"); if (i > 0 || secs.some(function (x) { return x.classList.contains("skquicksec") })) sec.classList.add("shut"); h.setAttribute("role", "button"); h.setAttribute("tabindex", "0"); if (hl) h.insertAdjacentHTML("beforeend", "<span class='skhl'>" + esc(hl) + "</span>");
      function tog() { sec.classList.toggle("shut") } h.addEventListener("click", tog); h.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tog() } }) });
    if (secs.length > 3) { var bar = document.createElement("div"); bar.className = "skfoldall"; bar.innerHTML = "<button type='button'>Open all sections</button>"; bar.firstChild.addEventListener("click", function () { var any = secs.some(function (x) { return x.classList.contains("shut") }); secs.forEach(function (x) { x.classList.toggle("shut", !any) }); this.textContent = any ? "Close all sections" : "Open all sections" }); root.insertBefore(bar, secs[0]) }
  }
  function openSection(root, name) { var re = new RegExp("^" + String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), hit = null; root.querySelectorAll(".skfsec").forEach(function (s) { var h = s.querySelector("h3"); if (!hit && h && re.test(h.firstChild ? h.firstChild.textContent.trim() : h.textContent.trim())) hit = s }); if (!hit) return false; hit.classList.remove("shut"); var d = hit.closest("details"); if (d) d.open = true; hit.scrollIntoView({ behavior: "smooth", block: "start" }); hit.classList.add("skhit"); setTimeout(function () { hit.classList.remove("skhit") }, 1800); return true }
  // ---------- motion ----------
  function motionOn() { try { if (localStorage.getItem("solutions-motion") === "off") return false } catch (e) {} return !(G.matchMedia && G.matchMedia("(prefers-reduced-motion: reduce)").matches) }
  function animate(root) {
    if (!motionOn()) { root.classList.add("still"); return }
    root.classList.add("moving"); setTimeout(function () { root.classList.remove("moving"); root.classList.add("moved") }, 2600);
    root.querySelectorAll("[data-count]").forEach(function (el) { var to = parseFloat(el.dataset.count), suf = el.dataset.suf || "", dec = String(el.dataset.count).indexOf(".") >= 0 ? 1 : 0, t0 = null; if (isNaN(to)) return; var keep = el.textContent;
      function step(ts) { if (!t0) t0 = ts; var p = Math.min(1, (ts - t0) / 700), e = 1 - Math.pow(1 - p, 3); el.textContent = (to * e).toFixed(dec) + suf; if (p < 1) requestAnimationFrame(step); else el.textContent = keep } requestAnimationFrame(step) });
  }
  // after a refresh (new film added), flash the numbers that changed
  function snapshot(root) { var m = {}; root.querySelectorAll("table.skt").forEach(function (t, ti) { [].forEach.call(t.querySelectorAll("td"), function (c, ci) { m[ti + ":" + ci] = c.textContent }) }); return m }
  function flash(root, before) { if (!before || !motionOn()) return; root.querySelectorAll("table.skt").forEach(function (t, ti) { [].forEach.call(t.querySelectorAll("td"), function (c, ci) { var k = ti + ":" + ci; if (before[k] != null && before[k] !== c.textContent) c.classList.add("skchanged") }) }) }

  // ---------- presentation mode (TV in the film room) ----------
  function present(root, title) {
    var secs = [].slice.call(root.querySelectorAll(".skfsec")); if (!secs.length) return; var i = 0, ov = document.createElement("div"); ov.className = "skpresent"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Presentation");
    ov.innerHTML = "<div class='skp-top'><span class='skp-t'></span><span class='skp-n'></span><button type='button' data-x>Exit</button></div><div class='skp-body'></div><div class='skp-nav'><button type='button' data-p>← Back</button><button type='button' data-n>Next →</button></div>";
    document.body.appendChild(ov); document.body.classList.add("skp-open");
    function show() { var b = ov.querySelector(".skp-body"); b.innerHTML = ""; var w = document.createElement("div"); w.className = "skflow " + [].filter.call(root.classList, function (c) { return /^st-/.test(c) }).join(" "); w.style.setProperty("--sk-color", root.style.getPropertyValue("--sk-color")); var cl = secs[i].cloneNode(true); cl.classList.remove('shut'); cl.querySelectorAll('.shut').forEach(function (x) { x.classList.remove('shut') }); w.appendChild(cl); b.appendChild(w); ov.querySelector(".skp-t").textContent = title || ""; ov.querySelector(".skp-n").textContent = (i + 1) + " / " + secs.length; animate(w) }
    function go(d) { i = Math.max(0, Math.min(secs.length - 1, i + d)); show() }
    function close() { document.removeEventListener("keydown", key); ov.remove(); document.body.classList.remove("skp-open") }
    function key(e) { if (e.key === "Escape") close(); else if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); go(1) } else if (e.key === "ArrowLeft" || e.key === "PageUp") go(-1) }
    ov.addEventListener("click", function (e) { if (e.target.closest("[data-x]")) close(); else if (e.target.closest("[data-n]")) go(1); else if (e.target.closest("[data-p]")) go(-1) });
    document.addEventListener("keydown", key); show();
  }

  // ---------- one call to draw a report ----------
  var CSS = "" +
    ".skquick{list-style:none;margin:4px 0;padding:0;display:grid;gap:8px;counter-reset:q}.skquick li{counter-increment:q;display:grid;grid-template-columns:30px 1fr;gap:2px 10px;padding:10px 12px;border-radius:10px;background:#f5f5f5;border-left:5px solid var(--sk-color);cursor:default}.skquick li[data-sec]{cursor:pointer}.skquick li:before{content:counter(q);grid-row:1/3;font:800 20px/1 Arial,sans-serif;color:var(--sk-color);align-self:center}.skquick span{font-size:17px;font-weight:700;line-height:1.3}.skquick small{color:#666;font-size:12.5px}" +
    ".skfold>h3{cursor:pointer;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;user-select:none}.skfold>h3:after{content:'−';margin-left:auto;color:#999;font-size:20px;line-height:1}.skfold.shut>h3:after{content:'+'}.skfold.shut>*:not(h3){display:none}.skfold.shut{padding-bottom:12px}.skhl{font:600 13px Arial,sans-serif;text-transform:none;letter-spacing:0;color:#555;background:#f1f1f1;border-radius:999px;padding:2px 9px}" +
    ".skfoldall{display:flex;justify-content:flex-end;padding:8px 14px 0}.skfoldall button,.skmore{font:700 12.5px Arial,sans-serif;background:#f1f1f1;border:1px solid #ddd;border-radius:8px;padding:6px 10px;color:#333;cursor:pointer}.skmore{margin:4px 0 6px}" +
    ".sktrim tr>*:nth-child(n+7){display:none}.sksm{font-size:10.5px;color:#888;font-weight:400}.skhit{outline:3px solid #f5c518;outline-offset:-3px}" +
    ".skflow table.skt td.gr,.skflow table.skt td.rd{background:transparent!important;color:inherit}.skflow table.skt td.am{background:#fff3b0!important}" +
    ".skflow{--sk-color:#d93732}.skflow .skviz{width:100%;height:auto;display:block;margin:6px 0 10px}.skflow .skflowlbl{font-weight:700;font-size:13px;margin:10px 0 2px}" +
    ".skbars{margin:6px 0 8px}.skbars-h{display:flex;justify-content:space-between;font-size:12px;color:#666;border-bottom:1px solid #ddd;padding-bottom:3px;margin-bottom:4px}" +
    ".skbar{display:grid;grid-template-columns:minmax(80px,32%) 1fr 56px;gap:8px;align-items:center;font-size:14px;padding:3px 0}.skbar .l{overflow-wrap:anywhere}.skbar .l em{display:inline-block;min-width:20px;font-style:normal;color:#777}.skbar .v{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}.skbar.gy{opacity:.55}" +
    ".skbar .t{position:relative;height:14px;background:#f0f0f0;border-radius:7px;overflow:hidden}.skbar .t i{position:absolute;top:0;bottom:0;left:0;background:var(--sk-color);border-radius:7px;transform-origin:left}" +
    ".skbar .t.lolli{background:none;height:14px}.skbar .t.lolli:before{content:'';position:absolute;left:0;right:0;top:6px;height:2px;background:#eee}.skbar .t.lolli i{height:2px;top:6px;bottom:auto;background:#444}.skbar .t.lolli i:after{content:'';position:absolute;right:-6px;top:-5px;width:12px;height:12px;border-radius:50%;background:var(--sk-color)}" +
    ".skbar .t.dev{background:none}.skbar .t.dev:before{content:'';position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:#999}.skbar .t.dev i.pos{left:50%;background:#1D9E75;transform-origin:left}.skbar .t.dev i.neg{left:auto;background:#D85A30;transform-origin:right}" +
    ".skbar .t.goal b{position:absolute;top:-3px;bottom:-3px;width:3px;background:#111;transform:translateX(-1px)}" +
    ".skbar .t.wf{background:none;display:grid;grid-template-columns:repeat(20,1fr);gap:2px;height:16px}.skbar .t.wf i{position:static;background:#e6e6e6;border-radius:2px}.skbar .t.wf i.on{background:var(--sk-color)}" +
    ".skmult{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:6px 0}.skmult>div{border:1px solid #e3e3e3;border-radius:8px;padding:8px}.skmult>div.all{background:#f3f3f3}.skmult b{display:block;font-size:13px;margin-bottom:4px}.skmult span{display:grid;grid-template-columns:52px 1fr 38px;gap:4px;align-items:center;font-size:11px;margin:2px 0}.skmult span i{height:8px;background:var(--sk-color);border-radius:4px;transform-origin:left}.skmult em{font-style:normal;text-align:right;font-weight:700}" +
    ".skcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;margin:6px 0}.skcard{border:1px solid #e3e3e3;border-left:5px solid var(--sk-color);border-radius:8px;padding:9px 10px;display:flex;flex-direction:column;gap:2px;font-size:12.5px}.skcard.all{background:#f3f3f3}.skcard>b{font-size:14px}.skcard .big{font-size:24px;font-weight:800;line-height:1.1}.skcard small{color:#777}" +
    ".sktiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px;margin:6px 0 10px}.sktiles>div{background:#f4f4f4;border-radius:10px;padding:10px 12px;border-top:4px solid var(--sk-color)}.sktiles span{display:block;font-size:12px;color:#666}.sktiles b{font-size:26px;font-weight:800;font-variant-numeric:tabular-nums}" +
    ".sktrend{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:6px 0 10px}.sktrend>div{background:#f6f6f6;border-radius:10px;padding:8px 10px;display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 8px}.sktrend span{font-size:12px;color:#555;grid-column:1/3}.sktrend b{font-size:20px}.sktrend small{grid-column:1/3;color:#888;font-size:11px}" +
    ".sksank>div{display:grid;grid-template-columns:minmax(90px,30%) 1fr;gap:8px;align-items:center;margin:4px 0;font-size:13px}.sksank span{display:flex;height:18px;border-radius:5px;overflow:hidden;transform-origin:left}.sksank i{display:block;height:100%}.sklegend{font-size:11.5px;color:#555;margin:6px 0}.sklegend i{display:inline-block;width:11px;height:11px;border-radius:2px;margin:0 4px 0 10px;vertical-align:-1px}" +
    ".skdumb>div{display:grid;grid-template-columns:minmax(90px,28%) 1fr 92px;gap:8px;align-items:center;font-size:13.5px;margin:6px 0}.skdumb .tr{position:relative;height:16px;background:linear-gradient(#e5e5e5,#e5e5e5) center/100% 2px no-repeat}.skdumb .tr i{position:absolute;top:2px;width:12px;height:12px;border-radius:50%;transform:translateX(-6px)}.skdumb i.a{background:#888}.skdumb i.b{background:var(--sk-color)}.skdumb em{position:absolute;top:7px;height:2px;background:var(--sk-color);opacity:.5}.skdumb b{text-align:right;font-size:12.5px}" +
    ".skspark{vertical-align:middle}.skdatabar{background:linear-gradient(90deg,color-mix(in srgb,var(--sk-color) 28%,transparent) var(--w),transparent var(--w))!important}" +
    ".sknums{margin:4px 0 8px;font-size:13px}.sknums summary{cursor:pointer;color:#555;font-weight:700}.skrest{margin:12px 14px}.skrest summary{cursor:pointer;font-weight:700;padding:8px 0}" +
    ".skchanged{animation:skflash 1.6s ease}@keyframes skflash{0%,30%{background:#fff3b0}100%{}}" +
    ".st-ink table.skt th{background:#fff!important;color:#111!important;border-bottom:1.5px solid #111}.st-ink table.skt tbody tr td{background:#fff!important;border-bottom:1px solid #ddd}.st-ink table.skt td.am,.st-ink table.skt td.gr,.st-ink table.skt td.rd{background:#fff!important;text-decoration:underline}.st-ink .skfh{background:#fff!important;color:#111;border-bottom:2px solid #111}.st-ink .skfh span{color:#555}.st-ink .skfsec{border-top:1px solid #ddd}" +
    // motion: things grow, pop and slide in once, never in print or for reduced motion
    ".skflow.moving .mv-grow{animation:skgrow .7s cubic-bezier(.2,.8,.2,1) both;animation-delay:var(--d,0ms)}.skflow.moving .mv-pop{animation:skpop .45s ease both;animation-delay:var(--d,0ms)}.skflow.moving .mv-draw{stroke-dasharray:400;animation:skdraw 1s ease both}.skflow.moving .mv-slide{animation:skslide .8s ease both;animation-delay:var(--d,0ms)}.skflow.moving .skfsec{animation:skin .5s ease both}" +
    "@keyframes skgrow{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes skpop{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:none}}@keyframes skdraw{from{stroke-dashoffset:400}to{stroke-dashoffset:0}}@keyframes skslide{from{left:var(--from)}}@keyframes skin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}" +
    ".skdumb .skflow .mv-grow{transform-origin:left}.skbar .t.dev i.neg.mv-grow{transform-origin:right}" +
    "@media (prefers-reduced-motion:reduce){.skflow *{animation:none!important}}@media print{.skfold.shut>*:not(h3){display:revert!important}.skfold>h3:after,.skfoldall,.skmore{display:none!important}.sktrim tr>*:nth-child(n+7){display:revert!important}.skflow *{animation:none!important}.skflow{border-radius:0;max-width:none}.skflow .skfsec{break-inside:avoid-page}.sknums{display:none}.sknums[open]{display:block}.skpresent{display:none}}" +
    ".skpresent{position:fixed;inset:0;z-index:30000;background:#0d0e12;color:#fff;display:flex;flex-direction:column}.skp-top{display:flex;gap:12px;align-items:center;padding:10px 16px;font:700 15px Barlow,Arial,sans-serif;text-transform:uppercase;letter-spacing:.04em}.skp-top .skp-n{margin-left:auto;color:#aaa}.skpresent button{font:700 15px Barlow,Arial,sans-serif;background:#1d2128;color:#fff;border:1px solid #333;border-radius:8px;padding:9px 16px;cursor:pointer}" +
    ".skp-body{flex:1;overflow:auto;padding:0 16px}.skp-body .skflow{max-width:1300px;font-size:clamp(15px,1.6vw,22px)}.skp-body .skflow table.skt{font-size:clamp(13px,1.4vw,20px)}.skp-nav{display:flex;justify-content:space-between;padding:10px 16px}body.skp-open{overflow:hidden}";
  function css() { if (document.getElementById("solviz-css")) return; var s = document.createElement("style"); s.id = "solviz-css"; s.textContent = CSS; document.head.appendChild(s) }
  // opt: {style, pos, color, logo, subtitle, ...SK.flow options}; ctx: {rows} the plays behind the report (for field / flow / trend visuals)
  function render(host, sections, opt, ctx) {
    css(); opt = opt || {}; ctx = ctx || {}; var style = opt.style || "classic", split = byPosition(sections, opt.pos || "all");
    SK.flow(split.main.length ? split.main : sections, host, opt);
    var root = host.querySelector(".skflow"); if (!root) return null; if (opt.color) root.style.setProperty("--sk-color", opt.color);
    if (opt.color) root.querySelectorAll(".skfh").forEach(function (h) { h.style.borderBottomColor = opt.color });
    if (opt.pos && opt.pos !== "all") { var P = POS.filter(function (p) { return p.id === opt.pos })[0]; var tag = document.createElement("div"); tag.className = "skfgames"; tag.innerHTML = "<b>" + esc(P.name) + " view</b> · the parts of this report that matter most for your position" + (split.rest.length ? " (" + split.rest.length + " more below)" : ""); root.insertBefore(tag, root.querySelector(".skfsec")) }
    root.querySelectorAll(".skfsec").forEach(function (sx) { var h = sx.querySelector("h3"); if (h && /^Quick look$/.test(h.textContent.trim())) sx.classList.add("skquicksec") });
    applyStyle(root, style, ctx);
    if (split.rest.length && split.main.length) { var tmp = document.createElement("div"); SK.flow(split.rest, tmp, { legend: false, foot: " " }); var rest = document.createElement("details"); rest.className = "skrest"; rest.innerHTML = "<summary>Everything else in this report (" + split.rest.length + ")</summary>"; [].slice.call(tmp.querySelectorAll(".skfsec")).forEach(function (s) { rest.appendChild(s) }); root.insertBefore(rest, root.querySelector(".skffoot")); applyStyle(rest, style, {}) }
    plain(root); if (opt.simple !== false) { trim(root); fold(root) }
    animate(root); return root;
  }
  G.SOLVIZ = { openSection: openSection, STYLES: STYLES, POS: POS, REPORTS: REPORTS, render: render, present: present, motionOn: motionOn, snapshot: snapshot, flash: flash, byPosition: byPosition, css: css };
})(typeof window !== "undefined" ? window : globalThis);
