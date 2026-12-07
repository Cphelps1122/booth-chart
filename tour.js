// Guided tours: a walk-through the first time a coach opens each page or screen, a hands-on "how to chart a play"
// in a practice game, and a refresher check-in on Home for the next few login days.
// What a coach has seen is saved to their account (schools/<school>/tours/<uid>) so it follows them across devices.
(function () {
  if (window.SOL_TEST && !window.SOL_TOURS) { window.SolTour = { page: function () {}, run: function () {}, done: function () { return true }, howTo: function () {}, replay: function () {}, current: function () { return "" } }; return }
  var AUTH_KEY = "solutions-auth-v1";
  var DB = (window.SOL_CONFIG && window.SOL_CONFIG.db) || "https://cardinal-booth-default-rtdb.firebaseio.com";
  function auth() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || "null") } catch (e) { return null } }
  var demo = false; try { demo = /[?&]demo=1/.test(location.search) || sessionStorage.getItem("solutions-demo") === "1" } catch (e) {}
  var A = auth(); if (!demo && (!A || !A.school)) { window.SolTour = { page: function () {}, run: function () {}, done: function () { return true }, howTo: function () {}, replay: function () {}, current: function () { return "" } }; return }
  var who = demo ? "demo" : A.uid, LKEY = "sol-tours-" + who;
  function day() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) }
  var ST = { seen: {} }; try { ST = JSON.parse(localStorage.getItem(LKEY) || "null") || { seen: {} } } catch (e) {}
  if (!ST.seen) ST.seen = {};
  var url = !demo ? DB + "/schools/" + encodeURIComponent(A.school) + "/tours/" + encodeURIComponent(A.uid) + ".json" : null;
  function tok() { return window.solActToken ? window.solActToken() : Promise.resolve((auth() || {}).idToken) }
  var saveT;
  function save() {
    try { localStorage.setItem(LKEY, JSON.stringify(ST)) } catch (e) {}
    if (!url) return; clearTimeout(saveT);
    saveT = setTimeout(function () { tok().then(function (t) { return fetch(url + "?auth=" + encodeURIComponent(t), { method: "PUT", body: JSON.stringify(ST) }) }).catch(function () {}) }, 600);
  }
  // merge what this coach saw on other devices
  var loaded = !url ? Promise.resolve() : tok().then(function (t) { return fetch(url + "?auth=" + encodeURIComponent(t)) }).then(function (r) { return r.ok ? r.json() : null }).then(function (d) {
    if (!d) return; Object.keys(d.seen || {}).forEach(function (k) { if (!ST.seen[k]) ST.seen[k] = d.seen[k] });
    ["first", "lastCheck", "howto"].forEach(function (k) { if (d[k] && (!ST[k] || d[k] < ST[k] || k === "lastCheck" && d[k] > ST[k])) ST[k] = d[k] });
    ST.checkins = Math.max(ST.checkins || 0, d.checkins || 0); ST.stop = ST.stop || d.stop; ST.off = ST.off || d.off;
    try { localStorage.setItem(LKEY, JSON.stringify(ST)) } catch (e) {}
  }).catch(function () {});
  function act(k, d) { if (window.solAct) window.solAct(k, d) }

  // ---------- what each tour says ----------
  var C = function (title, text) { return { title: title, text: text } };
  var T = function (sel, title, text, o) { var s = { sel: sel, title: title, text: text }; if (o) for (var k in o) s[k] = o[k]; return s };
  var TOURS = {
    home: { name: "Home", steps: [
      C("Welcome to Solutions", "Here's a one-minute look around. Tap Next to go through it, or Skip any time."),
      T("#homeNext", "Next up", "Your next game. The big button follows the week: get ready Monday to Thursday, chart on Friday, then see how it went."),
      T("#hTiles", "Everything lives in four places", "Get ready (scout, game plan, sim, quizzes), Game night (pick what this device does), After the game (grades, stats, film) and Season (games, settings, backup). Today's is marked."),
      T("#gdCheck", "This week's to-do", "What's left to get ready for the next game. Tap it to see every step."),
      T("#hLast", "Last game", "The last score. Tap How did we do? to see every call graded."),
      T("#snbBtn", "The menu", "Every page, from any page."),
      T("#snbHelp", "Help on every page", "Tap ? for what the page you're on does, and to take its tour again."),
      T("#snbBug", "Something not right?", "Tap the flag to send a note (and a screenshot) straight to Solutions."),
      C("You're set", "The first time you open any page or screen, it gets its own quick tour like this one. Want a hands-on try? Menu, then Season, then How to chart a play.") ] },
    "home-prep": { name: "Get ready", steps: [
      C("Get ready", "Your week before the game, in order: set up the game, scout them on Reports, run the Pregame Sim, call a mock game, and send player quizzes."),
      T(".h-door[data-door=prep] [data-go=week]", "Set up the game", "Opponent, game code, roster, call sheet and game plan for this week."),
      T(".h-door[data-door=prep] a[href='hub.html']", "Reports", "Drop in Hudl exports to scout the opponent and yourself. Their tendencies go straight to the live chart."),
      T(".h-door[data-door=prep] [data-go=practice]", "Practice game", "Try anything here. Nothing counts toward the season.") ] },
    "home-game": { name: "Game night", steps: [
      C("Game night", "Pick what this device is doing tonight. Each job only shows what it needs."),
      T(".h-door[data-door=game] [data-role=chart]", "Offense charter", "Charts every play. Four taps a play: call, result, player, spot."),
      T(".h-door[data-door=game] [data-role=oc]", "Offensive coordinator", "Next Call and the OC report, live, while someone else charts."),
      T(".h-door[data-door=game] [data-role=hc]", "Head coach", "Score, win chance, 4th-down and 2-point calls, halftime numbers.") ] },
    "home-after": { name: "After the game", steps: [
      C("After the game", "Saturday morning: grade the calls, read what worked, and update the season."),
      T(".h-door[data-door=after] a[href='impact.html']", "How did we do?", "The score against the prediction, and every call graded."),
      T(".h-door[data-door=after] [data-go=report]", "What worked?", "The OC report: your best plays by down, distance and field zone."),
      T(".h-door[data-door=after] a[href='stats.html']", "Season so far", "Team and player stats from every game you've charted.") ] },
    "home-season": { name: "Season", steps: [
      C("Season", "Your schedule and every game, plus settings and backup."),
      T("#hGames", "Games", "One folder per week, with that week's real game and its game code. Practice is the sandbox."),
      T(".h-setrow", "Settings", "This device's view, school profile and colors, coaches and invites, lock mode.") ] },
    "app-chart": { name: "The chart", steps: [
      C("Charting a play is four taps", "Call, result, player, then where the ball ended. Down, distance and the score keep themselves."),
      T("#csPlays", "1. The play", "Tap the play that was called, straight off your call sheet. The search box finds any play."),
      T("#cRes", "2. What happened", "Rush, complete, incomplete, sack, scramble, turnover, touchdown."),
      T("#cPlayer", "3. Who had it", "Tap the player. That logs the play."),
      T("#spotSvg", "4. Where it ended", "Tap the field where the ball was spotted. The next down and distance fill in."),
      T("#cQtr", "Quarter", "Change the quarter here."),
      T("#chartMore", "More", "Penalties, end of a series, timeouts and undo live here."),
      C("Want to practice?", "Menu, then Season, then How to chart a play walks you through it in a practice game where nothing counts.") ] },
    "app-report": { name: "OC report", steps: [
      C("OC report", "Everything about tonight's offense, updated after every play."),
      T("#ocCard", "Next Call", "The best plays for the situation coming up, from tonight and the scout."),
      T("#wpCard", "Win probability", "Your chance to win right now, and what moved it."),
      T("#tSit", "Their defense", "What they've shown by down and distance and by field zone."),
      T("#tTotals", "Offense totals", "Plays, yards, run and pass, efficiency and explosives."),
      T("#ocPdf", "Take it with you", "Export the report as a PDF or Excel file.") ] },
    "app-week": { name: "This week", steps: [
      C("This week", "Everything for the next game: the game code, opponent, roster, call sheet and game plan. Work down the list and the Home to-do checks itself off.") ] },
    "app-settings": { name: "Settings", steps: [
      C("Settings", "How this device looks and works, plus your school and staff."),
      T("#setGrp", "Groups", "Settings are split into groups. Tap one to see just those."),
      T("#setFindIn", "Find a setting", "Type what you're looking for."),
      T("#profPanel", "School profile", "Name, mascot, logo and colors. The whole app uses your colors."),
      T("#invPanel", "Invite coaches", "Type a coach's name, tap Invite, and send the link by text or email.") ] },
    "app-games": { name: "Games", steps: [
      C("Games", "Every game this season. Join one on this device, or start a new one.") ] },
    "role-theird": { name: "Their defense", steps: [
      C("Their defense", "While we have the ball, tag their look each play: shell, box count and pressure. The OC report and Next Call use it right away. Same as last play is one tap.") ] },
    "role-oc": { name: "Offensive coordinator", steps: [
      C("Offensive coordinator", "Next Call and the OC report update live as the charter logs plays. Nothing to input here. Glance between series.") ] },
    "role-hc": { name: "Head coach", steps: [
      C("Head coach", "Score, win chance, 4th-down and 2-point calls, and halftime numbers, live from the charters.") ] },
    "role-film": { name: "Film camera", steps: [
      C("Film camera", "Point this device at the field and leave it. Every play the charter logs gets its own clip, ready in the OC report.") ] },
    defense: { name: "Defense chart", steps: [
      C("Defense chart", "Chart their offense against our calls, one play at a time."),
      T("#hashRow", "Hash and spot", "Where the ball is."),
      T("#runBox", "Their play", "Run direction or pass, with the look they showed."),
      T("#resRow", "Result", "Gain or loss, and how it ended."),
      T("#same", "Same look again", "One tap when they line up the same way."),
      T("#undoBtn", "Undo", "Fix the last play any time.") ] },
    hub: { name: "Reports", steps: [
      C("Reports", "Drop in Hudl exports and Solutions builds the scout for you."),
      T("#vWeek", "This week", "The opponent you play next and the files you've added for them."),
      T("#vOpps", "Opponents", "A folder per opponent. Everything you add stays there for next year."),
      T("#vUs", "Self scout", "Your own tendencies, the way other teams see them."),
      T("#dropAll", "Add files", "Drag Hudl exports anywhere on the page, or tap to pick them.") ] },
    reports: { name: "Report builder and Pregame Sim", steps: [
      C("Report builder and Pregame Sim", "Build the scout report, run the matchup, and send it where you need it."),
      T("#st1", "Step 1", "Pick the files for this matchup."),
      T("#st2", "Open the report", "Their tendencies by down, distance, field zone and formation."),
      T("#st3", "Send to the chart", "Their tendencies show up live on game night."),
      T("#st6", "Send to the mock game", "Practice calling a game against their real looks."),
      T("#pdfBtn", "Export", "Print it or save a PDF or Excel file.") ] },
    mock: { name: "Mock game", steps: [
      C("Mock game", "Call a practice game off your own call sheet and playbook. Results come back on their own."),
      T("#schedPick", "Pick the opponent", "Uses their real looks when you've scouted them."),
      T("#pbNew", "Your playbook", "Add plays so the mock game draws your real offense."),
      T("#startBtn", "Start", "Call it like Friday night. End and report grades how you did.") ] },
    quizzes: { name: "Player quizzes", steps: [
      C("Player quizzes", "Send quizzes to players and see who took them and what they missed."),
      T("#sharePanel", "Send it", "Share the quiz link by text. Players don't need a login."),
      T("#weekPanel", "This week's plays", "Pick what the quiz covers this week."),
      T("#fqPanel", "Film quiz", "Players name the look on real Hudl clips."),
      T("#readyPanel", "Who's ready", "Who took it, their scores, and what they missed.") ] },
    offseason: { name: "Offseason", steps: [
      C("Offseason", "Teach your players football in your own words, and look back at the season. Here's a quick look around."),
      T("#modeSw", "In season or offseason", "Flip between the game-week app and the offseason app any time. Your data is the same in both."),
      T("#t-courses", "Courses", "Build courses from the Football Library or start from a ready-made one (Football 101, RB room, Know the defense…). Turn on Players see it when it's ready."),
      T("#t-lib", "Football Library", "Techniques, scheme, defenses, offenses and situational football, with beginner to advanced parts, diagrams and quizzes. Turn off what doesn't fit, or edit it for your program."),
      T("#t-players", "Players and codes", "Add players from your roster. Each one gets a 6-letter code: no email, no password."),
      T("#t-prog", "Progress", "Who's finished, quiz scores, and the questions players miss most."),
      T("#t-words", "Our words", "Type your names for plays, formations and positions. Every lesson uses them.") ] },
    impact: { name: "How did we do?", steps: [
      C("How did we do?", "Every game graded: the score against the prediction, the scout against what really happened, and every call."),
      T("#gameSeg", "Pick a game", "Look at one game or the whole season."),
      T("#printBtn", "Print", "Print it or save a PDF.") ] },
    stats: { name: "Stats", steps: [
      C("Stats", "Team and player stats from every game you've charted. Nothing to type: it adds up on its own."),
      T("#gameSeg", "Game or season", "Pick one game or the whole season."),
      T("#kpis", "The big numbers", "Yards a play, efficiency, 3rd down, explosives and more."),
      T("#printBtn", "Print", "Print it or save a PDF.") ] },
    scout: { name: "Scout PDFs", steps: [
      C("Scout PDFs", "Printable scout reports straight from Hudl files."),
      T("#srcSeg", "Whose data", "Your offense, their offense, or the full game."),
      T("#buildBtn", "Build", "Builds the report."),
      T("#printBtn", "Print", "Print or save as PDF.") ] },
    film: { name: "Film quiz", steps: [ C("Film quiz", "Players watch real clips and name the look. Results show up on Player quizzes.") ] },
    track: { name: "Tracking", steps: [
      C("Tracking", "Player trails and numbers from game film."),
      T("#vbox", "The clip", "Play it, step it, and mark the snap and the release."),
      T("#relBtn", "Mark release", "Starts the QB release clock."),
      T("#cardBox", "The play card", "Trails, separation and O-line numbers. Save it as an image."),
      T("#plays", "Every play", "Pick another play from the game.") ] },
    admin: { name: "Admin", steps: [ C("Admin", "Schools, logins, invites, leads, usage, data and problems. Only you see this page.") ] },
    howto: { name: "How to chart a play", hands: true, steps: [
      C("Let's chart a play", "This is a practice game, so nothing counts. Do each step yourself and the next one shows up."),
      T("#csPlays", "1. Tap a play", "Tap any play on the call sheet.", { wait: "click" }),
      T("#cRes", "2. Tap what happened", "Try Rush or Complete.", { wait: "click" }),
      T("#cPlayer", "3. Tap the player", "Tapping the player logs the play.", { wait: "click" }),
      T("#spotSvg", "4. Tap where the ball ended", "Tap the field a few yards ahead of the ball.", { wait: "click" }),
      C("That's a play", "Down, distance and the spot moved on their own. Chart a few more if you like. When you're done, Home, then Season, takes you back to your real games.") ] }
  };

  // ---------- the overlay ----------
  var cur = null, raf = 0;
  function css() {
    if (document.getElementById("solTourCss")) return;
    var s = document.createElement("style"); s.id = "solTourCss";
    s.textContent = "#stHole{position:fixed;z-index:10080;border-radius:12px;box-shadow:0 0 0 3px var(--brand,#6EC926),0 0 0 9999px rgba(0,0,0,.62);pointer-events:none;transition:all .25s}" +
      "#stHole.none{box-shadow:0 0 0 9999px rgba(0,0,0,.62);width:0!important;height:0!important;left:50%!important;top:40%!important}" +
      "#stCard{position:fixed;z-index:10081;background:#121a22;color:#e8edf2;border:1px solid #2a3442;border-top:4px solid var(--brand,#6EC926);border-radius:14px;padding:14px 16px;width:min(380px,calc(100vw - 24px));font:15px/1.45 Barlow,Inter,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.4)}" +
      "#stCard b.t{display:block;font-size:19px;margin:0 0 4px}#stCard p{margin:0 0 12px;color:#c9d2dc}#stCard .r{display:flex;gap:8px;align-items:center}#stCard .n{color:#8b97a5;font-size:13px;margin-right:auto}" +
      "#stCard button{font:700 14px Barlow,Inter,sans-serif;padding:8px 14px;border-radius:8px;border:1px solid #2a3442;background:#141b24;color:#e8edf2;cursor:pointer}#stCard button.go{border:0;background:var(--brand,#6EC926);color:var(--on-brand,#0c1117)}" +
      "#stCard .w{color:var(--brand-txt,#6EC926);font-weight:700;font-size:13px}";
    document.head.appendChild(s);
  }
  function vis(el) { if (!el) return false; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[hidden]") }
  function steps(key) { return (TOURS[key].steps || []).filter(function (s) { return !s.sel || vis(document.querySelector(s.sel)) }) }
  function place() {
    if (!cur) return; var s = cur.list[cur.i], hole = document.getElementById("stHole"), card = document.getElementById("stCard"); if (!hole || !card) return;
    var el = s.sel && document.querySelector(s.sel), W = innerWidth, H = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight;
    if (!el || !vis(el)) { hole.className = "none"; card.style.left = Math.max(12, (W - cw) / 2) + "px"; card.style.top = Math.max(12, (H - ch) / 2) + "px"; return }
    var r = el.getBoundingClientRect(), pad = 6; hole.className = "";
    hole.style.left = (r.left - pad) + "px"; hole.style.top = (r.top - pad) + "px"; hole.style.width = (r.width + pad * 2) + "px"; hole.style.height = Math.min(r.height + pad * 2, H) + "px";
    var below = r.bottom + 12, above = r.top - ch - 12, top = below + ch < H - 8 ? below : above > 8 ? above : Math.max(8, H - ch - 8);
    card.style.top = top + "px"; card.style.left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), W - cw - 12) + "px";
  }
  function loop() { place(); raf = requestAnimationFrame(loop) }
  function end(how) {
    if (!cur) return; var k = cur.key; cancelAnimationFrame(raf);
    ["stHole", "stCard"].forEach(function (i) { var e = document.getElementById(i); if (e) e.remove() });
    if (cur.off) cur.off(); cur = null;
    ST.seen[k] = ST.seen[k] || Date.now(); if (k === "home" && !ST.first) ST.first = day(); if (k === "howto") ST.howto = Date.now(); save();
    act("tour", (TOURS[k] ? TOURS[k].name : k) + ": " + how);
  }
  function show() {
    var s = cur.list[cur.i], card = document.getElementById("stCard"), last = cur.i === cur.list.length - 1;
    if (cur.off) { cur.off(); cur.off = null }
    var el = s.sel && document.querySelector(s.sel); if (el && el.scrollIntoView) { var r = el.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 40) el.scrollIntoView({ block: "center", behavior: "smooth" }) }
    card.innerHTML = "<b class='t'></b><p></p><div class='r'><span class='n'>" + (cur.i + 1) + " of " + cur.list.length + "</span>" +
      (last ? "" : "<button type='button' data-a='skip'>Skip</button>") + (cur.i > 0 && !s.wait ? "<button type='button' data-a='back'>Back</button>" : "") +
      (s.wait ? "<span class='w'>Your turn: tap it</span>" : "<button type='button' class='go' data-a='next'>" + (last ? "Done" : "Next") + "</button>") + "</div>";
    card.querySelector(".t").textContent = s.title; card.querySelector("p").textContent = s.text;
    // hands-on steps move on once the coach taps inside the highlighted part (the field strip reacts to pointer up, not click)
    if (s.wait && el) { var went = false, on = function (e) { if (went || !e.target.closest || !e.target.closest("button,[role=button],svg")) return; went = true; var at = cur.i; setTimeout(function () { if (!cur || cur.i !== at) return; cur.i++; refresh() }, 450) };
      el.addEventListener("click", on, true); el.addEventListener("pointerup", on, true); cur.off = function () { el.removeEventListener("click", on, true); el.removeEventListener("pointerup", on, true) } }
    place();
  }
  function refresh() { if (!cur) return; if (cur.hands) { cur.list = TOURS[cur.key].steps.slice() } else cur.list = steps(cur.key);
    while (cur.i < cur.list.length && cur.list[cur.i].sel && !vis(document.querySelector(cur.list[cur.i].sel))) { if (cur.list[cur.i].wait) break; cur.i++ }
    if (cur.i >= cur.list.length) return end("done"); show() }
  function run(key, force) {
    if (!TOURS[key] || cur) return false;
    if (!force && (ST.seen[key] || ST.off)) return false;
    if (document.querySelector("#a2hs,#demoFull,#solRep,.modal:not([hidden])")) return false;
    css(); cur = { key: key, i: 0, hands: !!TOURS[key].hands }; cur.list = cur.hands ? TOURS[key].steps.slice() : steps(key);
    if (!cur.list.length) { cur = null; return false }
    var hole = document.createElement("div"); hole.id = "stHole"; var card = document.createElement("div"); card.id = "stCard"; card.setAttribute("role", "dialog"); card.setAttribute("aria-label", TOURS[key].name + " tour"); card.setAttribute("data-act-skip", "");
    document.body.appendChild(hole); document.body.appendChild(card);
    card.addEventListener("click", function (e) { var a = e.target.dataset && e.target.dataset.a; if (!a || !cur) return;
      if (a === "skip") end("skipped at step " + (cur.i + 1)); else if (a === "back") { cur.i = Math.max(0, cur.i - 1); show() } else { cur.i++; if (cur.i >= cur.list.length) end("done"); else show() } });
    document.addEventListener("keydown", esc); show(); loop(); act("tour", TOURS[key].name + ": started"); return true;
  }
  function esc(e) { if (e.key === "Escape" && cur) { end("closed"); document.removeEventListener("keydown", esc) } }

  // ---------- which page or screen is showing ----------
  var file = (location.pathname.split("/").pop() || "app.html").replace(/\.html$/, "") || "app";
  function current() {
    if (file !== "app") return file;
    var h = document.getElementById("v-home"); if (h && !h.hidden && h.classList.contains("insec")) return "home-" + h.getAttribute("data-sec");
    var t = document.querySelector("[role=tab][aria-selected=true]"), id = t ? t.id : "t-home";
    return { "t-home": "home", "t-chart": "app-chart", "t-report": "app-report", "t-week": "app-week", "t-setup": "app-settings", "t-games": "app-games" }[id] || "home";
  }
  var pend;
  function page(key) { clearTimeout(pend); pend = setTimeout(function () { loaded.then(function () { if (key === current() || /^role-|^home-/.test(key)) run(key) }) }, 900) }
  function watch() {
    var tabs = document.querySelectorAll("[role=tab]"), last = "";
    var check = function () { var k = current(); if (k !== last) { last = k; if (k !== "home" || !checkin()) page(k) } };
    if (tabs.length && window.MutationObserver) { var mo = new MutationObserver(function () { setTimeout(check, 50) }); tabs.forEach(function (t) { mo.observe(t, { attributes: true, attributeFilter: ["aria-selected"] }) });
      var hm = document.getElementById("v-home"); if (hm) mo.observe(hm, { attributes: true, attributeFilter: ["class", "hidden"] }) }
    setTimeout(check, 1200);
  }

  // ---------- refresher check-ins on Home for the next few login days ----------
  function checkin() {
    if (file !== "app" || demo || ST.stop || !ST.seen.home || !ST.first || ST.first === day() || ST.lastCheck === day() || (ST.checkins || 0) >= 3) return false;
    var home = document.getElementById("v-home"), g = document.getElementById("hGreet"); if (!home || !g || document.getElementById("stCheck")) return false;
    ST.checkins = (ST.checkins || 0) + 1; ST.lastCheck = day(); save(); act("tour", "refresher offered (" + ST.checkins + " of 3)");
    var d = document.createElement("div"); d.id = "stCheck"; d.setAttribute("data-act-skip", "");
    d.style.cssText = "background:#141b24;border:1px solid var(--brand,#6EC926);border-radius:12px;padding:12px 14px;margin:0 0 12px;color:#e8edf2";
    d.innerHTML = "<b style='font-size:17px'>Want a quick refresher?</b><p style='margin:4px 0 10px;color:#9aa7b6'>A one-minute tour of the main stuff, or a hands-on try at charting a play.</p>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap'><button type='button' class='h-btn pri' data-c='tour'>Take the tour</button><button type='button' class='h-btn' data-c='howto'>How to chart a play</button><button type='button' class='h-btn' data-c='later'>Not now</button><button type='button' class='h-btn' data-c='stop'>I'm good</button></div>";
    g.insertAdjacentElement("afterend", d);
    d.addEventListener("click", function (e) { var c = e.target.dataset && e.target.dataset.c; if (!c) return; d.remove(); act("tour", "refresher: " + c);
      if (c === "tour") run("home", true); else if (c === "howto") howTo(); else if (c === "stop") { ST.stop = true; save() } });
    return true;
  }

  // ---------- hands-on: chart a play in the practice game ----------
  function howTo() {
    var H = window.__solTourHooks;
    if (file !== "app" || !H) { location.href = "app.html#tour=howto"; return }
    if (H.live()) { alert("There's a real game going on this device. Finish it first, or use another device for the practice run."); return }
    if (!H.isPractice()) H.practice(); else H.chart();
    var tries = 0; (function wait() { if (vis(document.querySelector("#csPlays"))) run("howto", true); else if (++tries < 20) setTimeout(wait, 250) })();
  }
  function replay(k) { run(k || current(), true) }

  // the Tour this page button in ? help, and menu links (#tour, #howto)
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href$='#tour'],a[href$='#howto'],[data-tour]"); if (!a) return; e.preventDefault();
    var m = document.getElementById("snbPanel"); if (m) m.hidden = true;
    if (a.dataset.tour === "page" || /#tour$/.test(a.getAttribute("href") || "")) replay(); else howTo();
  }, true);
  document.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest("#snbHelp")) return;
    setTimeout(function () { var hx = document.getElementById("snbHelpBox"); if (!hx || hx.hidden || hx.querySelector("[data-tour]")) return;
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("data-tour", "page"); b.textContent = "Tour this page"; b.style.cssText = "display:block;margin-top:10px;font:700 14px inherit;font-family:inherit;padding:8px 12px;border-radius:8px;border:0;background:var(--brand,#6EC926);color:var(--on-brand,#0c1117);cursor:pointer"; hx.appendChild(b) }, 30) }, true);

  window.SolTour = { page: page, run: run, replay: replay, howTo: howTo, current: current, done: function (k) { return !!ST.seen[k] }, state: function () { return ST } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  function start() { watch(); if (/#tour=howto/.test(location.hash)) { try { history.replaceState(null, "", location.pathname + location.search) } catch (e) {} setTimeout(howTo, 1500) } }
})();
