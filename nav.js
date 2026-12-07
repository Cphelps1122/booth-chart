// One menu for the whole app: a "Solutions" button in the top-left corner of every coach page.
// It opens a panel of every page, grouped by the week: This week, Game night, After the game, Season, Players.
// Pages include it with <script src="nav.js"></script>. Old <div data-solnav="..."> tab rows are hidden: this panel replaces them.
(function () {
  var G = [
    ["This week", "Sunday to Thursday", [
      ["Set up the game", "code, opponent, call sheet, game plan", "app.html#go=week"],
      ["Reports", "Hudl film, scout reports, game packet", "hub.html"],
      ["Pregame Sim", "simulate the matchup, report builder", "reports.html"],
      ["Mock game", "call a practice game off your call sheet", "mock.html"]]],
    ["Game night", "Friday: what this device is doing", [
      ["Offense chart", "chart every snap", "app.html#role=chart"],
      ["Their defense", "shell, box and pressure", "app.html#role=theird"],
      ["Defense chart", "their plays vs our calls", "defense.html"],
      ["Coordinator view", "Next Call, OC report, live", "app.html#role=oc"],
      ["Head coach view", "score, win chance, 4th down", "app.html#role=hc"],
      ["Film camera", "camera on the field", "app.html#role=film"]]],
    ["After the game", "Saturday: grades and film", [
      ["How did we do?", "every call graded vs the prediction", "impact.html"],
      ["What worked?", "OC report by situation", "app.html#go=report"],
      ["Film & reels", "playlists, notes, share", "app.html#go=reels"],
      ["Tracking", "player trails from game film", "track.html"]]],
    ["Season", "every game so far", [
      ["Us: self scout & stats", "our film, self scout, season stats", "hub.html#us"],
      ["Games & schedule", "every game this season", "app.html#go=games"],
      ["Exports & backup", "Hudl CSV, PDF", "app.html#go=export"],
      ["Add to Home Screen", "put Solutions on your iPad or phone", "#addhome"],
      ["Tour this page", "a quick walk-through of where you are", "#tour"],
      ["How to chart a play", "hands-on, in a practice game", "#howto"]]],
    ["Players", "quizzes and film study", [
      ["Player quizzes", "who took them, what they missed", "quizzes.html"]]],
    ["Offseason", "teach the game, review the season", [
      ["Offseason home", "courses, players, season review", "offseason.html#home"],
      ["Courses", "build and assign player courses", "offseason.html#courses"],
      ["Football Library", "techniques, scheme, defenses, situational", "offseason.html#lib"],
      ["Players & codes", "player sign-in codes", "offseason.html#players"],
      ["Course progress", "who's finished, what they miss", "offseason.html#prog"]]]
  ];
  var NAMES = { "app.html": (document.body && document.body.classList.contains("onhome")) ? "Home" : "Solutions Chart", "defense.html": "Defense chart", "hub.html": "Reports", "reports.html": "Report builder", "scout.html": "Scout PDFs", "stats.html": "Stats", "impact.html": "How did we do?", "mock.html": "Mock game", "track.html": "Tracking", "quizzes.html": "Player quizzes", "admin.html": "Admin", "offseason.html": "Offseason" };
  // one or two sentences of help for whatever page or tab is showing (keyed by the name in the bar)
  var HELP = {
    "Home": "Your next game and what still needs doing before it. The big button changes with the week: get ready, start charting, then see how you did.",
    "Solutions Chart": "Pick a role for this device, then chart: play, result, player, spot the ball. A mis-tap? Tap Undo on the message that pops up, or Undo last.",
    "Chart": "Tap the play from the call sheet, then the result and the player, then spot the ball. Undo pops up for 6 seconds after every play.",
    "OC Report": "Report shows their defense and our calls by situation, built as you chart. Every play lists each snap (export Excel or PDF there). Drives groups them by series.",
    "This week": "Everything for this game: game, scrimmage or 7-on-7, opponent and scout, live sync, call sheet, buttons and roster, game plan, Next Call and exports. Use the Find box at the top.",
    "Settings": "This device: how the chart looks on this iPad. School: profile, coaches, lock mode and backup. Game stuff is in This week. Use the Find box at the top.",
    "Games": "Every game this season. Open one through Home with its game code.",
    "Defense chart": "Chart their plays against our defensive calls, the same way the offense chart works.",
    "Reports": "This week has the next opponent's folder and a checklist. Opponents: every team. Us: our film and self scout. Drop Hudl files on any folder; reports build themselves. Print game packet puts the scout and game card in one PDF.",
    "Report builder": "Add the opponent's Hudl exports, check the report, then send it to Friday's chart and the mock game.",
    "Scout PDFs": "Printable self scout, opponent scout and game card from your Hudl data.",
    "Stats": "Team and player stats across every game you've charted.",
    "How did we do?": "Every call from the game graded against what the scout predicted. Confirmed picks teach the Matchup Predictor.",
    "Mock game": "Call a practice game off your real call sheet against this week's opponent. Run it again to practice tempo.",
    "Tracking": "Player and ball trails from game film: routes, QB release time, separation and O-line numbers.",
    "Player quizzes": "Who took this week's quizzes, their scores, and what they missed.",
    "Admin": "Schools, accounts and locks. Only the owner account sees this page.",
    "Offseason": "Build courses from the Football Library or write your own, give each player a code, and see who's finished and what they miss. Our words puts your program's names in every lesson."
  };
  var here = (location.pathname.split("/").pop() || "app.html").toLowerCase();
  function loggedIn() { try { var a = JSON.parse(localStorage.getItem("solutions-auth-v1") || "null"); return !!(a && a.school) } catch (e) { return false } }
  function admin() { try { return localStorage.getItem("solutions-is-admin") === "1" } catch (e) { return false } }
  function css() {
    if (document.getElementById("solnavCss")) return;
    var st = document.createElement("style"); st.id = "solnavCss";
    st.textContent = "[data-solnav]{display:none!important}" +
      ".snb{position:relative;z-index:10001;display:flex;align-items:center;gap:10px;height:40px;padding:0 12px;background:#0b0f14;border-bottom:1px solid #1f2a36;font:600 14px Barlow,Inter,system-ui,sans-serif;color:#e8edf2}" +
      ".snb-btn{display:flex;align-items:center;gap:8px;height:30px;padding:0 12px 0 8px;border-radius:8px;border:1px solid #2a3442;background:#141b24;color:#e8edf2;font:700 14px inherit;font-family:inherit;cursor:pointer}" +
      ".snb-btn[aria-expanded=true],.snb-btn:hover{border-color:var(--brand,#6EC926)}" +
      ".snb-dots{display:grid;grid-template-columns:repeat(3,4px);gap:2px}.snb-dots i{width:4px;height:4px;border-radius:1px;background:var(--brand,#6EC926)}" +
      ".snb-here{color:#93a1b1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.snb-here b{color:#e8edf2;font-weight:700}" +
      ".snp{position:absolute;top:44px;left:8px;width:min(760px,calc(100vw - 16px));max-height:calc(100vh - 60px);overflow:auto;background:#10161e;border:1px solid #2a3442;border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,.5);padding:14px;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}" +
      ".snp[hidden]{display:none}.snp h4{margin:0;font:800 17px 'Barlow Condensed',Barlow,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#fff}.snp h4 small{display:block;font:500 12px Barlow,sans-serif;letter-spacing:0;text-transform:none;color:#93a1b1;margin-top:1px}" +
      ".snp a{display:block;margin-top:6px;padding:8px 10px;border-radius:9px;border:1px solid #222d3a;background:#141b24;color:#e8edf2;text-decoration:none;font-weight:700}.snp a small{display:block;font-weight:500;color:#93a1b1;font-size:12.5px}" +
      ".snp a:hover{border-color:var(--brand,#6EC926)}.snp a.cur{border-color:var(--brand,#6EC926);box-shadow:inset 3px 0 0 var(--brand,#6EC926)}" +
      ".snp-foot{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid #1f2a36;padding-top:10px}.snp-foot a{margin:0;padding:7px 12px}" +
      "@media (max-width:600px){.snp{position:fixed;inset:40px 0 0 0;width:auto;max-height:none;border-radius:0;grid-template-columns:1fr}}" +
      "#solnav #solTheme{position:static!important;margin:0 0 0 auto;height:30px;padding:0 10px;font-size:12px;border-radius:8px;background:#141b24;border:1px solid #2a3442;color:#e8edf2}#solnav #solTheme~.snb-help{margin-left:0}" +
      "html{-webkit-text-size-adjust:100%;text-size-adjust:100%}" +
      "body.gs-full .snb{display:none}.snb-help{margin-left:auto;width:30px;height:30px;border-radius:50%;border:1px solid #2a3442;background:#141b24;color:#e8edf2;font:800 15px inherit;font-family:inherit;cursor:pointer;flex:0 0 auto}.snb-help[aria-expanded=true],.snb-help:hover{border-color:var(--brand,#6EC926)}" +
      ".snh{position:absolute;top:44px;right:8px;width:min(360px,calc(100vw - 16px));background:#10161e;border:1px solid #2a3442;border-radius:12px;box-shadow:0 16px 40px rgba(0,0,0,.5);padding:12px 14px;font:500 15px/1.45 Barlow,Inter,system-ui,sans-serif;color:#e8edf2}.snh[hidden]{display:none}.snh b{display:block;font-weight:800;margin-bottom:4px;color:var(--brand-txt,#6EC926)}" +
      ".snb.open{z-index:10001}@media print{.snb{display:none}}";
    document.head.appendChild(st);
  }
  function link(x) { var f = x[2].split("#")[0], cur = f === here && x[2].indexOf("#") < 0 || (here === "app.html" && x[2] === "app.html#role=chart"); return "<a href='" + x[2] + "'" + (cur ? " class='cur' aria-current='page'" : "") + ">" + x[0] + "<small>" + x[1] + "</small></a>" }
  function demo() { try { return sessionStorage.getItem("solutions-demo") === "1" } catch (e) { return false } }
  function draw() {
    css();
    var bar = document.getElementById("solnav");
    if (!bar) { bar = document.createElement("div"); bar.id = "solnav"; bar.className = "snb"; document.body.insertBefore(bar, document.body.firstChild) }
    bar.innerHTML = "<button type='button' class='snb-btn' id='snbBtn' aria-expanded='false' aria-controls='snbPanel'><span class='snb-dots' aria-hidden='true'><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>Solutions</button>" +
      "<span class='snb-here'><b>" + (NAMES[here] || document.title) + "</b></span>" +
      "<button type='button' class='snb-help' id='snbHelp' aria-expanded='false' aria-controls='snbHelpBox' aria-label='Help for this page'>?</button>" +
      (!demo() && loggedIn() ? "<button type='button' class='snb-help' id='snbBug' style='margin-left:6px' aria-label='Report a problem' title='Report a problem'>⚑</button>" : "") +
      "<div class='snh' id='snbHelpBox' role='note' hidden></div>" +
      "<nav class='snp' id='snbPanel' aria-label='All of Solutions' hidden>" +
      (demo() ? G.map(function (g) { return [g[0], g[1], g[2].filter(function (x) { return x[2].indexOf("app.html") === 0 })] }).filter(function (g) { return g[2].length }) : G).map(function (g) { return "<div><h4>" + g[0] + "<small>" + g[1] + "</small></h4>" + g[2].map(link).join("") + "</div>" }).join("") +
      "<div class='snp-foot'><a href='app.html#go=home'>Home</a>" + (demo() ? "" : here === "offseason.html" ? "<a href='app.html#go=home' data-mode='season'>Switch to In season</a>" : "<a href='offseason.html' data-mode='off'>Switch to Offseason</a>") + (demo() ? "<a href='demo.html'>Demo roles</a>" : "") + "<a href='app.html#go=settings'>Settings</a>" + (admin() ? "<a href='admin.html'" + (here === "admin.html" ? " class='cur'" : "") + ">Admin</a>" : "") + "</div></nav>";
    // the light/dark button lives in this bar, never floating over the page
    function pullTheme() { var t = document.getElementById("solTheme"), h = document.getElementById("snbHelp"); if (t && h && t.parentNode !== bar) { bar.insertBefore(t, h); t.classList.remove("float"); t.classList.add("inline") } }
    pullTheme(); document.addEventListener("DOMContentLoaded", pullTheme); window.addEventListener("load", pullTheme);
    try { var mo = new MutationObserver(pullTheme); mo.observe(document.body, { childList: true, subtree: true }); setTimeout(function () { mo.disconnect() }, 8000) } catch (e) { }
    var b = document.getElementById("snbBtn"), p = document.getElementById("snbPanel"), hb = document.getElementById("snbHelp"), hx = document.getElementById("snbHelpBox");
    hb.addEventListener("click", function (e) {
      e.stopPropagation(); var open = hx.hidden, nm = (bar.querySelector(".snb-here b") || {}).textContent || "";
      hx.innerHTML = "<b>" + nm + "</b>" + (HELP[nm] || "Tap Solutions in the corner to see every page, grouped by the week."); hx.hidden = !open; hb.setAttribute("aria-expanded", open ? "true" : "false"); bar.classList.toggle("open", open);
    });
    hx.addEventListener("click", function (e) { e.stopPropagation() });
    var bug = document.getElementById("snbBug"); if (bug) bug.addEventListener("click", function (e) { e.stopPropagation(); if (window.SolReport) window.SolReport() });
    function set(o) { p.hidden = !o; bar.classList.toggle("open", !!o); b.setAttribute("aria-expanded", o ? "true" : "false") }
    b.addEventListener("click", function (e) { e.stopPropagation(); set(p.hidden) });
    p.addEventListener("click", function (e) { var a = e.target.closest("a"); if (a) { set(false); if (a.dataset.mode) try { localStorage.setItem("solutions-mode", a.dataset.mode) } catch (x) {} } e.stopPropagation() });
    if (!window.__snbDoc) { window.__snbDoc = 1; document.addEventListener("click", function () { var q = document.getElementById("snbPanel"); var hq = document.getElementById("snbHelpBox"); if (hq && !hq.hidden) { hq.hidden = true; document.getElementById("snbHelp").setAttribute("aria-expanded", "false"); document.getElementById("solnav").classList.remove("open") } if (q && !q.hidden) { q.hidden = true; document.getElementById("solnav").classList.remove("open"); document.getElementById("snbBtn").setAttribute("aria-expanded", "false") } });
      document.addEventListener("keydown", function (e) { var q = document.getElementById("snbPanel"); if (e.key === "Escape" && q) { q.hidden = true; document.getElementById("solnav").classList.remove("open"); document.getElementById("snbBtn").setAttribute("aria-expanded", "false") } }) }
  }
  window.SolNav = { draw: draw, groups: G };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", draw); else draw();
})();
// Add to Home Screen: step-by-step help for iPhone/iPad and Android, so Solutions opens like an app.
// Pops up once on a phone or tablet that hasn't added it yet; anyone can open it again from the menu (Season > Add to Home Screen).
(function () {
  var KEY = "solutions-a2hs-off";
  function standalone() { try { return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches } catch (e) { return false } }
  function kind() { var u = navigator.userAgent || ""; if (/android/i.test(u)) return "android"; if (/iphone|ipad|ipod/i.test(u) || (/macintosh/i.test(u) && navigator.maxTouchPoints > 1)) return "ios"; return "other" }
  function open() {
    if (document.getElementById("a2hs")) return;
    var k = kind(), ios = "<ol><li>Open this page in <b>Safari</b> (Chrome on iPhone works too).</li><li>Tap the <b>Share</b> button (the square with the arrow up). On iPhone it's at the bottom, on iPad at the top right.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. Solutions is now an icon on your Home Screen.</li></ol>",
      and = "<ol><li>Open this page in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu at the top right.</li><li>Tap <b>Add to Home screen</b> (or <b>Install app</b>).</li><li>Tap <b>Add</b>. Solutions is now an icon on your Home Screen.</li></ol>";
    var d = document.createElement("div"); d.id = "a2hs"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Add Solutions to your Home Screen");
    d.style.cssText = "position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;padding:12px";
    d.innerHTML = "<div style='background:#121a22;color:#e8edf2;border:1px solid #2a3442;border-top:4px solid var(--brand,#6EC926);border-radius:14px;max-width:460px;width:100%;padding:16px 18px;font:15px/1.45 Barlow,Inter,system-ui,sans-serif;max-height:85vh;overflow:auto'>" +
      "<b style='font-size:19px'>Put Solutions on your Home Screen</b><p style='margin:6px 0 4px;color:#a3ada6'>It opens full screen like an app, and you stay logged in.</p>" +
      (k === "android" ? and : k === "ios" ? ios : "<p style='margin:8px 0 2px'><b>iPhone or iPad</b></p>" + ios + "<p style='margin:8px 0 2px'><b>Android</b></p>" + and) +
      "<div style='display:flex;gap:8px;justify-content:flex-end;margin-top:8px'>" + (k === "other" ? "" : "<button type='button' data-a='later' style='font:700 14px inherit;font-family:inherit;padding:8px 14px;border-radius:8px;border:1px solid #2a3442;background:#141b24;color:#e8edf2'>Later</button>") +
      "<button type='button' data-a='done' style='font:800 14px inherit;font-family:inherit;padding:8px 14px;border-radius:8px;border:0;background:var(--brand,#6EC926);color:var(--on-brand,#0c1117)'>Got it</button></div></div>";
    d.addEventListener("click", function (e) { var a = e.target.dataset && e.target.dataset.a; if (e.target === d || a) { if (a === "done") try { localStorage.setItem(KEY, "1") } catch (x) {} d.remove() } });
    document.body.appendChild(d);
  }
  window.SolHomeScreen = open;
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("a[href$='#addhome']"); if (a) { e.preventDefault(); open() } }, true);
  var auto = false; try { auto = localStorage.getItem(KEY) !== "1" && !sessionStorage.getItem(KEY) && !!localStorage.getItem("solutions-auth-v1") } catch (e) {}
  // waits until the coach has had the welcome tour, so the two don't pop up on top of each other
  if (auto && !standalone() && kind() !== "other" && !window.SOL_TEST) setTimeout(function () { if (window.SolTour && !SolTour.done("home")) return; try { sessionStorage.setItem(KEY, "1") } catch (e) {} open() }, 2500);
})();

