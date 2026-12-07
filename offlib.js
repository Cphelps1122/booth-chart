/* Football Library engine (offseason courses).
   SolLib.add(topics) is called by each offlib_*.js content file. A topic is one lesson in the library:
     { id, cat, sub, title, sum, b:[lines], i:[lines], a:[lines], dia:[diagram], q:[{q, a:[answers], c:index of right answer, lv:"b"|"i"|"a", why}] }
   b / i / a are the beginner, intermediate and advanced parts. A line starting "## " is a subhead, "- " a bullet; **bold** works.
   {key} in any text is the school's own word for that thing (SolLib.WORDS), so every lesson speaks the program's language.
   Diagrams are drawn in SVG: x = yards left/right of the ball, y = yards downfield (offense at the bottom, going up). */
(function () {
  "use strict";
  var CATS = [
    { id: "basics", name: "Football 101", d: "The game itself: the field, downs, positions, scoring, penalties and how a play works." },
    { id: "tech", name: "Techniques", d: "Position by position: stance, steps, hands, eyes and the details that win reps." },
    { id: "scheme", name: "Scheme", d: "Run concepts, pass concepts, protections, screens and RPOs: who does what and why." },
    { id: "def", name: "Defenses", d: "Fronts, coverages and pressures: what they look like, how to ID them before the snap, and what beats them." },
    { id: "off", name: "Offenses", d: "Formations, personnel, motions and the big offensive systems." },
    { id: "sit", name: "Situational", d: "Down and distance, field zones, the clock, two-minute, four-minute and the plays that decide games." }
  ];
  var LV = { b: "Beginner", i: "Intermediate", a: "Advanced" };
  // the school's words. d = what the library calls it, g = group on the Words page, w = what it means (shown when a player taps the word)
  var WORDS = {
    // positions and spots
    qb: { d: "QB", g: "Positions", w: "Quarterback: takes the snap, hands off, runs or throws." },
    rb: { d: "RB", g: "Positions", w: "Running back: lines up in the backfield, carries the ball, blocks and catches." },
    x: { d: "X", g: "Positions", w: "Split end: the receiver on the line of scrimmage, usually to the boundary." },
    z: { d: "Z", g: "Positions", w: "Flanker: the outside receiver off the line, usually to the field." },
    h: { d: "H", g: "Positions", w: "Slot receiver: lines up inside the outside receiver." },
    y: { d: "Y", g: "Positions", w: "Tight end or inside slot: the inside eligible, often the TE." },
    te: { d: "TE", g: "Positions", w: "Tight end: lines up next to the tackle, blocks and catches." },
    ol: { d: "O-line", g: "Positions", w: "The five offensive linemen: left tackle, left guard, center, right guard, right tackle." },
    mike: { d: "Mike", g: "Positions", w: "The middle linebacker the offense counts as the middle of the defense." },
    will: { d: "Will", g: "Positions", w: "Weak-side linebacker." },
    sam: { d: "Sam", g: "Positions", w: "Strong-side linebacker, usually to the tight end or the passing strength." },
    nickel: { d: "Nickel", g: "Positions", w: "The fifth defensive back, usually covering a slot receiver." },
    // formations
    f2x2: { d: "Doubles", g: "Formations", w: "Two receivers on each side (2x2)." },
    f3x1: { d: "Trips", g: "Formations", w: "Three receivers to one side and one to the other (3x1)." },
    fempty: { d: "Empty", g: "Formations", w: "No back in the backfield: five receivers spread out." },
    fi: { d: "I", g: "Formations", w: "Fullback and tailback lined up behind the QB under center." },
    fpistol: { d: "Pistol", g: "Formations", w: "QB about 4 yards deep, the back right behind him." },
    // run game
    iz: { d: "Inside Zone", g: "Run game", w: "Zone run aimed at the guard-center area; the back reads the first down lineman past the center and cuts where the hole is." },
    oz: { d: "Outside Zone", g: "Run game", w: "Stretch run aimed outside the tackle; the line reaches, the back presses the edge and cuts up." },
    duo: { d: "Duo", g: "Run game", w: "Downhill run with double teams on both sides of the ball; the back reads the linebacker." },
    power: { d: "Power", g: "Run game", w: "Gap scheme: block down, kick out the end man on the line, pull the backside guard to lead up the hole." },
    counter: { d: "Counter", g: "Run game", w: "Gap scheme with misdirection: the back steps away, then follows two pullers back to the play side." },
    trap: { d: "Trap", g: "Run game", w: "A defensive lineman is let through on purpose, then trapped by a pulling lineman." },
    iso: { d: "Iso", g: "Run game", w: "Isolation: a lead blocker takes the linebacker one-on-one in the hole." },
    sweep: { d: "Sweep", g: "Run game", w: "Outside run with pullers leading around the edge." },
    zread: { d: "Zone Read", g: "Run game", w: "Inside zone where the QB reads the backside end: give if he stays, keep if he crashes." },
    veer: { d: "Veer", g: "Run game", w: "Option run: the QB reads the first defender outside the play-side tackle to give or keep." },
    option: { d: "Option", g: "Run game", w: "The QB reads defenders and decides who carries the ball." },
    draw: { d: "Draw", g: "Run game", w: "Shows pass first, then hands the ball off once rushers have run upfield." },
    holes: { d: "even holes right, odd holes left", g: "Run game", w: "How the program numbers the running holes." },
    // pass game
    rpo: { d: "RPO", g: "Pass game", w: "Run-pass option: a run play with a pass attached; the QB reads one defender to hand off or throw." },
    screen: { d: "Screen", g: "Pass game", w: "Throw behind the line to a receiver or back with blockers set up in front." },
    bubble: { d: "Bubble", g: "Pass game", w: "Quick screen to a slot receiver who bubbles back and out at the snap." },
    verts: { d: "Four Verticals", g: "Pass game", w: "Four receivers run deep, stretching the defense from sideline to sideline." },
    mesh: { d: "Mesh", g: "Pass game", w: "Two shallow crossers rub past each other under the linebackers." },
    smash: { d: "Smash", g: "Pass game", w: "Outside receiver runs a hitch, the inside receiver runs a corner over him: a high-low on the corner." },
    stick: { d: "Stick", g: "Pass game", w: "Quick three-level read to one side: a flat, a stick route at 5-6 yards, and a vertical." },
    flood: { d: "Flood", g: "Pass game", w: "Three receivers at three depths on one side: deep, middle and flat." },
    slantflat: { d: "Slant-Flat", g: "Pass game", w: "Quick game: slant outside, flat inside, a high-low on the flat defender." },
    curlflat: { d: "Curl-Flat", g: "Pass game", w: "Outside receiver curls at 10-12 yards, a flat route underneath: a high-low on the flat defender." },
    dagger: { d: "Dagger", g: "Pass game", w: "Seam clears out the middle, then a deep dig comes in behind the linebackers." },
    ycross: { d: "Y-Cross", g: "Pass game", w: "The Y runs a deep crossing route across the field, with a post and a check-down." },
    levels: { d: "Levels", g: "Pass game", w: "Two in-breaking routes at different depths to read the linebackers." },
    snag: { d: "Snag", g: "Pass game", w: "A triangle read: corner route, snag (sit) route and a flat." },
    hot: { d: "Hot", g: "Pass game", w: "The quick throw when there are more rushers than blockers." },
    // protection
    slide: { d: "Slide", g: "Protection", w: "The line all steps one way and blocks gaps; the back takes the other side." },
    man: { d: "Man protection", g: "Protection", w: "Each blocker is assigned a defender by count." }
  };
  var topics = [], byId = {};
  function add(list) { (list || []).forEach(function (t) { if (!t || !t.id || byId[t.id]) return; topics.push(t); byId[t.id] = t }) }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] }) }
  // the word a school uses for key (school table first, then the library default)
  function word(k, W) { var s = W && W[k]; if (s && typeof s === "object") s = s.d; return s || (WORDS[k] ? WORDS[k].d : k) }
  function wordWhat(k, W) { var s = W && W[k]; return (s && typeof s === "object" && s.w) || (WORDS[k] ? WORDS[k].w : "") }
  // text with {key} turned into the school's word (plain text)
  function plain(t, W) { return String(t || "").replace(/\{([a-z0-9]+)\}/g, function (m, k) { return WORDS[k] || (W && W[k]) ? word(k, W) : m }) }
  // safe HTML for one line: **bold** and tappable school words
  function inline(t, W) {
    var out = "", re = /\{([a-z0-9]+)\}/g, last = 0, m; t = String(t || "");
    while ((m = re.exec(t))) { out += bold(esc(t.slice(last, m.index))); var k = m[1]; out += (WORDS[k] || (W && W[k])) ? "<button type='button' class='lw' data-w='" + k + "'>" + esc(word(k, W)) + "</button>" : esc(m[0]); last = re.lastIndex }
    return out + bold(esc(t.slice(last)));
  }
  function bold(s) { return s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>") }
  // lines → HTML: "## " subhead, "- " bullet, else a paragraph
  function md(lines, W) {
    var h = "", ul = false; (lines || []).forEach(function (l) {
      l = String(l); var b = /^- /.test(l);
      if (b && !ul) { h += "<ul>"; ul = true } if (!b && ul) { h += "</ul>"; ul = false }
      if (/^## /.test(l)) h += "<h4>" + inline(l.slice(3), W) + "</h4>"; else if (b) h += "<li>" + inline(l.slice(2), W) + "</li>"; else if (l.trim()) h += "<p>" + inline(l, W) + "</p>";
    }); if (ul) h += "</ul>"; return h;
  }
  // plain text from md-style text a coach types (one line per paragraph)
  function lines(t) { return String(t || "").split(/\n/) }

  // ======================= diagrams =======================
  var OL = function () { return [[-4.2, 0, ""], [-2.1, 0, ""], [0, 0, "C"], [2.1, 0, ""], [4.2, 0, ""]] };
  // offensive formations: [x, y, label]
  var FORM = {
    "2x2": function () { return OL().concat([[0, -5, "Q"], [1.6, -5, "R"], [-20, -0.8, "X"], [-13, -1.2, "H"], [13, -1.2, "Y"], [20, -1.2, "Z"]]) },
    "3x1": function () { return OL().concat([[0, -5, "Q"], [-1.6, -5, "R"], [-20, -0.8, "X"], [9, -1.2, "Y"], [14, -1.2, "H"], [20, -1.2, "Z"]]) },
    "empty": function () { return OL().concat([[0, -5, "Q"], [-20, -0.8, "X"], [-13, -1.2, "R"], [8, -1.2, "Y"], [13, -1.2, "H"], [20, -1.2, "Z"]]) },
    "i": function () { return OL().concat([[0, -1, "Q"], [0, -4.5, "F"], [0, -7, "R"], [6.3, 0, "Y"], [-18, -0.8, "X"], [16, -1.2, "Z"]]) },
    "pistol": function () { return OL().concat([[0, -4, "Q"], [0, -7, "R"], [6.3, -0.5, "Y"], [-18, -0.8, "X"], [-12, -1.2, "H"], [16, -1.2, "Z"]]) },
    "ace": function () { return OL().concat([[0, -1, "Q"], [0, -6, "R"], [6.3, 0, "Y"], [-6.3, 0, "T"], [-18, -0.8, "X"], [16, -1.2, "Z"]]) },
    "gun1": function () { return OL().concat([[0, -5, "Q"], [1.6, -5, "R"], [6.3, 0, "Y"], [-18, -0.8, "X"], [-12, -1.2, "H"], [16, -1.2, "Z"]]) },
    "wing": function () { return OL().concat([[0, -1, "Q"], [0, -4.5, "F"], [-2.5, -4.5, "R"], [6.3, 0, "Y"], [7.6, -1.2, "W"], [-16, -0.8, "X"]]) }
  };
  // defensive fronts: [x, y, label]
  var FRONT = {
    "43": [[-5.4, 1, "E"], [-1.2, 1, "T"], [3.1, 1, "N"], [7.2, 1, "E"], [-4, 4.5, "W"], [1, 4.5, "M"], [6.3, 4.5, "S"]],
    "425": [[-5.4, 1, "E"], [-1.2, 1, "T"], [3.1, 1, "N"], [6.5, 1, "E"], [-3, 4.5, "W"], [2, 4.5, "M"], [11, 3.5, "$"]],
    "34": [[-5.2, 1, "E"], [0, 1, "N"], [5.2, 1, "E"], [-8, 2, "O"], [-2.5, 4.5, "M"], [2.5, 4.5, "M"], [9, 2, "O"]],
    "335": [[-4.2, 1, "E"], [0, 1, "N"], [4.2, 1, "E"], [-11, 4, "$"], [-3, 5, "W"], [3, 5, "M"], [11, 4, "S"]],
    "bear": [[-6.6, 1, "E"], [-2.6, 1, "T"], [0, 1, "N"], [2.6, 1, "T"], [6.6, 1, "E"], [-2, 4.5, "W"], [2, 4.5, "M"]],
    "under": [[-6.4, 1, "E"], [-3.1, 1, "T"], [1.1, 1, "N"], [5.2, 1, "E"], [-1, 4.5, "W"], [3, 4.5, "M"], [8, 1.2, "S"]]
  };
  // coverage shells: defensive backs [x, y, label] and drops [x, y, rx, ry]
  var SHELL = {
    c0: { db: [[-20, 1.5, "C"], [-13, 1.5, "N"], [13, 4, "S"], [20, 1.5, "C"]], z: [] },
    c1: { db: [[-20, 1.5, "C"], [-13, 5, "N"], [0, 13, "F"], [13, 5, "S"], [20, 1.5, "C"]], z: [[0, 16, 9, 4]] },
    c2: { db: [[-20, 5, "C"], [-11, 12, "S"], [11, 12, "S"], [20, 5, "C"]], z: [[-12, 18, 10, 4], [12, 18, 10, 4], [-20, 5, 4, 3], [20, 5, 4, 3]] },
    c3: { db: [[-20, 7, "C"], [0, 13, "F"], [10, 7, "S"], [20, 7, "C"]], z: [[-18, 17, 6, 4], [0, 18, 6, 4], [18, 17, 6, 4], [-12, 7, 4, 2.5], [12, 7, 4, 2.5]] },
    c4: { db: [[-20, 7, "C"], [-9, 10, "S"], [9, 10, "S"], [20, 7, "C"]], z: [[-19, 17, 4.5, 4], [-7, 17, 4.5, 4], [7, 17, 4.5, 4], [19, 17, 4.5, 4]] },
    c6: { db: [[-20, 6, "C"], [-9, 10, "S"], [10, 12, "S"], [20, 5, "C"]], z: [[-17, 17, 5, 4], [-6, 17, 5, 4], [12, 18, 10, 4], [20, 5, 4, 3]] },
    t2: { db: [[-20, 5, "C"], [-11, 12, "S"], [11, 12, "S"], [20, 5, "C"]], z: [[-12, 18, 9, 4], [12, 18, 9, 4], [0, 14, 3.5, 3]] }
  };
  // route shapes (yards, relative to the receiver; dir 1 = toward the sideline on his side)
  var ROUTE = {
    go: [[0, 18]], fade: [[0.5, 8], [1.5, 18]], slant: [[0, 2], [-5, 7]], hitch: [[0, 6], [-0.6, 5]], out: [[0, 10], [4, 10]], qout: [[0, 5], [3.5, 5]], in: [[0, 10], [-7, 10]], dig: [[0, 12], [-8, 12]],
    post: [[0, 10], [-5, 17]], corner: [[0, 10], [5, 16]], flat: [[1, 1], [6, 2.5]], wheel: [[2, 1], [5, 4], [5.5, 14]], seam: [[0, 16]], curl: [[0, 11], [-1, 9.5]], drag: [[-1, 2], [-12, 3]],
    whip: [[-2, 4], [2, 4.5]], swing: [[2, -0.5], [6, 0.5]], arrow: [[4, 3]], sit: [[0, 6], [-0.5, 6.2]], stick: [[0, 6], [-1.2, 6]], comeback: [[0, 13], [1.5, 11]], bubble: [[1.5, -1], [4, -0.5]],
    shallow: [[-2, 2], [-14, 3]], cross: [[-2, 6], [-18, 14]], snag: [[0, 5], [-2, 5.5]], spot: [[0, 5], [-2, 5.5]]
  };
  function rt(p, name, dir) { var R = ROUTE[name] || [[0, 10]], s = dir; return [[p[0], p[1]]].concat(R.map(function (q) { return [p[0] + q[0] * s, p[1] + q[1]] })) }
  // routes for a formation: map label → route name; the side's direction is the side the player is on
  function routes(form, map) { var o = []; form.forEach(function (p) { var r = map[p[2]]; if (!r) return; var dir = p[0] < 0 ? -1 : 1; if (Math.abs(p[0]) < 3) dir = map["_" + p[2]] || dir; o.push({ p: rt(p, r, dir), k: "r" }) }); return o }
  function dia(spec, opts) {
    spec = spec || {}; opts = opts || {};
    var vx = spec.vx || [-24, 24], vy = spec.vy || [-9, 21], W = vx[1] - vx[0], H = vy[1] - vy[0], S = 14;
    var X = function (x) { return ((x - vx[0]) * S).toFixed(1) }, Y = function (y) { return ((vy[1] - y) * S).toFixed(1) };
    var s = "<svg class='ldia' viewBox='0 0 " + W * S + " " + H * S + "' role='img' aria-label='" + esc(spec.cap || "Diagram") + "'>";
    s += "<rect width='100%' height='100%' fill='#1f5d2c' rx='10'/>";
    for (var yd = Math.ceil(vy[0] / 5) * 5; yd <= vy[1]; yd += 5) s += "<line x1='0' x2='" + W * S + "' y1='" + Y(yd) + "' y2='" + Y(yd) + "' stroke='rgba(255,255,255,.22)' stroke-width='1.5'/>";
    s += "<line x1='0' x2='" + W * S + "' y1='" + Y(0.5) + "' y2='" + Y(0.5) + "' stroke='#7fb2ff' stroke-width='2' stroke-dasharray='6 5'/>";
    if (spec.ltg != null) s += "<line x1='0' x2='" + W * S + "' y1='" + Y(spec.ltg) + "' y2='" + Y(spec.ltg) + "' stroke='#ffd23f' stroke-width='2.5'/>";
    s += "<defs><marker id='la' viewBox='0 0 10 10' refX='8' refY='5' markerWidth='6' markerHeight='6' orient='auto-start-reverse'><path d='M0 0L10 5L0 10z' fill='context-stroke'/></marker></defs>";
    (spec.z || []).forEach(function (z) { s += "<ellipse cx='" + X(z[0]) + "' cy='" + Y(z[1]) + "' rx='" + (z[2] * S).toFixed(1) + "' ry='" + (z[3] * S).toFixed(1) + "' fill='rgba(255,210,63,.16)' stroke='rgba(255,210,63,.75)' stroke-width='1.5'" + (z[4] ? "" : "") + "/>" + (z[4] ? "<text x='" + X(z[0]) + "' y='" + Y(z[1]) + "' fill='#ffe58a' font-size='12' text-anchor='middle' dominant-baseline='middle' font-family='Barlow,sans-serif'>" + esc(z[4]) + "</text>" : "") });
    (spec.L || []).forEach(function (l) {
      var c = { r: "#ffffff", run: "#ffd23f", b: "#9fd0ff", m: "#c9a0ff", d: "#ff8a80", read: "#6EC926" }[l.k] || "#fff";
      var d = l.p.map(function (q, i) { return (i ? "L" : "M") + X(q[0]) + " " + Y(q[1]) }).join("");
      s += "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='" + (l.k === "run" ? 3.2 : 2.4) + "'" + (l.k === "m" || l.k === "d" ? " stroke-dasharray='6 5'" : "") + (l.k === "b" ? "" : " marker-end='url(#la)'") + " stroke-linejoin='round'/>";
      if (l.k === "b" && l.p.length > 1) { var a = l.p[l.p.length - 2], e = l.p[l.p.length - 1], dx = e[0] - a[0], dy = e[1] - a[1], n = Math.hypot(dx, dy) || 1, px = -dy / n * 0.9, py = dx / n * 0.9;
        s += "<line x1='" + X(e[0] + px) + "' y1='" + Y(e[1] + py) + "' x2='" + X(e[0] - px) + "' y2='" + Y(e[1] - py) + "' stroke='" + c + "' stroke-width='3'/>" }
    });
    (spec.o || []).forEach(function (p) { s += "<circle cx='" + X(p[0]) + "' cy='" + Y(p[1]) + "' r='" + (S * .8) + "' fill='#fff' stroke='#0b0f14' stroke-width='1.5'/>" + (p[2] ? "<text x='" + X(p[0]) + "' y='" + Y(p[1]) + "' fill='#0b0f14' font-size='" + (p[2].length > 1 ? 10 : 12) + "' font-weight='800' text-anchor='middle' dominant-baseline='central' font-family='Barlow,sans-serif'>" + esc(p[2]) + "</text>" : "") });
    (spec.d || []).forEach(function (p) { s += "<text x='" + X(p[0]) + "' y='" + Y(p[1]) + "' fill='#ff8a80' font-size='16' font-weight='800' text-anchor='middle' dominant-baseline='central' font-family='Barlow Condensed,Barlow,sans-serif'>" + esc(p[2]) + "</text>" });
    (spec.t || []).forEach(function (p) { s += "<text x='" + X(p[0]) + "' y='" + Y(p[1]) + "' fill='#fff' font-size='13' font-weight='700' text-anchor='middle' font-family='Barlow,sans-serif'>" + esc(p[2]) + "</text>" });
    s += "</svg>";
    return "<figure class='ldf'>" + s + (spec.cap ? "<figcaption>" + inline(spec.cap, opts.W) + "</figcaption>" : "") + "</figure>";
  }
  // a pass concept: formation + routes + optional defense
  function pass(formName, map, more) { var f = FORM[formName](); more = more || {}; return { o: f, L: routes(f, map).concat(more.L || []), d: more.d, z: more.z, cap: more.cap, vy: more.vy, vx: more.vx } }
  // a defense: front + shell (+ who's blitzing)
  function defense(front, shell, more) { more = more || {}; var sh = SHELL[shell] || { db: [], z: [] }, F = FRONT[front] || [];
    return { o: (more.form ? FORM[more.form]() : FORM["2x2"]()), d: F.concat(sh.db), z: more.noZ ? [] : sh.z, L: more.L || [], cap: more.cap, vy: more.vy || [-7, 22] } }

  // ======================= quizzes =======================
  // a shuffled copy of a question: { q, a:[...], c } with c moved to its new spot
  function shuffleQ(q, rnd) { rnd = rnd || Math.random; var idx = q.a.map(function (_, i) { return i }); for (var i = idx.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = idx[i]; idx[i] = idx[j]; idx[j] = t }
    return { q: q.q, a: idx.map(function (i) { return q.a[i] }), c: idx.indexOf(q.c), why: q.why, lv: q.lv } }
  function lvOk(lv, set) { return !set || set.indexOf(lv || "b") >= 0 }
  // the lesson as the player sees it: chosen levels, words filled in
  function lesson(t, levels, W) { levels = levels || ["b", "i", "a"]; var h = "";
    levels.forEach(function (lv) { if (t[lv] && t[lv].length) h += "<section class='llv llv-" + lv + "'><h3>" + LV[lv] + "</h3>" + md(t[lv], W) + "</section>" });
    return h }
  window.SolLib = { CATS: CATS, LV: LV, WORDS: WORDS, topics: topics, get: function (id) { return byId[id] || null }, add: add, word: word, wordWhat: wordWhat, plain: plain, inline: inline, md: md, lines: lines, esc: esc,
    dia: dia, pass: pass, defense: defense, FORM: FORM, FRONT: FRONT, SHELL: SHELL, ROUTE: ROUTE, rt: rt, OL: OL, shuffleQ: shuffleQ, lvOk: lvOk, lesson: lesson };
  // ======================= one lesson on screen (coach preview and player app) =======================
  // r: { t, sum, parts:{b,i,a}, dia:[spec], txt, clip, img, play:{spec, name}, q:[...] }
  function clipHtml(u) { u = String(u || "").trim(); if (!/^https?:\/\//i.test(u)) return "";
    var yt = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,20})/.exec(u);
    if (yt) return "<div class='lclip'><iframe src='https://www.youtube.com/embed/" + yt[1] + "' style='width:100%;max-width:620px;aspect-ratio:16/9;border:0;border-radius:10px' allowfullscreen></iframe></div>";
    if (/\.(mp4|mov|m4v|webm)(\?|$)/i.test(u)) return "<div class='lclip'><video src='" + esc(u) + "' controls playsinline preload='metadata'></video></div>";
    return "<div class='lclip'><a href='" + esc(u) + "' target='_blank' rel='noopener'>Watch the clip ↗</a></div>" }
  function view(r, W) {
    var h = "<div class='lsn'>";
    if (r.sum) h += "<p style='color:var(--muted,#93a1b1)'>" + inline(r.sum, W) + "</p>";
    if (r.txt) h += md(lines(r.txt), W);
    if (r.play && r.play.spec) h += dia(r.play.spec, { W: W }); else if (r.play && r.play.name) h += "<p><b>Play:</b> " + esc(r.play.name) + "</p>";
    if (r.clip) h += clipHtml(r.clip);
    if (r.img && /^data:image\/(jpeg|png|webp);base64,/.test(r.img)) h += "<div class='limg'><img src='" + r.img + "' alt=''></div>";
    var parts = r.parts || {};
    ["b", "i", "a"].forEach(function (lv) { if (parts[lv] && parts[lv].length) h += "<section class='llv llv-" + lv + "'><h3>" + LV[lv] + "</h3>" + md(parts[lv], W) + "</section>" });
    (r.dia || []).forEach(function (d) { h += dia(d, { W: W }) });
    return h + "</div>";
  }
  // tappable school words: a small box with the meaning
  function wire(box, W, gloss) {
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".lw"); var old = document.querySelector(".lpop"); if (old) old.remove(); if (!b) return;
      var k = b.getAttribute("data-w"), p = document.createElement("div"); p.className = "lpop"; p.setAttribute("role", "note");
      p.innerHTML = "<b>" + esc(word(k, W)) + "</b>" + esc(wordWhat(k, W) || "");
      document.body.appendChild(p); var rc = b.getBoundingClientRect(), pw = p.offsetWidth;
      p.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, rc.left)) + "px"; p.style.top = Math.min(window.innerHeight - p.offsetHeight - 8, rc.bottom + 6) + "px";
      e.stopPropagation(); setTimeout(function () { document.addEventListener("click", function c() { p.remove(); document.removeEventListener("click", c) }) }, 0);
    });
  }
  // a quiz: answer each question once; done(score, total, missed[question text]) when all are answered
  function quiz(box, qs, W, done) {
    var list = (qs || []).map(function (q) { return shuffleQ(q) }), n = 0, sc = 0, miss = [];
    if (!list.length) { box.innerHTML = ""; return }
    box.innerHTML = "<h3 style='margin-top:18px'>Check yourself</h3>" + list.map(function (q, i) {
      return "<div class='lq' data-i='" + i + "'><div class='qq'>" + (i + 1) + ". " + inline(q.q, W) + "</div>" + q.a.map(function (a, j) { return "<button type='button' class='ans' data-j='" + j + "'>" + esc(plain(a, W)) + "</button>" }).join("") + "<div class='why' hidden></div></div>" }).join("");
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button.ans"); if (!b) return; var card = b.closest(".lq"); if (card.dataset.done) return;
      var q = list[+card.dataset.i], j = +b.dataset.j; card.dataset.done = "1"; n++;
      card.querySelectorAll("button.ans").forEach(function (x, k) { if (k === q.c) x.classList.add("right") });
      if (j === q.c) sc++; else { b.classList.add("wrong"); miss.push(plain(q.q, W)) }
      var w = card.querySelector(".why"); w.textContent = (j === q.c ? "Right. " : "Not quite. The answer: " + plain(q.a[q.c], W) + ". ") + plain(q.why || "", W); w.hidden = false;
      if (n === list.length && done) done(sc, list.length, miss);
    });
  }
  window.SolLib.view = view; window.SolLib.wire = wire; window.SolLib.quiz = quiz; window.SolLib.clipHtml = clipHtml;
})();
