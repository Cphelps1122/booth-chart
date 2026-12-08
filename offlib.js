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
    (spec.hm || []).forEach(function (m) { s += "<line x1='" + X(m[0]) + "' x2='" + X(m[0]) + "' y1='0' y2='" + H * S + "' stroke='rgba(255,255,255,.28)' stroke-width='1.5' stroke-dasharray='3 6'/>" + (m[1] ? "<text x='" + X(m[0]) + "' y='13' fill='rgba(255,255,255,.7)' font-size='11' font-weight='700' text-anchor='middle' font-family='Barlow,sans-serif'>" + esc(m[1]) + "</text>" : "") });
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
    (spec.o || []).forEach(function (p, i) { if ((spec.hl || []).some(function (h) { return h === i || (p[2] && h === p[2]) })) s += "<circle cx='" + X(p[0]) + "' cy='" + Y(p[1]) + "' r='" + (S * 1.35) + "' fill='rgba(255,210,63,.3)' stroke='#ffd23f' stroke-width='3'/>" });
    (spec.o || []).forEach(function (p) { s += "<circle cx='" + X(p[0]) + "' cy='" + Y(p[1]) + "' r='" + (S * .8) + "' fill='#fff' stroke='#0b0f14' stroke-width='1.5'/>" + (p[2] ? "<text x='" + X(p[0]) + "' y='" + Y(p[1]) + "' fill='#0b0f14' font-size='" + (p[2].length > 1 ? 10 : 12) + "' font-weight='800' text-anchor='middle' dominant-baseline='central' font-family='Barlow,sans-serif'>" + esc(p[2]) + "</text>" : "") });
    (spec.d || []).forEach(function (p) { s += "<text x='" + X(p[0]) + "' y='" + Y(p[1]) + "' fill='#ff8a80' font-size='16' font-weight='800' text-anchor='middle' dominant-baseline='central' font-family='Barlow Condensed,Barlow,sans-serif'>" + esc(p[2]) + "</text>" });
    (spec.t || []).forEach(function (p) { s += "<text x='" + X(p[0]) + "' y='" + Y(p[1]) + "' fill='#fff' font-size='13' font-weight='700' text-anchor='middle' font-family='Barlow,sans-serif'>" + esc(p[2]) + "</text>" });
    (opts.tg || []).forEach(function (p, i) { s += "<g class='ltg' data-i='" + i + "' role='button' tabindex='0' aria-label='Spot " + String.fromCharCode(65 + i) + "'><circle cx='" + X(p[0]) + "' cy='" + Y(p[1]) + "' r='" + (S * 1.25) + "' fill='#2c6e1c' stroke='#9be36a' stroke-width='2.5' stroke-dasharray='5 4'/><text x='" + X(p[0]) + "' y='" + Y(p[1]) + "' fill='#ffffff' font-size='15' font-weight='800' text-anchor='middle' dominant-baseline='central' font-family='Barlow,sans-serif' pointer-events='none'>" + esc(p[2] || String.fromCharCode(65 + i)) + "</text></g>" });
    s += "</svg>";
    return "<figure class='ldf'>" + s + (spec.cap ? "<figcaption>" + inline(spec.cap, opts.W) + "</figcaption>" : "") + "</figure>";
  }
  // a pass concept: formation + routes + optional defense
  function pass(formName, map, more) { var f = FORM[formName](); more = more || {}; return { o: f, L: routes(f, map).concat(more.L || []), d: more.d, z: more.z, cap: more.cap, vy: more.vy, vx: more.vx } }
  // a defense: front + shell (+ who's blitzing)
  function defense(front, shell, more) { more = more || {}; var sh = SHELL[shell] || { db: [], z: [] }, F = FRONT[front] || [];
    return { o: (more.form ? FORM[more.form]() : FORM["2x2"]()), d: F.concat(sh.db), z: more.noZ ? [] : sh.z, L: more.L || [], cap: more.cap, vy: more.vy || [-7, 22] } }

  // ======================= authoring helpers (content files) =======================
  // T(id, cat, sub, title, objective, [chunks], [exit questions], extra)   C(heading, text, check question, {lv, dia})
  // mc(question, right answer, wrong, wrong, wrong, why)  tf(statement, true|false, why)  ord(question, [steps in order], why)
  // mt(question, [[term, meaning], ...])  tap(question, diagram, [[x, y], ...spots], index of the right spot, why)
  function T(id, cat, sub, title, obj, ch, ex, more) { var t = { id: id, cat: cat, sub: sub, title: title, obj: obj, ch: ch || [], ex: ex || [], v: 2 }; if (more) for (var k in more) t[k] = more[k]; return t }
  function C(h, p, q, o) { var c = { h: h, p: p, q: q || null }; o = o || {}; c.lv = o.lv || "b"; if (o.dia) c.dia = o.dia; return c }
  function mc(q, right) { var w = [].slice.call(arguments, 2), why = ""; if (w.length > 3) why = w.pop(); return { t: "mc", q: q, a: [right].concat(w), c: 0, why: why } }
  function tf(q, val, why) { return { t: "tf", q: q, c: !!val, why: why || "" } }
  function ord(q, items, why) { return { t: "ord", q: q, a: items, why: why || "" } }
  function mt(q, pairs, why) { return { t: "mt", q: q, a: pairs, why: why || "" } }
  function tap(q, spec, spots, c, why) { return { t: "tap", q: q, spec: spec, tg: spots, c: c, why: why || "" } }

  // ======================= questions =======================
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
  function rng(seed) { var x = seed || 1; return function () { x = (Math.imul(x ^ (x >>> 15), 2246822507) + 0x9e3779b9) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296 } }
  // the same question always shows its choices in the same order
  function order(n, seed) { var idx = [], r = rng(seed); for (var i = 0; i < n; i++) idx.push(i); for (var j = n - 1; j > 0; j--) { var k = Math.floor(r() * (j + 1)), t = idx[j]; idx[j] = idx[k]; idx[k] = t } return idx }
  function sample(list, n, seed) { var o = order(list.length, seed); return o.slice(0, n).map(function (i) { return list[i] }) }
  // old-style question { q, a, c } → mc
  function normQ(q) { if (!q) return null; if (!q.t) return { t: "mc", q: q.q, a: q.a || [], c: q.c || 0, why: q.why || "" }; return q }
  function qOk(q) { q = normQ(q); if (!q || !q.q) return false; if (q.t === "tf") return true; if (q.t === "tap") return !!(q.spec && q.tg && q.tg.length > 1); return Array.isArray(q.a) && q.a.length >= 2 }
  // old lessons (sections b/i/a and a quiz) → the new shape, so nothing a coach already made breaks
  function toV2(r) {
    if (!r) return r; if (r.v === 2 || r.ch) return r;
    var ch = [], cur = null, qs = (r.q || []).map(normQ).filter(qOk);
    function push(lv, lines) { (lines || []).forEach(function (l) { l = String(l); if (/^## /.test(l) || !cur) { cur = { h: /^## /.test(l) ? l.slice(3) : "", p: "", lv: lv, q: null }; ch.push(cur); if (/^## /.test(l)) return } cur.p += (cur.p ? "\n" : "") + l }) }
    if (r.txt) push("b", lines(r.txt)); var P = r.parts || r; ["b", "i", "a"].forEach(function (lv) { cur = null; push(lv, P[lv]) });
    if (r.play && (r.play.spec || r.play.name)) ch.unshift({ h: r.play.name || "", p: "", lv: "b", dia: r.play.spec || null, q: null });
    if (ch[0] && r.clip) ch[0].clip = r.clip; if (ch[0] && r.img) ch[0].img = r.img;
    if (!ch.length) ch.push({ h: "", p: "", lv: "b", q: null, clip: r.clip, img: r.img });
    (r.dia || []).forEach(function (d, i) { var c = ch[Math.min(ch.length - 1, i)]; if (!c.dia) c.dia = d; else ch[ch.length - 1].dia2 = d });
    return { key: r.key, t: r.t || r.title, title: r.title, obj: r.obj || "", sum: r.sum, ch: ch, ex: qs, v: 2 };
  }
  // all the questions in a lesson (chunk checks + exit questions)
  function pool(L) { var o = []; (L.ch || []).forEach(function (c, i) { if (qOk(c.q)) { var q = normQ(c.q); o.push({ q: q, ch: i }) } }); (L.ex || []).forEach(function (q) { if (qOk(q)) o.push({ q: normQ(q), ch: q.ch == null ? -1 : q.ch }) }); return o }

  // one question on screen. mode "learn": wrong answers can be tried again; "test": one try, then the right answer shows.
  // done({ right: first-try right, tries })
  function askQ(box, q, W, mode, done, o) {
    q = normQ(q); var seed = hash(q.q + "|" + (q.a ? JSON.stringify(q.a) : "")), tries = 0, fin = false;
    var h = "<div class='lq'><div class='qq'>" + inline(q.q, W) + "</div>", body = "";
    if (q.t === "mc") { var o = order(q.a.length, seed); body = o.map(function (i) { return "<button type='button' class='ans' data-k='" + i + "'>" + esc(plain(q.a[i], W)) + "</button>" }).join("") }
    else if (q.t === "tf") body = "<div class='tfrow'><button type='button' class='ans' data-k='1'>True</button><button type='button' class='ans' data-k='0'>False</button></div>";
    else if (q.t === "tap") body = "<div class='ltap'>" + dia(q.spec, { W: W, tg: q.tg }) + "</div><div class='qhint'>Tap a circle.</div>";
    else if (q.t === "ord") { var o2 = order(q.a.length, seed); if (o2.every(function (v, i) { return v === i }) && o2.length > 1) o2.reverse(); body = "<ol class='lord'>" + o2.map(function (i) { return "<li data-k='" + i + "'><span>" + esc(plain(q.a[i], W)) + "</span><button type='button' class='mv' data-d='-1' aria-label='Move up'>▲</button><button type='button' class='mv' data-d='1' aria-label='Move down'>▼</button></li>" }).join("") + "</ol><button type='button' class='chk'>Check</button>" }
    else if (q.t === "mt") { var o3 = order(q.a.length, seed + 7); body = "<div class='lmt'>" + q.a.map(function (p, i) { return "<label><b>" + esc(plain(p[0], W)) + "</b><select data-k='" + i + "'><option value=''>Pick one…</option>" + o3.map(function (j) { return "<option value='" + j + "'>" + esc(plain(q.a[j][1], W)) + "</option>" }).join("") + "</select></label>" }).join("") + "</div><button type='button' class='chk'>Check</button>" }
    var vis = ""; if (!(o && o.noVis) && q.t !== "tap") { if (q.spec) vis = dia(q.spec, { W: W }); else if (q.img && /^data:image\/(jpeg|png|webp);base64,/.test(q.img)) vis = "<div class='limg'><img src='" + q.img + "' alt=''></div>" }
    box.innerHTML = h + vis + body + "<div class='why' role='status' hidden></div></div>";
    var card = box.firstChild, why = card.querySelector(".why"); card.__q = q;
    function say(ok, extra) { why.hidden = false; why.className = "why " + (ok ? "ok" : "no"); why.innerHTML = "<b>" + (ok ? "Right." : mode === "learn" ? "Not quite. Try again." : "Not quite.") + "</b> " + (extra || "") + (ok || mode !== "learn" ? " " + esc(plain(q.why || "", W)) : "") }
    function end(ok) { fin = true; card.classList.add("fin"); if (done) done({ right: ok && tries === 1, tries: tries }) }
    function rightText() { if (q.t === "mc") return "The answer: " + esc(plain(q.a[q.c || 0], W)) + "."; if (q.t === "tf") return "It's " + (q.c ? "true" : "false") + "."; if (q.t === "tap") return "It's spot " + String.fromCharCode(65 + (q.c || 0)) + "."; if (q.t === "ord") return "The order: " + q.a.map(function (x) { return esc(plain(x, W)) }).join(" → ") + "."; if (q.t === "mt") return q.a.map(function (p) { return esc(plain(p[0], W)) + " = " + esc(plain(p[1], W)) }).join("; ") + "."; return "" }
    function pick(el, ok) {
      if (fin) return; tries++;
      if (ok) { el && el.classList.add("right"); card.querySelectorAll(".ans,.ltg").forEach(function (x) { x.setAttribute("disabled", "") }); say(true); return end(true) }
      el && el.classList.add("wrong"); el && el.setAttribute("disabled", "");
      if (mode === "learn") { say(false); return }
      // test: show the right one and move on
      var rk = q.t === "tf" ? (q.c ? "1" : "0") : String(q.c || 0); card.querySelectorAll(".ans,.ltg").forEach(function (x) { if (x.getAttribute("data-k") === rk || x.getAttribute("data-i") === rk) x.classList.add("right"); x.setAttribute("disabled", "") });
      say(false, rightText()); end(false);
    }
    card.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target : e.target.parentNode;
      var b = t.closest(".ans"); if (b && !b.hasAttribute("disabled")) { var k = b.getAttribute("data-k"); return pick(b, q.t === "tf" ? (k === "1") === !!q.c : +k === (q.c || 0)) }
      var g = t.closest(".ltg"); if (g && !g.hasAttribute("disabled")) return pick(g, +g.getAttribute("data-i") === (q.c || 0));
      var mv = t.closest(".mv"); if (mv && !fin) { var li = mv.closest("li"), d = +mv.getAttribute("data-d"); if (d < 0 && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling); else if (d > 0 && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li); return }
      var ck = t.closest(".chk"); if (ck && !fin) {
        if (q.t === "ord") { var ks = [].map.call(card.querySelectorAll(".lord li"), function (x) { return +x.getAttribute("data-k") }), ok = ks.every(function (v, i) { return v === i });
          card.querySelectorAll(".lord li").forEach(function (x, i) { x.className = +x.getAttribute("data-k") === i ? "right" : "wrong" }); tries++;
          if (ok) { say(true); ck.remove(); return end(true) } if (mode === "learn") { say(false, "Green ones are in the right spot."); return } say(false, rightText()); ck.remove(); return end(false) }
        if (q.t === "mt") { var sel = card.querySelectorAll(".lmt select"), all = true, ok2 = true; sel.forEach(function (x) { if (x.value === "") all = false; var good = +x.value === +x.getAttribute("data-k"); x.parentNode.className = x.value === "" ? "" : good ? "right" : "wrong"; if (!good) ok2 = false });
          if (!all) { why.hidden = false; why.className = "why"; why.textContent = "Pick a meaning for every one."; return } tries++;
          if (ok2) { say(true); ck.remove(); return end(true) } if (mode === "learn") { say(false, "Fix the red ones."); return } say(false, rightText()); ck.remove(); return end(false) }
      }
    });
    card.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("ltg")) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", { bubbles: true })) } });
  }

  // one chunk of teaching: heading, short text, picture or clip, diagram
  function chunkHtml(c, W) { var h = "<div class='lsn'>"; if (c.h) h += "<h4>" + inline(c.h, W) + "</h4>"; if (c.p) h += md(lines(c.p), W);
    if (c.img && /^data:image\/(jpeg|png|webp);base64,/.test(c.img)) h += "<div class='limg'><img src='" + c.img + "' alt=''></div>";
    if (c.clip) h += clipHtml(c.clip); if (c.dia) h += dia(c.dia, { W: W }); if (c.dia2) h += dia(c.dia2, { W: W }); return h + "</div>" }
  function clipHtml(u) { u = String(u || "").trim(); if (!/^https?:\/\//i.test(u)) return "";
    var yt = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,20})/.exec(u);
    if (yt) return "<div class='lclip'><iframe src='https://www.youtube.com/embed/" + yt[1] + "' style='width:100%;max-width:620px;aspect-ratio:16/9;border:0;border-radius:10px' allowfullscreen></iframe></div>";
    if (/\.(mp4|mov|m4v|webm)(\?|$)/i.test(u)) return "<div class='lclip'><video src='" + esc(u) + "' controls playsinline preload='metadata'></video></div>";
    return "<div class='lclip'><a href='" + esc(u) + "' target='_blank' rel='noopener'>Watch the clip ↗</a></div>" }

  // ======================= the lesson, run like a class period =======================
  // Objective → warm-up (review) → teach a chunk, check it (try again until right) → exit ticket (graded, pass mark) → pass, or reteach and retake
  // opts: { warm:[questions], pass: 80, exitN: 5, try: past tries, preview, onDone(rec) }
  function run(box, L, W, opts) {
    opts = opts || {}; L = toV2(L); var P = pool(L), passPct = opts.pass || 80, exitN = Math.min(opts.exitN || 5, P.length), tries = opts.try || 0;
    var chs = (L.ch || []), step = 0;
    function shell(kicker, inner, foot) { box.innerHTML = "<div class='lstep'><div class='lkick'>" + kicker + "</div><div class='lbody'></div><div class='lfoot'></div></div>"; var b = box.querySelector(".lbody"); b.innerHTML = inner || ""; box.querySelector(".lfoot").innerHTML = foot || ""; if (box.scrollIntoView && opts.scroll !== false) try { box.scrollIntoView({ block: "start" }) } catch (e) {} return b }
    function nextBtn(label, fn, show) { var f = box.querySelector(".lfoot"); f.innerHTML = "<button type='button' class='lnext'" + (show === false ? " disabled" : "") + ">" + (label || "Continue") + " →</button>"; var b = f.firstChild; b.addEventListener("click", function () { if (!b.disabled) fn() }); return b }
    function progress() { var tot = chs.length + 2, at = Math.min(tot, step); return "<div class='lprog' aria-hidden='true'><i style='width:" + Math.round(at / tot * 100) + "%'></i></div>" }
    function intro() { step = 0; var b = shell("Today's lesson", "<h2 class='lt'>" + esc(plain(L.t || L.title || "", W)) + "</h2>" + (L.obj ? "<div class='lobj'><span>Objective</span>" + inline(L.obj, W) + "</div>" : "") +
      "<ol class='lplan'><li>Warm-up</li><li>Learn it: " + chs.length + " short part" + (chs.length === 1 ? "" : "s") + ", each with a check</li><li>Exit ticket: " + exitN + " question" + (exitN === 1 ? "" : "s") + ", " + passPct + "% to pass</li></ol>");
      nextBtn("Start", function () { warm(0) }) }
    var W8 = (opts.warm || []).filter(qOk).slice(0, 2);
    function warm(i) { if (i >= W8.length) return chunk(0); step = 1; var b = shell("Warm-up · " + (i + 1) + " of " + W8.length, progress() + "<p class='lsm'>A quick review from last time.</p><div class='lqbox'></div>"), n = nextBtn("Next", function () { warm(i + 1) }, false);
      askQ(b.querySelector(".lqbox"), W8[i], W, "learn", function () { n.disabled = false; n.focus() }) }
    function chunk(i) { if (i >= chs.length) return exitIntro(); step = 1 + i; var c = chs[i], b = shell("Learn it · part " + (i + 1) + " of " + chs.length, progress() + chunkHtml(c, W) + (qOk(c.q) ? "<div class='lcheck'><div class='lkick2'>Check for understanding</div><div class='lqbox'></div></div>" : ""));
      wire(b, W); var n = nextBtn(i + 1 < chs.length ? "Next part" : "On to the exit ticket", function () { chunk(i + 1) }, !qOk(c.q));
      if (qOk(c.q)) askQ(b.querySelector(".lqbox"), c.q, W, "learn", function () { n.disabled = false; n.focus() }, { noVis: !!(c.dia || c.img) }) }
    function exitIntro() { step = chs.length + 1; if (!exitN) return finish(0, 0, []);
      shell("Exit ticket", progress() + "<h2 class='lt'>Exit ticket</h2><p>" + exitN + " question" + (exitN === 1 ? "" : "s") + ". One try each. Get " + passPct + "% to pass this lesson.</p>"); nextBtn("Start the exit ticket", function () { exam(sample(P, exitN, hash(L.key || L.t || "") + tries * 7919)) }) }
    function exam(qs) { var i = 0, sc = 0, miss = [];
      (function one() { if (i >= qs.length) return finish(sc, qs.length, miss); var it = qs[i], b = shell("Exit ticket · " + (i + 1) + " of " + qs.length, progress() + "<div class='lqbox'></div>"), n = nextBtn(i + 1 < qs.length ? "Next question" : "See my score", function () { i++; one() }, false);
        askQ(b.querySelector(".lqbox"), it.q, W, "test", function (r) { if (r.right) sc++; else miss.push(it); n.disabled = false; n.focus() }) })() }
    function finish(sc, tot, miss) {
      step = chs.length + 2; tries++; var pct = tot ? Math.round(sc / tot * 100) : 100, ok = pct >= passPct;
      var rec = { done: ok, sc: sc, tot: tot, pct: pct, tries: tries, at: Date.now() }; if (miss.length) rec.miss = miss.map(function (m) { return plain(m.q.q, W) }).join("\n").slice(0, 3900);
      if (opts.onDone) opts.onDone(rec);
      if (ok) { shell("Lesson complete", progress() + "<div class='lres ok'><b>" + (tot ? sc + " of " + tot : "Done") + "</b>" + (tot ? pct + "%: you passed." : "Lesson finished.") + "</div>"); if (opts.after) opts.after(box.querySelector(".lfoot"), true); return }
      var parts = {}; miss.forEach(function (m) { if (m.ch >= 0) parts[m.ch] = 1 }); var ids = Object.keys(parts).map(Number); if (!ids.length) ids = chs.map(function (_, i) { return i });
      var b = shell("Reteach", "<div class='lres no'><b>" + sc + " of " + tot + "</b>" + pct + "%. You need " + passPct + "% to pass. Look these parts over again, then retake the exit ticket.</div><div class='lre'>" +
        ids.map(function (k) { return "<details class='lrd'><summary>" + esc(plain(chs[k].h || "Part " + (k + 1), W)) + "</summary>" + chunkHtml(chs[k], W) + "</details>" }).join("") + "</div>" +
        (miss.length ? "<div class='lmiss'><div class='lkick2'>What you missed</div>" + miss.map(function (m) { return "<p>" + inline(m.q.q, W) + "</p>" }).join("") + "</div>" : ""));
      wire(b, W); nextBtn("Retake the exit ticket", function () { exam(sample(P, exitN, hash(L.key || L.t || "") + tries * 7919)) }); if (opts.after) opts.after(box.querySelector(".lfoot"), false, true);
    }
    intro();
    return { exit: exitIntro };
  }
  // a test (unit test, final): graded, one question at a time
  function test(box, qs, W, opts) { opts = opts || {}; var i = 0, sc = 0, miss = [], passPct = opts.pass || 80;
    function shell(k) { box.innerHTML = "<div class='lstep'><div class='lkick'>" + k + "</div><div class='lbody'><div class='lqbox'></div></div><div class='lfoot'></div></div>" }
    (function one() { if (i >= qs.length) { var pct = qs.length ? Math.round(sc / qs.length * 100) : 100, ok = pct >= passPct, rec = { done: ok, sc: sc, tot: qs.length, pct: pct, tries: (opts.try || 0) + 1, at: Date.now() };
        if (miss.length) rec.miss = miss.map(function (m) { return plain(m.q, W) }).join("\n").slice(0, 3900);
        box.innerHTML = "<div class='lstep'><div class='lkick'>" + esc(opts.name || "Test") + "</div><div class='lres " + (ok ? "ok" : "no") + "'><b>" + sc + " of " + qs.length + "</b>" + pct + "%" + (ok ? ": you passed." : ". You need " + passPct + "% to pass. Go back over the lessons and try again.") + "</div><div class='lfoot'></div></div>";
        if (opts.onDone) opts.onDone(rec); if (opts.after) opts.after(box.querySelector(".lfoot"), ok); return }
      shell(esc(opts.name || "Test") + " · " + (i + 1) + " of " + qs.length); var f = box.querySelector(".lfoot"); f.innerHTML = "<button type='button' class='lnext' disabled>" + (i + 1 < qs.length ? "Next question" : "See my score") + " →</button>"; var n = f.firstChild;
      n.addEventListener("click", function () { if (!n.disabled) { i++; one() } });
      askQ(box.querySelector(".lqbox"), qs[i], W, "test", function (r) { if (r.right) sc++; else miss.push(normQ(qs[i])); n.disabled = false; n.focus() }) })() }
  // everything in a lesson on one page, answers marked (for coaches reviewing a lesson)
  function review(L, W) { L = toV2(L); var h = "<div class='lsn'>" + (L.obj ? "<div class='lobj'><span>Objective</span>" + inline(L.obj, W) + "</div>" : "");
    function qh(q, tag) { q = normQ(q); if (!qOk(q)) return ""; var a = ""; if (q.t === "mc") a = q.a.map(function (x, i) { return "<li" + (i === (q.c || 0) ? " class='ok'" : "") + ">" + esc(plain(x, W)) + "</li>" }).join(""); else if (q.t === "tf") a = "<li class='ok'>" + (q.c ? "True" : "False") + "</li>"; else if (q.t === "ord") a = q.a.map(function (x) { return "<li class='ok'>" + esc(plain(x, W)) + "</li>" }).join(""); else if (q.t === "mt") a = q.a.map(function (p) { return "<li class='ok'>" + esc(plain(p[0], W)) + " = " + esc(plain(p[1], W)) + "</li>" }).join(""); else if (q.t === "tap") a = "<li class='ok'>Spot " + String.fromCharCode(65 + (q.c || 0)) + "</li>";
      return "<div class='lrq'><span class='lkick2'>" + tag + " · " + ({ mc: "multiple choice", tf: "true / false", ord: "put in order", mt: "match", tap: "tap the field" })[q.t] + "</span><p><b>" + inline(q.q, W) + "</b></p>" + (q.t === "tap" ? dia(q.spec, { W: W, tg: q.tg }) : "") + "<ul>" + a + "</ul></div>" }
    (L.ch || []).forEach(function (c, i) { h += "<section class='llv llv-" + (c.lv || "b") + "'><div class='lkick2'>Part " + (i + 1) + " · " + LV[c.lv || "b"] + "</div>" + chunkHtml(c, W).replace(/^<div class='lsn'>|<\/div>$/g, "") + qh(c.q, "Check") + "</section>" });
    if ((L.ex || []).length) h += "<h3>Exit ticket questions</h3>" + L.ex.map(function (q) { return qh(q, "Exit") }).join("");
    return h + "</div>" }
  // tappable school words: a small box with the meaning
  function wire(box, W) {
    if (box.__lw) { box.__lw = W; return } box.__lw = W;
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".lw"); var old = document.querySelector(".lpop"); if (old) old.remove(); if (!b) return;
      var k = b.getAttribute("data-w"), WW = box.__lw, p = document.createElement("div"); p.className = "lpop"; p.setAttribute("role", "note");
      p.innerHTML = "<b>" + esc(word(k, WW)) + "</b>" + esc(wordWhat(k, WW) || "");
      document.body.appendChild(p); var rc = b.getBoundingClientRect(), pw = p.offsetWidth;
      p.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, rc.left)) + "px"; p.style.top = Math.min(window.innerHeight - p.offsetHeight - 8, rc.bottom + 6) + "px";
      e.stopPropagation(); setTimeout(function () { document.addEventListener("click", function c() { p.remove(); document.removeEventListener("click", c) }) }, 0);
    });
  }
  window.SolLib = { CATS: CATS, LV: LV, WORDS: WORDS, topics: topics, get: function (id) { return byId[id] || null }, add: add, word: word, wordWhat: wordWhat, plain: plain, inline: inline, md: md, lines: lines, esc: esc,
    dia: dia, pass: pass, defense: defense, FORM: FORM, FRONT: FRONT, SHELL: SHELL, ROUTE: ROUTE, rt: rt, OL: OL,
    T: T, C: C, mc: mc, tf: tf, ord: ord, mt: mt, tap: tap, hash: hash, order: order, sample: sample, normQ: normQ, qOk: qOk, toV2: toV2, pool: pool,
    askQ: askQ, chunkHtml: chunkHtml, clipHtml: clipHtml, run: run, test: test, review: review, wire: wire };
})();