// Report a problem: a note (plus an optional screenshot) with the page, device and the last taps, saved for the owner (Admin > Problems).
(function () {
  function auth() { try { return JSON.parse(localStorage.getItem("solutions-auth-v1") || "null") } catch (e) { return null } }
  function shrink(file) { return new Promise(function (ok) { if (!file) return ok(null); var r = new FileReader(); r.onload = function () { var im = new Image(); im.onload = function () {
    var s = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", .7)) }; im.onerror = function () { ok(null) }; im.src = r.result }; r.readAsDataURL(file) }) }
  window.SolReport = function () {
    if (document.getElementById("solRep")) return; var a = auth(); if (!a || !a.school) return;
    var d = document.createElement("div"); d.id = "solRep"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Report a problem"); d.setAttribute("data-act-skip", "");
    d.style.cssText = "position:fixed;inset:0;z-index:10070;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:14px";
    var inp = "width:100%;box-sizing:border-box;background:#0b0f14;color:#e8edf2;border:1px solid #2a3442;border-radius:8px;padding:10px;font:15px inherit;font-family:inherit";
    d.innerHTML = "<div style='background:#121a22;color:#e8edf2;border:1px solid #2a3442;border-top:4px solid var(--brand,#6EC926);border-radius:14px;max-width:460px;width:100%;padding:16px 18px;font:15px/1.45 Barlow,Inter,system-ui,sans-serif'>" +
      "<b style='font-size:19px'>Report a problem</b><p style='margin:4px 0 10px;color:#a3ada6'>What happened, or what should it do? The page, your device and your last taps get sent with it.</p>" +
      "<textarea id='srNote' rows='4' maxlength='2000' style='" + inp + "' placeholder='e.g. OC report button does nothing on my iPad'></textarea>" +
      "<label style='display:block;margin:10px 0 4px;font-weight:700'>Screenshot (optional)</label><input type='file' id='srShot' accept='image/*' style='" + inp + ";padding:6px'>" +
      "<p id='srMsg' style='margin:8px 0 0;min-height:1em;color:#a3ada6'></p>" +
      "<div style='display:flex;gap:8px;justify-content:flex-end;margin-top:6px'><button type='button' id='srX' style='font:700 14px inherit;font-family:inherit;padding:8px 14px;border-radius:8px;border:1px solid #2a3442;background:#141b24;color:#e8edf2'>Cancel</button>" +
      "<button type='button' id='srGo' style='font:800 14px inherit;font-family:inherit;padding:8px 14px;border-radius:8px;border:0;background:var(--brand,#6EC926);color:var(--on-brand,#0c1117)'>Send</button></div></div>";
    document.body.appendChild(d); var $ = function (i) { return document.getElementById(i) }; $("srNote").focus();
    var close = function () { d.remove() };
    $("srX").onclick = close; d.addEventListener("click", function (e) { if (e.target === d) close() });
    $("srGo").onclick = function () {
      var note = $("srNote").value.trim(); if (!note) { $("srMsg").textContent = "Type what went wrong first."; return }
      $("srGo").disabled = true; $("srMsg").textContent = "Sending…";
      var DB = (window.SOL_CONFIG && window.SOL_CONFIG.db) || "https://cardinal-booth-default-rtdb.firebaseio.com";
      shrink($("srShot").files[0]).then(function (shot) {
        var rec = { at: Date.now(), uid: a.uid, email: a.email || "", school: a.school, page: (location.pathname.split("/").pop() || "app.html") + location.hash, title: document.title, note: note.slice(0, 2000),
          device: window.solActDevice ? window.solActDevice() : { ua: navigator.userAgent.slice(0, 160) }, size: innerWidth + "x" + innerHeight, trail: window.solActTrail ? window.solActTrail().slice(-30) : [], shot: shot, status: "open" };
        return (window.solActToken ? window.solActToken() : Promise.resolve(a.idToken)).then(function (t) { return fetch(DB + "/problems.json?auth=" + encodeURIComponent(t), { method: "POST", body: JSON.stringify(rec) }) });
      }).then(function (r) { if (!r.ok) throw r.status; $("srMsg").textContent = "Sent. Thanks, it's on the list."; if (window.solAct) window.solAct("report", "sent"); setTimeout(close, 1400) },
        function (e) { $("srGo").disabled = false; $("srMsg").textContent = e === 401 || e === 403 ? "Couldn't send yet: the new database rules need to be turned on." : "Couldn't send. Check the connection and try again." });
    };
  };
})();
