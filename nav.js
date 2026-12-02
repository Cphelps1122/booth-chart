// One menu for the whole app: a "Solutions" button in the top-left corner of every coach page.
// It opens a panel of every page, grouped by the week: This week, Game night, After the game, Season, Players.
// Pages include it with <script src="nav.js"></script>. Old <div data-solnav="..."> tab rows are hidden: this panel replaces them.
(function () {
  var G = [
    ["This week", "Sunday to Thursday", [
      ["Set up the game", "code, opponent, call sheet, game plan", "app.html#go=week"],
      ["Scout & reports", "Hudl exports, Pregame Sim, game-day sheet", "reports.html"],
      ["Scout PDFs", "self scout, opponent scout, game card", "scout.html"],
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
      ["Stats", "team and player stats", "stats.html"],
      ["Games & schedule", "every game this season", "app.html#go=games"],
      ["Exports & backup", "Hudl CSV, PDF", "app.html#go=export"]]],
    ["Players", "quizzes and film study", [
      ["Player quizzes", "who took them, what they missed", "quizzes.html"]]]
  ];
  var NAMES = { "app.html": (document.body && document.body.classList.contains("onhome")) ? "Home" : "Solutions Chart", "defense.html": "Defense chart", "reports.html": "Scout & reports", "scout.html": "Scout PDFs", "stats.html": "Stats", "impact.html": "How did we do?", "mock.html": "Mock game", "track.html": "Tracking", "quizzes.html": "Player quizzes", "admin.html": "Admin" };
  var here = (location.pathname.split("/").pop() || "app.html").toLowerCase();
  function admin() { try { return localStorage.getItem("solutions-is-admin") === "1" } catch (e) { return false } }
  function css() {
    if (document.getElementById("solnavCss")) return;
    var st = document.createElement("style"); st.id = "solnavCss";
    st.textContent = "[data-solnav]{display:none!important}" +
      ".snb{position:relative;z-index:4;display:flex;align-items:center;gap:10px;height:40px;padding:0 12px;background:#0b0f14;border-bottom:1px solid #1f2a36;font:600 14px Barlow,Inter,system-ui,sans-serif;color:#e8edf2}" +
      ".snb-btn{display:flex;align-items:center;gap:8px;height:30px;padding:0 12px 0 8px;border-radius:8px;border:1px solid #2a3442;background:#141b24;color:#e8edf2;font:700 14px inherit;font-family:inherit;cursor:pointer}" +
      ".snb-btn[aria-expanded=true],.snb-btn:hover{border-color:#6EC926}" +
      ".snb-dots{display:grid;grid-template-columns:repeat(3,4px);gap:2px}.snb-dots i{width:4px;height:4px;border-radius:1px;background:#6EC926}" +
      ".snb-here{color:#93a1b1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.snb-here b{color:#e8edf2;font-weight:700}" +
      ".snp{position:absolute;top:44px;left:8px;width:min(760px,calc(100vw - 16px));max-height:calc(100vh - 60px);overflow:auto;background:#10161e;border:1px solid #2a3442;border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,.5);padding:14px;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}" +
      ".snp[hidden]{display:none}.snp h4{margin:0;font:800 17px 'Barlow Condensed',Barlow,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#fff}.snp h4 small{display:block;font:500 12px Barlow,sans-serif;letter-spacing:0;text-transform:none;color:#93a1b1;margin-top:1px}" +
      ".snp a{display:block;margin-top:6px;padding:8px 10px;border-radius:9px;border:1px solid #222d3a;background:#141b24;color:#e8edf2;text-decoration:none;font-weight:700}.snp a small{display:block;font-weight:500;color:#93a1b1;font-size:12.5px}" +
      ".snp a:hover{border-color:#6EC926}.snp a.cur{border-color:#6EC926;box-shadow:inset 3px 0 0 #6EC926}" +
      ".snp-foot{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid #1f2a36;padding-top:10px}.snp-foot a{margin:0;padding:7px 12px}" +
      "@media (max-width:600px){.snp{position:fixed;inset:40px 0 0 0;width:auto;max-height:none;border-radius:0;grid-template-columns:1fr}}" +
      "body.gs-full .snb{display:none}.snb.open{z-index:9995}@media print{.snb{display:none}}";
    document.head.appendChild(st);
  }
  function link(x) { var f = x[2].split("#")[0], cur = f === here && x[2].indexOf("#") < 0 || (here === "app.html" && x[2] === "app.html#role=chart"); return "<a href='" + x[2] + "'" + (cur ? " class='cur' aria-current='page'" : "") + ">" + x[0] + "<small>" + x[1] + "</small></a>" }
  function draw() {
    css();
    var bar = document.getElementById("solnav");
    if (!bar) { bar = document.createElement("div"); bar.id = "solnav"; bar.className = "snb"; document.body.insertBefore(bar, document.body.firstChild) }
    bar.innerHTML = "<button type='button' class='snb-btn' id='snbBtn' aria-expanded='false' aria-controls='snbPanel'><span class='snb-dots' aria-hidden='true'><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>Solutions</button>" +
      "<span class='snb-here'><b>" + (NAMES[here] || document.title) + "</b></span>" +
      "<nav class='snp' id='snbPanel' aria-label='All of Solutions' hidden>" +
      G.map(function (g) { return "<div><h4>" + g[0] + "<small>" + g[1] + "</small></h4>" + g[2].map(link).join("") + "</div>" }).join("") +
      "<div class='snp-foot'><a href='app.html#go=home'>Home</a><a href='app.html#go=settings'>Settings</a>" + (admin() ? "<a href='admin.html'" + (here === "admin.html" ? " class='cur'" : "") + ">Admin</a>" : "") + "</div></nav>";
    var b = document.getElementById("snbBtn"), p = document.getElementById("snbPanel");
    function set(o) { p.hidden = !o; bar.classList.toggle("open", !!o); b.setAttribute("aria-expanded", o ? "true" : "false") }
    b.addEventListener("click", function (e) { e.stopPropagation(); set(p.hidden) });
    p.addEventListener("click", function (e) { var a = e.target.closest("a"); if (a) set(false); e.stopPropagation() });
    if (!window.__snbDoc) { window.__snbDoc = 1; document.addEventListener("click", function () { var q = document.getElementById("snbPanel"); if (q && !q.hidden) { q.hidden = true; document.getElementById("solnav").classList.remove("open"); document.getElementById("snbBtn").setAttribute("aria-expanded", "false") } });
      document.addEventListener("keydown", function (e) { var q = document.getElementById("snbPanel"); if (e.key === "Escape" && q) { q.hidden = true; document.getElementById("solnav").classList.remove("open"); document.getElementById("snbBtn").setAttribute("aria-expanded", "false") } }) }
  }
  window.SolNav = { draw: draw, groups: G };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", draw); else draw();
})();
