// Full tracking view for one play: Wide or Tight film beside a field from above, all 22 players, the ball,
// the drawn card, the play log row, and numbers for every player. track.html hands it the play's saved tracking:
//   { v: 3, film: { wide, tight, routes, poster, card }, full: { ...the tracked play... } }
// film.routes is Wide with the play drawn on it (routes, speeds, the throw). It runs frame for frame with Wide, then holds on a summary.
// full.auto marks a play nobody has touched: no ball carrier or card yet. Since full.v 2 all 22 stay on the field: a man
// loses his number once the tracker isn't sure it is still him (players[k].sure = the frames it is), and the ball is
// drawn where it was really seen. In older ones a player disappears instead.
// It only draws what it is given. A blank means the tracking couldn't stand behind a number.
(function () {
  "use strict";
  var FPS = 30, UNIT = [" yd", " mph"], C = { off: "#f5f5f2", def: "#1c8050", blitz: "#d6282e", ball: "#ff7a1a", bg: "#181e22", los: "#60b0ff", fd: "#ffd640" };
  var FONT = "Barlow, system-ui, sans-serif";
  var CSS = ".ft { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0 } .ft h3 { margin: 0 0 6px; font: 800 17px/1.1 var(--f-display); letter-spacing: .06em; text-transform: uppercase } .ft p { margin: 0 0 6px }" +
    ".ft .views { display: grid; grid-template-columns: minmax(0, 1fr); background: #101416; border-radius: 8px; overflow: hidden } .ft .film { position: relative; aspect-ratio: 16/9; background: #000 } .ft .film video, .ft .film canvas { position: absolute; inset: 0; width: 100%; height: 100% } .ft .film canvas { pointer-events: none }" +
    ".ft .trl { display: flex; flex-wrap: wrap; align-items: center; gap: 8px } .ft .trl b { font: 800 15px/1 var(--f-display); letter-spacing: .06em; text-transform: uppercase; color: var(--muted) } @media (max-width: 480px) { .ft .trl { gap: 6px } .ft .trl b { flex-basis: 100% } .ft .trl .btn { flex: 1 1 auto; padding-left: 5px; padding-right: 5px; font-size: 13px; letter-spacing: .01em } }" +
    ".ft .fmap { display: block; width: 100%; aspect-ratio: 1080/620 } .ft input[type=range] { width: 100%; height: 44px; margin: 0; accent-color: var(--gold) }" +
    ".ft .now { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 6px } .ft .now div { background: var(--panel2); border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px } .ft .now small { display: block; color: var(--muted) } .ft .now b { font: 800 21px/1.1 var(--f-display) }" +
    ".ft .key { font-size: 13px; color: var(--muted) } .ft .key i { display: inline-block; width: 11px; height: 11px; border-radius: 50%; margin: 0 5px 0 10px; vertical-align: -1px } .ft .key i:first-child { margin-left: 0 }" +
    ".ft .pcard { background: #fcfaf3; border-radius: 8px; overflow: auto; -webkit-overflow-scrolling: touch } .ft .pcard img { display: block; width: 100%; height: auto } .ft .pcard.big img { width: 1100px; max-width: none }" +
    ".ft .two { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px 24px } .ft .bz { background: #c3141c; color: #fff; border-radius: 6px; padding: 2px 8px; font-weight: 700 }" +
    ".ft dl { margin: 0 } .ft dl div { display: flex; justify-content: space-between; gap: 14px; padding: 6px 0; border-bottom: 1px solid var(--line) } .ft dt { color: var(--muted) } .ft dd { margin: 0; font-weight: 700; text-align: right }" +
    ".ft .tw { overflow-x: auto; -webkit-overflow-scrolling: touch } .ft table { border-collapse: collapse; width: 100%; font-size: 14px } .ft th, .ft td { padding: 6px 8px 6px 0; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top } .ft th { font-size: 12px; color: var(--muted) } .ft td.n, .ft th.n { text-align: right; white-space: nowrap } .ft td.note-c { min-width: 150px; padding-left: 8px }" +
    ".ft .gr td:first-child { min-width: 120px } .ft .gr th { vertical-align: bottom; min-width: 58px } .ft .jn { display: inline-block; min-width: 32px; text-align: center; padding: 1px 6px; border-radius: 12px; font-weight: 700; background: #fff; color: #161b1d } .ft .jn.d { background: #1c8050; color: #fff } .ft .rt i { display: inline-block; width: 11px; height: 11px; border-radius: 50%; margin-right: 7px } .ft .rt td.n { min-width: 74px } .ft .grp td { font-weight: 700; padding-top: 12px }" +
    ".ft .yes { color: #7fd99f; font-weight: 700 } .ft .miss { color: var(--gold); font-weight: 700 } .ft .ch { display: block; width: 100%; height: 200px; touch-action: pan-y; cursor: crosshair } .ft .ch:focus-visible, .ft input:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px }" +
    "@media (min-width: 700px) { .ft .two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) } }";
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i] != null) p.append(arguments[i]); return p }
  function btn(text, on, cls) { var b = el("button", text, "btn" + (cls ? " " + cls : "")); b.type = "button"; b.onclick = on; return b }
  function press(list, b) { list.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false") }) }
  function dl(rows) { var d = el("dl"); rows.forEach(function (r) { d.append(add(el("div"), el("dt", r[0]), el("dd", r[1]))) }); return d }
  function num(label) { return /^\d/.test(label) ? "No. " + label : label }
  function canvas(c) { var r = c.getBoundingClientRect(), p = Math.min(3, window.devicePixelRatio || 1), w = Math.round(r.width * p), h = Math.round(r.height * p); if (c.width !== w || c.height !== h) { c.width = w; c.height = h } var g = c.getContext("2d"); g.setTransform(p, 0, 0, p, 0, 0); g.clearRect(0, 0, r.width, r.height); return { g: g, w: r.width, h: r.height } }

  // Whose trails are drawn, kept from play to play and on this device.
  var TRAILS = [["Off", ""], ["Everyone", "all"], ["Offense", "off"], ["Defense", "def"]], trails = "";
  try { trails = localStorage.getItem("solutions-trails") || "" } catch (e) {}
  // One trail as pieces of line: [[from, to, hidden, unsure]], frames counted from the start of the play. A man who drops out of sight for a moment gets a dashed piece there; longer than that stays a gap.
  function pieces(xy, from, to, sure) {
    var out = [], i, last = null;
    for (i = from; i <= to; i++) { var a = xy[i]; if (!a || !a[3]) continue; var u = !sure(i), p = out[out.length - 1]; if (last == null || i - last > 20) out.push([i, i, false, u]); else if (i - last > 1) out.push([last, i, true, u]); else if (p[2] || p[3] !== u) out.push([last, i, false, u]); else p[1] = i; last = i }
    return out.filter(function (p) { return p[1] > p[0] });
  }
  function smooth(xy) { return xy.map(function (a, i) { if (!a) return null; var x = 0, y = 0, n = 0, j; for (j = Math.max(0, i - 4); j <= Math.min(xy.length - 1, i + 4); j++) if (xy[j]) { x += xy[j][0]; y += xy[j][1]; n++ } return [x / n, y / n, 0, a[3]] }) }

  var live = null;      // the play on screen; opening another one shuts it down first
  function close() { if (!live) return; live.dead = true; live.vids.forEach(function (v) { v.pause(); v.removeAttribute("src"); v.load() }); window.removeEventListener("resize", live.draw); live.box.replaceChildren(); live = null }

  function ink(c) { return parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 140 ? "#141414" : "#fff" }      // dark or white print, whichever reads on that color
  function show(box, data, names) {
    close();
    if (!document.getElementById("ftCss")) { var st = el("style", CSS); st.id = "ftCss"; document.head.append(st) }
    var D = data.full, film = data.film || {}, A = D.first, frame = D.snap, cur = film.routes ? 2 : 0, rate = 0.5, pass = D.kind === "pass", auto = !!D.auto, all = auto && D.v >= 2, main = auto ? null : num(D.ml), us = names && names.us || "Offense", them = names && names.them || "Defense";
    var own = D.colors || {}, T = { off: own.off || C.off, def: own.def || C.def, own: !!own.def };      // each team in its own jersey color when the tracker read it
    var root = el("div", null, "ft"), blitz = D.blitz || [], blitzNames = blitz.map(function (k) { return num(D.players[k].label) }).join(", ");

    // ----- film and field -----
    var CAMS = ["Wide", "Tight", "Routes"], vids = [film.wide, film.tight, film.routes].map(function (src, i) { var v = el("video"); v.playsInline = true; v.muted = true; v.preload = i === cur ? "auto" : "metadata"; v.hidden = i !== cur; if (i === cur && film.poster) v.poster = film.poster; if (src) v.src = src; return v });
    var map = el("canvas", null, "fmap"); map.setAttribute("role", "img"); map.setAttribute("aria-label", "Field from above with every player and the ball");
    var over = el("canvas"), paths = {}, view = D.cam || {}, spots = [view.wide, view.tight, view.wide]; over.setAttribute("aria-hidden", "true"); Object.keys(D.players).forEach(function (k) { paths[k] = smooth(D.players[k].xy) });
    var who = TRAILS.map(function (t) { return btn(t[0], function () { trails = t[1]; try { localStorage.setItem("solutions-trails", trails) } catch (e) {} press(who, who[TRAILS.indexOf(t)]); tnote.hidden = !trails; draw() }) }), tnote = el("p", "Trails start at the snap." + (D.cam ? "" : " On this play they show on the field from above only.") + " Dashed = he was hidden for a moment. Faint = less sure it\u2019s the same man.", "key");
    press(who, who[TRAILS.map(function (t) { return t[1] }).indexOf(trails)] || who[0]); tnote.hidden = !trails;
    var play = btn("Play", toggle, "pri"), cams = CAMS.map(function (n, i) { return btn(n, function () { camera(i) }) }), speeds = [["1×", 1], ["½×", 0.5], ["¼×", 0.25]].map(function (s) { var b = btn(s[0], function () { rate = s[1]; vids.forEach(function (v) { v.playbackRate = rate }); press(speeds, b) }); return b });
    press(cams, cams[cur]); press(speeds, speeds[1]); cams[1].hidden = !film.tight; cams[2].hidden = !film.routes;
    var slider = el("input"); slider.type = "range"; slider.min = D.first; slider.max = D.last; slider.step = 1; slider.setAttribute("aria-label", "Move through the play"); slider.oninput = function () { vids[cur].pause(); seek(+slider.value) };
    var jumps = el("div", null, "row"); D.ev.forEach(function (e) { jumps.append(btn(e[0], function () { vids[cur].pause(); seek(e[1]) })) });
    var tiles = (all ? [["t", "Time from snap"], ["ball", "Ball"], ["kept", "Players on the field"]] : auto ? [["t", "Time from snap"], ["kept", "Players followed"]] : [["t", "Time from snap"], ["ball", "Ball"], ["mph", "Speed"], ["near", "Closest to " + main], ["last", pass ? "Rusher to QB" : "From the line"]]).reduce(function (o, x) { o[x[0]] = { name: el("small", x[1]), val: el("b") }; return o }, {});
    var now = el("div", null, "now"); Object.keys(tiles).forEach(function (k) { now.append(add(el("div"), tiles[k].name, tiles[k].val)) });
    var key = el("p", null, "key"); [[T.off, us], [T.def, them]].concat(all ? [[C.ball, "Ball or ball carrier"]] : auto ? [] : [[C.blitz, "Blitzer"], [C.ball, "Ball or ball carrier"]]).forEach(function (x) { var i = el("i"); i.style.background = x[0]; key.append(i, x[1]) }); key.append((D.alone ? ". Tight didn't match Wide on this play, so it was tracked from Wide only" : "") + ". Hollow = hidden, position filled in. Blue = line of scrimmage." + (all ? " No number = a player is there, but it isn't sure which one." + (Object.keys(D.players).some(function (k) { return /^~/.test(D.players[k].label || "") }) ? " ~ in front of a number = it couldn't be read on this play, but he is the one who plays there on the plays around it." : "") : auto ? " A player disappears when the tracker is no longer sure who he is." : " Yellow = first down."));
    add(root, add(el("div", null, "views"), add(el("div", null, "film"), vids[0], vids[1], vids[2], over), map), add(el("div", null, "row"), play, cams[2], cams[0], cams[1], speeds[0], speeds[1], speeds[2]), add(el("div", null, "trl"), el("b", "Trails"), who[0], who[1], who[2], who[3]), tnote, slider, jumps, now, key);

    // ----- the play drawn up: every route's numbers at this moment, and the summary -----
    var drawn = D.drawn && D.drawn.rec.length ? D.drawn : null, cells = [];
    if (drawn) {
      var rt = el("table", null, "gr rt"); add(rt, add(el("tr"), el("th", "Route"), el("th", "Yards deep", "n"), el("th", "Speed", "n"), el("th", "Open by", "n")));
      drawn.rec.forEach(function (m) { var dot = el("i"), a = el("td", null, "n"), b = el("td", null, "n"), c = el("td", null, "n"); dot.style.background = m.color; add(rt, add(el("tr"), add(el("td"), dot, m.name), a, b, c)); cells.push([a, b, c]) });
      add(root, add(el("section"), el("h3", "Routes right now"), add(el("div", null, "tw"), rt), el("p", "Open by = yards to the closest defender. ~ means it\u2019s less sure to be the same man. A dash means nobody could be measured there.", "note")));
      if (drawn.card.length) add(root, add(el("section"), el("h3", "Play summary, estimates"), dl(drawn.card)));
    }

    // ----- card, or the blitz line on a run -----
    var bz = el("p"); if (blitzNames) add(bz, el("span", "Blitz: " + blitzNames, "bz")); else bz.textContent = "No linebacker or defensive back blitzed.";
    if (all) add(root, add(el("section"), el("h3", "No hand marks"), el("p", "The tracker did this play by itself. The ball shows only where the camera really sees it: in a player\u2019s hands or in the air. Gain is how far the ball moved by the start of the next clip, so it needs that clip too. ~ before a down means it\u2019s a likely guess.")));
    else if (auto) add(root, add(el("section"), el("h3", "No hand marks"), el("p", "The tracker did this play by itself. It doesn\u2019t fill in the ball, run or pass, gain, routes, coverage or blitz yet.")));
    else if (pass && film.card) {
      var pic = el("img"), frameBox = el("div", null, "pcard"), big = btn("Make it bigger", function () { big.textContent = frameBox.classList.toggle("big") ? "Fit to screen" : "Make it bigger" });
      pic.src = film.card; pic.alt = "Drawn play card. " + D.title + ". " + D.cov + ". " + (blitzNames ? "Blitz: " + blitzNames : "No blitz"); frameBox.append(pic);
      add(root, add(el("section"), el("h3", "Card: routes and coverage"), frameBox, add(el("div", null, "row"), big)), add(el("div", null, "two"), add(el("section"), el("h3", D.cov), el("p", D.covt), bz), add(el("section"), el("h3", "Routes"), dl(D.routes || []))));
    } else add(root, add(el("section"), el("h3", "Blitz"), bz, el("p", D.covt)));

    // ----- play log row: what the film says beside what the coach charted -----
    var log = el("table"); add(log, add(el("tr"), el("th", ""), el("th", "From the film"), el("th", "Your chart")));
    D.rows.forEach(function (r) { var c = el("td", r[2]); if (r[3] != null) add(c, " ", el("span", r[0] === "Gain" ? (r[3] === 1 ? "within 1 yd" : r[3] === 2 ? "within 2 yd" : "off") : r[3] ? "match" : "miss", r[3] ? "yes" : "miss")); add(log, add(el("tr"), el("td", r[0]), el("td", r[1]), c)) });
    add(root, add(el("section"), el("h3", "Play log row"), add(el("div", null, "tw"), log), el("p", "Shown side by side only. Your chart is never changed from here.", "note")));

    // ----- numbers -----
    var facts = el("div", null, "two"); D.facts.forEach(function (f) { facts.append(add(el("section"), el("h3", f[0]), dl(f[1]))) }); root.append(facts);
    var series = [], tops = [], charts = [];
    if (!auto) {
    series = [D.near.slice(D.snap - A, D.down - A + 1), D.players[D.main].xy.slice(D.snap - A, D.down - A + 1).map(function (a) { return a && a[2] })];
    tops = series.map(function (s, i) { var m = Math.max(i ? 16 : 8, Math.ceil(Math.max.apply(null, s.filter(function (z) { return z != null }).concat(0)) / 4) * 4); return m > 16 ? Math.ceil(m / 8) * 8 : m });
    charts = ["Closest defender to " + main + ", yards", "Speed of " + main + ", mph"].map(function (t) { var c = el("canvas", null, "ch"); c.tabIndex = 0; c.setAttribute("role", "img"); c.setAttribute("aria-label", t); c.dataset.title = t; return c });
    add(root, add(el("div", null, "two"), add(el("section"), el("h3", charts[0].dataset.title), charts[0]), add(el("section"), el("h3", charts[1].dataset.title), charts[1])));
    }
    charts.forEach(function (c) { var down = false, go = function (e) { vids[cur].pause(); seek(Math.max(D.snap, Math.min(D.down, c._at(e.clientX - c.getBoundingClientRect().left)))) };
      c.onpointerdown = function (e) { down = true; go(e) }; c.onpointermove = function (e) { if (down) go(e) }; c.onpointerup = c.onpointercancel = c.onpointerleave = function () { down = false };
      c.onkeydown = function (e) { var s = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (s) { e.preventDefault(); vids[cur].pause(); seek(frame + s) } } });
    if (all) {
      D.groups.forEach(function (g) { if (!g.rows.length) return; var t = el("table", null, "gr"), h = add(el("tr"), el("th", "Player")); g.cols.forEach(function (c) { h.append(el("th", c, "n")) }); t.append(h);
        g.rows.forEach(function (r) { var tr = el("tr"); r.forEach(function (v, i) { tr.append(el("td", v == null ? "\u2013" : v, i ? "n" : "")) }); t.append(tr) });
        add(root, add(el("section"), el("h3", g.title), add(el("div", null, "tw"), t))) });
      add(root, el("p", "Distances are in yards. On the lines, + is forward for that side and \u2013 is back. ~ means a player is seen there but it is less sure to be the same man. A dash means the tracker lost him, so there is no fair number.", "note"));
    }
    var tb = el("table"); if (!all) { add(tb, add(el("tr"), el("th", "No."), el("th", "Top mph", "n"), el("th", "Yards run", "n"), el("th", auto ? "Followed" : "Seen", "n"), el("th", auto ? "Sure for" : "On this play", auto ? "" : "note-c")));
    [[true, us], [false, them]].forEach(function (g) { var h = el("td", g[1]); h.colSpan = 5; add(tb, add(el("tr", null, "grp"), h));
      D.table.filter(function (r) { return !!r.off === g[0] }).forEach(function (r) { var dash = function (x) { return x == null ? "–" : x }; add(tb, add(el("tr"), add(el("td"), el("span", r.n, "jn" + (r.off ? "" : " d"))), el("td", dash(r.top), "n"), el("td", dash(r.dist), "n"), el("td", r.seen + "%", "n"), el("td", r.note || "", auto ? "" : "note-c"))) }) });
    add(root, add(el("section"), el("h3", "Every player"), add(el("div", null, "tw"), tb), el("p", "A position instead of a number means the number couldn't be read. Linemen have no speed because they are hidden too often for a fair one. " + (auto ? "Followed is how much of the film after the snap the tracker was sure of him; his speed and yards cover only that part." : "Seen is how much of the play the camera found him."), "note"))); }
    add(root, el("p", "Positions are good to about a yard and speeds to about 1 or 2 mph. " + (D.hand ? "On this play, who is who, the exact moments, and the route, coverage and blitz names were set by hand." : auto ? (D.byHand || "Nothing on this play was set by hand.") : "Who is who after the snap is an estimate."), "note"));

    // ----- drawing -----
    function xy(k, f) { return D.players[k].xy[f - A] }
    function sure(k, f) { var s = D.players[k].sure; return !s || s.some(function (r) { return f - A >= r[0] && f - A < r[1] }) }
    function carrier(f) { if (all) { var b = D.ball[f - A]; return b && (b[0] === "with" || b[0] === "center") ? b[1] : null } if (auto) return null; if (pass) return f < D.throw ? "QB" : D.tgt; var c = D.cars[0][0]; D.cars.forEach(function (x) { if (f >= x[1]) c = x[0] }); return c }
    function trailed(k) { return !!trails && (trails === "all" || (trails === "off") === !!D.players[k].off) }
    // Trails from the snap to this moment. at(x, y) puts a spot on the field on the canvas, or gives null when it is behind the camera.
    function drawTrails(g, at, w) {
      g.save(); g.lineJoin = g.lineCap = "round";
      Object.keys(paths).filter(trailed).forEach(function (k) { var P = paths[k], col = D.players[k].off ? T.off : T.def, L = pieces(P, D.snap - A, frame - A, function (i) { return sure(k, A + i) });
        [["rgba(12,16,18,.55)", w + 2.2], [col, w]].forEach(function (s) { g.strokeStyle = s[0]; g.lineWidth = s[1]; L.forEach(function (p) { var on = false, i, q; g.globalAlpha = p[3] ? 0.6 : 1; g.setLineDash(p[2] ? [w * 1.5, w * 2.5] : []); g.beginPath(); for (i = p[0]; i <= p[1]; i += p[2] ? p[1] - p[0] : 1) { q = P[i] && at(P[i][0], P[i][1]); if (!q) { on = false; continue } if (on) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); on = true } g.stroke() }) }) });
      g.restore();
    }
    function drawFilm() {
      var m = canvas(over), H = (spots[cur] || [])[frame - A]; if (!trails || !H || hold || vids[cur].readyState < 2) return;      // nothing over the cover picture while the film loads
      drawTrails(m.g, function (x, y) { var z = H[6] * x + H[7] * y + H[8]; return z > 0 ? [(H[0] * x + H[1] * y + H[2]) / z * m.w, (H[3] * x + H[4] * y + H[5]) / z * m.h] : null }, Math.max(1.6, m.w / 420));
    }
    function drawMap() {
      var m = canvas(map), g = m.g, W = m.w, H = m.h, x0 = D.win[frame - A], span = 28.5, x1 = x0 + span, c = carrier(frame), X, i;
      var at = function (x, y) { return [y * W / 53.3, (x - x0) * H / span] }, line = function (x, col, w) { var y = at(x, 0)[1]; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() };
      g.fillStyle = C.bg; g.fillRect(0, 0, W, H); g.fillStyle = "#26323a"; [-10, 100].forEach(function (x) { var y = at(x, 0)[1]; g.fillRect(0, y, W, at(x + 10, 0)[1] - y) }); g.textAlign = "center"; g.textBaseline = "middle";
      for (X = Math.max(0, Math.ceil(x0 / 5) * 5); X < x1 && X <= 100; X += 5) { line(X, X % 100 ? "#4a545a" : "#c8cdcf", X % 100 ? 1 : 3); if (X % 10 === 0 && X % 100) { g.font = "700 " + Math.max(15, W * 0.034) + "px " + FONT; g.fillStyle = "#5b686e"; [9, 44.3].forEach(function (y) { var q = at(X, y); g.fillText(X > 50 ? 100 - X : X, q[0], q[1]) }) } }
      g.strokeStyle = "#59646a"; g.lineWidth = 1; for (X = Math.max(0, Math.ceil(x0)); X < x1; X++) [17.8, 35.5].forEach(function (y) { var q = at(X, y); g.beginPath(); g.moveTo(q[0], q[1] - 2); g.lineTo(q[0], q[1] + 2); g.stroke() });
      line(D.los, C.los, 2); if (D.fd != null) line(D.fd, C.fd, 2);
      var keys = Object.keys(D.players).sort(function (a, b) { return (a === c) - (b === c) }), r = Math.max(8.5, Math.min(13, W / 46)), isB = function (k) { return blitz.indexOf(k) >= 0 };
      if (trails) drawTrails(g, at, 2); else
      keys.forEach(function (k) { if (!xy(k, frame)) return; var on = false; g.beginPath(); for (i = Math.max(A, frame - FPS); i <= frame; i++) { var a = xy(k, i); if (!a) continue; if (all && !a[3]) { on = false; continue } var q = at(a[0], a[1]); if (on) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); on = true } g.strokeStyle = k === c && !all ? C.ball : isB(k) ? "#e8484d" : T.own ? (D.players[k].off ? T.off : T.def) + "8c" : D.players[k].off ? "#969ca0" : "#2e7852"; g.lineWidth = 2; g.stroke() });
      if (D.throw && frame >= D.throw) { var s = D.ball[D.throw - A], e = D.ball[Math.min(frame, D.catch) - A], p = at(s[0], s[1]), z = at(e[0], e[1]); g.setLineDash([7, 6]); g.strokeStyle = C.ball; g.lineWidth = 2.5; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(z[0], z[1]); g.stroke(); g.setLineDash([]) }
      keys.forEach(function (k) { var a = xy(k, frame), p = D.players[k]; if (!a) return; var q = at(a[0], a[1]), R = k === c || isB(k) ? r * 1.2 : r, col = k === c ? C.ball : isB(k) ? C.blitz : p.off ? T.off : T.def, seen = a[3], named = sure(k, frame); if (!named && k !== c) R *= 0.8;
        g.beginPath(); g.arc(q[0], q[1], R, 0, 7); g.fillStyle = seen ? col : C.bg; g.fill(); g.lineWidth = 1.5; g.strokeStyle = seen ? C.bg : p.off ? T.off : isB(k) ? "#ff7b80" : T.own ? T.def : "#4fbf88"; g.stroke();
        g.fillStyle = seen ? (k === c || isB(k) ? "#fff" : ink(p.off ? T.off : T.def)) : p.off ? T.off : isB(k) ? "#ffb0b3" : T.own ? T.def : "#8fe0b6"; if (!named) return; g.font = "700 " + Math.round(R * (p.label.length > 1 ? 1 : 1.15)) + "px " + FONT; g.fillText(p.label, q[0], q[1] + 0.5) });
      var b = all ? D.ball[frame - A] || [] : auto ? [0, 0, ""] : D.ball[frame - A]; if (b[0] === "at") b = [b[1], b[2], "snap"]; if (b[2] === "air" || b[2] === "snap") { var w = at(b[0], b[1]); g.beginPath(); g.ellipse(w[0], w[1], 7, 4.5, 0, 0, 7); g.fillStyle = C.ball; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.stroke() }
    }
    function drawChart(n) {
      var c = charts[n], m = canvas(c), g = m.g, W = m.w, H = m.h, cs = getComputedStyle(root), ink = cs.getPropertyValue("--ink").trim(), mut = cs.getPropertyValue("--muted").trim(), rule = cs.getPropertyValue("--line").trim(), bg = cs.getPropertyValue("--panel").trim();
      var L = 28, R = 10, T = 26, B = 26, len = series[n].length - 1, px = function (f) { return L + (f - D.snap) / len * (W - L - R) }, py = function (z) { return T + (1 - z / tops[n]) * (H - T - B) }, z, s;
      g.font = "13px " + FONT; g.textBaseline = "middle"; g.lineWidth = 1; g.textAlign = "right";
      for (z = 0; z <= tops[n]; z += tops[n] > 16 ? 8 : 4) { g.strokeStyle = rule; g.beginPath(); g.moveTo(L, py(z)); g.lineTo(W - R, py(z)); g.stroke(); g.fillStyle = mut; g.fillText(z, L - 7, py(z)) }
      g.textAlign = "center"; for (s = 0; s * FPS <= len; s++) if (!(len > 150 && s % 2)) g.fillText(s + (s ? "" : " s"), px(D.snap + s * FPS), H - 10);
      D.ev.slice(1, -1).forEach(function (e) { g.strokeStyle = mut; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(px(e[1]), T - 6); g.lineTo(px(e[1]), H - B); g.stroke(); g.setLineDash([]); g.fillText(e[0], px(e[1]), 10) });
      g.strokeStyle = C.ball; g.lineWidth = 2.2; g.lineJoin = "round"; g.beginPath(); var on = false; series[n].forEach(function (v, j) { if (v == null) { on = false; return } if (on) g.lineTo(px(D.snap + j), py(v)); else g.moveTo(px(D.snap + j), py(v)); on = true }); g.stroke();
      if (frame >= D.snap && frame <= D.down) { var v = series[n][frame - D.snap], x = px(frame); g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(x, T); g.lineTo(x, H - B); g.stroke();
        if (v != null) { g.beginPath(); g.arc(x, py(v), 5, 0, 7); g.fillStyle = C.ball; g.fill(); var t = (n ? Math.round(v) : v.toFixed(1)) + UNIT[n]; g.font = "700 14px " + FONT; var w = g.measureText(t).width, left = x + w + 16 > W, ty = Math.max(T + 8, py(v) - 15); g.textAlign = left ? "right" : "left"; g.fillStyle = bg; g.fillRect(left ? x - w - 13 : x + 5, ty - 10, w + 8, 20); g.fillStyle = ink; g.fillText(t, left ? x - 9 : x + 9, ty) } }
      c._at = function (p) { return Math.round(D.snap + (p - L) / (W - L - R) * len) };
    }
    function draw() {
      if (me.dead || !map.isConnected) return;
      drawMap(); drawFilm(); slider.value = frame; if (drawn) drawRoutes(); tiles.t.val.textContent = ((frame - D.snap) / FPS).toFixed(1) + " s";
      if (all) { var B = D.ball[frame - A]; tiles.ball.val.textContent = !B ? "Not seen" : B[0] === "air" ? "In the air" : B[0] === "center" ? "Center" : B[0] === "at" ? "Seen, no name" : !sure(B[1], frame) ? (B[2] ? "Not seen" : "Seen, no name") : (B[2] ? "Likely " : "") + (/^\d/.test(D.players[B[1]].label) ? "No. " + D.players[B[1]].label : D.players[B[1]].name || D.players[B[1]].label); tiles.kept.val.textContent = Object.keys(D.players).filter(function (k) { return xy(k, frame) }).length + ", " + Object.keys(D.players).filter(function (k) { return xy(k, frame) && sure(k, frame) }).length + " named"; return }
      if (auto) { tiles.kept.val.textContent = Object.keys(D.players).filter(function (k) { return xy(k, frame) }).length + " of 22"; return }
      drawChart(0); drawChart(1);
      var k = carrier(frame), a = xy(k, frame), b = D.ball[frame - A][2], n = D.near[frame - A], r = D.rush[frame - A], who = num(D.players[k].label), yd = function (v) { return v == null ? "–" : v.toFixed(1) + " yd" };
      tiles.t.val.textContent = ((frame - D.snap) / FPS).toFixed(1) + " s"; tiles.ball.val.textContent = { center: "Center", snap: "Snap", QB: num(D.players.QB.label), air: "In the air" }[b] || who;
      tiles.mph.name.textContent = "Speed of " + who; tiles.mph.val.textContent = a && a[2] != null ? Math.round(a[2]) + " mph" : "–"; tiles.near.val.textContent = yd(n);
      if (pass) tiles.last.val.textContent = frame >= D.snap && frame <= D.throw ? yd(r) : "–"; else { var past = a ? D.los - a[0] : null; tiles.last.val.textContent = past == null ? "–" : Math.abs(past).toFixed(1) + (past >= 0 ? " yd past" : " yd back") }
      slider.value = frame;
    }

    function drawRoutes() {
      var i = Math.round((frame - drawn.at) / drawn.step);
      drawn.rec.forEach(function (m, k) { [m.deep, m.mph, m.open].forEach(function (list, j) { var v = i < 0 ? null : list[Math.min(i, list.length - 1)], on = v != null && frame <= m.far; cells[k][j].textContent = !on ? "\u2013" : (frame > m.sure ? "~" : "") + (j === 2 ? v.toFixed(1) + " yd" : j ? v + " mph" : v < 0 ? -v + " back" : v) }) });
    }

    // ----- playing -----
    function clamp(f) { return Math.max(D.first, Math.min(D.last, f)) }
    var hold = false, turns = 0;      // hold: the Routes film is past the play, showing its summary
    function seek(f) { frame = clamp(f); hold = false; try { vids[cur].currentTime = (frame - A + 0.5) / FPS } catch (e) {} draw() }
    function toggle() { var v = vids[cur]; if (!v.paused) { v.pause(); return } if (v.ended || frame >= D.last - 1) seek(D.snap - 12); v.playbackRate = rate; v.play().catch(function () {}) }
    function camera(i) { if (i === cur) return; var going = !vids[cur].paused; vids[cur].pause(); vids[cur].hidden = true; cur = i; vids[cur].hidden = false; seek(frame); vids[cur].playbackRate = rate; if (going) vids[cur].play().catch(function () {}); press(cams, cams[i]) }
    // While it plays: which picture is on screen. A browser that can say so exactly is asked, so the trails sit still on the grass.
    function loop(turn) {
      var v = vids[cur], step = function (now, info) {
        if (me.dead || v.paused || turn !== turns || v !== vids[cur]) return; var t = info && info.mediaTime != null ? info.mediaTime : v.currentTime, i = Math.floor(t * FPS + 0.01), f = clamp(A + i), h = A + i > D.last; if (f !== frame || h !== hold) { frame = f; hold = h; draw() } next() },
        next = function () { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step); else requestAnimationFrame(step) };
      step();
    }
    vids.forEach(function (v, i) {
      v.addEventListener("play", function () { if (i === cur) { play.textContent = "Pause"; loop(++turns) } }); v.addEventListener("pause", function () { if (i === cur) play.textContent = "Play" });
      v.addEventListener("loadedmetadata", function () { if (i === cur && v.paused) { v.playbackRate = rate; seek(frame) } });
      ["loadeddata", "seeked"].forEach(function (e) { v.addEventListener(e, function () { if (i === cur && !me.dead && v.paused) draw() }) });
      v.addEventListener("error", function () { if (!me.dead && v.getAttribute("src")) key.textContent = "Couldn't load the " + CAMS[i] + " film. Check your connection and refresh." });
    });
    var me = live = { box: box, vids: vids, draw: draw, dead: false, seek: seek, info: function () { return { trails: trails, frame: frame, cam: cur, time: vids[cur].currentTime, ready: vids[cur].readyState, dur: vids[cur].duration, frames: D.last - D.first + 1, throwAt: auto ? D.snap : clamp(D.throw || D.cars[D.cars.length - 1][1]) } } };
    box.replaceChildren(root); window.addEventListener("resize", draw); draw();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    return me;
  }
  window.FullTrack = { show: show, close: close, live: function () { return live } };
})();
