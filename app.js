// Solutions chart page script (moved out of app.html so browsers cache it between visits)
(function () {
  "use strict";
  // ---------- Solutions accounts (Firebase Authentication, email + password) ----------
  var SOL = window.SOL_CONFIG || {};
  var SOL_DB = SOL.db || "https://cardinal-booth-default-rtdb.firebaseio.com", SOL_KEY = SOL.apiKey || "";
  var AUTH_KEY = "solutions-auth-v1";
  function authGet() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || "null") } catch (e) { return null } }
  function authSet(a) { try { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY) } catch (e) {} }
  function authErr(code) {
    code = String(code || "");
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(code)) return "That email and password don't match an account.";
    if (/TOO_MANY_ATTEMPTS/.test(code)) return "Too many tries. Wait a few minutes, then try again.";
    if (/USER_DISABLED/.test(code)) return "This account is turned off. Contact Solutions.";
    if (/INVALID_EMAIL/.test(code)) return "Check the email address.";
    if (/API key|API_KEY/.test(code)) return "Login isn't set up on this site yet (missing API key).";
    return "Couldn't log in. Check the connection and try again.";
  }
  function solLogin(email, password) {
    if (!SOL_KEY) return Promise.reject(new Error("API_KEY"));
    return fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + SOL_KEY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email, password: password, returnSecureToken: true }) })
      .then(function (r) { return r.json() }).then(function (d) {
        if (d.error) throw new Error(d.error.message);
        var a = { uid: d.localId, email: d.email, idToken: d.idToken, refreshToken: d.refreshToken, exp: Date.now() + (+d.expiresIn - 60) * 1000 };
        authSet(a); return solLoadSchool(a);
      });
  }
  function solToken() {
    var a = authGet(); if (!a) return Promise.reject(new Error("NO_SESSION"));
    if (a.exp > Date.now() + 60000) return Promise.resolve(a.idToken);
    return fetch("https://securetoken.googleapis.com/v1/token?key=" + SOL_KEY, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(a.refreshToken) })
      .then(function (r) { return r.json() }).then(function (d) {
        if (d.error) { authSet(null); throw new Error("NO_SESSION") }
        a.idToken = d.id_token; a.refreshToken = d.refresh_token; a.exp = Date.now() + (+d.expires_in - 60) * 1000; authSet(a); return a.idToken;
      });
  }
  function solLoadSchool(a) {
    return solToken().then(function (t) { return fetch(SOL_DB + "/members/" + a.uid + ".json?auth=" + t).then(function (r) { return r.json() }) }).then(function (school) {
      a = authGet(); if (!school || typeof school !== "string") { a.school = null; authSet(a); return a }
      a.school = school; authSet(a);
      return solToken().then(function (t) { return fetch(SOL_DB + "/schools/" + encodeURIComponent(school) + "/profile.json?auth=" + t).then(function (r) { return r.json() }) }).then(function (p) { a = authGet(); a.profile = p || {}; authSet(a); return a });
    });
  }
  function solLogout() { authSet(null) }
    // ---------- weeks: every game on the school's schedule is a week; each week keeps its own reports, scout and games ----------
  var WK = { list: null, cur: null, subs: [] };
  function wkToday() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) }
  function wkBase() { return (typeof solSchoolBase === "function" && solSchoolBase()) || null }
  function wkUrl(path) { var b = wkBase(); if (!b) return null; return solToken().then(function (t) { return b + path + ".json?auth=" + encodeURIComponent(t) }) }
  function wkGet(path) { var u = wkUrl(path); return u ? u.then(function (x) { return fetch(x) }).then(function (r) { return r.ok ? r.json() : null }) : Promise.resolve(null) }
  function wkPut(path, v) { var u = wkUrl(path); return u ? u.then(function (x) { return fetch(x, { method: v == null ? "DELETE" : "PUT", body: v == null ? undefined : JSON.stringify(v) }) }).then(function (r) { if (!r.ok) throw new Error("save") }) : Promise.reject(new Error("offline")) }
  function wkNice(e) { if (!e) return "No week"; var p = e.date.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]); return d.toLocaleDateString([], { weekday: "short" }) + " " + (+p[1]) + "/" + (+p[2]) + " · " + (e.ha === "A" ? "at " : "vs ") + e.opp }
  function wkNext(list) { var t = wkToday(); return (list || []).filter(function (x) { return x.date >= t })[0] || null }
  function wkPickKey() { return "solutions-week" + (typeof NS === "string" ? NS : "") }
  function wkFind(date) { return (WK.list || []).filter(function (x) { return x.date === date })[0] || null }
  // load the schedule; the chosen week is remembered for the day, otherwise the next game is this week
  function wkLoad() {
    return wkGet("/schedule").then(function (l) {
      l = Array.isArray(l) ? l : (l ? Object.keys(l).map(function (k) { return l[k] }) : []);
      WK.list = l.filter(function (x) { return x && x.date && x.opp }).sort(function (a, b) { return a.date.localeCompare(b.date) });
      var saved = null; try { saved = JSON.parse(localStorage.getItem(wkPickKey()) || "null") } catch (e) {}
      var pick = saved && saved.day === wkToday() ? wkFind(saved.date) : null;
      WK.cur = pick || wkNext(WK.list) || WK.list[WK.list.length - 1] || null;
      return WK.cur;
    }, function () { WK.list = []; WK.cur = null; return null });
  }
  function wkSet(date) { WK.cur = wkFind(date); try { localStorage.setItem(wkPickKey(), JSON.stringify({ date: date, day: wkToday() })) } catch (e) {} WK.subs.forEach(function (f) { f(WK.cur) }) }
  // a week picker: <select> listing every game on the schedule
  function wkBar(host, label) {
    var nx = wkNext(WK.list);
    if (!WK.list || !WK.list.length) { host.innerHTML = "<span class='wk-l'>" + (label || "Week") + "</span><span class='wk-n'>No schedule yet. Add it on Home → Season schedule.</span>"; return }
    host.innerHTML = "<label class='wk-l' for='wkSel'>" + (label || "Week") + "</label><select id='wkSel' class='wk-s'>" + WK.list.map(function (e, i) {
      var tag = nx && e.date === nx.date ? " (this week)" : e.date < wkToday() ? " (played)" : "";
      return "<option value='" + e.date + "'" + (WK.cur && WK.cur.date === e.date ? " selected" : "") + ">Wk " + (i + 1) + " · " + wkNice(e).replace(/[<>&'"]/g, "") + tag + "</option>" }).join("") + "</select>";
    host.querySelector("#wkSel").addEventListener("change", function () { wkSet(this.value) });
  }

  function solSchoolBase() { var a = authGet(); return a && a.school ? SOL_DB + "/schools/" + encodeURIComponent(a.school) : null }
  // current token for URLs (kept fresh in the background)
  var SOL_T = (authGet() || {}).idToken || "";
  function solAuthQ() { return SOL_T ? "?auth=" + encodeURIComponent(SOL_T) : "" }
  function solKeepFresh() { solToken().then(function (t) { SOL_T = t }, function () {}) }
  setInterval(solKeepFresh, 5 * 60000);
  // ---------- schedule import: paste a MaxPreps (or any) schedule page, get dates + opponents ----------
  function schedSeasonYear(d) { d = d || new Date(); return d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1 }
  function parseSchedule(text, seasonYear) {
    var Y = seasonYear || schedSeasonYear(), MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
    var reNum = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, reMon = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s*(\d{4}))?\b/i;
    var JUNK = /^(game ?recap|recap|box ?score|preview|tickets?|buy tickets|stats|photos|videos?|watch|live|listen|more|details|game info|result|results|opponent|date|time|location|score|non-?league|league|district|conference|playoffs?|scrimmage|final|postponed|cancell?ed|forfeit|bye|home|away|neutral|tba|tbd|w|l|t|\*|-|–)$/i;
    var WD = /^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*,?$/i, TIME = /^\d{1,2}(:\d{2})?\s*(am|pm|a|p)?\.?\s*(ct|cst|cdt|et|est|edt|mt|pt)?$/i, RES = /^[WLT]\s*\(?\d+\s*[-–]\s*\d+\)?/i;
    var lines = String(text || "").split(/[\n\t]+/).map(function (s) { return s.replace(/\s+/g, " ").trim() }).filter(Boolean);
    var games = [], g = null;
    function iso(m, d, y) { m = +m; d = +d; if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null; y = y ? (+y < 100 ? 2000 + +y : +y) : (m >= 6 ? Y : Y + 1); return y + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2) }
    function cleanOpp(s) {
      var ha = null;
      s = s.replace(/^(vs\.?|v\.?)\s+/i, function () { ha = "H"; return "" }).replace(/^(@|at)\s+/i, function () { ha = "A"; return "" });
      s = s.replace(/\([^)]*\)/g, "").replace(/^#\s*\d+\s*/, "").replace(/\*+/g, "").replace(/\s+(W|L|T)\s*\d+\s*[-–]\s*\d+.*$/i, "").replace(/\s+\d{1,2}:\d{2}\s*(am|pm)?.*$/i, "").trim();
      return { opp: s, ha: ha };
    }
    lines.forEach(function (ln) {
      var m = ln.match(reNum), mm = !m && ln.match(reMon), date = null, rest = ln;
      if (m && !RES.test(ln)) { date = iso(m[1], m[2], m[3]); rest = ln.replace(m[0], "") }
      else if (mm) { date = iso(MON[mm[1].toLowerCase().slice(0, mm[1].toLowerCase() === "sept" ? 4 : 3)] || MON[mm[1].toLowerCase().slice(0, 3)], mm[2], mm[3]); rest = ln.replace(mm[0], "") }
      if (date) { g = { date: date, opp: "", ha: "" }; games.push(g); ln = rest.replace(/^[\s,·|-]+/, "").replace(/^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*,?\s*/i, "").trim(); if (!ln) return }
      if (!g) return;
      if (/^(vs\.?|v\.?)$/i.test(ln) || /^home$/i.test(ln)) { if (!g.ha) g.ha = "H"; return }
      if (/^(@|at)$/i.test(ln) || /^away$/i.test(ln)) { if (!g.ha) g.ha = "A"; return }
      if (/^neutral$/i.test(ln)) { if (!g.ha) g.ha = "N"; return }
      if (g.opp || WD.test(ln) || TIME.test(ln) || RES.test(ln) || JUNK.test(ln) || !/[a-z]/i.test(ln)) return;
      var c = cleanOpp(ln); if (!c.opp || JUNK.test(c.opp) || c.opp.length > 60) return;
      g.opp = c.opp; if (c.ha) g.ha = c.ha;
    });
    var seen = {};
    return games.filter(function (x) { var k = x.date + "|" + x.opp.toLowerCase(); if (!x.opp || seen[k]) return false; seen[k] = 1; return true }).sort(function (a, b) { return a.date.localeCompare(b.date) });
  }
  function schedNext(list, todayIso) {
    var t = todayIso || (function () { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) })();
    return (list || []).filter(function (x) { return x && x.date >= t }).sort(function (a, b) { return a.date.localeCompare(b.date) })[0] || null;
  }
  function schedNice(iso) { var p = String(iso || "").split("-"); if (p.length < 3) return iso || ""; var d = new Date(+p[0], +p[1] - 1, +p[2]); return d.toLocaleDateString([], { weekday: "short" }) + " " + (+p[1]) + "/" + (+p[2]) }
  // paste box + editable preview. host: element; list: current schedule; save(list) -> Promise
  function schedEditor(host, list, save, done) {
    var rows = (list || []).map(function (x) { return { date: x.date, opp: x.opp, ha: x.ha || "", venue: x.venue || "" } });
    var e = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) };
    host.innerHTML = "<div class='se'><p class='se-n'>On MaxPreps, open the team's <b>Schedule</b> page, select the whole page (Ctrl+A / long-press → Select All), copy, and paste it here. Any schedule text works.</p>"
      + "<textarea class='se-t' rows='5' placeholder='Paste the schedule here'></textarea><div class='se-r'><button type='button' class='se-b se-read'>Read schedule</button><span class='se-m'></span></div><div class='se-l'></div>"
      + "<div class='se-r'><button type='button' class='se-b se-add'>+ Add a game</button><span style='flex:1'></span><button type='button' class='se-b se-x'>Cancel</button><button type='button' class='se-b pri se-s'>Save schedule</button></div></div>";
    var q = function (c) { return host.querySelector(c) }, msg = q(".se-m");
    function draw() {
      rows.sort(function (a, b) { return (a.date || "9").localeCompare(b.date || "9") });
      q(".se-l").innerHTML = rows.length ? "<table class='se-tb'><tr><th>Date</th><th>Opponent</th><th>Site</th><th>Stadium (only if it's somewhere else)</th><th></th></tr>" + rows.map(function (r, i) {
        return "<tr><td><input type='date' data-i='" + i + "' data-f='date' value='" + e(r.date) + "'></td><td><input data-i='" + i + "' data-f='opp' value='" + e(r.opp) + "'></td><td><select data-i='" + i + "' data-f='ha'>" + [["", "—"], ["H", "Home"], ["A", "Away"], ["N", "Neutral"]].map(function (o) { return "<option value='" + o[0] + "'" + (r.ha === o[0] ? " selected" : "") + ">" + o[1] + "</option>" }).join("") + "</select></td><td><input data-i='" + i + "' data-f='venue' placeholder='" + (r.ha === "N" ? "Stadium name" : "auto") + "' value='" + e(r.venue) + "'></td><td><button type='button' class='se-b se-del' data-del='" + i + "' aria-label='Remove'>✕</button></td></tr>" }).join("") + "</table>" : "<p class='se-n'>No games yet.</p>";
    }
    host.oninput = host.onchange = function (ev) { var t = ev.target, i = t.dataset && t.dataset.i; if (i != null && rows[i]) rows[i][t.dataset.f] = t.value };
    host.onclick = function (ev) {
      var b = ev.target.closest("button"); if (!b) return;
      if (b.classList.contains("se-read")) { var got = parseSchedule(q(".se-t").value); if (!got.length) { msg.textContent = "Couldn't find any dates and opponents in that text."; return } rows = got; msg.textContent = "Found " + got.length + " games. Check them, then Save."; draw() }
      if (b.classList.contains("se-add")) { rows.push({ date: "", opp: "", ha: "" }); draw() }
      if (b.dataset.del != null) { rows.splice(+b.dataset.del, 1); draw() }
      if (b.classList.contains("se-x")) done && done(false);
      if (b.classList.contains("se-s")) { var out = rows.filter(function (r) { return r.date && r.opp.trim() }).map(function (r) { var o = { date: r.date, opp: r.opp.trim(), ha: r.ha || "" }; if (r.venue && r.venue.trim()) o.venue = r.venue.trim(); return o }); msg.textContent = "Saving…"; save(out).then(function () { done && done(true, out) }, function () { msg.textContent = "Couldn't save. Check the connection." }) }
    };
    draw();
  }
  // school theme: the logged-in school's colors take over the accents everywhere
  function solTheme(p) {
    if (window.SolSchoolTheme) { var a0 = authGet() || {}; return SolSchoolTheme.apply(SolSchoolTheme.pick({ school: a0.school || "demo" }, p || {})) }
    p = p || {}; var c1 = /^#[0-9a-f]{6}$/i.test(p.color || "") ? p.color : null, c2 = /^#[0-9a-f]{6}$/i.test(p.color2 || "") ? p.color2 : null;
    if (!c1) return null;
    var lum = function (h) { var n = parseInt(h.slice(1), 16), f = function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255) };
    var on = lum(c1) > .45 ? "#0b0c0f" : "#ffffff", r = document.documentElement.style;
    r.setProperty("--school", c1); r.setProperty("--red", c1); r.setProperty("--on-school", on); r.setProperty("--school2", c2 || c1);
    return { c1: c1, c2: c2 || c1, on: on };
  }

  // On the website, the app needs a school login. (The offline copy and the Claude preview run without one.)
  var ONLINE = /^https?:/.test(location.protocol);
  var ACC = authGet();
  // Demo: a made-up school (Lone Oak Bobcats) with a charted game, no login, kept apart from any real data on this device
  var DEMO = false; try { DEMO = /[?&]demo=1\b/.test(location.search) || sessionStorage.getItem("solutions-demo") === "1"; if (DEMO) sessionStorage.setItem("solutions-demo", "1") } catch (e) {}
  if (DEMO) { ONLINE = false; ACC = { school: "demo", profile: { name: "Lone Oak", mascot: "Bobcats", color: "#0f7a6b", color2: "#e8a33d" } }; document.documentElement.classList.add("demo") }
  if (ONLINE && (!ACC || !ACC.school)) { location.replace("index.html#login"); return }
  if (ONLINE) solKeepFresh();
  // each school keeps its own data on this device; only Melissa (the home program) gets the built-in call sheet, scout and roster
  var IS_HOME = !DEMO && (!ONLINE || (ACC && ACC.school === "melissa")), NS = IS_HOME ? "" : "-" + ACC.school;
  var KEY = "cardinals-booth-chart-v4" + NS;
  var DEFAULT_SHEET = [{"name":"SLOT DIP","kind":"form","form":"SLOT DIP","plays":[{"t":"2 POWER","c":"w","g":"POWER"},{"t":"3 POWER","c":"w","g":"POWER"},{"t":"2 SMACK","c":"w","g":"SMACK"},{"t":"3 SMACK","c":"w","g":"SMACK"},{"t":"4 ZIP","c":"w","g":"ZIP"},{"t":"5 ZIP","c":"w","g":"ZIP"},{"t":"4 SPLIT ZONE","c":"w","g":"SPLIT ZONE"},{"t":"5 SPLIT ZONE","c":"w","g":"SPLIT ZONE"},{"t":"LARRY","c":"g","g":"LARRY/RICKY"},{"t":"RICKY","c":"g","g":"LARRY/RICKY"},{"t":"CROSS SHOOT","c":"y","g":"CROSS SHOOT"},{"t":"GANG","c":"o","g":"GANG"},{"t":"WIZ","c":"o","g":"WIZ"},{"t":"MOB","c":"o","g":"MOB"},{"t":"LASSO CALF (to FLD)","c":"w","g":"LASSO/RODEO CALF","sit":"15-6 SCORE ZONE PLAYS"},{"t":"RODEO CALF (to FLD)","c":"w","g":"LASSO/RODEO CALF","sit":"15-6 SCORE ZONE PLAYS"},{"t":"POWER GLANCE","c":"w","g":"POWER GLANCE","sit":"COMING OUT"},{"t":"ZIP GLANCE","c":"w","g":"ZIP GLANCE","sit":"COMING OUT"}]},{"name":"GOLD","kind":"form","form":"GOLD","plays":[{"t":"ACES (BND)","c":"w","g":"ACES"},{"t":"2 AB","c":"w","g":"AB"},{"t":"3 AB","c":"w","g":"AB"},{"t":"4 ZEBRA","c":"w","g":"ZEBRA"},{"t":"5 ZEBRA","c":"w","g":"ZEBRA"},{"t":"GIFT","c":"y","g":"GIFT"},{"t":"SLANTS","c":"y","g":"SLANTS"},{"t":"TINY","c":"y","g":"TINY"},{"t":"DC","c":"o","g":"DC"},{"t":"SMASH v MAN","c":"w","g":"SMASH v MAN","sit":"25-16 RED ZONE PLAYS"},{"t":"# FADES","c":"w","g":"# FADES","sit":"15-6 SCORE ZONE PLAYS"}]},{"name":"SLOT TRIG","kind":"form","form":"SLOT TRIG","plays":[{"t":"2 POWER","c":"w","g":"POWER"},{"t":"3 POWER","c":"w","g":"POWER"},{"t":"2 SMACK","c":"w","g":"SMACK"},{"t":"3 SMACK","c":"w","g":"SMACK"},{"t":"4 ZIP","c":"w","g":"ZIP"},{"t":"5 ZIP","c":"w","g":"ZIP"},{"t":"4 SPLIT ZONE","c":"w","g":"SPLIT ZONE"},{"t":"5 SPLIT ZONE","c":"w","g":"SPLIT ZONE"},{"t":"GAS 88","c":"w","g":"GAS"},{"t":"GAS 99","c":"w","g":"GAS"},{"t":"FLARE (GO)","c":"g","g":"FLARE"},{"t":"SHOUT","c":"y","g":"SHOUT"},{"t":"BANK","c":"y","g":"BANK"},{"t":"# DC","c":"o","g":"# DC"},{"t":"BSC","c":"o","g":"BSC"},{"t":"CHAINS","c":"g","g":"CHAINS","sit":"3RD & 11+ (NIKE)"},{"t":"SHOUT (GO)","c":"w","g":"SHOUT","sit":"25-16 RED ZONE PLAYS"},{"t":"4 SPLIT (GLANCE)","c":"w","g":"SPLIT","sit":"TIGHT ZONE RUN"},{"t":"5 SPLIT (GLANCE)","c":"w","g":"SPLIT","sit":"TIGHT ZONE RUN"}]},{"name":"RED","kind":"form","form":"RED","plays":[{"t":"2 MIKE (BND) (GAS READ / GAS MIDDLE)","c":"w","g":"MIKE"},{"t":"3 MIKE (BND) (GAS READ / GAS MIDDLE)","c":"w","g":"MIKE"},{"t":"GAS LISA","c":"w","g":"GAS LISA/RITA"},{"t":"GAS RITA","c":"w","g":"GAS LISA/RITA"},{"t":"2 AB","c":"w","g":"AB"},{"t":"3 AB","c":"w","g":"AB"},{"t":"4 ZEBRA","c":"w","g":"ZEBRA"},{"t":"5 ZEBRA","c":"w","g":"ZEBRA"},{"t":"8 STRETCH","c":"w","g":"STRETCH"},{"t":"9 STRETCH","c":"w","g":"STRETCH"},{"t":"LASER","c":"g","g":"LASER/ROCKET"},{"t":"ROCKET","c":"g","g":"LASER/ROCKET"},{"t":"FLARE","c":"g","g":"FLARE"},{"t":"DEEBO","c":"g","g":"DEEBO"},{"t":"LASSO SPOT","c":"g","g":"LASSO/RODEO SPOT"},{"t":"RODEO SPOT","c":"g","g":"LASSO/RODEO SPOT"},{"t":"MINI","c":"gn","g":"MINI"},{"t":"BSC","c":"o","g":"BSC"},{"t":"#DC","c":"o","g":"#DC"},{"t":"10","c":"o","g":"10"},{"t":"30","c":"o","g":"30"},{"t":"(LAKE/RIVER) 4 SPLIT ZONE","c":"g","g":"SPLIT ZONE","sit":"2ND 8+"},{"t":"(LAKE/RIVER) 5 SPLIT ZONE","c":"g","g":"SPLIT ZONE","sit":"2ND 8+"},{"t":"(LAKE/RIVER) 4 ZIP","c":"g","g":"ZIP","sit":"2ND 8+"},{"t":"(LAKE/RIVER) 5 ZIP","c":"g","g":"ZIP","sit":"2ND 8+"},{"t":"MIDDLE GO","c":"w","g":"MIDDLE GO","sit":"25-16 RED ZONE PLAYS"}]},{"name":"RED (FIB)","kind":"form","form":"RED","plays":[{"t":"SWITCH (MIKE TO FLD) (GO)","c":"g","g":"SWITCH"},{"t":"*LH TEMPLE","c":"g","g":"*LH TEMPLE"},{"t":"LEAVE BAYLOR","c":"g","g":"LEAVE BAYLOR"}]},{"name":"GRAY","kind":"form","form":"GRAY","plays":[{"t":"GAS 22","c":"w","g":"GAS"},{"t":"GAS 33","c":"w","g":"GAS"},{"t":"GAS DELTA","c":"w","g":"GAS DELTA/DIRTY"},{"t":"GAS DIRTY","c":"w","g":"GAS DELTA/DIRTY"},{"t":"CASH","c":"y","g":"CASH"},{"t":"GANG","c":"o","g":"GANG"},{"t":"CASH MONEY","c":"g","g":"CASH MONEY","sit":"2ND 8+"}]},{"name":"PRO","kind":"form","form":"PRO","plays":[{"t":"GAS 22","c":"w","g":"GAS"},{"t":"GAS 33","c":"w","g":"GAS"},{"t":"SHOUT","c":"y","g":"SHOUT"},{"t":"# DC","c":"o","g":"# DC"},{"t":"BSC","c":"o","g":"BSC"}]},{"name":"BLUE","kind":"form","form":"BLUE","plays":[{"t":"GAS 22","c":"w","g":"GAS"},{"t":"GAS 33","c":"w","g":"GAS"},{"t":"GAS DELTA","c":"w","g":"GAS DELTA/DIRTY"},{"t":"GAS DIRTY","c":"w","g":"GAS DELTA/DIRTY"},{"t":"FLARE","c":"g","g":"FLARE"},{"t":"DEEBO","c":"g","g":"DEEBO"},{"t":"SUPERMAN","c":"o","g":"SUPERMAN"},{"t":"GAS DELTA (READ / MIDDLE)","c":"g","g":"GAS DELTA/DIRTY","sit":"3RD & 1-3 (SANTA)"},{"t":"GAS DIRTY (READ / MIDDLE)","c":"g","g":"GAS DELTA/DIRTY","sit":"3RD & 1-3 (SANTA)"},{"t":"LASSO PICK","c":"w","g":"LASSO/RODEO PICK","sit":"TIGHT ZONE PASS"},{"t":"RODEO PICK","c":"w","g":"LASSO/RODEO PICK","sit":"TIGHT ZONE PASS"}]},{"name":"12 P (TEXAS)","kind":"form","form":"TEXAS","plays":[{"t":"TEXAS 2 POWER","c":"w","g":"POWER"},{"t":"TEXAS 3 POWER","c":"w","g":"POWER"},{"t":"TEXAS 2 SMACK","c":"w","g":"SMACK"},{"t":"TEXAS 3 SMACK","c":"w","g":"SMACK"},{"t":"4 ZONE","c":"w","g":"ZONE"},{"t":"5 ZONE","c":"w","g":"ZONE"},{"t":"4 SPLIT","c":"w","g":"SPLIT"},{"t":"5 SPLIT","c":"w","g":"SPLIT"},{"t":"TEXAS SHOUT","c":"y","g":"SHOUT"},{"t":"TEXAS BANK","c":"y","g":"BANK"},{"t":"TEXAS WIZ","c":"o","g":"WIZ"},{"t":"4 ZONE RAFT","c":"w","g":"ZONE RAFT","sit":"TIGHT ZONE PASS"},{"t":"5 ZONE RAFT","c":"w","g":"ZONE RAFT","sit":"TIGHT ZONE PASS"}]},{"name":"EMPTY","kind":"form","form":"EMPTY","plays":[{"t":"BOB","c":"w","g":"BOB"},{"t":"STOPS","c":"w","g":"STOPS"},{"t":"OPTION","c":"y","g":"OPTION"},{"t":"BASH CASH MONEY","c":"y","g":"BASH CASH MONEY"},{"t":"(FIB) DRAW","c":"y","g":"DRAW"},{"t":"WIZ","c":"o","g":"WIZ"}]},{"name":"BUFFALO","kind":"form","form":"BUFFALO","plays":[{"t":"TED","c":"g","g":"BUFFALO TED","sit":"3RD & 7-10 (NIKE)"}]},{"name":"HEAVY AGGIE","kind":"form","form":"HEAVY AGGIE","plays":[{"t":"4 SPLIT (SLIDER)","c":"w","g":"SPLIT","sit":"TIGHT ZONE RUN (12P)"},{"t":"5 SPLIT (SLIDER)","c":"w","g":"SPLIT","sit":"TIGHT ZONE RUN (12P)"},{"t":"ACES","c":"w","g":"ACES","sit":"TIGHT ZONE RUN (12P)"}]},{"name":"CREW","kind":"form","form":"CREW","plays":[{"t":"RAFT","c":"w","g":"CREW RAFT","sit":"TIGHT ZONE PASS"}]},{"name":"TOUCHES","kind":"form","form":"","plays":[{"t":"CARDINAL","c":"w","g":"CARDINAL"},{"t":"COWBOY","c":"w","g":"COWBOY"},{"t":"GOPHER","c":"w","g":"GOPHER"},{"t":"GOLD LTY HORIZONTAL","c":"w","g":"LTY/RTY HORIZONTAL"},{"t":"GOLD RTY HORIZONTAL","c":"w","g":"LTY/RTY HORIZONTAL"},{"t":"SPIDER","c":"w","g":"SPIDER"},{"t":"AWAY SWITCH","c":"w","g":"AWAY SWITCH"},{"t":"GOLD LAKE SWITCH","c":"w","g":"LAKE/RIVER SWITCH"},{"t":"GOLD RIVER SWITCH","c":"w","g":"LAKE/RIVER SWITCH"},{"t":"BLUE SHOP FEV 55 MID","c":"w","g":"SHOP FEV MID"},{"t":"BLUE SHOP FEV 44 MID","c":"w","g":"SHOP FEV MID"},{"t":"BOSTON AWAY SWITCH","c":"w","g":"BOSTON AWAY SWITCH"}]},{"name":"3RD & 11+ (NIKE)","kind":"sit","key":"3L11","plays":[{"t":"SLOT CHAINS","c":"g","g":"CHAINS"}]},{"name":"3RD & 7-10 (NIKE)","kind":"sit","key":"3L7","plays":[{"t":"BUFFALO TED","c":"g","g":"BUFFALO TED"},{"t":"RED LASER","c":"g","g":"LASER/ROCKET"},{"t":"RED ROCKET","c":"g","g":"LASER/ROCKET"},{"t":"GOLD DC","c":"g","g":"DC"},{"t":"SLOT WIZ","c":"g","g":"WIZ"},{"t":"SLOT GANG","c":"g","g":"GANG"},{"t":"SLOT MOB","c":"g","g":"MOB"},{"t":"SLOT BSC","c":"g","g":"BSC"}]},{"name":"3RD & 4-6 (NIKE)","kind":"sit","key":"3M","plays":[{"t":"GOLD TINY","c":"g","g":"TINY"},{"t":"RED MINI (SLOT / BASH)","c":"g","g":"MINI"}]},{"name":"3RD & 1-3 (SANTA)","kind":"sit","key":"3S","plays":[{"t":"GAS 44 (Q) 4 ZIP","c":"g","g":"GAS ZIP"},{"t":"GAS 44 (Q) 5 ZIP","c":"g","g":"GAS ZIP"},{"t":"GAS 55 (Q) 4 ZIP","c":"g","g":"GAS ZIP"},{"t":"GAS 55 (Q) 5 ZIP","c":"g","g":"GAS ZIP"},{"t":"GAS 44 (Q) 4 SPLIT","c":"g","g":"GAS SPLIT"},{"t":"GAS 44 (Q) 5 SPLIT","c":"g","g":"GAS SPLIT"},{"t":"GAS 55 (Q) 4 SPLIT","c":"g","g":"GAS SPLIT"},{"t":"GAS 55 (Q) 5 SPLIT","c":"g","g":"GAS SPLIT"},{"t":"BLUE GAS DELTA (READ / MIDDLE)","c":"g","g":"GAS DELTA/DIRTY"},{"t":"BLUE GAS DIRTY (READ / MIDDLE)","c":"g","g":"GAS DELTA/DIRTY"},{"t":"GAS SHORT (CHARLOTTE)","c":"g","g":"GAS SHORT"}]},{"name":"3RD & 4-9 (4 DOWNS)","kind":"sit","key":"3FD","plays":[{"t":"SLOT TRIG 4 ZIP","c":"g","g":"ZIP"},{"t":"SLOT TRIG 5 ZIP","c":"g","g":"ZIP"},{"t":"SLOT DIP 4 SPLIT ZONE","c":"g","g":"SPLIT ZONE"},{"t":"SLOT DIP 5 SPLIT ZONE","c":"g","g":"SPLIT ZONE"},{"t":"GAS LISA","c":"g","g":"GAS LISA/RITA"},{"t":"GAS RITA","c":"g","g":"GAS LISA/RITA"}]},{"name":"2ND 8+","kind":"sit","key":"2L","plays":[{"t":"RED (LAKE/RIVER) 4 SPLIT ZONE","c":"g","g":"SPLIT ZONE"},{"t":"RED (LAKE/RIVER) 5 SPLIT ZONE","c":"g","g":"SPLIT ZONE"},{"t":"RED (LAKE/RIVER) 4 ZIP","c":"g","g":"ZIP"},{"t":"RED (LAKE/RIVER) 5 ZIP","c":"g","g":"ZIP"},{"t":"SLOT TRIG 4 ZIP","c":"g","g":"ZIP"},{"t":"SLOT TRIG 5 ZIP","c":"g","g":"ZIP"},{"t":"(FIB) SLOT GANG","c":"g","g":"GANG"},{"t":"GOLD DC","c":"g","g":"DC"},{"t":"SHOUT","c":"g","g":"SHOUT"},{"t":"GRAY CASH MONEY","c":"g","g":"CASH MONEY"}]},{"name":"25-16 RED ZONE PLAYS","kind":"sit","key":"RZ","plays":[{"t":"4 ZIP","c":"w","g":"ZIP"},{"t":"5 ZIP","c":"w","g":"ZIP"},{"t":"4 SPLIT ZONE","c":"w","g":"SPLIT ZONE"},{"t":"5 SPLIT ZONE","c":"w","g":"SPLIT ZONE"},{"t":"WIZ","c":"w","g":"WIZ"},{"t":"SLOT TRIG SHOUT (GO)","c":"w","g":"SHOUT"},{"t":"GOLD SMASH v MAN","c":"w","g":"SMASH v MAN"},{"t":"SLOT TRIG FLARE (GO)","c":"w","g":"FLARE"},{"t":"RED MIDDLE GO","c":"w","g":"MIDDLE GO"}]},{"name":"15-6 SCORE ZONE PLAYS","kind":"sit","key":"SZ","plays":[{"t":"(FIB) DRAW","c":"w","g":"DRAW"},{"t":"GAS ZIPPER (BEARCAT)","c":"w","g":"GAS ZIPPER"},{"t":"SLIDER (to FLD) (HAPPY HOUR)","c":"w","g":"SLIDER"},{"t":"SLOT DIP LASSO CALF (to FLD)","c":"w","g":"LASSO/RODEO CALF"},{"t":"SLOT DIP RODEO CALF (to FLD)","c":"w","g":"LASSO/RODEO CALF"},{"t":"GOLD # FADES","c":"w","g":"# FADES"}]},{"name":"TIGHT ZONE RUN","kind":"sit","key":"TZ","plays":[{"t":"SLOT TRIG 4 ZIP","c":"w","g":"ZIP"},{"t":"SLOT TRIG 5 ZIP","c":"w","g":"ZIP"},{"t":"FAST 4 ZIP POP","c":"w","g":"FAST ZIP POP"},{"t":"FAST 5 ZIP POP","c":"w","g":"FAST ZIP POP"},{"t":"GAS SHORT","c":"w","g":"GAS SHORT"},{"t":"SLOT TRIG 4 SPLIT (GLANCE)","c":"w","g":"SPLIT"},{"t":"SLOT TRIG 5 SPLIT (GLANCE)","c":"w","g":"SPLIT"}]},{"name":"TIGHT ZONE RUN (12P)","kind":"sit","key":"TZ","plays":[{"t":"HEAVY AGGIE 4 SPLIT (SLIDER)","c":"w","g":"SPLIT"},{"t":"HEAVY AGGIE 5 SPLIT (SLIDER)","c":"w","g":"SPLIT"},{"t":"4 ZONE","c":"w","g":"ZONE"},{"t":"5 ZONE","c":"w","g":"ZONE"},{"t":"4 SPLIT","c":"w","g":"SPLIT"},{"t":"5 SPLIT","c":"w","g":"SPLIT"},{"t":"HEAVY AGGIE ACES","c":"w","g":"ACES"}]},{"name":"TIGHT ZONE PASS","kind":"sit","key":"TZ","plays":[{"t":"CREW RAFT","c":"w","g":"CREW RAFT"},{"t":"BLUE LASSO PICK","c":"w","g":"LASSO/RODEO PICK"},{"t":"BLUE RODEO PICK","c":"w","g":"LASSO/RODEO PICK"},{"t":"TEXAS 4 ZONE RAFT","c":"w","g":"ZONE RAFT"},{"t":"TEXAS 5 ZONE RAFT","c":"w","g":"ZONE RAFT"}]},{"name":"COMING OUT","kind":"sit","key":"CO","plays":[{"t":"SANTA","c":"w","g":"SANTA"},{"t":"SLOT DIP GANG","c":"w","g":"GANG"},{"t":"SLOT DIP POWER GLANCE","c":"w","g":"POWER GLANCE"},{"t":"SLOT DIP ZIP GLANCE","c":"w","g":"ZIP GLANCE"},{"t":"MINI","c":"w","g":"MINI"},{"t":"TINY","c":"w","g":"TINY"},{"t":"GOLD DC","c":"w","g":"DC"},{"t":"RED LASER","c":"w","g":"LASER/ROCKET"},{"t":"RED ROCKET","c":"w","g":"LASER/ROCKET"}]},{"name":"2 POINT PLAY","kind":"sit","key":"2PT","plays":[{"t":"EL CHAPA","c":"w","g":"EL CHAPA"},{"t":"DENNY'S","c":"w","g":"DENNY'S"},{"t":"SHIFT TD","c":"w","g":"SHIFT TD"}]},{"name":"4TH DOWNS (50% BLITZ)","kind":"sit","key":"4TH","plays":[{"t":"CHOICE","c":"w","g":"CHOICE","d":"7"},{"t":"EMPTY WIZ","c":"w","g":"WIZ","d":"4-6"},{"t":"2 POWER","c":"w","g":"POWER","d":"2-3"},{"t":"3 POWER","c":"w","g":"POWER","d":"2-3"},{"t":"GAS 44 (Q)","c":"w","g":"GAS","d":"1"},{"t":"GAS 55 (Q)","c":"w","g":"GAS","d":"1"}]}];
  if (!IS_HOME) DEFAULT_SHEET = [];
  if (DEMO) DEFAULT_SHEET = [
    { name: "ACE", kind: "form", form: "ACE", plays: [{ t: "INSIDE VEER", c: "w", g: "VEER" }, { t: "COUNTER 44", c: "w", g: "COUNTER" }, { t: "SNAG", c: "w", g: "SNAG" }, { t: "DAGGER", c: "w", g: "DAGGER" }] },
    { name: "TREY", kind: "form", form: "TREY", plays: [{ t: "JET SWEEP", c: "w", g: "JET" }, { t: "OUTSIDE ZONE 18", c: "w", g: "OZ" }, { t: "SHALLOW CROSS", c: "w", g: "SHALLOW" }, { t: "CURL-FLAT", c: "w", g: "CURL" }] },
    { name: "SPREAD", kind: "form", form: "SPREAD", plays: [{ t: "QB POWER", c: "w", g: "QB POWER" }, { t: "SPACING", c: "w", g: "SPACING" }, { t: "DOUBLE POST", c: "w", g: "POST" }] },
    { name: "SHOTS", kind: "form", form: "ACE", plays: [{ t: "BOOT BENCH", c: "w", g: "BOOT" }, { t: "HB SLIP SCREEN", c: "w", g: "SLIP" }] }];
  var SHEET_VER = 3;
  var SHEET = DEFAULT_SHEET, CONCEPT = {};
  var MULL_NAME = IS_HOME ? "Mulligan" : "Run it again";
  document.querySelectorAll(".mull .mt").forEach(function (e) { e.textContent = "↻ " + MULL_NAME });
  function refreshSheet() {
    if (S && S.sheet && S.sheetVer !== SHEET_VER) { S.sheet = null } // new call sheet loaded in the app replaces older edits
    if (S && S.sheetVer !== SHEET_VER) S.sheetVer = SHEET_VER;
    SHEET = (S && Array.isArray(S.sheet) && S.sheet.length) ? S.sheet : DEFAULT_SHEET;
    applyScout();
    SHEET.forEach(function (sec) { if (!Array.isArray(sec.plays)) sec.plays = sec.plays ? Object.keys(sec.plays).map(function (k) { return sec.plays[k] }) : [] });
    CONCEPT = {}; SHEET.forEach(function (sec) { sec.plays.forEach(function (pl) { if (!CONCEPT[pl.t]) CONCEPT[pl.t] = pl.g || pl.t }) });
  }
  function conceptOf(call) { return call ? (CONCEPT[call] || call) : null }
  var FORMS_KNOWN = !IS_HOME ? [] : ["SLOT TRIG", "SLOT DIP", "HEAVY AGGIE", "GOLD", "RED", "BLUE", "GRAY", "CREW", "EMPTY", "TEXAS", "BOSTON", "PRO", "AGGIE", "BONE"];
  var SCOUT_CALLS = [["POWER", -1, "LT held Power to 1.7 (7)"], ["CHOICE", 1, "Choice hurt LT: 9.3 a play (12)"]];
  var SCOUT = {"sits":{"P&10":{"n":45,"cov":["4",20],"cn":40,"front":["HEADS",13],"fn":37,"bl":3,"ypp":10.3},"1st & 10":{"n":50,"cov":["4",22],"cn":47,"front":["OVER",19],"fn":39,"bl":5,"ypp":5.4},"1st & 11+":{"n":9,"cov":["1",2],"cn":6,"front":["OVER",2],"fn":5,"bl":1,"ypp":5.7},"1st & 1-9":{"n":10,"cov":["0",6],"cn":8,"front":["BEAR",2],"fn":5,"bl":0,"ypp":5.9},"2nd & 10+":{"n":36,"cov":["4",12],"cn":32,"front":["HEADS",12],"fn":28,"bl":7,"ypp":9.7},"2nd & 7-9":{"n":10,"cov":["0",3],"cn":8,"front":["HEADS",4],"fn":7,"bl":1,"ypp":8.5},"2nd & 3-6":{"n":22,"cov":["4",7],"cn":21,"front":["OVER",6],"fn":18,"bl":3,"ypp":2.9},"2nd & 1-2":{"n":9,"cov":["4",4],"cn":8,"front":["HEADS",3],"fn":8,"bl":0,"ypp":8.2},"3rd & 10+":{"n":13,"cov":["0",5],"cn":12,"front":["OVER",5],"fn":12,"bl":5,"ypp":10.8},"3rd & 7-9":{"n":15,"cov":["4",6],"cn":15,"front":["HEADS",6],"fn":13,"bl":5,"ypp":8.9},"3rd & 3-6":{"n":10,"cov":["4",3],"cn":8,"front":["OVER",3],"fn":8,"bl":2,"ypp":5.0},"3rd & 1-2":{"n":7,"cov":["1",3],"cn":6,"front":["HEADS",3],"fn":7,"bl":2,"ypp":6.7},"4th & 3+":{"n":11,"cov":["0",4],"cn":9,"front":["HEADS",3],"fn":8,"bl":3,"ypp":11.4},"4th & 1-2":{"n":5,"cov":["0",4],"cn":4,"front":["HEADS",3],"fn":5,"bl":5,"ypp":-1.0},"Coming out":{"n":18,"cov":["0",5],"cn":17,"front":["OVER",5],"fn":14,"bl":1,"ypp":10.5},"Open field":{"n":195,"cov":["4",76],"cn":173,"front":["HEADS",58],"fn":154,"bl":30,"ypp":8.0},"High red zone":{"n":16,"cov":["1",6],"cn":13,"front":["OVER",5],"fn":13,"bl":5,"ypp":3.1},"Score zone":{"n":14,"cov":["0",9],"cn":13,"front":["HEADS",4],"fn":11,"bl":4,"ypp":6.2},"Goal line":{"n":9,"cov":["0",8],"cn":8,"front":["BEAR",4],"fn":8,"bl":2,"ypp":1.8},"ALL":{"n":252,"cov":["4",83],"cn":224,"front":["HEADS",67],"fn":200,"bl":42,"ypp":7.6}},"forms":{"BLUE":{"n":24,"cov":["4",13],"cn":23,"bl":0,"ypp":9.3},"BONE":{"n":37,"cov":["3",15],"cn":20,"bl":0,"ypp":11.3},"BOSTON":{"n":19,"cov":["0",6],"cn":19,"bl":7,"ypp":5.7},"CREW":{"n":18,"cov":["0",7],"cn":17,"bl":4,"ypp":4.4},"EMPTY":{"n":10,"cov":["0",9],"cn":10,"bl":4,"ypp":14.4},"GRAY":{"n":9,"cov":["4",6],"cn":9,"bl":2,"ypp":2.8},"RED":{"n":28,"cov":["4",17],"cn":26,"bl":4,"ypp":6.7},"SLOT DIP":{"n":43,"cov":["4",20],"cn":42,"bl":7,"ypp":7.0},"SLOT TRIG":{"n":42,"cov":["4",13],"cn":40,"bl":8,"ypp":7.3}}};
  var SCOUT_SHELL = {"sits":{"P&10":["1-HIGH",43,45],"1st & 10":["1-HIGH",42,50],"1st & 11+":["1-HIGH",6,9],"1st & 1-9":["1-HIGH",8,10],"2nd & 10+":["1-HIGH",33,36],"2nd & 7-9":["1-HIGH",9,10],"2nd & 3-6":["1-HIGH",19,22],"2nd & 1-2":["1-HIGH",7,9],"3rd & 10+":["1-HIGH",12,13],"3rd & 7-9":["1-HIGH",14,15],"3rd & 3-6":["1-HIGH",10,10],"3rd & 1-2":["1-HIGH",5,7],"4th & 3+":["1-HIGH",8,10],"4th & 1-2":["1-HIGH",2,4],"Coming out":["1-HIGH",18,18],"Open field":["1-HIGH",176,194],"High red zone":["1-HIGH",11,16],"Score zone":["1-HIGH",11,14],"Goal line":["ZERO",4,8],"ALL":["1-HIGH",218,250]},"forms":{"BLUE":["1-HIGH",20,24],"BONE":["1-HIGH",26,36],"BOSTON":["1-HIGH",19,19],"CREW":["1-HIGH",9,17],"EMPTY":["1-HIGH",9,10],"GRAY":["1-HIGH",9,9],"RED":["1-HIGH",26,28],"SLOT DIP":["1-HIGH",42,43],"SLOT TRIG":["1-HIGH",41,42]}};
  // no built-in opponent: scouts change every week and come from the Report Builder
  SCOUT = { sits: {}, forms: {} }; SCOUT_SHELL = { sits: {}, forms: {} }; SCOUT_CALLS = [];
  var ROSTER_KEY = "cardinals-booth-roster-v1" + NS;
  var DEF_ROSTER = "2 QB\n22 RB\n33 RB\n34 RB\n28 RB\n0 WR\n10 WR\n12 WR\n14 WR\n18 WR";
  // Roster update (Oct 2026): added WRs/QBs, * = listed first on the selector. Merged once into whatever roster is saved or synced.
  var ROSTER_MARK = "# * = listed first on the selector";
  var ROSTER_ADD = { WR: [1, 3, 15, 80, 81, 87, 14, 6, 9, 43, 49, 83, 84, 85, 88, 89, 94], QB: [12, 18, 42] };
  var ROSTER_STAR = { QB: [2], RB: [22, 34], WR: [0, 1, 3, 87] };
  if (!IS_HOME) { DEF_ROSTER = ""; ROSTER_ADD = {}; ROSTER_STAR = {} }
  if (DEMO) DEF_ROSTER = "12 QB Kade Morrow *\n21 RB Josiah Webb *\n30 RB Nate Ellison\n3 WR Malik Owens *\n9 WR Brody Kemp\n17 WR Javi Ortega\n81 WR Luke Pruitt\n84 TE Garrett Haynes";
  function parseRoster(t) {
    return String(t || "").split("\n").map(function (l) {
      var m = l.trim().match(/^#?(\d{1,2})\s+(QB|RB|WR|TE|FB|HB|SB|TB|X|Y|Z|H)\b\s*(.*)$/i); if (!m) return null;
      var pos = m[2].toUpperCase(); pos = { HB: "RB", TB: "RB", FB: "RB", X: "WR", Z: "WR", H: "WR", SB: "WR", Y: "TE" }[pos] || pos;
      var rest = m[3]; return { n: m[1], pos: pos, name: rest.replace(/\*/g, "").trim(), star: /\*/.test(rest) };
    }).filter(Boolean);
  }
  function mergeRoster(t) {
    t = t || DEF_ROSTER; if (t.indexOf(ROSTER_MARK) >= 0) return t;
    var R = parseRoster(t), by = {};
    R.forEach(function (x) { by[x.n] = x });
    Object.keys(ROSTER_ADD).forEach(function (pos) { ROSTER_ADD[pos].forEach(function (n) { n = String(n); if (by[n]) by[n].pos = pos; else { by[n] = { n: n, pos: pos, name: "", star: false }; R.push(by[n]) } }) });
    R.forEach(function (x) { x.star = false });
    var out = [ROSTER_MARK];
    ["QB", "RB", "WR", "TE"].concat(R.map(function (x) { return x.pos })).forEach(function (pos, i, arr) {
      if (arr.indexOf(pos) !== i) return;
      (ROSTER_STAR[pos] || []).forEach(function (n) { var x = by[String(n)]; if (!x) { x = by[String(n)] = { n: String(n), pos: pos, name: "" }; R.push(x) } x.pos = pos; x.star = true; out.push(x) });
      R.filter(function (x) { return x.pos === pos && !x.star }).sort(function (a, b) { return a.n - b.n }).forEach(function (x) { out.push(x) });
    });
    return out.map(function (x) { return typeof x === "string" ? x : x.n + " " + x.pos + (x.name ? " " + x.name : "") + (x.star ? " *" : "") }).join("\n");
  }
  function rosterText() {
    var t = null; try { t = localStorage.getItem(ROSTER_KEY) } catch (e) {}
    var m = mergeRoster(t || DEF_ROSTER); if (m !== t) { try { localStorage.setItem(ROSTER_KEY, m) } catch (e) {} } return m;
  }
  function roster() { return parseRoster(rosterText()) }
  function who(num) { var r = roster().filter(function (x) { return x.n === String(num) })[0]; return "#" + num + (r ? " " + (r.name || r.pos) : "") }
  var SCOUT_NAME = "No scout loaded";
  // ---------- opponent scout: built-in Lebanon Trail, or one sent from the Report Builder ----------
  if (!IS_HOME) { SCOUT = { sits: {}, forms: {} }; SCOUT_SHELL = { sits: {}, forms: {} }; SCOUT_CALLS = [] }
  var SCOUT_KEY = "cardinals-scout-v1" + NS, BUILTIN_SCOUT = { sits: SCOUT.sits, forms: SCOUT.forms, shell: SCOUT_SHELL, calls: SCOUT_CALLS, name: SCOUT_NAME };
  function applyScout() {
    var sc = S && S.scout && S.scout.sits ? S.scout : null;
    if (sc) { SCOUT = { sits: sc.sits || {}, forms: sc.forms || {} }; SCOUT_SHELL = { sits: (sc.shell && sc.shell.sits) || {}, forms: (sc.shell && sc.shell.forms) || {} }; SCOUT_CALLS = sc.calls || []; SCOUT_NAME = sc.name || "Scout" }
    else { SCOUT = { sits: BUILTIN_SCOUT.sits, forms: BUILTIN_SCOUT.forms }; SCOUT_SHELL = BUILTIN_SCOUT.shell; SCOUT_CALLS = BUILTIN_SCOUT.calls; SCOUT_NAME = BUILTIN_SCOUT.name }
  }
  function pendingScout() { try { var x = JSON.parse(localStorage.getItem(SCOUT_KEY) || "null"); if (x && x.sits && (!S.scout || x.at !== S.scout.at) && x.at !== S.scoutSkip) return x } catch (e) {} return null }
  function useScout(sc) {
    var oldPre = S.scout ? S.scout.pre : null;
    if (!sc && S.scout) S.scoutSkip = S.scout.at;
    S.scout = sc; if (sc && sc.pre) S.pre = sc.pre; else if (!sc && oldPre && S.pre === oldPre) S.pre = "";
    if (sc && sc.team && (!S.opp || S.opp === "Opponent" || S.example)) S.opp = sc.team;
    if (sc && sc.team && S.opp && S.opp !== sc.team) toast("Scout is " + sc.team + " but the game says vs " + S.opp + ". Change the opponent below if needed.");
    save(); renderAll(); renderSetup(); renderScoutBox(); if (!(sc && sc.team && S.opp && S.opp !== sc.team)) toast(sc ? "Scout loaded: " + sc.name : "Scout cleared");
  }
  function renderScoutBox() {
    var el = $("scoutNow"); if (!el) return;
    el.textContent = SCOUT_NAME + (S.scout ? " · from the Report Builder" : "");
    var pn = pendingScout(); $("scoutNew").hidden = !pn; if (pn) $("scoutNewTxt").textContent = "New from the Report Builder: " + pn.name;
    $("scoutBuiltin").hidden = !S.scout;
  }
  var DEF_LISTS = {
    form: "GOLD, SLOT DIP, SLOT TRIG, RED, TEXAS, BONE, AGGIE, EMPTY, BLUE, GRAY, PRO, UNBALANCED",
    run: "INSERT, ACE, ACES, POWER, INSIDE ZONE, MIKE, SPLIT ZONE, GH, POWER READ, SNEAK",
    pass: "CHOICE, QK GAME, SCREEN, HI LOW, TOUCHES, MARDI GRAS, QK ISOS, GOS",
    rpo: "GIFT, SMOKE, STAB, BEAR, SWITCH, MIDDLE, POP, READ, RAFT, GLANCE, WIPE, REVS, SLIDER",
    motion: "FAST, BUMP, RIGHTY, LEFTY, RTY, LTY, HIP, BUZZ, REEL, BACK, LEAVE, STEP, SHOP, AWAY",
    front: "HEADS, OVER, UNDER, TIGHT, WIDE, BEAR, EAGLE",
    cov: "0, 1, 2, 3, 4, 6, TAMPA, ?",
    blitz: "M PLUG, BULLETS, DBL EDGE, OTHER"
  };
  if (!IS_HOME) { DEF_LISTS.form = ""; DEF_LISTS.run = ""; DEF_LISTS.pass = ""; DEF_LISTS.rpo = ""; DEF_LISTS.motion = ""; DEF_LISTS.front = "4-3 OVER, 4-3 UNDER, 3-4 ODD, TITE, BEAR, EAGLE"; DEF_LISTS.cov = "0, 1, 2, 3, 4, 6, ?"; DEF_LISTS.blitz = "MIKE A-GAP, NICKEL SIDE, FIRE ZONE, OTHER" }
  var RESULTS = ["Rush", "Complete", "Incomplete", "Scramble", "Sack", "Interception", "Fumble", "Penalty"];
  var RES_7V7 = ["Complete", "Incomplete", "Interception", "Penalty"];
  function gtype() { return S.gtype === "scrim" || S.gtype === "7v7" ? S.gtype : "game" }
  function resList() { return gtype() === "7v7" ? RES_7V7 : RESULTS }
  var GT_BUILT = null;
  function gtApply() { var t = gtype(); if (GT_BUILT !== null && GT_BUILT !== t && typeof buildChips === "function") buildChips(); GT_BUILT = t; if ($("sStart") && document.activeElement !== $("sStart")) $("sStart").value = S.start; document.body.classList.toggle("gt-scrim", t === "scrim"); document.body.classList.toggle("gt-7v7", t === "7v7"); var g = $("gtTag"); if (!g) { var h = document.querySelector("header .brand, header h1, header"); if (h) { g = document.createElement("span"); g.id = "gtTag"; g.title = "Change in This week → Game"; g.setAttribute("role", "button"); g.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); solJump("gtype") }); h.appendChild(g) } } if (g) g.textContent = t === "7v7" ? "7-ON-7" : t === "scrim" ? "SCRIMMAGE" : "" }
  var NEG = { Sack: 1, Interception: 1, Fumble: 1, Penalty: 1, Incomplete: 1 };

  function fresh_() {
    return { opp: "Opponent", pre: "", autoOpp: true, start: -30, lists: JSON.parse(JSON.stringify(DEF_LISTS)), snaps: [], example: false, cur: { qtr: 1, series: 1, dn: 0, dist: 10, yl: -30, hash: "M" } };
    return { opp: "Lebanon Trail", autoOpp: true, pre: "Base: MFC 87% (218/250). Cov 4 37% (83/224), Cov 0 23%, Cov 1 16%, Cov 3 16%. Fronts: Heads, Over, Under. Blitz only 17% (42/252), but 3rd & 7+ 10/28, 4th down 8/16. Score zone (opp 14-5): Cov 0 9/13. Goal line: Cov 0 8/8. Vs Empty: Cov 0 9/10. Hurt them: Screen 13.9 a play (8), Choice 9.3 (12), Insert 6.5 (35). Avoid: Inside Zone 1.8 (18), Power 1.7 (7). Their '4' is mostly tagged with a closed middle; meaning unconfirmed.", start: -30, lists: JSON.parse(JSON.stringify(DEF_LISTS)), snaps: [], example: false,
      cur: { qtr: 1, series: 1, dn: 0, dist: 10, yl: -30, hash: "M" } };
  }
  function fresh() { var f = fresh_(); f.gameDate = today(); return f }
  var S = load() || fresh();
  if (DEMO && !S.snaps.length) demoGame();
  // a believable game vs the made-up Copper Springs Miners, logged through the same rules as live charting
  function demoGame() {
    S = fresh(); S.opp = "Copper Springs"; S.autoOpp = false; S.cur.qtr = 1;
    var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 };
    var plays = [["INSIDE VEER", "run", "ACE"], ["COUNTER 44", "run", "ACE"], ["JET SWEEP", "run", "TREY"], ["OUTSIDE ZONE 18", "run", "TREY"], ["QB POWER", "run", "SPREAD"], ["SNAG", "pass", "ACE"], ["DAGGER", "pass", "ACE"], ["SHALLOW CROSS", "pass", "TREY"], ["CURL-FLAT", "pass", "TREY"], ["SPACING", "pass", "SPREAD"], ["DOUBLE POST", "pass", "SPREAD"], ["BOOT BENCH", "pass", "ACE"], ["HB SLIP SCREEN", "pass", "ACE"]];
    var shells = ["1-HIGH", "1-HIGH", "2-HIGH"], covs = ["3", "3", "1", "4"], fronts = ["OVER", "UNDER", "OVER"], rbs = ["21", "21", "30"], wrs = ["3", "3", "9", "17", "84", "81"];
    for (var i = 0; i < 34; i++) {
      var c = S.cur; if (i === 12) c.qtr = 2; if (i === 25) c.qtr = 3;
      var p = plays[Math.floor(rnd() * plays.length)], run = p[1] === "run", r = rnd(), res, gain;
      if (run) { res = "Rush"; gain = r < .12 ? -2 : r < .55 ? 2 + Math.floor(rnd() * 4) : r < .9 ? 5 + Math.floor(rnd() * 6) : 12 + Math.floor(rnd() * 25) }
      else if (r < .33) { res = "Incomplete"; gain = 0 } else if (r < .38) { res = "Sack"; gain = -6 } else if (r < .40) { res = "Interception"; gain = 0 }
      else { res = "Complete"; gain = r < .8 ? 4 + Math.floor(rnd() * 9) : 14 + Math.floor(rnd() * 30) }
      var y = toY(c.yl), td = y + gain >= 100; if (td) gain = 100 - y;
      var snap = { n: S.snaps.length + 1, qtr: c.qtr, series: c.series, dn: c.dn, dist: c.dist, yl: c.yl, hash: ["L", "M", "R"][Math.floor(rnd() * 3)],
        form: p[2], call: p[0], callType: p[1], front: fronts[Math.floor(rnd() * 3)], cov: covs[Math.floor(rnd() * 4)], shell: shells[Math.floor(rnd() * 3)], box: rnd() < .5 ? "6" : "7", blitz: rnd() < .2 ? "Yes" : "No",
        res: res, td: td, gain: gain, prev: JSON.parse(JSON.stringify(c)), qb: "12", t: 1 + i };
      snap.pt = playType(snap);
      snap.carrier = res === "Rush" ? (p[0] === "QB POWER" ? "12" : rbs[Math.floor(rnd() * 3)]) : res === "Sack" ? "12" : res === "Complete" ? wrs[Math.floor(rnd() * 6)] : null;
      snap.target = res === "Complete" || res === "Incomplete" || res === "Interception" ? (snap.carrier || wrs[Math.floor(rnd() * 6)]) : null;
      S.snaps.push(snap); advance(snap);
      if (td) S.snaps.push({ n: S.snaps.length + 1, kind: "try", qtr: c.qtr, series: snap.series, dn: 0, dist: 3, yl: 3, hash: "M", res: "PAT", good: true, td: false, gain: 0, pt: "", blitz: "No", prev: JSON.parse(JSON.stringify(S.cur)), t: 1 + i + .5 });
      if (c.dn === 4 && c.dist > 2) newSeries(c);   // punt
    }
    S.tryPending = false; try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {}
  }
  // older saves: drop the old example game and the built-in Lebanon Trail opponent so the schedule decides
  if (S.example) { var kx = { lists: S.lists, start: S.start, dmode: S.dmode, fast: S.fast, inMode: S.inMode, liveMode: S.liveMode, logView: S.logView, sheet: S.sheet, sheetGrid: S.sheetGrid, sheetVer: S.sheetVer }; S = fresh(); Object.assign(S, kx) }
  if (!S.snaps.length && (S.opp === "Lebanon Trail" || !S.opp)) { S.opp = "Opponent"; S.autoOpp = true; if (!S.scout) S.pre = "" }
  if (!S.gameDate) S.gameDate = today();
  var pick = { form: null, call: null, callType: null, front: null, cov: null, shell: null, box: null, blitz: "No", res: null, td: false, qb: null, pl: null, lastRb: null };

  // ---------- live sync (Firebase Realtime Database over REST + EventSource) ----------
  var DEFAULT_DB = "https://cardinal-booth-default-rtdb.firebaseio.com";
  var SYNC_KEY = "cardinals-booth-sync-v1" + NS, DEVICE = Math.random().toString(36).slice(2, 10);
  var SY = { cfg: null, es: null, status: "off", mirror: null, last: null, pushing: false, dirty: false, needApply: false, timer: null, retry: null, applying: false };
  var META_KEYS = ["reels", "clipNotes", "gc", "final", "lock", "dir", "wp", "clock", "clocks", "clk", "sheet", "sheetVer", "scout", "gameDate", "opp", "pre", "start", "lists", "dmode", "fast", "oppScore", "ourAdj", "scoreLog", "tryPending", "endAfter", "example", "cur", "preKick", "dl", "np"];
  function syncCfg() { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || "null") } catch (e) { return null } }
  function setSyncCfg(c) { try { if (c) localStorage.setItem(SYNC_KEY, JSON.stringify(c)); else localStorage.removeItem(SYNC_KEY) } catch (e) {} }
  function newCode() { var a = "abcdefghjkmnpqrstuvwxyz23456789", t = ""; var r = new Uint8Array(18); (window.crypto || window.msCrypto).getRandomValues(r); for (var i = 0; i < 18; i++) t += a[r[i] % a.length]; return "mel-" + t }
  function cleanUrl(u) { u = String(u || "").trim().replace(/\/+$/, ""); if (u && !/^https:\/\//.test(u)) u = "https://" + u.replace(/^http:\/\//, ""); return u }
  function dbBase() { return (ONLINE && solSchoolBase()) || SY.cfg.url }
  function gameUrl(path) { return dbBase() + "/games/" + encodeURIComponent(SY.cfg.code) + (path || "") + ".json" + (ONLINE ? solAuthQ() : "") }
  function ensureIds() {
    var lastT = 0;
    S.snaps.forEach(function (x) {
      if (!x.id) { x.id = "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); x.t = Math.max(Date.now(), lastT + 1) }
      if (!x.t) x.t = lastT + 1;
      lastT = Math.max(lastT, x.t);
    });
  }
  function clean(o) {
    if (Array.isArray(o)) return o.map(function (v) { return v == null ? null : clean(v) });
    if (o && typeof o === "object") { var r = {}; Object.keys(o).sort().forEach(function (k) { var v = o[k]; if (v == null || v === "") return; r[k] = clean(v) }); return r }
    return o;
  }
  function localRep() {
    ensureIds();
    var snaps = {}; S.snaps.forEach(function (x) { snaps[x.id] = JSON.stringify(clean(x)) });
    var meta = {}; META_KEYS.forEach(function (k) { if (S[k] !== undefined) meta[k] = S[k] }); meta.roster = rosterText();
    return { snaps: snaps, meta: JSON.stringify(clean(meta)) };
  }
  function setStatus(st, txt) {
    SY.status = st; var pill = $("pSync");
    pill.hidden = st === "off"; pill.className = "pill syncpill " + (st === "on" ? "on" : st === "err" ? "err" : "off");
    pill.textContent = st === "on" ? "Live" : st === "err" ? "Sync error" : "Offline"; syncLight();
    $("syncState").textContent = txt || (st === "on" ? "live · " + (SY.cfg ? SY.cfg.code : "") : st === "off" ? "off" : "offline · will catch up");
  }
  // status light: green Live = everything saved; amber = plays waiting to send (offline or slow signal); red = sync error
  // the database drops empty lists and blanks, so compare the way it stores things
  function fbForm(v) { if (v == null || v === "") return null; if (typeof v !== "object") return v; var o = {}, n = 0; Object.keys(v).sort().forEach(function (k) { var x = fbForm(v[k]); if (x != null) { o[k] = x; n++ } }); return n ? o : null }
  function canon(s) { try { return JSON.stringify(fbForm(JSON.parse(s))) } catch (e) { return s } }
  function sameRep(a, b) { return a === b || (a != null && b != null && canon(a) === canon(b)) }
  function syncWaiting() { if (!SY.cfg || !SY.last || LOCK.on) return 0; var r = localRep(), n = 0; Object.keys(r.snaps).forEach(function (k) { if (!sameRep(SY.last.snaps[k], r.snaps[k])) n++ }); Object.keys(SY.last.snaps).forEach(function (k) { if (!r.snaps[k]) n++ }); return n + (SY.last.meta && !sameRep(SY.last.meta, r.meta) ? 1 : 0) }
  function syncLight() {
    var pill = $("pSync"); if (!pill || !SY.cfg || SY.status === "err") return;
    var n = syncWaiting(), now = Date.now(); if (!n) SY.waitSince = 0; else if (!SY.waitSince) SY.waitSince = now;
    var slow = n && now - SY.waitSince > 5000, w = n + " change" + (n === 1 ? "" : "s");
    if (SY.status === "on") { pill.className = "pill syncpill " + (slow ? "off" : "on"); pill.textContent = slow ? "Sending " + w + "…" : "Live" }
    else { pill.className = "pill syncpill off"; pill.textContent = n ? "Offline · " + w + " waiting" : "Offline" }
    var ago = SY.lastOk ? Math.round((now - SY.lastOk) / 1000) : null;
    pill.title = (n ? w + " not saved online yet. They'll send on their own when the signal is back. " : "Everything is saved online. ") + (ago == null ? "" : "Last save " + (ago < 60 ? ago + "s" : Math.round(ago / 60) + " min") + " ago.");
  }
  setInterval(syncLight, 1500);
  window.addEventListener("offline", function () { syncLight(); toast("No signal: plays keep saving on this device and send when it's back") });
  window.addEventListener("online", function () { syncLight(); if (SY.cfg) toast("Signal back: sending saved plays") });
  function req(method, path, body) {
    return fetch(gameUrl(path), { method: method, headers: { "Content-Type": "application/json" }, body: body == null ? undefined : body }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status); return r.text();
    });
  }
  // ---------- lock mode: an admin can make an account view-only (sees everything live, can't chart) ----------
  var LOCK = { on: false, admin: false }, LKU = { users: [], locks: {} };
  // Everything a view-only account must not be able to tap, type in or change. Viewing (tabs, reports, filters, exports) stays open.
  var LOCK_NO = ["#ncBox .nc-card", "#smBar", "#smCatch", "#tagNag", "#sbUs", "#sbThem", "#clkBadge",
    "#homeSend", "#homeLock", "#hsToggle", ".wzgo", "[data-role=film]", "[data-pick=film]", "[data-role=theird]", "[data-pick=theird]",
    "#v-setup input", "#v-setup select", "#v-setup textarea", "#v-setup button:not(#xlsxBtn):not(#pdfBtn):not(#dlCsv):not(#copyCsv):not(#gpBtn)", "#v-setup label.btn",
    "#dirQ1", "#dirQ3", "#luOpen", "#stadiumClear", "#gpSave", "#gpShare", "#gpRebuild", "#gpBody",
    "#luModal .mbox", "#lookModal .mbox", "#clockModal .mbox", "#scoreModal .mbox", "#editModal .mbox", "#penModal .mbox", "#egModal .mbox", "#plNoteIn"];
  (function () {
    var st = document.createElement("style"); st.textContent = LOCK_NO.map(function (x) { return "body.inlocked " + x }).join(", ") + " { pointer-events: none !important; opacity: .55 }";
    document.head.appendChild(st);
    var sel = LOCK_NO.join(", ") + ", #v-chart .panel, #v-chart .spotpanel, #v-chart .actions, #v-chart .inmode, #v-chart .tries, .edit, .del, .lookcell";
    // the styles stop taps; this also stops keyboards, switch controls and anything a style misses
    ["click", "change", "input", "beforeinput", "keydown", "submit", "drop", "paste"].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        if (!LOCK.on || !e.target || !e.target.closest) return;
        if (ev === "keydown" && (e.key === "Tab" || e.key === "Escape")) return;
        if (!e.target.closest(sel)) return;
        e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
        if (ev === "click" || ev === "keydown") toast("View only: this account can't make changes");
      }, true);
    });
  })();
  function lockApply(on) {
    if (on === LOCK.on) return; LOCK.on = on;
    document.body.classList.toggle("inlocked", on);
    var b = $("lockBar");
    if (on && !b) { b = document.createElement("div"); b.id = "lockBar"; b.className = "lockbar"; b.textContent = "🔒 View only: input is locked for this account. Everything still updates live."; document.body.insertBefore(b, document.body.firstChild) }
    if (b) b.hidden = !on;
    if (on) { ["penModal", "editModal", "lookModal"].forEach(function (id) { var m = $(id); if (m) m.hidden = true }); SY.dirty = false }
    if (SY.cfg && SY.mirror) { SY.last = SY.last || { snaps: {}, meta: "" }; applyMirror() } // show exactly what's online
  }
  function lockCheck() {
    if (!ONLINE || LOCK.admin) return;
    var a = authGet(); if (!a || !a.uid || !a.school) return;
    solToken().then(function (t) { return fetch(SOL_DB + "/schools/" + encodeURIComponent(a.school) + "/locks/" + a.uid + ".json?auth=" + encodeURIComponent(t)) }).then(function (r) { return r.ok ? r.json() : null }).then(function (v) { lockApply((v === true || PLAN_OFF) && !LOCK.admin) }, function () {});
    // a school whose plan ended can still see everything, but can't chart new plays
    if (window.SolPlan && !isPractice()) SolPlan.get().then(function (p) { var off = SolPlan.expired(p); if (off !== PLAN_OFF) { PLAN_OFF = off; lockApply(off && !LOCK.admin); var b = $("lockBar"); if (b && off) b.textContent = "Your school's Solutions plan ended " + p.until + ". Everything is still here to view; renew to chart new games." } }, function () {});
  }
  var PLAN_OFF = false;
  function lockApi(path, method, body) { return solToken().then(function (t) { return fetch(SOL_DB + "/" + path + ".json?auth=" + encodeURIComponent(t), { method: method || "GET", body: body === undefined ? undefined : JSON.stringify(body) }) }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json() }) }
  function lockAdminInit() {
    if (!ONLINE) return; var a = authGet(); if (!a || !a.uid) return;
    lockApi("admins/" + a.uid).then(function (v) { if (v !== true) return; LOCK.admin = true; lockApply(false); $("lockPanel").hidden = false; lockLoadUsers(); bkRender(); if (!$("v-home").hidden) renderHome() }, function () {});
  }
  function lockLoadUsers() {
    var a = authGet() || {}; if (!a.school) return;
    Promise.all([lockApi("users"), lockApi("members"), lockApi("schools/" + encodeURIComponent(a.school) + "/locks")]).then(function (R) {
      var U = R[0] || {}, M = R[1] || {}; LKU.locks = R[2] || {};
      LKU.users = Object.keys(M).filter(function (u) { return M[u] === a.school && u !== a.uid }).map(function (u) { return { uid: u, email: (U[u] && U[u].email) || u } }).sort(function (x, y) { return x.email.localeCompare(y.email) });
      lockRender();
    }, function () { $("lkUsers").innerHTML = "<span class='note'>Couldn't load this school's accounts.</span>" });
  }
  function lockRender() {
    var el = $("lkUsers"); if (!el) return;
    if (!LKU.users.length) { el.innerHTML = "<span class='note'>No other accounts on this school yet.</span>"; return }
    el.innerHTML = LKU.users.map(function (u) { return "<label><input type='checkbox' data-lk='" + esc(u.uid) + "'" + (LKU.locks[u.uid] ? " checked" : "") + "> <span style='flex:1'>" + esc(u.email) + "</span><b>" + (LKU.locks[u.uid] ? "🔒 Locked" : "Can chart") + "</b></label>" }).join("");
    el.querySelectorAll("[data-lk]").forEach(function (cb) { cb.addEventListener("change", function () { lockSet([cb.dataset.lk], cb.checked) }) });
  }
  function lockSet(uids, on) {
    var a = authGet() || {}; if (!a.school || !uids.length) return;
    Promise.all(uids.map(function (u) { return lockApi("schools/" + encodeURIComponent(a.school) + "/locks/" + u, on ? "PUT" : "DELETE", on ? true : undefined) })).then(function () {
      uids.forEach(function (u) { if (on) LKU.locks[u] = true; else delete LKU.locks[u] }); lockRender();
      toast(uids.length === 1 ? (on ? "Locked: view only" : "Unlocked: can chart") : (on ? "Locked " + uids.length + " accounts" : "Unlocked everyone"));
    }, function () { toast("Couldn't save. Check the database rules allow admins to write locks."); lockRender() });
  }
  function schedulePush() { if (LOCK.on) { SY.dirty = false; return } if (!SY.cfg || SY.applying) return; SY.dirty = true; clearTimeout(SY.timer); SY.timer = setTimeout(push, 150) }
  function push() {
    if (!SY.cfg || SY.pushing || !SY.last) return;
    SY.dirty = false; SY.pushing = true;
    var rep = localRep(), ops = [];
    Object.keys(rep.snaps).forEach(function (id) { if (SY.last.snaps[id] !== rep.snaps[id]) ops.push(["PUT", "/snaps/" + id, rep.snaps[id], id]) });
    Object.keys(SY.last.snaps).forEach(function (id) { if (!rep.snaps[id]) ops.push(["DELETE", "/snaps/" + id, null, id]) });
    // only the meta fields that changed go up, so two devices editing different things (clock, score, reels, notes) never overwrite each other
    if (SY.last.meta !== rep.meta) { var mOld = {}, mNew = {}, patch = {}, nP = 0; try { mOld = SY.last.meta ? JSON.parse(SY.last.meta) : {} } catch (e) {} try { mNew = JSON.parse(rep.meta) } catch (e) {}
      Object.keys(mNew).forEach(function (k) { if (JSON.stringify(mNew[k]) !== JSON.stringify(mOld[k])) { patch[k] = mNew[k]; nP++ } });
      Object.keys(mOld).forEach(function (k) { if (!(k in mNew)) { patch[k] = null; nP++ } });
      if (!SY.last.meta) ops.push(["PATCH", "/meta", rep.meta, "meta"]); else if (nP) ops.push(["PATCH", "/meta", JSON.stringify(patch), "meta", rep.meta]); else SY.last.meta = rep.meta }
    if (!ops.length) { SY.pushing = false; afterPush(); return }
    var i = 0;
    (function next() {
      if (i >= ops.length) { SY.pushing = false; if (SY.status !== "on" && SY.es && SY.es.readyState === 1) setStatus("on"); afterPush(); return }
      var op = ops[i++];
      req(op[0], op[1], op[2]).then(function () {
        SY.lastOk = Date.now(); if (op[3] === "meta") SY.last.meta = op[4] || op[2]; else if (op[0] === "DELETE") delete SY.last.snaps[op[3]]; else SY.last.snaps[op[3]] = op[2];
        next();
      }, function () { SY.pushing = false; SY.dirty = true; setStatus("off"); clearTimeout(SY.retry); SY.retry = setTimeout(push, 4000) });
    })();
  }
  function afterPush() { if (SY.dirty) schedulePush(); else if (SY.needApply) applyMirror(); if (!SY.dirty) updateIndex() }
  // ---------- "Their defense" role: a second device charts only the defense's look ----------
  // Its looks are saved on their own (S.dl), never inside a play, so it can't overwrite the offense charter and the charter can't overwrite it.
  // Entries are keyed "n<play number>" until the play exists, then by the play's id. A charting device copies each entry into its play once.
  var DLK = ["shell", "box", "front", "cov", "blitz"], DL = { edit: null, last: null, mine: {}, gone: {} };
  function dlE() { return (S.dl && S.dl.e) || {} }
  function dlMine() { try { return roleGet() === "theird" } catch (e) { return false } }
  function dlLive() { return !!(S.dl && S.dl.on && S.dl.on === today()) }
  function dlCanBake() { var r = ""; try { r = roleGet() } catch (e) {} return !LOCK.on && r !== "theird" && r !== "view" && r !== "oc" && r !== "hc" && r !== "film" }
  function dlMerge(list, e) {
    var ch = false;
    list.forEach(function (x) {
      var d = (x.id && e[x.id]) || e["n" + x.n]; if (!d || x.dlv === d.v) return;
      DLK.forEach(function (k) { if (d[k] !== undefined) x[k] = d[k] }); x.dlv = d.v; delete x.needD; ch = true;
    });
    return ch;
  }
  function applyMirror() {
    if (SY.pushing || SY.dirty) { SY.needApply = true; return }
    SY.needApply = false;
    var m = SY.mirror || {}, snaps = m.snaps || {}, meta = m.meta || {};
    if (!m.meta && !Object.keys(snaps).length && S.snaps.length && SY.last && Object.keys(SY.last.snaps || {}).length) { gameGone(); return }
    if (!m.meta && !Object.keys(snaps).length) { SY.last = { snaps: {}, meta: "" }; schedulePush(); return } // empty game online: keep this device's setup and upload it
    var list = Object.keys(snaps).map(function (k) { var x = snaps[k]; x.id = k; return x }).filter(function (x) { return x && typeof x === "object" });
    list.sort(function (a, b) { return (a.t || 0) - (b.t || 0) || (a.id < b.id ? -1 : 1) });
    var rep = { snaps: {}, meta: null }, dlBake = dlCanBake(), dlOnline = (meta.dl && meta.dl.e) || null;
    list.forEach(function (x, i) { x.n = i + 1 });
    if (!dlBake && dlOnline) dlMerge(list, dlOnline);   // watching or charting the defense: show the looks, never save plays
    list.forEach(function (x) { rep.snaps[x.id] = JSON.stringify(clean(x)) });
    var curRep = localRep(); // what this device shows now
    var same = JSON.stringify(Object.keys(curRep.snaps).sort()) === JSON.stringify(Object.keys(rep.snaps).sort()) && Object.keys(rep.snaps).every(function (k) { return curRep.snaps[k] === rep.snaps[k] });
    var metaObj = {}; META_KEYS.forEach(function (k) { if (meta[k] !== undefined) metaObj[k] = meta[k] }); metaObj.roster = meta.roster || rosterText();
    rep.meta = JSON.stringify(clean(metaObj));
    if (same && curRep.meta === rep.meta) { SY.last = rep; return }
    SY.applying = true;
    list.forEach(function (x) { x.gain = x.gain === undefined ? null : x.gain });
    S.snaps = list;
    META_KEYS.forEach(function (k) { if (meta[k] !== undefined) S[k] = meta[k]; else if (k !== "cur" && k !== "lists") delete S[k] });
    if (!S.cur) S.cur = { qtr: 1, series: 1, dn: 0, dist: 10, yl: -30, hash: "M" };
    if (!S.lists) S.lists = JSON.parse(JSON.stringify(DEF_LISTS));
    if (meta.roster) { try { localStorage.setItem(ROSTER_KEY, mergeRoster(meta.roster)) } catch (e) {} }
    SY.last = rep;
    // the defense device: looks it sent a moment ago may not be in this copy of the online game yet. Keep them, and send again if they are missing.
    var dlRedo = false;
    if (dlMine()) {
      if (!S.dl) S.dl = {}; if (!S.dl.e) S.dl.e = {};
      Object.keys(DL.mine).forEach(function (k) { var o = S.dl.e[k]; if (!o || (o.v || 0) < DL.mine[k].v) { S.dl.e[k] = DL.mine[k]; dlRedo = true } else if (o.v > DL.mine[k].v) delete DL.mine[k] });
      Object.keys(DL.gone).forEach(function (k) { if (S.dl.e[k]) { delete S.dl.e[k]; dlRedo = true } });
      if (dlRedo) dlMerge(S.snaps, S.dl.e);
    }
    var dlBaked = dlBake && dlMerge(S.snaps, dlE());   // a charting device writes each new look into its play, once
    try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {}
    renderAll(); SY.applying = false;
    if (dlBaked || dlRedo) schedulePush();
    try { filmCheck(true) } catch (e) {}
  }
  function setPath(obj, parts, val) {
    if (!parts.length) return val;
    obj = obj && typeof obj === "object" ? obj : {};
    var k = parts[0]; if (parts.length === 1) { if (val === null) delete obj[k]; else obj[k] = val } else obj[k] = setPath(obj[k], parts.slice(1), val);
    return obj;
  }
  function openStream() {
    try { SY.es && SY.es.close() } catch (e) {}
    var es; try { es = new EventSource(gameUrl("")) } catch (e) { setStatus("err", "this view blocks live sync"); return }
    SY.es = es;
    var onData = function (kind) { return function (ev) {
      var d; try { d = JSON.parse(ev.data) } catch (e) { return }
      var parts = String(d.path || "/").split("/").filter(Boolean);
      if (kind === "put") SY.mirror = setPath(SY.mirror, parts, d.data);
      else Object.keys(d.data || {}).forEach(function (k) { SY.mirror = setPath(SY.mirror, parts.concat(k.split("/").filter(Boolean)), d.data[k]) });
      setStatus("on"); applyMirror(); try { filmCheck(true); cloudStatus() } catch (e) {}
    } };
    es.addEventListener("put", onData("put")); es.addEventListener("patch", onData("patch"));
    es.addEventListener("auth_revoked", function () { solToken().then(function (t) { SOL_T = t; openStream() }, function () { location.replace("index.html#login") }) });
    es.addEventListener("cancel", function () { setStatus("err", "the database refused access · check the rules") });
    es.onopen = function () { setStatus("on"); if (SY.dirty) schedulePush() };
    es.onerror = function () { if (SY.status !== "err") setStatus("off") };
  }
  function connectSync(cfg, preferLocal) {
    SY.cfg = cfg; setStatus("off", "connecting…");
    fetch(gameUrl("")).then(function (r) { if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "denied" : "HTTP " + r.status); return r.json() }).then(function (remote) {
      setSyncCfg(cfg);
      if (typeof filmLoadKeys === "function") filmLoadKeys();
      if (S.example) { var o_ = S.opp, l_ = S.lists, p_ = S.pre, st_ = S.start, dm_ = S.dmode; S = fresh(); S.opp = o_; S.lists = l_; S.pre = p_; S.start = st_; S.dmode = dm_; try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {} }
      var rs = remote && remote.snaps ? Object.keys(remote.snaps).length : 0, ls = S.snaps.length;
      SY.mirror = remote || {};
      // this device has plays the online game doesn't: send them (never wipe a device's game on reconnect)
      if (!remote && ls && preferLocal !== true) preferLocal = true;
      // reconnecting with plays on both sides: merge them so nothing is lost and sync keeps running
      if (rs && ls && preferLocal !== true && preferLocal !== false) {
        var R = remote.snaps, have = {}, extra = 0;
        S.snaps.forEach(function (x) { if (x && x.id) have[x.id] = 1 });
        Object.keys(R).forEach(function (k) { var x = R[k]; if (x && typeof x === "object" && !have[k]) { x.id = k; S.snaps.push(x) } });
        S.snaps.forEach(function (x) { if (x && x.id && !R[x.id]) extra++ });
        S.snaps.sort(function (a, b) { return (a.t || 0) - (b.t || 0) || (a.id < b.id ? -1 : 1) }); S.snaps.forEach(function (x, i) { x.n = i + 1 });
        SY.last = { snaps: {}, meta: "" }; Object.keys(R).forEach(function (k) { if (R[k] && typeof R[k] === "object") SY.last.snaps[k] = JSON.stringify(clean(R[k])) });
        var ms = {}; S.snaps.forEach(function (x) { ms[x.id] = x }); SY.mirror = Object.assign({}, remote, { snaps: ms });
        $("syncChoice").hidden = true;
        try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {}
        SY.dirty = true; schedulePush();
        openStream(); renderAll(); wkScout(); wkHudlLists(); wkPred(); wkCallSheet(); wkGamePlan();
        lastIdx = null; setTimeout(function () { lastIdx = null; updateIndex() }, 2500);
        toast(extra ? "Reconnected · sending " + extra + " play" + (extra === 1 ? "" : "s") + " from this device" : "Reconnected" + (S.gc ? " · " + S.gc : ""));
        return;
      }
      $("syncChoice").hidden = true;
      if (rs && preferLocal !== true) { SY.last = { snaps: {}, meta: "" }; applyMirror() }
      else { SY.last = { snaps: {}, meta: "" }; Object.keys((remote && remote.snaps) || {}).forEach(function (k) { SY.last.snaps[k] = "?" }); schedulePush() }
      openStream(); renderAll(); wkScout(); wkHudlLists(); wkPred(); wkCallSheet(); wkGamePlan();
      lastIdx = null; setTimeout(function () { lastIdx = null; updateIndex() }, 2500); // always (re)file this game in the school's season list
      setTimeout(presencePing, 1500);
      toast(cfg.code === PRACTICE ? "Practice game · nothing here counts" : "Live sync on" + (S.gc ? " · " + S.gc : ""));
    }, function (e) {
      if (String(e.message) === "denied") setStatus("err", "the database refused access · check the rules and the game code (16+ letters)");
      else { setStatus("err", "couldn't reach the database · check the URL (and that this isn't the Claude app view)"); setSyncCfg(cfg) }
    });
  }
  // the game was deleted online (by the school or the admin): drop it from this device instead of re-uploading it
  function gameGone() {
    if (SY.cfg && SY.cfg.code === PRACTICE) { practiceFresh(); toast("Practice was reset"); return }
    try { SY.es && SY.es.close() } catch (e) {} SY.es = null; SY.cfg = null; SY.last = null; setSyncCfg(null); setStatus("off");
    var k = IS_HOME ? keepSettings() : {}; S = fresh(); Object.assign(S, k); S.example = false; S.autoOpp = true; lastIdx = null; save(); renderAll();
    if (typeof loadSched === "function") loadSched();
    document.getElementById("t-home").click(); toast("That game was deleted online, so it was removed from this device.");
  }
  function disconnectSync() { try { SY.es && SY.es.close() } catch (e) {} SY.es = null; SY.cfg = null; SY.last = null; setSyncCfg(null); setStatus("off"); toast("Live sync off on this device") }
  function shareLink() { if (!SY.cfg && !syncCfg()) return ""; var c = SY.cfg || syncCfg(); var base = /^https?:/.test(location.protocol) ? location.origin + location.pathname : "https://YOUR-NAME.github.io/booth-chart/"; return base + "?db=" + encodeURIComponent(c.url) + "&season=" + encodeURIComponent(seasonKey(true)) }

  // ---------- season game list ----------
  var SEASON_KEY = "cardinals-booth-season-v1" + NS, GLIST_KEY = "cardinals-booth-games-cache-v1" + NS;
  function seasonKey(create) {
    var k = null; try { k = localStorage.getItem(SEASON_KEY) } catch (e) {}
    if (!k && create) { k = "season-" + newCode().slice(4); try { localStorage.setItem(SEASON_KEY, k) } catch (e) {} }
    return k;
  }
  function setSeason(k) { if (!k || k.length < 16) return; try { localStorage.setItem(SEASON_KEY, k) } catch (e) {} }
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") }
  function listUrl(code) { return dbBase() + "/games/" + encodeURIComponent(seasonKey(true)) + "/list" + (code ? "/" + encodeURIComponent(code) : "") + ".json" + (ONLINE ? solAuthQ() : "") }
  function indexEntry() { var e = { opp: S.opp || "Opponent", date: S.gameDate || today(), us: ourScore(), them: S.oppScore || 0, plays: plays().length, updated: Date.now() }; if (S.lock) e.lock = S.lock; if (S.gc) e.gc = S.gc; if (gtype() !== "game") e.gt = gtype(); if (S.final) { e.final = 1; e.us = +S.final.us || 0; e.them = +S.final.them || 0 } return e }
  var lastIdx = null;
  function updateIndex() {
    if (!SY.cfg || S.example || SY.cfg.code === PRACTICE) return;
    var e = indexEntry(), key = JSON.stringify([seasonKey(false), e.opp, e.date, e.us, e.them, e.plays, e.lock || "", e.gc || "", e.final || 0]);
    if (key === lastIdx) return;
    fetch(listUrl(SY.cfg.code), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(e) }).then(function (r) { if (r.ok) lastIdx = key }, function () {});
  }
  function gamesCache(v) { try { if (v) localStorage.setItem(GLIST_KEY, JSON.stringify(v)); else return JSON.parse(localStorage.getItem(GLIST_KEY) || "{}") } catch (e) { return {} } }
  var removeArm = null;
  function renderGames(list, note) {
    var cur = SY.cfg ? SY.cfg.code : null;
    var keys = Object.keys(list || {}).sort(function (a, b) { var A = list[a], B = list[b]; return (B.date || "").localeCompare(A.date || "") || (B.updated || 0) - (A.updated || 0) });
    var h = "<tr><th>Date</th><th>Opponent</th><th>Result</th><th>Plays</th><th></th></tr>";
    keys.forEach(function (k) {
      var g = list[k] || {}, res = g.plays ? (g.us > g.them ? "W" : g.us < g.them ? "L" : "T") : "–";
      h += "<tr class='" + (k === cur ? "curgame" : "") + "'><td>" + esc(g.date || "") + "</td><td>" + esc(g.opp || "") + "</td><td><span class='gres " + (res === "W" ? "w" : res === "L" ? "l" : "") + "'>" + res + "</span> " + (g.us || 0) + "–" + (g.them || 0) + "</td><td>" + (g.plays || 0) + "</td><td style='white-space:nowrap'>" +
        (k === cur ? "<b>Open now</b>" : "<button class='edit gopen' data-k='" + esc(k) + "'>Open</button>") +
        (k === cur ? "" : "<button class='del gdel' data-k='" + esc(k) + "'>" + (removeArm === k ? "Tap again to remove" : "Remove") + "</button>") + "</td></tr>";
    });
    $("tGames").innerHTML = keys.length ? h : "<tr><td>" + (SY.cfg ? "No games saved yet. Your current game appears here after the first play." : "Turn on <button type='button' class='jump' data-jump='sync'>Live sync in This week</button> to keep a list of games.") + "</td></tr>";
    $("gamesState").textContent = note || (keys.length ? keys.length + (keys.length === 1 ? " game" : " games") : "");
    document.querySelectorAll(".gopen").forEach(function (b) { b.addEventListener("click", function () { openGame(b.dataset.k) }) });
    document.querySelectorAll(".gdel").forEach(function (b) { b.addEventListener("click", function () {
      var k = b.dataset.k; if (removeArm !== k) { removeArm = k; renderGames(list, note); return }
      removeArm = null; fetch(listUrl(k), { method: "DELETE" }).then(loadGames, function () { toast("Couldn't reach the database") });
    }) });
  }
  function loadGames() {
    if (!$("ngDate").value) $("ngDate").value = today();
    if (!SY.cfg) { renderGames({}); return }
    updateIndex();
    renderGames(gamesCache(), "loading…");
    fetch(listUrl()).then(function (r) { if (!r.ok) throw 0; return r.json() }).then(function (l) { l = l || {}; if (SY.cfg && !S.example && !l[SY.cfg.code]) l[SY.cfg.code] = indexEntry(); gamesCache(l); renderGames(l) },
      function () { renderGames(gamesCache(), "offline · showing the last list") });
  }
  // ---------- home: game day list with game codes ----------
  function hashStr(str) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0") }
  function lockOf(code) { return hashStr("solutions|" + (seasonKey(false) || "") + "|" + String(code || "").trim().toUpperCase()) }
  function homeDb() { var c = syncCfg(), d = null; try { d = localStorage.getItem(SYNC_KEY + "-db") } catch (e) {} return (SY.cfg && SY.cfg.url) || (c && c.url) || d || DEFAULT_DB }
  function homeListUrl(k) { return ((ONLINE && solSchoolBase()) || homeDb()) + "/games/" + encodeURIComponent(seasonKey(false)) + "/list" + (k ? "/" + encodeURIComponent(k) : "") + ".json" + (ONLINE ? solAuthQ() : "") }
  var HOME = { list: {}, open: null }, SCHOOL_NAME_H = "Melissa";
  function mascot() { var p = (ACC && ACC.profile) || {}; return p.mascot || (IS_HOME ? "Cardinals" : SCHOOL_NAME_H) }
  function schoolColor() { var p = (ACC && ACC.profile) || {}; return /^#[0-9a-f]{6}$/i.test(p.color || "") ? p.color : "#d93732" }
  var SCHED = null;
  function schedUrl() { var b = ONLINE && solSchoolBase(); return b ? b + "/schedule.json" + solAuthQ() : null }
  function loadSched() {
    var u = schedUrl(); if (!u) return;
    if (!WK.list) wkLoad().then(function () { wkBar($("wkBar"), "Week"); drawNext(); renderHome(); wkScout(); wkHudlLists(); wkPred(); wkCallSheet(); wkGamePlan() });
    fetch(u).then(function (r) { if (!r.ok) throw 0; return r.json() }).then(function (l) { SCHED = Array.isArray(l) ? l : (l ? Object.keys(l).map(function (k) { return l[k] }) : []); drawNext() }, function () {});
  }
  function drawNext() {
    var n = (WK.cur) || schedNext(SCHED), us = ((ACC && ACC.profile && ACC.profile.name) || SCHOOL_NAME_H);
    $("homeNext").hidden = !n; $("homeNoSched").hidden = !!n || !schedUrl();
    if (n) {
      $("hnTxt").innerHTML = esc(n.ha === "A" ? us + " at " : us + " vs ") + "<b>" + esc(n.opp) + "</b>";
      var dd = Math.round((new Date(n.date + "T12:00") - new Date(today() + "T12:00")) / 864e5);
      $("hnSub").textContent = schedNice(n.date) + (n.ha === "H" ? " · Home" : n.ha === "A" ? " · Away" : n.ha === "N" ? " · Neutral site" : "") + (dd < 0 ? " · Played" : dd === 0 ? " · Today" : dd === 1 ? " · Tomorrow" : " · in " + dd + " days");
      var L = HOME.list || {}, rk = realOf(L, n.date), mineHere = rk && SY.cfg && SY.cfg.code === rk;
      $("hnGo").hidden = !!mineHere; $("hnGo").textContent = rk ? "Join this game" : "Set up this game";
      // the one big button follows the week: get ready, then chart on game day, then see how it went
      var day = dd < 0 ? ["See how we did", "impact"] : dd === 0 && mineHere ? ["Start charting", "chart"] : mineHere ? ["Get ready", "week"] : null;
      $("hnDay").hidden = !day; if (dd < 0) $("hnGo").hidden = true; if (day) { $("hnDay").textContent = day[0]; $("hnDay").dataset.go = day[1] }
      var nn = schedNext(SCHED) || n;
      if (nn && S.autoOpp && !S.snaps.length && !S.example && (S.opp !== nn.opp || S.gameDate !== nn.date)) { S.opp = nn.opp; S.gameDate = nn.date; save(); renderAll() }
      if (!$("ngOpp").value) { $("ngOpp").placeholder = n.opp; $("ngOpp").value = n.opp; $("ngDate").value = n.date }
    }
  }
  WK.subs.push(function () { wkBar($("wkBar"), "Week"); drawNext(); renderHome() });
  // this week's scout, saved by the Report Builder, loads into the game charting that week
  function wkScout() {
    if (!ONLINE || !S || !S.gameDate || S.example) return;
    wkGet("/weeks/" + S.gameDate + "/scout").then(function (sc) {
      if (!sc || !sc.sits) return;
      if (S.scout && (S.scout.at || 0) >= (sc.at || 0)) return;
      if (S.scoutSkip === sc.at) return;
      S.scout = sc; if (sc.pre) S.pre = sc.pre; save(); renderAll(); if (typeof renderScoutBox === "function") renderScoutBox();
      toast("Loaded this week's scout: " + sc.name);
    }, function () {});
  }
  setInterval(wkScout, 60000);
  // the Matchup Predictor's projected score sets the pregame win chance (until a coach sets it by hand)
  function wkPred() {
    if (!ONLINE || !S || !S.gameDate || S.example) return;
    wkGet("/weeks/" + S.gameDate + "/pred").then(function (p) {
      if (!p || p.us == null || (S.wp && !S.wpAuto)) return;
      if (S.wp && S.wp.us === p.us && S.wp.them === p.them) return;
      S.wp = { us: p.us, them: p.them }; S.wpAuto = true; save(); renderAll(); if (typeof fillWp === "function") fillWp();
    }, function () {});
  }
  setInterval(wkPred, 120000);
  // this week's Hudl tags (their fronts, coverages, blitzes) become tap buttons, most common first; your own entries stay
  function mergeList(k, vals) { if (!vals || !vals.length) return false; var cur = list(k), out = vals.concat(cur.filter(function (v) { return vals.map(function (x) { return x.toUpperCase() }).indexOf(v.toUpperCase()) < 0 })), str = out.join(", "); if (str === S.lists[k]) return false; S.lists[k] = str; return true }
  function wkHudlLists() {
    if (!ONLINE || !S || !S.gameDate || S.example) return;
    wkGet("/weeks/" + S.gameDate + "/hudlLists/D").then(function (L) {
      if (!L || (S.hudlAt || 0) >= (L.at || 0)) return;
      var ch = mergeList("front", L.front); ch = mergeList("cov", L.cov) || ch; ch = mergeList("blitz", (L.blitz || []).filter(function (b) { return !/^(NO|NONE|-)$/i.test(b) })) || ch;
      S.hudlAt = L.at; save(); if (ch) { renderAll(); if (typeof renderSetup === "function") renderSetup(); toast("Added this week's Hudl fronts, coverages and blitzes to the buttons") }
    }, function () {});
  }
  setInterval(wkHudlLists, 60000);
  function openSchedEd() {
    var box = $("homeSchedEd"); box.hidden = false;
    schedEditor(box, SCHED || [], function (list) { return fetch(schedUrl(), { method: "PUT", body: JSON.stringify(list) }).then(function (r) { if (!r.ok) throw 0 }) }, function (ok, list) { box.hidden = true; box.innerHTML = ""; if (ok) { SCHED = list; wkLoad().then(function () { wkBar($("wkBar"), "Week"); drawNext(); renderHome() }); toast("Schedule saved · " + list.length + " games") } });
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function loadHome() {
    loadSched();
    if (!$("hsDate").value) $("hsDate").value = today();
    $("homePrep").hidden = !/^https?:/.test(location.protocol); $("homeDef").hidden = $("homePrep").hidden;
    var cur = !!(SY.cfg && !S.example);
    $("homeCur").hidden = !cur; $("homeLock").hidden = !cur || !!S.lock;
    if (cur) { $("homeCurTxt").textContent = "vs " + (S.opp || "Opponent") + " · " + ourScore() + "–" + (S.oppScore || 0); $("homeCurSub").textContent = (S.gameDate || "") + " · " + (S.cur.qtr === 5 ? "OT" : "Q" + S.cur.qtr) + " · " + plays().length + " plays charted" }
    renderStats();
    if (!seasonKey(false)) { HOME.list = {}; renderHome("Open your staff link once on this device to see the season's games."); return }
    renderHome("loading…");
    fetch(homeListUrl()).then(function (r) { if (!r.ok) throw 0; return r.json() }).then(function (l) { HOME.list = l || {}; gamesCache(HOME.list); renderHome(); renderStats(); if (SCHED) drawNext(); gdCheck() }, function () { HOME.list = gamesCache(); renderHome("offline · showing the last list") });
  }
  function renderStats() {
    var L = HOME.list || {}, ks = Object.keys(L), w = 0, l = 0, pl = 0;
    ks.forEach(function (k) { var g = L[k] || {}; pl += g.plays || 0; if (g.plays && !(g.updated && Date.now() - g.updated < 3 * 60000)) { if (g.us > g.them) w++; else if (g.us < g.them) l++ } });
    var st = [[ks.length, "Games"], [pl, "Plays charted"], [w + "–" + l, "Record"]];
    $("hStats").innerHTML = st.map(function (x) { return "<div class='h-stat'><b>" + esc(x[0]) + "</b><span>" + x[1] + "</span></div>" }).join("");
  }
  function gameStatus(g, k) {
    if (SY.cfg && k === SY.cfg.code && !S.example) return ["mine", "On this device"];
    if (g.updated && Date.now() - g.updated < 3 * 60000 && g.plays) return ["live", "LIVE"];
    if (!g.plays) return ["sched", g.date && g.date >= today() ? "Scheduled" : "No plays"];
    return ["", "Final " + (g.us > g.them ? "W" : g.us < g.them ? "L" : "T")];
  }
  // ---------- game folders: one real game per scheduled week, a Practice sandbox, Unfiled for strays ----------
  var PRACTICE = "practice";
  function isPractice() { return !!(SY.cfg && SY.cfg.code === PRACTICE) }
  function wkIdx(date) { var L = WK.list || []; for (var i = 0; i < L.length; i++) if (L[i].date === date) return i; return -1 }
  function wkLab(date) { var i = wkIdx(date); return i < 0 ? null : "Wk " + (i + 1) }
  function makeGC(opp, date) {
    var ini = String(opp || "G").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean).map(function (w) { return w[0] }).join("").slice(0, 3) || "G", p = String(date || today()).split("-");
    return ini + (p[1] || "") + (p[2] || "");
  }
  function weekKeys(L, date) { return Object.keys(L).filter(function (k) { var g = L[k] || {}; return g.date === date && !g.unfiled }) }
  function realOf(L, date) { var ks = weekKeys(L, date), r = ks.filter(function (k) { return L[k].real })[0]; return r || (ks.length === 1 ? ks[0] : null) }
  function listPatch(k, o) { return fetch(homeListUrl(k), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(o) }).then(function (r) { if (!r.ok) throw 0 }) }
  var FOLD_OPEN = {};
  // highlight the Home door that fits today: game day (or a game going on this device) → Game night,
  // the two days after a game → After the game, otherwise → Get ready
  if ($("hGamesT")) $("hGamesT").addEventListener("click", function () { $("hGames").classList.toggle("open") });
  function homeDoor() {
    var t = wkToday(), L = WK.list || [], ds = function (a, b) { return Math.round((new Date(a + "T12:00") - new Date(b + "T12:00")) / 864e5) };
    var live = S && S.snaps && S.snaps.length && !S.final && !S.example, today = L.some(function (x) { return x.date === t });
    var past = L.filter(function (x) { return x.date < t }).pop(), which = "prep";
    if (today || live) which = "game"; else if (past && ds(t, past.date) <= 2) which = "after";
    document.querySelectorAll(".h-door[data-door]").forEach(function (d) { var on = d.dataset.door === which; d.classList.toggle("now", on); if (!d.dataset.set) { d.dataset.set = 1; d.querySelector(".hd-t").addEventListener("click", function () { d.classList.toggle("open"); document.querySelectorAll(".h-door[data-door]").forEach(function (x) { x.dataset.user = 1 }) }) } if (!d.dataset.user) d.classList.toggle("open", on);
      var h = d.querySelector(".hd-t"), b = h.querySelector(".hd-now"); if (on && !b) { b = document.createElement("span"); b.className = "hd-now"; b.textContent = "TODAY"; h.appendChild(b) } else if (!on && b) b.remove() });
  }
  // ---------- home: greeting, last game, the four tiles and their section pages ----------
  var SEC = { prep: ["Get ready", "Sunday to Thursday: scout, call sheet, game plan"], game: ["Game night", "Friday: pick what this device is doing"],
    after: ["After the game", "Saturday: grades, stats, film"], season: ["Season", "Games, settings and backup"] };
  function homeTop() {
    var h = new Date().getHours(), pf = (ACC && ACC.profile) || {}, nm = pf.name || (ACC ? SCHOOL_NAME_H : (DEMO ? "Lone Oak" : SCHOOL_NAME_H));
    $("hgHi").textContent = (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening") + ", Coach";
    $("hgSub").textContent = nm + (pf.mascot ? " " + pf.mascot : "") + " football · " + new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    var bd = $("hgBadge"), logo = (ONLINE || DEMO) && typeof PROF !== "undefined" && PROF ? PROF.logo : null;
    if (logo) { bd.classList.add("logo"); bd.style.backgroundImage = "url(\"" + String(logo).replace(/"/g, "") + "\")"; bd.textContent = "" } else { bd.classList.remove("logo"); bd.style.backgroundImage = ""; bd.textContent = (nm || "S").charAt(0).toUpperCase() }
    // the last game that has plays, with its score and where to go next
    var L = HOME.list || {}, t = today(), last = Object.keys(L).filter(function (k) { var g = L[k] || {}; return g.plays && !g.unfiled && !g.practice && (g.date || "") <= t }).sort(function (a, b) { return ((L[b].date || "") + (L[b].updated || 0)) > ((L[a].date || "") + (L[a].updated || 0)) ? 1 : -1 })[0];
    var box = $("hLast");
    if (last && !(S.snaps.length && !S.final && !S.example)) { var g = L[last], us = g.us || 0, th = g.them || 0, wl = us > th ? "W" : us < th ? "L" : "T";
      box.innerHTML = "<div class='hl-t'><div class='hl-k'>Last game</div><div class='hl-s'>" + wl + " " + us + "–" + th + " vs " + esc(g.opp || "Opponent") + "</div><div class='h-sub'>" + esc(g.date || "") + " · " + g.plays + " plays</div></div>" +
        "<a class='h-btn pri' href='impact.html?game=" + encodeURIComponent(last) + "'>How did we do?</a><a class='h-btn' href='stats.html'>Season stats</a>";
      box.hidden = false } else box.hidden = true;
    // the tile that fits today, matching the door logic
    var on = document.querySelector(".h-door.now"), which = on ? on.dataset.door : "";
    document.querySelectorAll(".h-tile[data-sec]").forEach(function (b) { b.classList.toggle("now", b.dataset.sec === which) });
    var st = document.querySelector(".h-tile[data-sec=season]"), due = $("bkBar") && !$("bkBar").hidden;
    if (st) { var dot = st.querySelector(".ht-dot"); if (due && !dot) { dot = document.createElement("i"); dot.className = "ht-dot"; dot.title = "Backup due"; st.appendChild(dot) } else if (!due && dot) dot.remove() }
  }
  function homeSec(k, push) {
    var v = $("v-home");
    if (!k || !SEC[k]) { v.classList.remove("insec"); v.removeAttribute("data-sec"); if (push !== false && /^#sec=/.test(location.hash)) try { history.replaceState(null, "", location.pathname + location.search) } catch (e) {} return }
    v.classList.add("insec"); v.setAttribute("data-sec", k); $("hSecT").textContent = SEC[k][0]; $("hSecS").textContent = SEC[k][1];
    if (k === "season") $("hGames").classList.add("open");
    if (push !== false) try { history.pushState({ sec: k }, "", location.pathname + location.search + "#sec=" + k) } catch (e) {}
    window.scrollTo(0, 0); if (window.SolTour) SolTour.page("home-" + k);
  }
  document.querySelectorAll(".h-tile[data-sec]").forEach(function (b) { b.addEventListener("click", function () { homeSec(b.dataset.sec) }) });
  $("hSecBack").addEventListener("click", function () { if (history.state && history.state.sec) history.back(); else homeSec(null) });
  window.addEventListener("popstate", function () { var m = /^#sec=([a-z]+)$/.exec(location.hash); homeSec(m ? m[1] : null, false) });
  $("t-home").addEventListener("click", function () { if ($("v-home").classList.contains("insec")) homeSec(null) });
  setTimeout(function () { var m = /^#sec=([a-z]+)$/.exec(location.hash); if (m) homeSec(m[1], false) }, 0);
  function renderHome(note) {
    var L = HOME.list || {}, box = $("homeList"), weeks = WK.list || [], mine = SY.cfg && !S.example ? SY.cfg.code : null, adm = typeof LOCK !== "undefined" && LOCK.admin;
    var nGames = Object.keys(L).filter(function (k) { return !(L[k] || {}).unfiled }).length;
    $("homeState").textContent = note || (nGames + (nGames === 1 ? " game" : " games")); homeDoor(); homeTop(); if (typeof roleAsk === "function") roleAsk();
    if ($("wkBar")) $("wkBar").hidden = true; if ($("hsBox")) $("hsBox").hidden = true;
    var row = function (k, g, opts) {
      opts = opts || {}; var st = gameStatus(g, k), isMine = k === mine, upd = g.updated ? new Date(g.updated) : null;
      var h = "<div class='frow'><div class='ft'><b>" + esc(opts.title || ("vs " + (g.opp || "Opponent"))) + "</b>" + (g.gc ? "<span class='gcode'>" + esc(g.gc) + "</span>" : "") + "<span class='hst " + st[0] + "'>" + esc(st[1]) + "</span>" +
        "<div class='fm'>" + esc(g.date || "") + (g.plays ? " · " + (g.us || 0) + "–" + (g.them || 0) + " · " + g.plays + " plays" : " · no plays yet") + (upd ? " · updated " + upd.toLocaleString([], { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }) : "") + "</div></div>";
      h += isMine ? "<button class='h-btn pri' data-act='cont'>Continue</button>" : "<button class='h-btn" + (HOME.arm === k ? " pri" : "") + "' data-act='join' data-k='" + esc(k) + "'>" + (HOME.arm === k ? "Tap again to switch this device" : "Join") + "</button>";
      if (g.plays) h += "<a class='h-btn' href='impact.html?game=" + encodeURIComponent(k) + "'>Postgame</a>";
      if (adm && opts.admin) {
        if (opts.admin.real) h += "<button class='h-btn' data-act='real' data-k='" + esc(k) + "'>Make this the real game</button>";
        if (opts.admin.unfile) h += "<button class='h-btn' data-act='unfile' data-k='" + esc(k) + "'>Move to Unfiled</button>";
        if (opts.admin.move && weeks.length) h += "<select data-move='" + esc(k) + "'><option value=''>Move to week…</option>" + weeks.map(function (w, i) { return "<option value='" + w.date + "'>Wk " + (i + 1) + " · " + esc(wkNice(w)) + "</option>" }).join("") + "</select>";
        if (opts.admin.del) h += "<button class='h-btn' data-act='del' data-k='" + esc(k) + "'>" + (HOME.delArm === k ? "Tap again to remove" : "Remove") + "</button>";
      }
      if (HOME.open === k) h += "<div class='hcode' style='flex-basis:100%'><input type='text' id='hcIn' autocomplete='off' autocapitalize='characters' placeholder='Game code' aria-label='Game code'><button class='h-btn pri' id='hcGo'>Open game</button><span class='note' id='hcMsg' style='margin:0'></span></div>";
      return h + "</div>";
    };
    var fold = function (id, cls, open, summ, body) {
      var o = FOLD_OPEN[id] != null ? FOLD_OPEN[id] : open;
      return "<details class='fold " + cls + "' data-f='" + esc(id) + "'" + (o ? " open" : "") + "><summary>" + summ + "</summary><div class='fbody'>" + body + "</div></details>";
    };
    var h = "", used = {}, nx = wkNext(weeks), curD = WK.cur ? WK.cur.date : (nx ? nx.date : null);
    weeks.forEach(function (w, i) {
      var ks = weekKeys(L, w.date), r = realOf(L, w.date), g = r ? L[r] : null, body = "";
      ks.forEach(function (k) { used[k] = 1 });
      var tag = g ? gameStatus(g, r) : null, pill = g ? "<span class='hst " + tag[0] + "'>" + esc(g.final || g.plays ? tag[1] + (g.plays ? " " + (g.us || 0) + "–" + (g.them || 0) : "") : tag[1]) + "</span>" : (w.date >= today() ? "<span class='hst sched'>Not set up</span>" : "");
      if (g) body += row(r, g, { title: "Game · " + (w.ha === "A" ? "at " : "vs ") + w.opp, admin: { unfile: ks.length > 1, del: ks.length > 1 } });
      else if (!ks.length) body += "<div class='frow'><div class='ft'><b>No game set up yet</b><div class='fm'>One tap creates this week's real game and its game code. Every device joins that one game.</div></div><button class='h-btn pri' data-act='setup' data-d='" + w.date + "'>Set up game</button></div>";
      var others = ks.filter(function (k) { return k !== r });
      if (others.length) {
        body += "<div class='fnote'>" + (g ? others.length + " other game" + (others.length === 1 ? " is" : "s are") + " filed under this week." : ks.length + " games are filed under this week.") + (adm ? (g ? " Move the extras to Unfiled so they don't count." : " Pick the real game; the others go to Unfiled.") : " Your admin can pick the real one.") + "</div>";
        others.forEach(function (k) { body += row(k, L[k], { admin: { real: true, unfile: true, del: true } }) });
      }
      var isCur = (mine && L[mine] && L[mine].date === w.date && !L[mine].unfiled) || (!mine && w.date === curD);
      h += fold("wk:" + w.date, isCur ? "cur" : "", isCur || w.date === curD, "Wk " + (i + 1) + " · " + esc(wkNice(w)) + pill + (g && g.gc ? "<span class='gcode'>" + esc(g.gc) + "</span>" : ""), body);
    });
    // practice
    var pBody = isPractice() ? "<div class='frow'><div class='ft'><b>Practice game</b><div class='fm'>This device is in Practice. Charting here never shows up in Stats, Impact or the season.</div></div><button class='h-btn pri' data-act='cont'>Continue</button><button class='h-btn' data-act='preset'>" + (HOME.resetArm ? "Tap again to wipe it" : "Reset practice") + "</button></div>"
      : "<div class='frow'><div class='ft'><b>Practice game</b><div class='fm'>Try new features or train a charter. Every device that opens Practice shares it, so you can test live sync too. Nothing here counts.</div></div><button class='h-btn" + (HOME.arm === PRACTICE ? " pri" : "") + "' data-act='practice'>" + (HOME.arm === PRACTICE ? "Tap again to switch this device" : "Open practice") + "</button></div>";
    h += fold("practice", "prac", isPractice(), "Practice <small>sandbox · nothing here counts</small>", pBody);
    // unfiled
    var un = Object.keys(L).filter(function (k) { return !used[k] }).sort(function (a, b) { return ((L[b] || {}).updated || 0) - ((L[a] || {}).updated || 0) });
    if (un.length) h += fold("unfiled", "unf", !weeks.length || (mine && un.indexOf(mine) >= 0), "Unfiled <small>" + un.length + " game" + (un.length === 1 ? "" : "s") + " · never counted in Stats or Impact</small>", (adm ? "" : "<div class='fnote'>Old, test and duplicate games. Your admin can move them into a week or remove them.</div>") + un.map(function (k) { return row(k, L[k], { admin: { move: true, del: true } }) }).join(""));
    if (!weeks.length) h = "<div class='fnote'>Add your season schedule (Season schedule above) and each week gets its own folder with one real game.</div>" + h;
    box.innerHTML = h;
    box.querySelectorAll("details.fold").forEach(function (d) { d.addEventListener("toggle", function () { FOLD_OPEN[d.dataset.f] = d.open }) });
    box.querySelectorAll("[data-move]").forEach(function (sel) { sel.addEventListener("change", function () { if (sel.value) homeMove(sel.dataset.move, sel.value) }) });
    box.querySelectorAll("[data-act]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); homeAct(b.dataset.act, b.dataset.k, b.dataset.d) }) });
    if (HOME.open && $("hcGo")) {
      var k0 = HOME.open, g0 = L[k0] || {};
      var go = function () { if (lockOf($("hcIn").value) !== g0.lock) { $("hcMsg").textContent = "That code doesn't match this game."; $("hcIn").select(); return } openFromHome(k0, g0) };
      $("hcGo").addEventListener("click", go); $("hcIn").focus(); $("hcIn").addEventListener("keydown", function (e) { if (e.key === "Enter") go() });
    }
  }
  function homeAct(act, k, d) {
    var L = HOME.list || {};
    if (act === "cont") { document.getElementById("t-chart").click(); return }
    if (act === "join") {
      var g = L[k] || {};
      if (HOME.arm !== k) { HOME.arm = k; HOME.open = null; renderHome(); setTimeout(function () { if (HOME.arm === k) { HOME.arm = null; renderHome() } }, 5000); return }
      HOME.arm = null;
      if (g.lock && !g.gc) { HOME.open = k; renderHome(); return } // older games: type the code once
      openFromHome(k, g); return;
    }
    if (act === "setup") { setupWeek(d); return }
    if (act === "practice") { if (HOME.arm !== PRACTICE) { HOME.arm = PRACTICE; renderHome(); return } HOME.arm = null; openPractice(); return }
    if (act === "preset") { if (!HOME.resetArm) { HOME.resetArm = true; renderHome(); setTimeout(function () { HOME.resetArm = false; renderHome() }, 4000); return } HOME.resetArm = false; resetPractice(); return }
    if (act === "real") {
      var g2 = L[k] || {}, gc2 = g2.gc || makeGC(g2.opp, g2.date), ops = [listPatch(k, { real: 1, unfiled: null, gc: gc2, lock: lockOf(gc2) })];
      if (SY.cfg && SY.cfg.code === k && !S.gc) { S.gc = gc2; S.lock = lockOf(gc2); save(); renderAll() }
      weekKeys(L, g2.date).forEach(function (o) { if (o !== k) ops.push(listPatch(o, { real: null, unfiled: 1 })) });
      Promise.all(ops).then(function () { toast("That's the real game now. The others moved to Unfiled."); loadHome() }, function () { toast("Couldn't save. Check the connection.") }); return;
    }
    if (act === "unfile") { listPatch(k, { real: null, unfiled: 1 }).then(function () { toast("Moved to Unfiled"); loadHome() }, function () { toast("Couldn't save. Check the connection.") }); return }
    if (act === "del") {
      if (HOME.delArm !== k) { HOME.delArm = k; renderHome(); return } HOME.delArm = null;
      fetch(homeListUrl(k), { method: "DELETE" }).then(function () { toast("Removed from the list. The plays are still saved online."); loadHome() }, function () { toast("Couldn't reach the database") });
    }
  }
  function homeMove(k, date) {
    var L = HOME.list || {}, w = (WK.list || []).filter(function (x) { return x.date === date })[0]; if (!w) return;
    var hasReal = weekKeys(L, date).some(function (o) { return L[o].real });
    listPatch(k, { date: date, opp: w.opp, unfiled: null, real: hasReal ? null : 1 }).then(function () { toast("Moved to " + wkLab(date) + (hasReal ? " (the week already has a real game)" : " as the real game")); loadHome() }, function () { toast("Couldn't save. Check the connection.") });
  }
  function setupWeek(date) {
    var w = (WK.list || []).filter(function (x) { return x.date === date })[0]; if (!w) return;
    if (!seasonKey(false)) { toast("Open your staff link once on this device first."); return }
    fetch(homeListUrl()).then(function (r) { if (!r.ok) throw 0; return r.json() }).then(function (l) {
      HOME.list = l || {}; var r0 = realOf(HOME.list, date);
      if (r0) { toast("This week already has a game. Tap Join."); renderHome(); return }
      var gc = makeGC(w.opp, date), k = newCode(), e = { opp: w.opp, date: date, ha: w.ha || null, us: 0, them: 0, plays: 0, updated: Date.now(), gc: gc, lock: lockOf(gc), real: 1 };
      return fetch(homeListUrl(k), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(e) }).then(function (r) { if (!r.ok) throw 0; HOME.list[k] = e; openFromHome(k, e); toast(wkLab(date) + " game is set up · game code " + gc) });
    }).catch(function () { toast("Couldn't reach the database. Check the connection.") });
  }
  function practiceFresh() {
    var k = keepSettings(); S = fresh(); Object.assign(S, k); S.example = false; S.autoOpp = false; S.opp = "Practice"; S.gameDate = today(); S.gc = "PRACTICE";
    SY.last = { snaps: {}, meta: "" }; SY.mirror = {}; save(); renderAll();
  }
  function openPractice() {
    var url = homeDb(), k2 = keepSettings(); S = fresh(); Object.assign(S, k2); S.example = false; S.autoOpp = false; S.opp = "Practice"; S.gameDate = today(); S.gc = "PRACTICE"; lastIdx = null; HOME.open = null;
    try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {}
    $("syncUrl").value = url; $("syncCode").value = PRACTICE;
    connectSync({ url: url, code: PRACTICE }, false);
    document.getElementById("t-chart").click();
  }
  // what the guided tours need from the app: is a real game going, the practice game, and the chart
  window.__solTourHooks = { live: function () { return !!(S.snaps && S.snaps.length && !S.final && !S.example && !isPractice()) }, isPractice: function () { return isPractice() }, practice: function () { openPractice() }, chart: function () { roleSet("chart"); $("t-chart").click() } };
  function resetPractice() {
    if (!isPractice()) return;
    fetch(gameUrl(""), { method: "DELETE" }).then(function () { practiceFresh(); toast("Practice wiped clean") }, function () { toast("Couldn't reach the database") });
  }
  function practiceApply() {
    var on = isPractice(), b = $("pracBar");
    if (on && !b) {
      b = document.createElement("div"); b.id = "pracBar"; b.className = "pracbar";
      b.innerHTML = "<span>PRACTICE · nothing here counts</span><button type='button' id='pracReset'>Reset practice</button><button type='button' id='pracHome'>Back to Home</button>";
      document.body.insertBefore(b, document.body.firstChild);
      var arm = false;
      $("pracReset").addEventListener("click", function () { if (!arm) { arm = true; this.textContent = "Tap again to wipe it"; var me = this; setTimeout(function () { arm = false; me.textContent = "Reset practice" }, 4000); return } arm = false; this.textContent = "Reset practice"; resetPractice() });
      $("pracHome").addEventListener("click", function () { document.getElementById("t-home").click(); window.scrollTo(0, 0) });
    }
    if (b) b.hidden = !on;
    var p = $("pGame");
    if (p) {
      if (!SY.cfg || S.example) { p.hidden = true }
      else { p.hidden = false; p.classList.toggle("prac", on); p.textContent = on ? "PRACTICE" : ((wkLab(S.gameDate) || "Game") + (S.gc ? " · " + S.gc : "")) }
    }
  }
  // re-send every play, the score and the list entry from this device (for nights with no signal)
  function sendOnline() {
    if (!SY.cfg) { toast("This device isn't in a game yet. Join or set up a game on Home first."); return }
    if (isPractice()) { toast("Practice doesn't go online as a real game."); return }
    SY.last = { snaps: {}, meta: "" }; SY.dirty = true; schedulePush();
    var t0 = Date.now(), n = S.snaps.length; toast("Sending " + n + " snaps…");
    (function wait() {
      if ((SY.dirty || SY.pushing) && Date.now() - t0 < 30000) { setTimeout(wait, 400); return }
      if (SY.dirty || SY.pushing) { toast("Still sending. Keep this page open; it finishes when the signal comes back."); return }
      lastIdx = null; updateIndex(); toast("Sent " + n + " snaps online · it'll show in Stats and Impact");
      setTimeout(function () { if (!$("v-home").hidden) loadHome() }, 1500);
    })();
  }
  function openFromHome(k, g) {
    var url = homeDb(), k2 = keepSettings(); S = fresh(); Object.assign(S, k2); S.example = false; S.autoOpp = false; S.opp = g.opp || "Opponent"; S.gameDate = g.date || today(); S.lock = g.lock || null; S.gc = g.gc || null; lastIdx = null; HOME.open = null; HOME.arm = null;
    try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {}
    $("syncUrl").value = url; $("syncCode").value = k;
    connectSync({ url: url, code: k }, false);
    document.getElementById("t-chart").click(); toast("Opening vs " + (g.opp || "game") + "…");
  }
  function scheduleGame() {
    var opp = $("hsOpp").value.trim(), code = $("hsCode").value.trim(), date = $("hsDate").value || today();
    if (!opp) { toast("Type the opponent"); $("hsOpp").focus(); return }
    if (code.length < 4) { toast("Make the game code at least 4 letters or numbers"); $("hsCode").focus(); return }
    seasonKey(true);
    var k = newCode(), e = { opp: opp, date: date, us: 0, them: 0, plays: 0, updated: Date.now(), lock: lockOf(code) };
    fetch(homeListUrl(k), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(e) }).then(function (r) { if (!r.ok) throw 0; $("hsOpp").value = ""; $("hsCode").value = ""; toast("Scheduled vs " + opp + ". Game code: " + code.toUpperCase()); $("hsBox").hidden = true; loadHome() }, function () { toast("Couldn't reach the database. Check the connection.") });
  }
  function keepSettings() { return { lists: S.lists, start: S.start, dmode: S.dmode, fast: S.fast, autoAdv: S.autoAdv, inMode: S.inMode, sheet: S.sheet, sheetGrid: S.sheetGrid, sheetPrev: S.sheetPrev, sheetPrevGrid: S.sheetPrevGrid } }
  function openGame(code) {
    if (!SY.cfg || code === SY.cfg.code) return;
    // other games open through Home with their game code
    HOME.open = code; document.getElementById("t-home").click(); return;
    var k = keepSettings(); S = fresh(); Object.assign(S, k); S.example = false; S.gameDate = null; lastIdx = null;
    $("syncCode").value = code; connectSync({ url: SY.cfg.url, code: code }, false);
    document.getElementById("t-chart").click(); toast("Opening game…");
  }
  function startGame() {
    if (!SY.cfg && ONLINE) SY.cfg = { url: SOL_DB, code: "" };
    if (!SY.cfg) { toast("Turn on Live sync first: This week → Live sync"); solJump("sync"); return }
    var opp = $("ngOpp").value.trim(); if (!opp) { toast("Type the opponent's name"); $("ngOpp").focus(); return }
    var gcode = $("ngCode").value.trim(); if (gcode.length < 4) { toast("Set a game code (4+ letters or numbers) so staff can open this game"); $("ngCode").focus(); return }
    updateIndex();
    var k = keepSettings(), code = newCode(); S = fresh(); Object.assign(S, k); S.example = false; S.autoOpp = false; S.opp = opp; S.gameDate = $("ngDate").value || today(); S.pre = ""; seasonKey(true); S.lock = lockOf(gcode); $("ngCode").value = ""; lastIdx = null;
    try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {}
    $("syncCode").value = code; $("ngOpp").value = "";
    connectSync({ url: SY.cfg.url, code: code }, true);
    renderAll(); setTimeout(loadGames, 1200);
    toast("New game vs " + opp + " started · copy the share link for your staff");
  }

  function load() { try { var r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null } catch (e) { return null } }
  function save() { ensureIdsSafe(); try { preKickGrab() } catch (e) {} if (typeof filmCheck === "function") filmCheck(); try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem("cardinals-last-used" + NS, String(Date.now())) } catch (e) {} if (typeof schedulePush === "function") schedulePush() }
  if (window.SOL_TEST) window.__sol = { get S() { return S }, save: save }; // test hook only, off in real use
  // lock the pregame predictions at the first snap so the postgame grade checks what was really predicted
  var PK_BUSY = false, PK_NONE = null;
  function preKickGrab() {
    if (PK_BUSY || S.preKick || PK_NONE === S.gameDate || !S.snaps.length || !ONLINE || !SY.cfg || isPractice() || S.example || !S.gameDate || LOCK.on || typeof solSchoolBase !== "function" || !solSchoolBase()) return;
    PK_BUSY = true; var base = solSchoolBase() + "/weeks/" + S.gameDate, get = function (p) { return fetch(base + p + ".json" + solAuthQ()).then(function (r) { return r.ok ? r.json() : null }, function () { return null }) };
    Promise.all([get("/pred"), get("/sim/tend/pts/mid"), get("/sim/them/pts/mid"), get("/sim/pred")]).then(function (R) {
      var pk = { at: Date.now() }, pr = R[3] && R[3].us != null ? R[3] : R[0], sU = R[1], sT = R[2];
      if (pr && pr.us != null) pk.sc = { us: Math.round(+pr.us), them: Math.round(+pr.them) };
      if (sU != null) pk.sim = { us: Math.round(+sU), them: sT != null ? Math.round(+sT) : null };
      if (pk.sim) { var bu = Math.round(pk.sc ? (+sU + +pr.us) / 2 : +sU), bt = pk.sc && sT != null ? Math.round((+sT + +pr.them) / 2) : pk.sc ? pk.sc.them : pk.sim.them; pk.bl = { us: bu, them: bt } }
      if (!S.preKick && (pk.sc || pk.sim)) { S.preKick = pk; save() } else if (!pk.sc && !pk.sim) PK_NONE = S.gameDate; // nothing saved this week: don't ask again on every play
    }).then(function () { PK_BUSY = false }, function () { PK_BUSY = false });
  }
  function ensureIdsSafe() { if (typeof ensureIds === "function" && S && S.snaps) ensureIds() }
  function $(id) { return document.getElementById(id) }
  function list(k) { if (S.lists[k] == null) S.lists[k] = DEF_LISTS[k]; return S.lists[k].split(",").map(function (s) { return s.trim() }).filter(Boolean) }
  function toast(t) { var el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true }, 1600) }
  // after a play is logged: the toast carries a big Undo for 6 seconds, so a mis-tap under pressure is one tap to fix
  function toastUndo(t, n) {
    var el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t);
    if (!LOCK.on) { var b = document.createElement("button"); b.type = "button"; b.className = "toastundo"; b.textContent = "Undo";
      b.addEventListener("click", function () { var last = S.snaps[S.snaps.length - 1]; el.hidden = true; if (last && last.n === n) undo() }); el.appendChild(b) }
    toast.t = setTimeout(function () { el.hidden = true }, 6000);
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) }

  // field: Hudl YARD LN (neg own, pos opp) <-> yards from own goal
  function toY(yl) { yl = +yl; return yl < 0 ? -yl : (yl === 50 ? 50 : 100 - yl) }
  function toYL(y) { return y < 50 ? -y : (y === 50 ? 50 : 100 - y) }
  function ballText(yl) { yl = +yl; return yl === 50 ? "50" : (yl < 0 ? "Own " + (-yl) : "Opp " + yl) }
  function ddText(c) { if (c.dn === 0) return "P&10"; var o = ["", "1st", "2nd", "3rd", "4th"][c.dn]; var g = toY(c.yl) + c.dist >= 100 ? "G" : c.dist; return o + " & " + g }
  function fourthNum(yl) { var y = toY(yl); if (y <= 10) return "Go if 3"; if (y <= 59) return "Go if 4"; if (y <= 64) return "Go if 7"; if (y <= 89) return "Go: any ≤10"; return "Always go" }

  // ---------- chips ----------
  function chipRow(el, items, key, opts) {
    opts = opts || {};
    el.innerHTML = "";
    items.forEach(function (v) {
      var b = document.createElement("button");
      b.className = "chip" + (opts.neg && NEG[v] ? " res-neg" : "");
      b.textContent = opts.label ? opts.label(v) : v;
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { opts.onPick ? opts.onPick(v) : (pick[key] = pick[key] === v ? null : v); renderChips() });
      b.dataset.v = v; b.dataset.k = key; if (opts.type) b.dataset.t = opts.type;
      el.appendChild(b);
    });
  }
  function buildChips() {
    chipRow($("cForm"), list("form"), "form");
    ["run", "pass", "rpo"].forEach(function (t) {
      chipRow($("c" + t[0].toUpperCase() + t.slice(1)), list(t), "call", { type: t, onPick: function (v) { if (pick.call === v && pick.callType === t) { pick.call = null; pick.callType = null } else { pick.call = v; pick.callType = t } } });
    });
    chipRow($("cMotion"), ["NONE"].concat(list("motion")), "motion", { onPick: function (v) { pick.motion = v === "NONE" ? null : (pick.motion === v ? null : v); pick.mull = false } });
    chipRow($("cRpoTag"), ["NONE"].concat(list("rpo")), "rpotag", { onPick: function (v) { pick.rpo = v === "NONE" ? null : (pick.rpo === v ? null : v); pick.mull = false } });
    document.querySelectorAll("#cMotion .chip").forEach(function (b) { b.classList.add("mot") });
    document.querySelectorAll("#cRpoTag .chip").forEach(function (b) { b.classList.add("rpot") });
    chipRow($("cShell"), ["1-HIGH", "2-HIGH", "ZERO"], "shell");
    chipRow($("cBox"), ["5", "6", "7", "8"], "box", { label: function (v) { return v + " in box" } });
    chipRow($("cPress"), ["No", "Yes"], "blitz", { onPick: function (v) { pick.blitz = v } });
    chipRow($("cFront"), list("front"), "front");
    chipRow($("cCov"), list("cov"), "cov", { label: function (v) { return /^\d$/.test(v) ? "Cov " + v : v } });
    chipRow($("cBlitz"), ["No"].concat(list("blitz")), "blitz", { onPick: function (v) { pick.blitz = v } });
    chipRow($("cRes"), resList().concat(["TD"]), "res", { neg: true, onPick: function (v) {
      if (v === "TD") pick.td = !pick.td; else pick.res = pick.res === v ? null : v;
      if (v === "Incomplete" || v === "Interception") $("gain").value = 0;
      var role = playerRole(pick.res);
      if (role === "carrier") pick.pl = pick.lastRb || pick.pl;
      else if (role === "target") { if (playerRole(pick.res) !== "target" || !pick.pl) pick.pl = null }
      else pick.pl = null;
      if (v === "Penalty" && pick.res === "Penalty") { pick.res = null; openPen() }
      if (S.fast !== false && pick.res === v && (v === "Scramble" || v === "Sack" || (playerRole(v) && !roster().some(function (x) { return x.pos !== "QB" })))) { setTimeout(logSnap, 0) }
    } });

    renderChips();
  }
  function formOf(sec, t) {
    if (sec.kind === "form" && sec.form) return sec.form;
    var u = t.replace(/^\(FIB\)\s*/, "");
    for (var i = 0; i < FORMS_KNOWN.length; i++) if (u.indexOf(FORMS_KNOWN[i] + " ") === 0) return FORMS_KNOWN[i] === "HEAVY AGGIE" ? "AGGIE" : FORMS_KNOWN[i];
    return null;
  }
  function usedCount(t, f) { return S.snaps.filter(function (x) { return x.call === t && x.res !== "Penalty" && !x.vic && (!f || x.form === f) }).length }
  function sitKeys(c) {
    var y = toY(c.yl), k = [];
    if (y >= 94) k.push("TZ");
    if (c.dn === 4) k.push("4TH");
    if (c.dn === 3) {
      k.push(c.dist >= 11 ? "3L11" : c.dist >= 7 ? "3L7" : c.dist >= 4 ? "3M" : "3S");
      var go = y >= 65 || (y >= 60 && c.dist <= 7);
      if (c.dist >= 4 && c.dist <= 9 && go) k.push("3FD");
    }
    if (c.dn === 2 && c.dist >= 8) k.push("2L");
    if (y >= 75 && y <= 84) k.push("RZ");
    if (y >= 85 && y <= 94) k.push("SZ");
    if (y <= 10) k.push("CO");
    return k;
  }
  function sheetChip(si, pi, extraCls) {
    var sec = SHEET[si], pl = sec.plays[pi], b = document.createElement("button");
    var n = usedCount(pl.t, formOf(sec, pl.t));
    b.className = "chip cs cs-" + pl.c + (extraCls || "");
    b.innerHTML = (pl.d ? "<span class='d'>" + esc(pl.d) + "</span>" : "") + esc(pl.t) + (n ? "<span class='n'>×" + n + "</span>" : "");
    b.dataset.k = "sheet"; b.dataset.v = pl.t; b.dataset.si = si;
    b.addEventListener("click", function () {
      pick.mull = false;
      if (pick.call === pl.t) { pick.call = null; pick.callType = null } else {
        pick.call = pl.t; pick.callType = "sheet"; var f = formOf(sec, pl.t); if (f) pick.form = f;
      }
      renderChips();
    });
    return b;
  }
  // one-tap calls: "2*3 POWER (DIP / TRIG)" in SLOT → SLOT DIP 2 POWER, SLOT TRIG 2 POWER … each sets formation + motion + play + RPO
  var OT_MOD = ["DIP", "TRIG", "FIB"];
  function otVariants(sec, pl) {
    var base = sec.form || formOf(sec, pl.t) || "", up = function (x) { return String(x || "").toUpperCase().trim() };
    var forms = list("form").map(up), mots = list("motion").map(up), rpos = list("rpo").map(up);
    var isForm = function (w) { return OT_MOD.indexOf(w) >= 0 || forms.indexOf(w) >= 0 || (base && forms.indexOf(base + " " + w) >= 0) };
    var fmods = [[]], motion = null, rpo = null, keep = [];
    var call = pl.t.replace(/\(([^)]*)\)/g, function (m, inner) {
      var alts = inner.split(/\s*\/\s*/).map(up).filter(Boolean);
      if (alts.length && alts.every(function (a) { return a.split(" ").every(isForm) })) { fmods = [].concat.apply([], fmods.map(function (f) { return alts.map(function (a) { return f.concat([a]) }) })); return " " }
      if (alts.length === 1 && mots.indexOf(alts[0]) >= 0) { motion = alts[0]; return " " }
      if (alts.length === 1 && rpos.indexOf(alts[0]) >= 0) { rpo = alts[0]; return " " }
      return m;
    }).replace(/\s+/g, " ").trim();
    var lead = call.match(/^(\S+)/); if (lead && !base && forms.indexOf(lead[1]) >= 0) { base = lead[1]; call = call.slice(lead[1].length).trim() }
    return fmods.map(function (fm) {
      var form = [base].concat(fm).filter(Boolean).join(" ").replace(/\s+/g, " ").trim() || null, cl = call;
      if (form && cl.indexOf(form + " ") === 0) cl = cl.slice(form.length + 1);
      return { form: form, call: cl, motion: motion, rpo: rpo, c: pl.c, d: pl.d, label: (form ? form + " " : "") + cl + (motion ? " · " + motion : "") + (rpo ? " · " + rpo : "") };
    });
  }
  function otChip(v) {
    var b = document.createElement("button"), n = usedCount(v.call, v.form);
    b.className = "chip cs cs-" + v.c;
    b.innerHTML = (v.d ? "<span class='d'>" + esc(v.d) + "</span>" : "") + esc(v.label) + (n ? "<span class='n'>×" + n + "</span>" : "");
    b.dataset.k = "ot"; b.dataset.v = v.label;
    b.setAttribute("aria-pressed", pick.call === v.call && pick.form === v.form && (pick.motion || null) === v.motion && (pick.rpo || null) === v.rpo ? "true" : "false");
    b.addEventListener("click", function () {
      pick.mull = false;
      if (b.getAttribute("aria-pressed") === "true") { pick.call = null; pick.callType = null; pick.motion = null; pick.rpo = null }
      else { pick.form = v.form || pick.form; pick.call = v.call; pick.callType = "sheet"; pick.motion = v.motion; pick.rpo = v.rpo }
      renderChips();
    });
    return b;
  }
  function addPlayChips(pr, si, pi, q) {
    if (true) { pr.appendChild(sheetChip(si, pi)); return 1 }
    var n = 0; otVariants(SHEET[si], SHEET[si].plays[pi]).forEach(function (v) {
      if (q) { var words = v.label.split(/[\s·/]+/); if (!q.split(/\s+/).every(function (t) { return words.some(function (w) { return w.indexOf(t) === 0 }) || v.label.indexOf(t) >= 0 })) return }
      if (pr.querySelector('[data-k="ot"][data-v="' + v.label.replace(/"/g, '\\"') + '"]')) return;
      pr.appendChild(otChip(v)); n++;
    });
    return n;
  }
  // ---------- NEXT CALL: top 3 calls from this week's call sheet for the exact situation, with reasons ----------
  var NC = { key: null, list: [], look: null, why: false, season: [], seasonAt: 0 };
  function ncPref(k, d) { try { var v = localStorage.getItem("solutions-nc-" + k + NS); return v == null ? d : v } catch (e) { return d } }
  function ncSet(k, v) { try { localStorage.setItem("solutions-nc-" + k + NS, v) } catch (e) {} }
  // every other game this season (offense snaps), so suggestions use the whole year, not just tonight
  function ncLoadSeason() {
    if (!ONLINE || !SY || !SY.cfg || S.example) return;
    if (Date.now() - NC.seasonAt < 10 * 60e3) return; NC.seasonAt = Date.now();
    var L = (typeof HOME !== "undefined" && HOME.list) || gamesCache() || {}, codes = Object.keys(L).filter(function (k) { return k !== SY.cfg.code && (L[k] || {}).plays });
    var out = [], left = codes.length; if (!left) return;
    codes.slice(0, 20).forEach(function (code) {
      var ck = "solutions-ncg2-" + code + NS, c = null; try { c = JSON.parse(localStorage.getItem(ck) || "null") } catch (e) {}
      var live = (L[code] || {}).updated && Date.now() - L[code].updated < 6 * 3600e3;
      var done = function (arr) { (arr || []).forEach(function (x) { x._past = 1; out.push(x) }); if (--left <= 0 || out.length) { NC.season = out; NC.key = null; try { renderNC() } catch (e) {} } };
      if (c && !live) { done(c); return }
      fetch(dbBase() + "/games/" + encodeURIComponent(code) + "/snaps.json" + solAuthQ()).then(function (r) { return r.ok ? r.json() : null }).then(function (d) {
        var arr = d ? Object.keys(d).map(function (k) { return d[k] }).filter(function (x) { return x && x.call && x.callType !== "freeze" && x.kind !== "try" && x.res !== "Penalty" && !x.vic && x.gain != null }).map(function (x) { return { form: x.form, call: x.call, dn: x.dn, dist: x.dist, yl: x.yl, gain: x.gain, td: x.td, res: x.res, pt: x.pt, shell: x.shell, box: x.box, blitz: x.blitz, series: x.series, game: code, cov: x.cov } }) : [];
        try { localStorage.setItem(ck, JSON.stringify(arr)) } catch (e) {} done(arr);
      }, function () { done([]) });
    });
  }
  function ncSit(c) { var d = DD_SITS.filter(function (r) { return r[1](c) })[0]; return d ? d[0] : null }
  // their expected look here: the scout plus tonight (tonight counts more as the game goes)
  function ncLook(c) {
    var lab = ncSit(c), sc = lab && SCOUT.sits ? SCOUT.sits[lab] : null, sh = lab && SCOUT_SHELL.sits ? SCOUT_SHELL.sits[lab] : null;
    var band = function (s) { return s.dn === c.dn && (c.dn === 0 || Math.abs((s.dist || 10) - c.dist) <= (c.dist <= 3 ? 1 : c.dist <= 6 ? 2 : 4)) };
    var T = S.snaps.filter(function (s) { return s.kind !== "try" && s.res !== "Penalty" && !s.vic && band(s) });
    var shellN = {}, tn = 0, bl = 0, bn = 0, box = {};
    T.forEach(function (s) { if (s.shell) { shellN[s.shell] = (shellN[s.shell] || 0) + 2; tn += 2 } if (s.blitz) { bn++; if (s.blitz !== "No") bl++ } if (s.box) box[s.box] = (box[s.box] || 0) + 1 });
    if (sh) { shellN[sh[0]] = (shellN[sh[0]] || 0) + sh[1]; tn += sh[2] }
    var top = Object.keys(shellN).sort(function (a, b) { return shellN[b] - shellN[a] })[0] || null;
    if (sc) { bl += sc.bl || 0; bn += sc.n || 0 }
    var bx = Object.keys(box).sort(function (a, b) { return box[b] - box[a] })[0] || null;
    return { lab: lab, shell: top, shellP: top && tn ? Math.round(100 * shellN[top] / tn) : null, blitz: bn ? bl / bn : null, bl: bl, bn: bn, cov: sc && sc.cov ? sc.cov[0] : null, box: bx, tonight: T.length };
  }
  function ncCands(c) {
    var keys = sitKeys(c), out = [], seen = {}, hidden = String(ncPref("hide", "")).toUpperCase().split(",").map(function (x) { return x.trim() }).filter(Boolean);
    var add = function (form, call, sitBox, motion, rpo) { if (!call) return; var k = (form || "") + "|" + call + "|" + (motion || "") + "|" + (rpo || ""); if (seen[k]) { if (sitBox) seen[k].sit = sitBox; return } if (hidden.some(function (h) { return call.toUpperCase().indexOf(h) >= 0 })) return; seen[k] = { form: form || null, call: call, motion: motion || null, rpo: rpo || null, sit: sitBox || null }; out.push(seen[k]) };
    SHEET.forEach(function (sec) {
      var sitHit = sec.kind === "sit" && keys.indexOf(sec.key) >= 0 ? sec.name : null;
      if (sec.kind === "sit" && !sitHit) return;
      if (S.tryPending && sec.key !== "2PT") return;
      sec.plays.forEach(function (pl) { (typeof otVariants === "function" ? otVariants(sec, pl) : [{ form: sec.form, call: pl.t }]).forEach(function (v) { add(v.form, v.call, sitHit, v.motion, v.rpo) }) });
    });
    if (!out.length) { var m = {}; S.snaps.concat(NC.season).forEach(function (s) { if (s.call && s.callType !== "freeze" && s.kind !== "try") add(s.form, s.call) }) }
    return out;
  }
  function ncScore(c, opt) {
    opt = opt || {};
    var planK = !opt.noPlan && S.plan && S.plan.sits ? gpKeysFor(c) : [];
    var look = ncLook(c), C = ncCands(c), bold = ncPref("bold", "safe") === "bold";
    var hist = S.snaps.filter(function (s) { return s.call && s.callType !== "freeze" && s.kind !== "try" && s.res !== "Penalty" && !s.vic && s.gain != null }).map(function (s) { var o = Object.assign({}, s); o._tn = 1; return o }).concat(NC.season);
    var recent = S.snaps.filter(function (s) { return s.kind !== "try" }).slice(-6), y = toY(c.yl), need = c.dn <= 1 ? .4 : c.dn === 2 ? .5 : 1;
    var shr = function (a, n, p, k) { return (a + p * k) / (n + k) };
    var R = C.map(function (cd) {
      var H = hist.filter(function (s) { return s.call === cd.call }), Hf = cd.form ? H.filter(function (s) { return s.form === cd.form }) : H; if (Hf.length >= 3) H = Hf;
      var w = function (s) { return s._tn ? 2 : 1 }, n = 0, sc = 0, ex = 0, yds = 0; H.forEach(function (s) { var ww = w(s); n += ww; if (eff(s)) sc += ww; if ((s.pt === "Run" && s.gain >= 10) || (s.pt === "Pass" && s.gain >= 15) || s.td) ex += ww; yds += ww * (s.gain || 0) });
      var srA = n ? shr(sc, n, .45, 4) : .38, exA = shr(ex, n, .1, 6), ypp = n ? yds / n : null, run = H.length ? H.filter(function (s) { return s.pt === "Run" }).length / H.length > .5 : null;
      // vs the look they're likely to show
      var vs = null, vsTxt = "";
      if (look.shell) { var V = H.filter(function (s) { return s.shell === look.shell }); if (V.length) { var vsc = V.filter(eff).length; vs = shr(vsc, V.length, srA, 3); vsTxt = "vs " + look.shell.toLowerCase() + ": " + vsc + "/" + V.length } }
      if (look.blitz != null && look.blitz >= .35) { var B = H.filter(function (s) { return s.blitz && s.blitz !== "No" }); if (B.length) { var bsc = B.filter(eff).length, bv = shr(bsc, B.length, srA, 3); vs = vs == null ? bv : (vs + bv) / 2; vsTxt = (vsTxt ? vsTxt + " · " : "") + "vs pressure " + bsc + "/" + B.length } }
      // does it usually gain enough here?
      var G = H.filter(function (s) { return s.gain >= Math.ceil(need * c.dist) || s.td }).length, fit = shr(G, H.length, srA, 4);
      if ((c.dn >= 3) && c.dist >= 7 && run && ypp != null && ypp < c.dist * .5) fit *= .6;
      var T = H.filter(function (s) { return s._tn }), tsc = T.filter(eff).length;
      var lastUse = -1; S.snaps.forEach(function (s, i) { if (s.call === cd.call) lastUse = i });
      var rep = recent.filter(function (s) { return s.call === cd.call }).length, repF = cd.form ? recent.filter(function (s) { return s.form === cd.form && s.dn === c.dn }).length : 0;
      var score = 100 * ((bold ? .3 : .42) * srA + .26 * (vs == null ? srA : vs) + .22 * fit + (bold ? .22 : .1) * Math.min(1, exA * 3)) + (cd.sit ? 8 : 0) + (function () { var b = 0; planK.forEach(function (k) { var L = (S.plan.sits[k] || {}).items || []; L.forEach(function (it, ix) { if (it.c === cd.call && (!it.f || !cd.form || it.f === cd.form)) { b = Math.max(b, 16 - ix * 1.5); cd.gp = cd.gp || ((GP_SITS.filter(function (d) { return d[0] === k })[0] || [0, k])[1] + " #" + (ix + 1)) } }) }); return b })() - Math.max(0, rep - 1) * 7 - Math.max(0, repF - 2) * 4;
      var conf = Math.max(5, Math.min(97, Math.round(score * (n >= 6 ? 1 : .85 + n * .025))));
      var why = [];
      if (vsTxt) why.push(vsTxt);
      if (T.length) why.push("tonight " + tsc + "/" + T.length + (T.length ? " · " + (T.reduce(function (s, x) { return s + (x.gain || 0) }, 0) / T.length).toFixed(1) + "/play" : ""));
      else if (H.length) why.push("season " + H.filter(eff).length + "/" + H.length + (ypp != null ? " · " + ypp.toFixed(1) + "/play" : ""));
      if (c.dn >= 3 && H.length) why.push("gets " + c.dist + "+: " + G + "/" + H.length);
      if (cd.gp) why.unshift("game plan: " + cd.gp);
      if (cd.sit) why.push(cd.sit.toLowerCase() + " call");
      if (!H.length) why.push("on this week's sheet · not run yet");
      if (lastUse >= 0 && S.snaps.length - lastUse > 12 && srA > .5) why.push("unused for " + (S.snaps.length - lastUse - 1) + " plays");
      if (rep >= 2) why.push("⚠ called " + rep + " of last 6");
      return { cd: cd, conf: conf, score: score, why: why.slice(0, 2), allWhy: why, n: H.length, sr: n ? Math.round(100 * sc / n) : null, ypp: ypp, label: ((cd.form ? cd.form + " " : "") + cd.call + (cd.motion ? " · " + cd.motion : "") + (cd.rpo ? " · " + cd.rpo : "")).trim() };
    });
    R.sort(function (a, b) { return b.conf - a.conf || b.score - a.score });
    // keep variety: no two suggestions with the same play
    var con = function (c) { return String(c).toUpperCase().replace(/\([^)]*\)/g, " ").replace(/\b\d+\b/g, " ").replace(/\s+/g, " ").trim() };
    var pick3 = [], calls = {}; R.forEach(function (r) { var k = con(r.cd.call); if (pick3.length < (opt.n || 3) && !calls[k]) { calls[k] = 1; pick3.push(r) } });
    return { list: pick3, look: look };
  }
  // tonight's plays of a suggested call, same look first
  function ncFilm(cd) {
    var L = NC.look || {}, A = S.snaps.filter(function (s) { return s.id && s.call === cd.call && (!cd.form || s.form === cd.form) && s.kind !== "try" });
    var same = function (s) { return (L.shell && s.shell === L.shell ? 2 : 0) + (L.blitz != null && ((s.blitz && s.blitz !== "No") === (L.blitz > .5)) ? 1 : 0) };
    return A.slice().sort(function (a, b) { return same(b) - same(a) || a.n - b.n });
  }
  function ncLookTxt(L) {
    var p = []; if (L.shell) p.push(L.shell.toLowerCase() + (L.shellP != null ? " " + L.shellP + "%" : ""));
    if (L.blitz != null && L.bn) p.push("blitz " + Math.round(L.blitz * 100) + "% (" + L.bl + "/" + L.bn + ")");
    if (L.cov && S.dmode === "full") p.push((/^\d/.test(L.cov) ? "Cov " : "") + L.cov + " most"); if (L.box) p.push(L.box + "-man box");
    return p.length ? "Their look here: " + p.join(" · ") : "No scout or plays yet for this down & distance";
  }
  function renderNC() {
    var box = $("ncBox"); if (!box) return;
    var on = ncPref("on", "1") === "1" && !S.example; box.hidden = !on; if (!on) return;
    var c = S.cur, ps = typeof pendingSnap === "function" ? pendingSnap() : null;
    if (ps) { box.innerHTML = "<div class='nc-h'><b>NEXT CALL</b><span>spot the ball first</span></div>"; return }
    var ls = S.snaps[S.snaps.length - 1] || {}, key = [S.snaps.length, ls.shell, ls.blitz, ls.cov, pick.form, c.dn, c.dist, c.yl, c.hash, S.tryPending ? 1 : 0, SHEET.length, NC.season.length, ncPref("bold", "safe"), ncPref("hide", ""), S.plan ? S.plan.at : 0, JSON.stringify(SCOUT_NAME)].join("|");
    if (NC.key !== key) { var r = ncScore(c); NC.list = r.list; NC.look = r.look; NC.key = key }
    var mini = ncPref("mini", "0") === "1", sit = S.tryPending ? "2-pt try" : ddText(c) + " · " + ballText(c.yl) + (c.hash ? " · " + c.hash + " hash" : "");
    var h = "<div class='nc-h'><b>NEXT CALL</b><span>" + esc(sit) + "</span><button type='button' id='htBtnNC' class='nc-ht'>Halftime report</button><button type='button' id='gmBtnNC'>Clock · 2-pt</button><button type='button' id='ncWhy'>" + (NC.why ? "hide why" : "why?") + "</button><button type='button' id='ncMin'>" + (mini ? "▾ show" : "▴ hide") + "</button></div>";
    if (!NC.list.length) { box.innerHTML = h + "<p class='nc-empty'>Load this week's call sheet (Setup) or log a few plays and suggestions show up here.</p>"; ncWire(); return }
    if (mini) { box.innerHTML = h + ncAlertHTML() + "<div class='nc-mini'>" + NC.list.map(function (r, i) { return "<button type='button' class='nc-pick' data-i='" + i + "'>" + (i ? "" : "★ ") + esc(r.label) + " <em>" + r.conf + "</em></button>" }).join("") + "</div>"; ncWire(); return }
    var sel = function (r) { return pick.call === r.cd.call && (!r.cd.form || pick.form === r.cd.form) };
    box.innerHTML = h + "<div class='nc-row'>" + NC.list.map(function (r, i) {
      return "<button type='button' class='nc-card" + (sel(r) ? " on" : "") + "' data-i='" + i + "'><div class='nc-t'><b>" + (i ? "" : "★ ") + esc(r.label) + "</b><em>" + r.conf + "</em></div>" + r.why.map(function (w) { return "<div class='nc-w'>" + esc(w) + "</div>" }).join("") + (function () { var n = ncFilm(r.cd).filter(function (s) { return hasClip(s.id) }).length; return n ? "<span class='nc-watch' data-w='1'>▶ Watch tonight (" + n + ")</span>" : "" })() + "</button>" }).join("") + "</div>" +
      "<div class='nc-look'>" + esc(ncLookTxt(NC.look)) + "</div>" + ncAlertHTML() +
      (NC.why ? "<div class='nc-detail'><table><tr><th>Call</th><th>Score</th><th>Plays</th><th>Success</th><th>Yds/play</th><th>Reasons</th></tr>" + NC.list.map(function (r) { return "<tr><td>" + esc(r.label) + "</td><td>" + r.conf + "</td><td>" + r.n + "</td><td>" + (r.sr != null ? r.sr + "%" : "—") + "</td><td>" + (r.ypp != null ? r.ypp.toFixed(1) : "—") + "</td><td>" + esc(r.allWhy.join(" · ")) + "</td></tr>" }).join("") + "</table><p class='note'>Score blends: your success with this play (season + tonight, tonight counts double), how it does vs the look they show here (scout + tonight), whether it usually gains enough for this down & distance, and a nudge away from calls you've leaned on. Small samples are pulled toward average.</p></div>" : "");
    ncWire();
  }
  function ncAlertHTML() {
    if (ncPref("alerts", "1") !== "1") return ""; var A = []; try { A = ncAlerts(S.cur) } catch (e) {}
    return A.map(function (a) { return "<div class='nc-al nc-al-" + a.t + "'>" + (a.t === "self" ? "⚠ " : a.t === "chg" ? "↺ " : "◉ ") + esc(a.txt) + "</div>" }).join("");
  }
  function ncWire() {
    var hb = $("htBtnNC"); if (hb) hb.onclick = htOpen; var gb = $("gmBtnNC"); if (gb) gb.onclick = gmOpen;
    var w = $("ncWhy"), m = $("ncMin"); if (w) w.onclick = function () { NC.why = !NC.why; renderNC() }; if (m) m.onclick = function () { ncSet("mini", ncPref("mini", "0") === "1" ? "0" : "1"); renderNC() };
    document.querySelectorAll("#ncBox [data-i]").forEach(function (b) { b.onclick = function (ev) { var r = NC.list[+b.dataset.i]; if (!r) return; if (ev && ev.target && ev.target.closest && ev.target.closest("[data-w]")) { var A = ncFilm(r.cd); openPlaylist(r.label + " tonight", A); return } var cd = r.cd; pick.mull = false; pick.form = cd.form || pick.form; pick.call = cd.call; pick.callType = "sheet"; pick.motion = cd.motion; pick.rpo = cd.rpo; pick.nc = +b.dataset.i + 1; renderChips() } });
  }
  // ---------- Next Call step 2: live tendency alerts, predictability warning, suggested-call results ----------
  function ncAlerts(c) {
    var out = [], P = S.snaps.filter(function (s) { return s.kind !== "try" && s.res !== "Penalty" && !s.vic });
    var lab = ncSit(c), y = toY(c.yl);
    var groups = [];
    if (lab) groups.push([lab, function (s) { var d = DD_SITS.filter(function (r) { return r[1](s) })[0]; return d && d[0] === lab }]);
    if (c.dn === 3) groups.push(["3rd down", function (s) { return s.dn === 3 }]);
    if (c.dn === 1) groups.push(["1st down", function (s) { return s.dn === 1 }]);
    if (y >= 80) groups.push(["the red zone", function (s) { return toY(s.yl) >= 80 }]);
    if (y >= 90) groups.push(["inside the 10", function (s) { return toY(s.yl) >= 90 }]);
    groups.reverse(); // tightest area first
    var seen = {};
    groups.forEach(function (g) {
      var A = P.filter(g[1]); if (A.length < 4) return;
      // what they show tonight
      [["shell", function (v) { return v.toLowerCase() }], ["cov", function (v) { return covName(v) }], ["blitz", function (v) { return v === "No" ? "no blitz" : "blitz" }]].forEach(function (f) {
        var vals = A.map(function (s) { var v = s[f[0]]; return v == null || v === "" ? null : (f[0] === "blitz" ? (v === "No" ? "No" : "Yes") : v) }).filter(function (v) { return v != null }); if (vals.length < 4) return;
        var m = {}; vals.forEach(function (v) { m[v] = (m[v] || 0) + 1 }); var top = Object.keys(m).sort(function (a, b) { return m[b] - m[a] })[0], k = m[top];
        if (k / vals.length < .8 || seen[f[0] + top]) return; seen[f[0] + top] = 1;
        var name = f[0] === "blitz" ? (top === "Yes" ? "blitzed" : "sat back (no blitz)") : f[1](top);
        out.push({ t: "tend", pr: k + vals.length, txt: "Tonight on " + g[0] + ": " + (f[0] === "blitz" ? "they " + name + " " : name + " ") + k + " of " + vals.length });
      });
      // changed from the scout
      var sh = SCOUT_SHELL.sits && SCOUT_SHELL.sits[g[0]], T = A.filter(function (s) { return s.shell });
      if (sh && sh[2] >= 6 && T.length >= 4) { var sp = sh[1] / sh[2], tp = T.filter(function (s) { return s.shell === sh[0] }).length / T.length; if (Math.abs(sp - tp) >= .35 && !seen["chg" + g[0]]) { seen["chg" + g[0]] = 1; out.push({ t: "chg", pr: 50, txt: "Changed on " + g[0] + ": scout said " + sh[0].toLowerCase() + " " + Math.round(sp * 100) + "% · tonight " + Math.round(tp * 100) + "% (" + T.filter(function (s) { return s.shell === sh[0] }).length + " of " + T.length + ")" }) } }
      var sc = SCOUT.sits && SCOUT.sits[g[0]], B = A.filter(function (s) { return s.blitz });
      if (sc && sc.n >= 6 && B.length >= 4) { var sb = sc.bl / sc.n, tb = B.filter(function (s) { return s.blitz !== "No" }).length / B.length; if (Math.abs(sb - tb) >= .35 && !seen["chb" + g[0]]) { seen["chb" + g[0]] = 1; out.push({ t: "chg", pr: 49, txt: "Changed on " + g[0] + ": scout blitz " + Math.round(sb * 100) + "% · tonight " + Math.round(tb * 100) + "% (" + B.filter(function (s) { return s.blitz !== "No" }).length + " of " + B.length + ")" }) } }
    });
    // are WE predictable?
    var O = P.filter(function (s) { return s.pt });
    var d1 = O.filter(function (s) { return s.dn === c.dn && (c.dn !== 3 || Math.abs(s.dist - c.dist) <= 3) }).slice(-8);
    if (d1.length >= 6) { var r = d1.filter(function (s) { return s.pt === "Run" }).length, p = d1.length - r, hi = Math.max(r, p); if (hi / d1.length >= .85) out.push({ t: "self", pr: 60, txt: "You're " + (r > p ? "run" : "pass") + " " + hi + " of your last " + d1.length + " on " + (["", "1st", "2nd", "3rd", "4th"][c.dn] || "this") + " down" }) }
    var last8 = O.slice(-8), cnt = {}; last8.forEach(function (s) { if (s.call) cnt[s.call] = (cnt[s.call] || 0) + 1 });
    Object.keys(cnt).forEach(function (k) { if (cnt[k] >= 4) out.push({ t: "self", pr: 55, txt: k + " " + cnt[k] + " of your last " + last8.length + " plays" }) });
    var F = {}; O.forEach(function (s) { if (!s.form) return; var f = F[s.form] = F[s.form] || { r: 0, n: 0 }; f.n++; if (s.pt === "Run") f.r++ });
    var cf = pick.form; if (cf && F[cf] && F[cf].n >= 6) { var fr = F[cf].r / F[cf].n; if (fr >= .9 || fr <= .1) out.push({ t: "self", pr: 58, txt: cf + " tell: " + (fr >= .9 ? "run " + F[cf].r : "pass " + (F[cf].n - F[cf].r)) + " of " + F[cf].n + " tonight" }) }
    out.sort(function (a, b) { return (b.t === "self") - (a.t === "self") || b.pr - a.pr });
    var T1 = out.filter(function (a) { return a.t !== "self" })[0], S1 = out.filter(function (a) { return a.t === "self" })[0];
    return [T1, S1].filter(Boolean);
  }
  function ncResults() {
    var P = S.snaps.filter(function (s) { return s.kind !== "try" && s.res !== "Penalty" && !s.vic && s.gain != null && s.call && s.callType !== "freeze" });
    var U = P.filter(function (s) { return s.nc }), O = P.filter(function (s) { return !s.nc });
    var st = function (A) { return A.length ? { n: A.length, ypp: A.reduce(function (t, s) { return t + (s.gain || 0) }, 0) / A.length, sr: Math.round(100 * A.filter(eff).length / A.length) } : null };
    return { u: st(U), o: st(O) };
  }
  function ncResultsTxt() {
    var R = ncResults(); if (!R.u) return "";
    return "Next Call: " + R.u.n + " suggested call" + (R.u.n === 1 ? "" : "s") + " used · " + R.u.ypp.toFixed(1) + " yds/play · " + R.u.sr + "% success" + (R.o ? "  vs  " + R.o.ypp.toFixed(1) + " / " + R.o.sr + "% on the other " + R.o.n : "");
  }
  function renderNCResults() {
    var t = ncResultsTxt();
    ["ncResLog", "ncResRep"].forEach(function (id) { var el = $(id); if (el) { el.textContent = t; el.hidden = !t } });
  }
  // ---------- one-tap halftime report ----------
  function htBuild() {
    var P = S.snaps.filter(function (s) { return s.kind !== "try" && s.res !== "Penalty" && !s.vic && s.gain != null }), us = SCHOOL_NAME_H || "Us", them = S.opp || "Opponent";
    var sum = function (A) { var n = A.length, y = A.reduce(function (t, s) { return t + (s.gain || 0) }, 0), ef = A.filter(eff).length, ex = A.filter(function (s) { return (s.pt === "Run" && s.gain >= 10) || (s.pt === "Pass" && s.gain >= 15) || s.td }).length; return { n: n, ypp: n ? y / n : 0, sr: n ? Math.round(100 * ef / n) : 0, ex: ex, yds: y, epa: epaPer(A), ept: epaSum(A) } };
    var all = sum(P), run = sum(P.filter(function (s) { return s.pt === "Run" })), pass = sum(P.filter(function (s) { return s.pt === "Pass" }));
    var D = typeof driveList === "function" ? driveList() : [], pts = D.reduce(function (t, d) { return t + (d.pts || 0) }, 0);
    var sc = typeof scoreAt === "function" ? scoreAt(S.snaps.length) : { us: 0, them: S.oppScore || 0 };
    var rz = P.filter(function (s) { return toY(s.yl) >= 80 }), rzD = D.filter(function (d) { return d.end >= 80 || d.start >= 80 }), rzTD = rzD.filter(function (d) { return d.result === "TD" }).length;
    var third = P.filter(function (s) { return s.dn === 3 }), thirdC = third.filter(function (s) { return s.gain >= s.dist || s.td }).length;
    // calls: what's working, what isn't
    var by = {}; P.forEach(function (s) { if (!s.call) return; var k = ((s.form ? s.form + " " : "") + s.call).trim(); (by[k] = by[k] || []).push(s) });
    var rows = Object.keys(by).map(function (k) { var a = by[k], m = sum(a); m.k = k; return m }).filter(function (m) { return m.n >= 2 });
    var good = rows.slice().sort(function (a, b) { return b.sr - a.sr || b.ypp - a.ypp }).filter(function (m) { return m.sr >= 50 }).slice(0, 5);
    var bad = rows.slice().sort(function (a, b) { return a.sr - b.sr || a.ypp - b.ypp }).filter(function (m) { return m.sr < 40 }).slice(0, 3);
    // their looks tonight vs the scout
    var looks = [];
    [["1st down", function (s) { return s.dn === 1 }, ["1st & 10"]], ["2nd down", function (s) { return s.dn === 2 }, ["2nd & 7-9", "2nd & 3-6", "2nd & 10+"]], ["3rd & short", function (s) { return s.dn === 3 && s.dist <= 3 }, ["3rd & 1-2", "3rd & 3-6"]], ["3rd & medium/long", function (s) { return s.dn === 3 && s.dist >= 4 }, ["3rd & 7-9", "3rd & 10+"]], ["Red zone", function (s) { return toY(s.yl) >= 80 }, ["Score zone", "High red zone"]]].forEach(function (g) {
      var A = P.filter(g[1]); if (A.length < 3) return;
      var Sh = A.filter(function (s) { return s.shell }), B = A.filter(function (s) { return s.blitz });
      var topSh = null; if (Sh.length) { var m = {}; Sh.forEach(function (s) { m[s.shell] = (m[s.shell] || 0) + 1 }); topSh = Object.keys(m).sort(function (a, b) { return m[b] - m[a] })[0]; topSh = [topSh, m[topSh], Sh.length] }
      var bl = B.length ? [B.filter(function (s) { return s.blitz !== "No" }).length, B.length] : null;
      var scS = null, scB = null; g[2].forEach(function (lab) { var a = SCOUT_SHELL.sits && SCOUT_SHELL.sits[lab], b = SCOUT.sits && SCOUT.sits[lab]; if (a && !scS) scS = a; if (b && !scB) scB = b });
      var chg = [];
      if (topSh && scS && scS[2] >= 5) { var sp = scS[1] / scS[2], tp = Sh.filter(function (s) { return s.shell === scS[0] }).length / Sh.length; if (Math.abs(sp - tp) >= .3) chg.push("scout " + scS[0].toLowerCase() + " " + Math.round(sp * 100) + "% → tonight " + Math.round(tp * 100) + "%") }
      if (bl && scB && scB.n >= 5) { var sb = scB.bl / scB.n, tb = bl[0] / bl[1]; if (Math.abs(sb - tb) >= .3) chg.push("scout blitz " + Math.round(sb * 100) + "% → tonight " + Math.round(tb * 100) + "%") }
      looks.push({ g: g[0], n: A.length, sh: topSh, bl: bl, chg: chg });
    });
    // what beat their pressure / shells
    var vs = function (f) { var A = P.filter(f); return A.length ? sum(A) : null };
    var vB = vs(function (s) { return s.blitz && s.blitz !== "No" }), vN = vs(function (s) { return s.blitz === "No" }), v1 = vs(function (s) { return s.shell === "1-HIGH" }), v2 = vs(function (s) { return s.shell === "2-HIGH" });
    var bestVs = function (f) { var m = {}; P.filter(f).forEach(function (s) { if (!s.call) return; var k = ((s.form ? s.form + " " : "") + s.call).trim(); (m[k] = m[k] || []).push(s) }); return Object.keys(m).map(function (k) { var x = sum(m[k]); x.k = k; return x }).filter(function (x) { return x.n >= 2 && x.sr >= 50 }).sort(function (a, b) { return b.sr - a.sr || b.ypp - a.ypp }).slice(0, 2) };
    // adjustments
    var adj = [], blRate = vB && (vB.n + (vN ? vN.n : 0)) ? vB.n / (vB.n + (vN ? vN.n : 0)) : 0;
    if (vB && vB.n >= 4 && blRate >= .35) { var bv = bestVs(function (s) { return s.blitz && s.blitz !== "No" }); adj.push("They're blitzing " + Math.round(blRate * 100) + "% of snaps. We're " + vB.sr + "% successful against it (" + vB.ypp.toFixed(1) + "/play)" + (bv.length ? ". Best vs pressure: " + bv.map(function (x) { return x.k + " (" + x.sr + "%, " + x.n + ")" }).join(", ") : ". Get the ball out quick: screens, quick game, hot routes") + ".") }
    looks.filter(function (l) { return l.chg.length }).slice(0, 2).forEach(function (l) { adj.push("Not what we scouted on " + l.g + ": " + l.chg.join(", ") + ". Re-check the calls we planned for it.") });
    if (run.n >= 6 && pass.n >= 4) { var better = run.sr >= pass.sr + 15 ? "run" : pass.sr >= run.sr + 15 ? "pass" : null; if (better) adj.push("Our " + better + " game is winning (" + (better === "run" ? run.sr + "% vs " + pass.sr : pass.sr + "% vs " + run.sr) + "% success). Lean on it, but watch the tells below.") }
    var tells = []; try { tells = ncAlerts({ dn: 1, dist: 10, yl: -25 }).filter(function (a) { return a.t === "self" }) } catch (e) {}
    var F = {}; P.forEach(function (s) { if (!s.form) return; var f = F[s.form] = F[s.form] || { r: 0, n: 0 }; f.n++; if (s.pt === "Run") f.r++ });
    Object.keys(F).forEach(function (k) { var f = F[k]; if (f.n >= 5 && (f.r / f.n >= .9 || f.r / f.n <= .1)) tells.push({ txt: k + " tell: " + (f.r / f.n >= .9 ? "run " + f.r : "pass " + (f.n - f.r)) + " of " + f.n }) });
    if (tells.length) adj.push("Break our tendencies: " + tells.slice(0, 2).map(function (t) { return t.txt }).join(" · ") + ".");
    var unused = good.filter(function (g) { return g.n <= 3 }); if (unused.length) adj.push("Working but barely used: " + unused.slice(0, 2).map(function (g) { return g.k + " (" + g.sr + "%, " + g.n + " plays)" }).join(", ") + ".");
    if (!adj.length) adj.push("No big red flags yet. Stay on schedule and keep charting their looks.");
    // second-half openers
    var open = []; try { open = ncScore({ dn: 1, dist: 10, yl: -25, hash: "M", qtr: 3 }).list } catch (e) {}
    var EP_ = P.map(function (s) { return { s: s, v: epa(s) } }).filter(function (x) { return x.v != null }).sort(function (a, b) { return b.v - a.v });
    var epTop = EP_.slice(0, 3), epLow = EP_.slice(-3).reverse().filter(function (x) { return x.v < 0 });
    return { epTop: epTop, epLow: epLow, us: us, them: them, sc: sc, all: all, run: run, pass: pass, D: D, rz: rz, rzD: rzD.length, rzTD: rzTD, third: third.length, thirdC: thirdC, good: good, bad: bad, looks: looks, vB: vB, vN: vN, v1: v1, v2: v2, adj: adj.slice(0, 3), open: open };
  }
  function htHTML(R) {
    var st = function (x) { return x ? [showSr() ? x.sr + "%" : "", showEpa() ? epaTxt(x.epa) + " EPA" : "", x.ypp.toFixed(1) + "/play (" + x.n + ")"].filter(Boolean).join(" · ") : "—" };
    var epRow = function (x) { var s = x.s; return "<tr><td>Q" + s.qtr + " · " + esc(ddText(s)) + "</td><td>" + esc(s.call || s.pt || "") + "<br><span class='note'>" + esc(s.res === "Interception" ? "INT" : s.res) + (s.td ? ", TD" : "") + (s.res === "Interception" || s.res === "Incomplete" ? "" : " " + s.gain) + "</span></td><td><b class='" + (x.v >= 0 ? "epa-up" : "epa-dn") + "'>" + epaTxt(x.v) + "</b></td></tr>" };
    var h = "<div class='ht'><div class='ht-top'><div><div class='ht-k'>Halftime report · " + esc(ddText ? "" : "") + "through Q" + Math.min(4, S.cur.qtr || 2) + "</div><h2>" + esc(R.us) + " " + R.sc.us + " · " + esc(R.them) + " " + R.sc.them + "</h2></div></div>";
    h += "<div class='ht-kpis'>" + [["Plays", R.all.n], ["Yds/play", R.all.ypp.toFixed(1)]].concat(showSr() ? [["Success", R.all.sr + "%"]] : [], showEpa() ? [["EPA", epaTxt(R.all.ept).replace(/(\.\d)\d$/, "$1")], ["EPA/play", epaTxt(R.all.epa)]] : [], [["Explosives", R.all.ex], ["3rd down", R.thirdC + "/" + R.third], ["Red zone TDs", R.rzTD + "/" + R.rzD]]).map(function (k) { return "<div><b>" + k[1] + "</b><span>" + k[0] + "</span></div>" }).join("") + "</div>";
    if (showEpa() && (R.epTop.length || R.epLow.length)) h += "<div class='ht-2'><div><h3>Biggest plays (EPA)</h3>" + (R.epTop.length ? "<table>" + R.epTop.map(epRow).join("") + "</table>" : "<p class='note'>None yet.</p>") + "</div><div><h3>Costliest plays (EPA)</h3>" + (R.epLow.length ? "<table>" + R.epLow.map(epRow).join("") + "</table>" : "<p class='note'>No play cost us points yet.</p>") + "</div></div>";
    h += "<h3>3 adjustments</h3><ol class='ht-adj'>" + R.adj.map(function (a) { return "<li>" + esc(a) + "</li>" }).join("") + "</ol>";
    h += "<div class='ht-2'><div><h3>What's working</h3>" + (R.good.length ? "<table>" + R.good.map(function (g) { return "<tr><td>" + esc(g.k) + "</td><td>" + g.sr + "%</td><td>" + g.ypp.toFixed(1) + "/play</td><td>" + g.n + "</td></tr>" }).join("") + "</table>" : "<p class='note'>Need 2+ plays of a call.</p>") + "</div>";
    h += "<div><h3>What isn't</h3>" + (R.bad.length ? "<table>" + R.bad.map(function (g) { return "<tr><td>" + esc(g.k) + "</td><td>" + g.sr + "%</td><td>" + g.ypp.toFixed(1) + "/play</td><td>" + g.n + "</td></tr>" }).join("") + "</table>" : "<p class='note'>Nothing below 40% success on 2+ plays.</p>") + "</div></div>";
    h += "<div class='ht-2'><div><h3>Run / pass</h3><table><tr><td>Run</td><td>" + st(R.run) + "</td></tr><tr><td>Pass</td><td>" + st(R.pass) + "</td></tr><tr><td>vs blitz</td><td>" + st(R.vB) + "</td></tr><tr><td>vs no blitz</td><td>" + st(R.vN) + "</td></tr><tr><td>vs 1-high</td><td>" + st(R.v1) + "</td></tr><tr><td>vs 2-high</td><td>" + st(R.v2) + "</td></tr></table></div>";
    h += "<div><h3>Their defense tonight</h3>" + (R.looks.length ? "<table>" + R.looks.map(function (l) { return "<tr><td>" + esc(l.g) + "</td><td>" + (l.sh ? esc(l.sh[0].toLowerCase()) + " " + l.sh[1] + "/" + l.sh[2] : "—") + "</td><td>" + (l.bl ? "blitz " + l.bl[0] + "/" + l.bl[1] : "—") + "</td><td class='ht-chg'>" + esc(l.chg.join(" · ")) + "</td></tr>" }).join("") + "</table>" : "<p class='note'>Chart their shell and pressure to see this.</p>") + "</div></div>";
    if (R.open.length) h += "<h3>2nd-half openers (1st & 10, own 25)</h3><ol class='ht-adj'>" + R.open.map(function (r) { return "<li><b>" + esc(r.label) + "</b> · " + r.conf + " · " + esc(r.why.join(" · ")) + "</li>" }).join("") + "</ol>";
    h += "<h3>Drives</h3><table>" + R.D.map(function (d) { return "<tr><td>D" + d.n + " · Q" + d.qtr + "</td><td>" + d.plays + " plays · " + d.yds + " yds</td><td>" + esc(d.result) + "</td></tr>" }).join("") + "</table></div>";
    return h;
  }
  function htText(R) {
    var L = [R.us + " " + R.sc.us + " - " + R.them + " " + R.sc.them + " · HALFTIME", R.all.n + " plays · " + R.all.ypp.toFixed(1) + "/play · " + R.all.sr + "% success" + (showEpa() ? " · EPA " + epaTxt(R.all.ept).replace(/(\.\d)\d$/, "$1") + " (" + epaTxt(R.all.epa) + "/play)" : "") + " · 3rd " + R.thirdC + "/" + R.third + " · RZ TD " + R.rzTD + "/" + R.rzD, "", "ADJUSTMENTS:"];
    R.adj.forEach(function (a, i) { L.push((i + 1) + ". " + a) });
    if (R.good.length) { L.push("", "WORKING: " + R.good.map(function (g) { return g.k + " " + g.sr + "%" }).join(", ")) }
    if (R.bad.length) L.push("NOT: " + R.bad.map(function (g) { return g.k + " " + g.sr + "%" }).join(", "));
    if (R.open.length) L.push("", "2ND HALF OPENERS: " + R.open.map(function (r) { return r.label }).join(" / "));
    return L.join("\n");
  }
  function htOpen() {
    var R = htBuild(); HT_LAST = R; $("htBody").innerHTML = htHTML(R); try { addPctIn($("htBody")) } catch (e) {} $("htModal").hidden = false;
  }
  var HT_LAST = null;
  function htWire() {
    ["htBtn", "htBtn2"].forEach(function (id) { var b = $(id); if (b) b.addEventListener("click", htOpen) });
    $("htClose").addEventListener("click", function () { $("htModal").hidden = true });
    $("htPrint").addEventListener("click", function () { document.body.classList.add("ht-printing"); window.print(); setTimeout(function () { document.body.classList.remove("ht-printing") }, 500) });
    $("htShare").addEventListener("click", function () {
      var t = htText(HT_LAST || htBuild());
      if (navigator.share) navigator.share({ title: "Halftime report", text: t }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast("Copied. Paste it in a text to the head coach.") }, function () { toast("Couldn't copy on this device") });
    });
  }
  // ---------- GAME PLAN BUILDER (Thursday): ranked calls per situation from the scout + our season; edit, print, and it steers Next Call on Friday ----------
  var GP_SITS = [
    ["openers", "Openers (script)", { dn: 1, dist: 10, yl: -25 }],
    ["1st", "1st & 10", { dn: 1, dist: 10, yl: -35 }],
    ["2nd-long", "2nd & 7+", { dn: 2, dist: 8, yl: -35 }],
    ["2nd-med", "2nd & 3-6", { dn: 2, dist: 5, yl: -35 }],
    ["2nd-short", "2nd & 1-2", { dn: 2, dist: 2, yl: -35 }],
    ["3rd-short", "3rd & 1-3", { dn: 3, dist: 2, yl: -35 }],
    ["3rd-med", "3rd & 4-6", { dn: 3, dist: 5, yl: -35 }],
    ["3rd-long", "3rd & 7+", { dn: 3, dist: 9, yl: -35 }],
    ["4th", "4th & short", { dn: 4, dist: 2, yl: 40 }],
    ["rz", "Red zone (opp 20-11)", { dn: 1, dist: 10, yl: 17 }],
    ["gl", "Goal line (inside 10)", { dn: 1, dist: 5, yl: 5 }],
    ["2pt", "2-point plays", { dn: 3, dist: 3, yl: 3, two: true }],
    ["blitz", "Blitz beaters", { dn: 2, dist: 7, yl: -35, blitz: true }],
    ["shots", "Shot plays", { dn: 1, dist: 10, yl: 45, shots: true }]
  ];
  function gpKeysFor(c) {
    var y = toY(c.yl), k = [];
    if (S.tryPending) return ["2pt"];
    if (y >= 90) k.push("gl"); else if (y >= 80) k.push("rz");
    if (c.dn === 1 || c.dn === 0) k.push("1st"); else if (c.dn === 2) k.push(c.dist >= 7 ? "2nd-long" : c.dist >= 3 ? "2nd-med" : "2nd-short");
    else if (c.dn === 3) k.push(c.dist <= 3 ? "3rd-short" : c.dist <= 6 ? "3rd-med" : "3rd-long"); else if (c.dn === 4) k.push(c.dist <= 3 ? "4th" : "3rd-long");
    if (c.dn <= 2 && y < 80 && S.snaps.filter(function (s) { return s.kind !== "try" }).length < 12) k.push("openers");
    return k;
  }
  // score every call for a situation using the whole season (none of it counted as "tonight")
  function gpRank(def, n) {
    var keepSnaps = S.snaps, keepSeason = NC.season, keepTry = S.tryPending;
    try {
      var past = keepSnaps.filter(function (s) { return s.call && s.callType !== "freeze" && s.kind !== "try" && s.res !== "Penalty" && !s.vic && s.gain != null }).map(function (s) { var o = Object.assign({}, s); delete o._tn; o._past = 1; return o });
      S.snaps = []; NC.season = keepSeason.concat(past); S.tryPending = !!def.two;
      var c = { dn: def.dn, dist: def.dist, yl: def.yl, hash: "M", qtr: 1 }, r = ncScore(c, { n: n || 8, noPlan: true });
      var list = r.list;
      if (def.blitz || def.shots) {
        var H = NC.season, m = {};
        H.forEach(function (s) { if (!s.call) return; if (def.blitz && !(s.blitz && s.blitz !== "No")) return; var k = (s.form || "") + "|" + s.call; var o = m[k] = m[k] || { form: s.form, call: s.call, n: 0, ok: 0, ex: 0, y: 0 }; o.n++; if (eff(s)) o.ok++; if ((s.pt === "Run" && s.gain >= 10) || (s.pt === "Pass" && s.gain >= 15) || s.td) o.ex++; o.y += s.gain || 0 });
        var arr = Object.keys(m).map(function (k) { return m[k] }).filter(function (o) { return o.n >= 2 });
        arr.forEach(function (o) { o.sc = def.blitz ? (o.ok + 1.8) / (o.n + 4) : (o.ex + .4) / (o.n + 4) });
        arr.sort(function (a, b) { return b.sc - a.sc });
        var seen = {}; list = arr.filter(function (o) { var k = o.call.replace(/\b\d+\b/g, "").trim(); if (seen[k]) return false; seen[k] = 1; return true }).slice(0, n || 8).map(function (o) { return { label: ((o.form ? o.form + " " : "") + o.call).trim(), conf: Math.round(o.sc * 100), why: [def.blitz ? "vs blitz " + o.ok + "/" + o.n : "explosive " + o.ex + "/" + o.n + " · " + (o.y / o.n).toFixed(1) + "/play"], cd: { form: o.form, call: o.call } } });
        if (!list.length) list = r.list;
      }
      return { list: list, look: r.look };
    } finally { S.snaps = keepSnaps; NC.season = keepSeason; S.tryPending = keepTry }
  }
  function gpBuild() {
    var plan = { at: Date.now(), opp: S.opp || "", sits: {} };
    GP_SITS.forEach(function (d) {
      var r = gpRank(d[2], d[0] === "openers" ? 14 : 6), items = r.list.map(function (x) { return { l: x.label, f: x.cd.form || null, c: x.cd.call, m: x.cd.motion || null, r: x.cd.rpo || null, s: x.conf, w: (x.why || []).join(" · ") } });
      if (d[0] === "openers") { // script: alternate run / pass, mix formations
        var runs = items.filter(function (i) { return /POWER|ZONE|ZIP|SPLIT|COUNTER|TRAP|DRAW|SWEEP|DUO|INSERT|ISO|TOSS|STRETCH|MIKE|ACE/i.test(i.c) }), passes = items.filter(function (i) { return runs.indexOf(i) < 0 }), out = [];
        while (out.length < 12 && (runs.length || passes.length)) { var a = out.length % 2 ? passes : runs; out.push((a.length ? a : (a === runs ? passes : runs)).shift()) }
        items = out;
      }
      plan.sits[d[0]] = { look: ncLookTxt(r.look), items: items };
    });
    return plan;
  }
  function gpSave() {
    S.plan = GP.plan; save(); NC.key = null; try { renderNC(); gpStateTxt() } catch (e) {}
    if (ONLINE && S.gameDate && !S.example) wkPut("/weeks/" + S.gameDate + "/gameplan", GP.plan).catch(function () {});
  }
  function wkGamePlan() {
    if (!ONLINE || !S || !S.gameDate || S.example) return;
    wkGet("/weeks/" + S.gameDate + "/gameplan").then(function (p) { if (!p || !p.sits) return; Object.keys(p.sits).forEach(function (k) { var it = p.sits[k].items; if (it && !Array.isArray(it)) p.sits[k].items = Object.keys(it).map(function (x) { return it[x] }) }); if (!S.plan || (p.at || 0) > (S.plan.at || 0)) { S.plan = p; save(); NC.key = null; try { renderNC() } catch (e) {} } }, function () {});
  }
  var GP = { plan: null };
  function gpRender() {
    var p = GP.plan, all = {};
    GP_SITS.forEach(function (d) { (p.sits[d[0]] || { items: [] }).items.forEach(function (i) { all[i.l] = i }) });
    var opts = ncCands({ dn: 1, dist: 10, yl: -35 }).map(function (c) { return ((c.form ? c.form + " " : "") + c.call).trim() });
    $("gpBody").innerHTML = "<div class='gp-head'><div><div class='ht-k'>Game plan · " + esc(p.opp || S.opp || "this week") + "</div><p class='note' style='margin:2px 0 0'>Ranked from the scout and every game you've charted. Reorder, remove or add calls, then save. On game night, Next Call puts these first.</p></div></div>" +
      "<div class='gp-grid'>" + GP_SITS.map(function (d) {
        var S0 = p.sits[d[0]] || { items: [], look: "" };
        return "<div class='gp-card'><h3>" + esc(d[1]) + "</h3><div class='gp-look'>" + esc(S0.look || "") + "</div><ol>" + S0.items.map(function (i, k) {
          return "<li><span class='gp-l'>" + esc(i.l) + "</span><span class='gp-s'>" + (i.s != null ? i.s : "") + "</span><span class='gp-b'><button type='button' data-gp='up' data-k='" + d[0] + "' data-i='" + k + "' aria-label='Move up'>▲</button><button type='button' data-gp='dn' data-k='" + d[0] + "' data-i='" + k + "' aria-label='Move down'>▼</button><button type='button' data-gp='x' data-k='" + d[0] + "' data-i='" + k + "' aria-label='Remove'>✕</button></span>" + (i.w ? "<div class='gp-w'>" + esc(i.w) + "</div>" : "") + "</li>" }).join("") + "</ol>" +
          "<div class='gp-add'><select data-gpadd='" + d[0] + "'><option value=''>+ add a call…</option>" + opts.map(function (o) { return "<option>" + esc(o) + "</option>" }).join("") + "</select></div></div>" }).join("") + "</div>";
  }
  function gpOpen(rebuild) {
    if (rebuild || !S.plan) GP.plan = gpBuild(); else GP.plan = JSON.parse(JSON.stringify(S.plan));
    gpRender(); $("gpModal").hidden = false;
  }
  function gpText() {
    var p = GP.plan || S.plan; if (!p) return "";
    return GP_SITS.map(function (d) { var s = p.sits[d[0]]; if (!s || !s.items.length) return ""; return d[1].toUpperCase() + "\n" + s.items.map(function (i, k) { return (k + 1) + ". " + i.l }).join("\n") }).filter(Boolean).join("\n\n");
  }
  function gpWire() {
    ["gpBtn", "gpBtn2"].forEach(function (id) { var b = $(id); if (b) b.addEventListener("click", function () { gpOpen(false) }) });
    $("gpClose").addEventListener("click", function () { $("gpModal").hidden = true });
    $("gpRebuild").addEventListener("click", function () { if (!confirm("Rebuild the whole plan from the latest scout and results? Your edits will be replaced.")) return; GP.plan = gpBuild(); gpRender() });
    $("gpSave").addEventListener("click", function () { GP.plan.at = Date.now(); gpSave(); $("gpModal").hidden = true; toast("Game plan saved for " + (S.opp || "this game") + " · every device gets it") });
    $("gpPrint").addEventListener("click", function () { document.body.classList.add("gp-printing"); window.print(); setTimeout(function () { document.body.classList.remove("gp-printing") }, 500) });
    $("gpShare").addEventListener("click", function () { var t = "GAME PLAN vs " + (S.opp || "") + "\n\n" + gpText(); if (navigator.share) navigator.share({ title: "Game plan", text: t }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast("Copied") }) });
    $("gpBody").addEventListener("click", function (e) {
      var b = e.target.closest("[data-gp]"); if (!b) return; var L = GP.plan.sits[b.dataset.k].items, i = +b.dataset.i;
      if (b.dataset.gp === "x") L.splice(i, 1); else if (b.dataset.gp === "up" && i > 0) L.splice(i - 1, 0, L.splice(i, 1)[0]); else if (b.dataset.gp === "dn" && i < L.length - 1) L.splice(i + 1, 0, L.splice(i, 1)[0]);
      gpRender();
    });
    $("gpBody").addEventListener("change", function (e) {
      var sel = e.target.closest("[data-gpadd]"); if (!sel || !sel.value) return; var k = sel.dataset.gpadd, v = sel.value, cands = ncCands({ dn: 1, dist: 10, yl: -35 }), cd = cands.filter(function (c) { return ((c.form ? c.form + " " : "") + c.call).trim() === v })[0] || { call: v };
      GP.plan.sits[k].items.push({ l: v, f: cd.form || null, c: cd.call, m: cd.motion || null, r: cd.rpo || null, s: null, w: "added by coach" }); gpRender();
    });
  }
  function gpStateTxt() { var el = $("gpState"); if (!el) return; var p = S.plan; el.textContent = p && p.sits ? "Saved " + new Date(p.at || Date.now()).toLocaleDateString() + (p.opp ? " for " + p.opp : "") + " · " + Object.keys(p.sits).reduce(function (t, k) { return t + ((p.sits[k].items || []).length) }, 0) + " calls" : "No plan yet for this game." }
  // ---------- GAME MANAGEMENT: 2-point decision, clock / possessions, timeouts, 4th down ----------
  function gmMins() { try { return minsLeftAt(S.cur.qtr, S.snaps.length) } catch (e) { return 24 } }
  // chance to win from a margin with this much time left: each remaining possession is roughly a 7-or-nothing coin
  function gmWP(m, mins, theyNext) {
    // remaining drives: each one is a field goal, a TD (with the try) or nothing; ties go to overtime (50/50)
    var T = Math.max(0, Math.round(mins * DRIVES_PER_GAME * 2 / 48)), nThem = theyNext === false ? Math.floor(T / 2) : Math.ceil(T / 2), nUs = T - nThem;
    var one = [[0, .62], [3, .08], [7, .30]], dist = function (n) { var d = { 0: 1 }; for (var i = 0; i < n; i++) { var x = {}; Object.keys(d).forEach(function (k) { one.forEach(function (o) { var v = +k + o[0]; x[v] = (x[v] || 0) + d[k] * o[1] }) }); d = x } return d };
    var U = dist(nUs), H = dist(nThem), w = 0;
    Object.keys(U).forEach(function (a) { Object.keys(H).forEach(function (b) { var f = m + (+a) - (+b), p = U[a] * H[b]; w += p * (f > 0 ? 1 : f === 0 ? .5 : 0) }) });
    return w;
  }
  function gmRates() {
    var T = S.snaps.filter(function (s) { return s.kind === "try" }), pat = T.filter(function (s) { return s.res === "PAT" }), two = T.filter(function (s) { return s.res !== "PAT" });
    var G = S.gm || {}, sh = function (ok, n, p, k) { return (ok + p * k) / (n + k) };
    return { pat: G.pat != null ? G.pat / 100 : sh(pat.filter(function (s) { return s.good }).length, pat.length, .9, 10), two: G.two != null ? G.two / 100 : sh(two.filter(function (s) { return s.good }).length, two.length, .45, 6) };
  }
  // decide the try right after our TD: margin is us minus them BEFORE the try
  function gmTwo(margin, mins) {
    var r = gmRates(), kick = r.pat * gmWP(margin + 1, mins) + (1 - r.pat) * gmWP(margin, mins), two = r.two * gmWP(margin + 2, mins) + (1 - r.two) * gmWP(margin, mins);
    var go = two > kick + .005, close = Math.abs(two - kick) < .01;
    return { go: go, close: close, kick: kick, two: two, r: r, txt: (close ? "Toss-up · " : "") + (go ? "GO FOR 2" : "KICK") + " · win " + Math.round((go ? two : kick) * 100) + "% vs " + Math.round((go ? kick : two) * 100) + "%" };
  }
  function gmTOs() { var t = S.tos || { us: 3, them: 3 }; return { us: +t.us, them: +t.them } }
  function gmClock() {
    var mins = gmMins(), sec = Math.round(mins * 60), c = S.cur, sc = scoreAt(S.snaps.length), m = sc.us - sc.them, to = gmTOs();
    var downs = c.dn >= 1 ? Math.max(1, 4 - c.dn) : 3; // snaps before we'd have to punt (not counting 4th)
    var burnRun = function (plays, theirTO) { var stop = Math.min(plays, theirTO); return plays * 6 + (plays - stop) * 34 }; // ~6s a play, +34s runoff when they can't stop it
    var burn = burnRun(downs, to.them), backWith = Math.max(0, sec - burn);
    var kneels = Math.max(0, downs), kneelBurn = kneels * 1 + Math.max(0, kneels - to.them) * 39 + Math.min(kneels, to.them) * 1;
    var canKneel = m > 0 && sec <= kneelBurn + 2 && c.dn >= 1;
    var pace = (function () { var P = S.snaps.filter(function (s) { return s.kind !== "try" }); return P.length >= 6 && S.cur.qtr ? Math.max(20, Math.min(45, ((4 * 12 * 60 - sec) / Math.max(1, P.length)) * .55)) : 32 })();
    var poss = Math.max(0, sec / 60 * DRIVES_PER_GAME / 48);
    var need = m < 0 ? Math.ceil(-m / 8) : 0;
    return { sec: sec, m: m, to: to, downs: downs, burn: burn, backWith: backWith, canKneel: canKneel, poss: poss, need: need, sc: sc };
  }
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2) }
  function gmHTML() {
    var C = gmClock(), r = gmRates(), mins = C.sec / 60, us = SCHOOL_NAME_H || "Us", c = S.cur;
    var h = "<div class='ht'><div class='ht-k'>Game management</div><h2>" + esc(us) + " " + C.sc.us + " · " + esc(S.opp || "Opponent") + " " + C.sc.them + " · " + (S.cur.qtr >= 5 ? "OT" : "Q" + S.cur.qtr) + " " + mmss(C.sec - (4 - Math.min(4, S.cur.qtr)) * 720) + "</h2>";
    // 2-point
    var two = gmTwo(C.m + 6, mins);
    h += "<h3>After our next TD: kick or go for 2?</h3><div class='gm-big " + (two.go ? "go" : "") + "'>" + esc(two.txt) + "</div><p class='note'>Score before the try would be " + (C.m + 6 >= 0 ? "+" : "") + (C.m + 6) + ". Using PAT " + Math.round(r.pat * 100) + "% and 2-pt " + Math.round(r.two * 100) + "% (yours this season shrunk toward 90 / 45 until there's enough data).</p>";
    h += "<table class='gm-chart'><tr><th>Margin before try</th>" + [-14, -10, -9, -8, -5, -4, -2, -1, 0, 1, 2, 4, 5, 7, 8, 11, 12].map(function (x) { return "<th>" + (x > 0 ? "+" + x : x) + "</th>" }).join("") + "</tr><tr><td>" + (mins > 12 ? "Now (" + Math.round(mins) + " min left)" : "Now") + "</td>" + [-14, -10, -9, -8, -5, -4, -2, -1, 0, 1, 2, 4, 5, 7, 8, 11, 12].map(function (x) { var d = gmTwo(x, mins); return "<td class='" + (d.go ? "go" : "") + (d.close ? " tie" : "") + "'>" + (d.go ? "2" : "K") + "</td>" }).join("") + "</tr><tr><td>Last 4 min</td>" + [-14, -10, -9, -8, -5, -4, -2, -1, 0, 1, 2, 4, 5, 7, 8, 11, 12].map(function (x) { var d = gmTwo(x, 4); return "<td class='" + (d.go ? "go" : "") + (d.close ? " tie" : "") + "'>" + (d.go ? "2" : "K") + "</td>" }).join("") + "</tr></table><p class='note'>2 = go for two, K = kick. Margin is our score minus theirs after the TD, before the try.</p>";
    h += "<div class='gm-set'>PAT % <input type='number' id='gmPat' value='" + Math.round(r.pat * 100) + "' min='0' max='100'> 2-pt % <input type='number' id='gmTwoP' value='" + Math.round(r.two * 100) + "' min='0' max='100'> <button type='button' id='gmAuto'>Use season numbers</button></div>";
    // clock
    h += "<h3>Clock</h3><div class='gm-to'>Our timeouts <button type='button' data-to='us|-1'>−</button><b>" + C.to.us + "</b><button type='button' data-to='us|1'>+</button> &nbsp; Their timeouts <button type='button' data-to='them|-1'>−</button><b>" + C.to.them + "</b><button type='button' data-to='them|1'>+</button> <button type='button' id='gmToReset'>Reset to 3 / 3</button></div><ul class='gm-list'>";
    h += "<li><b>" + mmss(C.sec) + "</b> left in the game · about <b>" + C.poss.toFixed(1) + "</b> possessions each</li>";
    if (C.m > 0) {
      h += "<li>If we run it " + C.downs + " more time" + (C.downs === 1 ? "" : "s") + " and they use their timeouts: we burn about <b>" + mmss(C.burn) + "</b>, they get it back with about <b>" + mmss(C.backWith) + "</b>.</li>";
      if (C.canKneel) h += "<li class='gm-go'><b>You can kneel it out.</b></li>";
      else if (C.sec < 240) h += "<li>Not kneel-out yet: they still have time after " + C.downs + " snaps. Each first down burns ~" + mmss(40 * (C.to.them ? 1 : 3)) + " more.</li>";
    } else if (C.m < 0) {
      h += "<li>Down " + (-C.m) + ": you need <b>" + C.need + "</b> score" + (C.need === 1 ? "" : "s") + (C.need > 1 ? " (" + Math.ceil(-C.m / 7) + " if every one is a TD + try)" : "") + ". " + (C.poss < C.need + .5 ? "<span class='gm-warn'>That's more than the possessions left at a normal pace: speed up, save timeouts, think onside.</span>" : "Time is there at a normal pace.") + "</li>";
      h += "<li>If they get the ball with a lead and run it, they can burn about <b>" + mmss(3 * 6 + Math.max(0, 3 - C.to.us) * 34) + "</b> with your " + C.to.us + " timeout" + (C.to.us === 1 ? "" : "s") + ".</li>";
    } else h += "<li>Tied: play to have the last possession. Every 1st down late burns about 40 seconds if they're out of timeouts.</li>";
    h += "</ul>";
    // 4th down
    var f = $("p4th") ? $("p4th").textContent : ""; if (f) h += "<h3>4th down</h3><p style='font-size:16px;font-weight:800;margin:0'>" + esc(f.replace(/^4th:\s*/, "At this spot: ")) + "</p><p class='note'>From the chart's 4th-down model for this field position.</p>";
    return h + "</div>";
  }
  function gmOpen() { $("gmBody").innerHTML = gmHTML(); $("gmModal").hidden = false }
  function gmWire() {
    ["gmBtn", "gmBtn2"].forEach(function (id) { var b = $(id); if (b) b.addEventListener("click", gmOpen) });
    $("gmClose").addEventListener("click", function () { $("gmModal").hidden = true });
    $("gmBody").addEventListener("click", function (e) {
      var b = e.target.closest("[data-to]"); if (b) { var p = b.dataset.to.split("|"), t = gmTOs(); t[p[0]] = Math.max(0, Math.min(3, t[p[0]] + +p[1])); S.tos = t; save(); gmOpen(); return }
      if (e.target.id === "gmToReset") { S.tos = { us: 3, them: 3 }; save(); gmOpen(); return }
      if (e.target.id === "gmAuto") { S.gm = {}; save(); gmOpen(); renderTryHint() }
    });
    $("gmBody").addEventListener("change", function (e) { if (e.target.id === "gmPat" || e.target.id === "gmTwoP") { S.gm = S.gm || {}; S.gm[e.target.id === "gmPat" ? "pat" : "two"] = Math.max(0, Math.min(100, +e.target.value || 0)); save(); gmOpen(); renderTryHint() } });
  }
  // the try panel says kick or go the moment we score
  function renderTryHint() {
    var el = $("tryGM"); if (!el) return; if (!S.tryPending) { el.textContent = ""; return }
    var sc = scoreAt(S.snaps.length), d = gmTwo(sc.us - sc.them, gmMins()); el.textContent = "Chart says: " + d.txt; el.className = "gm-try" + (d.go ? " go" : "");
  }
  function ncSetupWire() {
    var on = $("ncOn"), bo = $("ncBold"), hi = $("ncHide"); if (!on) return;
    var al = $("ncAl"); al.checked = ncPref("alerts", "1") === "1"; al.onchange = function () { ncSet("alerts", al.checked ? "1" : "0"); NC.key = null; renderNC() };
    on.checked = ncPref("on", "1") === "1"; bo.value = ncPref("bold", "safe"); hi.value = ncPref("hide", "");
    var es = $("epShowSel"); if (es) { es.value = epShow(); es.onchange = function () { try { localStorage.setItem("solutions-ep-show" + NS, es.value) } catch (e) {} try { renderAll() } catch (e) {} } }
    on.onchange = function () { ncSet("on", on.checked ? "1" : "0"); renderNC() }; bo.onchange = function () { ncSet("bold", bo.value); renderNC() }; hi.onchange = function () { ncSet("hide", hi.value); renderNC() };
  }
  function ncMatch(snap) { var i = -1; NC.list.forEach(function (r, k) { if (i < 0 && r.cd.call === snap.call && (!r.cd.form || r.cd.form === snap.form)) i = k }); return i >= 0 ? i + 1 : 0 }
  // ---------- call sheet mode: the uploaded sheet on screen, tap a play ----------
  var GS_Z = 1;
  try { GS_Z = +localStorage.getItem("solutions-gsz" + (typeof NS === "string" ? NS : "")) || 1 } catch (e) {}
  // view settings (Settings → This device → Call sheet view): open = "w" fit width | "all" fit whole sheet | "keep" last zoom
  var GS_V = { open: "all", min: 0, full: false, go: true, back: true }, GS_VKEY = "solutions-gsview" + (typeof NS === "string" ? NS : "");
  try { var gsv0 = JSON.parse(localStorage.getItem(GS_VKEY) || "null"); if (gsv0) Object.keys(GS_V).forEach(function (k) { if (gsv0[k] != null) GS_V[k] = gsv0[k] }) } catch (e) {}
  var GS_FIT = GS_V.open === "keep" ? null : GS_V.open, GS_F = 1, GS_FULL = false, GS_WAS = false, GS_TEMP = null;
  function gsvSave() { try { localStorage.setItem(GS_VKEY, JSON.stringify(GS_V)) } catch (e) {} }
  function gsFull(on) { GS_FULL = !!on; GS_TEMP = null; document.body.classList.toggle("gs-full", GS_FULL); renderGrid() }
  // Fit: keep each column's share of the width, let long play names wrap, and use the biggest text that fits.
  // "w" = never scroll sideways; "all" = the whole sheet on screen (text gets smaller if it has to).
  var GS_CACHE = null;
  function gsFitApply() {
    var g = $("gsGrid"), w = $("gsWrap"); if (!g || !w) return;
    g.classList.remove("fitw"); g.style.width = "";
    var fb = $("gsFit"); fb.setAttribute("aria-pressed", GS_FIT ? "true" : "false"); fb.textContent = GS_FIT === "all" ? "Fit: whole" : GS_FIT === "w" ? "Fit: width" : "Fit";
    var G = S.sheetGrid; if (!GS_FIT || !G || !G.cells) return;
    var cw = w.clientWidth, ch = GS_FULL ? w.clientHeight : Math.round(window.innerHeight * .78) - 2; if (!cw) return;
    var key = [GS_FIT, cw, GS_FIT === "all" ? ch : 0, G.cols, G.cells.length, GS_V.min].join("|"), c = GS_CACHE && GS_CACHE.key === key ? GS_CACHE : null;
    if (!c) {
      var tr = getComputedStyle(g).gridTemplateColumns.split(" ").map(parseFloat).filter(function (x) { return x > 0 });
      if (tr.length !== G.cols) tr = []; for (var q = tr.length; q < G.cols; q++) tr.push(1);
      c = { key: key, tpl: tr.map(function (x) { return "minmax(0, " + Math.round(x) + "fr)" }).join(" "), natural: g.scrollWidth <= cw + 1 && (GS_FIT !== "all" || g.offsetHeight <= ch), f: 12 };
    }
    if (c.natural) { GS_CACHE = c; GS_F = 1; return }   // already fits as it is
    g.classList.add("fitw"); g.style.width = "100%"; g.style.gridTemplateColumns = c.tpl;
    if (!GS_CACHE || GS_CACHE.key !== key) {
      var kids = g.children, btns = g.querySelectorAll("button"), fits = function (f) {
        g.style.fontSize = f + "px"; if (GS_FIT === "all" && g.offsetHeight > ch) return false;
        for (var i = 0; i < kids.length; i++) if (kids[i].scrollWidth > kids[i].clientWidth + 1) return false;
        for (i = 0; i < btns.length; i++) if (btns[i].scrollWidth > btns[i].clientWidth) return false; return true;
      };
      g.classList.add("gsmeas");   // while measuring, a word may not be split: the text shrinks instead
      var lo = 3, hi = 13; while (hi - lo > .4) { var mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid }
      g.classList.remove("gsmeas");
      c.f = Math.max(Math.floor(lo * 2) / 2, +GS_V.min || 7);   // never smaller than 7px: past that, long names split instead
      GS_CACHE = c;
    }
    g.style.fontSize = c.f + "px"; GS_F = c.f / 12;
  }
  function gsHex(h) { return h ? "#" + h : "" }
  function gsY(h) { var L = [0, 2, 4].map(function (i) { var v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }); return .2126 * L[0] + .7152 * L[1] + .0722 * L[2] }
  function gsCR(a, b) { var x = gsY(a), y = gsY(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
  function gsDark(h) { if (!h) return false; var L = [0, 2, 4].map(function (i) { var v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }), Y = .2126 * L[0] + .7152 * L[1] + .0722 * L[2]; return 1.05 / (Y + .05) > (Y + .05) / .05 }
  function gsCellVariants(cell) {
    var box = SHEET[cell.b]; if (!box) return [];
    var t = String(cell.v).toUpperCase(), d = null, m = t.match(/^(\d+(?:\s*-\s*\d+)?\+?)\s*:\s*(.*)$/); if (m) { d = m[1].replace(/\s/g, ""); t = m[2] } if (!t) return [];
    var out = [], seen = {};
    csExpand(t).forEach(function (p) { otVariants(box, { t: p.t, g: p.g, c: "w", d: d }).forEach(function (v) {
      var extra = v.form && box.form && v.form !== box.form && v.form.indexOf(box.form + " ") === 0 ? v.form.slice(box.form.length + 1) : "";
      v.short = (box.kind === "sit" && v.form ? v.form + " " : "") + v.call + (extra ? " · " + extra : "") + (v.motion ? " · " + v.motion : "") + (v.rpo ? " · " + v.rpo : "");
      if (!seen[v.short]) { seen[v.short] = 1; out.push(v) }
    }) });
    return out;
  }
  function renderGrid() {
    var on = S.inMode === "sheet", G = S.sheetGrid;
    if (on && !GS_WAS) { GS_FIT = GS_V.open === "keep" ? null : GS_V.open; if (GS_V.full && G && G.cells) GS_FULL = true }   // just opened: apply this device's settings
    GS_WAS = on; if (!on) { GS_FULL = false; GS_TEMP = null }
    // after a tap sent us to the result: come back once that play is logged and the ball is spotted
    if (on && GS_TEMP != null && GS_V.back && S.snaps.length > GS_TEMP && !pendingSnap() && !S.tryPending && S.cur.ready !== false) { GS_TEMP = null; GS_FULL = true }
    if (LOCK.on) { GS_FULL = false; GS_TEMP = null }   // a view-only account couldn't tap Exit
    document.body.classList.toggle("gs-full", GS_FULL);
    $("gsFullB").setAttribute("aria-pressed", GS_FULL ? "true" : "false"); $("gsFullB").textContent = GS_FULL ? "✕ Exit" : "⛶ Full screen";
    $("gsGo").hidden = !(on && GS_FULL && pick.call);
    $("imFull").setAttribute("aria-pressed", on ? "false" : "true"); $("imSheet").setAttribute("aria-pressed", on ? "true" : "false");
    $("gsPanel").hidden = !on; $("fullInPanel").hidden = on;
    $("imNote").innerHTML = on && !G ? "<button type='button' class='jump' data-jump='callsheet'>Upload this week's call sheet in This week → Call sheet</button> to see it here." : "";
    if (!on) return;
    renderGsHits();
    $("gsPick").textContent = pick.call ? ((pick.form ? pick.form + " " : "") + pick.call + (pick.motion ? " · " + pick.motion : "") + (pick.rpo ? " · " + pick.rpo : "")) : "Tap a play";
    var g = $("gsGrid"); g.innerHTML = "";
    if (!G || !G.cells) { g.innerHTML = "<div style='padding:14px'>No call sheet layout yet. <button type='button' class='jump' data-jump='callsheet'>This week → Call sheet → Upload this week's call sheet (.xlsx)</button></div>"; return }
    var Z = GS_FIT ? 1 : GS_Z; g.style.zoom = ""; g.style.width = "";
    g.style.gridTemplateColumns = "repeat(" + G.cols + ", minmax(" + Math.round(120 * Z) + "px, auto))"; g.style.fontSize = Math.round(12 * Z) + "px";
    var keys = sitKeys(S.cur), sitBox = {}; SHEET.forEach(function (b, i) { if (b.kind === "sit" && keys.indexOf(b.key) >= 0) sitBox[i] = 1 });
    var heads = G.cells.filter(function (c) { return c.h });
    $("gsSit").textContent = Object.keys(sitBox).length ? "· " + Object.keys(sitBox).map(function (i) { return SHEET[i].name }).join(", ") + " is up" : "";
    G.cells.forEach(function (c) {
      var el = document.createElement("div"); el.style.gridRow = (c.r + 1) + " / span " + c.rs; el.style.gridColumn = (c.c + 1) + " / span " + c.cs;
      if (c.f) { el.style.background = gsHex(c.f); var auto = gsDark(c.f) ? "#fff" : "#000"; el.style.color = c.fc && gsCR(c.fc, c.f) >= 3 ? gsHex(c.fc) : auto }
      if (c.h) {
        el.className = "gh"; el.textContent = c.v;
        var hb = SHEET.map(function (b, i) { return i }).filter(function (i) { return sitBox[i] && SHEET[i].name.indexOf(String(c.v).toUpperCase()) === 0 });
        if (hb.length) el.classList.add("sit-on");
      } else if (c.b != null && SHEET[c.b]) {
        el.className = "gc k-" + (c.k || "scr"); if (sitBox[c.b]) el.classList.add("sit-on");
        var vs = gsCellVariants(c);
        if (!vs.length) el.textContent = c.v;
        var grp = [], gi = {};
        vs.forEach(function (v) { var key = v.call + "|" + (v.motion || "") + "|" + (v.rpo || ""); if (gi[key] == null) { gi[key] = grp.length; grp.push({ v: v, all: [] }) } grp[gi[key]].all.push(v) });
        grp.forEach(function (gr) {
          var all = gr.all, v0 = all[0], base = SHEET[c.b].form || "", extra = function (v) { return v.form && base && v.form.indexOf(base + " ") === 0 ? v.form.slice(base.length + 1) : (v.form || "—") };
          var cur = all.filter(function (v) { return pick.call === v.call && pick.form === v.form && (pick.motion || null) === v.motion && (pick.rpo || null) === v.rpo })[0];
          var lab = (SHEET[c.b].kind === "sit" && v0.form ? v0.form + " " : "") + v0.call + (v0.motion ? " · " + v0.motion : "") + (v0.rpo ? " · " + v0.rpo : "");
          if (all.length === 1) lab = v0.short;
          lab = lab.replace(/\s*\(Q\)/g, "").replace(/\s+/g, " ").trim();
          var n = all.reduce(function (t, v) { return t + usedCount(v.call, v.form) }, 0), b = document.createElement("button");
          b.type = "button"; if (all.length > 1) b.setAttribute("data-noadv", "1"); b.className = "k-" + (c.k || "scr"); b.setAttribute("aria-pressed", cur ? "true" : "false"); b.title = all.map(function (v) { return v.label }).join(" / ");
          b.innerHTML = (v0.d ? "<span class='d'>" + esc(v0.d) + "</span>" : "") + esc(lab) + "" + (n ? "<span class='n'>×" + n + "</span>" : "");
          var setV = function (v) { pick.mull = false; pick.form = v.form || pick.form; pick.call = v.call; pick.callType = "sheet"; pick.motion = v.motion; pick.rpo = v.rpo; if (all.length > 1 && base) { S.gsMod = S.gsMod || {}; S.gsMod[base] = extra(v) } renderChips() };
          b.addEventListener("click", function () {
            if (cur) { pick.call = null; pick.callType = null; pick.motion = null; pick.rpo = null; renderChips(); return }
            var last = base && S.gsMod && S.gsMod[base], pf = all.filter(function (v) { return pick.form && v.form === pick.form })[0] || all.filter(function (v) { return last && extra(v) === last })[0] || all[0];
            setV(pf);
          });
          el.appendChild(b);
          if (all.length > 1) {
            var ch = document.createElement("span"); ch.className = "gsch"; var lastM = base && S.gsMod && S.gsMod[base];
            all.forEach(function (v) { var x = document.createElement("button"); x.type = "button"; x.textContent = extra(v); x.setAttribute("aria-pressed", v === cur ? "true" : "false"); if (!cur && lastM && extra(v) === lastM) x.className = "last"; x.addEventListener("click", function () { setV(v) }); ch.appendChild(x) });
            el.appendChild(ch);
          }
        });
      } else { el.className = "gx"; el.textContent = c.v }
      g.appendChild(el);
    });
    $("gsPick").textContent = pick.call ? ((pick.form ? pick.form + " " : "") + pick.call + (pick.motion ? " · " + pick.motion : "") + (pick.rpo ? " · " + pick.rpo : "")) : "Tap a play";
    gsFitApply();
  }
  // ---------- Simple mode: one question at a time ----------
  // A per-device way to show the Chart inputs. It uses the same buttons and the same pick/log code as Full input,
  // so a snap charted here is identical to one charted there.
  var SM = { on: false, step: 1, n: null }, SM_KEY = "solutions-simple" + (typeof NS === "string" ? NS : "");
  var SM_Q = ["", "Where is the ball?", "What formation?", "What play?", "What is the defense in?", "What happened?"];
  function smSaved() { try { return localStorage.getItem(SM_KEY) === "1" } catch (e) { return false } }
  function smSet(on) { try { localStorage.setItem(SM_KEY, on ? "1" : "0") } catch (e) {} SM.step = 1; SM.n = null; smSync() }
  function smStep(n) { if (n === 4 && dlLive()) n = SM.step < 4 ? 5 : 3;   // their defense is charted on another device
    SM.step = Math.max(1, Math.min(5, n)); if (SM.step <= 4) SM.skipD = false; var vc = $("v-chart"); vc.classList.remove("sm-mot", "sm-rpo"); smSync(); try { window.scrollTo(0, 0) } catch (e) {} }
  function smSync() {
    var vc = $("v-chart"), bar = $("smBar"); if (!vc || !bar) return;
    var live = dlLive(); document.body.classList.toggle("dl-live", live);
    // while a device is on their defense, a charting device shares the call it has picked for the coming play so the defense screen can show it
    if (live && !SY.applying && dlCanBake()) {
      var np = pick.call ? { n: S.snaps.length + 1 } : null;   // only once a play is picked: the formation alone carries over from the last snap
      if (np) ["form", "motion", "call"].forEach(function (k) { if (pick[k]) np[k] = pick[k] });
      if (np && JSON.stringify(np) !== JSON.stringify(S.np || null)) { S.np = np; DL.npMine = true; save() }
      else if (!np && DL.npMine && S.np) { delete S.np; DL.npMine = false; save() }
    }
    dlDraw();
    SM.on = smSaved(); vc.classList.toggle("simple", SM.on); bar.hidden = !SM.on;
    $("imSimple").setAttribute("aria-pressed", SM.on ? "true" : "false");
    if (!SM.on) { vc.removeAttribute("data-step"); vc.classList.remove("sm-catch"); $("smCatch").hidden = true; SM.cat = null; return }
    $("imFull").setAttribute("aria-pressed", "false"); $("imSheet").setAttribute("aria-pressed", "false");
    if (SM.n != null && S.snaps.length > SM.n) { SM.step = 1; vc.classList.remove("sm-mot", "sm-rpo") }   // a snap was logged: start the next one
    SM.n = S.snaps.length;
    if (live && SM.step === 4) SM.step = 5;
    vc.setAttribute("data-step", SM.step);
    $("smStepTxt").textContent = live ? "Step " + (SM.step === 5 ? 4 : SM.step) + " of 4 · defense on another device" : "Step " + SM.step + " of 5";
    $("smQ").textContent = SM_Q[SM.step];
    var sum = "";
    if (SM.step === 1) sum = pendingSnap() ? "Tap the field where the last play ended, or No gain" : "Tap the field if the ball isn't where it shows, then Next";
    else if (SM.step === 2) sum = "Tap the formation";
    else if (SM.step === 3) sum = (pick.form || "") + (pick.form ? " · " : "") + "tap the play";
    else if (SM.step === 4) { var dn = smDefNow(); sum = dn ? dn : "Tap what you see, or Skip for now" }
    else sum = [pick.form, pick.call, pick.motion, pick.rpo].filter(Boolean).join(" · ") + " · tap the result, then the player";
    $("smSum").textContent = sum;
    $("smBack").style.display = SM.step > 1 ? "" : "none";
    // step 1 waits for the last play's spot: the next snap can't be logged until the ball is spotted
    var nx = $("smNext"), show = (SM.step === 1 && !pendingSnap()) || (SM.step === 2 && !!pick.form) || (SM.step === 3 && !!pick.call) || SM.step === 4;
    nx.style.display = show ? "" : "none";
    nx.textContent = SM.step === 2 && pick.form ? "Same ▶" : "Next ▶";
    var mh = $("smMotH").querySelector("small"), rh = $("smRpoH").querySelector("small");
    if (mh) mh.textContent = (pick.motion || "none") + " · tap to change"; if (rh) rh.textContent = (pick.rpo || "none") + " · tap to change";
    $("smSkip").style.display = SM.step === 4 ? "" : "none";
    // plays logged without a defense: ask once when the ball goes over, and keep a reminder on step 1
    var miss = smMissing(), mb = $("smMiss");
    mb.hidden = !(miss.length && SM.step === 1); mb.textContent = "Defense missing on " + miss.length + " play" + (miss.length === 1 ? "" : "s") + " · fill in";
    if (SM.cat && !miss.length) SM.cat = null;
    if (!SM.cat && !S.tryPending && SM.asked !== S.cur.series && !live) {
      if (miss.some(function (x) { return x.series < S.cur.series })) { SM.asked = S.cur.series; SM.cat = { n: miss[0].n, v: {} } }
      else if (!miss.length) SM.asked = S.cur.series;
    }
    smLooksDraw();
    vc.classList.toggle("sm-catch", !!SM.cat); $("smCatch").hidden = !SM.cat;
    if (SM.cat) smCatDraw();
  }
  // Looks the defense has shown tonight, most used first, so a whole look is one tap
  function smLookTxt(l) {
    var a = S.dmode === "full" ? [l.front, l.cov ? (/^\d$/.test(l.cov) ? "Cov " + l.cov : l.cov) : null] : [l.shell, l.box ? l.box + " in box" : null];
    return a.filter(Boolean).concat(l.blitz && l.blitz !== "No" ? (S.dmode === "full" ? l.blitz : "pressure") : []).join(" · ");
  }
  function smLooks() {
    var by = {}, out = [], full = S.dmode === "full", last = null;
    S.snaps.forEach(function (x) {
      if (x.needD) return; var l = full ? { front: x.front || null, cov: x.cov || null } : { shell: x.shell || null, box: x.box || null };
      if (!(l.front || l.cov || l.shell || l.box)) return; l.blitz = x.blitz || "No";
      var k = JSON.stringify(l); if (!by[k]) { by[k] = l; l.n = 0; out.push(l) } by[k].n++; by[k].at = x.n; last = by[k];
    });
    out.sort(function (a, b) { return b.n - a.n || b.at - a.at });
    return { last: last, top: out.slice(0, 4) };
  }
  function smLookSet(l) { ["shell", "box", "front", "cov"].forEach(function (k) { if (k in l) pick[k] = l[k] }); pick.blitz = l.blitz || "No" }
  function smLooksDraw() {
    var el = $("smLooks"), L = smLooks(); el.innerHTML = ""; el.hidden = !(SM.on && SM.step === 4 && L.last); if (el.hidden) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "same"; b.id = "smSame"; b.innerHTML = "Same as last play<small></small>"; b.lastChild.textContent = smLookTxt(L.last);
    b.addEventListener("click", function () { smLookSet(L.last); smStep(5) }); el.appendChild(b);
    if (L.top.length > 1) {
      var h = document.createElement("h3"); h.innerHTML = "Looks tonight <small>one tap</small>"; el.appendChild(h);
      var row = document.createElement("div"); row.className = "chips"; el.appendChild(row);
      L.top.forEach(function (l) {
        var c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.textContent = smLookTxt(l);
        var sm = document.createElement("small"); sm.textContent = "×" + l.n; c.appendChild(sm);
        c.addEventListener("click", function () { smLookSet(l); smStep(5) }); row.appendChild(c);
      });
    }
  }
  function dlLookOf(key, sn) {
    var d = dlE()[key] || (sn && sn.id && dlE()[sn.id]); if (d) return d;
    if (sn && !sn.needD && (sn.shell || sn.box || sn.front || sn.cov)) return { shell: sn.shell, box: sn.box, front: sn.front, cov: sn.cov, blitz: sn.blitz || "No" };
    return null;
  }
  function dlPut(key, look) {
    var d = {}; DLK.forEach(function (k) { if (look[k] != null) d[k] = look[k] }); if (!d.blitz) d.blitz = "No"; d.v = Date.now();
    if (!S.dl) S.dl = {}; if (!S.dl.e) S.dl.e = {}; S.dl.e[key] = d; S.dl.on = today(); DL.last = d; DL.mine[key] = d; delete DL.gone[key];
    save(); renderChips();
  }
  function dlDraw() {
    var el = $("dlPanel"); if (!el) return; var mine = dlMine(); el.hidden = !mine; if (!mine) return;
    var e = dlE(), dirty = false;
    // a look sent before the snap moves onto its play once that play has been logged
    Object.keys(e).forEach(function (k) { var m = /^n(\d+)$/.exec(k); if (!m) return; var sn = S.snaps[+m[1] - 1]; if (sn && sn.id) { if (!e[sn.id]) { e[sn.id] = e[k]; DL.mine[sn.id] = e[k] } delete e[k]; delete DL.mine[k]; DL.gone[k] = true; dirty = true } else if (+m[1] > S.snaps.length + 1) { delete e[k]; delete DL.mine[k]; DL.gone[k] = true; dirty = true } });
    if (!S.dl || S.dl.on !== today()) { if (!S.dl) S.dl = {}; if (!S.dl.e) S.dl.e = {}; S.dl.on = today(); dirty = true }
    if (dirty) save();
    if (DL.edit && DL.editN !== S.snaps.length) DL.edit = null;   // a new play was logged: back to the next play so a tap can't land on the old one
    var esn = DL.edit ? S.snaps.filter(function (x) { return x.id === DL.edit })[0] : null; if (!esn) DL.edit = null;
    clearTimeout(DL.idle); if (esn) DL.idle = setTimeout(function () { if (DL.edit) { DL.edit = null; renderChips() } }, 12000);   // and after 12 seconds with no taps
    el.classList.toggle("fixing", !!esn);
    var key = esn ? esn.id : "n" + (S.snaps.length + 1), cur = dlLookOf(key, esn) || {};
    var set = function (look) { dlPut(key, look); if (esn) { DL.edit = null; renderChips() } };
    var lastSn = S.snaps[S.snaps.length - 1], npc = !esn && S.np && S.np.n === S.snaps.length + 1 ? S.np : null;
    var mk = function (tag, cls, txt) { var x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x };
    el.innerHTML = "";
    var head = mk("div", "dlhead"); el.appendChild(head);
    head.appendChild(mk("div", "smstep", esn ? "Fixing play " + esn.n : "Their defense · next play"));
    head.appendChild(mk("div", "smq", esn ? ddLabel(esn) + " · " + callText(esn) : (S.cur.dn ? ddText(S.cur) : "Start of series")));
    if (!esn) {
      var cl = mk("div", "dlcall"); cl.id = "dlCall"; cl.appendChild(mk("span", "", "This play")); cl.appendChild(mk("b", npc ? "" : "wait", npc ? callText(npc) : "waiting on the call")); head.appendChild(cl);
      if (lastSn) { var pl = mk("div", "dlcall prev"); pl.id = "dlPrev"; pl.appendChild(mk("span", "", "Last play")); pl.appendChild(mk("b", "", callText(lastSn) + " · " + (lastSn.res || "") + (lastSn.td ? " TD" : lastSn.gain == null ? "" : (lastSn.gain > 0 ? " +" : " ") + lastSn.gain))); head.appendChild(pl) }
    }
    var has = cur.shell || cur.box || cur.front || cur.cov;
    head.appendChild(mk("div", "dlnow" + (has ? " ok" : ""), has ? "✓ " + smLookTxt(cur) + (cur.blitz && cur.blitz !== "No" ? "" : " · no pressure") : (esn ? "No look on this play yet" : "Tap the look. It attaches to the play when the charter logs it.")));
    if (esn) { var bk = mk("button", "btn primary", "Done · back to the next play"); bk.type = "button"; bk.id = "dlDone"; bk.addEventListener("click", function () { DL.edit = null; renderChips() }); head.appendChild(bk) }
    else if (dlE()[key]) { var cb = mk("button", "btn", "Clear this look"); cb.type = "button"; cb.id = "dlClear"; cb.addEventListener("click", function () { delete S.dl.e[key]; delete DL.mine[key]; DL.gone[key] = true; DL.last = null; save(); renderChips() }); head.appendChild(cb) }
    // fast (shell / box / pressure) or full (front / coverage / named blitz): one setting for the whole game
    var mode = mk("div", "dlmode"); mode.appendChild(mk("span", "", "Detail")); el.appendChild(mode);
    [["fast", "Fast"], ["full", "Full"]].forEach(function (m) {
      var b = mk("button", "chip", m[1]); b.type = "button"; b.dataset.dm = m[0]; b.setAttribute("aria-pressed", (S.dmode === "full" ? "full" : "fast") === m[0] ? "true" : "false");
      b.addEventListener("click", function () { if ((S.dmode === "full" ? "full" : "fast") === m[0]) return; S.dmode = m[0]; DL.last = null; save(); renderAll(); toast(m[0] === "full" ? "Full: front, coverage and blitz, on every device" : "Fast: shell, box and pressure, on every device") });
      mode.appendChild(b);
    });
    var L = smLooks(), lastLook = DL.last || L.last;
    if (lastLook && !smLookTxt(lastLook)) lastLook = null;
    if (lastLook) {
      var sb = mk("button", "same"); sb.type = "button"; sb.id = "dlSame"; sb.innerHTML = "Same as last play<small></small>"; sb.lastChild.textContent = smLookTxt(lastLook) || "";
      sb.addEventListener("click", function () { set(lastLook) }); el.appendChild(sb);
    }
    if (L.top.length > 1) {
      var lr = mk("div", "chips lk"); el.appendChild(lr);
      L.top.forEach(function (l) { var c = mk("button", "chip", smLookTxt(l)); c.type = "button"; c.appendChild(mk("small", "", "×" + l.n)); c.addEventListener("click", function () { set(l) }); lr.appendChild(c) });
    }
    var secs = S.dmode === "full"
      ? [["Their front", "front", list("front")], ["Coverage", "cov", list("cov"), function (v) { return /^\d$/.test(v) ? "Cov " + v : v }], ["Pressure", "blitz", ["No"].concat(list("blitz"))]]
      : [["Shell", "shell", ["1-HIGH", "2-HIGH", "ZERO"]], ["Box", "box", ["5", "6", "7", "8"], function (v) { return v + " in box" }], ["Pressure", "blitz", ["No", "Yes"]]];
    secs.forEach(function (sc) {
      el.appendChild(mk("h3", "", sc[0])); var row = mk("div", "chips"); row.dataset.dk = sc[1]; el.appendChild(row);
      sc[2].forEach(function (v) {
        var b = mk("button", "chip", sc[3] ? sc[3](v) : v); b.type = "button"; b.dataset.v = v;
        b.setAttribute("aria-pressed", (cur[sc[1]] || (sc[1] === "blitz" && has ? "No" : null)) === v ? "true" : "false");
        b.addEventListener("click", function () { var n = {}; DLK.forEach(function (k) { if (cur[k] != null) n[k] = cur[k] }); n[sc[1]] = v; dlPut(key, n) });
        row.appendChild(b);
      });
    });
    var rec = S.snaps.slice(-8).reverse(), miss = S.snaps.filter(function (x) { return !dlLookOf(x.id, x) }).length;
    el.appendChild(mk("h3", "", "Plays so far" + (miss ? " · " + miss + " with no look" : "")));
    var lst = mk("div", "dllist"); el.appendChild(lst);
    if (!rec.length) lst.appendChild(mk("div", "note", "Nothing logged yet. Plays show up here as the offense charter logs them."));
    rec.forEach(function (x) {
      var lk = dlLookOf(x.id, x), b = mk("button", "dlrow" + (lk ? "" : " miss") + (x.id === DL.edit ? " on" : "")); b.type = "button"; b.dataset.n = x.n;
      b.appendChild(mk("b", "", "#" + x.n)); b.appendChild(mk("span", "", ddLabel(x) + " · " + callText(x) + " · " + (x.res || "") + (x.td ? " TD" : x.gain == null ? "" : (x.gain > 0 ? " +" : " ") + x.gain)));
      b.appendChild(mk("em", "", lk ? smLookTxt(lk) || "—" : "no look · tap to add"));
      b.addEventListener("click", function () { DL.edit = x.id === DL.edit ? null : x.id; DL.editN = S.snaps.length; renderChips(); try { window.scrollTo(0, 0) } catch (e2) {} });
      lst.appendChild(b);
    });
    var ch = mk("button", "btn", "Change role"); ch.type = "button"; ch.style.marginTop = "14px"; ch.addEventListener("click", function () { roleOpen() }); el.appendChild(ch);
  }
  function smMissing() { return S.snaps.filter(function (x) { return x.needD }) }
  function smDefNow() {
    var a = S.dmode === "full" ? [pick.front, pick.cov ? (/^\d$/.test(pick.cov) ? "Cov " + pick.cov : pick.cov) : null] : [pick.shell, pick.box ? pick.box + " in box" : null];
    a = a.filter(Boolean); if (!a.length) return "";
    return a.concat(pick.blitz && pick.blitz !== "No" ? "pressure" : "no pressure").join(" · ");
  }
  function smCatDraw() {
    var miss = smMissing(), sn = miss.filter(function (x) { return x.n === SM.cat.n })[0] || miss[0];
    if (!sn) { SM.cat = null; return } SM.cat.n = sn.n;
    $("smcN").textContent = "Defense catch-up · " + miss.length + " play" + (miss.length === 1 ? "" : "s") + " left";
    var g = sn.gain == null ? "" : (sn.gain > 0 ? " +" : " ") + sn.gain;
    $("smcPlay").textContent = "Play " + sn.n + " · " + (sn.qtr === 5 ? "OT" : "Q" + sn.qtr) + " · " + ddLabel(sn) + " · " + callText(sn) + " · " + (sn.res || "") + (sn.td ? " TD" : g);
    var body = $("smcBody"); body.innerHTML = "";
    var L = smLooks().top; if (L.length) {
      var lh = document.createElement("h3"); lh.innerHTML = "Looks tonight <small>one tap saves it</small>"; body.appendChild(lh);
      var lr = document.createElement("div"); lr.className = "chips lk"; body.appendChild(lr);
      L.forEach(function (l) {
        var c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.textContent = smLookTxt(l);
        var sm = document.createElement("small"); sm.textContent = "×" + l.n; c.appendChild(sm);
        c.addEventListener("click", function () { SM.cat.v = { shell: l.shell, box: l.box, front: l.front, cov: l.cov, blitz: l.blitz }; smCatDone(true) }); lr.appendChild(c);
      });
    }
    var secs = S.dmode === "full"
      ? [["Their front", "front", list("front")], ["Coverage", "cov", list("cov"), function (v) { return /^\d$/.test(v) ? "Cov " + v : v }], ["Pressure", "blitz", ["No"].concat(list("blitz"))]]
      : [["Shell", "shell", ["1-HIGH", "2-HIGH", "ZERO"]], ["Box", "box", ["5", "6", "7", "8"], function (v) { return v + " in box" }], ["Pressure", "blitz", ["No", "Yes"]]];
    secs.forEach(function (sc) {
      var h = document.createElement("h3"); h.textContent = sc[0]; body.appendChild(h);
      var row = document.createElement("div"); row.className = "chips"; body.appendChild(row);
      sc[2].forEach(function (v) {
        var b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = sc[3] ? sc[3](v) : v;
        b.setAttribute("aria-pressed", SM.cat.v[sc[1]] === v ? "true" : "false");
        b.addEventListener("click", function () { SM.cat.v[sc[1]] = SM.cat.v[sc[1]] === v ? null : v; smCatDraw() });
        row.appendChild(b);
      });
    });
  }
  function smCatDone(known) {
    if (!SM.cat) return;
    var sn = S.snaps.filter(function (x) { return x.n === SM.cat.n && x.needD })[0], v = SM.cat.v;
    if (!sn) { SM.cat = null; smSync(); return }
    if (known) {
      if (!(v.shell || v.box || v.front || v.cov || v.blitz)) { toast("Tap what the defense was in, or Don't know"); return }
      ["shell", "box", "front", "cov"].forEach(function (k) { if (v[k]) sn[k] = v[k] });
      sn.blitz = v.blitz || "No";
    }
    delete sn.needD;
    try { qTag(sn) } catch (e) {}
    var left = smMissing(); SM.cat = left.length ? { n: left[0].n, v: {} } : null;
    save(); renderAll(); try { window.scrollTo(0, 0) } catch (e) {}
    if (!left.length) toast("Defense is caught up");
  }
  function smWire() {
    $("imSimple").addEventListener("click", function () { smSet(true); renderChips() });
    $("imFull").addEventListener("click", function () { smSet(false) }); $("imSheet").addEventListener("click", function () { smSet(false) });
    $("smNext").addEventListener("click", function () { smStep(SM.step + 1) });
    $("smSkip").addEventListener("click", function () { smStep(5); SM.skipD = true });
    $("smMiss").addEventListener("click", function () { var m = smMissing(); if (m.length) { SM.cat = { n: m[0].n, v: {} }; smSync(); try { window.scrollTo(0, 0) } catch (e) {} } });
    $("smcSave").addEventListener("click", function () { smCatDone(true) }); $("smcDk").addEventListener("click", function () { smCatDone(false) });
    $("smcLater").addEventListener("click", function () { SM.cat = null; smSync() }); $("smBack").addEventListener("click", function () { smStep(SM.step - 1) });
    $("smMotH").addEventListener("click", function () { if (SM.on) $("v-chart").classList.toggle("sm-mot") });
    $("smRpoH").addEventListener("click", function () { if (SM.on) $("v-chart").classList.toggle("sm-rpo") });
    $("csForms").addEventListener("click", function (e) { if (SM.on && SM.step === 2 && e.target.closest("button")) smStep(3) });
    ["csPlays", "cRun", "cPass", "cRpo"].forEach(function (id) { $(id).addEventListener("click", function (e) { if (SM.on && SM.step === 3 && e.target.closest("button") && pick.call) smStep(4) }) });
    // these two have their own handlers wired later, so look after they've run
    $("mullBtn").addEventListener("click", function () { setTimeout(function () { if (SM.on && SM.step < 4 && pick.call) smStep(4) }, 0) });
    $("frzBtn").addEventListener("click", function () { setTimeout(function () { if (SM.on && SM.step < 4 && pick.callType === "freeze") smStep(4) }, 0) });
  }
  function gsWire() {
    $("gsMull").addEventListener("click", function () { $("mullBtn").click() });
    $("imFull").addEventListener("click", function () { S.inMode = "full"; save(); renderChips() });
    $("imSheet").addEventListener("click", function () { S.inMode = "sheet"; save(); renderChips() });
    smWire();
    var z = function (d) { if (GS_FIT) { GS_Z = Math.round(GS_F * 10) / 10; GS_FIT = null } GS_Z = Math.max(.3, Math.min(2, Math.round((GS_Z + d) * 10) / 10)); try { localStorage.setItem("solutions-gsz" + (typeof NS === "string" ? NS : ""), GS_Z) } catch (e) {} renderGrid() };
    $("gsZo").addEventListener("click", function () { z(-.1) }); $("gsZi").addEventListener("click", function () { z(.1) });
    $("gsFit").addEventListener("click", function () { GS_FIT = GS_FIT === "w" ? "all" : GS_FIT === "all" ? "w" : (GS_V.open === "w" ? "w" : "all"); renderGrid() });
    $("gsFullB").addEventListener("click", function () { gsFull(!GS_FULL) });
    var toRes = function () { GS_FULL = false; GS_TEMP = S.snaps.length; renderGrid(); setTimeout(function () { try { $("cRes").scrollIntoView({ block: "center" }) } catch (e) {} }, 40) };
    $("gsGo").addEventListener("click", toRes);
    // full screen: a tapped play goes straight to the result (plays with a formation choice wait for the choice or Result ▶)
    $("gsGrid").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b || !GS_FULL || !GS_V.go || b.hasAttribute("data-noadv")) return; setTimeout(function () { if (GS_FULL && pick.call) toRes() }, 0) });
    var rt = null; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { if (S.inMode === "sheet" && GS_FIT) renderGrid() }, 120) });
    $("gsvOpen").value = GS_V.open; $("gsvMin").value = String(GS_V.min); $("gsvFull").checked = !!GS_V.full; $("gsvGo").checked = !!GS_V.go; $("gsvBack").checked = !!GS_V.back;
    var sv = function () { GS_V.open = $("gsvOpen").value; GS_V.min = +$("gsvMin").value; GS_V.full = $("gsvFull").checked; GS_V.go = $("gsvGo").checked; GS_V.back = $("gsvBack").checked; gsvSave(); GS_FIT = GS_V.open === "keep" ? null : GS_V.open; GS_WAS = false; toast("Call sheet view saved") };
    ["gsvOpen", "gsvMin", "gsvFull", "gsvGo", "gsvBack"].forEach(function (id) { $(id).addEventListener("change", sv) });
  }
  var SIT_GROUP = "SITUATION PLAYS";
  function formSections() { return SHEET.map(function (x, i) { return [x, i] }).filter(function (p) { return p[0].kind === "form" }) }
  function renderSheet() {
    var q = ($("csSearch").value || "").trim().toUpperCase();
    var fr = $("csForms"); fr.innerHTML = "";
    var groups = formSections().map(function (p) { return { label: p[0].name === "12 P (TEXAS)" ? "TEXAS (12P)" : p[0].name, idx: [p[1]] } });
    groups.push({ label: SIT_GROUP, idx: SHEET.map(function (x, i) { return x.kind === "sit" ? i : -1 }).filter(function (i) { return i >= 0 }) });
    if (pick.sec == null) pick.sec = 0;
    groups.forEach(function (g, gi) {
      var b = document.createElement("button"); b.className = "chip fm"; b.textContent = g.label;
      b.setAttribute("aria-pressed", !q && pick.sec === gi ? "true" : "false");
      b.addEventListener("click", function () {
        pick.sec = gi; $("csSearch").value = "";
        var sec = SHEET[g.idx[0]]; if (g.label !== SIT_GROUP && sec.form) pick.form = sec.form;
        if (pick.call && g.label !== SIT_GROUP) { pick.call = null; pick.callType = null }
        renderChips();
      });
      fr.appendChild(b);
    });
    var pr = $("csPlays"); pr.innerHTML = "";
    addBox("csAdd", q);
    if (q) {
      $("csSecName").textContent = "matches for “" + q.toLowerCase() + "”";
      sheetSearch(q).forEach(function (h) { pr.appendChild(otChip(h.v)) });
      if (!pr.childNodes.length) pr.innerHTML = "<p class='note'>Not on the sheet. Add it below, or use “Not on the sheet”.</p>";
      return;
    }
    var g = groups[pick.sec] || groups[0];
    $("csSecName").textContent = g.label === SIT_GROUP ? "3rd down, 2nd 8+, tight zone, 2-pt, 4th" : "";
    var only2 = S.tryPending && g.label === SIT_GROUP;
    if (only2) $("csSecName").textContent = "2-point plays (try after the TD)";
    g.idx.forEach(function (si) {
      if (only2 && SHEET[si].key !== "2PT") return;
      if (g.idx.length > 1) { var lab = document.createElement("div"); lab.className = "sub"; lab.style.flexBasis = "100%"; lab.textContent = SHEET[si].name; pr.appendChild(lab) }
      SHEET[si].plays.forEach(function (pl, pi) { addPlayChips(pr, si, pi) });
    });
  }
  function playerRole(res) {
    if (res === "Rush" || res === "Fumble") return "carrier";
    if (res === "Complete" || res === "Incomplete" || res === "Interception") return "target";
    return null; // Scramble / Sack → QB, Penalty → none
  }
  function renderPlayers() {
    var R = roster(), qbs = R.filter(function (x) { return x.pos === "QB" });
    qbs.sort(function (a, b) { return (b.star ? 1 : 0) - (a.star ? 1 : 0) });
    if (!pick.qb && qbs.length) pick.qb = qbs[0].n;
    var cq = $("cQB"); cq.innerHTML = "";
    (qbs.length ? qbs : [{ n: "?", pos: "QB", name: "" }]).forEach(function (x) {
      var b = document.createElement("button"); b.className = "chip pl"; b.innerHTML = "#" + esc(x.n) + (x.name ? "<small>" + esc(x.name) + "</small>" : "");
      b.setAttribute("aria-pressed", pick.qb === x.n ? "true" : "false");
      b.addEventListener("click", function () { pick.qb = x.n; renderPlayers() }); cq.appendChild(b);
    });
    var role = playerRole(pick.res); $("rowPlayer").hidden = !role;
    if (!role) return;
    $("plLabel").textContent = (role === "carrier" ? "Ball carrier" : "Target") + (S.fast !== false ? " · tap logs" : "");
    var order = role === "carrier" ? ["RB", "QB", "WR", "TE"] : ["WR", "TE", "RB"];
    var list = []; order.forEach(function (pos) { [true, false].forEach(function (st) { R.forEach(function (x) { if (x.pos === pos && !!x.star === st) list.push(x) }) }) });
    var cp = $("cPlayer"); cp.innerHTML = "";
    list.forEach(function (x) {
      var b = document.createElement("button"); b.className = "chip pl";
      b.innerHTML = "#" + esc(x.n) + "<small>" + esc(x.name || x.pos) + "</small>";
      b.setAttribute("aria-pressed", pick.pl === x.n ? "true" : "false");
      b.addEventListener("click", function () {
        pick.pl = (S.fast === false && pick.pl === x.n) ? null : x.n; if (role === "carrier" && x.pos === "RB") pick.lastRb = x.n;
        if (S.fast !== false && pick.pl) { setTimeout(logSnap, 0); return }
        renderPlayers();
      });
      cp.appendChild(b);
    });
    if (role === "target" && pick.res === "Incomplete") {
      var nb = document.createElement("button"); nb.className = "chip pl"; nb.textContent = "No target";
      nb.addEventListener("click", function () { pick.pl = null; logSnap() }); cp.appendChild(nb);
    }
  }
  // ---------- ball spot entry ----------
  function curSide() { var yl = +S.cur.yl; return yl < 0 ? "own" : "opp" }
  function spotYL(side, n) { n = +n; if (n === 50) return 50; return side === "own" ? -n : n }
  function pendingSnap() { var l = S.snaps[S.snaps.length - 1]; return l && l.gain == null ? l : null }
  function ddLabel(s) { return s.kind === "try" ? "Try" : ddText(s) }
  function seriesFresh() { var c = S.cur; return !S.snaps.some(function (x) { return x.series === c.series && x.kind !== "try" }) }
  function nextHash() { return pendingSnap() ? (pick.hashNext || null) : S.cur.hash }
  function setHash(h) {
    if (pendingSnap()) pick.hashNext = h; else S.cur.hash = h;
    save(); renderAll();
  }
  function renderHash() {
    var cur = nextHash();
    document.querySelectorAll(".chip.hs").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.h === cur ? "true" : "false") });
  }
  function setQtr(q) { S.cur.qtr = q; save(); renderAll(); toast(q === 5 ? "Overtime" : "Quarter " + q) }
  function logTry(kind, good) {
    var c = S.cur, last = S.snaps[S.snaps.length - 1];
    var snap = { n: S.snaps.length + 1, kind: "try", qtr: c.qtr, series: last ? last.series : c.series, dn: 0, dist: 3, yl: 3, hash: c.hash,
      form: kind === "2PT" ? pick.form : null, call: kind === "2PT" ? pick.call : null, callType: kind === "2PT" ? pick.callType : null,
      shell: kind === "2PT" ? pick.shell : null, box: kind === "2PT" ? pick.box : null, blitz: kind === "2PT" ? pick.blitz : "No",
      res: kind === "2PT" ? "2-pt try" : "PAT", good: good, td: false, gain: 0, pt: "", qb: kind === "2PT" ? pick.qb : null, prev: JSON.parse(JSON.stringify(c)) };
    S.snaps.push(snap); S.tryPending = false;
    pick.call = null; pick.callType = null; pick.res = null; pick.pl = null;
    save(); renderAll(); window.scrollTo(0, 0);
    toast((kind === "2PT" ? "2-pt" : "PAT") + (good ? " good" : " no good") + " · tap where the next drive starts");
  }
  function renderTry() {
    var on = !!S.tryPending; $("tryPanel").hidden = !on;
    if (!on) { pick.tryJump = false; return }
    if (!pick.tryJump) { pick.tryJump = true; pick.sec = formSections().length }
    try { renderTryHint() } catch (e) {}
    $("tryNote").textContent = "2-pt call: " + (pick.call ? (pick.form ? pick.form + " " : "") + pick.call : "none picked yet (tap formation and play below, or log it without a call)") + ".";
  }
  function renderQtr() {
    var el = $("cQtr"); el.innerHTML = "";
    [1, 2, 3, 4, 5].forEach(function (q) {
      var b = document.createElement("button"); b.className = "chip"; b.textContent = q === 5 ? "OT" : "Q" + q;
      b.setAttribute("aria-pressed", S.cur.qtr === q ? "true" : "false");
      b.addEventListener("click", function () { if (S.cur.qtr !== q) setQtr(q) }); el.appendChild(b);
    });
    $("quickStart").hidden = !(seriesFresh() && !pendingSnap() && !S.tryPending);
  }
  function finishPending(snap, g, toast_) {
    snap.gain = g; if (toY(snap.yl) + g >= 100) { snap.td = true; snap.gain = 100 - toY(snap.yl) }
    S.cur = JSON.parse(JSON.stringify(snap.prev)); advance(snap);
    if (pick.hashNext) { S.cur.hash = pick.hashNext; pick.hashNext = null }
    if (snap.td) S.tryPending = true;
    if (S.endAfter) { S.endAfter = false; if (snap.td !== true && S.cur.dn !== 0) newSeries(S.cur) }
    save(); renderAll();
    if (toast_ !== false) toastUndo("#" + snap.n + " " + (snap.call || snap.res) + ": " + (snap.td ? "TD" : (snap.gain >= 0 ? "+" : "") + snap.gain) + " → " + ddText(S.cur), snap.n);
  }
  function setSpot(side, n, goal) {
    var newY = goal ? 100 : toY(spotYL(side, n)), ps = pendingSnap();
    if (!ps && S.tryPending) S.tryPending = false;
    if (ps) { finishPending(ps, newY - toY(ps.yl)); return }
    // no play waiting: this sets or corrects the spot for the coming snap
    if (goal) return;
    var c = S.cur, oldY = toY(c.yl);
    c.yl = spotYL(side, n); c.ready = true;
    if (c.dn <= 1 && c.dist === Math.min(10, 100 - oldY)) c.dist = Math.min(10, 100 - newY);
    else { c.dist = Math.max(1, c.dist - (newY - oldY)) }
    save(); renderAll(); toast("Ball on " + ballText(c.yl).toLowerCase() + " · " + ddText(c));
  }
  // ---------- tap-the-field spot ----------
  var FX0 = 70, FX1 = 930, PXY = (FX1 - FX0) / 100, lastSpot = null, dragY = null;
  var SF = false; // true when we're driving right-to-left on the spot field
  function stripFlip() { try { SF = !goesRight((pendingSnap() || S.cur).qtr) } catch (e) { SF = false } return SF }
  function yToX(y) { return SF ? FX1 - y * PXY : FX0 + y * PXY }
  function xToY(x) { return Math.round(SF ? (FX1 - x) / PXY : (x - FX0) / PXY) }
  function spotBase() { var ps = pendingSnap(); return ps ? toY(ps.yl) : (lastSpot && lastSpot.snap ? toY(lastSpot.snap.yl) : toY(S.cur.yl)) }
  function drawStrip() {
    var ps = pendingSnap(), los = ps ? toY(ps.yl) : toY(S.cur.yl), c = S.cur, H = 150; stripFlip();
    var UX0 = SF ? FX1 : 0, UX1 = SF ? 1000 : FX0, TX0 = SF ? 0 : FX1, TX1 = SF ? FX0 : 1000;
    var h = "<defs><linearGradient id='tf' x1='0' x2='0' y1='0' y2='1'><stop offset='0' stop-color='#2f7d3a'/><stop offset='1' stop-color='#1f5e2a'/></linearGradient></defs>";
    h += "<rect x='0' y='0' width='1000' height='" + H + "' fill='url(#tf)'/>";
    for (var k = 0; k < 10; k++) if (k % 2 === 0) h += "<rect x='" + Math.min(yToX(k * 10), yToX(k * 10 + 10)) + "' y='0' width='" + (PXY * 10) + "' height='" + H + "' fill='rgba(255,255,255,.035)'/>";
    h += "<rect x='" + UX0 + "' y='0' width='" + (UX1 - UX0) + "' height='" + H + "' fill='" + (getComputedStyle(document.documentElement).getPropertyValue("--school").trim() || "#0d0e12") + "'/><rect x='" + TX0 + "' y='0' width='" + (TX1 - TX0) + "' height='" + H + "' fill='#2b2e35'/>";
    var ucx = (UX0 + UX1) / 2, tcx = (TX0 + TX1) / 2; h += "<text x='" + ucx + "' y='" + (H / 2) + "' fill='#fff' font-family='Barlow Condensed, Arial Narrow, sans-serif' font-weight='800' font-size='17' letter-spacing='3' text-anchor='middle' dominant-baseline='middle' transform='rotate(" + (SF ? 90 : -90) + " " + ucx + " " + (H / 2) + ")'>US</text>";
    h += "<text x='" + tcx + "' y='" + (H / 2) + "' fill='#fff' font-family='Barlow Condensed, Arial Narrow, sans-serif' font-weight='800' font-size='15' letter-spacing='2' text-anchor='middle' dominant-baseline='middle' transform='rotate(" + (SF ? -90 : 90) + " " + tcx + " " + (H / 2) + ")'>" + (ps ? "TD" : "THEM") + "</text>";
    for (var y = 0; y <= 100; y++) {
      var x = yToX(y);
      if (y % 5 === 0) h += "<line x1='" + x + "' y1='0' x2='" + x + "' y2='" + H + "' stroke='rgba(255,255,255," + (y % 10 === 0 ? .55 : .3) + ")' stroke-width='" + (y === 0 || y === 100 ? 3 : y === 50 ? 2.2 : 1.3) + "'/>";
      else { h += "<line x1='" + x + "' y1='4' x2='" + x + "' y2='12' stroke='rgba(255,255,255,.35)'/><line x1='" + x + "' y1='" + (H - 12) + "' x2='" + x + "' y2='" + (H - 4) + "' stroke='rgba(255,255,255,.35)'/><line x1='" + x + "' y1='" + (H / 2 - 4) + "' x2='" + x + "' y2='" + (H / 2 + 4) + "' stroke='rgba(255,255,255,.25)'/>" }
      if (y % 10 === 0 && y > 0 && y < 100) h += "<text x='" + x + "' y='34' fill='#fff' font-family='Barlow Condensed, Arial Narrow, sans-serif' font-weight='800' font-size='22' text-anchor='middle'>" + (y <= 50 ? y : 100 - y) + "</text>";
    }
    var lg = $("logoImg"); if (lg && lg.getAttribute("src")) h += "<image href='" + lg.src + "' x='" + (yToX(50) - 62) + "' y='" + (H / 2 - 19) + "' width='124' height='76' opacity='.5' preserveAspectRatio='xMidYMid meet'/>";
    h += "<text x='" + yToX(25) + "' y='" + (H - 16) + "' fill='rgba(255,255,255,.55)' font-family='Barlow, Arial, sans-serif' font-weight='700' font-size='13' text-anchor='middle'>OUR SIDE</text><text x='" + yToX(75) + "' y='" + (H - 16) + "' fill='rgba(255,255,255,.55)' font-family='Barlow, Arial, sans-serif' font-weight='700' font-size='13' text-anchor='middle'>THEIR SIDE</text>";
    // line of scrimmage and line to gain
    if (!S.tryPending) {
      h += "<line x1='" + yToX(los) + "' y1='0' x2='" + yToX(los) + "' y2='" + H + "' stroke='#3b82f6' stroke-width='4'/>";
      var lc = ps || c, fd = los + (lc.dist || 10);
      if (fd < 100) h += "<line x1='" + yToX(fd) + "' y1='0' x2='" + yToX(fd) + "' y2='" + H + "' stroke='#facc15' stroke-width='4'/>";
    }
    var show = dragY != null ? dragY : (ps ? null : toY(c.yl));
    if (show != null) {
      var bx = yToX(Math.min(100, show));
      if (dragY != null && ps) h += "<line x1='" + yToX(los) + "' y1='" + (H / 2) + "' x2='" + bx + "' y2='" + (H / 2) + "' stroke='" + (show >= los ? "#4ade80" : "#f87171") + "' stroke-width='6' stroke-linecap='round'/>";
      h += "<ellipse cx='" + bx + "' cy='" + (H / 2) + "' rx='14' ry='9' fill='#7a3b12' stroke='#fff' stroke-width='2.5'/><line x1='" + (bx - 5) + "' y1='" + (H / 2) + "' x2='" + (bx + 5) + "' y2='" + (H / 2) + "' stroke='#fff' stroke-width='2'/>";
    }
    if (ps && dragY == null) h += "<text x='500' y='" + (H / 2 + 6) + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='800' font-size='18' text-anchor='middle' style='paint-order:stroke' stroke='rgba(0,0,0,.6)' stroke-width='4'>Tap where the ball was spotted</text>";
    $("spotSvg").innerHTML = h;
    // readout + nudge state
    var out = $("spotOut");
    if (dragY != null) { var g = Math.min(100, dragY) - (ps ? los : toY(c.yl)); out.innerHTML = esc(dragY >= 100 ? "Touchdown" : ballText(toYL(Math.max(1, dragY)))) + (ps ? "<span class='g " + (g > 0 ? "pos" : g < 0 ? "neg" : "") + "'>" + (g > 0 ? "+" : "") + g + "</span>" : "") }
    else if (ps) out.innerHTML = "Last play from " + esc(ballText(ps.yl).toLowerCase());
    else if (lastSpot && lastSpot.snap && S.snaps[S.snaps.length - 1] === lastSpot.snap) { var sn = lastSpot.snap; out.innerHTML = esc(ballText(S.cur.yl)) + "<span class='g " + (sn.gain > 0 ? "pos" : sn.gain < 0 ? "neg" : "") + "'>" + (sn.td ? "TD" : sn.gain === 0 ? "No gain" : (sn.gain > 0 ? "+" : "") + sn.gain) + "</span> · " + esc(S.tryPending ? "Try" : ddText(S.cur)) }
    else out.innerHTML = esc(ballText(S.cur.yl)) + " · " + esc(S.tryPending ? "Try" : ddText(S.cur));
    var canNudge = !!(lastSpot && ((lastSpot.snap && S.snaps[S.snaps.length - 1] === lastSpot.snap) || (!lastSpot.snap && !ps)));
    $("nudNG").disabled = !ps;
  }
  function stripY(ev) {
    var svg = $("spotSvg"), r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) * 1000 / r.width;
    stripFlip(); if (SF ? x <= FX0 : x >= FX1) return 100;
    return Math.max(1, Math.min(99, xToY(x)));
  }
  function commitSpot(y) {
    var ps = pendingSnap();
    if (y >= 100) { if (ps) { lastSpot = { snap: ps }; setSpot("opp", 0, true) } return }
    var yl = toYL(y);
    if (ps) { lastSpot = { snap: ps }; setSpot(yl < 0 ? "own" : "opp", Math.abs(yl)) }
    else { lastSpot = { snap: null }; setSpot(yl < 0 ? "own" : "opp", Math.abs(yl)) }
  }
  function nudge(d) {
    var ps = pendingSnap();
    if (ps) { commitSpot(Math.max(1, Math.min(100, toY(ps.yl) + d))); return }
    if (lastSpot && lastSpot.snap && S.snaps[S.snaps.length - 1] === lastSpot.snap) {
      var sn = lastSpot.snap, hashKeep = S.cur.hash, ny = Math.max(1, Math.min(100, toY(sn.yl) + (sn.td ? 100 - toY(sn.yl) : sn.gain) + d));
      if (sn.td) { sn.td = false; if (S.tryPending) S.tryPending = false }
      finishPending(sn, ny - toY(sn.yl), false); S.cur.hash = hashKeep; save(); renderAll();
      toast("Adjusted: " + (sn.td ? "TD" : (sn.gain > 0 ? "+" : "") + sn.gain) + " → " + (S.tryPending ? "Try" : ddText(S.cur))); return;
    }
    var y = Math.max(1, Math.min(99, toY(S.cur.yl) + d)); lastSpot = { snap: null }; var yl = toYL(y); setSpot(yl < 0 ? "own" : "opp", Math.abs(yl));
  }
  function renderSpot() {
    drawStrip();
    renderQtr(); renderTry(); renderHash();
    var ps = pendingSnap(), base = ps ? ps.yl : S.cur.yl;
    var key = S.snaps.length + "|" + S.cur.series + "|" + S.cur.dn + "|" + S.cur.yl + "|" + (ps ? 1 : 0);
    if (pick.spotKey !== key) { pick.spotKey = key; pick.spotSide = +base < 0 ? "own" : "opp" }
    $("sideOwn").setAttribute("aria-pressed", pick.spotSide === "own" ? "true" : "false");
    $("sideOpp").setAttribute("aria-pressed", pick.spotSide === "opp" ? "true" : "false");
    var grid = $("yGrid"); grid.innerHTML = "";
    var here = Math.abs(+base), hereSide = +base === 50 ? "both" : (+base < 0 ? "own" : "opp");
    for (var i = 1; i <= 50; i++) (function (n) {
      var b = document.createElement("button"); b.textContent = n;
      if (n === here && (hereSide === "both" || hereSide === pick.spotSide)) b.className = "here";
      b.setAttribute("aria-label", (n === 50 ? "50" : (pick.spotSide === "own" ? "Own " : "Opp ") + n));
      b.addEventListener("click", function () { setSpot(pick.spotSide, n) });
      grid.appendChild(b);
    })(i);
    if (pick.spotSide === "opp" && ps) {
      var gl = document.createElement("button"); gl.className = "gl"; gl.textContent = "Goal / TD";
      gl.addEventListener("click", function () { setSpot("opp", 0, true) }); grid.appendChild(gl);
    }
    var rd = $("spotRead"), panel = document.querySelector(".spotpanel");
    if (ps) {
      rd.textContent = "Last play #" + ps.n + " (" + (ps.call || ps.res) + ") from " + ballText(ps.yl).toLowerCase() + ": where is the ball now?";
      rd.className = "readout neg"; panel.classList.add("wait");
      $("spotHint").textContent = S.endAfter ? "spot the last play, then the drive ends" : "this finishes the last play and sets the down and distance";
    } else {
      rd.textContent = "Ball on " + ballText(S.cur.yl).toLowerCase() + " · " + ddText(S.cur);
      rd.className = "readout"; panel.classList.remove("wait");
      $("spotHint").textContent = "tap only if the spot is different (new drive, penalty marked elsewhere)";
    }
  }
  function callText(x) { return [x.form, x.motion, x.call, x.rpo ? "+ " + x.rpo : ""].filter(Boolean).join(" ") || "—" }
  function prevCall() {
    for (var i = S.snaps.length - 1; i >= 0; i--) { var x = S.snaps[i]; if (x.kind === "try" || x.callType === "freeze" || x.vic) continue; if (x.call || x.form) return x }
    return null;
  }
  // Q run game: a designed run where the QB carries gets " Q" added to the call
  function isQB(num) { return roster().some(function (x) { return x.n === String(num) && x.pos === "QB" }) }
  function qTag(sn) {
    if (!sn.call || sn.callType === "freeze" || sn.vic) return;
    var base = sn.call.replace(/\s*\(Q\)/g, "").replace(/\s+/g, " ").trim().replace(/\s+Q$/, "");
    var qrun = sn.carrier && (sn.res === "Rush" || (sn.res === "Fumble" && sn.pt === "Run")) && isQB(sn.carrier);
    sn.call = qrun ? base + " Q" : base;
  }
  function mulligan() {
    var pv = prevCall(); if (!pv) return;
    pick.form = pv.form || pick.form; pick.call = pv.call ? pv.call.replace(/\s+Q$/, "") : null; pick.callType = pv.callType || (pv.call ? "sheet" : null);
    pick.motion = pv.motion || null; pick.rpo = pv.rpo || null; pick.mull = true;
    var gs = formSections(); gs.forEach(function (p, gi) { if (p[0].form === pick.form && p[0].plays.some(function (pl) { return pl.t === pick.call })) pick.sec = gi });
    renderChips(); toast(MULL_NAME + ": " + callText(pv));
  }
  function renderChips() {
    renderSpot();
    renderSheet(); renderGrid(); try { renderNC(); renderNCResults(); gpStateTxt() } catch (e) {}
    renderPlayers();
    var full = S.dmode === "full";
    $("fastD").hidden = full; $("fullD").hidden = !full;
    $("dModeNote").innerHTML = full ? "Full tags: <button type='button' class='jump' data-jump='dmode'>switch to Fast in This week → Game</button> if the charter falls behind." : "Fast tags. Want exact coverage and fronts? <button type='button' class='jump' data-jump='dmode'>Switch to Full in This week → Game</button>.";
    document.querySelectorAll(".chip").forEach(function (b) {
      var k = b.dataset.k, v = b.dataset.v, on = false;
      if (!k || k === "ot") return;
      if (k === "call") on = pick.call === v && pick.callType === b.dataset.t;
      else if (k === "sheet") on = pick.call === v;
      else if (k === "motion") on = v === "NONE" ? !pick.motion : pick.motion === v;
      else if (k === "rpotag") on = v === "NONE" ? !pick.rpo : pick.rpo === v;
      else if (k === "res") on = v === "TD" ? pick.td : pick.res === v;
      else on = pick[k] === v;
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("formPicked").textContent = pick.form || "—";
    $("callPicked").textContent = pick.call || "—";
    $("motPicked").textContent = pick.motion || "—"; $("rpoPicked").textContent = pick.rpo || "—";
    var pv = prevCall(), mb = $("mullBtn");
    mb.disabled = !pv; mb.classList.toggle("on", !!pick.mull);
    $("mullWhat").textContent = pv ? (pick.mull ? "repeating: " : "run it back: ") + callText(pv) : "no play to repeat yet";
    var gm = $("gsMull"); if (gm) { gm.disabled = !pv; gm.classList.toggle("on", !!pick.mull); $("gsMullWhat").textContent = $("mullWhat").textContent }
    ["frzBtn", "gsFrz"].forEach(function (id) { var f = $(id); if (f) f.classList.toggle("on", pick.callType === "freeze") });
    $("logBtn").disabled = !pick.res;
    smSync();
  }

  // ---------- logging ----------
  function playType(s) {
    if (s.res === "Rush") return "Run";
    if (["Complete", "Incomplete", "Scramble", "Sack", "Interception"].indexOf(s.res) >= 0) return "Pass";
    if (s.res === "Fumble") return s.callType === "pass" ? "Pass" : "Run";
    return "";
  }
  function logSnap() {
    if (!pick.res) return;
    if (pendingSnap()) { toast("Spot the ball from the last play first (step 1)"); return }
    if (S.tryPending) { toast("Log the try first (PAT or 2-pt at the top), or tap Skip"); window.scrollTo(0, 0); return }
    var c = S.cur, g = null;
    if (pick.res === "Incomplete" || pick.res === "Interception" || (pick.res === "Fumble" && !pick.td)) g = 0;
    if (pick.td) g = 100 - toY(c.yl);
    var snap = { n: S.snaps.length + 1, qtr: c.qtr, series: c.series, dn: c.dn, dist: c.dist, yl: c.yl, hash: c.hash,
      form: pick.form, call: pick.call, callType: pick.callType, motion: pick.motion || null, rpo: pick.rpo || null, mulligan: !!pick.mull, front: pick.front, cov: pick.cov, shell: pick.shell, box: pick.box, blitz: pick.blitz,
      res: pick.res, td: pick.td, gain: g, prev: JSON.parse(JSON.stringify(c)) };
    snap.pt = playType(snap);
    try { var ncm = ncMatch(snap); if (ncm) snap.nc = ncm } catch (e) {}
    if (pick.declined) { snap.declined = pick.declined; pick.declined = null }
    var role = playerRole(snap.res);
    snap.qb = pick.qb || null;
    snap.carrier = role === "carrier" ? pick.pl : (snap.res === "Scramble" || snap.res === "Sack" ? snap.qb : (snap.res === "Complete" ? pick.pl : null));
    snap.target = role === "target" ? pick.pl : null;
    // Simple mode: a play logged with the defense skipped (or never set) is held for the catch-up prompt
    var dle = dlE()["n" + snap.n];
    if (dle) { snap.shell = snap.box = snap.front = snap.cov = null; snap.blitz = "No"; DLK.forEach(function (k) { if (dle[k] !== undefined) snap[k] = dle[k] }); snap.dlv = dle.v }   // the defense charter already sent this play's look
    else if (dlLive() || (SM.on && (SM.skipD || !(pick.shell || pick.box || pick.front || pick.cov)))) { snap.needD = true; snap.shell = snap.box = snap.front = snap.cov = null; snap.blitz = "No" }
    SM.skipD = false;
    qTag(snap);
    S.snaps.push(snap);
    if (g != null) advance(snap);
    if (snap.td) S.tryPending = true;
    pick.call = null; pick.callType = null; pick.res = null; pick.td = false; pick.pl = null; pick.motion = null; pick.rpo = null; pick.mull = false; $("gain").value = 0;
    pick.blitz = "No";   // pressure is a per-play call: it does not carry over like shell and box
    $("csSearch").value = ""; if ($("gsQ")) $("gsQ").value = "";
    save(); renderAll(); window.scrollTo(0, 0);
    setTimeout(function () { tagNag(snap) }, 50);
    toastUndo("Logged #" + snap.n + " · " + (snap.call || snap.pt || snap.res) + ((snap.carrier || snap.target) ? " · #" + (snap.target || snap.carrier) : "") + (g == null ? " · now tap where the ball is" : (snap.td ? " · TD" : "")), snap.n);
  }

  // ---------- sync health: never let plays sit on one device without anyone knowing ----------
  var SH = { lastOk: 0 };
  function unsentCount() {
    if (!SY.cfg || !SY.last) return S.snaps.length;
    var n = 0; S.snaps.forEach(function (x) { if (!x || !x.id) { n++; return } if (SY.last.snaps[x.id] !== JSON.stringify(clean(x))) n++ }); return n;
  }
  function syncHealth() {
    var b = $("syncBar"), msg = null, cls = "red", btn = null;
    if (!b) { b = document.createElement("div"); b.id = "syncBar"; b.className = "syncbar"; b.hidden = true; document.body.appendChild(b) }
    var prac = SY.cfg && SY.cfg.code === PRACTICE;
    if (!ONLINE || S.example) { b.hidden = true; $("pSent").hidden = true; return }
    if (!SY.cfg) { if (S.snaps.length) { msg = "⚠ " + S.snaps.length + " play" + (S.snaps.length === 1 ? " is" : "s are") + " only on this device. Join or set up this week's game on Home."; btn = ["Go to Home", function () { document.getElementById("t-home").click(); window.scrollTo(0, 0) }] } }
    else if (!SY.last) { msg = "⚠ Live sync is paused on this device."; btn = ["Resume sync", function () { SY.last = { snaps: {}, meta: "" }; SY.dirty = true; schedulePush() }] }
    else if (!LOCK.on) {
      var n = unsentCount();
      if (n) {
        if (!SH.since) SH.since = Date.now();
        var waited = Date.now() - SH.since;
        if (SY.status === "on" && waited < 6000) { /* normal: it sends within a second or two */ }
        else if (SY.status === "on" && waited < 20000) { cls = "amber"; msg = "Sending " + n + " play" + (n === 1 ? "" : "s") + "… (slow signal)" }
        else { msg = "⚠ " + n + " play" + (n === 1 ? "" : "s") + " not sent yet" + (SY.status === "on" ? "." : " · no signal. Keep this page open; they send when the signal is back."); btn = ["Send now", function () { sendOnline() }] }
      } else { SH.since = 0; SH.lastOk = Date.now() }
    }
    if (msg) { b.className = "syncbar " + cls; b.innerHTML = "<span>" + esc(msg) + "</span>" + (btn ? "<button type='button'>" + esc(btn[0]) + "</button>" : ""); if (btn) b.querySelector("button").onclick = btn[1]; b.hidden = false } else b.hidden = true;
    var ok = !!(SY.cfg && SY.last && !msg && !prac && S.snaps.length);
    $("pSent").hidden = !ok; if (ok) $("pSent").textContent = "✓ All " + S.snaps.length + " sent";
  }
  setInterval(function () { try { syncHealth() } catch (e) {} }, 1500);
  // each device says it's here, so the checklist can show who's in the game
  function presencePing() {
    if (!ONLINE || !SY.cfg || S.example) return; var a = authGet() || {};
    fetch(gameUrl("/presence/" + DEVICE), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at: Date.now(), role: "offense", who: a.email || "" }) }).catch(function () {});
  }
  setInterval(presencePing, 45000); setTimeout(presencePing, 4000);
  // missing tags: one tap to add their look or the player right after logging
  function tagNagOn() { try { return localStorage.getItem("solutions-tagnag" + NS) !== "0" } catch (e) { return true } }
  function tagNag(snap) {
    if (!tagNagOn() || !snap || isPractice()) return;
    var idx = S.snaps.indexOf(snap); if (idx < 0) return;
    var noLook = !snap.shell && !snap.front && !snap.cov && !snap.box, role = playerRole(snap.res), noPl = (role === "carrier" || role === "target") && !snap.carrier && !snap.target;
    if (!noLook && !noPl) return;
    var b = $("tagNag"); if (!b) { b = document.createElement("div"); b.id = "tagNag"; b.className = "tagnag"; document.body.appendChild(b) }
    b.innerHTML = "<span>#" + snap.n + " is missing " + [noLook ? "their look" : "", noPl ? (role === "target" ? "the target" : "the ball carrier") : ""].filter(Boolean).join(" and ") + "</span>" + (noLook ? "<button type='button' data-tn='look'>Add their look</button>" : "") + (noPl ? "<button type='button' data-tn='pl'>Add " + (role === "target" ? "target" : "ball carrier") + "</button>" : "") + "<button type='button' class='sk' data-tn='skip'>Skip</button>";
    b.hidden = false; clearTimeout(tagNag.t); tagNag.t = setTimeout(function () { b.hidden = true }, 9000);
    b.querySelectorAll("[data-tn]").forEach(function (x) { x.addEventListener("click", function () { b.hidden = true; if (x.dataset.tn !== "skip") openCell(idx, x.dataset.tn) }) });
  }
  // ---------- game-day checklist (Home) ----------
  // ---------- setup wizard: this week's game, one step at a time ----------
  function wzGo(k, w) {
    var at = function (tab, sel) { $(tab).click(); setTimeout(function () { var e = typeof sel === "string" ? document.querySelector(sel) : sel; if (e && e.scrollIntoView) e.scrollIntoView({ block: "center" }); if (e && e.focus) e.focus() }, 80) };
    if (k === "sched") { var g = $("hGames"); if (g) g.classList.add("open"); var t = $("hsToggle"); if (t) t.click(); setTimeout(function () { if (g && g.scrollIntoView) g.scrollIntoView({ block: "start" }) }, 60) }
    else if (k === "game") at("t-week", "#newGame");
    else if (k === "join") $("t-home").click();
    else if (k === "roster") { if (window.setGrpPick) setGrpPick("game"); at("t-setup", "#lRoster") }
    else if (k === "prof") { at("t-setup", "#profPanel"); if (window.setGrpPick) setGrpPick("school") }
    else if (k === "sheet") at("t-week", "#cePanel");
    else if (k === "scout") location.href = "hub.html"; else if (k === "sim") location.href = "reports.html";
    else if (k === "code") { var c = (w && w.gc) || ""; if (c && navigator.clipboard) navigator.clipboard.writeText(c).then(function () { toast("Game code " + c + " copied. Send it to your staff.") }, function () { toast("Game code: " + c) }); else toast(c ? "Game code: " + c : "Set up the game first") }
  }
  function gdCheck() {
    var box = $("gdCheck"); if (!box) return;
    var w = WK.cur || (WK.list ? wkNext(WK.list) : null); if (!ONLINE) { box.hidden = true; return }
    if (!w) { // a brand-new school: no games on the schedule yet, so walk through setting the school up first
      var pf = (ACC && ACC.profile) || {}, pfDef = (window.SolSchoolTheme && ACC && SolSchoolTheme.defaults[ACC.school]) || {};
      w = { fresh: 1, opp: "", ha: "H" };
      var fresh = [
        { k: "prof", ok: !!(pf.name && (pf.logo || pf.color || pfDef.color)), t: "Your school", d: pf.name ? esc(pf.name) + (pf.logo ? " · logo set" : (pf.color || pfDef.color) ? " · colors set, add your logo" : " · add your logo and colors") : "Name, mascot, logo and colors" },
        { k: "roster", ok: roster().length >= 5, t: "Add your roster", d: roster().length >= 5 ? roster().length + " players" : "Paste a list: number, position, name" },
        { k: "sheet", ok: !!(S.sheetGrid || (S.sheet && S.sheet.length)), t: "Upload your call sheet", d: S.sheetGrid ? "Uploaded" : "Straight from Google Sheets or Excel" },
        { k: "sched", ok: false, t: "Add your first game", d: "Opponent and date. Setup for that game starts from there." } ];
    }
    var L = HOME.list || {}, rk = realOf(L, w.date), g = rk ? L[rk] : null, mine = SY.cfg && rk && SY.cfg.code === rk, t = wkToday();
    var over = w.date < t && !(WK.list || []).some(function (x) { return x.date >= t });
    var steps = w.fresh ? fresh : over ? [{ k: "sched", ok: false, t: "Add your next game", d: "The " + w.opp + " game is done. Add next week's game and setup starts over for it." }] : [
      { k: "game", ok: !!g, t: "Set up the game", d: g ? "Ready" + (g.gc ? " · game code " + esc(g.gc) : "") : "Opponent and game code for " + w.opp },
      { k: "roster", ok: roster().length >= 5, t: "Add your roster", d: roster().length >= 5 ? roster().length + " players" : "Paste a list: number, position, name" },
      { k: "sheet", ok: !!(S.sheetGrid || (S.sheet && S.sheet.length)), t: "Upload the call sheet", d: S.sheetGrid ? "Uploaded" : "Straight from Google Sheets or Excel" },
      { k: "scout", ok: null, t: "Scout the opponent", d: "Drop in their Hudl export on Reports", opt: 1 },
      { k: "sim", ok: null, t: "Score prediction", d: "Pregame Sim and matchup scores on Reports", opt: 1 },
      { k: "join", ok: !!mine, t: "Put this device in the game", d: mine ? "Done" : "Tap Continue charting at the top of Home" },
      { k: "code", ok: !!(g && g.gc), t: "Share the game code with your staff", d: g && g.gc ? "Code " + esc(g.gc) + " · tap to copy" : "Every device joins with it" } ];
    var draw = function () {
      var need = steps.filter(function (x) { return !x.opt }), done = steps.filter(function (x) { return x.ok }).length, cur = steps.filter(function (x) { return x.ok !== true })[0];
      $("gdTitle").innerHTML = (w.fresh ? "Set up your school" : over ? "Season setup" : "Get ready · " + (w.ha === "A" ? "at " : "vs ") + esc(w.opp)) + "<span class='wzn'>" + (over ? "" : done + " of " + steps.length + " done") + "</span>";
      // the steps stay a small progress bar on Home (tap to open), except for a brand-new school, which sees them open
      var off = !w.fresh; try { var wo = localStorage.getItem("solutions-wizard-off"); if (wo != null) off = wo === "1" } catch (e) {}
      var tog = "<button type='button' class='wzgo' id='wzTog' style='margin-left:auto;font:inherit;font-size:14px;font-weight:700;padding:6px 12px;border-radius:10px;border:1px solid #3a4652;background:transparent;color:#e8edf2;cursor:pointer;letter-spacing:0;text-transform:none'>" + (off ? "Show setup steps" : "Hide steps on this device") + "</button>";
      $("gdTitle").style.display = "flex"; $("gdTitle").style.alignItems = "center"; $("gdTitle").insertAdjacentHTML("beforeend", tog);
      if (off) { $("gdList").outerHTML = "<div id='gdList'><div class='wzbar' style='margin-bottom:0'><i style='width:" + Math.round(100 * done / steps.length) + "%'></i></div>" + (cur ? "<p style='margin:10px 0 0;color:#9aa7b6;font-size:14px'>Next: <b style='color:#e8edf2'>" + cur.t + "</b></p>" : "") + "</div>" }
      else $("gdList").outerHTML = "<div id='gdList'><div class='wzbar'><i style='width:" + Math.round(100 * done / steps.length) + "%'></i></div><ol class='wz'>" + steps.map(function (x, i) {
        var c = (x.ok ? "ok" : "") + (x === cur ? " cur" : "") + (x.opt ? " opt" : "");
        return "<li class='" + c + "'><span class='wzc'>" + (x.ok ? "✓" : i + 1) + "</span><span class='wzt'><b>" + x.t + (x.opt && !x.ok ? " <small style='font-weight:600;color:#9aa7b6'>optional</small>" : "") + "</b><span>" + x.d + "</span></span>" + (x.ok && x.k !== "code" ? "" : "<button type='button' class='wzgo' data-wz='" + x.k + "'>" + (x.k === "code" ? "Copy code" : x.ok ? "Open" : "Do it") + "</button>") + "</li>" }).join("") + "</ol></div>";
      $("wzTog").addEventListener("click", function () { try { localStorage.setItem("solutions-wizard-off", off ? "0" : "1") } catch (e) {} draw() });
      document.querySelectorAll("#gdList [data-wz]").forEach(function (b) { b.addEventListener("click", function () { wzGo(b.dataset.wz, g) }) });
      box.hidden = false };
    draw(); if (over || w.fresh) return;
    Promise.all([wkGet("/weeks/" + w.date + "/scout"), wkGet("/weeks/" + w.date + "/sim"), wkGet("/weeks/" + w.date + "/pred")]).then(function (R) {
      steps[3].ok = !!(R[0] && R[0].sits); if (steps[3].ok) steps[3].d = "Sent to the chart (" + esc(R[0].name || "scout") + ")";
      steps[4].ok = !!((R[1] && R[1].tend) || (R[2] && R[2].us != null)); if (steps[4].ok) steps[4].d = R[2] && R[2].us != null ? "Projected " + R[2].us + "–" + R[2].them : "Projects " + R[1].tend.pts.mid + " points";
      draw();
    });
  }
  // ---------- season backup (admin) ----------
  function bkKey() { return "solutions-lastbackup-" + ((authGet() || {}).school || "") }
  function bkAge() { var t = 0; try { t = +localStorage.getItem(bkKey()) || 0 } catch (e) {} return t ? Math.floor((Date.now() - t) / 864e5) : null }
  function bkRender() {
    if (!LOCK.admin) return; var a = authGet() || {}, age = bkAge();
    $("bkPanel").hidden = false; $("bkPath").textContent = "/schools/" + (a.school || "");
    $("bkNote").textContent = age == null ? "No backup downloaded on this device yet." : "Last backup from this device: " + (age === 0 ? "today" : age + " day" + (age === 1 ? "" : "s") + " ago") + ".";
    var bar = $("bkBar"); if (age == null || age >= 7) { bar.hidden = false; bar.innerHTML = "<span style='flex:1'>💾 " + (age == null ? "Back up your season: no backup yet." : "Last season backup was " + age + " days ago.") + " Takes one tap.</span><button class='h-btn' type='button' id='bkGo2'>Download backup</button>"; $("bkGo2").onclick = bkDownload } else bar.hidden = true;
  }
  function bkDownload() {
    var a = authGet() || {}; if (!a.school) return; toast("Building the backup…");
    solToken().then(function (t) { return fetch(SOL_DB + "/schools/" + encodeURIComponent(a.school) + ".json?auth=" + encodeURIComponent(t)) }).then(function (r) { if (!r.ok) throw 0; return r.text() }).then(function (txt) {
      saveFile("Solutions_backup_" + a.school + "_" + today() + ".json", new Blob([txt], { type: "application/json" }));
      try { localStorage.setItem(bkKey(), String(Date.now())) } catch (e) {} bkRender();
    }).catch(function () { toast("Couldn't build the backup. Check the connection.") });
  }
  // ---------- END GAME: mark Final, lock the chart, open the postgame report ----------
  var egArm = false;
  function finalApply() {
    var on = !!(S && S.final);
    document.body.classList.toggle("infinal", on);
    var b = $("finalBar");
    if (on && !b) {
      b = document.createElement("div"); b.id = "finalBar"; b.className = "finalbar";
      b.innerHTML = "<span id='finalTxt'></span><a id='finalRep' href='impact.html'>Postgame report</a><button type='button' id='finalUn'>Unlock to fix</button>";
      document.body.insertBefore(b, document.body.firstChild);
      $("finalUn").addEventListener("click", function () {
        if (!egArm) { egArm = true; this.textContent = "Tap again to unlock"; var me = this; setTimeout(function () { egArm = false; me.textContent = "Unlock to fix" }, 3000); return }
        egArm = false; delete S.final; save(); renderAll(); toast("Unlocked. End game again when you're done.");
      });
    }
    if (b) {
      b.hidden = !on;
      if (on) { $("finalTxt").textContent = "FINAL · " + (SCHOOL_NAME_H || "Us") + " " + S.final.us + ", " + (S.opp || "Opponent") + " " + S.final.them + " · locked"; $("finalRep").href = "impact.html" + (SY.cfg && SY.cfg.code ? "?game=" + encodeURIComponent(SY.cfg.code) : "") }
    }
  }
  function endGameOpen() {
    if (pendingSnap()) { toast("Spot the ball from the last play first (step 1)"); window.scrollTo(0, 0); return }
    $("egUsL").textContent = SCHOOL_NAME_H || "Us"; $("egThemL").textContent = S.opp || "Them";
    $("egUs").value = ourScore(); $("egThem").value = S.oppScore || 0; $("egModal").hidden = false;
  }
  function endGameGo() {
    var us = parseInt($("egUs").value, 10), them = parseInt($("egThem").value, 10);
    if (isNaN(us) || isNaN(them) || us < 0 || them < 0) { toast("Enter both scores"); return }
    var cur = ourScore(); if (us !== cur) S.ourAdj = (S.ourAdj || 0) + (us - cur);
    S.oppScore = them; S.tryPending = false; S.final = { us: us, them: them, at: Date.now() };
    $("egModal").hidden = true; save(); renderAll();
    if (!SY.cfg) { toast("Final saved on this device. Open the game with its game code to grade it online."); return }
    toast("Final. Saving and building the postgame report…");
    var t0 = Date.now(), code = SY.cfg.code;
    (function wait() {
      if ((SY.dirty || SY.pushing) && Date.now() - t0 < 6000) { setTimeout(wait, 250); return }
      lastIdx = null; updateIndex();
      setTimeout(function () { location.href = "impact.html?game=" + encodeURIComponent(code) }, 900);
    })();
  }
  // ---------- FREEZE: hard count, no play called. Log what happened as the result ----------
  function freeze() {
    if (pick.callType === "freeze") { pick.call = null; pick.callType = null; renderChips(); return }
    pick.call = "FREEZE"; pick.callType = "freeze"; pick.mull = false; pick.motion = null; pick.rpo = null;
    renderChips(); toast("Freeze: now tap what happened");
    var r = $("cRes"); if (r) { var pn = r.closest(".panel") || r; try { pn.scrollIntoView({ behavior: "smooth", block: "start" }) } catch (e) { pn.scrollIntoView() } }
  }
  // ---------- VICTORY: one-tap kneel. Moves the ball and the clock, never counts in stats ----------
  function victory() {
    if (pendingSnap()) { toast("Spot the ball from the last play first (step 1)"); window.scrollTo(0, 0); return }
    if (S.tryPending) { toast("Log the try first (PAT or 2-pt at the top), or tap Skip"); window.scrollTo(0, 0); return }
    var c = S.cur, g = toY(c.yl) <= 1 ? 0 : -1;
    var snap = { n: S.snaps.length + 1, qtr: c.qtr, series: c.series, dn: c.dn, dist: c.dist, yl: c.yl, hash: c.hash,
      form: pick.form, call: "VICTORY", callType: "victory", vic: true, motion: null, rpo: null, front: pick.front, cov: pick.cov, shell: pick.shell, box: pick.box, blitz: pick.blitz,
      res: "Kneel", td: false, gain: g, pt: "", qb: pick.qb || null, carrier: null, target: null, prev: JSON.parse(JSON.stringify(c)) };
    S.snaps.push(snap); advance(snap); lastSpot = { snap: snap };
    pick.call = null; pick.callType = null; pick.res = null; pick.td = false; pick.pl = null; pick.motion = null; pick.rpo = null; pick.mull = false;
    save(); renderAll(); window.scrollTo(0, 0);
    toast("Victory #" + snap.n + " · " + (g ? g : "no gain") + " → " + ddText(S.cur) + " · ◀ ▶ fixes the spot");
  }
  // ---------- find a play on the call sheet (typed or spoken) ----------
  var SAYW = { ZERO: "0", OH: "0", ONE: "1", WON: "1", TWO: "2", TOO: "2", TO: "2", THREE: "3", FOUR: "4", FOR: "4", FORE: "4", FIVE: "5", SIX: "6", SEVEN: "7", EIGHT: "8", ATE: "8", NINE: "9", TEN: "10", ELEVEN: "11", TWELVE: "12", QUEUE: "Q", CUE: "Q", QUE: "Q", KEW: "Q" };
  function sNorm(t) { return String(t || "").toUpperCase().replace(/[()\[\]\/*·,.:;!?'"&+\-]/g, " ").replace(/\s+/g, " ").trim() }
  function ed1(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++ } }
    return d + (a.length - i) + (b.length - j) <= 1;
  }
  function tokScore(t, words) {
    var best = 0;
    words.forEach(function (w) { [t.w, t.alt].forEach(function (x) {
      if (!x) return; var sc = 0;
      if (w === x) sc = 3; else if (x.length >= 2 && w.indexOf(x) === 0) sc = 2; else if (x.length >= 4 && ed1(w, x)) sc = 1.5; else if (x.length >= 3 && w.length >= 3 && w.indexOf(x) >= 0) sc = 1;
      if (sc > best) best = sc;
    }) });
    return best;
  }
  function sheetSearch(q) {
    var T = sNorm(q).split(" ").filter(Boolean).map(function (w) { return { w: w, alt: SAYW[w] || null } });
    if (!T.length) return [];
    var out = [], seen = {};
    SHEET.forEach(function (sec) { sec.plays.forEach(function (pl) { otVariants(sec, pl).forEach(function (v) {
      if (seen[v.label]) return; seen[v.label] = 1;
      var words = sNorm(v.label + " " + (pl.g || "")).split(" "), hit = 0, sc = 0;
      T.forEach(function (t) { var x = tokScore(t, words); if (x) { hit++; sc += x } });
      if (hit < (T.length <= 2 ? T.length : T.length - 1)) return;
      out.push({ v: v, sc: sc + hit * 2 - words.length * 0.05 + Math.min(usedCount(v.call, v.form), 5) * 0.01 });
    }) }) });
    out.sort(function (a, b) { return b.sc - a.sc });
    return out.slice(0, 12);
  }
  function renderGsHits() {
    var el = $("gsHits"); if (!el) return;
    var q = ($("gsQ").value || "").trim(); el.innerHTML = "";
    if (!q) { addBox("gsAdd", ""); return }
    var H = sheetSearch(q);
    H.forEach(function (h) { el.appendChild(otChip(h.v)) });
    if (!H.length) el.innerHTML = "<span class='note'>No match on the call sheet.</span>";
    addBox("gsAdd", q);
  }
  // add a play that isn't on the sheet; it stays on the sheet for the season
  function addBox(id, q) {
    var host = $(id); if (!host) return;
    var T = sNorm(q);
    if ((host.dataset.q || "") === T) return; host.dataset.q = T;
    if (!T) { host.innerHTML = ""; return }
    host.innerHTML = "<button class='addbtn' type='button' style='margin-top:8px'>＋ Add “" + esc(T) + "” to the call sheet</button>";
    host.firstChild.addEventListener("click", function () {
      var sh = ownSheet(), cur = -1;
      sh.forEach(function (b, i) { if (cur < 0 && b.kind === "form" && b.form && b.form === pick.form) cur = i });
      host.innerHTML = "<div class='addrow'><b>Add “" + esc(T) + "” to</b><select aria-label='Call sheet box'>" + sh.map(function (b, i) { return "<option value='" + i + "'" + (i === cur ? " selected" : "") + ">" + esc(b.name) + (b.kind === "sit" ? " (situation)" : "") + "</option>" }).join("") + "</select><button class='btn primary' type='button'>Add</button><button class='btn' type='button'>Cancel</button></div>";
      var sel = host.querySelector("select"), bs = host.querySelectorAll("button");
      bs[1].addEventListener("click", function () { host.dataset.q = ""; addBox(id, q) });
      bs[0].addEventListener("click", function () {
        var box = sh[+sel.value]; if (!box) return;
        var x = expandCall(T); if (!x.length) x = [{ t: T, g: T }];
        var have = {}; box.plays.forEach(function (p) { have[p.t] = 1 });
        var n = 0; x.forEach(function (p) { if (!have[p.t]) { box.plays.push({ t: p.t, c: "w", g: p.g }); n++ } });
        var v = otVariants(box, { t: x[0].t, c: "w" })[0];
        $(id === "gsAdd" ? "gsQ" : "csSearch").value = ""; host.dataset.q = ""; host.innerHTML = "";
        if (v) { pick.mull = false; pick.form = v.form || pick.form; pick.call = v.call; pick.callType = "sheet"; pick.motion = v.motion; pick.rpo = v.rpo }
        ceSave(n ? "Added to " + box.name + " and picked" : "Already on " + box.name + ", picked it");
      });
    });
  }
  // voice: hold the mic (or tap it) and say the call; it fills the search box
  function micWire(bid, iid, after) {
    var b = $(bid), inp = $(iid); if (!b || !inp) return;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, on = false, downAt = 0;
    var stop = function () { if (rec && on) { try { rec.stop() } catch (e) {} } };
    b.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      if (!SR) { toast("This browser can't do voice input. Use Safari (iPad/iPhone) or Chrome."); return }
      if (on) { stop(); return }
      downAt = Date.now();
      rec = new SR(); rec.lang = "en-US"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      rec.onstart = function () { on = true; b.classList.add("rec") };
      rec.onresult = function (e) { var t = ""; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript + " "; inp.value = t.trim(); after() };
      rec.onerror = function (e) {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") toast("Allow the microphone for this site in the browser settings.");
        else if (e.error === "network") toast("Voice needs internet. Type the call instead.");
        else if (e.error !== "aborted" && e.error !== "no-speech") toast("Didn't catch that. Try again.");
      };
      rec.onend = function () { on = false; b.classList.remove("rec") };
      inp.value = ""; after();
      try { rec.start() } catch (e) { toast("Couldn't start the mic.") }
    });
    var up = function () { if (on && Date.now() - downAt > 400) setTimeout(stop, 300) }; // hold = talk while held; quick tap = listens for one call
    b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
    b.addEventListener("contextmenu", function (e) { e.preventDefault() });
  }
  // ---------- penalties (NCAA rulebook, used by the UIL) ----------
  var PENS = [
    { k: "fs", n: "False start", side: "O", y: 5, dead: true },
    { k: "dog", n: "Delay of game", side: "O", y: 5, dead: true },
    { k: "if", n: "Illegal formation", side: "O", y: 5 },
    { k: "ism", n: "Illegal shift / motion", side: "O", y: 5 },
    { k: "idf", n: "Ineligible downfield", side: "O", y: 5 },
    { k: "ifp", n: "Illegal forward pass", side: "O", y: 5, lod: true },
    { k: "ig", n: "Intentional grounding", side: "O", y: 0, lod: true, spot: true },
    { k: "oh", n: "Holding", side: "O", y: 10 },
    { k: "ibb", n: "Block in the back", side: "O", y: 10 },
    { k: "iuh", n: "Illegal use of hands", side: "O", y: 10 },
    { k: "opi", n: "Off. pass interference", side: "O", y: 10 },
    { k: "chop", n: "Chop / below the waist", side: "O", y: 15 },
    { k: "opf", n: "Personal foul", side: "O", y: 15 },
    { k: "ous", n: "Unsportsmanlike", side: "O", y: 15, dead: true },
    { k: "off", n: "Offside", side: "D", y: 5 },
    { k: "enc", n: "Encroachment", side: "D", y: 5, dead: true },
    { k: "nzi", n: "Neutral zone infraction", side: "D", y: 5, dead: true },
    { k: "ddog", n: "Delay of game", side: "D", y: 5, dead: true },
    { k: "12", n: "Too many men", side: "D", y: 5 },
    { k: "dh", n: "Holding", side: "D", y: 10, afd: true },
    { k: "diuh", n: "Illegal use of hands", side: "D", y: 10, afd: true },
    { k: "dpi", n: "Pass interference", side: "D", y: 15, afd: true, dpi: true },
    { k: "rtp", n: "Roughing the passer", side: "D", y: 15, afd: true },
    { k: "dpf", n: "Personal foul / late hit", side: "D", y: 15, afd: true },
    { k: "fm", n: "Face mask", side: "D", y: 15, afd: true },
    { k: "hc", n: "Horse collar", side: "D", y: 15, afd: true },
    { k: "tgt", n: "Targeting", side: "D", y: 15, afd: true },
    { k: "dus", n: "Unsportsmanlike", side: "D", y: 15, afd: true }
  ];
  var penSel = null, penFirst = null;
  // enforce a penalty on situation c (mutates c). pen = {side, y, afd, lod, dead, spot, dpi, n, play}
  function applyPen(c, pen) {
    if (pen.off) return {}; // offsetting: replay the down from the same spot
    var y0 = toY(c.yl) + (pen.play || 0), yards = pen.y, y;
    if (pen.play) { // end-of-play: the play's gain counts first
      if (pen.play >= c.dist && pen.side === "D") { /* first down already */ }
    }
    if (pen.side === "O") {
      if (pen.spot) { y = toY(c.yl) + Math.min(0, pen.spotYds || 0) } // grounding: spot of the throw
      else { var half = Math.floor((y0 - 0) / 2); yards = Math.min(yards, Math.max(half, 0)); y = y0 - yards }
      y = Math.max(1, y);
      var gained = y - toY(c.yl);
      if (pen.lod) { c.dn = (c.dn === 0 ? 1 : c.dn) + 1; c.dist = c.dist - gained; if (c.dn > 4) { c.yl = toYL(y); newSeries(c); return { turnover: true } } }
      else if (gained >= c.dist && pen.play) { c.dn = 1; c.dist = Math.min(10, 100 - y) }
      else { c.dn = c.dn === 0 ? 1 : c.dn; c.dist = c.dist - gained }
      if (c.dn === 1 && c.dist > 0 && c.dist !== Math.min(10, 100 - y) && !pen.lod && gained < 0) { /* 1st & 15 etc. */ }
      if (c.dist <= 0) { c.dn = 1; c.dist = Math.min(10, 100 - y) }
      c.yl = toYL(y); return {};
    } else {
      if (pen.dpi) { y = Math.min(y0 + yards, 98) }
      else { var halfD = Math.floor((100 - y0) / 2); yards = Math.min(yards, Math.max(halfD, 0)); y = y0 + yards }
      var g = y - toY(c.yl);
      if (pen.afd || g >= c.dist) { c.dn = 1; c.dist = Math.min(10, 100 - y) }
      else { c.dn = c.dn === 0 ? 1 : c.dn; c.dist = c.dist - g }
      c.yl = toYL(y); return {};
    }
  }
  function penSummary(pen) {
    var c = JSON.parse(JSON.stringify(S.cur)); var r = applyPen(c, pen);
    var tags = [pen.side === "O" ? "On us" : pen.side === "X" ? "Both teams" : "On them", pen.off ? "replay the down" : "", pen.spot ? "spot of the throw" : (pen.y ? pen.y + " yds" : ""), pen.afd ? "automatic 1st down" : "", pen.lod ? "loss of down" : "", pen.dead ? "dead ball, no play" : ""].filter(Boolean).join(" · ");
    return "<div>" + esc(pen.n) + " <span class='note'>(" + esc(tags) + ")</span></div><div style='margin-top:6px'>Now: <b>" + (r.turnover ? "Turnover on downs" : esc(ddText(c)) + " at " + esc(ballText(c.yl))) + "</b></div>";
  }
  function openPen() {
    if (S.tryPending) { toast("Log the try first (PAT or 2-pt at the top), or tap Skip"); window.scrollTo(0, 0); return }
    if (pendingSnap()) { toast("Spot the ball from the last play first (step 1). Then add the penalty."); window.scrollTo(0, 0); return }
    penSel = null; penFirst = null; $("pen1").hidden = true; $("penOffRow").hidden = false; $("penAlt").hidden = true; $("penAccept").textContent = "Accept"; $("penStep2").hidden = true; $("penEopSide").value = curSide(); $("penPlayYds").value = ""; $("penEopGain").textContent = ""; $("penSit").textContent = ddText(S.cur) + " at " + ballText(S.cur.yl);
    ["O", "D"].forEach(function (side) {
      var el = $("pen" + side); el.innerHTML = "";
      PENS.filter(function (p) { return p.side === side }).forEach(function (p) {
        var b = document.createElement("button"); b.className = "chip pen" + (side === "D" ? " d" : "");
        b.innerHTML = esc(p.n) + "<small>" + (p.spot ? "spot + loss of down" : (side === "O" ? "−" : "+") + p.y + (p.afd ? " · auto 1st" : "") + (p.lod ? " · loss of down" : "") + (p.dead ? " · pre-snap" : "")) + "</small>";
        b.addEventListener("click", function () { pickPen(Object.assign({}, p)) });
        el.appendChild(b);
      });
    });
    $("penModal").hidden = false;
  }
  function pickPen(p) {
    if (penFirst) { pickPen2(penFirst, p); return }
    penSel = p;
    if (p.spot) p.spotYds = Math.min(0, parseInt($("gain").value, 10) || -7);
    $("penPreview").innerHTML = penSummary(p) + (p.spot ? "<div class='note'>Spot of the throw: " + (-p.spotYds) + " yards behind the line. To change it, cancel, tap the yard line of the throw under Ball now at, then choose grounding again.</div>" : "");
    $("penEop").hidden = true; $("penEopRow").hidden = true; $("penDecline").hidden = !!p.dead || !!p.off;
    $("penDead").checked = !!p.dead; $("penDeadL").hidden = !!p.spot;
    $("penAlt").hidden = true; $("penAccept").textContent = p.off ? "Log offsetting" : "Accept"; $("penAdd2").hidden = !!p.off;
    $("penStep2").hidden = false;
  }
  // two flags on one play: both teams = offsetting (replay the down); same team = the other side picks one
  function pickPen2(a, b) {
    $("penAdd2").hidden = true; $("penOffRow").hidden = true; $("pen1").hidden = true;
    if (a.side !== b.side) {
      var us = a.side === "O" ? a : b, them = a.side === "O" ? b : a;
      var off = { k: "offset", n: "Offsetting: " + us.n + " (us) · " + them.n + " (them)", side: "X", y: 0, off: true, dead: !!(a.dead && b.dead), pens: [us.n, them.n] };
      penSel = off; $("penPreview").innerHTML = penSummary(off);
      $("penDead").checked = off.dead; $("penDeadL").hidden = false;
      $("penAccept").textContent = "Log offsetting"; $("penAlt").hidden = true; $("penDecline").hidden = true;
    } else {
      var A = Object.assign({}, a, { also: b.n }), B = Object.assign({}, b, { also: a.n });
      penSel = A; $("penDeadL").hidden = true;
      $("penPreview").innerHTML = "<div style='margin-bottom:6px'>Two flags on " + (a.side === "O" ? "us. They" : "them. We") + " pick one to enforce:</div>" + penSummary(A) + "<hr style='border:0;border-top:1px solid var(--line);margin:8px 0'>" + penSummary(B);
      $("penAccept").textContent = "Enforce " + a.n; $("penAlt").textContent = "Enforce " + b.n; $("penAlt").hidden = false;
      $("penAlt").onclick = function () { logPen(B) };
      $("penDecline").hidden = !!(a.dead || b.dead);
    }
    $("penStep2").hidden = false;
  }
  function logPen(pen) {
    var c = S.cur;
    var snap = { n: S.snaps.length + 1, qtr: c.qtr, series: c.series, dn: c.dn, dist: c.dist, yl: c.yl, hash: c.hash,
      form: pick.form, call: pen.dead && pick.callType !== "freeze" ? null : pick.call, motion: pick.motion || null, rpo: pick.rpo || null, callType: pick.callType, shell: pick.shell, box: pick.box, front: pick.front, cov: pick.cov, blitz: pick.blitz,
      res: "Penalty", td: false, gain: 0, pen: pen, qb: pick.qb, prev: JSON.parse(JSON.stringify(c)) };
    snap.pt = ""; S.snaps.push(snap); advance(snap);
    pick.call = null; pick.callType = null; pick.res = null; pick.pl = null; pick.mull = false; $("gain").value = 0; if ($("gsQ")) $("gsQ").value = "";
    $("penModal").hidden = true; save(); renderAll();
    toast("Penalty: " + pen.n + (pen.side === "O" ? " on us" : pen.side === "X" ? "" : " on them") + " → " + ddText(S.cur));
  }
  function newSeries(c) { c.series += 1; c.dn = 0; c.dist = 10; c.yl = +S.start || (gtype() === "7v7" ? -40 : -30); c.hash = "M"; c.ready = false }
  function advance(s) {
    var c = S.cur;
    if (s.res === "Penalty") { if (s.pen) applyPen(c, s.pen); return }
    if (s.td) { newSeries(c); return }
    if (s.res === "Interception" || s.res === "Fumble") { newSeries(c); return }
    var y = toY(c.yl) + s.gain;
    if (y >= 100) { newSeries(c); return }
    if (y < 1) y = 1;
    if (s.gain >= c.dist) { c.dn = 1; c.dist = Math.min(10, 100 - y) }
    else if (c.dn >= 4) { newSeries(c); return }
    else { c.dn = (c.dn === 0 ? 1 : c.dn) + 1; c.dist = c.dist - s.gain }
    c.yl = toYL(y);
  }
  function undo() {
    var s = S.snaps.pop(); if (!s) return;
    S.cur = s.prev; S.endAfter = false; S.tryPending = s.kind === "try"; save(); renderAll(); toast("Removed #" + s.n);
  }

  // ---------- analysis ----------
  function plays() { return S.snaps.filter(function (s) { return s.res !== "Penalty" && !s.vic && s.pt && s.gain != null }) }
  function eff(s) {
    var need = s.dn <= 1 ? 0.4 : s.dn === 2 ? 0.5 : 1;
    return s.td || s.gain >= Math.ceil(need * s.dist);
  }
  // ---------- expected points (EPA) ----------
  // Starting table: points a 1st & 10 is worth from each spot (yards from our goal line), then down and distance.
  // It moves toward how this school's drives really finish (tonight + past games), a little more each game.
  var EP1 = [[0, -1.6], [1, -1.2], [10, -.5], [20, .4], [30, 1], [40, 1.5], [50, 2.1], [60, 2.7], [70, 3.3], [80, 4], [90, 4.8], [95, 5.4], [99, 6.1], [100, 6.2]];
  var EP_DN = [0, 0, -.45, -1.1], EP_K = [.04, .04, .07, .12], EP_ZONES = [10, 30, 50, 70, 90];
  function epLerp(T, y) { for (var i = 1; i < T.length; i++) if (y <= T[i][0]) { var a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]) } return T[T.length - 1][1] }
  function epTable(dn, dist, y) {
    y = Math.max(1, Math.min(99, y)); if (!dn) { dn = 1; dist = 10 }
    var d = Math.min(Math.max(1, dist || 10), 100 - y, 25);
    if (dn < 4) return epLerp(EP1, y) + EP_DN[dn] - EP_K[dn] * (d - 10);
    // 4th down: the better of going for it (odds of converting fall with the distance) and punting
    var p = Math.max(.15, Math.min(.7, .65 - .06 * (d - 1))), made = y + d >= 100 ? 7 : epTable(1, 10, y + d), go = p * made - (1 - p) * epTable(1, 10, 100 - y);
    return Math.max(go, -epLerp(EP1, Math.max(20, Math.min(99, 100 - y - 35))));
  }
  var epL = { key: "", adj: [0, 0, 0, 0, 0], n: [0, 0, 0, 0, 0] };
  function epLearn() {
    var key = S.snaps.length + "|" + (NC.season || []).length; if (epL.key === key) return epL;
    var sum = [0, 0, 0, 0, 0], n = [0, 0, 0, 0, 0];
    var add = function (y, pts, dn, dist) { var b = Math.max(0, Math.min(4, Math.floor(y / 20))); sum[b] += pts - epTable(dn, dist, y); n[b]++ };
    try { driveList().forEach(function (d) { if (d.result === "In progress") return; d.snaps.forEach(function (x) { if (x.res === "Penalty" || x.vic || x.gain == null || x.dn > 1) return; add(toY(x.yl), d.pts || 0, x.dn, x.dist) }) }) } catch (e) {}
    var by = {}; (NC.season || []).forEach(function (x) { if (x.series == null || !x.game) return; (by[x.game + "|" + x.series] = by[x.game + "|" + x.series] || []).push(x) });
    Object.keys(by).forEach(function (k) { var A = by[k], pts = A.some(function (x) { return x.td }) ? 7 : 0; A.forEach(function (x) { if (x.dn <= 1) add(toY(x.yl), pts, x.dn, x.dist) }) });
    epL = { key: key, n: n, adj: sum.map(function (t, i) { return Math.max(-1.5, Math.min(1.5, t / (n[i] + 40))) }) };
    return epL;
  }
  function ep(dn, dist, y) { var L = epLearn(), T = [[0, L.adj[0]]].concat(EP_ZONES.map(function (z, i) { return [z, L.adj[i]] }), [[100, L.adj[4]]]); return epTable(dn, dist, y) + epLerp(T, Math.max(1, Math.min(99, y))) }
  function epa(s) {
    if (!s || s.kind === "try" || s.res === "Penalty" || s.vic || s.gain == null || s.yl == null) return null;
    var dn = s.dn || 1, dist = s.dn ? s.dist : 10, y = toY(s.yl), b = ep(dn, dist, y), ny = y + s.gain;
    if (s.td || ny >= 100) return 7 - b;
    if (s.res === "Interception" || s.res === "Fumble") return -ep(1, 10, 100 - Math.max(1, Math.min(99, ny))) - b;
    if (ny <= 0) return -2 - b;
    if (s.gain >= dist) return ep(1, Math.min(10, 100 - ny), ny) - b;
    if (dn === 4) return -ep(1, 10, 100 - ny) - b;
    return ep(dn + 1, dist - s.gain, ny) - b;
  }
  function epaSum(A) { return A.reduce(function (t, s) { var v = epa(s); return t + (v == null ? 0 : v) }, 0) }
  function epaPer(A) { var B = A.filter(function (s) { return epa(s) != null }); return B.length ? epaSum(B) / B.length : null }
  function epaTxt(v) { return v == null ? "–" : (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2) }
  function epShow() { try { return localStorage.getItem("solutions-ep-show" + NS) || "both" } catch (e) { return "both" } }
  function showEpa() { return epShow() !== "sr" }
  function showSr() { return epShow() !== "epa" }
  function band(d) { return d <= 3 ? "short" : d <= 6 ? "med" : "long" }
  function dd_(dn, lo, hi) { return function (s) { return s.dn === dn && s.dist >= lo && s.dist <= hi } }
  var DD_SITS = [
    ["P&10", function (s) { return s.dn === 0 }],
    ["1st & 10", dd_(1, 10, 10)], ["1st & 11+", dd_(1, 11, 99)], ["1st & 1-9", dd_(1, 1, 9)],
    ["2nd & 10+", dd_(2, 10, 99)], ["2nd & 7-9", dd_(2, 7, 9)], ["2nd & 3-6", dd_(2, 3, 6)], ["2nd & 1-2", dd_(2, 1, 2)],
    ["3rd & 10+", dd_(3, 10, 99)], ["3rd & 7-9", dd_(3, 7, 9)], ["3rd & 3-6", dd_(3, 3, 6)], ["3rd & 1-2", dd_(3, 1, 2)],
    ["4th & 3+", dd_(4, 3, 99)], ["4th & 1-2", dd_(4, 1, 2)]
  ];
  function zn_(lo, hi) { return function (s) { var y = toY(s.yl); return y >= lo && y <= hi } }
  var ZONES_ = [
    ["Coming out", zn_(1, 19), "own 1–19"], ["Open field", zn_(20, 80), "own 20 – opp 20"], ["High red zone", zn_(81, 85), "opp 19–15"],
    ["Score zone", zn_(86, 95), "opp 14–5"], ["Goal line", zn_(96, 99), "opp 4–1"]
  ];
  var SITS = DD_SITS.concat(ZONES_);
  function tally(arr, key) {
    var m = {}, n = 0;
    arr.forEach(function (s) { var v = s[key]; if (v == null || v === "") return; m[v] = (m[v] || 0) + 1; n++ });
    var top = Object.keys(m).sort(function (a, b) { return m[b] - m[a] });
    return { m: m, n: n, top: top };
  }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0 }
  function covName(v) { return /^\d$/.test(v) ? "Cov " + v : v }
  function mix(t, fmt) {
    if (!t.n) return "—";
    return t.top.slice(0, 2).map(function (k) { return (fmt ? fmt(k) : k) + " " + pct(t.m[k], t.n) + "%" }).join(" · ") + " (" + t.n + ")";
  }
  function blitzRate(arr) { var b = arr.filter(function (s) { return s.blitz && s.blitz !== "No" }).length; return { b: b, n: arr.length, p: pct(b, arr.length) } }
  function hotCov(t) { return t.n >= 7 && t.top.length && pct(t.m[t.top[0]], t.n) >= 55 }
  function runPass(arr) { var r = arr.filter(function (s) { return s.pt === "Run" }).length; return { r: r, p: arr.length - r, rp: pct(r, arr.length) } }

  function scoutTxt(o, shl) {
    if (!o && !shl) return "—";
    var parts = [];
    if (S.dmode !== "full" && shl) parts.push(shl[0].toLowerCase() + " " + shl[1] + "/" + shl[2]);
    if (S.dmode === "full" && o && o.cov) parts.push(covName(o.cov[0]) + " " + o.cov[1] + "/" + o.cn);
    if (o) parts.push("blitz " + o.bl + "/" + o.n);
    return parts.join(" · ");
  }
  function boxName(v) { return v + "-man box" }
  function lookCols(P) {
    var cols = [];
    var has = function (k) { return P.some(function (s) { return s[k] != null && s[k] !== "" }) };
    var full = S.dmode === "full";
    if (has("shell") || (!full && !has("cov"))) cols.push(["shell", "Shell", function (v) { return v.toLowerCase() }]);
    if (has("box") || (!full && !has("cov"))) cols.push(["box", "Box", boxName]);
    if (has("front") || full) cols.push(["front", "Front", null]);
    if (has("cov") || full) cols.push(["cov", "Coverage", covName]);
    return cols;
  }
  var ocQ = 0;
  function inQ(s) { return !ocQ || s.qtr === ocQ }
  function renderReport() {
    var P = plays();
    var qb = $("ocQtr"); if (qb) qb.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", +b.dataset.q === ocQ ? "true" : "false") });
    var qn = ocQ ? (ocQ === 5 ? " · OT only" : " · Q" + ocQ + " only") : ""; $("plQ").textContent = qn; $("fcQ").textContent = qn;
    // situation table
    var LC = lookCols(P);
    var head = function (first) { return "<tr><th>" + first + "</th><th>Snaps</th>" + LC.map(function (c) { return "<th>" + c[1] + "</th>" }).join("") + "<th>Blitz</th><th>Our R / P</th><th>Eff</th><th>Scout</th></tr>" };
    var h = head("Down & distance"), hz = head("Field zone");
    SITS.forEach(function (row) {
      var a = P.filter(row[1]);
      if (!a.length) { if (row[2]) hz += "<tr class='small'><td>" + row[0] + "<br><span class='note'>" + row[2] + "</span></td><td>0</td>" + LC.map(function () { return "<td>—</td>" }).join("") + "<td>—</td><td>—</td><td>—</td><td>" + esc(scoutTxt(SCOUT.sits[row[0]], SCOUT_SHELL.sits[row[0]])) + "</td></tr>"; return }
      var bl = blitzRate(a), rp = runPass(a), ef = pct(a.filter(eff).length, a.length);
      var small = a.length < 5;
      var rpHot = a.length >= 7 && (rp.rp >= 75 || rp.rp <= 25);
      var line = "<tr class='" + (small ? "small" : "") + "'><td>" + row[0] + (row[2] ? "<br><span class='note'>" + row[2] + "</span>" : "") + "</td><td>" + a.length + "</td>" +
        LC.map(function (c) { var t = tally(a, c[0]); return "<td class='" + (!small && hotCov(t) ? "hot" : "") + "'>" + esc(mix(t, c[2])) + "</td>" }).join("") +
        "<td class='" + (a.length >= 7 && bl.p >= 45 ? "hot" : "") + "'>" + bl.p + "% (" + bl.b + "/" + bl.n + ")</td>" +
        "<td class='" + (rpHot ? "hot" : "") + "'>" + rp.rp + "% / " + (100 - rp.rp) + "% (" + a.length + ")</td><td>" + ef + "%</td><td>" + esc(scoutTxt(SCOUT.sits[row[0]], SCOUT_SHELL.sits[row[0]])) + "</td></tr>";
      if (row[2]) hz += line; else h += line;
    });
    [["Left hash", "L"], ["Middle", "M"], ["Right hash", "R"]].forEach(function (hh) {
      var a = P.filter(function (s) { return s.hash === hh[1] }); if (!a.length) return;
      var bl = blitzRate(a), rp = runPass(a), ef = pct(a.filter(eff).length, a.length);
      hz += "<tr class='" + (a.length < 5 ? "small" : "") + "'><td>" + hh[0] + "</td><td>" + a.length + "</td>" +
        LC.map(function (c) { var t = tally(a, c[0]); return "<td class='" + (a.length >= 5 && hotCov(t) ? "hot" : "") + "'>" + esc(mix(t, c[2])) + "</td>" }).join("") +
        "<td>" + bl.p + "% (" + bl.b + "/" + bl.n + ")</td><td>" + rp.rp + "% / " + (100 - rp.rp) + "% (" + a.length + ")</td><td>" + ef + "%</td><td>—</td></tr>";
    });
    $("tSit").innerHTML = P.length ? h : "<tr><td>No snaps yet. Charted plays show up here.</td></tr>";
    $("tZone").innerHTML = P.length ? hz : "<tr><td>No snaps yet.</td></tr>";

    // formation table
    var forms = tally(P, "form");
    h = "<tr><th>Our form</th><th>Snaps</th>" + LC.map(function (c) { return "<th>" + c[1] + "</th>" }).join("") + "<th>Blitz</th><th>Yds/play</th>" + (showSr() ? "<th>Eff</th>" : "") + (showEpa() ? "<th>EPA/play</th>" : "") + "<th>Scout</th></tr>";
    forms.top.forEach(function (fm) {
      var a = P.filter(function (s) { return s.form === fm }), bl = blitzRate(a);
      var ypp = (a.reduce(function (t, s) { return t + s.gain }, 0) / a.length).toFixed(1);
      h += "<tr class='" + (a.length < 5 ? "small" : "") + "'><td>" + esc(fm) + "</td><td>" + a.length + "</td>" + LC.map(function (c) { var t = tally(a, c[0]); return "<td class='" + (a.length >= 5 && hotCov(t) ? "hot" : "") + "'>" + esc(mix(t, c[2])) + "</td>" }).join("") + "<td class='" + (a.length >= 7 && bl.p >= 45 ? "hot" : "") + "'>" + bl.p + "%</td><td>" + ypp + "</td>" + (showSr() ? "<td>" + pct(a.filter(eff).length, a.length) + "%</td>" : "") + (showEpa() ? "<td>" + epaTxt(epaPer(a)) + "</td>" : "") + "<td>" + esc(scoutTxt(SCOUT.forms[fm], SCOUT_SHELL.forms[fm])) + "</td></tr>";
    });
    $("tForm").innerHTML = forms.n ? h : "<tr><td>Tag our formation to fill this in.</td></tr>";

    // players: passing / rushing / receiving
    var QB = {}, RU = {}, RC = {};
    var get = function (m, k, z) { return m[k] || (m[k] = Object.assign({ n: k }, z)) };
    P.filter(inQ).forEach(function (s) {
      if (s.pt === "Pass" && s.qb && s.res !== "Scramble") {
        var q = get(QB, s.qb, { att: 0, cmp: 0, yd: 0, td: 0, int: 0, sk: 0, sky: 0, lg: null });
        if (s.res === "Sack") { q.sk++; q.sky += s.gain }
        else { q.att++; if (s.res === "Complete") { q.cmp++; q.yd += s.gain; if (s.td) q.td++; q.lg = q.lg == null ? s.gain : Math.max(q.lg, s.gain) } if (s.res === "Interception") q.int++ }
      }
      var isRun = s.res === "Rush" || s.res === "Scramble" || (s.res === "Fumble" && s.pt === "Run");
      if (isRun && s.carrier) {
        var r = get(RU, s.carrier, { car: 0, yd: 0, td: 0, ex: 0, ef: 0, fum: 0, lg: null });
        r.car++; r.yd += s.gain; if (s.td) r.td++; if (s.gain >= 10) r.ex++; if (eff(s)) r.ef++; if (s.res === "Fumble") r.fum++; r.lg = r.lg == null ? s.gain : Math.max(r.lg, s.gain);
      }
      if (s.pt === "Pass" && s.target && s.res !== "Sack" && s.res !== "Scramble") {
        var c = get(RC, s.target, { tgt: 0, rec: 0, yd: 0, td: 0, ex: 0, ef: 0, lg: null });
        c.tgt++; if (s.res === "Complete") { c.rec++; c.yd += s.gain; if (s.td) c.td++; if (s.gain >= 15) c.ex++; c.lg = c.lg == null ? s.gain : Math.max(c.lg, s.gain) } if (eff(s)) c.ef++;
      }
    });
    var vals = function (m) { return Object.keys(m).map(function (k) { return m[k] }) };
    var avg = function (a, b) { return b ? (a / b).toFixed(1) : "–" };
    var hp = "<tr><th>Passing</th><th>Cmp/Att</th><th>Cmp %</th><th>Yds</th><th>Yds/att</th><th>Long</th><th>TD</th><th>INT</th><th>Sacked</th></tr>";
    vals(QB).sort(function (a, b) { return b.att - a.att }).forEach(function (o) {
      hp += "<tr><td>" + esc(who(o.n)) + "</td><td>" + o.cmp + "/" + o.att + "</td><td>" + pct(o.cmp, o.att) + "%</td><td>" + o.yd + "</td><td>" + avg(o.yd, o.att) + "</td><td>" + (o.lg == null ? "–" : o.lg) + "</td><td>" + o.td + "</td><td>" + o.int + "</td><td>" + o.sk + (o.sk ? " (" + o.sky + ")" : "") + "</td></tr>";
    });
    var hr = "<tr><th>Rushing</th><th>Carries</th><th>Yds</th><th>Avg</th><th>Long</th><th>TD</th><th>10+ runs</th><th>Eff</th><th>Fumbles</th></tr>";
    vals(RU).sort(function (a, b) { return b.car - a.car }).forEach(function (o) {
      hr += "<tr class='" + (o.car < 3 ? "small" : "") + "'><td>" + esc(who(o.n)) + "</td><td>" + o.car + "</td><td>" + o.yd + "</td><td>" + avg(o.yd, o.car) + "</td><td>" + o.lg + "</td><td>" + o.td + "</td><td>" + o.ex + "</td><td>" + pct(o.ef, o.car) + "%</td><td>" + o.fum + "</td></tr>";
    });
    var hc = "<tr><th>Receiving</th><th>Targets</th><th>Catches</th><th>Yds</th><th>Yds/catch</th><th>Long</th><th>TD</th><th>15+ catches</th><th>Eff</th></tr>";
    vals(RC).sort(function (a, b) { return b.tgt - a.tgt }).forEach(function (o) {
      hc += "<tr class='" + (o.tgt < 3 ? "small" : "") + "'><td>" + esc(who(o.n)) + "</td><td>" + o.tgt + "</td><td>" + o.rec + "</td><td>" + o.yd + "</td><td>" + avg(o.yd, o.rec) + "</td><td>" + (o.lg == null ? "–" : o.lg) + "</td><td>" + o.td + "</td><td>" + o.ex + "</td><td>" + pct(o.ef, o.tgt) + "%</td></tr>";
    });
    // offense totals
    var TE = P, T = { pl: P.length, yd: 0, ra: 0, ry: 0, pa: 0, pc: 0, py: 0, sk: 0, sky: 0, fd: 0, td: 0, to: 0, ex: 0, ef: 0 };
    P.forEach(function (s) {
      T.yd += s.gain; if (eff(s)) T.ef++;
      if (s.td) T.td++; else if (s.gain >= s.dist && s.res !== "Interception" && s.res !== "Fumble") T.fd++;
      if (s.res === "Interception" || s.res === "Fumble") T.to++;
      if (s.res === "Rush" || s.res === "Scramble" || (s.res === "Fumble" && s.pt === "Run")) { T.ra++; T.ry += s.gain; if (s.gain >= 10) T.ex++ }
      else if (s.res === "Sack") { T.sk++; T.sky += s.gain }
      else if (s.pt === "Pass") { T.pa++; if (s.res === "Complete") { T.pc++; T.py += s.gain; if (s.gain >= 15) T.ex++ } }
    });
    var tot = "<tr><th>Offense</th><th>Plays</th><th>Total yds</th><th>Yds/play</th><th>Rushing</th><th>Avg/rush</th><th>Passing</th><th>1st downs</th>" + (showSr() ? "<th>Eff</th>" : "") + (showEpa() ? "<th>EPA</th><th>EPA/play</th>" : "") + "<th>Explosive</th><th>TD</th><th>TO</th></tr>" +
      "<tr><td>Totals</td><td>" + T.pl + "</td><td>" + T.yd + "</td><td>" + (T.pl ? (T.yd / T.pl).toFixed(1) : "–") + "</td><td>" + T.ra + " for " + T.ry + "</td><td>" + (T.ra ? (T.ry / T.ra).toFixed(1) : "–") + "</td><td>" + T.pc + "/" + T.pa + ", " + T.py + " yds" + (T.sk ? " (" + T.sk + " sack" + (T.sk > 1 ? "s" : "") + ", " + T.sky + ")" : "") + "</td><td>" + T.fd + "</td>" + (showSr() ? "<td>" + pct(T.ef, T.pl) + "%</td>" : "") + (showEpa() ? "<td>" + epaTxt(TE.length ? epaSum(TE) : null).replace(/(\.\d)\d$/, "$1") + "</td><td>" + epaTxt(epaPer(TE)) + "</td>" : "") + "<td>" + T.ex + "</td><td>" + T.td + "</td><td>" + T.to + "</td></tr>";
    var TC = 11 + (showSr() ? 0 : -1) + (showEpa() ? 2 : 0);
    var PO = S.snaps.filter(function (s) { return s.pen && s.pen.side === "O" }), PD = S.snaps.filter(function (s) { return s.pen && s.pen.side === "D" });
    var pydO = PO.reduce(function (t, s) { return t + (s.pen.y || 0) }, 0), pydD = PD.reduce(function (t, s) { return t + (s.pen.y || 0) }, 0);
    var TR = S.snaps.filter(function (x) { return x.kind === "try" }), pat = TR.filter(function (x) { return x.res === "PAT" }), two = TR.filter(function (x) { return x.res !== "PAT" });
    var touchdowns = S.snaps.filter(function (x) { return x.td }).length;
    if (TR.length || touchdowns) tot += "<tr><td>Scoring</td><td colspan='" + TC + "'>" + touchdowns + " TD · PAT " + pat.filter(function (x) { return x.good }).length + "/" + pat.length + " · 2-pt " + two.filter(function (x) { return x.good }).length + "/" + two.length + " · " + (touchdowns * 6 + pat.filter(function (x) { return x.good }).length + two.filter(function (x) { return x.good }).length * 2) + " points from the offense</td></tr>";
    var TP = topNow(); if (S.snaps.length) tot += "<tr><td>Time of poss.</td><td colspan='" + TC + "'>Us " + fmtClock(TP.us) + " · Them " + fmtClock(TP.them) + " (est" + (TP.elapsed ? ", " + Math.round(100 * TP.us / TP.elapsed) + "% ours" : "") + ") · set the clock at the start of each drive to sharpen it</td></tr>";
    tot += "<tr><td>Penalties</td><td colspan='" + TC + "'>On us " + PO.length + " for " + pydO + " yds · On them " + PD.length + " for " + pydD + " yds" + (PD.filter(function (s) { return s.pen.afd }).length ? " (" + PD.filter(function (s) { return s.pen.afd }).length + " gave us a 1st down)" : "") + "</td></tr>";
    $("tTotals").innerHTML = (P.length || PO.length || PD.length) ? tot : "<tr><td>No plays yet.</td></tr>";
    $("tPass").innerHTML = vals(QB).length ? hp : "<tr><td>No passes yet.</td></tr>";
    $("tRush").innerHTML = vals(RU).length ? hr : "<tr><td>No runs yet. Tap the ball carrier after the result.</td></tr>";
    $("tRec").innerHTML = vals(RC).length ? hc : "<tr><td>No targets yet. Tap the target after the result.</td></tr>";

    // calls table
    var calls = callStats(P);
    var EA = showEpa(), SR = showSr(), epCell = function (A) { var v = epaPer(A); return EA ? "<td class='" + (A.length >= 3 && v != null ? (v >= .15 ? "epa-good" : v <= -.15 ? "epa-bad" : "") : "") + "'>" + epaTxt(v) + "</td>" : "" };
    var byCall = function (k) { return P.filter(function (s) { return s.call === k }) };
    h = "<tr><th>Call</th><th>Type</th><th>Snaps</th><th>Yds/play</th>" + (SR ? "<th>Eff</th>" : "") + (EA ? "<th>EPA/play</th>" : "") + "<th>Explosive</th><th>Scrambles</th></tr>";
    calls.forEach(function (c) {
      h += "<tr class='" + (c.n < 3 ? "small" : "") + "'><td>" + esc(c.call) + "</td><td>" + c.type + "</td><td>" + c.n + "</td><td>" + c.ypp.toFixed(1) + "</td>" + (SR ? "<td>" + c.eff + "%</td>" : "") + epCell(byCall(c.call)) + "<td>" + c.exp + "</td><td>" + (c.p ? c.scr : "–") + "</td></tr>";
    });
    var ranked = EA ? calls.map(function (c) { return { k: c.call, n: c.n, v: epaPer(byCall(c.call)) } }).filter(function (r) { return r.n >= 3 && r.v != null }).sort(function (a, b) { return b.v - a.v }) : [];
    var eb = $("epaBest"); if (eb) { eb.hidden = ranked.length < 2; var up = ranked.filter(function (r) { return r.v > 0 }).slice(0, 3), dn = ranked.filter(function (r) { return r.v < 0 }).reverse().slice(0, 3), li = function (A) { return A.map(function (r) { return esc(r.k) + " " + epaTxt(r.v) }).join(", ") };
      eb.innerHTML = ranked.length < 2 ? "" : "<b>By EPA (3+ snaps):</b> adding points: " + (up.length ? li(up) : "none yet") + " · costing points: " + (dn.length ? li(dn) : "none") + ".<br><span class='note'>EPA = points a play added or cost, from down, distance and field position before and after it.</span>" }
    $("tCall").innerHTML = calls.length ? h : "<tr><td>Tag our call to fill this in.</td></tr>";
    var cons = conceptStats(P);
    h = "<tr><th>Concept</th><th>Calls used</th><th>Snaps</th><th>Yds/play</th>" + (SR ? "<th>Eff</th>" : "") + (EA ? "<th>EPA/play</th>" : "") + "<th>Explosive</th></tr>";
    cons.forEach(function (c) {
      h += "<tr class='" + (c.n < 3 ? "small" : "") + "'><td>" + esc(c.call) + "</td><td>" + esc(c.parts.join(", ")) + "</td><td>" + c.n + "</td><td>" + c.ypp.toFixed(1) + "</td>" + (SR ? "<td>" + c.eff + "%</td>" : "") + epCell(P.filter(function (s) { return s.call && conceptOf(s.call) === c.call })) + "<td>" + c.exp + "</td></tr>";
    });
    $("tConcept").innerHTML = cons.length ? h : "<tr><td>Concept totals show once plays are charted.</td></tr>";
    var fm = {};
    P.filter(inQ).forEach(function (s) {
      if (!s.call && !s.form) return;
      var k = [s.form || "", s.motion || "", s.call || "", s.rpo || ""].join("|");
      var o = fm[k] || (fm[k] = { f: s.form || "", m: s.motion || "", c: s.call || "", r: s.rpo || "", n: 0, yds: 0, ef: 0, exp: 0, r_: 0, p_: 0, scr: 0 });
      if (s.res === "Scramble") o.scr++;
      o.n++; o.yds += s.gain; if (eff(s)) o.ef++; if (s.pt === "Run") o.r_++; else o.p_++;
      if ((s.pt === "Run" && s.gain >= 10) || (s.pt === "Pass" && s.gain >= 15)) o.exp++;
    });
    var fl = Object.keys(fm).map(function (k) { var o = fm[k]; o.ypp = o.yds / o.n; o.eff = pct(o.ef, o.n); return o })
      .sort(function (a, b) { return b.n - a.n || b.eff - a.eff || b.ypp - a.ypp });
    h = "<tr><th>Formation</th><th>Motion</th><th>Play</th><th>RPO</th><th>Run / Pass</th><th>Snaps</th><th>Yds/play</th><th>Eff</th><th>Explosive</th><th>Scrambles</th></tr>";
    fl.forEach(function (o) {
      h += "<tr class='" + (o.n < 3 ? "small" : "") + "'><td>" + esc(o.f || "–") + "</td><td>" + esc(o.m || "–") + "</td><td>" + esc(o.c || "–") + "</td><td>" + esc(o.r || "–") + "</td><td>" + o.r_ + " / " + o.p_ + "</td><td>" + o.n + "</td><td>" + o.ypp.toFixed(1) + "</td><td>" + o.eff + "%</td><td>" + o.exp + "</td><td>" + (o.p_ ? o.scr : "–") + "</td></tr>";
    });
    $("tFull").innerHTML = fl.length ? h : "<tr><td>Full calls show once plays are charted.</td></tr>";

    // by quarter
    h = "<tr><th>Qtr</th><th>Snaps</th>" + LC.map(function (c) { return "<th>" + c[1] + "</th>" }).join("") + "<th>Blitz</th></tr>";
    [1, 2, 3, 4, 5].forEach(function (q) {
      var a = P.filter(function (s) { return s.qtr === q }); if (!a.length) return;
      h += "<tr class='" + (a.length < 5 ? "small" : "") + "'><td>" + (q === 5 ? "OT" : "Q" + q) + "</td><td>" + a.length + "</td>" + LC.map(function (c) { return "<td>" + esc(mix(tally(a, c[0]), c[2])) + "</td>" }).join("") + "<td>" + blitzRate(a).p + "%</td></tr>";
    });
    $("tQtr").innerHTML = P.length ? h : "<tr><td>No snaps yet.</td></tr>";

    renderOC(P, calls);
    try { plWire() } catch (e) {}
  }
  function conceptStats(P) {
    var m = {};
    P.forEach(function (s) {
      if (!s.call) return;
      var k = conceptOf(s.call), o = m[k] || (m[k] = { call: k, parts: [], n: 0, yds: 0, ef: 0, exp: 0 });
      if (o.parts.indexOf(s.call) < 0) o.parts.push(s.call);
      o.n++; o.yds += s.gain; if (eff(s)) o.ef++;
      if ((s.pt === "Run" && s.gain >= 10) || (s.pt === "Pass" && s.gain >= 15)) o.exp++;
    });
    return Object.keys(m).map(function (k) { var o = m[k]; o.ypp = o.yds / o.n; o.eff = pct(o.ef, o.n); return o })
      .sort(function (a, b) { return (b.n >= 3) - (a.n >= 3) || b.eff - a.eff || b.ypp - a.ypp });
  }
  function scrTag(n) { return n ? " <span class='tag hot'>" + (n > 1 ? n + " scrambles" : "scramble") + "</span>" : "" }
  function callStats(P) {
    var m = {};
    P.forEach(function (s) {
      if (!s.call) return;
      var k = s.call;
      var o = m[k] || (m[k] = { call: s.call, r: 0, p: 0, n: 0, yds: 0, ef: 0, exp: 0, scr: 0 });
      if (s.res === "Scramble") o.scr++;
      o.n++; o.yds += s.gain; if (eff(s)) o.ef++; if (s.pt === "Run") o.r++; else o.p++;
      if ((s.pt === "Run" && s.gain >= 10) || (s.pt === "Pass" && s.gain >= 15)) o.exp++;
    });
    return Object.keys(m).map(function (k) { var o = m[k]; o.ypp = o.yds / o.n; o.eff = pct(o.ef, o.n); o.type = o.r && o.p ? "Mix" : (o.r ? "Run" : "Pass"); return o })
      .sort(function (a, b) { return (b.n >= 3) - (a.n >= 3) || b.eff - a.eff || b.ypp - a.ypp });
  }
  function sheetIdeas(c, calls) {
    var keys = sitKeys(c), secs = SHEET.filter(function (x) { return x.kind === "sit" && keys.indexOf(x.key) >= 0 }), label;
    var stat = {}; calls.forEach(function (x) { stat[x.call] = x });
    if (secs.length) label = secs.map(function (x) { return x.name.replace(/\s*\(.*\)/, "") }).join(" / ");
    else { secs = SHEET.filter(function (x) { return x.kind === "form" }); label = "base plays" }
    var cands = [];
    secs.forEach(function (sec) { sec.plays.forEach(function (pl) {
      if (c.dn === 4 && pl.d) { var r = pl.d.split("-").map(Number), hi = r[1] || r[0]; if (c.dist < r[0] || c.dist > hi) { if (!(pl.d === "7" && c.dist >= 7)) return } }
      var st = stat[pl.t], sc = 0, note = "not called yet";
      if (st) { sc = st.eff / 100 * 2 + Math.min(st.ypp, 15) / 15 + (st.n >= 2 ? .3 : 0); note = st.ef + "/" + st.n + " tonight, " + st.ypp.toFixed(1) + " a play"; if (st.n >= 2 && st.eff < 34) sc -= 1.5 }
      else sc = .9;
      SCOUT_CALLS.forEach(function (k) { if (pl.t.indexOf(k[0]) >= 0) { sc += k[1] * .6; note += "; " + k[2] } });
      cands.push({ t: pl.t, sc: sc, note: note, used: !!st });
    }) });
    if (!cands.length) return "";
    var seen = {}; cands = cands.filter(function (x) { if (seen[x.t]) return false; seen[x.t] = 1; return true });
    if (!secs[0] || secs[0].kind === "form") cands = cands.filter(function (x) { return x.used });
    cands.sort(function (a, b) { return b.sc - a.sc });
    if (!cands.length) return "";
    return label + " (" + ddText(c) + "): " + cands.slice(0, 3).map(function (x) { return x.t + " (" + x.note + ")" }).join(" · ") + ".";
  }
  function renderOC(P, calls) {
    var c = S.cur, lines = [];
    if (!P.length) {
      $("ocCard").innerHTML = "<h3>Before series " + c.series + "</h3><p>Chart a few snaps and the report to the OC builds itself here." + (S.pre ? " Until then, the scout:" : " Send a scout from the Report Builder to see the opponent's tendencies here.") + "</p>" + (S.pre ? "<p style='color:#e6e6e8;line-height:1.45'>" + esc(S.pre) + "</p>" : "");
      return;
    }
    // 1 playing
    var LC = lookCols(P), bl = blitzRate(P), segs = [];
    LC.forEach(function (col) {
      var t = tally(P, col[0]); if (!t.n) return;
      var nm = col[2] || function (v) { return v };
      segs.push(nm(t.top[0]) + " " + t.m[t.top[0]] + "/" + t.n + (t.top[1] && col[0] !== "box" ? " (then " + nm(t.top[1]) + " " + t.m[t.top[1]] + ")" : ""));
    });
    var l1 = (segs.length ? segs.join(", ") : "Looks not tagged") + ", blitz " + bl.b + "/" + bl.n + ".";
    var lastSer = Math.max.apply(null, P.map(function (s) { return s.series }));
    var last = P.filter(function (s) { return s.series === lastSer }), before = P.filter(function (s) { return s.series < lastSer });
    LC.forEach(function (col) {
      var lc = tally(last, col[0]), bc = tally(before, col[0]), nm = col[2] || function (v) { return v };
      if (last.length >= 3 && before.length >= 5 && lc.n >= 3 && bc.n && lc.top[0] !== bc.top[0] && pct(lc.m[lc.top[0]], lc.n) >= 60) l1 += " Change last series: " + nm(lc.top[0]) + " " + lc.m[lc.top[0]] + "/" + lc.n + " (was " + nm(bc.top[0]) + ").";
    });
    var lb = blitzRate(last), bb = blitzRate(before);
    if (last.length >= 3 && before.length >= 5 && lb.p - bb.p >= 30) l1 += " Pressure up last series: " + lb.b + " of " + lb.n + ".";
    var sa = SCOUT.sits.ALL, ss = SCOUT_SHELL.sits.ALL;
    if (sa) l1 += S.dmode === "full" && sa.cov ? " Scout: " + covName(sa.cov[0]) + " " + pct(sa.cov[1], sa.cn) + "%, blitz " + pct(sa.bl, sa.n) + "%." : " Scout: " + (ss ? ss[0].toLowerCase() + " " + pct(ss[1], ss[2]) + "%, " : "") + "blitz " + pct(sa.bl, sa.n) + "%.";
    lines.push(["They're playing", l1]);
    // 2 working
    var good = calls.filter(function (x) { return x.n >= 3 && x.eff >= 50 }).slice(0, 2);
    var bad = calls.filter(function (x) { return x.n >= 3 && x.eff < 35 }).sort(function (a, b) { return a.eff - b.eff })[0];
    var l2 = good.length ? good.map(function (x) { return x.call + " " + x.ef + "/" + x.n + " eff, " + x.ypp.toFixed(1) + " a play" }).join("; ") + "." : "Nothing with 3+ snaps is winning yet.";
    if (bad) l2 += " Not working: " + bad.call + " " + bad.ef + "/" + bad.n + ".";
    var named = good.map(function (x) { return conceptOf(x.call) });
    var gc = conceptStats(P).filter(function (x) { return x.parts.length > 1 && x.n >= 3 && x.eff >= 50 && named.indexOf(x.call) < 0 })[0];
    if (gc) l2 += " Concept: " + gc.call + " " + gc.ef + "/" + gc.n + " (" + gc.parts.join(" + ") + ").";
    var hh = []; var cm = {};
    P.forEach(function (s) { var k = s.target && s.res === "Complete" ? s.target : (s.pt === "Run" ? s.carrier : null); if (!k) return; var o = cm[k] || (cm[k] = { n: 0, y: 0, e: 0 }); o.n++; o.y += s.gain; if (eff(s)) o.e++ });
    Object.keys(cm).forEach(function (k) { var o = cm[k]; if (o.n >= 4 && o.e / o.n >= .6) hh.push([k, o]) });
    hh.sort(function (a, b) { return b[1].y - a[1].y });
    if (hh.length) l2 += " Hot hand: " + who(hh[0][0]) + ", " + hh[0][1].n + " touches, " + hh[0][1].y + " yds.";
    var keyCol = LC.filter(function (c) { return c[0] === "box" })[0] || LC.filter(function (c) { return c[0] === "shell" })[0] || LC[0];
    if (keyCol) {
      var kt = tally(P, keyCol[0]);
      if (kt.n >= 5) {
        var lookV = kt.top[0], vs = callStats(P.filter(function (s) { return s[keyCol[0]] === lookV })).filter(function (x) { return x.n >= 2 && x.eff >= 50 })[0];
        if (vs) l2 += " Vs " + (keyCol[2] || function (v) { return v })(lookV) + ": " + vs.call + " " + vs.ef + "/" + vs.n + ".";
      }
    }
    lines.push(["Working", l2]);
    // 3 next series
    var ideas = [];
    SITS.forEach(function (row) {
      if (row[0] === "Open field") return;
      var a = P.filter(row[1]); if (a.length < 5) return;
      var b = blitzRate(a); if (b.p >= 50) ideas.push(row[0] + ": they pressure " + b.b + "/" + b.n + " — have the hot or screen ready.");
      LC.forEach(function (col) { var t = tally(a, col[0]); if (t.n >= 5 && pct(t.m[t.top[0]], t.n) >= 70) ideas.push(row[0] + ": " + (col[2] || function (v) { return v })(t.top[0]) + " " + t.m[t.top[0]] + "/" + t.n + ".") });
      var rp = runPass(a); if (a.length >= 6 && (rp.rp >= 80 || rp.rp <= 20)) ideas.push("Our tell: " + row[0] + " we're " + (rp.rp >= 80 ? rp.r + "/" + a.length + " run" : rp.p + "/" + a.length + " pass") + " — break it.");
    });
    if (ideas.length < 2) {
      var sc = [];
      var z = ZONES_.filter(function (r) { return r[1]({ yl: S.cur.yl }) })[0], zs = z && SCOUT.sits[z[0]], dk = DD_SITS.filter(function (r) { return r[1](S.cur) })[0], ds = dk && SCOUT.sits[dk[0]];
      if (ds && ds.cov) sc.push("Scout " + dk[0] + ": " + covName(ds.cov[0]) + " " + ds.cov[1] + "/" + ds.cn + ", blitz " + ds.bl + "/" + ds.n);
      if (zs && zs.cov && (!dk || z[0] !== "Open field")) sc.push(z[0].toLowerCase() + " " + covName(zs.cov[0]) + " " + zs.cov[1] + "/" + zs.cn);
      if (!sc.length && SCOUT.sits["3rd & 10+"]) sc.push("Scout: 3rd & 10+ blitz " + SCOUT.sits["3rd & 10+"].bl + "/" + SCOUT.sits["3rd & 10+"].n);
      if (sc.length) ideas.push(sc.join("; ") + ".");
    }
    // nothing stands out yet (no scout, few snaps per situation): say so instead of a blank line
    if (!ideas.length) ideas.push("Nothing stands out yet: no situation has 5+ snaps with a clear tendency, and there's no scout for this spot. Tag their looks to sharpen it.");
    lines.push(["Next series", ideas.slice(0, 2).join(" ")]);
    var si = sheetIdeas(c, calls); if (si) lines.push(["From the call sheet", si]);
    var html = "<h3>Before series " + c.series + " <small style='color:#b9bbc0'>Q" + c.qtr + " · " + P.length + " plays charted</small></h3><ol>";
    lines.forEach(function (l, i) { html += "<li><b>" + (l[0] === "From the call sheet" ? "▸" : i + 1) + "</b><div><span class='k'>" + l[0] + "</span>" + esc(l[1]) + "</div></li>" });
    html += "<li><b>4</b><div><span class='k'>Situation</span>4th down from " + ballText(c.yl).toLowerCase() + ": " + fourthNum(c.yl) + ". Check the card for score and clock.</div></li></ol>";
    $("ocCard").innerHTML = html;
  }

  // ---------- log ----------
  function playerText(s) {
    var t = [];
    if (s.pt === "Pass" && s.qb) t.push("QB #" + s.qb + (s.target ? " → " + who(s.target) : (s.res === "Scramble" ? " run" : s.res === "Sack" ? " sacked" : "")));
    else if (s.carrier) t.push(who(s.carrier));
    return t.join(" ");
  }
  function outcomeTags(s) {
    if (s.vic) return "<span class='tag vic'>Victory · not in stats</span>";
    if (s.kind === "try") return "<span class='tag " + (s.good ? "good" : "bad") + "'>" + (s.res === "PAT" ? "PAT" : "2-pt") + (s.good ? " good" : " no good") + "</span>";
    if (s.gain == null) return "<span class='tag hot'>Waiting for spot</span>";
    if (s.res === "Penalty") return "<span class='tag " + (s.pen && s.pen.side === "X" ? "off" : s.pen && s.pen.side === "D" ? "good" : "bad") + "'>" + esc(s.pen ? s.pen.n + (s.pen.side === "O" ? " on us" : s.pen.side === "X" ? "" : " on them") : "Penalty") + "</span>" + (s.pen && s.pen.afd ? "<span class='tag good'>Auto 1st</span>" : "") + (s.pen && s.pen.lod ? "<span class='tag bad'>Loss of down</span>" : "") + (s.pen && s.pen.dead ? "<span class='tag'>no play</span>" : "") + (s.pen && s.pen.also ? "<span class='tag'>also flagged: " + esc(s.pen.also) + " (declined)</span>" : "") + (s.pen && s.pen.play ? "<span class='tag'>+ play " + s.pen.play + "</span>" : "");
    var t = [];
    if (s.td) t.push("<span class='tag good'>TD</span>");
    else if (s.res === "Interception" || s.res === "Fumble") t.push("<span class='tag bad'>Turnover</span>");
    else if (s.gain >= s.dist) t.push("<span class='tag good'>1st down</span>");
    if ((s.pt === "Run" && s.gain >= 10) || (s.pt === "Pass" && s.gain >= 15)) t.push("<span class='tag hot'>Explosive</span>");
    if (s.res !== "Interception" && s.res !== "Fumble") t.push(eff(s) ? "<span class='tag'>Eff ✓</span>" : "<span class='tag'>Not eff</span>");
    if (s.gain < 0) t.push("<span class='tag bad'>Loss</span>");
    if (s.declined) t.push("<span class='tag'>Declined: " + esc(s.declined) + "</span>");
    if (s.mulligan) t.push("<span class='tag mul'>" + MULL_NAME + "</span>");
    return t.join("");
  }

  // ---------- film: this device's camera records; each logged play gets the clip since the last one ----------
  var FILM = { on: false, rec: null, stream: null, chunks: [], have: {}, lastId: null, n: 0, facing: "environment", lock: null, mime: "" };
  function filmGame() { return (SY.cfg && SY.cfg.code) || "local" }
  function filmKey(id) { return NS + "|" + filmGame() + "|" + id }
  var filmDb = null;
  function fdb() {
    if (filmDb) return filmDb;
    filmDb = new Promise(function (ok, bad) { var r = indexedDB.open("solutions-clips", 1); r.onupgradeneeded = function () { r.result.createObjectStore("clips") }; r.onsuccess = function () { ok(r.result) }; r.onerror = function () { bad(r.error) } });
    return filmDb;
  }
  function fput(k, v) { return fdb().then(function (db) { return new Promise(function (ok, bad) { var t = db.transaction("clips", "readwrite"); t.objectStore("clips").put(v, k); t.oncomplete = ok; t.onerror = function () { bad(t.error) } }) }) }
  function fget(k) { return fdb().then(function (db) { return new Promise(function (ok) { var q = db.transaction("clips").objectStore("clips").get(k); q.onsuccess = function () { ok(q.result) }; q.onerror = function () { ok(null) } }) }) }
  function filmLoadKeys() {
    if (!window.indexedDB) return;
    fdb().then(function (db) { var q = db.transaction("clips").objectStore("clips").getAllKeys(); q.onsuccess = function () { var pre = NS + "|" + filmGame() + "|"; FILM.have = {}; (q.result || []).forEach(function (k) { if (String(k).indexOf(pre) === 0) FILM.have[k] = 1 }); renderLog() } }, function () {});
  }
  function filmPickMime() { var c = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"]; for (var i = 0; i < c.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c[i])) return c[i]; return "" }
  function filmStartRec() {
    var opts = { videoBitsPerSecond: 1500000 }; if (FILM.mime) opts.mimeType = FILM.mime;
    var r = new MediaRecorder(FILM.stream, opts), mine = []; r._chunks = mine;
    r.ondataavailable = function (e) { if (e.data && e.data.size) mine.push(e.data) };
    r.start(1000); FILM.rec = r; motStart();
  }
  function filmSaveBlob(snapId, blob, seg) {
    if (!blob || blob.size <= 2000 || !snapId) return;
    var k = filmKey(snapId);
    fput(k, blob).then(function () {
      FILM.have[k] = 1; FILM.n++;
      // auto-trim to the snap and the end of the play, and keep two stills (the look, and just after the snap)
      var tr = null; try { tr = seg ? motDetect(seg.m) : null } catch (e) {}
      var fr = Promise.resolve();
      if (tr) { trimSave(k, { a: tr.a, b: tr.b, snap: tr.snap, auto: 1, ta: Date.now() }); fr = motFrames(seg, tr, k) }
      return fr.catch(function () {});
    }, function () { toast("Couldn't save the clip. The device may be out of storage."); throw 0 }).then(function () { cloudQueue(filmGame(), snapId, k); filmStatus(); renderLog() }, function () {});
  }
  // ---------- auto-trim: watch the camera while filming, find the snap and the end of each play ----------
  var MOT = { seg: null, timer: null, vid: null, c1: null, c2: null, prev: null };
  function motStart() { MOT.seg = { t0: Date.now(), m: [], fr: [], lastFr: -9 }; MOT.prev = null; if (!MOT.timer) MOT.timer = setInterval(motTick, 125) }
  function motStop() { clearInterval(MOT.timer); MOT.timer = null; if (MOT.vid) MOT.vid.srcObject = null }
  function motVid() {
    if (!MOT.vid) { var v = document.createElement("video"); v.muted = true; v.autoplay = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true"); v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1"; document.body.appendChild(v); MOT.vid = v }
    if (MOT.vid.srcObject !== FILM.stream) { MOT.vid.srcObject = FILM.stream; try { var p = MOT.vid.play(); if (p && p.catch) p.catch(function () {}) } catch (e) {} }
    return MOT.vid;
  }
  function motTick() {
    var seg = MOT.seg; if (!FILM.on || !FILM.stream || !seg) return;
    var v = motVid(); if (!v.videoWidth) return;
    var t = (Date.now() - seg.t0) / 1000;
    try {
      var c = MOT.c1 || (MOT.c1 = document.createElement("canvas")); c.width = 64; c.height = 36;
      var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(v, 0, 0, 64, 36);
      var d = x.getImageData(0, 0, 64, 36).data, g = new Uint8Array(64 * 36), j;
      for (var i = 0; i < d.length; i += 4) g[i >> 2] = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10;
      if (MOT.prev) { var moved = 0; for (j = 0; j < g.length; j++) if (Math.abs(g[j] - MOT.prev[j]) > 18) moved++; seg.m.push([t, moved / g.length]); if (seg.m.length > 4800) seg.m.shift() }
      MOT.prev = g;
      // a 1280-wide still every half second, kept only while this clip runs (last 60 seconds)
      if (t - seg.lastFr >= 0.5) {
        seg.lastFr = t; var W = Math.min(1280, v.videoWidth), H = Math.round(W * v.videoHeight / v.videoWidth), c2 = MOT.c2 || (MOT.c2 = document.createElement("canvas"));
        c2.width = W; c2.height = H; c2.getContext("2d").drawImage(v, 0, 0, W, H);
        c2.toBlob(function (b) { if (b && MOT.seg === seg) { seg.fr.push([t, b]); if (seg.fr.length > 120) seg.fr.shift() } }, "image/jpeg", 0.72);
      }
    } catch (e) {}
  }
  // m = [[seconds, share of pixels moving]]: the snap is the biggest jump from a quiet line-up into everyone moving
  function motDetect(m) {
    if (!m || m.length < 24) return null;
    var sm = m.map(function (r, i) { var a = 0, n = 0; for (var k = i - 1; k <= i + 1; k++) if (k >= 0 && k < m.length) { a += m[k][1]; n++ } return a / n });
    var avg = function (t1, t2) { var a = 0, n = 0; for (var i = 0; i < m.length; i++) if (m[i][0] >= t1 && m[i][0] < t2) { a += sm[i]; n++ } return n >= 3 ? a / n : null };
    var best = null, last = m[m.length - 1][0];
    for (var i = 0; i < m.length; i++) {
      var t = m[i][0]; if (t < 1.5 || t > last - 1.5) continue;
      var bf = avg(t - 1.5, t), af = avg(t, t + 2.5); if (bf == null || af == null) continue;
      var sc = af - 1.5 * bf;
      if (af >= 2.2 * Math.max(bf, 0.004) && (!best || sc > best.sc)) best = { t: t, sc: sc, bf: bf, af: af };
    }
    if (!best || best.af < 0.02) return null;
    var thr = (best.bf + best.af) / 2, snap = best.t;
    for (i = 0; i < m.length; i++) if (m[i][0] >= best.t - 0.6 && sm[i] >= thr) { snap = m[i][0]; break }
    var quiet = best.bf + (best.af - best.bf) * 0.3, end = null;
    for (i = 0; i < m.length; i++) { var tt = m[i][0]; if (tt < snap + 3) continue; var q = avg(tt, tt + 1.5); if (q != null && q <= quiet) { end = tt; break } }
    var r1 = function (x) { return Math.round(x * 10) / 10 }, b = end == null ? null : Math.min(last, end + 1.5, snap + 20);
    return { a: r1(Math.max(0, snap - 1.2)), b: b == null ? null : r1(b), snap: r1(snap) };
  }
  function motFrames(seg, tr, k) {
    var near = function (t) { var best = null; seg.fr.forEach(function (f) { if (!best || Math.abs(f[0] - t) < Math.abs(best[0] - t)) best = f }); return best && Math.abs(best[0] - t) <= 1 ? best[1] : null };
    var pre = near(tr.snap - 0.4), post = near(tr.snap + 1.5), P = [];
    if (pre) P.push(fput("frm|" + k + "|pre", pre)); if (post) P.push(fput("frm|" + k + "|post", post));
    return Promise.all(P);
  }
  // trims: this device's are kept by clip key; online ones ride on the clip's record so every device plays them
  var TRIM_KEY = "solutions-trims" + NS;
  function trimsLocal() { try { return JSON.parse(localStorage.getItem(TRIM_KEY) || "{}") } catch (e) { return {} } }
  function trimSave(k, tr) { var m = trimsLocal(); m[k] = tr; var ks = Object.keys(m); if (ks.length > 3000) ks.slice(0, ks.length - 3000).forEach(function (x) { delete m[x] }); try { localStorage.setItem(TRIM_KEY, JSON.stringify(m)) } catch (e) {} }
  function trimOf(id) {
    if (!id) return null; var l = trimsLocal()[filmKey(id)], r = remoteClips()[id], rt = r && (r.a != null || r.b != null) ? r : null;
    var t = !l ? rt : !rt ? l : ((rt.ta || 0) > (l.ta || 0) ? rt : l);
    return t && (t.a != null || t.b != null) ? { a: t.a || 0, b: t.b || null, auto: !!t.auto } : null;
  }
  // play only the trimmed part: start at the snap, stop after the whistle (or loop the play)
  function trimPlay(vid, tr, onEnd) {
    vid._tr = tr || null; vid._trEnd = onEnd || null;
    if (vid._trWired) return; vid._trWired = 1;
    vid.addEventListener("loadedmetadata", function () { var t = vid._tr; if (t && t.a > 0) try { vid.currentTime = t.a } catch (e) {} });
    vid.addEventListener("timeupdate", function () {
      var t = vid._tr; if (!t || vid.paused) return;
      if (vid.loop && t.a && vid.currentTime < t.a - 0.4 && vid.currentTime < 0.6) { try { vid.currentTime = t.a } catch (e) {} return }
      if (t.b && vid.currentTime >= t.b) { if (vid.loop) { try { vid.currentTime = t.a || 0 } catch (e) {} } else { vid.pause(); if (vid._trEnd) vid._trEnd() } }
    });
  }
  // coach fixes a trim by hand: "Start here" / "End here" at the current spot in the clip
  function trimEdit(id, which, vid) {
    if (!id || !vid) return; var cur = Math.round((vid.currentTime || 0) * 10) / 10, t = trimOf(id) || { a: 0, b: null };
    if (which === "full") { vid._tr = null; toast("Showing the full clip"); return }
    var tr = { a: which === "a" ? cur : t.a || 0, b: which === "b" ? cur : t.b, auto: 0, ta: Date.now() };
    if (tr.b != null && tr.b <= tr.a + 0.5) { if (which === "a") tr.b = null; else { toast("End has to be after the start"); return } }
    trimSave(filmKey(id), tr); vid._tr = { a: tr.a, b: tr.b, auto: false };
    var rc = remoteClips()[id];
    if (rc && rc.url && ONLINE) { Object.assign(rc, { a: tr.a, b: tr.b, auto: 0, ta: tr.ta }); solToken().then(function (tk) { return fetch(solSchoolBase() + "/games/" + encodeURIComponent(filmGame()) + "/clips/" + encodeURIComponent(id) + ".json?auth=" + encodeURIComponent(tk), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ a: tr.a, b: tr.b, auto: 0, ta: tr.ta }) }) }).catch(function () {}) }
    toast(which === "a" ? "Clip now starts at " + cur + "s" : "Clip now ends at " + cur + "s"); if (!$("plModal").hidden) plList();
  }
  function filmCut(snapId) {
    var r = FILM.rec; if (!r || r.state === "inactive") return;
    var chunks = r._chunks, seg = MOT.seg;
    r.onstop = function () { filmSaveBlob(snapId, new Blob(chunks, { type: FILM.mime.split(";")[0] || "video/webm" }), seg) };
    r.stop();
    if (FILM.on) filmStartRec();
  }
  // a new play from ANY device (this one or another one on the same game) closes the running clip and starts the next.
  // Plays that were already in the game when filming started, or that load in on a reconnect, never take a clip.
  function filmCheck(remote) {
    if (!S || !S.snaps || !FILM.known) return;
    var tailOk = FILM.tail && Date.now() - FILM.tail.at < 10000;
    if (!FILM.on && !tailOk) return;
    var fresh = S.snaps.filter(function (x) { return x && x.id && !FILM.known[x.id] }).concat(defPlays().filter(function (x) { return !FILM.known[x.id] }));
    if (!fresh.length) return;
    fresh.forEach(function (x) { FILM.known[x.id] = 1 });
    var newer = fresh.filter(function (x) { return !x.t || x.t > FILM.since - 60000 });
    if (!newer.length) return;
    newer.sort(function (a, b) { return (a.t || 0) - (b.t || 0) });
    var last = newer[newer.length - 1]; if (FILM.have[filmKey(last.id)]) return;
    FILM.lastId = last.id; FILM.lastCut = last.def ? { n: "D" + last.n, remote: true, call: "defense · " + (last.res || "") } : { n: S.snaps.indexOf(last) + 1, remote: !!remote, call: last.call || last.res || "" };
    if (FILM.on) filmCut(last.id);
    else { filmSaveBlob(last.id, FILM.tail.blob, FILM.tail.seg); FILM.tail = null; toast("Saved the last clip to play #" + FILM.lastCut.n) }
    filmStatus();
  }
  // ---------- clips online: every clip uploads to Firebase Storage so every device can watch it ----------
  var BUCKET = (window.SOL_CONFIG && window.SOL_CONFIG.bucket) || "", CQ_KEY = "solutions-clipq" + NS, CLOUD = { busy: false, err: null, timer: null };
  // defense plays on the same game, as filmable plays (their ids start with D_)
  function defPlays() {
    var d = SY.mirror && SY.mirror.defense && SY.mirror.defense.snaps; if (!d) return [];
    return Object.keys(d).map(function (k) { var x = d[k]; if (typeof x === "string") { try { x = JSON.parse(x) } catch (e) { return null } } return x && typeof x === "object" ? { id: "D_" + k, t: x.t, n: x.n || "", res: x.res, def: true } : null }).filter(Boolean);
  }
  function remoteClips() { return (SY.mirror && SY.mirror.clips) || {} }
  function hasClip(id) { return !!id && (!!FILM.have[filmKey(id)] || !!remoteClips()[id]) }
  function cloudAuto() { try { return localStorage.getItem("solutions-cloudauto" + NS) !== "0" } catch (e) { return true } }
  function cqGet() { try { return JSON.parse(localStorage.getItem(CQ_KEY) || "[]") } catch (e) { return [] } }
  function cqSet(q) { try { localStorage.setItem(CQ_KEY, JSON.stringify(q)) } catch (e) {} }
  function cloudQueue(code, key, fk) { if (!ONLINE || !BUCKET || code === "local") return; var q = cqGet(); if (!q.some(function (x) { return x.fk === fk })) q.push({ code: code, key: key, fk: fk }); cqSet(q); cloudStatus(); if (cloudAuto()) cloudRun() }
  function cloudRun(force) {
    if (CLOUD.busy || !ONLINE || !BUCKET) return; var q = cqGet(); if (!q.length) { cloudStatus(); return }
    if (!force && !cloudAuto()) { cloudStatus(); return }
    var a = authGet() || {}; if (!a.school) return;
    CLOUD.busy = true; var it = q[0];
    fget(it.fk).then(function (blob) {
      if (!blob) return "gone";
      var ext = /mp4/.test(blob.type) ? ".mp4" : ".webm", path = "schools/" + a.school + "/clips/" + it.code + "/" + it.key + ext;
      return solToken().then(function (t) {
        return fetch("https://firebasestorage.googleapis.com/v0/b/" + BUCKET + "/o?uploadType=media&name=" + encodeURIComponent(path), { method: "POST", headers: { "Authorization": "Firebase " + t, "Content-Type": blob.type || "video/webm" }, body: blob }).then(function (r) { if (!r.ok) throw new Error("upload HTTP " + r.status); return r.json() }).then(function (j) {
          var url = "https://firebasestorage.googleapis.com/v0/b/" + BUCKET + "/o/" + encodeURIComponent(j.name) + "?alt=media&token=" + (j.downloadTokens || "").split(",")[0];
          var rec = { url: url, at: Date.now(), type: blob.type || "video/webm", size: blob.size }, tr = trimsLocal()[it.fk];
          if (tr) { rec.a = tr.a; if (tr.b != null) rec.b = tr.b; if (tr.snap != null) rec.snap = tr.snap; rec.auto = tr.auto ? 1 : 0; rec.ta = tr.ta || Date.now() }
          var upFrame = function (which) {
            return fget("frm|" + it.fk + "|" + which).then(function (fb) {
              if (!fb) return null; var fp = "schools/" + a.school + "/frames/" + it.code + "/" + it.key + "_" + which + ".jpg";
              return fetch("https://firebasestorage.googleapis.com/v0/b/" + BUCKET + "/o?uploadType=media&name=" + encodeURIComponent(fp), { method: "POST", headers: { "Authorization": "Firebase " + t, "Content-Type": "image/jpeg" }, body: fb }).then(function (r) { return r.ok ? r.json() : null }).then(function (fj) { if (fj) rec["f" + which] = "https://firebasestorage.googleapis.com/v0/b/" + BUCKET + "/o/" + encodeURIComponent(fj.name) + "?alt=media&token=" + (fj.downloadTokens || "").split(",")[0] });
            }).catch(function () { return null }); // a still that won't upload never holds up the clip
          };
          return upFrame("pre").then(function () { return upFrame("post") }).then(function () {
            return fetch(solSchoolBase() + "/games/" + encodeURIComponent(it.code) + "/clips/" + encodeURIComponent(it.key) + ".json?auth=" + encodeURIComponent(t), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rec) }).then(function (r) { if (!r.ok) throw new Error("link HTTP " + r.status); return "ok" });
          });
        });
      });
    }).then(function () {
      cqSet(cqGet().filter(function (x) { return x.fk !== it.fk })); CLOUD.busy = false; CLOUD.err = null; cloudStatus(); setTimeout(function () { cloudRun(force) }, 50);
    }, function (e) {
      CLOUD.busy = false; CLOUD.err = String(e && e.message || e); cloudStatus();
      clearTimeout(CLOUD.timer); CLOUD.timer = setTimeout(function () { cloudRun(force) }, 20000); // no signal: try again in 20 seconds
    });
  }
  function cloudStatus() {
    var el = $("cloudState"); if (!el) return;
    if (!ONLINE || !BUCKET) { el.textContent = ""; return }
    var q = cqGet(), mine = q.filter(function (x) { return SY.cfg && x.code === SY.cfg.code }).length, online = Object.keys(remoteClips()).length;
    el.textContent = (online ? online + " clip" + (online === 1 ? "" : "s") + " online for every device" : "No clips online yet for this game") + (q.length ? " · " + q.length + " waiting to upload" + (CLOUD.busy ? " (uploading…)" : CLOUD.err ? " (no signal, retrying)" : !cloudAuto() ? " (tap Upload remaining clips on Wi-Fi)" : "") : "") + ".";
    $("cloudGo").hidden = !q.length;
  }
  setInterval(function () { if (cqGet().length && !CLOUD.busy && cloudAuto()) cloudRun() }, 30000);
  function filmStatus() {
    $("filmGo").textContent = FILM.on ? "■ Stop filming" : "🎥 Film this game";
    $("filmPrev").hidden = !FILM.on; $("filmCam").hidden = !FILM.on;
    $("filmState").innerHTML = FILM.on ? "<span class='filmdot'></span><b>Filming</b> · " + FILM.n + " clip" + (FILM.n === 1 ? "" : "s") + " saved" + (FILM.lastCut ? " · last cut: play #" + FILM.lastCut.n + (FILM.lastCut.call ? " " + esc(FILM.lastCut.call) : "") + (FILM.lastCut.remote ? " (logged on another device)" : "") : " · waiting for the first play") + ". A clip cuts every time any device logs a play. Keep this screen on and the device steady."
      : "Point this device at the field. Each play you log gets its own clip; tap ▶ in OC Report › Every play to watch it.";
  }
  function filmOn() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast("This browser can't record video. Use Safari on iPhone/iPad or Chrome."); return }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: FILM.facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(function (st) {
      FILM.stream = st; FILM.mime = filmPickMime(); $("filmPrev").srcObject = st;
      FILM.on = true; FILM.lastId = S.snaps.length ? S.snaps[S.snaps.length - 1].id : null; FILM.since = Date.now(); FILM.known = {}; FILM.tail = null; FILM.lastCut = null;
      ensureIds(); S.snaps.forEach(function (x) { if (x && x.id) FILM.known[x.id] = 1 }); defPlays().forEach(function (x) { FILM.known[x.id] = 1 }); filmStartRec(); filmStatus();
      try { navigator.wakeLock && navigator.wakeLock.request("screen").then(function (l) { FILM.lock = l }, function () {}) } catch (e) {}
      toast("Filming. Log plays as usual; each one saves a clip.");
    }, function () { toast("Camera blocked. Allow camera access for this site in your browser settings.") });
  }
  function filmOff() {
    FILM.on = false;
    // keep the footage since the last cut for a few seconds: if the play gets logged right after Stop, it still gets its clip
    if (FILM.rec && FILM.rec.state !== "inactive") { var ch = FILM.rec._chunks, tseg = MOT.seg; FILM.rec.onstop = function () { var b = new Blob(ch, { type: FILM.mime.split(";")[0] || "video/webm" }); FILM.tail = b.size > 2000 ? { blob: b, at: Date.now(), seg: tseg } : null }; FILM.rec.stop() }
    motStop();
    FILM.rec = null; if (FILM.stream) FILM.stream.getTracks().forEach(function (t) { t.stop() }); FILM.stream = null;
    try { FILM.lock && FILM.lock.release() } catch (e) {} FILM.lock = null; filmStatus();
  }
  document.addEventListener("visibilitychange", function () { if (FILM.on && document.visibilityState === "visible" && navigator.wakeLock) { navigator.wakeLock.request("screen").then(function (l) { FILM.lock = l }, function () {}) } });
  var clipIdx = null, clipUrl = null;
  function clipList() { var a = []; S.snaps.forEach(function (s, i) { if (hasClip(s.id)) a.push(i) }); return a }
  function openClip(i) {
    var s = S.snaps[i]; if (!s) return; clipIdx = i;
    fget(filmKey(s.id)).then(function (b) {
      var rc = remoteClips()[s.id];
      if (!b && !(rc && rc.url)) { toast("That clip isn't on this device yet."); return }
      if (clipUrl) { try { URL.revokeObjectURL(clipUrl) } catch (e) {} clipUrl = null }
      var src = b ? (clipUrl = URL.createObjectURL(b)) : rc.url, typ = b ? b.type : (rc.type || "");
      trimPlay($("clipVid"), trimOf(s.id)); $("clipVid").src = src; $("clipDl").href = src; $("clipDl").download = "Play_" + s.n + "_" + (S.opp || "game").replace(/\W+/g, "_") + (/mp4/.test(typ) ? ".mp4" : ".webm");
      $("clipTitle").textContent = "#" + s.n + " · Q" + s.qtr + " · " + ddLabel(s) + " · " + [s.form, s.call].filter(Boolean).join(" ") + " · " + (s.res || "") + (s.gain != null && s.kind !== "try" ? " " + s.gain : "");
      var L = clipList(), at = L.indexOf(i); $("clipPrev").disabled = at <= 0; $("clipNext").disabled = at < 0 || at >= L.length - 1;
      $("clipModal").hidden = false; try { var pp = $("clipVid").play(); if (pp && pp.catch) pp.catch(function () {}) } catch (e) {}
    });
  }
  // ---------- playlists: tap a row in the OC report and watch every clip for it, back to back ----------
  var PL = { title: "", ids: [], pos: 0, reel: null, url: null };
  function plSnap(id) { for (var i = 0; i < S.snaps.length; i++) if (S.snaps[i].id === id) return S.snaps[i]; return null }
  function plLabel(s) { return "#" + s.n + " · Q" + s.qtr + " · " + ddLabel(s) + " · " + ballText(s.yl) + " · " + ([s.form, s.motion, s.call].filter(Boolean).join(" ") || "no call") + " · " + (s.res || "") + (s.gain != null && s.kind !== "try" && s.res !== "Penalty" ? " " + (s.td ? "TD" : (s.gain > 0 ? "+" : "") + s.gain) : "") }
  function plLook(s) { return [s.shell ? s.shell.toLowerCase() : "", s.front || "", s.cov ? covName(s.cov) : "", s.blitz && s.blitz !== "No" ? "blitz: " + s.blitz : ""].filter(Boolean).join(" · ") }
  function openPlaylist(title, snaps, reel) {
    var ids = snaps.map(function (x) { return x.id }).filter(Boolean); if (!ids.length) { toast("No plays there yet"); return }
    PL = { title: title, all: ids, ids: ids, pos: 0, reel: reel || null, f: "all" };
    plReelSel(); $("plModal").hidden = false; plFilter("all");
  }
  var PL_F = [
    ["all", "All", function () { return true }],
    ["film", "Has film", function (s) { return hasClip(s.id) }],
    ["big", "Big plays", function (s) { return !!s.td || (s.pt === "Run" && s.gain >= 10) || (s.pt === "Pass" && s.gain >= 15) }],
    ["neg", "Negative", function (s) { return s.gain < 0 || s.res === "Sack" || s.res === "Interception" || s.res === "Fumble" }],
    ["eff", "Efficient", function (s) { return s.gain != null && s.kind !== "try" && eff(s) }],
    ["blitz", "vs blitz", function (s) { return !!s.blitz && s.blitz !== "No" }],
    ["h1", "vs 1-high", function (s) { return s.shell === "1-HIGH" }],
    ["h2", "vs 2-high", function (s) { return s.shell === "2-HIGH" }],
    ["h0", "vs Cover 0", function (s) { return s.shell === "ZERO" }],
    ["note", "Has a note", function (s) { return !!(S.clipNotes && S.clipNotes[s.id]) }]
  ];
  function plFilter(k) {
    var cnt = {}, snap = function (id) { return plSnap(id) || {} };
    PL_F.forEach(function (f) { cnt[f[0]] = PL.all.filter(function (id) { return f[2](snap(id)) }).length });
    var f = PL_F.filter(function (x) { return x[0] === k })[0] || PL_F[0]; PL.f = f[0];
    PL.ids = PL.all.filter(function (id) { return f[2](snap(id)) });
    $("plFilt").innerHTML = PL.all.length < 2 ? "" : PL_F.filter(function (x) { return x[0] === "all" || x[0] === PL.f || (cnt[x[0]] && cnt[x[0]] < PL.all.length) }).map(function (x) { return "<button type='button' data-plf='" + x[0] + "' aria-pressed='" + (x[0] === PL.f) + "'>" + x[1] + " " + cnt[x[0]] + "</button>" }).join("");
    $("plFilt").querySelectorAll("[data-plf]").forEach(function (b) { b.addEventListener("click", function () { plFilter(b.dataset.plf) }) });
    var withClip = PL.ids.filter(hasClip).length;
    $("plTitle").textContent = PL.title + (PL.f !== "all" ? " · " + f[1] : "") + " · " + withClip + " of " + PL.ids.length + " play" + (PL.ids.length === 1 ? "" : "s") + " with film";
    if (!PL.ids.length) { $("plList").innerHTML = "<p class='note'>No plays match.</p>"; $("plInfo").textContent = ""; $("plVid").removeAttribute("src"); return }
    var first = PL.ids.findIndex(hasClip); plGo(first < 0 ? 0 : first);
  }
  function plGo(i) {
    if (i < 0 || i >= PL.ids.length) return; PL.pos = i;
    var id = PL.ids[i], s = plSnap(id) || {}, vid = $("plVid");
    $("plInfo").innerHTML = esc(plLabel(s)) + (plLook(s) ? "<br><small>vs " + esc(plLook(s)) + "</small>" : "") + "<br><small>Play " + (i + 1) + " of " + PL.ids.length + "</small>";
    plList(); plAddBtn();
    var ni = $("plNoteIn"); ni.value = (S.clipNotes && S.clipNotes[id]) || ""; ni.dataset.id = id; ni.disabled = !!(typeof LOCK !== "undefined" && LOCK.on);
    $("plPrev").disabled = i <= 0; $("plNext").disabled = i >= PL.ids.length - 1;
    if (PL.url) { try { URL.revokeObjectURL(PL.url) } catch (e) {} PL.url = null }
    if (!hasClip(id)) { vid.removeAttribute("src"); try { vid.load() } catch (e) {} $("plInfo").innerHTML += "<br><small>No film for this play.</small>"; $("plDl").removeAttribute("href"); if ($("plAuto").checked && !$("plLoop").checked) setTimeout(function () { if (PL.pos === i && i < PL.ids.length - 1) plGo(i + 1) }, 900); return }
    fget(filmKey(id)).then(function (b) {
      if (PL.pos !== i) return;
      var rc = remoteClips()[id], src = b ? (PL.url = URL.createObjectURL(b)) : rc && rc.url; if (!src) return;
      trimPlay(vid, trimOf(id), function () { if ($("plAuto").checked && PL.pos < PL.ids.length - 1) plGo(PL.pos + 1) }); vid.src = src; vid.loop = $("plLoop").checked; vid.playbackRate = +$("plSpeed").value || 1; $("plDl").href = src; $("plDl").download = "Play_" + s.n + "_" + (S.opp || "game").replace(/\W+/g, "_") + (/mp4/.test(b ? b.type : (rc && rc.type) || "") ? ".mp4" : ".webm");
      try { var pr = vid.play(); if (pr && pr.catch) pr.catch(function () {}) } catch (e) {}
    });
  }
  function plList() {
    var el = $("plList");
    el.innerHTML = PL.ids.map(function (id, k) { var s = plSnap(id) || { n: "?" }, c = hasClip(id); return "<button type='button' data-pk='" + k + "' class='" + (k === PL.pos ? "on " : "") + (c ? "" : "nc") + "'>" + (c ? "▶ " : "") + esc(plLabel(s)) + (S.clipNotes && S.clipNotes[id] ? " 📝" : "") + (function () { var t = trimOf(id); return t ? (t.auto ? " ✂" : " ✂✓") : "" })() + (PL.reel ? "<span class='rm' data-rm='" + esc(id) + "' title='Remove from reel'>✕</span>" : "") + "</button>" }).join("");
    el.querySelectorAll("[data-pk]").forEach(function (b) { b.addEventListener("click", function (e) { if (e.target.dataset.rm) { reelRemove(PL.reel, e.target.dataset.rm); return } plGo(+b.dataset.pk) }) });
    var on = el.querySelector(".on"); if (on && on.scrollIntoView) try { on.scrollIntoView({ block: "nearest" }) } catch (e) {}
  }
  function plIsRun(s) { return s.res === "Rush" || s.res === "Scramble" || (s.res === "Fumble" && s.pt === "Run") }
  function closePl() { $("plModal").hidden = true; try { $("plVid").pause() } catch (e) {} }
  // ---------- reels: your own cut-up, saved with the game so every device can play it ----------
  function reels() { if (!Array.isArray(S.reels)) S.reels = []; return S.reels }
  var REEL_PICK = null;
  function plReelSel() {
    var R = reels().slice(); if (REEL_PICK && !R.some(function (r) { return r.name === REEL_PICK })) R.push({ name: REEL_PICK, ids: [] });
    if (!R.length) R.push({ name: "Halftime reel", ids: [] });
    if (!REEL_PICK) REEL_PICK = R[0].name;
    $("plReelSel").innerHTML = R.map(function (r) { return "<option" + (r.name === REEL_PICK ? " selected" : "") + ">" + esc(r.name) + "</option>" }).join("") + "<option value='__new'>＋ New reel…</option>";
  }
  function plAddBtn() {
    $("plReelSel").value = REEL_PICK; var r = reels().filter(function (x) { return x.name === REEL_PICK })[0], id = PL.ids[PL.pos], inR = r && r.ids.indexOf(id) >= 0;
    $("plAdd").textContent = inR ? "✓ In " + r.name : "＋ Add to reel"; $("plAdd").classList.toggle("primary", !inR);
  }
  function reelToggle() {
    var R = reels(), id = PL.ids[PL.pos]; if (!id) return; if (!REEL_PICK) REEL_PICK = "Halftime reel";
    var r = R.filter(function (x) { return x.name === REEL_PICK })[0]; if (!r) { r = { name: REEL_PICK, ids: [], at: Date.now() }; R.push(r) }
    var at = r.ids.indexOf(id); if (at >= 0) r.ids.splice(at, 1); else r.ids.push(id); r.at = Date.now();
    save(); plAddBtn(); renderReels(); if (r.share) reelPublish(r, true); toast(at >= 0 ? "Removed from " + r.name : "Added to " + r.name + " · " + r.ids.length + " play" + (r.ids.length === 1 ? "" : "s"));
  }
  function reelRemove(name, id) { var r = reels().filter(function (x) { return x.name === name })[0]; if (!r) return; r.ids = r.ids.filter(function (x) { return x !== id }); save(); renderReels(); var cur = PL.ids[PL.pos]; PL.ids = r.ids.slice(); PL.all = PL.ids.slice(); PL.f = "all"; if (!PL.ids.length) { closePl(); return } PL.pos = Math.max(0, Math.min(PL.ids.indexOf(cur) >= 0 ? PL.ids.indexOf(cur) : PL.pos, PL.ids.length - 1)); plGo(PL.pos) }
  // ---------- share a reel: a link that plays just that reel, no sign-in ----------
  function reelPublish(r, quiet) {
    var a = authGet() || {}, rc = remoteClips(), notes = S.clipNotes || {};
    var items = r.ids.map(plSnap).filter(Boolean).map(function (s) { var c = rc[s.id]; var tr = trimOf(s.id); return { label: plLabel(s), look: plLook(s), note: notes[s.id] || "", url: c && c.url ? c.url : null, a: tr ? tr.a : null, b: tr ? tr.b : null, s: { n: s.n, qtr: s.qtr, dn: s.dn, dist: s.dist, yl: s.yl, gain: s.gain, td: !!s.td, pt: s.pt || null, res: s.res || null, shell: s.shell || null, blitz: s.blitz || null, kind: s.kind || null } } });
    var on = items.filter(function (x) { return x.url }).length, off = items.length - on;
    if (!on) { if (!quiet) toast("None of these clips are online yet. On the filming device, tap Upload remaining clips on the film bar, then share."); return Promise.resolve(null) }
    var tok = r.share || (Date.now().toString(36) + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10));
    var doc = { by: a.uid || "", school: a.school || "", title: r.name, opp: S.opp || "", date: S.gameDate || "", at: Date.now(), items: items.filter(function (x) { return x.url }) };
    return solToken().then(function (t) { return fetch(SOL_DB + "/share/" + tok + ".json?auth=" + encodeURIComponent(t), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(doc) }) }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      if (!r.share) { r.share = tok; save() }
      var url = location.href.replace(/[#?].*$/, "").replace(/[^\/]*$/, "") + "reel.html?r=" + tok;
      if (!quiet) {
        try { if (navigator.clipboard) navigator.clipboard.writeText(url).catch(function () {}) } catch (e) {}
        if (navigator.share) navigator.share({ title: r.name, url: url }).catch(function () {}); else prompt("Link copied. Anyone with this link can watch this reel" + (off ? " (" + off + " play" + (off === 1 ? "" : "s") + " not online yet are left out)" : "") + ":", url);
      }
      renderReels(); return url;
    }).catch(function () { if (!quiet) toast("Couldn't share. Add the share rule in Firebase (see notes), then try again.") });
  }
  function reelUnshare(r) {
    if (!r.share) return; var tok = r.share;
    solToken().then(function (t) { return fetch(SOL_DB + "/share/" + tok + ".json?auth=" + encodeURIComponent(t), { method: "DELETE" }) }).then(function (res) { if (!res.ok) throw 0; delete r.share; save(); renderReels(); toast("Link turned off: " + r.name) }).catch(function () { toast("Couldn't turn the link off. Try again.") });
  }
  var REEL_DEL = null, REEL_UNS = null;
  function renderReels() {
    var el = $("reelBar"); if (!el) return; var R = reels().filter(function (r) { return r.ids.length });
    el.innerHTML = "<b>Reels</b>" + (R.length ? R.map(function (r) { return "<button class='btn' type='button' data-reel='" + esc(r.name) + "'>▶ " + esc(r.name) + " (" + r.ids.length + ")</button><button class='btn' type='button' data-rshare='" + esc(r.name) + "'>" + (r.share ? "🔗 Copy link" : "🔗 Share") + "</button>" + (r.share ? "<button class='btn' type='button' data-runs='" + esc(r.name) + "'>" + (REEL_UNS === r.name ? "Tap again to turn off" : "Stop sharing") + "</button>" : "") + "<button class='btn' type='button' data-rdel='" + esc(r.name) + "' title='Delete reel'>" + (REEL_DEL === r.name ? "Tap again to delete" : "✕") + "</button>" }).join("") : "<span class='note' style='margin:0'>Tap any row below to watch its clips. Add clips to a reel while you watch to build a cut-up for halftime or the coaches.</span>");
    el.querySelectorAll("[data-reel]").forEach(function (b) { b.addEventListener("click", function () { var r = reels().filter(function (x) { return x.name === b.dataset.reel })[0]; if (!r) return; REEL_PICK = r.name; openPlaylist(r.name, r.ids.map(plSnap).filter(Boolean), r.name) }) });
    el.querySelectorAll("[data-rdel]").forEach(function (b) { b.addEventListener("click", function () { var n = b.dataset.rdel; if (REEL_DEL !== n) { REEL_DEL = n; renderReels(); setTimeout(function () { REEL_DEL = null; renderReels() }, 4000); return } REEL_DEL = null; var dr = reels().filter(function (x) { return x.name === n })[0]; if (dr && dr.share) reelUnshare(dr); S.reels = reels().filter(function (x) { return x.name !== n }); save(); renderReels(); toast("Deleted " + n) }) });
    el.querySelectorAll("[data-rshare]").forEach(function (b) { b.addEventListener("click", function () { var r = reels().filter(function (x) { return x.name === b.dataset.rshare })[0]; if (r) reelPublish(r) }) });
    el.querySelectorAll("[data-runs]").forEach(function (b) { b.addEventListener("click", function () { var n = b.dataset.runs; if (REEL_UNS !== n) { REEL_UNS = n; renderReels(); setTimeout(function () { REEL_UNS = null; renderReels() }, 4000); return } REEL_UNS = null; var r = reels().filter(function (x) { return x.name === n })[0]; if (r) reelUnshare(r) }) });
  }
  // every row in the OC report opens its plays as a playlist
  function plWire() {
    var base = plays().filter(inQ), qn = ocQ ? (ocQ === 5 ? " · OT" : " · Q" + ocQ) : "";
    var cell = function (tr) { var td = tr.querySelector("td"); if (!td) return ""; var t = td.childNodes[0]; return String(t ? t.textContent : td.textContent).trim() };
    var hook = function (id, fn) {
      var t = $(id); if (!t) return;
      t.querySelectorAll("tr").forEach(function (tr) {
        if (!tr.querySelector("td") || tr.querySelector("td[colspan]")) return; var k = cell(tr), f = fn(k, tr); if (!f) return;
        var A = base.filter(f); if (!A.length) return; tr.classList.add("plrow");
        tr.addEventListener("click", function () { openPlaylist(k + qn, A) });
      });
    };
    var sitFn = function (k) { var r = SITS.filter(function (x) { return x[0] === k })[0]; return r ? r[1] : null };
    hook("tSit", sitFn); hook("tZone", sitFn);
    hook("tForm", function (k) { return function (s) { return s.form === k } });
    var num = function (k) { var m = /^#(\d+)/.exec(k); return m ? m[1] : null };
    hook("tPass", function (k) { var n = num(k); return n && function (s) { return s.pt === "Pass" && s.qb === n && s.res !== "Scramble" } });
    hook("tRush", function (k) { var n = num(k); return n && function (s) { return s.carrier === n && plIsRun(s) } });
    hook("tRec", function (k) { var n = num(k); return n && function (s) { return s.target === n && s.pt === "Pass" && s.res !== "Sack" && s.res !== "Scramble" } });
    hook("tCall", function (k) { return function (s) { return s.call === k } });
    hook("tConcept", function (k) { return function (s) { return s.call && conceptOf(s.call) === k } });
    hook("tFull", function (k, tr) { var td = tr.querySelectorAll("td"), v = function (i) { var x = (td[i] ? td[i].textContent : "").trim(); return x === "–" ? "" : x }; var f = v(0), m = v(1), c = v(2), r = v(3); return function (s) { return (s.form || "") === f && (s.motion || "") === m && (s.call || "") === c && (s.rpo || "") === r } });
    hook("tQtr", function (k) { var q = k === "OT" ? 5 : +String(k).replace(/^Q/, ""); return q ? function (s) { return s.qtr === q } : null });
    renderReels();
  }
  function closeClip() { $("clipModal").hidden = true; try { $("clipVid").pause() } catch (e) {} }
  function renderLog() {
    var by = {};
    S.snaps.forEach(function (s, i) { (by[s.series] = by[s.series] || []).push([s, i]) });
    var keys = Object.keys(by).map(Number).sort(function (a, b) { return b - a });
    var h = "";
    keys.forEach(function (k) {
      h += "<div class='log-series'><h4>Series " + k + "</h4><div class='tbl'><table><tr><th>#</th><th>Q</th><th>D&amp;D</th><th>Ball</th><th>Form</th><th>Call</th><th>Their look</th><th>Blitz</th><th>Result</th><th>Player</th><th>Outcome</th><th></th></tr>";
      by[k].slice().reverse().forEach(function (p) {
        var s = p[0];
        var tc = function (k, html) { return "<td class='lookcell' data-i='" + p[1] + "' data-k='" + k + "'>" + html + "</td>" };
        var isT = s.kind === "try";
        h += "<tr><td>" + s.n + "</td>" + tc("q", s.qtr) + "<td>" + esc(ddLabel(s)) + "</td>" + (isT ? "<td></td>" : tc("ball", ballText(s.yl) + (s.hash ? " · " + s.hash : ""))) +
          tc("form", esc(s.form || "") + (s.motion ? " <span class='note'>" + esc(s.motion) + "</span>" : "") || "<span class='note'>+ form</span>") +
          tc("call", (esc(s.call || "") + (s.rpo ? " <b>+ " + esc(s.rpo) + "</b>" : "") + (s.res === "Scramble" ? " <span class='tag hot'>scramble</span>" : "") + (s.mulligan ? " <span class='tag mul'>↻</span>" : "") + (s.callType === "freeze" ? " <span class='tag frz'>❄</span>" : "") + (s.vic ? " <span class='tag vic'>🏁 no stats</span>" : "")) || "<span class='note'>+ call</span>") +
          (isT ? "<td></td><td></td>" : tc("look", esc([s.shell ? s.shell.toLowerCase() : "", s.box ? s.box + " box" : "", s.front || "", s.cov ? covName(s.cov) : ""].filter(Boolean).join(" · ")) || "<span class='note'>+ look</span>") + tc("look", esc(s.blitz))) +
          (isT ? "<td>" + esc(s.res) + "</td><td>" + esc(playerText(s)) + "</td><td>" + outcomeTags(s) + "</td>" : s.res === "Penalty" ? tc("res", esc(s.pen ? s.pen.n : "Penalty")) + "<td></td>" + tc("res", outcomeTags(s))
            : tc("res", esc(s.res) + (s.td ? ", TD" : "") + (s.gain == null ? " · spot pending" : " " + s.gain) + (showEpa() && epa(s) != null ? " <span class='epa-tag " + (epa(s) >= 0 ? "up" : "dn") + "'>" + epaTxt(epa(s)) + "</span>" : "")) + tc("pl", esc(playerText(s)) || "<span class='note'>+ player</span>") + tc("res", outcomeTags(s))) +
          "<td style='white-space:nowrap'>" + (hasClip(s.id) ? "<button class='clipbtn' data-i='" + p[1] + "' aria-label='Watch play'>▶</button>" : "") + "<button class='edit' data-i='" + p[1] + "'>Edit</button><button class='del' data-i='" + p[1] + "'>Delete</button></td></tr>";
      });
      h += "</table></div></div>";
    });
    $("logList").innerHTML = h || "<p class='note'>No snaps logged yet.</p>";
    $("logCount").textContent = S.snaps.length + " snaps"; renderFeed();
    document.querySelectorAll(".lookcell").forEach(function (td) { td.addEventListener("click", function () { openCell(+td.dataset.i, td.dataset.k) }) });
    document.querySelectorAll(".edit").forEach(function (b) { b.addEventListener("click", function () { openEdit(+b.dataset.i) }) });
    document.querySelectorAll(".clipbtn").forEach(function (b) { b.addEventListener("click", function () { openClip(+b.dataset.i) }) });
    document.querySelectorAll(".del").forEach(function (b) { b.addEventListener("click", function () {
      var i = +b.dataset.i; S.snaps.splice(i, 1); S.snaps.forEach(function (s, j) { s.n = j + 1 }); save(); renderAll(); toast("Deleted. Down and distance unchanged; fix it on the Chart tab if needed.") }) });
  }

  // ---------- edit a logged play ----------
  var editIdx = null;
  function fillList(id, arr) { $(id).innerHTML = arr.filter(function (v, i, a) { return v && a.indexOf(v) === i }).map(function (v) { return "<option value='" + esc(v) + "'>" }).join("") }
  function opt(v, lab, sel) { return "<option value='" + esc(v) + "'" + (sel ? " selected" : "") + ">" + esc(lab) + "</option>" }
  function openEdit(i) {
    var sn = S.snaps[i]; if (!sn) return; editIdx = i;
    $("editSit").textContent = "#" + sn.n + " · " + ddText(sn) + " at " + ballText(sn.yl);
    $("eDDRow").hidden = sn.kind === "try";
    $("eDn").value = String(sn.dn || 0); $("eDist").value = sn.dist; $("eSide").value = +sn.yl < 0 ? "own" : "opp"; $("eYL").value = Math.abs(+sn.yl);
    var forms = [], calls = [];
    SHEET.forEach(function (sec) { if (sec.form) forms.push(sec.form); sec.plays.forEach(function (pl) { calls.push(pl.t) }) });
    fillList("dlForms", forms.concat(list("form"))); fillList("dlCalls", calls.concat(list("run"), list("pass"), list("rpo")));
    fillList("dlBlitz", ["No", "Yes"].concat(list("blitz"))); fillList("dlFronts", list("front")); fillList("dlCovs", list("cov"));
    $("eForm").value = sn.form || ""; $("eCall").value = sn.call || ""; $("eMot").value = sn.motion || ""; $("eRpo").value = sn.rpo || "";
    fillList("dlMot", list("motion")); fillList("dlRpo", list("rpo"));
    $("eRes").innerHTML = RESULTS.filter(function (r) { return r !== "Penalty" }).map(function (r) { return opt(r, r, r === sn.res) }).join("");
    $("eYds").value = sn.gain == null ? "" : sn.gain; $("eTd").checked = !!sn.td;
    var R_ = roster();
    $("eQb").innerHTML = opt("", "—", !sn.qb) + R_.filter(function (x) { return x.pos === "QB" }).map(function (x) { return opt(x.n, "#" + x.n + (x.name ? " " + x.name : ""), sn.qb === x.n) }).join("");
    var plv = sn.target || sn.carrier || "";
    $("ePl").innerHTML = opt("", "—", !plv) + R_.map(function (x) { return opt(x.n, "#" + x.n + " " + (x.name || x.pos), plv === x.n) }).join("");
    $("eShell").value = sn.shell || ""; $("eBox").value = sn.box || ""; $("eBlitz").value = sn.blitz || "No"; $("eFront").value = sn.front || ""; $("eCov").value = sn.cov || "";
    var isPen = sn.res === "Penalty" || sn.kind === "try" || !!sn.vic, last = i === S.snaps.length - 1 || (i === S.snaps.length - 2 && S.snaps[S.snaps.length - 1].gain == null && false);
    ["eRes", "eYds", "eTd", "ePl"].forEach(function (id) { $(id).disabled = isPen });
    $("editNote").textContent = sn.vic ? "Victory (kneel): fix the down, distance and spot here. Kneels never count in stats." : sn.kind === "try" ? "Tries: you can fix the formation, call and defense tags here. To change good / no good, delete it and log it again." : isPen ? "Penalties: you can fix the formation, call and defense tags here. To change the penalty itself, delete it and enter it again."
      : (i === S.snaps.length - 1 ? "This is the latest play, so changing the yards or result also fixes the current down and distance."
      : "Changing yards here fixes this play's stats. Later plays keep the spots you charted.");
    $("editModal").hidden = false;
  }
  function saveEdit() {
    var sn = S.snaps[editIdx]; if (!sn) return;
    var ddCh = false;
    if (sn.kind !== "try") {
      var nd = +$("eDn").value, nds = parseInt($("eDist").value, 10), ny = parseInt($("eYL").value, 10);
      if (!isNaN(nds) && nds >= 1 && nds <= 99 && !isNaN(ny) && ny >= 1 && ny <= 50) {
        var nyl = ny === 50 ? 50 : ($("eSide").value === "own" ? -ny : ny);
        if (nd !== (sn.dn || 0) || nds !== sn.dist || nyl !== +sn.yl) {
          ddCh = true; sn.dn = nd; sn.dist = nds; sn.yl = nyl;
          if (sn.prev) { sn.prev.dn = nd; sn.prev.dist = nds; sn.prev.yl = nyl }
        }
      } else { toast("Distance 1-99 and yard line 1-50"); return }
    }
    sn.form = $("eForm").value.trim().toUpperCase() || null;
    sn.call = $("eCall").value.trim().toUpperCase() || null;
    sn.motion = $("eMot").value.trim().toUpperCase() || null; sn.rpo = $("eRpo").value.trim().toUpperCase() || null;
    if (sn.callType === "freeze" && sn.call !== "FREEZE") sn.callType = null;
    if (sn.callType === "victory" && sn.call !== "VICTORY") sn.call = "VICTORY";
    if (sn.call && sn.callType !== "run" && sn.callType !== "pass" && sn.callType !== "rpo" && sn.callType !== "freeze" && sn.callType !== "victory") sn.callType = sn.call === "FREEZE" ? "freeze" : "sheet";
    sn.shell = $("eShell").value || null; sn.box = $("eBox").value || null;
    sn.blitz = $("eBlitz").value.trim() || "No"; sn.front = $("eFront").value.trim().toUpperCase() || null; sn.cov = $("eCov").value.trim().toUpperCase() || null;
    sn.qb = $("eQb").value || null;
    if (sn.res !== "Penalty" && !sn.vic && sn.kind !== "try") {
      var oldKey = [sn.res, sn.gain, sn.td].join("|");
      sn.res = $("eRes").value; sn.td = $("eTd").checked;
      var y = $("eYds").value.trim(); sn.gain = y === "" ? (sn.res === "Incomplete" ? 0 : sn.gain) : parseInt(y, 10);
      if (sn.td && sn.gain != null) sn.gain = 100 - toY(sn.yl);
      sn.pt = playType(sn);
      var plv = $("ePl").value || null, role = playerRole(sn.res);
      sn.carrier = role === "carrier" ? plv : (sn.res === "Scramble" || sn.res === "Sack" ? sn.qb : (sn.res === "Complete" ? plv : null));
      sn.target = role === "target" ? plv : null;
      qTag(sn);
      var changed = [sn.res, sn.gain, sn.td].join("|") !== oldKey;
      if (changed && editIdx === S.snaps.length - 1 && sn.gain != null) { S.cur = JSON.parse(JSON.stringify(sn.prev)); advance(sn) }
    }
    if (ddCh && editIdx === S.snaps.length - 1 && sn.prev) { S.cur = JSON.parse(JSON.stringify(sn.prev)); if (sn.gain != null) advance(sn) }
    $("editModal").hidden = true; save(); renderAll(); toast("Play #" + sn.n + " updated" + (ddCh && editIdx !== S.snaps.length - 1 ? " · later plays keep their spots" : ""));
  }

  // ---------- export: files ----------
  function saveFile(filename, data) {
    var fallback = function () {
      try {
        var blob = data instanceof Blob ? data : new Blob([data]);
        var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
        document.body.appendChild(a); a.click(); a.remove(); toast("Saved " + filename);
      } catch (e) { toast("This view can't save files. Open the page in the Claude app or as the laptop file.") }
    };
    var c = window.claude;
    if (!c || typeof c.use !== "function") { fallback(); return }
    toast("Preparing " + filename + "…");
    c.use("downloads").then(function (d) {
      if (!d) { fallback(); return }
      d.save({ filename: filename, data: data }).then(function () { toast("Saved " + filename) }, function (err) {
        var code = err && err.code;
        toast(code === "declined" ? "Save cancelled" : code === "rate_limited" ? "A save is already open. Try again in a moment." : "Saving isn't available in this view (" + (code || "error") + ").");
      });
    }, fallback);
  }
  function fileBase() { var d = new Date(); return mascot().replace(/\W+/g, "_") + "_vs_" + (S.opp || "Opponent").replace(/\W+/g, "_") + "_" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") }
  function asciiText(t) { return String(t == null ? "" : t).replace(/[→]/g, "->").replace(/[·•]/g, "-").replace(/[✓]/g, "Y").replace(/[−–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/≤/g, "<=").replace(/×/g, "x").replace(/[^\x20-\x7E]/g, "") }
  function tableRows(id) {
    return Array.prototype.map.call(document.querySelectorAll("#" + id + " tr"), function (tr) {
      return Array.prototype.map.call(tr.children, function (td) { var d = document.createElement("div"); d.innerHTML = td.innerHTML.replace(/<br\s*\/?>/gi, " · "); return d.textContent.replace(/\s+/g, " ").trim() });
    });
  }
  function outcomeText(sn) { var d = document.createElement("div"); d.innerHTML = outcomeTags(sn); return Array.prototype.map.call(d.querySelectorAll(".tag"), function (t) { return t.textContent }).join(", ") }
  function logRows() {
    var head = ["PLAY #", "QTR", "SERIES", "DN", "DIST", "YARD LN", "D&D", "BALL ON", "HASH", "O FORMATION", "MOTION", "PLAY CALL", "RPO", "CONCEPT", "PLAY TYPE", "RESULT", "GN/LS", "QB", "BALL CARRIER", "TARGET", "MFC/MFO/0", "BOX", "BLITZ", "FRONT", "COVERAGE", "PENALTY", "OUTCOME"];
    var rows = S.snaps.map(function (sn) {
      return [sn.n, sn.qtr, sn.series, sn.dn, sn.dist, sn.kind === "try" ? "" : sn.yl, ddLabel(sn), sn.kind === "try" ? "Try" : ballText(sn.yl), sn.kind === "try" ? "" : (sn.hash || ""), sn.form || "", sn.motion || "", sn.call || "", sn.rpo || "", conceptOf(sn.call) || "", sn.pt || "", sn.res + (sn.td ? ", TD" : "") + (sn.kind === "try" ? (sn.good ? " good" : " no good") : ""),
        sn.kind === "try" ? "" : sn.res === "Penalty" ? (sn.pen ? (sn.pen.side === "O" ? -sn.pen.y : sn.pen.y) : "") : (sn.gain == null ? "" : sn.gain),
        sn.qb || "", sn.carrier || "", sn.target || "", ({ "1-HIGH": "MFC", "2-HIGH": "MFO", "ZERO": "0" })[sn.shell] || "", sn.box || "",
        sn.blitz === "No" ? "" : (sn.blitz || ""), sn.front || "", sn.cov || "", sn.pen ? sn.pen.n + (sn.pen.side === "O" ? " (us)" : " (them)") : "", outcomeText(sn)];
    });
    return [head].concat(rows);
  }

  // minimal .xlsx writer (stored zip, no compression)
  var CRC_T = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0 }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : f.data, crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    });
    var csize = central.reduce(function (t, a) { return t + a.length }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]));
  }
  function xmlEsc(v) { return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "") }
  function colName(i) { var s = ""; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26) } return s }
  function sheetXml(rows) {
    var widths = []; rows.forEach(function (r) { r.forEach(function (v, j) { widths[j] = Math.min(Math.max(widths[j] || 6, String(v).length + 2), 46) }) });
    var x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>';
    widths.forEach(function (w, j) { x += '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + w + '" customWidth="1"/>' });
    x += "</cols><sheetData>";
    rows.forEach(function (r, i) {
      x += '<row r="' + (i + 1) + '">';
      r.forEach(function (v, j) {
        var ref = colName(j) + (i + 1), st = i === 0 ? ' s="1"' : "";
        if (v === "" || v == null) return;
        if (typeof v === "number" || (/^-?\d+(\.\d+)?$/.test(String(v)) && String(v).length < 12 && !/^0\d/.test(String(v)))) x += '<c r="' + ref + '"' + st + "><v>" + v + "</v></c>";
        else x += '<c r="' + ref + '" t="inlineStr"' + st + "><is><t xml:space=\"preserve\">" + xmlEsc(v) + "</t></is></c>";
      });
      x += "</row>";
    });
    return x + "</sheetData></worksheet>";
  }
  // every between-series OC report, rebuilt from the plays charted before each series
  function ocLinesNow() {
    return Array.prototype.map.call(document.querySelectorAll("#ocCard li"), function (li) {
      var k = li.querySelector(".k"), body = li.querySelector("div");
      return [k ? k.textContent : "", body ? body.textContent.replace(k ? k.textContent : "", "").trim() : li.textContent.trim()];
    });
  }
  function ocHistory() {
    var all = plays(), out = [], saveCur = S.cur, seen = {};
    try {
      S.snaps.forEach(function (sn) {
        if (seen[sn.series]) return; seen[sn.series] = 1;
        var P = all.filter(function (x) { return x.series < sn.series }); if (!P.length) return;
        S.cur = { qtr: sn.qtr, series: sn.series, dn: sn.kind === "try" ? 1 : sn.dn, dist: sn.dist || 10, yl: sn.kind === "try" ? 3 : sn.yl, hash: sn.hash || "M" };
        renderOC(P, callStats(P));
        out.push({ series: sn.series, qtr: sn.qtr, dd: ddLabel(sn), ball: sn.kind === "try" ? "" : ballText(sn.yl), n: P.length, lines: ocLinesNow() });
      });
    } finally { S.cur = saveCur; renderReport() }
    return out;
  }
  function ocSheetRows() {
    var rows = [["SERIES", "QTR", "STARTED", "PLAYS CHARTED", "ITEM", "REPORT"]];
    ocHistory().forEach(function (h) { h.lines.forEach(function (l, i) { rows.push([i ? "" : "Before series " + h.series, i ? "" : h.qtr, i ? "" : h.dd + (h.ball ? " @ " + h.ball : ""), i ? "" : h.n, l[0], l[1]]) }); rows.push([]) });
    var now = ocLinesNow(); now.forEach(function (l, i) { rows.push([i ? "" : "Now (series " + S.cur.series + ")", i ? "" : S.cur.qtr, i ? "" : ddText(S.cur) + " @ " + ballText(S.cur.yl), i ? "" : plays().length, l[0], l[1]]) });
    return rows;
  }
  function buildXlsx(kind) {
    renderReport();
    var sheets = kind === "oc"
      ? [["OC reports", ocSheetRows()], ["Defense by D&D", tableRows("tSit")], ["Defense by zone", tableRows("tZone")], ["Vs our formations", tableRows("tForm")], ["Looks by quarter", tableRows("tQtr")], ["Our calls", tableRows("tCall")], ["By concept", tableRows("tConcept")], ["Full calls", tableRows("tFull")], ["Passing", tableRows("tPass")], ["Rushing", tableRows("tRush")], ["Receiving", tableRows("tRec")], ["Offense totals", tableRows("tTotals")]]
      : [["Play log", logRows()], ["Passing", tableRows("tPass")], ["Rushing", tableRows("tRush")], ["Receiving", tableRows("tRec")], ["Calls", tableRows("tCall").concat([[]], tableRows("tConcept"), [[]], tableRows("tFull"))], ["Offense totals", tableRows("tTotals")], ["Their defense", tableRows("tSit").concat([[]], tableRows("tZone"), [[]], tableRows("tForm"))]];
    var files = [
      { name: "[Content_Types].xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map(function (s_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' }).join("") + "</Types>" },
      { name: "_rels/.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: "xl/workbook.xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map(function (s_, i) { return '<sheet name="' + xmlEsc(s_[0]) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>' }).join("") + "</sheets></workbook>" },
      { name: "xl/_rels/workbook.xml.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function (s_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>' }).join("") + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: "xl/styles.xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0D0E12"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' }
    ];
    sheets.forEach(function (s_, i) { files.push({ name: "xl/worksheets/sheet" + (i + 1) + ".xml", data: sheetXml(s_[1]) }) });
    return zip(files);
  }

  // minimal PDF writer (Helvetica, landscape letter)
  function buildPdf(kind) {
    renderReport();
    var W = 792, H = 612, M = 32, pages = [], cur = null, y = 0;
    var wid = function (t, sz) { return asciiText(t).length * sz * 0.56 };
    var pdfStr = function (t) { return asciiText(t).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)") };
    function newPage() { cur = []; pages.push(cur); y = H - M;
      cur.push("0.051 0.055 0.071 rg 0 " + (H - 46) + " " + W + " 46 re f 0.851 0.216 0.196 rg 0 " + (H - 49) + " " + W + " 3 re f");
      text(M, H - 30, (SCHOOL.name.toUpperCase() + (kind === "oc" ? " OC REPORT" : " SOLUTIONS CHART")) + "  -  vs " + (S.opp || "").toUpperCase(), 15, true, [1, 1, 1]);
      text(W - M - 160, H - 30, new Date().toLocaleDateString() + "   Page " + pages.length, 9, false, [0.8, 0.8, 0.8]);
      y = H - 70 }
    function text(x, yy, t, sz, bold, col) { col = col || [0.07, 0.08, 0.09]; cur.push(col.join(" ") + " rg BT /" + (bold ? "F2" : "F1") + " " + sz + " Tf " + x.toFixed(1) + " " + yy.toFixed(1) + " Td (" + pdfStr(t) + ") Tj ET") }
    function need(h) { if (y - h < M) newPage() }
    function heading(t) { need(30); y -= 6; text(M, y, t.toUpperCase(), 11, true, [0.851, 0.216, 0.196]); y -= 6; cur.push("0.85 0.85 0.85 RG 0.6 w " + M + " " + y + " m " + (W - M) + " " + y + " l S"); y -= 12 }
    function para(t, sz) { sz = sz || 9; var words = asciiText(t).split(" "), line = "", maxw = W - 2 * M;
      words.forEach(function (wd) { var tl = line ? line + " " + wd : wd; if (wid(tl, sz) > maxw) { need(sz + 4); text(M, y, line, sz); y -= sz + 3; line = wd } else line = tl });
      if (line) { need(sz + 4); text(M, y, line, sz); y -= sz + 3 } }
    function table(rows, sz, maxW) {
      sz = sz || 8; if (!rows.length) return; var n = Math.max.apply(null, rows.map(function (r) { return r.length }));
      var w = []; for (var j = 0; j < n; j++) w[j] = Math.min(maxW || 170, Math.max.apply(null, rows.map(function (r, i) { return asciiText(r[j] == null ? "" : r[j]).length * sz * (i === 0 ? 0.64 : 0.55) })) + 10);
      var total = w.reduce(function (a, b) { return a + b }, 0), avail = W - 2 * M; if (total > avail) w = w.map(function (v) { return v * avail / total });
      var rh = sz + 5;
      function row(r, i) {
        need(rh + 2);
        if (i === 0) cur.push("0.051 0.055 0.071 rg " + M + " " + (y - 3) + " " + (W - 2 * M) + " " + rh + " re f");
        else if (i % 2 === 0) cur.push("0.95 0.95 0.95 rg " + M + " " + (y - 3) + " " + (W - 2 * M) + " " + rh + " re f");
        var x = M + 3;
        for (var j = 0; j < n; j++) { var t = asciiText(r[j] == null ? "" : r[j]), maxc = Math.floor((w[j] - 6) / (sz * (i === 0 ? 0.62 : 0.54))); if (t.length > maxc) t = t.slice(0, Math.max(1, maxc - 1)) + "~";
          text(x, y, t, sz, i === 0 || j === 0, i === 0 ? [1, 1, 1] : null); x += w[j] }
        y -= rh;
      }
      rows.forEach(function (r, i) { if (i > 0 && y - rh < M) { newPage(); row(rows[0], 0) } row(r, i) });
      y -= 6;
    }
    newPage();
    if (kind === "oc") {
      var hist = ocHistory();
      heading("Report to the OC now  -  series " + S.cur.series + ", Q" + S.cur.qtr + ", " + ddText(S.cur) + " @ " + ballText(S.cur.yl));
      ocLinesNow().forEach(function (l, i) { para((i + 1) + ". " + l[0].toUpperCase() + ": " + l[1]) });
      if ($("wpNow").textContent) para("Win chance: " + $("wpNow").textContent + ". " + $("wpWhy").textContent);
      heading("Offense totals"); table(tableRows("tTotals").filter(function (r) { return r.length > 2 }), 8.5);
      tableRows("tTotals").filter(function (r) { return r.length <= 2 && (r[0] === "Time of poss." || r[0] === "Penalties") }).forEach(function (r) { para(r[0] + ": " + r[1]) });
      heading("Their defense by down & distance"); table(tableRows("tSit"), 7.5, 150);
      heading("Their defense by field zone"); table(tableRows("tZone"), 7.5, 150);
      heading("How they played our formations"); table(tableRows("tForm"), 7.5, 150);
      heading("Their looks by quarter"); table(tableRows("tQtr"), 8, 200);
      heading("Our calls: what's working"); table(tableRows("tCall"), 8);
      heading("By concept (both sides added up)"); table(tableRows("tConcept"), 8, 220); heading("Full calls (formation + motion + play + RPO)"); table(tableRows("tFull"), 8, 180);
      heading("Passing"); table(tableRows("tPass"), 8); heading("Rushing"); table(tableRows("tRush"), 8); heading("Receiving"); table(tableRows("tRec"), 8);
      if (hist.length) {
        newPage(); heading("Every between-series report tonight (" + hist.length + ")");
        hist.forEach(function (h) {
          need(40); y -= 4; text(M, y, "Before series " + h.series + "  -  Q" + h.qtr + "  -  " + h.dd + (h.ball ? " @ " + h.ball : "") + "  -  " + h.n + " plays charted", 9.5, true); y -= 13;
          h.lines.forEach(function (l, i) { para((i + 1) + ". " + l[0].toUpperCase() + ": " + l[1], 8.5) });
          y -= 4;
        });
      }
    } else {
    heading("Offense totals"); table(tableRows("tTotals").filter(function (r) { return r.length > 2 }), 8.5);
    var pen = tableRows("tTotals").filter(function (r) { return r.length <= 2 && r[0] === "Penalties" })[0]; if (pen) para("Penalties: " + pen[1]);
    var topr = tableRows("tTotals").filter(function (r) { return r[0] === "Time of poss." })[0]; if (topr) para("Time of possession: " + topr[1]);
    heading("Report to the OC"); Array.prototype.forEach.call(document.querySelectorAll("#ocCard li"), function (li) {
      var num = li.querySelector("b"), k = li.querySelector(".k"), body = li.querySelector("div");
      var t = body ? body.textContent.replace(k ? k.textContent : "", "").trim() : li.textContent;
      para((num && /\d/.test(num.textContent) ? num.textContent + ". " : "- ") + (k ? k.textContent.toUpperCase() + ": " : "") + t) });
    heading("Passing"); table(tableRows("tPass"), 8); heading("Rushing"); table(tableRows("tRush"), 8); heading("Receiving"); table(tableRows("tRec"), 8);
    heading("Their defense by down & distance"); table(tableRows("tSit"), 7.5, 150);
    heading("Their defense by field zone"); table(tableRows("tZone"), 7.5, 150);
    heading("How they played our formations"); table(tableRows("tForm"), 7.5, 150);
    heading("Our calls"); table(tableRows("tCall"), 8);
    heading("By concept (both sides added up)"); table(tableRows("tConcept"), 8, 220); heading("Full calls (formation + motion + play + RPO)"); table(tableRows("tFull"), 8, 180);
    heading("Play log");
    var lr = logRows(), keep = [0, 1, 2, 6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 19, 20, 21, 22, 25, 26];
    lr[0] = ["#", "Q", "SER", "DN", "DIST", "YARD LN", "D&D", "BALL", "HASH", "FORM", "MOTION", "CALL", "RPO", "CONCEPT", "TYPE", "RESULT", "YDS", "QB", "CARR", "TGT", "SHELL", "BOX", "BLITZ", "FRONT", "COV", "PENALTY", "OUTCOME"];
    table(lr.map(function (r) { return keep.map(function (k) { return r[k] }) }), 6.5, 110);
    }
    // assemble
    var objs = [], add = function (o) { objs.push(o); return objs.length };
    var cat = add(""), pagesId = add(""), f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"), f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    var kids = [];
    pages.forEach(function (pg) { var stream = pg.join("\n"); var cs = add("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
      kids.push(add("<< /Type /Page /Parent " + pagesId + " 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 " + f1 + " 0 R /F2 " + f2 + " 0 R >> >> /Contents " + cs + " 0 R >>")) });
    objs[cat - 1] = "<< /Type /Catalog /Pages " + pagesId + " 0 R >>";
    objs[pagesId - 1] = "<< /Type /Pages /Kids [" + kids.map(function (k) { return k + " 0 R" }).join(" ") + "] /Count " + kids.length + " >>";
    var out = "%PDF-1.4\n", offs = [];
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + " 0 obj\n" + o + "\nendobj\n" });
    var xref = out.length; out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offs.map(function (o) { return String(o).padStart(10, "0") + " 00000 n \n" }).join("");
    out += "trailer\n<< /Size " + (objs.length + 1) + " /Root " + cat + " 0 R >>\nstartxref\n" + xref + "\n%%EOF";
    var bytes = new Uint8Array(out.length); for (var i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xFF;
    return new Blob([bytes], { type: "application/pdf" });
  }
  function exportXlsx() { var kq = ocQ; ocQ = 0; try { saveFile(fileBase() + ".xlsx", buildXlsx()) } catch (e) { toast("Excel export failed: " + e.message) } ocQ = kq; renderReport(); }
  function exportPdf() { var kq = ocQ; ocQ = 0; try { saveFile(fileBase() + ".pdf", buildPdf()) } catch (e) { toast("PDF export failed: " + e.message) } ocQ = kq; renderReport(); }
  function exportOcPdf() { var kq = ocQ; ocQ = 0; try { saveFile(fileBase() + "_OC_Reports.pdf", buildPdf("oc")) } catch (e) { toast("PDF export failed: " + e.message) } ocQ = kq; renderReport(); }
  function exportOcXlsx() { var kq = ocQ; ocQ = 0; try { saveFile(fileBase() + "_OC_Reports.xlsx", buildXlsx("oc")) } catch (e) { toast("Excel export failed: " + e.message) } ocQ = kq; renderReport(); }

  // ---------- win probability ----------
  var WP_DEF_US = 24, WP_DEF_THEM = 24, DRIVES_PER_GAME = 11, MIN_PER_PLAY = 0.75;
  var EPP = [[1, -1.2], [10, -0.6], [20, 0], [30, 0.6], [40, 1.2], [50, 1.8], [60, 2.4], [70, 3.0], [80, 3.6], [90, 4.4], [95, 4.9], [99, 5.4]];
  function EPy(y) { y = Math.max(1, Math.min(99, y)); for (var i = 1; i < EPP.length; i++) if (y <= EPP[i][0]) { var a = EPP[i - 1], b = EPP[i]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]) } return 5.4 }
  function Phi(x) { var t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989423 * Math.exp(-x * x / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p }
  function wpSettings() { var w = S.wp || {}; return { us: w.us != null ? +w.us : WP_DEF_US, them: w.them != null ? +w.them : WP_DEF_THEM } }
  // ---------- tap-to-edit log cells ----------
  var lookIdx = -1, lookK = "look";
  var CELL_TABS = [["q", "Qtr"], ["ball", "Hash"], ["form", "Formation"], ["call", "Play"], ["look", "Their look"], ["res", "Result"], ["pl", "Player"]];
  function cellSec(title, items, isOn, onTap, label) {
    var w = document.createElement("div");
    w.innerHTML = "<div class='sub'>" + esc(title) + "</div>"; var row = document.createElement("div"); row.className = "chips";
    items.forEach(function (v) {
      var b = document.createElement("button"); b.className = "chip"; b.textContent = label ? label(v) : v;
      b.setAttribute("aria-pressed", isOn(v) ? "true" : "false");
      b.addEventListener("click", function () { onTap(v, isOn(v)); });
      row.appendChild(b);
    });
    w.appendChild(row); $("lkBody").appendChild(w); return row;
  }
  function cellDone(sn) { save(); renderAll(); openCell(lookIdx, lookK) }
  function replay(sn, oldKey) {
    sn.pt = playType(sn);
    var role = playerRole(sn.res), wasRole = sn.target ? "target" : (sn.carrier && sn.carrier !== sn.qb ? "carrier" : null);
    var plv = role && role === wasRole ? (sn.target || sn.carrier) : null;
    sn.carrier = role === "carrier" ? plv : (sn.res === "Scramble" || sn.res === "Sack" ? sn.qb : (sn.res === "Complete" ? plv : null));
    sn.target = role === "target" ? plv : null;
    qTag(sn);
    var idx = S.snaps.indexOf(sn);
    if ([sn.res, sn.gain, sn.td].join("|") !== oldKey && idx === S.snaps.length - 1 && sn.gain != null && sn.prev) { S.cur = JSON.parse(JSON.stringify(sn.prev)); advance(sn) }
  }
  function openCell(i, k) {
    if (i < 0 || i >= S.snaps.length) return; lookIdx = i; lookK = k || lookK; var sn = S.snaps[i];
    var isT = sn.kind === "try", isPen = sn.res === "Penalty";
    var tabs = CELL_TABS.filter(function (t) { return !(isT && (t[0] === "res" || t[0] === "pl")) && !(isPen && t[0] === "pl") && !(isT && (t[0] === "look" || t[0] === "ball")) });
    if (!tabs.some(function (t) { return t[0] === lookK })) lookK = tabs[0][0];
    $("lkSub").textContent = "#" + sn.n + " · Q" + sn.qtr + " · " + ddLabel(sn) + " · " + [sn.form, sn.motion, sn.call].filter(Boolean).join(" ") + (sn.res ? " · " + sn.res + (sn.gain != null && !isPen && !isT ? " " + sn.gain : "") : "");
    var tb = $("lkTabs"); tb.innerHTML = "";
    tabs.forEach(function (t) { var b = document.createElement("button"); b.className = "chip"; b.textContent = t[1]; b.setAttribute("aria-pressed", t[0] === lookK ? "true" : "false"); b.addEventListener("click", function () { openCell(lookIdx, t[0]) }); tb.appendChild(b) });
    var B = $("lkBody"); B.innerHTML = "";
    var set = function (key) { return function (v, on) { sn[key] = on ? null : v; cellDone(sn) } };
    var is = function (key) { return function (v) { return sn[key] === v } };
    if (lookK === "q") cellSec("Quarter", [1, 2, 3, 4, 5], function (v) { return sn.qtr === v }, function (v) { sn.qtr = v; cellDone(sn) }, function (v) { return v === 5 ? "OT" : "Q" + v });
    if (lookK === "ball") { cellSec("Hash", ["L", "M", "R"], is("hash"), function (v) { sn.hash = v; cellDone(sn) }); var n = document.createElement("p"); n.className = "note"; n.textContent = "To move the ball spot itself, use Edit on the row."; B.appendChild(n) }
    if (lookK === "form") {
      var fs = []; SHEET.forEach(function (sec) { if (sec.form && fs.indexOf(sec.form) < 0) fs.push(sec.form) }); list("form").forEach(function (f) { if (fs.indexOf(f) < 0) fs.push(f) });
      cellSec("Formation", fs, is("form"), set("form"));
      cellSec("Motion", list("motion"), is("motion"), set("motion"));
    }
    if (lookK === "call") {
      var base = (sn.call || "").replace(/\s+Q$/, ""), mine = [], other = [];
      SHEET.forEach(function (sec) { sec.plays.forEach(function (pl) { var arr = sec.form && sec.form === sn.form ? mine : other; if (arr.indexOf(pl.t) < 0 && mine.indexOf(pl.t) < 0) arr.push(pl.t) }) });
      var tapCall = function (v, on) { sn.call = on ? null : v; if (sn.call && sn.callType !== "run" && sn.callType !== "pass" && sn.callType !== "rpo") sn.callType = "sheet"; qTag(sn); cellDone(sn) };
      var onCall = function (v) { return base === v };
      if (mine.length) cellSec("Plays in " + sn.form, mine, onCall, tapCall);
      cellSec("RPO", list("rpo"), is("rpo"), set("rpo"));
      var d = document.createElement("details"); d.innerHTML = "<summary style='cursor:pointer;font-weight:700;margin-top:8px'>All other plays</summary>"; B.appendChild(d);
      var keep = B; var tmp = document.createElement("div"); d.appendChild(tmp);
      B = tmp; $("lkBody").appendChild(d); // ensure order
      var w = document.createElement("div"); w.className = "chips"; other.forEach(function (v) { var b = document.createElement("button"); b.className = "chip"; b.textContent = v; b.setAttribute("aria-pressed", onCall(v) ? "true" : "false"); b.addEventListener("click", function () { tapCall(v, onCall(v)) }); w.appendChild(b) }); tmp.appendChild(w);
      B = keep;
    }
    if (lookK === "look") {
      cellSec("Shell", ["1-HIGH", "2-HIGH", "ZERO"], is("shell"), set("shell"));
      cellSec("Box", ["5", "6", "7", "8"], is("box"), set("box"), function (v) { return v + " in box" });
      var pOn = function (v) { return ((sn.blitz && sn.blitz !== "No") ? "Yes" : "No") === v };
      cellSec("Pressure", ["No", "Yes"], pOn, function (v) { sn.blitz = v === "Yes" ? (sn.blitz && sn.blitz !== "No" ? sn.blitz : "Yes") : "No"; cellDone(sn) });
      if (S.dmode === "full") {
        cellSec("Front", list("front"), is("front"), set("front"));
        cellSec("Coverage", list("cov"), is("cov"), set("cov"), function (v) { return /^\d$/.test(v) ? "Cov " + v : v });
        cellSec("Blitz", list("blitz"), is("blitz"), function (v, on) { sn.blitz = on ? "No" : v; cellDone(sn) });
      }
    }
    if (lookK !== "res") penPick = false;
    if (lookK === "res") {
      cellSec("Result", RESULTS, function (v) { return v === "Penalty" ? (sn.res === "Penalty" || penPick) : sn.res === v && !penPick }, function (v) {
        if (v === "Penalty") { penPick = true; openCell(lookIdx, lookK); return }
        penPick = false; var ok = [sn.res, sn.gain, sn.td].join("|"), wasPen = sn.res === "Penalty";
        sn.res = v; sn.pen = null; if (v === "Incomplete") { sn.gain = 0; sn.td = false } if (wasPen && v !== "Incomplete") sn.gain = 0;
        replay(sn, wasPen ? "x" : ok); cellDone(sn) });
      if (penPick || isPen) {
        ["O", "D"].forEach(function (side) {
          cellSec(side === "O" ? "Penalty on us" : "Penalty on them", PENS.filter(function (x) { return x.side === side }), function (x) { return !!(sn.pen && sn.pen.k === x.k) }, function (x) { editToPenalty(sn, Object.assign({}, x)); penPick = false; cellDone(sn) }, function (x) { return x.n + " " + (side === "O" ? "−" : "+") + x.y });
        });
        if (isPen && sn.pen) { var pn = document.createElement("p"); pn.className = "note"; pn.textContent = "Now: " + sn.pen.n + (sn.pen.side === "O" ? " on us" : sn.pen.side === "X" ? "" : " on them") + ". Pick a different penalty, or tap a play result above to change it back to a play."; B.appendChild(pn) }
      }
      var yd = document.createElement("div"); yd.innerHTML = "<div class='sub'>Yards</div>";
      var row = document.createElement("div"); row.className = "ck";
      [-5, -1].forEach(function (d) { var b = document.createElement("button"); b.className = "btn"; b.textContent = d; b.addEventListener("click", function () { var ok = [sn.res, sn.gain, sn.td].join("|"); sn.gain = (sn.gain || 0) + d; sn.td = false; replay(sn, ok); cellDone(sn) }); row.appendChild(b) });
      var inp = document.createElement("input"); inp.type = "number"; inp.inputMode = "numeric"; inp.value = sn.gain == null ? "" : sn.gain; inp.style.width = "90px"; inp.style.fontSize = "26px";
      inp.addEventListener("change", function () { var v = parseInt(inp.value, 10); if (isNaN(v)) return; var ok = [sn.res, sn.gain, sn.td].join("|"); sn.gain = v; replay(sn, ok); cellDone(sn) });
      row.appendChild(inp);
      [1, 5].forEach(function (d) { var b = document.createElement("button"); b.className = "btn"; b.textContent = "+" + d; b.addEventListener("click", function () { var ok = [sn.res, sn.gain, sn.td].join("|"); sn.gain = (sn.gain || 0) + d; sn.td = false; replay(sn, ok); cellDone(sn) }); row.appendChild(b) });
      var td = document.createElement("button"); td.className = "chip"; td.textContent = "Touchdown"; td.setAttribute("aria-pressed", sn.td ? "true" : "false");
      td.addEventListener("click", function () { var ok = [sn.res, sn.gain, sn.td].join("|"); sn.td = !sn.td; if (sn.td) sn.gain = 100 - toY(sn.yl); replay(sn, ok); cellDone(sn) }); row.appendChild(td);
      yd.appendChild(row); B.appendChild(yd);
      var nt = document.createElement("p"); nt.className = "note"; nt.textContent = i === S.snaps.length - 1 ? "Latest play: changing result or yards also fixes the current down and distance." : "Changes this play's stats. Later plays keep the spots you charted."; B.appendChild(nt);
    }
    if (lookK === "pl") {
      var R = roster(), qbs = R.filter(function (x) { return x.pos === "QB" });
      if (sn.pt === "Pass" || sn.res === "Scramble" || sn.res === "Sack") cellSec("QB", qbs.map(function (x) { return x.n }), function (v) { return sn.qb === v }, function (v) { sn.qb = v; if (sn.res === "Scramble" || sn.res === "Sack") sn.carrier = v; cellDone(sn) }, function (v) { return "#" + v });
      var role = playerRole(sn.res);
      if (role) {
        var order = role === "carrier" ? ["RB", "QB", "WR", "TE"] : ["WR", "TE", "RB", "QB"], L = [];
        order.forEach(function (pos) { [true, false].forEach(function (st) { R.forEach(function (x) { if (x.pos === pos && !!x.star === st) L.push(x.n) }) }) });
        var cur = role === "carrier" ? sn.carrier : sn.target;
        cellSec(role === "carrier" ? "Ball carrier" : "Target", L, function (v) { return cur === v }, function (v, on) { if (role === "carrier") sn.carrier = on ? null : v; else { sn.target = on ? null : v; sn.carrier = sn.res === "Complete" ? sn.target : null } qTag(sn); cellDone(sn) }, function (v) { return "#" + v + " " + ((R.filter(function (x) { return x.n === v })[0] || {}).pos || "") });
      }
    }
    var prev = i - 1, next = i + 1;
    $("lkPrev").disabled = prev < 0; $("lkNext").disabled = next >= S.snaps.length; $("lkPrev").dataset.i = prev; $("lkNext").dataset.i = next;
    $("lookModal").hidden = false;
  }
  function openLook(i) { openCell(i, "look") }
  var penPick = false;
  function editToPenalty(sn, pen) {
    sn.res = "Penalty"; sn.pen = pen; sn.pt = ""; sn.gain = 0; sn.td = false; sn.carrier = null; sn.target = null;
    if (pen.dead) sn.call = sn.call; // keep the call on the row for reference
    var idx = S.snaps.indexOf(sn);
    if (idx === S.snaps.length - 1 && sn.prev) { S.cur = JSON.parse(JSON.stringify(sn.prev)); applyPen(S.cur, pen); S.tryPending = false }
    toast("Play #" + sn.n + " is now " + pen.n + (pen.side === "O" ? " on us" : pen.side === "X" ? "" : " on them") + (idx === S.snaps.length - 1 ? " → " + ddText(S.cur) : ""));
  }

  // ---------- game clock estimate ----------
  var QSEC = 720;
  function ckSet_() { var c = S.clk || {}; return { run: c.run != null ? +c.run : 25, stop: c.stop != null ? +c.stop : 6 } }
  function clockStops(x, secLeftBefore) {
    if (x.kind === "try" || x.res === "Penalty" || x.res === "Incomplete" || x.res === "Interception" || x.res === "Fumble" || x.td) return true;
    if ((x.qtr === 2 || x.qtr === 4) && secLeftBefore <= 120 && x.gain != null && x.gain >= x.dist) return true;
    return false;
  }
  // seconds left in quarter q just before snap index idx (idx = S.snaps.length for "now")
  function clockAt(q, idx) {
    if (q >= 5) return { sec: 0, est: true, anchored: false };
    var t = ckSet_(), sec = QSEC, i0 = 0, anchored = false;
    var A = (S.clocks || []).filter(function (c) { return c.qtr === q && c.at <= idx }).sort(function (a, b) { return a.at - b.at || a.t - b.t });
    if (!A.length && S.clock && S.clock.qtr === q && S.clock.at <= idx) A = [S.clock];
    if (A.length) { var c = A[A.length - 1]; sec = c.sec; i0 = c.at; anchored = true }
    var n = 0;
    for (var i = i0; i < idx; i++) {
      var x = S.snaps[i]; if (!x || x.qtr !== q) continue;
      sec -= clockStops(x, sec) ? t.stop : t.run; n++;
    }
    return { sec: Math.max(0, sec), est: n > 0 || !anchored, anchored: anchored, since: n };
  }
  // time of possession (estimate): our snaps use the clock between snaps of the same drive; a drive's last play uses the per-play estimate
  function snapSecs(i) {
    var x = S.snaps[i]; if (!x || x.kind === "try" || x.qtr >= 5) return 0;
    var nx = S.snaps[i + 1];
    if (nx && nx.qtr === x.qtr && nx.series === x.series) return Math.max(0, clockAt(x.qtr, i).sec - clockAt(x.qtr, i + 1).sec);
    var t = ckSet_(), before = clockAt(x.qtr, i).sec;
    if (i === S.snaps.length - 1 && x.series === S.cur.series && x.qtr === S.cur.qtr) return Math.max(0, before - clockAt(x.qtr, i + 1).sec);
    return Math.min(before, clockStops(x, before) ? t.stop : t.run);
  }
  function topNow() {
    var us = 0, bySer = {};
    S.snaps.forEach(function (x, i) { var v = snapSecs(i); us += v; bySer[x.series] = (bySer[x.series] || 0) + v });
    var q = Math.min(S.cur.qtr, 4), el = (q - 1) * QSEC + (S.cur.qtr >= 5 ? QSEC : QSEC - clockAt(q, S.snaps.length).sec);
    return { us: us, them: Math.max(0, el - us), bySer: bySer, elapsed: el };
  }
  function fmtClock(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0") }
  function setClockNow(sec) {
    sec = Math.max(0, Math.min(QSEC, Math.round(sec)));
    S.clocks = (S.clocks || []).filter(function (c) { return !(c.qtr === S.cur.qtr && c.at === S.snaps.length) });
    S.clocks.push({ qtr: S.cur.qtr, sec: sec, at: S.snaps.length, t: Date.now() });
    S.clock = { qtr: S.cur.qtr, sec: sec, at: S.snaps.length };
    save(); renderAll();
  }
  function needClock() {
    // a new drive started and the clock hasn't been set since the series began (their possession burned time we didn't chart)
    var c = S.cur, first = -1;
    for (var i = 0; i < S.snaps.length; i++) if (S.snaps[i].series === c.series) { first = i; break }
    var at = first < 0 ? S.snaps.length : first;
    var any = (S.clocks || []).some(function (k) { return k.qtr === c.qtr && k.at >= at }) || (S.clock && S.clock.qtr === c.qtr && S.clock.at >= at);
    var hadEarlier = S.snaps.some(function (x) { return x.qtr === c.qtr && x.series < c.series }) || S.snaps.some(function (x) { return x.qtr < c.qtr });
    return !any && hadEarlier;
  }
  function renderClock() {
    var q = S.cur.qtr, ck = clockAt(q, S.snaps.length), b = $("clkBadge"); if (!b) return;
    $("clkQ").textContent = (q === 5 ? "OT" : "Q" + q) + " clock";
    $("clkTime").textContent = q === 5 ? "OT" : fmtClock(ck.sec);
    $("clkEst").textContent = q === 5 ? "" : (needClock() ? "set it" : ck.est ? "est" : "");
    b.className = "sb clk" + (ck.est ? " est" : "") + (q !== 5 && needClock() ? " need" : "");
  }
  function openClock() {
    var q = S.cur.qtr, ck = clockAt(q, S.snaps.length), t = ckSet_();
    $("ckIn").value = fmtClock(ck.sec);
    $("ckSub").textContent = (q === 5 ? "OT" : "Q" + q) + " · " + (ck.anchored ? (ck.since ? "set " + ck.since + " play" + (ck.since > 1 ? "s" : "") + " ago, estimated since" : "set by you") : "estimated from 12:00");
    $("ckWhy").textContent = needClock() ? "New drive: set the clock from the scoreboard so their possession is counted." : "It runs " + t.run + " sec a play while the clock keeps running and " + t.stop + " sec when it stops. Fix it any time.";
    $("ckRun").value = t.run; $("ckStop").value = t.stop;
    $("clockModal").hidden = false;
  }
  function minsLeftAt(q, idx) {
    if (q >= 5) return 6;
    return (4 - q) * 12 + Math.max(0.2, clockAt(q, idx).sec / 60);
  }
  function scoreAt(idx) {
    var us = 0, them = 0, offPts = 0;
    for (var i = 0; i < idx; i++) { var x = S.snaps[i]; if (!x) continue; if (x.td) { us += 6; offPts += 6 } if (x.kind === "try" && x.good) { var v = x.res === "PAT" ? 1 : 2; us += v; offPts += v } }
    (S.scoreLog || []).forEach(function (e) { if (e.after <= idx) { if (e.side === "them") them += e.pts; else { us += e.pts; if (e.label === "FG") offPts += e.pts } } });
    return { us: us, them: Math.max(0, them), offPts: offPts };
  }
  function drivesDoneAt(idx) {
    var ser = {}, last = null;
    for (var i = 0; i < idx; i++) { var x = S.snaps[i]; if (x && x.kind !== "try") { ser[x.series] = 1; last = x.series } }
    var n = Object.keys(ser).length; return Math.max(0, n - 1) + (idx > 0 && S.snaps[idx - 1] && (S.snaps[idx - 1].td || S.snaps[idx - 1].kind === "try") ? 1 : 0);
  }
  // ov (history only): the moment right after a play that ended our drive, with their ball next: { snap, sc }
  function wpAt(idx, live, ov) {
    var st = wpSettings(), sc = ov ? ov.sc : scoreAt(idx), dd = drivesDoneAt(idx);
    if (live) { var sers = {}; S.snaps.forEach(function (x) { if (x.kind !== "try") sers[x.series] = 1 }); dd = Object.keys(sers).length - (sers[S.cur.series] ? 1 : 0) }
    var oppEvents = (S.scoreLog || []).filter(function (e) { return e.side === "them" && e.after <= idx && e.pts >= 3 }).length;
    var theirDrives = Math.max(dd, oppEvents);
    var priorUs = st.us / DRIVES_PER_GAME, priorThem = st.them / DRIVES_PER_GAME, K = 8;
    var ppdUs = (priorUs * K + sc.offPts) / (K + dd);
    var ppdThem = (priorThem * K + sc.them) / (K + theirDrives);
    var snap = live ? null : ov ? ov.snap : S.snaps[idx], cur = live ? S.cur : snap;
    var q = live ? S.cur.qtr : snap.qtr, mins = minsLeftAt(q, idx);
    var ours;
    if (live) {
      var ps = pendingSnap(), lastEv = (S.scoreLog || [])[(S.scoreLog || []).length - 1];
      var oppJustScored = lastEv && lastEv.side === "them" && lastEv.pts >= 3 && lastEv.after === S.snaps.length;
      ours = !!ps || !seriesFresh() || !!S.tryPending || !!S.cur.ready || !!oppJustScored; cur = ps || S.cur;
    }
    else ours = !ov;
    // current possession as a discrete outcome
    var outs;
    if (live && S.tryPending) outs = [[1, .95], [0, .05]];
    else if (ours) {
      var y = toY(cur.yl), f = Math.max(.5, Math.min(1.8, ppdUs / 2.3));
      var base = .12 + .6 * y / 100, adj = cur.dn === 3 ? (cur.dist <= 3 ? .85 : .65) : cur.dn === 4 ? (cur.dist <= 2 ? .6 : .35) : cur.dn === 2 ? .95 : 1;
      var tf = q >= 5 ? 1 : Math.min(1, .25 + .75 * mins / 3);
      var pTD = Math.max(.01, Math.min(.95, base * f * adj * tf));
      outs = [[7, pTD], [0, 1 - pTD]];
    } else { var tf2 = q >= 5 ? 1 : Math.min(1, .2 + .8 * mins / 3), pT = Math.max(.02, Math.min(.9, ppdThem / 7 * tf2)); outs = [[-7, pT], [0, 1 - pT]] }
    var R = Math.max(0, mins * DRIVES_PER_GAME / 48 - 0.5);
    var v = function (p) { return Math.max(1, 7 * p - p * p) };
    var drift = R * (ppdUs - ppdThem), sd = Math.sqrt(R * (v(ppdUs) + v(ppdThem)));
    var margin = sc.us - sc.them, wp = 0, mu = margin + drift;
    outs.forEach(function (o) {
      var m = margin + o[0] + drift, w;
      if (q >= 5) w = m > 0 ? 1 : m < 0 ? 0 : .5;
      else if (sd < 0.75) w = m > 0 ? 1 : m < 0 ? 0 : .5;
      else w = Phi(m / sd);
      wp += o[1] * w; mu += o[1] * o[0];
    });
    if (q >= 5 && wp === .5) wp = .5;
    return { wp: Math.max(.005, Math.min(.995, wp)), mu: mu, mins: mins, ppdUs: ppdUs, ppdThem: ppdThem, dd: dd, offPts: sc.offPts, them: sc.them, ours: ours };
  }
  // win chance before every play, plus right after any play that ended our drive (their ball next)
  function wpHistory(now) {
    var hist = [], hIdx = [], swAt = {}, real = [];
    S.snaps.forEach(function (x, i) { if (x.kind !== "try") real.push(i) });
    real.forEach(function (i, r) {
      var x = S.snaps[i], nx = S.snaps[real[r + 1]], before = wpAt(i, false).wp; hist.push(before); hIdx.push(i);
      var ended = x.td || x.res === "Interception" || x.res === "Fumble" || (nx ? nx.series !== x.series : x.series !== S.cur.series);
      if (ended) {
        var j = i + 1; while (S.snaps[j] && S.snaps[j].kind === "try") j++;
        var sc = { us: 0, them: 0, offPts: 0 };
        for (var a = 0; a < j; a++) { var y = S.snaps[a]; if (y.td) { sc.us += 6; sc.offPts += 6 } if (y.kind === "try" && y.good) { var v = y.res === "PAT" ? 1 : 2; sc.us += v; sc.offPts += v } }
        (S.scoreLog || []).forEach(function (e) { if (e.side === "them" ? e.after < j : e.after <= j) { if (e.side === "them") sc.them += e.pts; else { sc.us += e.pts; if (e.label === "FG") sc.offPts += e.pts } } });
        var after = wpAt(j, false, { snap: x, sc: sc }).wp; hist.push(after); hIdx.push(i); swAt[i] = { k: hist.length - 1, b: before, a: after, sc: sc };
      } else swAt[i] = { k: hist.length, b: before, a: null };
    });
    hist.push(now.wp); hIdx.push(S.snaps.length - 1);
    return { hist: hist, hIdx: hIdx, swAt: swAt, real: real };
  }
  var wpPrev = null;
  function wpMarkN() { try { var v = localStorage.getItem("solutions-wp-marks" + NS); return v == null ? "5" : v } catch (e) { return "5" } }
  function renderWP() {
    if (S.example) { $("wpPct").textContent = "–"; $("wpDelta").textContent = ""; }
    var now = wpAt(S.snaps.length, true), pct = Math.round(now.wp * 100);
    if (!S.example) {
      $("wpPct").textContent = pct + "%";
      var WH = wpHistory(now), hist = WH.hist, hIdx = WH.hIdx, swAt = WH.swAt, real = WH.real;
      if (wpPrev != null && pct !== wpPrev) { var d = pct - wpPrev; $("wpDelta").textContent = (d > 0 ? "▲" : "▼") + Math.abs(d) }
      wpPrev = pct;
      var b = $("wpBadge"); b.classList.toggle("low", pct < 40); b.classList.toggle("mid", pct >= 40 && pct < 60);
      // chart
      var W = 900, H = 170, L = 34, Rr = 10, T = 10, B = 26, n = hist.length;
      var X = function (i) { return L + (n <= 1 ? 0 : (W - L - Rr) * i / (n - 1)) }, Y = function (v) { return T + (H - T - B) * (1 - v) };
      var g = "<rect x='" + L + "' y='" + T + "' width='" + (W - L - Rr) + "' height='" + (H - T - B) + "' fill='none' stroke='var(--line)'/>";
      [0, .25, .5, .75, 1].forEach(function (v) { g += "<line x1='" + L + "' x2='" + (W - Rr) + "' y1='" + Y(v) + "' y2='" + Y(v) + "' stroke='var(--line)' stroke-dasharray='" + (v === .5 ? "0" : "3 4") + "'/><text x='" + (L - 6) + "' y='" + (Y(v) + 4) + "' fill='var(--muted)' font-size='11' text-anchor='end'>" + Math.round(v * 100) + "%</text>" });
      var pts = hist.map(function (v, i) { return X(i).toFixed(1) + "," + Y(v).toFixed(1) }).join(" ");
      // quarter lines
      var qPrev = null; hIdx.forEach(function (si, k) { if (!S.snaps[si]) return; var q = S.snaps[si].qtr; if (qPrev != null && q !== qPrev) g += "<line x1='" + X(k).toFixed(1) + "' x2='" + X(k).toFixed(1) + "' y1='" + T + "' y2='" + (H - B) + "' stroke='var(--muted)' stroke-opacity='.45'/><text x='" + (X(k) + 4).toFixed(1) + "' y='" + (T + 12) + "' fill='var(--muted)' font-size='11' font-weight='700'>" + (q >= 5 ? "OT" : "Q" + q) + "</text>"; qPrev = q });
      // green above 50%, red below
      var cid = "wpc" + Math.random().toString(36).slice(2, 7);
      g += "<defs><clipPath id='" + cid + "a'><rect x='0' y='0' width='" + W + "' height='" + Y(.5) + "'/></clipPath><clipPath id='" + cid + "b'><rect x='0' y='" + Y(.5) + "' width='" + W + "' height='" + H + "'/></clipPath></defs>";
      var area = "<polygon points='" + X(0) + "," + Y(.5) + " " + pts + " " + X(n - 1) + "," + Y(.5) + "'";
      g += area + " fill='var(--go)' opacity='.16' clip-path='url(#" + cid + "a)'/>" + area + " fill='var(--red)' opacity='.16' clip-path='url(#" + cid + "b)'/>";
      g += "<polyline points='" + pts + "' fill='none' stroke='var(--go)' stroke-width='2.5' stroke-linejoin='round' clip-path='url(#" + cid + "a)'/><polyline points='" + pts + "' fill='none' stroke='var(--red)' stroke-width='2.5' stroke-linejoin='round' clip-path='url(#" + cid + "b)'/>";
      // biggest swings: change in win chance across each play
      var nMark = +wpMarkN(), sw = real.map(function (si) { var o = swAt[si], a = o.a != null ? o.a : hist[o.k]; return { si: si, k: o.k - 1, b: o.b, a: a, d: a - o.b } }).filter(function (o) { return Math.abs(o.d) >= .005 }).sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d) }).slice(0, nMark);
      sw.forEach(function (o, j) { var cx = X(o.k + 1), cy = Y(o.a), up = o.d >= 0, x = S.snaps[o.si];
        g += "<g class='wpm' data-si='" + o.si + "' style='cursor:pointer'><title>" + esc("Q" + x.qtr + " " + ddText(x) + " · " + (x.call || x.res || "") + " · " + (up ? "+" : "−") + Math.round(Math.abs(o.d) * 100) + "%") + "</title><circle cx='" + cx.toFixed(1) + "' cy='" + cy.toFixed(1) + "' r='10' fill='" + (up ? "var(--go)" : "var(--red)") + "' stroke='var(--panel)' stroke-width='2'/><text x='" + cx.toFixed(1) + "' y='" + (cy + 4).toFixed(1) + "' fill='#fff' font-size='11' font-weight='800' text-anchor='middle'>" + (j + 1) + "</text></g>" });
      g += "<circle cx='" + X(n - 1) + "' cy='" + Y(now.wp) + "' r='5' fill='" + (now.wp >= .5 ? "var(--go)" : "var(--red)") + "' stroke='var(--panel)' stroke-width='2'/>";
      g += "<text x='" + L + "' y='" + (H - 8) + "' fill='var(--muted)' font-size='11'>Kickoff</text><text x='" + (W - Rr) + "' y='" + (H - 8) + "' fill='var(--muted)' font-size='11' text-anchor='end'>Now · " + pct + "%</text>";
      var swEl = $("wpSwings");
      if (swEl) { swEl.hidden = !sw.length; swEl.innerHTML = sw.length ? "<h4>Biggest swings</h4><div class='tbl'><table><tr><th></th><th>When</th><th>Win chance</th><th>Result</th><th>Play</th>" + (showEpa() ? "<th>EPA</th>" : "") + "</tr>" + sw.map(function (o, j) { var x = S.snaps[o.si], up = o.d >= 0, e = epa(x);
          var wcell = "<td><b class='" + (up ? "epa-up" : "epa-dn") + "'>" + (up ? "+" : "−") + Math.round(Math.abs(o.d) * 100) + "%</b><br><span class='note'>" + Math.round(o.b * 100) + "% → " + Math.round(o.a * 100) + "%</span></td>";
          var rcell = "<td>" + esc(x.res === "Penalty" ? (x.pen ? x.pen.n : "Penalty") : (x.res || "") + (x.td ? ", TD" : "") + (x.gain != null && x.res !== "Incomplete" && x.res !== "Interception" ? " " + (x.gain >= 0 ? "+" : "") + x.gain : "")) + "</td>";
          var pcell = "<td>" + esc(((x.form ? x.form + " " : "") + (x.call || x.pt || "")).trim() || "—") + "</td>";
          return "<tr class='plrow' data-si='" + o.si + "'><td><span class='wpn " + (up ? "up" : "dn") + "'>" + (j + 1) + "</span></td><td>Q" + x.qtr + " · " + esc(ddText(x)) + "<br><span class='note'>" + esc(ballText(x.yl)) + "</span></td>" + wcell + rcell + pcell + (showEpa() ? "<td>" + epaTxt(e) + "</td>" : "") + "</tr>" }).join("") + "</table></div>" : "";
        var open1 = function (si) { var x = S.snaps[+si]; if (x) openPlaylist("Swing play · Q" + x.qtr + " " + ddText(x), [x]) };
        swEl.querySelectorAll("tr[data-si]").forEach(function (tr) { tr.onclick = function () { open1(tr.dataset.si) } });
        setTimeout(function () { document.querySelectorAll("#wpChart .wpm").forEach(function (m) { m.onclick = function () { open1(m.dataset.si) } }) }, 0);
      }
      $("wpChart").setAttribute("viewBox", "0 0 " + W + " " + H); $("wpChart").innerHTML = g;
      var st = wpSettings();
      var mr = Math.round(now.mu); $("wpNow").textContent = pct + "% · expected final margin " + (mr > 0 ? "+" + mr : mr < 0 ? String(mr) : "even");
      $("wpWhy").textContent = "About " + Math.round(now.mins) + " min left" + (S.clock ? "" : " (estimated from plays; set the clock on the scoreboard to sharpen it)") + ". " +
        (now.ours ? "Our ball. " : "Their ball. ") + "Our offense: " + now.ppdUs.toFixed(1) + " points per drive expected (pregame " + (st.us / DRIVES_PER_GAME).toFixed(1) + ", tonight " + now.offPts + " pts on " + now.dd + " finished drives). Theirs: " + now.ppdThem.toFixed(1) + " (pregame " + (st.them / DRIVES_PER_GAME).toFixed(1) + ", " + now.them + " pts so far). An estimate, not a sure thing.";
    } else { $("wpChart").innerHTML = ""; $("wpNow").textContent = ""; $("wpWhy").textContent = "Shows once a real game starts."; if ($("wpSwings")) $("wpSwings").hidden = true }
  }

  // ---------- game replay: plays the charted game back on a drawn field ----------
  var RP = { i: 0, t: 0, playing: false, raf: 0, last: 0, list: [], WH: null, sw: [] };
  function rpPref(k, d) { try { var v = localStorage.getItem("solutions-rp-" + k + NS); return v == null ? d : v } catch (e) { return d } }
  var RPX = function (y) { return 100 + y * 10 }, RPY = function (w) { return 20 + w * 9 }; // yards from our goal / yards from the top sideline
  function rpField() {
    var g = "", us = ($("tmUs") && $("tmUs").textContent) || "Us", them = ($("tmThem") && $("tmThem").textContent) || "Opponent";
    g += "<rect x='0' y='0' width='1200' height='520' rx='14' fill='#0f1a12'/>";
    for (var y = 0; y < 100; y += 5) g += "<rect x='" + RPX(y) + "' y='20' width='50' height='480' fill='" + (y / 5 % 2 ? "#2f7a3c" : "#2c7338") + "'/>";
    g += "<rect x='0' y='20' width='100' height='480' fill='" + schoolColor() + "'/><rect x='1100' y='20' width='100' height='480' fill='#3b4350'/>";
    g += "<text x='50' y='260' fill='#fff' font-size='34' font-weight='800' text-anchor='middle' transform='rotate(-90 50 260)' letter-spacing='4'>" + esc(us.toUpperCase()) + "</text>";
    g += "<text x='1150' y='260' fill='#fff' font-size='34' font-weight='800' text-anchor='middle' transform='rotate(90 1150 260)' letter-spacing='4'>" + esc(them.toUpperCase()) + "</text>";
    for (var y2 = 5; y2 < 100; y2 += 5) g += "<line x1='" + RPX(y2) + "' x2='" + RPX(y2) + "' y1='20' y2='500' stroke='#fff' stroke-opacity='.55' stroke-width='2'/>";
    for (var y3 = 1; y3 < 100; y3++) if (y3 % 5) [20, 177, 337, 494].forEach(function (yy) { g += "<line x1='" + RPX(y3) + "' x2='" + RPX(y3) + "' y1='" + yy + "' y2='" + (yy + 6) + "' stroke='#fff' stroke-opacity='.5' stroke-width='2'/>" });
    for (var y4 = 10; y4 < 100; y4 += 10) { var nb = y4 <= 50 ? y4 : 100 - y4; g += "<text x='" + RPX(y4) + "' y='82' fill='#fff' fill-opacity='.7' font-size='30' font-weight='800' text-anchor='middle'>" + nb + "</text><text x='" + RPX(y4) + "' y='462' fill='#fff' fill-opacity='.7' font-size='30' font-weight='800' text-anchor='middle'>" + nb + "</text>" }
    g += "<line x1='100' x2='100' y1='20' y2='500' stroke='#fff' stroke-width='4'/><line x1='1100' x2='1100' y1='20' y2='500' stroke='#fff' stroke-width='4'/>";
    g += "<rect x='1' y='20' width='1198' height='480' fill='none' stroke='#fff' stroke-width='4'/>";
    return g;
  }
  function rpH(s) { var h = 0, k = String(s.id || s.n || ""); for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 997; return h / 997 }
  function rpPath(s) {
    var y0 = toY(s.yl), w0 = s.hash === "L" ? 17.8 : s.hash === "R" ? 35.5 : 26.7, g = s.gain == null ? 0 : s.gain, y1 = Math.max(-5, Math.min(105, s.td ? 100 - y0 + 3 + y0 : y0 + g));
    var pass = s.pt === "Pass" || /Complete|Incomplete|Interception|Sack|Scramble/.test(s.res || ""), m = (s.call || "").match(/\d+/), hole = m ? +m[0] : null;
    var side = hole != null ? (hole % 2 ? -1 : 1) : (rpH(s) > .5 ? 1 : -1), w1 = Math.max(4, Math.min(49, w0 + side * (pass ? 6 + rpH(s) * 10 : 2 + rpH(s) * 5)));
    if (s.res === "Incomplete") { y1 = y0 + Math.max(6, 8 + rpH(s) * 14); }
    var x0 = RPX(y0), x1 = RPX(y1), a = RPY(w0), b = RPY(w1);
    var arc = pass && s.res !== "Sack" && s.res !== "Scramble";
    return { x0: x0, y0: a, x1: x1, y1: b, cx: (x0 + x1) / 2, cy: arc ? Math.min(a, b) - 22 - Math.abs(x1 - x0) * .12 : (a + b) / 2, arc: arc, pass: pass };
  }
  function rpPt(P, t) { var u = 1 - t; return [u * u * P.x0 + 2 * u * t * P.cx + t * t * P.x1, u * u * P.y0 + 2 * u * t * P.cy + t * t * P.y1] }
  function rpCol(s) { return s.td ? "#facc15" : (s.res === "Interception" || s.res === "Fumble") ? "#f87171" : eff(s) ? "#4ade80" : "#fb923c" }
  function rpResult(s) {
    if (s.res === "Penalty") return s.pen ? s.pen.n : "Penalty";
    if (s.td) return "TOUCHDOWN";
    if (s.res === "Interception") return "INTERCEPTION"; if (s.res === "Fumble") return "FUMBLE";
    if (s.res === "Incomplete") return "Incomplete";
    return (s.res || "") + (s.gain != null ? " " + (s.gain >= 0 ? "+" : "") + s.gain : "");
  }
  function rpScore(k) {
    var si = RP.list[k], sc = scoreAt(si);
    var lastIdx = RP.list[RP.list.length - 1], end = k >= RP.list.length;
    if (end) { var e2 = lastIdx + 1; while (S.snaps[e2] && S.snaps[e2].kind === "try") e2++; return scoreAt(Math.max(e2, S.snaps.length)) }
    return sc;
  }
  function rpAfterScore(k) { var si = RP.list[k], o = RP.WH.swAt[si]; if (o && o.sc) return o.sc; return k + 1 < RP.list.length ? scoreAt(RP.list[k + 1]) : rpScore(RP.list.length) }
  function rpDraw() {
    var k = Math.min(RP.i, RP.list.length - 1), s = S.snaps[RP.list[k]], t = RP.i >= RP.list.length ? 1 : RP.t;
    if (!s) return;
    var P = rpPath(s), tr = Math.max(0, Math.min(1, (t - .2) / .5)), done = t >= .7;
    var g = "";
    // this drive so far, faded
    for (var j = k - 1; j >= 0; j--) { var q = S.snaps[RP.list[j]]; if (q.series !== s.series) break; var Q = rpPath(q);
      g += "<path d='M" + Q.x0 + " " + Q.y0 + " Q" + Q.cx + " " + Q.cy + " " + Q.x1 + " " + Q.y1 + "' fill='none' stroke='" + rpCol(q) + "' stroke-opacity='.35' stroke-width='5' stroke-linecap='round'/>" }
    var y0 = toY(s.yl);
    g += "<line x1='" + RPX(y0) + "' x2='" + RPX(y0) + "' y1='20' y2='500' stroke='#38bdf8' stroke-width='5'/>";
    if (s.dn && y0 + s.dist < 100 && s.res !== "Penalty") g += "<line x1='" + RPX(y0 + s.dist) + "' x2='" + RPX(y0 + s.dist) + "' y1='20' y2='500' stroke='#facc15' stroke-width='5'/>";
    var col = rpCol(s);
    if (tr > 0 && s.res !== "Penalty") g += "<path d='M" + P.x0 + " " + P.y0 + " Q" + P.cx + " " + P.cy + " " + P.x1 + " " + P.y1 + "' fill='none' stroke='" + col + "' stroke-width='8' stroke-linecap='round' pathLength='1' stroke-dasharray='1' stroke-dashoffset='" + (1 - tr).toFixed(3) + "'" + "/>";
    var bp = s.res === "Penalty" ? [P.x0, P.y0] : rpPt(P, tr);
    if (s.res === "Incomplete" && done) bp = [P.x0, P.y0];
    g += "<ellipse cx='" + bp[0].toFixed(1) + "' cy='" + (bp[1] + 6).toFixed(1) + "' rx='14' ry='5' fill='#000' opacity='.3'/><ellipse cx='" + bp[0].toFixed(1) + "' cy='" + bp[1].toFixed(1) + "' rx='13' ry='8' fill='#8b4513' stroke='#fff' stroke-width='2'/>";
    if (done) { var lab = rpResult(s), lx = Math.max(140, Math.min(1060, P.x1)), ly = Math.max(60, Math.min(470, P.y1 - 34));
      if (s.td || s.res === "Interception" || s.res === "Fumble") g += "<rect x='100' y='20' width='1000' height='480' fill='" + col + "' opacity='" + (.18 * (1 - (t - .7) / .3)).toFixed(2) + "'/>";
      var tw = lab.length * 13 + 30; g += "<rect x='" + (lx - tw / 2) + "' y='" + (ly - 24) + "' width='" + tw + "' height='38' rx='10' fill='#0b0f14' fill-opacity='.88' stroke='" + col + "' stroke-width='2'/><text x='" + lx + "' y='" + (ly + 3) + "' fill='#fff' font-size='22' font-weight='800' text-anchor='middle'>" + esc(lab) + "</text>" }
    $("rpLive").innerHTML = g;
    // scoreboard
    var sc = done ? rpAfterScore(k) : rpScore(k);
    $("rpUs").textContent = sc.us; $("rpThem").textContent = sc.them;
    $("rpQ").textContent = s.qtr >= 5 ? "OT" : "Q" + s.qtr; $("rpDD").textContent = ddText(s) + " · " + ballText(s.yl);
    $("rpN").textContent = "Play " + (k + 1) + " of " + RP.list.length;
    // play card
    var shw = rpPref("card", "both"), o = RP.WH.swAt[RP.list[k]], wa = o ? (o.a != null ? o.a : RP.WH.hist[o.k]) : null, e = epa(s);
    var bits = [];
    if (done && e != null && (shw === "both" || shw === "epa")) bits.push("<span class='" + (e >= 0 ? "epa-up" : "epa-dn") + "'>" + epaTxt(e) + " EPA</span>");
    if (done && o && (shw === "both" || shw === "wp")) { var d = Math.round((wa - o.b) * 100); bits.push("Win chance " + Math.round(o.b * 100) + "% → <b class='" + (d >= 0 ? "epa-up" : "epa-dn") + "'>" + Math.round(wa * 100) + "%</b>") }
    $("rpCard").innerHTML = "<div class='rpc1'>" + esc(((s.form ? s.form + " " : "") + (s.call || s.pt || "")).trim() || "—") + "</div><div class='rpc2'>" + (done ? "<b style='color:" + col + "'>" + esc(rpResult(s)) + "</b>" : "<span class='note'>pre-snap</span>") + (bits.length ? " · " + bits.join(" · ") : "") + "</div>";
    // win chance strip cursor + seek
    var cx = RP.wx && o ? RP.wx(done ? o.k : o.k - 1) : 10;
    var cur = $("rpCursor"); if (cur) { cur.setAttribute("x1", cx); cur.setAttribute("x2", cx) }
    $("rpSeek").value = k; $("rpPlay").textContent = RP.playing ? "❚❚ Pause" : "▶ Play";
    var dsel = $("rpDrive"); if (dsel && String(dsel.value) !== String(s.series)) dsel.value = String(s.series);
  }
  function rpStrip() {
    var H = RP.WH.hist, n = H.length, W = 1200, Hh = 90, X = function (i) { return 10 + (W - 20) * (n <= 1 ? 0 : i / (n - 1)) }, Y = function (v) { return 6 + (Hh - 12) * (1 - v) };
    RP.wx = X;
    var pts = H.map(function (v, i) { return X(i).toFixed(1) + "," + Y(v).toFixed(1) }).join(" ");
    var g = "<rect x='0' y='0' width='" + W + "' height='" + Hh + "' rx='10' fill='#0f141b'/><line x1='10' x2='" + (W - 10) + "' y1='" + Y(.5) + "' y2='" + Y(.5) + "' stroke='#55606e' stroke-dasharray='4 5'/>";
    g += "<polyline points='" + pts + "' fill='none' stroke='#4ade80' stroke-width='3' stroke-linejoin='round'/>";
    RP.sw.forEach(function (w, j) { var o = RP.WH.swAt[w.si]; g += "<circle cx='" + X(o.k) + "' cy='" + Y(w.a) + "' r='9' fill='" + (w.d >= 0 ? "#16a34a" : "#dc2626") + "'/><text x='" + X(o.k) + "' y='" + (Y(w.a) + 4) + "' fill='#fff' font-size='11' font-weight='800' text-anchor='middle'>" + (j + 1) + "</text>" });
    g += "<line id='rpCursor' x1='10' x2='10' y1='0' y2='" + Hh + "' stroke='#fff' stroke-width='2'/><text x='12' y='" + (Hh - 6) + "' fill='#9aa3ad' font-size='12'>Win chance</text>";
    $("rpStrip").innerHTML = g;
  }
  function rpOpen() {
    RP.list = []; S.snaps.forEach(function (x, i) { if (x.kind !== "try" && x.yl != null) RP.list.push(i) });
    if (!RP.list.length) { toast("Chart a few plays first"); return }
    RP.WH = wpHistory(wpAt(S.snaps.length, true));
    RP.sw = RP.list.map(function (si) { var o = RP.WH.swAt[si]; if (!o) return null; var a = o.a != null ? o.a : RP.WH.hist[o.k]; return { si: si, a: a, d: a - o.b } }).filter(function (o) { return o && Math.abs(o.d) >= .005 }).sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d) }).slice(0, 5);
    $("rpUsName").textContent = ($("tmUs") && $("tmUs").textContent) || "Us"; $("rpThemName").textContent = ($("tmThem") && $("tmThem").textContent) || "Them";
    $("rpField").innerHTML = rpField(); rpStrip();
    $("rpSeek").max = RP.list.length - 1;
    var dr = {}, opts = ""; RP.list.forEach(function (si) { var x = S.snaps[si]; if (!dr[x.series]) { dr[x.series] = 1; opts += "<option value='" + x.series + "'>Drive " + Object.keys(dr).length + " · Q" + x.qtr + " · " + esc(ballText(x.yl)) + "</option>" } });
    $("rpDrive").innerHTML = opts;
    $("rpSwings").innerHTML = RP.sw.length ? "<span class='note'>Biggest swings:</span> " + RP.sw.map(function (w, j) { return "<button class='chip rpsw " + (w.d >= 0 ? "up" : "dn") + "' data-si='" + w.si + "'>" + (j + 1) + " · " + (w.d >= 0 ? "+" : "−") + Math.round(Math.abs(w.d) * 100) + "%</button>" }).join("") : "";
    $("rpSwings").querySelectorAll("[data-si]").forEach(function (b) { b.onclick = function () { rpGo(RP.list.indexOf(+b.dataset.si), true) } });
    $("rpSpeed").value = rpPref("speed", "1");
    RP.i = 0; RP.t = 0; $("rpModal").hidden = false; rpDraw(); rpPlay(true);
  }
  function rpGo(k, play) { RP.i = Math.max(0, Math.min(RP.list.length - 1, k)); RP.t = 0; rpDraw(); if (play) rpPlay(true) }
  function rpPlay(on) {
    RP.playing = on; cancelAnimationFrame(RP.raf);
    if (on) { if (RP.i >= RP.list.length - 1 && RP.t >= 1) { RP.i = 0; RP.t = 0 } RP.last = performance.now(); RP.raf = requestAnimationFrame(rpTick) }
    rpDraw();
  }
  function rpTick(now) {
    if (!RP.playing || $("rpModal").hidden) return;
    var dt = Math.min(100, now - RP.last); RP.last = now;
    var s = S.snaps[RP.list[RP.i]], ms = (s && (s.td || s.res === "Interception" || s.res === "Fumble") ? 3200 : 2200) / (+$("rpSpeed").value || 1);
    RP.t += dt / ms;
    if (RP.t >= 1) { if (RP.i >= RP.list.length - 1) { RP.t = 1; RP.playing = false; rpDraw(); return } RP.i++; RP.t = 0 }
    rpDraw(); RP.raf = requestAnimationFrame(rpTick);
  }
  function rpClose() { RP.playing = false; cancelAnimationFrame(RP.raf); $("rpModal").hidden = true }
  (function () {
    if (!$("rpModal")) return;
    $("rpOpenBtn").onclick = rpOpen; $("rpClose").onclick = rpClose;
    $("rpPlay").onclick = function () { rpPlay(!RP.playing) };
    $("rpPrev").onclick = function () { rpPlay(false); RP.i = Math.max(0, RP.i - 1); RP.t = .99; rpDraw() };
    $("rpNext").onclick = function () { rpPlay(false); RP.i = Math.min(RP.list.length - 1, RP.i + (RP.t >= .99 ? 1 : 0)); RP.t = .99; rpDraw() };
    $("rpSeek").oninput = function () { var v = +$("rpSeek").value; RP.playing = false; cancelAnimationFrame(RP.raf); RP.i = v; RP.t = .99; rpDraw() };
    $("rpDrive").onchange = function () { var v = $("rpDrive").value; for (var k = 0; k < RP.list.length; k++) if (String(S.snaps[RP.list[k]].series) === v) { rpGo(k, true); break } };
    $("rpSpeed").onchange = function () { try { localStorage.setItem("solutions-rp-speed" + NS, $("rpSpeed").value) } catch (e) {} };
    $("rpStrip").onclick = function (ev) { var r = $("rpStrip").getBoundingClientRect(), f = (ev.clientX - r.left) / r.width, H = RP.WH.hist.length, kk = Math.round(f * (H - 1)), best = 0, bd = 1e9;
      RP.list.forEach(function (si, k) { var o = RP.WH.swAt[si]; if (o && Math.abs(o.k - kk) < bd) { bd = Math.abs(o.k - kk); best = k } }); rpPlay(false); RP.i = best; RP.t = .99; rpDraw() };
    document.addEventListener("keydown", function (e) { if ($("rpModal").hidden) return; if (e.key === "Escape") rpClose(); else if (e.key === " ") { e.preventDefault(); rpPlay(!RP.playing) } else if (e.key === "ArrowRight") $("rpNext").click(); else if (e.key === "ArrowLeft") $("rpPrev").click() });
    var sp = $("rpSpeedPref"), cp = $("rpCardPref");
    if (sp) { sp.value = rpPref("speed", "1"); sp.onchange = function () { try { localStorage.setItem("solutions-rp-speed" + NS, sp.value) } catch (e) {} } }
    if (cp) { cp.value = rpPref("card", "both"); cp.onchange = function () { try { localStorage.setItem("solutions-rp-card" + NS, cp.value) } catch (e) {} } }
  })();

  // ---------- scoreboard ----------
  var PHOTO_KEY = "cardinals-booth-stadium-v1" + NS, FIELD_KEY = "cardinals-booth-fieldview-v1" + NS;
  var STADIUM = {"w": 1005, "h": 470, "top": {"y": 65, "xl": 129, "xr": 856}, "bot": {"y": 410, "xl": 110, "xr": 885}, "src": "data:image/jpeg;base64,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"};
  // schools without their own stadium photo get a drawn field with the same geometry, so the live field and drive chart work the same
  function drawnStadium(color) {
    var W = 1005, H = 470, x0 = 110, x1 = 895, y0 = 65, y1 = 410, yd = (x1 - x0) / 100, g = "";
    g += "<rect width='" + W + "' height='" + H + "' fill='#173f22'/>";
    for (var i = 0; i < 20; i++) g += "<rect x='" + (x0 + i * 5 * yd) + "' y='" + y0 + "' width='" + (5 * yd) + "' height='" + (y1 - y0) + "' fill='" + (i % 2 ? "#1f5a2e" : "#22632f") + "'/>";
    g += "<rect x='" + (x0 - 10 * yd) + "' y='" + y0 + "' width='" + (10 * yd) + "' height='" + (y1 - y0) + "' fill='#2a2f37'/><rect x='" + x1 + "' y='" + y0 + "' width='" + (10 * yd) + "' height='" + (y1 - y0) + "' fill='#2a2f37'/>";
    g += "<rect x='" + (x0 - 10 * yd) + "' y='" + (y0 - 6) + "' width='" + (120 * yd) + "' height='6' fill='" + color + "'/><rect x='" + (x0 - 10 * yd) + "' y='" + y1 + "' width='" + (120 * yd) + "' height='6' fill='" + color + "'/>";
    for (var y = 0; y <= 100; y += 5) { var x = x0 + y * yd; g += "<line x1='" + x + "' y1='" + y0 + "' x2='" + x + "' y2='" + y1 + "' stroke='#fff' stroke-opacity='" + (y % 10 ? .35 : .7) + "' stroke-width='" + (y === 0 || y === 100 ? 3 : y === 50 ? 2.5 : 1.5) + "'/>";
      if (y % 10 === 0 && y > 0 && y < 100) { var n = y <= 50 ? y : 100 - y; g += "<text x='" + x + "' y='" + (y0 + 68) + "' fill='#fff' fill-opacity='.8' font-family='Arial' font-weight='700' font-size='26' text-anchor='middle'>" + n + "</text><text x='" + x + "' y='" + (y1 - 44) + "' fill='#fff' fill-opacity='.8' font-family='Arial' font-weight='700' font-size='26' text-anchor='middle'>" + n + "</text>" } }
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='" + W + "' height='" + H + "' viewBox='0 0 " + W + " " + H + "'>" + g + "</svg>";
    return { w: W, h: H, top: { y: y0, xl: x0, xr: x1 }, bot: { y: y1, xl: x0, xr: x1 }, src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg).replace(/'/g, "%27") };
  }
  if (!IS_HOME) STADIUM = drawnStadium("#3a7bd5");

  // ---------- game-day stadium: satellite view of where this week's game is played ----------
  // Home games use our stadium, away games theirs. Found on OpenStreetMap (school → its home stadium → the football field outline),
  // pictured with satellite imagery, and shared with every school in venues/ so each stadium is only looked up once.
  function stadiumImg(C) {
    if (C.img) return "<rect width='" + C.w + "' height='" + C.h + "' fill='#173f22'/><image href='" + C.img.href + "' width='" + C.img.n + "' height='" + C.img.n + "' transform='" + C.img.tf + "' preserveAspectRatio='none'/>";
    return "<image href='" + C.src + "' x='0' y='0' width='" + C.w + "' height='" + C.h + "' preserveAspectRatio='none'/>";
  }
  var HOME_STADIUM = STADIUM, VEN = { key: null, info: null };
  function venSlug(n) { return String(n || "").toLowerCase().replace(/\b(high school|hs|h\.s\.)\b/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }
  function venToken(n) { return String(n || "").replace(/\b(north|south|east|west|central|memorial|high|school|hs|senior|early college|academy|christian|ranch)\b/gi, " ").trim().split(/\s+/)[0] || n }
  var R_EARTH = 6378137;
  function merc(lat, lon) { return [R_EARTH * lon * Math.PI / 180, R_EARTH * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))] }
  function jget(u) { return fetch(u, { headers: { "Accept": "application/json" } }).then(function (r) { if (!r.ok) throw new Error("map " + r.status); return r.json() }) }
  function overpass(q) { return jget("https://overpass-api.de/api/interpreter?data=" + encodeURIComponent("[out:json][timeout:25];" + q)) }
  function geocodeSchool(name, near) {
    var vb = near ? "&viewbox=" + (near[1] - 2.5) + "," + (near[0] + 2) + "," + (near[1] + 2.5) + "," + (near[0] - 2) + "&bounded=1" : "";
    var one = function (q) { return jget("https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=us" + vb + "&q=" + encodeURIComponent(q)) };
    return one(name + " High School").then(function (r) { return r && r.length ? r : one(name) }).then(function (r) {
      if (!r || !r.length) return null; var best = r.filter(function (x) { return x.type === "school" || /school/i.test(x.display_name) })[0] || r[0];
      return [+best.lat, +best.lon];
    });
  }
  function pitchGeo(el) { return (el.geometry || []).map(function (g) { return [g.lat, g.lon] }) }
  function centroid(pts) { if (pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts = pts.slice(0, -1); var a = 0, b = 0; pts.forEach(function (p) { a += p[0]; b += p[1] }); return [a / pts.length, b / pts.length] }
  function inPoly(pt, poly) { var x = pt[1], y = pt[0], c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) { var xi = poly[i][1], yi = poly[i][0], xj = poly[j][1], yj = poly[j][0]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c } return c }
  function distM(a, b) { var dy = (a[0] - b[0]) * 111320, dx = (a[1] - b[1]) * 111320 * Math.cos(a[0] * Math.PI / 180); return Math.sqrt(dx * dx + dy * dy) }
  // the field: the long axis of the pitch outline gives the direction; goal lines sit 10 yards in from each end when the outline includes end zones
  function fieldFromPitch(pts) {
    var c = centroid(pts), k = Math.cos(c[0] * Math.PI / 180), P = pts.map(function (p) { return [(p[1] - c[1]) * 111320 * k, (p[0] - c[0]) * 111320] });
    var best = 0, ang = 0; for (var i = 0; i < P.length - 1; i++) { var dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], L = Math.sqrt(dx * dx + dy * dy); if (L > best) { best = L; ang = Math.atan2(dy, dx) } }
    var ux = Math.cos(ang), uy = Math.sin(ang), lo = 1e9, hi = -1e9; P.forEach(function (p) { var t = p[0] * ux + p[1] * uy; lo = Math.min(lo, t); hi = Math.max(hi, t) });
    var L = hi - lo, mid = (hi + lo) / 2, half = L > 100 ? L / 2 - 9.14 : Math.min(L / 2, 45.72);
    if (L < 80 || L > 150) return null;
    var g = function (t) { var x = (mid + t) * ux, y = (mid + t) * uy; return [c[0] + y / 111320, c[1] + x / (111320 * k)] };
    return { g1: g(-half), g2: g(half) };
  }
  function findVenue(name, near) {
    return geocodeSchool(name, near).then(function (loc) {
      if (!loc) return null;
      var a = "(around:25000," + loc[0] + "," + loc[1] + ")";
      return overpass("(way[leisure=stadium]" + a + ";relation[leisure=stadium]" + a + ";);out tags geom;way[leisure=pitch][sport~\"american_football\"]" + a + ";out tags geom;").then(function (d) {
        var els = (d && d.elements) || [], stad = [], pitches = [];
        els.forEach(function (e) { var t = e.tags || {}, g = pitchGeo(e); if (!g.length && e.members) e.members.forEach(function (m) { if (m.geometry) g = g.concat(m.geometry.map(function (x) { return [x.lat, x.lon] })) }); if (!g.length) return;
          if (t.leisure === "stadium") stad.push({ name: t.name || "Stadium", tags: t, poly: g, c: centroid(g) }); else pitches.push({ poly: g, c: centroid(g), tags: t }) });
        var tok = venToken(name).toLowerCase();
        stad.forEach(function (st) { st.d = distM(st.c, loc); st.p = pitches.filter(function (p) { return inPoly(p.c, st.poly) || distM(p.c, st.c) < 60 })[0] || null;
          var txt = ((st.tags.name || "") + " " + (st.tags.operator || "") + " " + (st.tags.alt_name || "")).toLowerCase();
          st.score = (st.p ? 0 : 5000) + st.d * (st.d < 700 ? 0.5 : 1) - (txt.indexOf(name.toLowerCase()) >= 0 ? 20000 : 0) - (tok && txt.indexOf(tok) >= 0 ? 8000 : 0) - (/isd|independent school district|district/.test(txt) && tok && txt.indexOf(tok) >= 0 ? 4000 : 0) });
        stad.sort(function (x, y) { return x.score - y.score });
        var pick = stad.filter(function (x) { return x.p && x.d < 25000 })[0];
        var pitch = pick ? pick.p : pitches.filter(function (p) { return distM(p.c, loc) < 700 }).sort(function (x, y) { return distM(x.c, loc) - distM(y.c, loc) })[0];
        var f = pitch ? fieldFromPitch(pitch.poly) : null;
        return { school: name, loc: loc, stadium: pick ? pick.name : (pitch ? "Campus field" : null), field: f, options: stad.filter(function (x) { return x.p }).slice(0, 6).map(function (x) { return { name: x.name, field: fieldFromPitch(x.p.poly) } }).filter(function (x) { return x.field }), at: Date.now(), src: "auto" };
      });
    });
  }
  function satStadium(f) {
    var a = merc(f.g1[0], f.g1[1]), b = merc(f.g2[0], f.g2[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    var k = 1 / Math.cos(((f.g1[0] + f.g2[0]) / 2) * Math.PI / 180), half = 72 * k, N = 512;
    var bb = [cx - half, cy - half, cx + half, cy + half];
    var href = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=" + bb.map(function (v) { return v.toFixed(2) }).join(",") + "&bboxSR=3857&imageSR=3857&size=" + N + "," + N + "&format=jpg&f=image";
    var px = function (m) { return [(m[0] - bb[0]) / (2 * half) * N, (bb[3] - m[1]) / (2 * half) * N] };
    var p1 = px(a), p2 = px(b), vx = p2[0] - p1[0], vy = p2[1] - p1[1], len = Math.sqrt(vx * vx + vy * vy), sc = 785 / len, th = -Math.atan2(vy, vx) * 180 / Math.PI;
    var tf = "translate(110,235) rotate(" + th.toFixed(3) + ") scale(" + sc.toFixed(5) + ") translate(" + (-p1[0]).toFixed(2) + "," + (-p1[1]).toFixed(2) + ")";
    var halfW = 53.33 / 2 * 7.85;
    return { w: 1005, h: 470, top: { y: 235 - halfW, xl: 110, xr: 895 }, bot: { y: 235 + halfW, xl: 110, xr: 895 }, src: "", img: { href: href, n: N, tf: tf } };
  }
  function venueRoot(path) { return solToken().then(function (t) { return SOL_DB + "/venues/" + path + ".json?auth=" + encodeURIComponent(t) }) }
  function venLoad(slug) { return venueRoot(slug).then(function (u) { return fetch(u) }).then(function (r) { return r.ok ? r.json() : null }, function () { return null }) }
  function venSave(slug, v) { return venueRoot(slug).then(function (u) { return fetch(u, { method: "PUT", body: JSON.stringify(v) }) }).catch(function () {}) }
  var homeLocP = null;
  function homeLocation() {
    if (homeLocP) return homeLocP;
    var k = "solutions-homeloc" + NS, c = null; try { c = JSON.parse(localStorage.getItem(k) || "null") } catch (e) {}
    homeLocP = c ? Promise.resolve(c) : geocodeSchool(SCHOOL_NAME_H, null).then(function (l) { if (l) try { localStorage.setItem(k, JSON.stringify(l)) } catch (e) {} return l }, function () { return null });
    return homeLocP;
  }
  // Texas Bob stadium list (Admin → Stadiums), shared by every school
  var TXP = null;
  // a usable field: real numbers, inside Texas-ish, about a football field long (bad map data once put fields in the ocean)
  function okField(f, near) {
    if (!f || !f.g1 || !f.g2) return false; var a = f.g1, b = f.g2;
    if (![a[0], a[1], b[0], b[1]].every(function (v) { return typeof v === "number" && isFinite(v) })) return false;
    if (a[0] < 24 || a[0] > 38 || a[1] < -108 || a[1] > -92) return false;
    var d = distM(a, b); if (d < 75 || d > 115) return false;
    if (near && isFinite(near[0]) && distM(a, near) > 3000) return false;
    return true;
  }
  function txKey(n) { return String(n || "").toLowerCase().replace(/\((tx|texas)\)/g, " ").replace(/\b(high school|h\.?s\.?|school|schools|senior high|cisd|isd|jr-sr high|jr\/sr high)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim() }
  function txTable() {
    if (TXP) return TXP; var k = "solutions-tx", c = null; try { c = JSON.parse(localStorage.getItem(k) || "null") } catch (e) {}
    if (c && c.d && Object.keys(c.d).length && Date.now() - c.at < 30 * 60e3) return (TXP = Promise.resolve(c.d));
    TXP = venLoad("_tx").then(function (d) { d = d || {}; try { localStorage.setItem(k, JSON.stringify({ at: Date.now(), d: d })) } catch (e) {} return d }, function () { return {} }); return TXP;
  }
  function txFind(T, name) { var k = txKey(name), u = k.replace(/ /g, "_"); if (T[u]) return T[u]; if (T[k]) return T[k]; var hit = Object.keys(T).filter(function (x) { return ("_" + x.replace(/ /g, "_")).slice(-(u.length + 1)) === "_" + u }); return hit.length === 1 ? T[hit[0]] : null }
  function geoQ(q) { return jget("https://nominatim.openstreetmap.org/search?format=json&limit=3&countrycodes=us&q=" + encodeURIComponent(q)).then(function (r) { return r && r.length ? [+r[0].lat, +r[0].lon] : null }, function () { return null }) }
  // any football-sized field near the point: football pitches first, then soccer / multi-use pitches, then a stadium's own outline
  function fieldNear(loc, nm) {
    var a = "(around:1500," + loc[0] + "," + loc[1] + ")", low = String(nm || "").toLowerCase();
    return overpass("(way[leisure=pitch]" + a + ";way[leisure=stadium]" + a + ";relation[leisure=stadium]" + a + ";);out tags geom;").then(function (d) {
      var C = [];
      ((d && d.elements) || []).forEach(function (e) {
        var t = e.tags || {}, g = pitchGeo(e); if (!g.length && e.members) e.members.forEach(function (m) { if (m.geometry) g = g.concat(m.geometry.map(function (x) { return [x.lat, x.lon] })) }); if (g.length < 4) return;
        g = g.filter(function (p) { return p && isFinite(p[0]) && isFinite(p[1]) }); if (g.length < 4) return;
        var f = fieldFromPitch(g); if (!okField(f, loc)) return; var c = centroid(g), sp = String(t.sport || ""), nmTxt = String(t.name || "").toLowerCase();
        var score = distM(c, loc) + (t.leisure === "pitch" ? (/american_football/.test(sp) ? 0 : /soccer|multi|rugby/.test(sp) || !sp ? 250 : 600) : 400) - (low && nmTxt && (low.indexOf(nmTxt) >= 0 || nmTxt.indexOf(low.split(" ")[0]) >= 0) ? 500 : 0);
        C.push({ f: f, score: score });
      });
      C.sort(function (x, y) { return x.score - y.score }); return C[0] ? C[0].f : null;
    }, function () { return null });
  }
  function venueTX(name, e) {
    var q1 = e.a ? e.a.replace(/--/g, ",") : null, q2 = e.s + ", " + (e.c || "") + ", Texas", q3 = e.s + ", " + (e.c || "");
    return luShared(e).then(function (sh) {
      if (sh && sh.field) return { school: name, stadium: e.s, city: e.c, loc: sh.loc, field: sh.field, src: "txb", manual: true };
      return geoQ(q2).then(function (l) { return l || (q1 ? geoQ(q1) : null) }).then(function (l) { return l || geoQ(q3) }).then(function (l) { return l || geocodeSchool(name, null) }).then(function (loc) {
        if (!loc) return { school: name, stadium: e.s, city: e.c, src: "txb", field: null, why: "couldn't find the address on the map" };
        return fieldNear(loc, e.s).then(function (f) { return { school: name, stadium: e.s, city: e.c, loc: loc, field: f, src: "txb", why: f ? "" : "couldn't find the field on the map" } });
      });
    });
  }
  // a stadium typed on the schedule (neutral sites, playoff games): the Texas stadium list first, then the map
  function stKey(n) { return txKey(n).replace(/\b(stadium|field|complex|athletic|sports|the)\b/g, " ").replace(/\s+/g, " ").trim() }
  function venueStadium(name) {
    var slug = "_v_" + venSlug(name), cached = null; if (!venSlug(name)) return Promise.resolve(null);
    try { cached = JSON.parse(localStorage.getItem("solutions-venue-" + slug) || "null") } catch (e) {}
    if (cached && okField(cached.field)) return Promise.resolve(cached);
    return venLoad(slug).then(function (v) {
      if (v && okField(v.field)) return v;
      return txTable().then(function (T) {
        var k = stKey(name), hit = null; Object.keys(T).some(function (x) { var t = T[x]; if (t && t.s && stKey(t.s) === k) { hit = t; return true } return false });
        if (hit) return venueTX(name, hit).then(function (f) { f.school = name; return f });
        return geoQ(name + ", Texas").then(function (l) { return l || geoQ(name) }).then(function (loc) {
          if (!loc) return { school: name, stadium: name, src: "none", field: null, why: "couldn't find it on the map" };
          return fieldNear(loc, name).then(function (f) { return { school: name, stadium: name, loc: loc, field: f, src: "stadium", why: f ? "" : "couldn't find the field on the map" } });
        });
      }).then(function (f) { if (f && okField(f.field)) venSave(slug, f); return f });
    }).then(function (v) { if (v && okField(v.field)) try { localStorage.setItem("solutions-venue-" + slug, JSON.stringify(v)) } catch (e) {} return v }, function () { return null });
  }
  function venueFor(name) {
    var slug = venSlug(name); if (!slug) return Promise.resolve(null);
    var cached = null; try { cached = JSON.parse(localStorage.getItem("solutions-venue-" + slug) || "null") } catch (e) {}
    return txTable().then(function (T) {
      if (txFind(T, name)) return T; TXP = null; try { localStorage.removeItem("solutions-tx") } catch (x) {} return txTable(); // not in our saved copy: get the latest list once
    }).then(function (T) {
      var e = txFind(T, name);
      if (e) { if (cached && cached.src === "txb" && cached.stadium === e.s && okField(cached.field) && (cached.manual || !LU_FIX[e.s])) return cached; return venLoad(slug).then(function (v) { if (v && v.src === "txb" && v.stadium === e.s && okField(v.field) && (v.manual || !LU_FIX[e.s])) return v; return venueTX(name, e).then(function (f) { if (f && okField(f.field)) venSave(slug, f); return f }) }) }
      if (cached && okField(cached.field)) return cached;
      return venLoad(slug).then(function (v) {
      if (v && (v.field || v.src === "none")) return v;
      return homeLocation().then(function (near) { return findVenue(name, name === SCHOOL_NAME_H ? null : near) }).then(function (f) { if (f) { venSave(slug, f) } return f });
      });
    }).then(function (v) { if (v) { try { localStorage.setItem("solutions-venue-" + slug, JSON.stringify(v)) } catch (e) {} } return v }, function () { return null });
  }

  // ---------- line up a field by hand: tap both goal lines on the satellite picture; saved for everyone ----------
  var LU = { c: null, half: 160, pts: [], name: "", stadium: "", city: "", key: "" }, LU_FIX = {};
  function luSlug(e) { return "_f_" + txKey((e.s || "") + " " + (e.c || "")).replace(/ /g, "_") }
  function luShared(e) { return venLoad(luSlug(e)).then(function (v) { return v && okField(v.field) ? v : null }, function () { return null }) }
  function luURL() { var N = 1000, h = LU.half / Math.cos(LU.c[0] * Math.PI / 180) * 1, m = merc(LU.c[0], LU.c[1]); LU.bb = [m[0] - h, m[1] - h, m[0] + h, m[1] + h]; return "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=" + LU.bb.map(function (v) { return v.toFixed(2) }).join(",") + "&bboxSR=3857&imageSR=3857&size=" + N + "," + N + "&format=jpg&f=image" }
  function unmerc(x, y) { return [(2 * Math.atan(Math.exp(y / R_EARTH)) - Math.PI / 2) * 180 / Math.PI, x / R_EARTH * 180 / Math.PI] }
  function luPx2ll(px, py) { var b = LU.bb; return unmerc(b[0] + (b[2] - b[0]) * px / 1000, b[3] - (b[3] - b[1]) * py / 1000) }
  function luLl2px(ll) { var m = merc(ll[0], ll[1]), b = LU.bb; return [(m[0] - b[0]) / (b[2] - b[0]) * 1000, (b[3] - m[1]) / (b[3] - b[1]) * 1000] }
  function luDraw() {
    $("luImg").src = luURL(); var h = "";
    LU.pts.forEach(function (p, i) { var q = luLl2px(p); h += "<circle cx='" + q[0] + "' cy='" + q[1] + "' r='14' fill='none' stroke='#ffd400' stroke-width='5'/><text x='" + (q[0] + 18) + "' y='" + (q[1] - 12) + "' fill='#ffd400' font-size='34' font-weight='800' font-family='Arial' style='paint-order:stroke' stroke='#000' stroke-width='5'>" + (i ? "Goal line 2" : "Goal line 1") + "</text>" });
    if (LU.pts.length === 2) { var a = luLl2px(LU.pts[0]), b = luLl2px(LU.pts[1]); h += "<line x1='" + a[0] + "' y1='" + a[1] + "' x2='" + b[0] + "' y2='" + b[1] + "' stroke='#ffd400' stroke-width='4' stroke-dasharray='14 10'/>" }
    $("luSvg").innerHTML = h;
    var d = LU.pts.length === 2 ? distM(LU.pts[0], LU.pts[1]) : 0, ok = d >= 80 && d <= 105;
    $("luSave").disabled = !ok;
    $("luMsg").textContent = LU.pts.length < 2 ? (LU.pts.length ? "Now tap the other goal line." : "Tap the middle of one goal line.") : ok ? "Goal lines are " + Math.round(d / .9144) + " yards apart. Looks right — save it." : "Those are " + Math.round(d / .9144) + " yards apart; goal lines should be about 100. Zoom in and try again.";
  }
  function luOpen() {
    var e0 = gameEntry(); if (e0 && e0.ha === "N" && !e0.venue) { toast("Add the stadium for this game on the schedule first (Stadium box), then line it up"); return }
    var e = gameEntry(), away = e && e.ha === "A", who = away ? e.opp : SCHOOL_NAME_H, v = VEN.info || {};
    LU.name = (e && e.venue) || who; LU.stadium = v.stadium && v.src === "txb" ? v.stadium : ""; LU.city = v.city || ""; LU.pts = []; LU.half = 160;
    $("luTitle").textContent = "Line up the field: " + (LU.stadium || LU.name) + (LU.city ? ", " + LU.city : "");
    $("luModal").hidden = false; $("luMsg").textContent = "Finding the stadium…";
    var start = v.loc || (v.field ? [(v.field.g1[0] + v.field.g2[0]) / 2, (v.field.g1[1] + v.field.g2[1]) / 2] : null);
    (start ? Promise.resolve(start) : txTable().then(function (T) { var t = txFind(T, LU.name); return t ? geoQ(t.s + ", " + (t.c || "") + ", Texas").then(function (l) { return l || (t.a ? geoQ(t.a.replace(/--/g, ",")) : null) }) : null }).then(function (l) { return l || geocodeSchool(LU.name, null) }))
      .then(function (l) { LU.c = l || [31.0, -97.5]; if (!l) LU.half = 3000; luDraw(); if (!l) $("luMsg").textContent = "Couldn't find it on the map. Search the address above, then tap the goal lines." });
  }
  function luSave() {
    if (LU.pts.length !== 2) return; var f = { g1: LU.pts[0], g2: LU.pts[1] }, loc = [(f.g1[0] + f.g2[0]) / 2, (f.g1[1] + f.g2[1]) / 2];
    var rec = { school: LU.name, stadium: LU.stadium || LU.name, city: LU.city, loc: loc, field: f, src: LU.stadium ? "txb" : "manual", manual: true, at: Date.now() };
    var g = gameEntry(), slug = g && g.venue && LU.name === g.venue ? "_v_" + venSlug(g.venue) : venSlug(LU.name); venSave(slug, rec); try { localStorage.setItem("solutions-venue-" + slug, JSON.stringify(rec)) } catch (x) {}
    if (LU.stadium) venSave(luSlug({ s: LU.stadium, c: LU.city }), rec); // every school that plays there gets it too
    STADIUM = satStadium(f); VEN.info = rec; $("luModal").hidden = true; renderAll(); renderVenueNote(); toast("Field saved for " + (LU.stadium || LU.name));
  }
  function luWire() {
    var w = $("luWrap"), down = null, moved = false;
    var pt = function (ev) { var r = w.getBoundingClientRect(), t = ev.touches ? ev.touches[0] : ev; return [(t.clientX - r.left) / r.width * 1000, (t.clientY - r.top) / r.height * 1000] };
    w.addEventListener("pointerdown", function (ev) { down = pt(ev); moved = false; try { w.setPointerCapture(ev.pointerId) } catch (x) {} });
    w.addEventListener("pointermove", function (ev) { if (!down) return; var p = pt(ev); if (Math.abs(p[0] - down[0]) + Math.abs(p[1] - down[1]) > 12) { moved = true; $("luImg").style.transform = "translate(" + (p[0] - down[0]) / 10 + "%," + (p[1] - down[1]) / 10 + "%)" } });
    w.addEventListener("pointerup", function (ev) {
      if (!down) return; var p = pt(ev), d = down; down = null; $("luImg").style.transform = "";
      if (moved) { var a = luPx2ll(500 - (p[0] - d[0]), 500 - (p[1] - d[1])); LU.c = a; luDraw(); return }
      if (LU.pts.length >= 2) LU.pts = []; LU.pts.push(luPx2ll(p[0], p[1])); luDraw();
    });
    $("luIn").addEventListener("click", function () { LU.half = Math.max(70, LU.half / 1.5); luDraw() });
    $("luOut").addEventListener("click", function () { LU.half = Math.min(6000, LU.half * 1.5); luDraw() });
    $("luReset").addEventListener("click", function () { LU.pts = []; luDraw() });
    $("luClose").addEventListener("click", function () { $("luModal").hidden = true });
    $("luSave").addEventListener("click", luSave);
    var go = function () { var q = $("luFind").value.trim(); if (!q) return; $("luMsg").textContent = "Searching…"; geoQ(q + (/texas|\btx\b/i.test(q) ? "" : ", Texas")).then(function (l) { if (!l) { $("luMsg").textContent = "Couldn't find that. Try a street address."; return } LU.c = l; LU.half = 200; LU.pts = []; luDraw() }) };
    $("luGo").addEventListener("click", go); $("luFind").addEventListener("keydown", function (ev) { if (ev.key === "Enter") go() });
    $("luOpen").addEventListener("click", luOpen);
  }
  function gameEntry() { if (!WK.list) return null; return WK.list.filter(function (x) { return x.date === S.gameDate })[0] || null }
  function venueUpdate() {
    if (!ONLINE) return; // the game's real stadium always drives the live field (a saved photo only changes the Drives picture)
    var e = gameEntry(), home = !e || (e.ha !== "A" && e.ha !== "N"), who = home ? SCHOOL_NAME_H : e.opp, key = (e ? e.date : "") + "|" + who;
    if (e && e.ha === "N" && !e.venue) { if (VEN.key !== key) { VEN.key = key; VEN.info = { stadium: "Neutral site", src: "nostadium" }; STADIUM = drawnStadium(schoolColor()); renderAll(); renderVenueNote() } return }
    if (e && e.venue) key += "|" + e.venue;
    if (VEN.key === key) return; VEN.key = key;
    if (home && IS_HOME && !(e && e.venue)) { STADIUM = HOME_STADIUM; VEN.info = { stadium: "Home stadium (photo)" }; renderAll(); renderVenueNote(); return }
    STADIUM = IS_HOME && home ? HOME_STADIUM : drawnStadium(schoolColor()); VEN.info = { stadium: "Looking up " + who + "'s stadium…" }; renderVenueNote();
    var vw = e && e.venue ? e.venue : who; VEN.info = { stadium: "Looking up " + vw + "…" }; renderVenueNote();
    (e && e.venue ? venueStadium(e.venue) : venueFor(who)).then(function (v) {
      if (VEN.key !== key) return;
      if (v && v.field && !okField(v.field)) { v.field = null; v.why = "the map gave a bad spot for this field" }
      if (v && v.field) { STADIUM = satStadium(v.field); VEN.info = v } else VEN.info = v && v.src === "txb" ? v : { stadium: "Couldn't find " + (e && e.venue ? e.venue : who + "'s stadium") + " on the map. Showing the drawn field.", src: "none", why: "couldn't find the stadium" };
      renderAll(); renderVenueNote();
    });
  }
  function renderVenueNote() { var el = $("venueNote"); if (!el) return; var v = VEN.info; if (v && v.src === "nostadium") { el.textContent = "This game is at a neutral site. Type the stadium in the Stadium box on the schedule and the field will show it."; return } el.textContent = v ? (v.field ? "This game: " + (v.stadium || v.school) + (v.city ? ", " + v.city : "") + " (satellite view" + (v.manual ? ", lined up by hand" : "") + ")." : v.src === "txb" ? "This game: " + v.stadium + (v.city ? ", " + v.city : "") + " — " + (v.why || "field not lined up yet") + ". Tap “Line up this game's field”." : v.stadium || "") : ""; if (typeof renderHead === "function") try { renderHead() } catch (e) {} }
  setInterval(venueUpdate, 4000);
  function fieldMode() { try { return localStorage.getItem(FIELD_KEY) || "stadium" } catch (e) { return "stadium" } }
  function ourScore() {
    var td = S.snaps.filter(function (x) { return x.td }).length * 6;
    var tries = S.snaps.filter(function (x) { return x.kind === "try" && x.good }).reduce(function (t, x) { return t + (x.res === "PAT" ? 1 : 2) }, 0);
    return td + tries + (S.ourAdj || 0);
  }
  function renderScore() {
    var us = ourScore(), them = S.oppScore || 0;
    $("ptsUs").textContent = us; $("ptsThem").textContent = them;
    $("tmThem").textContent = S.opp || "Opponent";
    $("sbUs").classList.toggle("lead", us > them); $("sbThem").classList.toggle("lead", them > us);
    renderWP();
  }
  function scoreLog(side, pts, label) {
    (S.scoreLog = S.scoreLog || []).push({ side: side, pts: pts, label: label, qtr: S.cur.qtr, after: S.snaps.length });
    if (side === "them") S.oppScore = Math.max(0, (S.oppScore || 0) + pts); else S.ourAdj = (S.ourAdj || 0) + pts;
    save(); renderAll(); openScore(); toast((side === "them" ? (S.opp || "Opponent") : mascot()) + " " + (pts > 0 ? "+" : "") + pts + (label ? " (" + label + ")" : ""));
  }
  function openScore() {
    var mk = function (el, side, items) { el.innerHTML = ""; items.forEach(function (it) {
      var b = document.createElement("button"); b.className = "chip try-" + (it[0] > 0 ? "good" : "bad"); b.textContent = it[1];
      b.addEventListener("click", function () { scoreLog(side, it[0], it[2]) }); el.appendChild(b) }) };
    $("scThemLbl").textContent = (S.opp || "Opponent") + ": " + (S.oppScore || 0);
    mk($("scThem"), "them", [[7, "+7 TD & PAT", "TD + PAT"], [6, "+6 TD", "TD"], [8, "+8 TD & 2-pt", "TD + 2"], [3, "+3 FG", "FG"], [2, "+2 safety / 2-pt", "2"], [1, "+1 PAT", "PAT"], [-1, "−1 fix", "fix"]]);
    mk($("scUs"), "us", [[3, "+3 FG", "FG"], [2, "+2 safety", "Safety"], [6, "+6 def / ST TD", "Def/ST TD"], [1, "+1 PAT", "PAT"], [-1, "−1 fix", "fix"]]);
    $("scNote").textContent = mascot() + " " + ourScore() + " (offense TDs and tries are added automatically) · " + (S.opp || "Opponent") + " " + (S.oppScore || 0) + ".";
    $("scoreModal").hidden = false;
  }

  // ---------- drives / field view ----------
  function driveList() {
    var by = {}, order = [];
    S.snaps.forEach(function (x) { if (x.kind === "try") { if (by[x.series]) by[x.series].tries.push(x); return } if (!by[x.series]) { by[x.series] = { series: x.series, snaps: [], tries: [] }; order.push(x.series) } by[x.series].snaps.push(x) });
    return order.map(function (k, i) {
      var d = by[k], f = d.snaps[0], l = d.snaps[d.snaps.length - 1], start = toY(f.yl), end, result;
      if (l.gain == null) end = toY(l.yl);
      else if (l.res === "Penalty") end = toY(l.yl) + (l.pen ? (l.pen.side === "O" ? -l.pen.y : l.pen.y) : 0);
      else end = Math.min(100, toY(l.yl) + l.gain);
      var live = k === S.cur.series && !l.td;
      if (l.td) { result = "TD"; end = 100 }
      else if (l.res === "Interception" || l.res === "Fumble") result = "Turnover";
      else if (live) { result = "In progress"; end = toY(S.cur.yl) }
      else if (l.dn === 4 && l.res !== "Penalty" && !l.vic && l.gain != null && l.gain < l.dist) result = "Downs";
      else result = "Punt / end";
      var plays = d.snaps.filter(function (x) { return x.res !== "Penalty" && !x.vic }).length;
      var lastIdx = S.snaps.indexOf(l) + 1, nextIdx = by[order[i + 1]] ? S.snaps.indexOf(by[order[i + 1]].snaps[0]) : Infinity;
      var fg = (S.scoreLog || []).filter(function (e) { return e.side === "us" && e.label === "FG" && e.after >= lastIdx && e.after <= nextIdx })[0];
      if (fg && !l.td && result !== "Turnover") { result = "Field goal" }
      var pts = result === "Field goal" ? 3 : l.td ? 6 + d.tries.reduce(function (t, x) { return t + (x.good ? (x.res === "PAT" ? 1 : 2) : 0) }, 0) : 0;
      return { n: i + 1, series: k, qtr: f.qtr, start: start, end: Math.max(0, Math.min(100, end)), result: result, plays: plays, yds: Math.round(Math.max(0, Math.min(100, end)) - start), pts: pts, first: f, last: l, tries: d.tries };
    });
  }
  var DCOL = { "Field goal": "#e6b325", "TD": "#2fbf5b", "Turnover": "#e5403a", "Downs": "#f08a24", "Punt / end": "#9aa0a6", "In progress": "#4aa3ff" };
  var LIVE_KEY = "cardinals-booth-live-v1" + NS, liveLast = -1;
  function liveHidden() { try { return localStorage.getItem(LIVE_KEY) === "off" } catch (e) { return false } }
  function snapEnd(x) {
    var st = toY(x.yl);
    if (x.kind === "try") return st;
    if (x.td) return 100;
    if (x.res === "Penalty") return Math.max(1, Math.min(99, st + (x.pen ? (x.pen.side === "O" ? -x.pen.y : x.pen.y) : 0)));
    if (x.gain == null) return null;
    return Math.max(0, Math.min(100, st + x.gain));
  }
  function playColor(x) {
    if (x.res === "Penalty") return "#ffd400";
    if (x.res === "Sack") return "#f08a24";
    if (x.res === "Interception" || x.res === "Fumble") return "#e5403a";
    if (x.pt === "Run") return "#ff4d45";
    return "#4aa3ff";
  }
  function renderLive() {
    try { renderWpStrip(); renderQScore() } catch (e) {}
    var hidden = liveHidden(); $("liveWrap").hidden = hidden; $("liveToggle").textContent = hidden ? "Show field" : "Hide field";
    if (hidden) return;
    var C = STADIUM, T = C.top, B = C.bot, LR = goesRight((pendingSnap() || S.cur).qtr);
    var X = function (yd, row) { if (!LR && yd != null) yd = 100 - yd; var t = (row - T.y) / (B.y - T.y), xl = T.xl + t * (B.xl - T.xl), xr = T.xr + t * (B.xr - T.xr); return xl + (xr - xl) * yd / 100 };
    var vy0 = 92, vy1 = 384, W = C.w;
    var ps = pendingSnap(), ser = ps ? ps.series : S.cur.series;
    var cur = S.snaps.filter(function (x) { return x.series === ser && x.kind !== "try" });
    var faded = false;
    if (!cur.length && S.snaps.length) { // new drive: show the last drive faded
      var lastSer = S.snaps.filter(function (x) { return x.kind !== "try" }).map(function (x) { return x.series }).pop();
      if (lastSer != null) { cur = S.snaps.filter(function (x) { return x.series === lastSer && x.kind !== "try" }); faded = true }
    }
    var h = stadiumImg(C);
    h += "<rect x='0' y='" + vy0 + "' width='" + W + "' height='" + (vy1 - vy0) + "' fill='rgba(0,0,0,.14)'/>";
    // line of scrimmage + first down line (for the coming snap)
    var c = S.cur, losY = ps ? null : toY(c.yl);
    if (losY != null && !S.tryPending) {
      h += "<line x1='" + X(losY, vy0) + "' y1='" + vy0 + "' x2='" + X(losY, vy1) + "' y2='" + vy1 + "' stroke='#2f6bff' stroke-width='4' opacity='.95'/>";
      var fd = losY + c.dist;
      if (fd < 100) h += "<line x1='" + X(fd, vy0) + "' y1='" + vy0 + "' x2='" + X(fd, vy1) + "' y2='" + vy1 + "' stroke='#ffd400' stroke-width='4' opacity='.95'/>";
    }
    if (S.liveMode === "game") { liveGame(h, X, vy0, vy1, W); return }
    var top = vy0 + 20, bot = vy1 - 34, n = Math.max(cur.length + 1, 4), lane = Math.min(28, (bot - top) / n);
    var lastS = S.snaps[S.snaps.length - 1], newest = S.snaps.length + ":" + (lastS ? lastS.gain : "") + ":" + (lastS ? lastS.res : "");
    cur.forEach(function (x, i) {
      var yy = top + i * lane + lane / 2, st = toY(x.yl), en = snapEnd(x), col = playColor(x), x1 = X(st, yy), op = faded ? .45 : 1;
      var isNew = !faded && x === lastS && liveLast !== newest;
      if (en == null) { // waiting for spot
        h += "<line x1='" + x1 + "' y1='" + yy + "' x2='" + (x1 + 60) + "' y2='" + yy + "' stroke='#fff' stroke-width='4' stroke-dasharray='6 6' opacity='.9'/>";
        h += "<text x='" + (x1 + 68) + "' y='" + (yy + 5) + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='800' font-size='15' style='paint-order:stroke' stroke='rgba(0,0,0,.7)' stroke-width='3'>? spot the ball</text>";
        h += "<circle cx='" + x1 + "' cy='" + yy + "' r='6' fill='#fff'/>";
        return;
      }
      var x2 = X(en, yy), len = Math.abs(x2 - x1) + 1;
      var inc = x.res === "Incomplete", tag = x.res === "Penalty";
      if (inc) {
        var tx = X(Math.min(98, st + 8), yy);
        h += "<path class='" + (isNew ? "lv-new" : "") + "' style='--len:" + (Math.abs(tx - x1) + 30) + "' d='M" + x1 + " " + yy + " Q " + ((x1 + tx) / 2) + " " + (yy - 16) + " " + tx + " " + yy + "' fill='none' stroke='#4aa3ff' stroke-width='3' stroke-dasharray='5 4' opacity='" + op + "'/>";
        h += "<text class='" + (isNew ? "lv-pop" : "") + "' x='" + tx + "' y='" + (yy + 5) + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='900' font-size='15' text-anchor='middle' style='paint-order:stroke' stroke='#4aa3ff' stroke-width='3' opacity='" + op + "'>×</text>";
        x2 = tx;
      } else if (tag) {
        h += "<line x1='" + x1 + "' y1='" + yy + "' x2='" + x2 + "' y2='" + yy + "' stroke='#ffd400' stroke-width='3' stroke-dasharray='3 3' opacity='" + op + "'/>";
        h += "<path class='" + (isNew ? "lv-pop" : "") + "' d='M" + x2 + " " + (yy + 8) + " L" + x2 + " " + (yy - 10) + " L" + (x2 + 12) + " " + (yy - 6) + " L" + x2 + " " + (yy - 2) + "' fill='#ffd400' stroke='#5a4a00' stroke-width='1' opacity='" + op + "'/>";
      } else {
        h += "<line x1='" + x1 + "' y1='" + yy + "' x2='" + x2 + "' y2='" + yy + "' stroke='rgba(0,0,0,.45)' stroke-width='9' stroke-linecap='round' opacity='" + op + "'/>";
        h += "<line class='" + (isNew ? "lv-new" : "") + "' style='--len:" + len + "' x1='" + x1 + "' y1='" + yy + "' x2='" + x2 + "' y2='" + yy + "' stroke='" + col + "' stroke-width='6' stroke-linecap='round' opacity='" + op + "'/>";
        if (LR && x2 >= x1 + 4) h += "<path class='" + (isNew ? "lv-pop" : "") + "' d='M" + (x2 - 2) + " " + (yy - 8) + " L" + (x2 + 9) + " " + yy + " L" + (x2 - 2) + " " + (yy + 8) + " Z' fill='" + col + "' opacity='" + op + "'/>";
        else if (!LR && x2 <= x1 - 4) h += "<path class='" + (isNew ? "lv-pop" : "") + "' d='M" + (x2 + 2) + " " + (yy - 8) + " L" + (x2 - 9) + " " + yy + " L" + (x2 + 2) + " " + (yy + 8) + " Z' fill='" + col + "' opacity='" + op + "'/>";
        if (x.res === "Interception" || x.res === "Fumble") h += "<text x='" + (x2 + 4) + "' y='" + (yy + 5) + "' fill='#fff' font-weight='900' font-size='16' style='paint-order:stroke' stroke='#e5403a' stroke-width='3'>✕</text>";
      }
      h += "<circle cx='" + x1 + "' cy='" + yy + "' r='4.5' fill='#fff' opacity='" + op + "'/>";
      var g = x.res === "Penalty" ? (x.pen ? x.pen.n : "Penalty") : (x.call || x.res) + " " + (x.td ? "TD" : inc ? "inc" : (x.gain >= 0 ? "+" : "") + x.gain);
      var right = Math.max(x1, x2), anchorRight = right < W - 170;
      h += "<text class='" + (isNew ? "lv-pop" : "") + "' x='" + (anchorRight ? right + 14 : Math.min(x1, x2) - 8) + "' y='" + (yy + 4.5) + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='700' font-size='" + Math.max(10, Math.min(13.5, lane * .5)) + "' text-anchor='" + (anchorRight ? "start" : "end") + "' style='paint-order:stroke' stroke='rgba(0,0,0,.75)' stroke-width='3.5' opacity='" + op + "'>" + esc(g) + "</text>";
    });
    // ball at the current spot
    if (!ps) {
      var by = faded || !cur.length ? (vy0 + vy1) / 2 : Math.min(bot, top + cur.length * lane + lane / 2), bx = X(S.tryPending ? 97 : toY(c.yl), by);
      h += "<circle class='lv-pulse' cx='" + bx + "' cy='" + by + "' r='9' fill='none' stroke='#fff' stroke-width='2'/>";
      h += "<ellipse cx='" + bx + "' cy='" + by + "' rx='11' ry='7' fill='#7a3b12' stroke='#fff' stroke-width='2'/><line x1='" + (bx - 4) + "' y1='" + by + "' x2='" + (bx + 4) + "' y2='" + by + "' stroke='#fff' stroke-width='1.5'/>";
      var tagTxt = S.tryPending ? "Try" : ddText(c) + " · " + (c.hash || "M") + " hash";
      h += "<text x='" + bx + "' y='" + (by + 24 <= vy1 - 4 ? by + 24 : by - 14) + "' fill='#fff' font-family='Barlow Condensed, Arial Narrow, sans-serif' font-weight='800' font-size='15' text-anchor='middle' style='paint-order:stroke' stroke='rgba(0,0,0,.8)' stroke-width='4'>" + esc(tagTxt) + "</text>";
    }
    if (faded) h += "<text x='" + (W / 2) + "' y='" + (vy1 - 12) + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='700' font-size='14' text-anchor='middle' style='paint-order:stroke' stroke='rgba(0,0,0,.8)' stroke-width='4'>Last drive shown faded · new drive starts at " + esc(ballText(c.yl).toLowerCase()) + "</text>";
    var svg = $("liveSvg"); svg.setAttribute("viewBox", "0 " + vy0 + " " + W + " " + (vy1 - vy0)); svg.innerHTML = h;
    liveLast = newest;
    // summary
    var played = cur.filter(function (x) { return x.res !== "Penalty" && !x.vic && x.gain != null }), yds = cur.reduce(function (t, x) { var e = snapEnd(x); return e == null ? t : t + (e - toY(x.yl)) }, 0);
    var runs = played.filter(function (x) { return x.pt === "Run" }).length;
    var dn = driveList().length;
    $("liveSum").textContent = (faded ? "last drive · " : "drive " + Math.max(1, dn) + " · ") + played.length + (played.length === 1 ? " play" : " plays") + " · " + (yds >= 0 ? "+" : "") + Math.round(yds) + " yds · " + runs + " run / " + (played.length - runs) + " pass";
    drvLineSet(cur, faded);
  }
  // ---------- game-app style extras: drive line, game view, win chance scrubber, score by quarter, play-by-play ----------
  function sideTxt(y) { y = Math.round(y); return y === 50 ? "the 50" : y < 50 ? "own " + y : "opp " + (100 - y) }
  function drvLineSet(cur, faded) {
    var el = $("drvLine"); if (!el) return; if (!cur || !cur.length) { el.textContent = ""; return }
    var pl = cur.filter(function (x) { return x.res !== "Penalty" && !x.vic && x.gain != null }), ru = pl.filter(function (x) { return x.pt === "Run" }), pa = pl.filter(function (x) { return x.pt === "Pass" }), co = pa.filter(function (x) { return x.res === "Complete" });
    var sum = function (a) { return a.reduce(function (t, x) { return t + (x.gain || 0) }, 0) }, l = cur[cur.length - 1], d = driveList().filter(function (x) { return x.series === cur[0].series })[0];
    var res = d ? (d.result === "In progress" ? "" : d.result === "Punt / end" ? "Punt / end" : d.result) : "";
    el.textContent = (faded ? "Last drive: " : "") + "From " + sideTxt(toY(cur[0].yl)) + ": " + pl.length + (pl.length === 1 ? " play · " : " plays · ") + ru.length + " rush, " + sum(ru) + " yds · " + co.length + "/" + pa.length + " pass, " + sum(co) + " yds" + (res ? " · " + res : "") + (l.td ? " 🏈" : "");
  }
  function liveGame(h, X, vy0, vy1, W) {
    var D = driveList(), top = vy0 + 14, bot = vy1 - 14, n = Math.max(D.length, 6), lane = Math.min(26, (bot - top) / n);
    if (D.length > n) D = D.slice(-n);
    D.forEach(function (d, i) {
      var yy = top + i * lane + lane / 2, x1 = X(d.start, yy), x2 = X(Math.max(0, Math.min(100, d.end)), yy);
      var col = d.result === "TD" ? "#2ee6a6" : d.result === "Field goal" ? "#ffd400" : d.result === "Turnover" || d.result === "Downs" ? "#ff4d45" : d.result === "In progress" ? "#fff" : "#9aa7b6";
      var snaps = S.snaps.filter(function (x) { return x.series === d.series && x.kind !== "try" });
      h += "<line x1='" + x1 + "' y1='" + yy + "' x2='" + x2 + "' y2='" + yy + "' stroke='rgba(0,0,0,.5)' stroke-width='8' stroke-linecap='round'/><line x1='" + x1 + "' y1='" + yy + "' x2='" + x2 + "' y2='" + yy + "' stroke='" + col + "' stroke-width='4' stroke-linecap='round'/>";
      snaps.forEach(function (x) { var e = snapEnd(x); if (e != null) h += "<circle cx='" + X(Math.max(0, Math.min(100, e)), yy) + "' cy='" + yy + "' r='3.2' fill='#fff'/>" });
      h += "<circle cx='" + x1 + "' cy='" + yy + "' r='5' fill='" + col + "' stroke='#fff' stroke-width='1.5'/>";
      var lab = "D" + d.n + " · Q" + d.qtr + " · " + d.plays + " pl · " + d.result;
      h += "<text x='" + (Math.max(x1, x2) < W - 190 ? Math.max(x1, x2) + 12 : Math.min(x1, x2) - 8) + "' y='" + (yy + 4.5) + "' text-anchor='" + (Math.max(x1, x2) < W - 190 ? "start" : "end") + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='700' font-size='" + Math.min(14, lane * .62) + "' style='paint-order:stroke' stroke='rgba(0,0,0,.75)' stroke-width='3'>" + esc(lab) + "</text>";
    });
    if (!D.length) h += "<text x='" + (W / 2) + "' y='" + ((vy0 + vy1) / 2) + "' fill='#fff' text-anchor='middle' font-family='Barlow, Arial, sans-serif' font-weight='700' font-size='16'>No drives yet</text>";
    var svg = $("liveSvg"); svg.setAttribute("viewBox", "0 " + vy0 + " " + W + " " + (vy1 - vy0)); svg.innerHTML = h;
    var td = D.filter(function (d) { return d.result === "TD" }).length, fg = D.filter(function (d) { return d.result === "Field goal" }).length;
    $("liveSum").textContent = "whole game · " + driveList().length + " drives · " + td + " TD" + (fg ? " · " + fg + " FG" : "");
    $("drvLine").textContent = "";
  }
  var WPS = { pts: [], sel: null };
  function renderWpStrip() {
    var svg = $("wpsSvg"); if (!svg) return; var W = 600, H = 96;
    var ok = S && !S.example && S.snaps.length; $("wpStrip").hidden = !ok; if (!ok) return;
    var pts = [], lastW = .5; for (var i = 0; i <= S.snaps.length; i++) { var w; try { w = i === S.snaps.length ? wpAt(0, true).wp : (S.snaps[i] && S.snaps[i].kind === "try" ? null : wpAt(i).wp) } catch (e) { w = null } if (w == null || isNaN(w)) w = lastW; lastW = w; pts.push({ i: i, wp: w }) }
    WPS.pts = pts; var n = pts.length - 1 || 1, X = function (i) { return 8 + (W - 16) * i / n }, Y = function (w) { return 8 + (H - 16) * (1 - w) };
    var d = pts.map(function (p, k) { return (k ? "L" : "M") + X(p.i).toFixed(1) + " " + Y(p.wp).toFixed(1) }).join(" ");
    var qs = ""; S.snaps.forEach(function (x, k) { var pv = S.snaps[k - 1]; if (pv && pv.qtr !== x.qtr) qs += "<line x1='" + X(k) + "' y1='4' x2='" + X(k) + "' y2='" + (H - 4) + "' stroke='rgba(255,255,255,.15)'/><text x='" + (X(k) + 3) + "' y='14' fill='#6b7a8c' font-size='10' font-family='Arial'>Q" + x.qtr + "</text>" });
    var sel = WPS.sel == null ? pts.length - 1 : Math.min(WPS.sel, pts.length - 1), sp = pts[sel];
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("preserveAspectRatio", "none");
    svg.innerHTML = "<line x1='0' y1='" + Y(.5) + "' x2='" + W + "' y2='" + Y(.5) + "' stroke='rgba(255,255,255,.25)' stroke-dasharray='4 4'/>" + qs +
      "<path d='" + d + " L" + X(n) + " " + Y(.5) + " L" + X(0) + " " + Y(.5) + " Z' fill='var(--red, #e5403a)' opacity='.18'/><path d='" + d + "' fill='none' stroke='#e8edf2' stroke-width='2' vector-effect='non-scaling-stroke'/>" +
      "<line x1='" + X(sp.i) + "' y1='0' x2='" + X(sp.i) + "' y2='" + H + "' stroke='#fff' stroke-width='1.5' vector-effect='non-scaling-stroke'/><circle cx='" + X(sp.i) + "' cy='" + Y(sp.wp) + "' r='4' fill='#fff'/>";
    var pct = Math.round(sp.wp * 100), us = (ACC && ACC.profile && ACC.profile.name) || "Us", them = S.opp || "Opponent";
    if (sel === pts.length - 1 && WPS.sel == null) $("wpsRead").textContent = "Now: " + us + " " + pct + "% · " + them + " " + (100 - pct) + "% · drag to go back";
    else { var x = S.snaps[sp.i - 1]; $("wpsRead").textContent = (x ? "After #" + x.n + " (Q" + x.qtr + " " + ddText(x) + ", " + ((x.form ? x.form + " " : "") + (x.call || x.res || "")).trim() + (x.gain != null && x.res !== "Penalty" && !x.vic ? " " + (x.gain >= 0 ? "+" : "") + x.gain : "") + (x.td ? " TD" : "") + ")" : "Kickoff") + ": " + us + " " + pct + "%" }
  }
  function wpsWire() {
    var svg = $("wpsSvg"); if (!svg) return; var on = false;
    var at = function (e) { var r = svg.getBoundingClientRect(), t = Math.max(0, Math.min(1, ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) / r.width)), n = (WPS.pts.length - 1) || 1; WPS.sel = Math.round(t * n); if (WPS.sel >= WPS.pts.length - 1) WPS.sel = null; renderWpStrip() };
    svg.addEventListener("pointerdown", function (e) { on = true; try { svg.setPointerCapture(e.pointerId) } catch (x) {} at(e) });
    svg.addEventListener("pointermove", function (e) { if (on) at(e) });
    var end = function () { on = false }; svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    svg.addEventListener("dblclick", function () { WPS.sel = null; renderWpStrip() });
    var setL = function (m) { S.liveMode = m; save(); $("lvDrive").setAttribute("aria-pressed", m !== "game"); $("lvGame").setAttribute("aria-pressed", m === "game"); renderLive() };
    $("lvDrive").addEventListener("click", function () { setL("drive") }); $("lvGame").addEventListener("click", function () { setL("game") });
    $("lvDrive").setAttribute("aria-pressed", S.liveMode !== "game"); $("lvGame").setAttribute("aria-pressed", S.liveMode === "game");
    var setF = function (f) { S.logView = f; save(); renderLog() };
    $("lgFeed").addEventListener("click", function () { setF("feed") }); $("lgTable").addEventListener("click", function () { setF("table") });
  }
  function qScoreHTML() {
    if (!S || S.example) return ""; var Q = [1, 2, 3, 4], us = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, th = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    S.snaps.forEach(function (x) { var q = Math.min(5, x.qtr || 1); if (x.td) us[q] += 6; if (x.kind === "try" && x.good) us[q] += x.res === "PAT" ? 1 : 2 });
    (S.scoreLog || []).forEach(function (e) { var q = Math.min(5, e.qtr || 1); if (e.side === "them") th[q] += e.pts; else us[q] += e.pts });
    var ot = us[5] || th[5] || S.cur.qtr >= 5; if (ot) Q.push(5);
    var cq = S.cur.qtr || 1, cell = function (o, q) { return "<td>" + (q > cq ? "" : o[q]) + "</td>" }, tot = function (o) { return Q.reduce(function (t, q) { return t + o[q] }, 0) };
    var un = (ACC && ACC.profile && ACC.profile.name) || "Us";
    return "<table><tr><th>Team</th>" + Q.map(function (q) { return "<th>" + (q === 5 ? "OT" : "Q" + q) + "</th>" }).join("") + "<th>T</th></tr>" +
      "<tr><td>" + esc(un) + "</td>" + Q.map(function (q) { return cell(us, q) }).join("") + "<td class='tot'>" + tot(us) + "</td></tr>" +
      "<tr><td>" + esc(S.opp || "Opponent") + "</td>" + Q.map(function (q) { return cell(th, q) }).join("") + "<td class='tot'>" + tot(th) + "</td></tr></table>";
  }
  function renderQScore() { var h = qScoreHTML(); ["qScore", "qScoreR"].forEach(function (id) { var el = $(id); if (el) { el.innerHTML = h; el.hidden = !h || !S.snaps.length && !(S.scoreLog || []).length } }) }
  function renderFeed() {
    var el = $("logFeed"); if (!el) return; var feed = S.logView !== "table";
    $("lgFeed").setAttribute("aria-pressed", feed); $("lgTable").setAttribute("aria-pressed", !feed); el.hidden = !feed; $("logList").hidden = feed;
    if (!feed) return;
    var h = "", lastSer = null;
    S.snaps.map(function (x, i) { return [x, i] }).reverse().forEach(function (p) {
      var x = p[0], i = p[1];
      if (x.series !== lastSer) { lastSer = x.series; h += "<div class='dh'>Series " + x.series + "</div>" }
      var y = toY(x.yl), isT = x.kind === "try", typ = x.pt === "Run" ? "run" : x.pt === "Pass" ? "pass" : "";
      var badges = (!isT && y >= 80 ? "<span class='bd bd-rz'>RZ</span>" : "") + (x.td ? "<span class='bd bd-td'>TD</span>" : "") + (x.res === "Interception" || x.res === "Fumble" ? "<span class='bd bd-to'>TURNOVER</span>" : "") + (!isT && !x.td && x.gain != null && x.res !== "Penalty" && !x.vic && x.gain >= x.dist ? "<span class='bd bd-1d'>1ST</span>" : "");
      var sit = isT ? "Try after TD" : (ddText(x) + " @ " + (y >= 50 ? "OPP " + (100 - Math.round(y)) : "OWN " + Math.round(y))) + (x.hash ? " · " + x.hash + " hash" : "");
      var call = ((x.form ? x.form + " " : "") + (x.call || "") + (x.motion ? " · " + x.motion : "") + (x.rpo ? " + " + x.rpo : "")).trim();
      var out = x.res === "Penalty" ? (x.pen ? x.pen.n : "Penalty") : isT ? (x.res + (x.good ? " good" : " no good")) : (x.res || "") + (x.res === "Incomplete" || x.res === "Interception" ? "" : x.gain != null ? " " + (x.gain >= 0 ? "+" : "") + x.gain : " · spot pending") + (playerText(x) ? " · " + playerText(x) : "");
      var look = [x.shell, x.front, x.cov ? covName(x.cov) : "", x.blitz && x.blitz !== "No" ? "blitz " + x.blitz : ""].filter(Boolean).join(" · ");
      h += "<div class='it " + typ + "' data-i='" + i + "'><div><div class='sit'>" + esc(sit) + badges + "</div><div class='tt'>" + esc(call || out) + "</div><div class='sub'>" + esc(call ? out : "") + (look ? " · vs " + esc(look) : "") + (x.mulligan ? " · ↻" : "") + (x.callType === "freeze" ? " · ❄ freeze" : "") + (x.vic ? " · not in stats" : "") + (function () { var v = showEpa() ? epa(x) : null; return v == null ? "" : " <span class='epa-tag " + (v >= 0 ? "up" : "dn") + "'>" + epaTxt(v) + " EPA</span>" })() + "</div></div><div class='rt'>Q" + (x.qtr || "") + " · #" + x.n + "<br>" + (hasClip(x.id) ? "<button class='clipbtn' data-i='" + i + "' aria-label='Watch play'>▶</button>" : "") + "</div></div>";
    });
    el.innerHTML = "<div class='pbp'>" + (h || "<p class='note'>No snaps logged yet.</p>") + "</div>";
    el.querySelectorAll(".it").forEach(function (d) { d.addEventListener("click", function (e) { if (e.target.closest(".clipbtn")) { openClip(+d.dataset.i); return } openEdit(+d.dataset.i) }) });
  }
  // which way we drive on the field picture: teams switch ends after Q1 and Q3
  function goesRight(q) { var d = S.dir || {}, q1 = d.q1 !== "L", q3 = d.q3 ? d.q3 !== "L" : q1; return q === 1 || q === 5 ? q1 : q === 2 ? !q1 : q === 3 ? q3 : !q3 }
  function arrowR(x, y, s, col, extra) { return "<path d='M" + (x - 1) + " " + (y - s) + " L" + (x + s + 2) + " " + y + " L" + (x - 1) + " " + (y + s) + " Z' fill='" + col + "'" + (extra || "") + "/>" }
  function arrowL(x, y, s, col, extra) { return "<path d='M" + (x + 1) + " " + (y - s) + " L" + (x - s - 2) + " " + y + " L" + (x + 1) + " " + (y + s) + " Z' fill='" + col + "'" + (extra || "") + "/>" }
  function renderStadium(D, svg) {
    var C = STADIUM, W = C.w, H = C.h, T = C.top, B = C.bot;
    var X = function (yd, row) { var t = (row - T.y) / (B.y - T.y), xl = T.xl + t * (B.xl - T.xl), xr = T.xr + t * (B.xr - T.xr); return xl + (xr - xl) * yd / 100 };
    var h = stadiumImg(C);
    h += "<rect x='0' y='0' width='" + W + "' height='" + H + "' fill='rgba(0,0,0,.18)'/>";
    var top = T.y + 26, bot = B.y - 26, n = Math.max(D.length, 1), lane = Math.min(34, (bot - top) / n);
    if (!D.length) h += "<text x='" + (W / 2) + "' y='" + (H / 2 + 60) + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='700' font-size='20' text-anchor='middle' style='paint-order:stroke' stroke='rgba(0,0,0,.7)' stroke-width='4'>Drives show here as you chart</text>";
    D.forEach(function (d, i) {
      var R = goesRight(d.qtr), yy = top + i * lane + lane / 2, x1 = X(R ? d.start : 100 - d.start, yy), x2 = X(R ? d.end : 100 - d.end, yy), col = DCOL[d.result] || "#9aa0a6";
      var lo = Math.min(x1, x2), w = Math.max(4, Math.abs(x2 - x1)), th = Math.max(6, Math.min(12, lane * .38));
      h += "<rect x='" + (lo - 2) + "' y='" + (yy - th / 2 - 2) + "' width='" + (w + 4) + "' height='" + (th + 4) + "' rx='" + (th / 2 + 2) + "' fill='rgba(0,0,0,.45)'/>";
      h += "<rect x='" + lo + "' y='" + (yy - th / 2) + "' width='" + w + "' height='" + th + "' rx='" + (th / 2) + "' fill='" + col + "'/>";
      h += "<circle cx='" + x1 + "' cy='" + yy + "' r='" + (th / 2 + 2) + "' fill='#fff' stroke='" + col + "' stroke-width='3'/>";
      if (R && x2 >= x1) h += arrowR(x2, yy, th, col, " stroke='rgba(0,0,0,.45)' stroke-width='1.5'"); else if (!R && x2 <= x1) h += arrowL(x2, yy, th, col, " stroke='rgba(0,0,0,.45)' stroke-width='1.5'");
      var label = "D" + d.n + " · " + d.result + (d.pts ? " (" + d.pts + ")" : "") + " · " + (d.yds >= 0 ? "+" : "") + d.yds;
      var room = W - (x2 + th + 10), anchor = room > 170 ? "start" : "end", lx = anchor === "start" ? x2 + th + 8 : lo - 8;
      if (anchor === "end" && lo - 8 < 200) { anchor = "middle"; lx = lo + w / 2 }
      if (!R) { anchor = x2 - th - 10 > 190 ? "end" : "start"; lx = anchor === "end" ? x2 - th - 8 : Math.max(x1, x2) + 12 }
      h += "<text x='" + lx + "' y='" + (yy + 4.5 - (anchor === "middle" ? th : 0)) + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='700' font-size='" + Math.max(10, Math.min(14, lane * .45)) + "' text-anchor='" + anchor + "' style='paint-order:stroke' stroke='rgba(0,0,0,.75)' stroke-width='3.5'>" + esc(label) + "</text>";
    });
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.innerHTML = h;
    $("fieldBg").style.backgroundImage = "none";
  }
  function renderDrives() {
    var D = driveList(), svg = $("fieldSvg"), drawnBg = null;
    try { drawnBg = localStorage.getItem(PHOTO_KEY) } catch (e) {}
    if (fieldMode() === "stadium" && !drawnBg && !window.STADIUM_PHOTO) { renderStadium(D, svg); renderDriveTable(D); return }
    var W = 1000, FX = 80, FW = 840, lane = 34, top = 44, H = Math.max(260, top + D.length * lane + 30);
    var X = function (y) { return FX + FW * y / 100 };
    var h = "<defs><pattern id='stripes' width='" + (FW / 10) + "' height='" + H + "' patternUnits='userSpaceOnUse' x='" + FX + "'><rect width='" + (FW / 20) + "' height='" + H + "' fill='rgba(255,255,255,0.035)'/></pattern>" +
      "<linearGradient id='turf' x1='0' x2='0' y1='0' y2='1'><stop offset='0' stop-color='#1d5b2c' stop-opacity='.86'/><stop offset='1' stop-color='#123d1d' stop-opacity='.92'/></linearGradient></defs>";
    h += "<rect x='0' y='0' width='" + W + "' height='" + H + "' fill='url(#turf)'/>";
    h += "<rect x='" + FX + "' y='0' width='" + FW + "' height='" + H + "' fill='url(#stripes)'/>";
    h += "<rect x='0' y='0' width='" + FX + "' height='" + H + "' fill='" + schoolColor() + "' fill-opacity='.85'/><rect x='" + (FX + FW) + "' y='0' width='" + (W - FX - FW) + "' height='" + H + "' fill='rgba(40,44,52,.85)'/>";
    var lgSrc = $("logoImg") && $("logoImg").getAttribute("src");
    if (lgSrc) { h += "<image href='" + lgSrc + "' x='" + (X(50) - 70) + "' y='" + (H / 2 - 70) + "' width='140' height='140' opacity='.22' preserveAspectRatio='xMidYMid meet'/>"; if (H >= 300) { h += "<image href='" + lgSrc + "' x='" + (FX / 2 - 28) + "' y='12' width='56' height='56' preserveAspectRatio='xMidYMid meet'/><image href='" + lgSrc + "' x='" + (FX / 2 - 28) + "' y='" + (H - 68) + "' width='56' height='56' preserveAspectRatio='xMidYMid meet'/>" } }
    h += "<text x='" + (FX / 2) + "' y='" + (H / 2) + "' fill='#fff' font-family='Barlow Condensed, Arial Narrow, sans-serif' font-weight='800' font-size='22' letter-spacing='4' text-anchor='middle' transform='rotate(-90 " + (FX / 2) + " " + (H / 2) + ")'>" + esc(mascot().toUpperCase()) + "</text>";
    h += "<text x='" + (FX + FW + (W - FX - FW) / 2) + "' y='" + (H / 2) + "' fill='#fff' font-family='Barlow Condensed, Arial Narrow, sans-serif' font-weight='800' font-size='20' letter-spacing='3' text-anchor='middle' transform='rotate(90 " + (FX + FW + (W - FX - FW) / 2) + " " + (H / 2) + ")'>" + esc((S.opp || "OPPONENT").toUpperCase()) + "</text>";
    for (var y = 0; y <= 100; y += 5) {
      var x = X(y), major = y % 10 === 0;
      h += "<line x1='" + x + "' y1='0' x2='" + x + "' y2='" + H + "' stroke='rgba(255,255,255," + (major ? (y === 50 ? .75 : .45) : .18) + ")' stroke-width='" + (y === 0 || y === 100 ? 3 : major ? 1.6 : 1) + "'/>";
      if (major && y > 0 && y < 100) { var lab = y <= 50 ? y : 100 - y;
        h += "<text x='" + x + "' y='30' fill='rgba(255,255,255,.9)' font-family='Barlow Condensed, Arial Narrow, sans-serif' font-weight='700' font-size='20' text-anchor='middle'>" + lab + "</text>";
        h += "<text x='" + x + "' y='" + (H - 10) + "' fill='rgba(255,255,255,.55)' font-family='Barlow Condensed, Arial Narrow, sans-serif' font-weight='700' font-size='16' text-anchor='middle'>" + lab + "</text>" }
    }
    if (!D.length) h += "<text x='" + (W / 2) + "' y='" + (H / 2 + 8) + "' fill='rgba(255,255,255,.85)' font-family='Barlow, Arial, sans-serif' font-size='20' text-anchor='middle'>Drives show here as you chart</text>";
    D.forEach(function (d, i) {
      var R = goesRight(d.qtr), yy = top + i * lane + lane / 2, x1 = X(R ? d.start : 100 - d.start), x2 = X(R ? d.end : 100 - d.end), col = DCOL[d.result] || "#9aa0a6";
      var lo = Math.min(x1, x2), w = Math.max(4, Math.abs(x2 - x1));
      h += "<rect x='" + lo + "' y='" + (yy - 7) + "' width='" + w + "' height='14' rx='7' fill='" + col + "' opacity='.95'/>";
      h += "<circle cx='" + x1 + "' cy='" + yy + "' r='6' fill='#fff' stroke='" + col + "' stroke-width='3'/>";
      if (R && x2 >= x1) h += arrowR(x2, yy, 9, col); else if (!R && x2 <= x1) h += arrowL(x2, yy, 9, col);
      var label = "D" + d.n + " · Q" + (d.qtr === 5 ? "OT" : d.qtr) + " · " + d.plays + (d.plays === 1 ? " play, " : " plays, ") + (d.yds >= 0 ? "+" : "") + d.yds + " · " + d.result + (d.pts ? " (" + d.pts + ")" : "");
      var lx = x2 + 16 > FX + FW - 260 ? lo - 8 : x2 + 16, anchor = x2 + 16 > FX + FW - 260 ? "end" : "start";
      if (!R) { anchor = x2 - 16 > FX + 260 ? "end" : "start"; lx = anchor === "end" ? x2 - 16 : Math.max(x1, x2) + 12 }
      else if (anchor === "end" && lo - 8 < FX + 230) { lx = lo + w / 2; anchor = "middle"; yy -= 12 }
      h += "<text x='" + lx + "' y='" + (yy + 5) + "' fill='#fff' font-family='Barlow, Arial, sans-serif' font-weight='600' font-size='14' text-anchor='" + anchor + "' style='paint-order:stroke' stroke='rgba(0,0,0,.55)' stroke-width='3'>" + esc(label) + "</text>";
    });
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.innerHTML = h;
    renderDriveTable(D);
    var ph = null; try { ph = localStorage.getItem(PHOTO_KEY) } catch (e) {}
    $("fieldBg").style.backgroundImage = ph ? "url(" + ph + ")" : (window.STADIUM_PHOTO ? "url(" + window.STADIUM_PHOTO + ")" : "none");
  }
  function renderDriveTable(D) {
    // table + summary
    var done = D.filter(function (d) { return d.result !== "In progress" }), tds = D.filter(function (d) { return d.result === "TD" }).length;
    var avgStart = D.length ? Math.round(D.reduce(function (t, d) { return t + d.start }, 0) / D.length) : 0;
    var pts = D.reduce(function (t, d) { return t + d.pts }, 0);
    $("drvSum").textContent = D.length ? D.length + " drives · " + tds + " TD · avg start " + ballText(toYL(avgStart)).toLowerCase() + (done.length ? " · " + (pts / done.length).toFixed(1) + " pts per drive" : "") : "";
    var t = "<tr><th>Drive</th><th>Qtr</th><th>Start</th><th>End</th><th>Plays</th><th>Yards</th><th>Time</th><th>Result</th><th>Points</th></tr>";
    var TPd = topNow();
    D.forEach(function (d) { t += "<tr><td>D" + d.n + "</td><td>" + (d.qtr === 5 ? "OT" : "Q" + d.qtr) + "</td><td>" + ballText(toYL(d.start)) + "</td><td>" + (d.end >= 100 ? "End zone" : ballText(toYL(Math.max(1, d.end)))) + "</td><td>" + d.plays + "</td><td>" + d.yds + "</td><td>" + fmtClock(TPd.bySer[d.series] || 0) + "</td><td><span class='tag' style='background:" + DCOL[d.result] + ";color:" + (/TD|Field goal|Punt|progress/.test(d.result) ? "#0b0b0b" : "#fff") + "'>" + d.result + "</span></td><td>" + d.pts + "</td></tr>" });
    $("tDrives").innerHTML = D.length ? t : "<tr><td>No drives yet.</td></tr>";
  }
  function loadStadium(file) {
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var sc = Math.min(1, 1600 / img.width), c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        var url = c.toDataURL("image/jpeg", .8);
        try { localStorage.setItem(PHOTO_KEY, url); localStorage.setItem(FIELD_KEY, "drawn"); toast("Stadium photo saved on this device") } catch (e) { window.STADIUM_PHOTO = url; toast("Photo shown for now (too large to save on this device)") }
        renderDrives();
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }

  // ---------- upload this week's call sheet (Google Sheets → Download → .xlsx) ----------
  function csUnzip(buf) {
    var u = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder(), e = u.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) return Promise.reject(new Error("zip"));
    var n = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true), out = {}, jobs = [];
    for (var i = 0; i < n; i++) {
      var meth = dv.getUint16(off + 10, true), csz = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true);
      var name = td.decode(u.subarray(off + 46, off + 46 + nl)); off += 46 + nl + xl + cl;
      if (!/^xl\/(sharedStrings|styles|workbook|worksheets\/sheet\d+|_rels\/workbook)\.xml(\.rels)?$/.test(name) && !/^xl\/_rels\//.test(name)) continue;
      (function (name, meth, csz, lo) {
        var ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), data = u.slice(ds, ds + csz);
        var p = meth === 0 ? Promise.resolve(data) : new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer().then(function (b) { return new Uint8Array(b) });
        jobs.push(p.then(function (d) { out[name] = td.decode(d) }));
      })(name, meth, csz, lo);
    }
    return Promise.all(jobs).then(function () { return out });
  }
  function csRGB(el) { if (!el) return null; var r = el.getAttribute("rgb"); if (r) return r.slice(-6).toUpperCase(); var t = el.getAttribute("theme"); if (t != null) return t === "1" || t === "0" ? (t === "1" ? "000000" : "FFFFFF") : null; var ix = el.getAttribute("indexed"); if (ix === "8") return "000000"; if (ix === "9" || ix === "64") return "FFFFFF"; if (ix === "10") return "FF0000"; if (ix === "12") return "0000FF"; return null }
  function csKind(hex) { // font color → run / pass / screen
    if (!hex) return "scr"; var r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    if (r > 140 && r > g * 1.6 && r > b * 1.6) return "run";
    if (b > 120 && b > r * 1.4 && b > g * 1.1) return "pass";
    return "scr";
  }
  function csGrid(z) {
    var P = new DOMParser(), X = function (k) { return z[k] ? P.parseFromString(z[k], "application/xml") : null }, tag = function (d, t) { return d ? Array.prototype.slice.call(d.getElementsByTagName(t)) : [] };
    var ss = tag(X("xl/sharedStrings.xml"), "si").map(function (si) { return tag(si, "t").map(function (t) { return t.textContent }).join("") });
    var st = X("xl/styles.xml"), fonts = tag(st && st.getElementsByTagName("fonts")[0], "font").map(function (f) { return { c: csRGB(f.getElementsByTagName("color")[0]), b: !!f.getElementsByTagName("b")[0] } });
    var fills = tag(st && st.getElementsByTagName("fills")[0], "fill").map(function (f) { var p = f.getElementsByTagName("patternFill")[0]; if (!p || p.getAttribute("patternType") === "none" || !p.getAttribute("patternType")) return null; return csRGB(p.getElementsByTagName("fgColor")[0]) });
    var xfs = tag(st && st.getElementsByTagName("cellXfs")[0], "xf").map(function (x) { return { f: +(x.getAttribute("fontId") || 0), l: +(x.getAttribute("fillId") || 0) } });
    var sheets = Object.keys(z).filter(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(k) }).sort(function (a, b) { return parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]) });
    if (!sheets.length) return null;
    var sh = X(sheets[0]), cells = {}, col = function (ref) { var m = /^([A-Z]+)(\d+)/.exec(ref), n = 0; for (var i = 0; i < m[1].length; i++) n = n * 26 + m[1].charCodeAt(i) - 64; return [n - 1, +m[2] - 1] };
    tag(sh, "c").forEach(function (c) {
      var rc = col(c.getAttribute("r")), t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0], val = "";
      if (t === "s" && v) val = ss[+v.textContent] || ""; else if (t === "inlineStr") val = tag(c, "t").map(function (x) { return x.textContent }).join(""); else if (v) val = v.textContent;
      var x = xfs[+(c.getAttribute("s") || 0)] || { f: 0, l: 0 }, fo = fonts[x.f] || {}, fi = fills[x.l] || null;
      cells[rc[1] + "," + rc[0]] = { v: String(val).replace(/\s+/g, " ").trim(), fc: fo.c, bold: fo.b, fill: fi && fi !== "FFFFFF" ? fi : null, r: rc[1], c: rc[0] };
    });
    var merges = tag(sh, "mergeCell").map(function (m) { var p = m.getAttribute("ref").split(":"), a = col(p[0]), b = col(p[1] || p[0]); return { r0: a[1], c0: a[0], r1: b[1], c1: b[0] } });
    merges.forEach(function (m) { var top = cells[m.r0 + "," + m.c0]; if (!top) return; for (var r = m.r0; r <= m.r1; r++) for (var c = m.c0; c <= m.c1; c++) if (r !== m.r0 || c !== m.c0) cells[r + "," + c] = { v: "", fill: top.fill, part: true, r: r, c: c } });
    return { cells: cells, merges: merges };
  }
  function csExpand(t) { // trailing "(DIP / TRIG)" applies to every play in the cell, not just the last one
    var m = String(t).match(/^(.*?\S)((?:\s*\([^)]*\))+)\s*$/); if (!m || m[1].indexOf(" / ") < 0) return expandCall(t);
    var tail = m[2].trim(), seen = {}; return expandCall(m[1]).map(function (p) { return { t: p.t + " " + tail, g: p.g } }).filter(function (p) { if (seen[p.t]) return false; seen[p.t] = 1; return true });
  }
  var CS_SIT = [[/2\s*P(T|OINT)/, "2PT"], [/GOAL ?LINE|5 ?& ?IN|TIGHT ZONE/, "TZ"], [/SCORE ?ZONE/, "SZ"], [/RED ?ZONE/, "RZ"], [/BACKED|COMING OUT/, "CO"], [/4TH/, "4TH"], [/OFF SCHED|2ND/, "2L"], [/^LONG|3RD.*(LONG|11|7)/, "3L7"], [/^MEDIUM|3RD.*(MED|4-6)/, "3M"], [/^SHORT|3RD.*(SHORT|1-3)/, "3S"]];
  var CS_OTHER = /2 ?MIN|4 ?MIN|MAN BEAT|CLOUD|BRACKET|PALMS|BLITZ|DROP 8|COV 3|END OF|ATTACK|2 PLAY SERIES|TEMPO|SERIES|BEATERS/;
  var CS_SKIP = /^(NOTES?|FAST|FEARLESS|PHYSICAL|3RD DOWN|\d+ PERSONNEL|PERSONNEL)$|BULLDOGS|\d{1,2}-\d{1,2}-\d{2}/;
  function csParse(G) {
    var C = G.cells, keys = Object.keys(C), maxR = 0, maxC = 0; keys.forEach(function (k) { var x = C[k]; if (x.r > maxR) maxR = x.r; if (x.c > maxC) maxC = x.c });
    var isHead = function (x) { return x && x.fill && !x.part && x.v };
    var span = function (x) { var m = G.merges.filter(function (m) { return m.r0 === x.r && m.c0 === x.c })[0]; return m ? [m.c0, m.c1] : [x.c, x.c] };
    var boxes = [], skipped = 0;
    keys.map(function (k) { return C[k] }).filter(isHead).sort(function (a, b) { return a.r - b.r || a.c - b.c }).forEach(function (h) {
      var name = h.v.toUpperCase(); if (CS_SKIP.test(name)) return;
      var sp = span(h), plays = [];
      for (var r = h.r + 1; r <= maxR; r++) {
        var stop = false, rowCells = [];
        for (var c = sp[0]; c <= sp[1]; c++) { var x = C[r + "," + c]; if (x && x.fill && (isHead(x) || x.part) && !(x.part && x.fill === h.fill && false)) { stop = true; break } if (x && x.v && !x.part) rowCells.push(x) }
        if (stop) break;
        rowCells.forEach(function (x) { plays.push(x) });
      }
      var sit = null; CS_SIT.some(function (p) { if (p[0].test(name)) { sit = p[1]; return true } });
      var other = !sit && CS_OTHER.test(name);
      var box = { name: name, kind: sit || other ? "sit" : "form", plays: [] };
      if (sit) box.key = sit; else if (other) box.key = ""; else box.form = name;
      plays.forEach(function (x) {
        var t = x.v.toUpperCase(), d = null, m = t.match(/^(\d+(?:\s*-\s*\d+)?\+?)\s*:\s*(.*)$/); if (m) { d = m[1].replace(/\s/g, ""); t = m[2] } if (!t) return;
        var k = csKind(x.fc), col = k === "run" ? "run" : k === "pass" ? "pass" : "scr";
        csExpand(t).forEach(function (p) { var pl = { t: p.t, g: p.g, c: col, rp: k }; if (d) pl.d = d; box.plays.push(pl) });
      });
      if (box.plays.length) { plays.forEach(function (x) { x.bi = boxes.length }); boxes.push(box) } else skipped++;
    });
    var grid = { cells: [] }, mr = 0, mc = 0;
    keys.map(function (k) { return C[k] }).forEach(function (x) {
      if (x.part || (!x.v && !x.fill)) return; var sp = G.merges.filter(function (m) { return m.r0 === x.r && m.c0 === x.c })[0];
      var o = { r: x.r, c: x.c, rs: sp ? sp.r1 - sp.r0 + 1 : 1, cs: sp ? sp.c1 - sp.c0 + 1 : 1, v: x.v };
      if (x.fill) o.f = x.fill; if (x.fc) o.fc = x.fc; if (isHead(x)) o.h = 1; else if (x.v) { o.k = csKind(x.fc); if (x.bi != null) o.b = x.bi }
      if (x.r + o.rs > mr) mr = x.r + o.rs; if (x.c + o.cs > mc) mc = x.c + o.cs; grid.cells.push(o);
    });
    grid.rows = mr; grid.cols = mc;
    // a "LONG" box covers 3rd & 11+ too
    boxes.filter(function (b) { return b.key === "3L7" }).forEach(function (b) { boxes.push({ name: b.name + " (11+)", kind: "sit", key: "3L11", plays: JSON.parse(JSON.stringify(b.plays)) }) });
    return { boxes: boxes, empty: skipped, grid: grid };
  }
  var csPending = null;
  function csShow(res, fname) {
    var bx = res.boxes, F = bx.filter(function (b) { return b.kind === "form" }), Sx = bx.filter(function (b) { return b.kind === "sit" }), n = 0, cnt = { run: 0, pass: 0, scr: 0 };
    bx.forEach(function (b) { b.plays.forEach(function (p) { n++; cnt[p.rp]++ }) });
    var whenName = function (k) { var w = CE_WHEN.filter(function (x) { return x[0] === k })[0]; return w && k ? w[1] : "Always listed" };
    var li = function (b) { return "<li><b>" + esc(b.name) + "</b>" + (b.kind === "sit" ? " <small>· " + esc(whenName(b.key)) + "</small>" : "") + " — " + b.plays.slice(0, 6).map(function (p) { return "<span class='cs-" + p.c + "' style='padding:1px 5px;border-radius:4px'>" + esc((p.d ? p.d + ": " : "") + p.t) + "</span>" }).join(" ") + (b.plays.length > 6 ? " +" + (b.plays.length - 6) + " more" : "") + "</li>" };
    $("csPrev").innerHTML = "<p><b>" + esc(fname) + "</b>: " + F.length + " formation boxes, " + Sx.length + " situation boxes, " + n + " plays (" + cnt.run + " run, " + cnt.pass + " pass, " + cnt.scr + " screens)." + (res.empty ? " " + res.empty + " empty boxes skipped." : "") + "</p>" +
      (F.length ? "<h4>Formations</h4><ul>" + F.map(li).join("") + "</ul>" : "") + (Sx.length ? "<h4>Situations</h4><ul>" + Sx.map(li).join("") + "</ul>" : "") +
      "<p class='note'>Saving replaces the call sheet for " + esc(S.opp || "this game") + ". You can fix anything below in the editor, or go back to the last sheet.</p>";
    $("csBox").hidden = false;
  }
  function csSaveWeek() { if (ONLINE && S && S.gameDate && !S.example && S.sheetWeek === S.gameDate && Array.isArray(S.sheet)) wkPut("/weeks/" + S.gameDate + "/callsheet", { sheet: S.sheet, grid: S.sheetGrid || null, at: Date.now() }).catch(function () {}) }
  function wkCallSheet() {
    if (!ONLINE || !S || !S.gameDate || S.example) return;
    wkGet("/weeks/" + S.gameDate + "/callsheet").then(function (d) {
      if (!d || !Array.isArray(d.sheet) || !d.sheet.length) return;
      d.sheet.forEach(function (b) { if (!Array.isArray(b.plays)) b.plays = b.plays ? Object.keys(b.plays).map(function (k) { return b.plays[k] }) : [] });
      if (S.sheetWeek === S.gameDate && JSON.stringify(S.sheet) === JSON.stringify(d.sheet) && JSON.stringify(S.sheetGrid || null) === JSON.stringify(d.grid || null)) return;
      if (S.sheetWeek !== S.gameDate && Array.isArray(S.sheet)) S.sheetPrev = S.sheet;
      S.sheet = d.sheet; S.sheetGrid = d.grid || null; S.sheetVer = SHEET_VER; S.sheetWeek = S.gameDate; ceSave();
    }, function () {});
  }
  function csWire() {
    var fi = $("csFile"); if (!fi) return;
    $("csUp").addEventListener("click", function () { fi.value = ""; fi.click() });
    fi.addEventListener("change", function () {
      var f = fi.files[0]; if (!f) return;
      if (!/\.xlsx$/i.test(f.name)) { toast("Use the Excel download: in Google Sheets, File → Download → Microsoft Excel (.xlsx)"); return }
      if (typeof DecompressionStream === "undefined") { toast("This browser can't read Excel files. Update Safari/Chrome and try again."); return }
      f.arrayBuffer().then(csUnzip).then(function (z) { var G = csGrid(z); if (!G) throw new Error("sheet"); var r = csParse(G); if (!r.boxes.length) { toast("Couldn't find any boxes with plays in " + f.name); return } csPending = r; csShow(r, f.name) })
        .catch(function () { toast("Couldn't read " + f.name + ". Download it again from Google Sheets as .xlsx.") });
    });
    $("csCancel").addEventListener("click", function () { csPending = null; $("csBox").hidden = true });
    $("csSave").addEventListener("click", function () {
      if (!csPending) return; S.sheetPrev = Array.isArray(S.sheet) && S.sheet.length ? S.sheet : null; S.sheetPrevGrid = S.sheetGrid || null;
      S.sheet = csPending.boxes; S.sheetGrid = csPending.grid; S.sheetVer = SHEET_VER; S.sheetWeek = S.gameDate; csPending = null; $("csBox").hidden = true; ceSel = 0;
      ceSave("Call sheet loaded for " + (S.opp || "this game")); csSaveWeek(); csPrevBtn();
    });
    $("csBack").addEventListener("click", function () {
      if (!S.sheetPrev) return; var cur = S.sheet, cg = S.sheetGrid; S.sheet = S.sheetPrev; S.sheetGrid = S.sheetPrevGrid || null; S.sheetPrev = cur; S.sheetPrevGrid = cg; ceSel = 0; ceSave("Switched back to the previous call sheet"); csSaveWeek(); csPrevBtn();
    });
    csPrevBtn();
  }
  function csPrevBtn() { var b = $("csBack"); if (b) b.hidden = !(S && S.sheetPrev) }
  // ---------- call sheet editor ----------
  var CE_COLORS = [["run", "Run (red)"], ["pass", "Pass (blue)"], ["scr", "Screen (black)"], ["w", "White"], ["g", "Gray"], ["y", "Yellow"], ["o", "Orange"], ["gn", "Green"]];
  var CE_WHEN = [["", "Always listed"], ["3L11", "3rd & 11+"], ["3L7", "3rd & 7-10"], ["3M", "3rd & 4-6"], ["3S", "3rd & 1-3"], ["3FD", "3rd & 4-9 (4-down zone)"], ["2L", "2nd & 8+"], ["RZ", "Red zone (opp 25-16)"], ["SZ", "Score zone (opp 15-6)"], ["CO", "Coming out (own 1-10)"], ["TZ", "Tight zone (inside the 6)"], ["2PT", "2-point try"], ["4TH", "4th down"]];
  var ceSel = 0, ceDelArm = null;
  var FORM_WORDS = !IS_HOME ? [] : ["SLOT TRIG", "SLOT DIP", "HEAVY AGGIE", "GOLD", "RED", "BLUE", "GRAY", "TEXAS", "PRO", "EMPTY", "SLOT", "BONE", "CREW", "BOSTON", "AGGIE"];
  function expandCall(text) {
    var t = String(text || "").toUpperCase().replace(/\s+/g, " ").trim(); if (!t) return [];
    var orig = [], prot = [];
    t = t.replace(/\([^)]*\)/g, function (m) { orig.push(m); prot.push(m.replace(/\*/g, "/")); return "\u0001" + String.fromCharCode(65 + prot.length - 1) + "\u0002" });
    var un = function (x) { return x.replace(/\u0001([A-Z])\u0002/g, function (_, c) { return prot[c.charCodeAt(0) - 65] }).replace(/\s+/g, " ").trim() };
    var alts = t.split(/\s\/\s/).map(function (a) { a = a.trim(); var m = a.match(/^\u0001([A-Z])\u0002$/); return m ? orig[m[1].charCodeAt(0) - 65].slice(1, -1) : a });
    var m = alts[0].match(/^(.*\s|)(\d+\*\d+|\d+)\s+(.*)$/), out = [];
    alts.forEach(function (a, i) {
      if (i > 0 && m && !/\d/.test(a) && a.split(" ").length <= 2) a = m[1] + m[2] + " " + a;
      var con = a.replace(/([#\w]+)\*([#\w]+)/g, function (_, x, y) { return /^\d+$/.test(x) && /^\d+$/.test(y) ? "" : x + "/" + y }).replace(/\b\d+\b/g, "").replace(/\u0001[A-Z]\u0002/g, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
      FORM_WORDS.some(function (f) { if (con.indexOf(f + " ") === 0) { con = con.slice(f.length + 1); return true } });
      var outs = [a], re = /([#\w]+)\*([#\w]+)/g, mm;
      while ((mm = re.exec(a))) { var whole = mm[0], x = mm[1], y = mm[2]; outs = [].concat.apply([], outs.map(function (o) { return [o.replace(whole, x), o.replace(whole, y)] })) }
      outs.forEach(function (o) { var tt = un(o); out.push({ t: tt, g: con || tt }) });
    });
    var seen = {}; return out.filter(function (x) { if (seen[x.t]) return false; seen[x.t] = 1; return true });
  }
  function ownSheet() { if (!Array.isArray(S.sheet) || !S.sheet.length) S.sheet = JSON.parse(JSON.stringify(DEFAULT_SHEET)); refreshSheet(); return S.sheet }
  var ceBusy = false;
  function ceSave(msg) { if (ceBusy) return; ceBusy = true; try { save(); refreshSheet(); buildChips(); renderAll(); renderCE() } finally { ceBusy = false } if (msg) toast(msg); clearTimeout(ceSave.t); ceSave.t = setTimeout(csSaveWeek, 1500) }
  function optList(arr, v) { return arr.map(function (o) { return "<option value='" + o[0] + "'" + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>" }).join("") }
  function renderCE() {
    refreshSheet(); var sh = SHEET; if (ceSel >= sh.length) ceSel = 0;
    $("ceSec").innerHTML = sh.map(function (sec, i) { return "<option value='" + i + "'" + (i === ceSel ? " selected" : "") + ">" + esc(sec.name) + " (" + sec.plays.length + ")" + (sec.kind === "sit" ? " · situation" : "") + "</option>" }).join("");
    var sec = sh[ceSel]; if (!sec) return;
    $("ceSecName").value = sec.name; $("ceSecForm").value = sec.form || ""; $("ceSecWhen").innerHTML = optList(CE_WHEN, sec.key || "");
    $("ceSecFormL").hidden = sec.kind !== "form"; $("ceSecWhenL").hidden = sec.kind !== "sit";
    $("ceSecDel").textContent = ceDelArm === "sec" ? "Tap again to delete " + sec.name : "Delete box";
    $("ceNewC").innerHTML = optList(CE_COLORS, "w");
    var is4 = sec.key === "4TH";
    var h = "<tr><th></th><th>Play</th><th>Color</th><th>Concept (adds up in the report)</th>" + (is4 ? "<th>Distance</th>" : "") + "<th></th></tr>";
    sec.plays.forEach(function (pl, i) {
      h += "<tr><td style='white-space:nowrap'><button class='mv' data-mv='" + i + ":-1' aria-label='Move up'>↑</button> <button class='mv' data-mv='" + i + ":1' aria-label='Move down'>↓</button></td>" +
        "<td><input type='text' data-f='t' data-i='" + i + "' value='" + esc(pl.t) + "' aria-label='Play name'></td>" +
        "<td style='white-space:nowrap'><span class='swatch cs-" + pl.c + "'></span> <select data-f='c' data-i='" + i + "' aria-label='Color'>" + optList(CE_COLORS, pl.c) + "</select></td>" +
        "<td><input type='text' data-f='g' data-i='" + i + "' value='" + esc(pl.g || "") + "' aria-label='Concept'></td>" +
        (is4 ? "<td><input type='text' data-f='d' data-i='" + i + "' value='" + esc(pl.d || "") + "' style='width:70px' aria-label='Distance'></td>" : "") +
        "<td><button class='del' data-rm='" + i + "'>" + (ceDelArm === i ? "Tap again" : "Remove") + "</button></td></tr>";
    });
    $("cePlays").innerHTML = sec.plays.length ? h : "<tr><td>No plays in this box yet. Add one below.</td></tr>";
    var total = sh.reduce(function (t, x) { return t + x.plays.length }, 0);
    $("ceState").textContent = (Array.isArray(S.sheet) && S.sheet.length ? "edited · " : "built-in · ") + sh.length + " boxes, " + total + " plays";
    document.querySelectorAll("#cePlays [data-f]").forEach(function (el) { el.addEventListener("change", function () {
      var sh2 = ownSheet(), pl = sh2[ceSel].plays[+el.dataset.i], f = el.dataset.f, v = el.value.trim();
      if (!pl) return;
      var before = JSON.stringify(pl);
      if (f === "t") { v = v.toUpperCase(); if (!v) return; pl.t = v } else if (f === "g") pl.g = v.toUpperCase() || pl.t; else if (f === "d") { if (v) pl.d = v; else delete pl.d } else pl.c = v;
      if (JSON.stringify(pl) === before) return;
      ceDelArm = null; setTimeout(function () { ceSave("Saved") }, 0);
    }) });
    document.querySelectorAll("#cePlays .mv").forEach(function (b) { b.addEventListener("click", function () {
      var a = b.dataset.mv.split(":"), i = +a[0], d = +a[1], arr = ownSheet()[ceSel].plays, j = i + d; if (j < 0 || j >= arr.length) return;
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp; ceDelArm = null; ceSave();
    }) });
    document.querySelectorAll("#cePlays [data-rm]").forEach(function (b) { b.addEventListener("click", function () {
      var i = +b.dataset.rm; if (ceDelArm !== i) { ceDelArm = i; renderCE(); return }
      var name = ownSheet()[ceSel].plays[i].t; ownSheet()[ceSel].plays.splice(i, 1); ceDelArm = null; ceSave("Removed " + name);
    }) });
  }
  function cePreview() { var x = expandCall($("ceNew").value); $("cePreview").textContent = x.length ? "Adds " + x.length + ": " + x.map(function (p) { return p.t }).join(" · ") : "" }

  // ---------- header / setup ----------
  function renderHead() {
    var c = S.cur;
    var ge = typeof gameEntry === "function" ? gameEntry() : null, away = ge && ge.ha === "A";
    var vi = typeof VEN !== "undefined" && VEN ? VEN.info : null;
    $("oppLabel").textContent = (away ? "at " : "vs ") + S.opp + (vi && vi.src === "txb" && vi.stadium ? " · " + vi.stadium + (vi.city ? ", " + vi.city : "") : "");
    var lb = $("luHead"); if (!lb) { lb = document.createElement("button"); lb.id = "luHead"; lb.type = "button"; lb.className = "luhead"; lb.addEventListener("click", luOpen); $("oppLabel").insertAdjacentElement("afterend", lb) }
    lb.hidden = !vi || !(vi.src === "txb" || vi.src === "none" || vi.field); lb.textContent = vi && vi.field ? "wrong field? tap to line it up" : vi && vi.why ? vi.why + " · tap to line it up" : "tap to line up the field"; lb.style.color = vi && vi.field ? "#9aa7b6" : "#ffd400";
    $("pQtr").textContent = c.qtr === 5 ? "OT" : "Q" + c.qtr;
    $("pSer").textContent = "S" + c.series;
    var ps = pendingSnap();
    $("pDD").textContent = ps ? "Spot the ball" : (S.tryPending ? "Try" : ddText(c)); $("pDD").classList.toggle("wait", !!ps || !!S.tryPending);
    $("pBall").textContent = ballText(c.yl) + " · " + c.hash;
    $("p4th").textContent = "4th: " + fourthNum(c.yl);
    $("oDn").value = c.dn; $("oDist").value = c.dist; $("oYl").value = c.yl; $("oQtr").value = c.qtr; $("oHash").value = c.hash;
    $("exampleBanner").hidden = !S.example;
  }
  function renderSetup() {
    $("lRoster").value = rosterText();
    $("sOpp").value = S.opp; $("sPre").value = S.pre || ""; $("sStart").value = S.start; if ($("sType")) $("sType").value = gtype(); $("sMode").value = S.dmode === "full" ? "full" : "fast";
    ["form", "run", "pass", "rpo", "motion", "front", "cov", "blitz"].forEach(function (k) { $("l" + k[0].toUpperCase() + k.slice(1)).value = list(k) });
  }
  function renderAll() { gtApply(); refreshSheet(); renderHead(); renderClock(); renderWP(); renderScore(); renderChips(); renderReport(); renderLog(); renderDrives(); renderLive(); finalApply(); practiceApply() }

  function csv() {
    var cols = ["PLAY #", "ODK", "QTR", "SERIES", "DN", "DIST", "YARD LN", "PLAY TYPE", "RESULT", "GN/LS", "HASH", "O FORMATION", "MOTION", "RUN FAMILY", "PASS FAMILY", "RPO", "FRONT", "BLITZ", "COVERAGE", "MFC/MFO/0", "BOX", "TARGET", "BALL CARRIER", "QB", "TEAM"];
    var rows = [cols.join(",")];
    S.snaps.forEach(function (s) {
      // Hudl downs are 1-4: the first play of a drive (P&10, kept as 0 here) goes out as 1st down; tries go out as Hudl's Extra Pt. / 2 Pt. with Good / No Good
      var tr = s.kind === "try", two = tr && s.res !== "PAT";
      var r = [s.n, "O", s.qtr, s.series, tr ? "" : (s.dn || 1), tr ? "" : s.dist, s.yl, tr ? (two ? "2 Pt." : "Extra Pt.") : s.pt, tr ? (s.good ? "Good" : "No Good") : s.res + (s.td ? ", TD" : ""), s.res === "Penalty" || tr ? "" : s.gain, s.hash, s.form || "", s.motion || "",
        (s.callType === "run" || (s.callType === "sheet" && s.pt === "Run")) ? s.call : "", (s.callType === "pass" || (s.callType === "sheet" && s.pt !== "Run")) ? s.call : "", s.rpo || (s.callType === "rpo" ? s.call : ""), s.front || "", s.blitz === "No" ? "" : s.blitz, s.cov || "", ({ "1-HIGH": "MFC", "2-HIGH": "MFO", "ZERO": "0" })[s.shell] || "", s.box || "", s.target || "", s.carrier || "", s.qb || "", S.opp];
      rows.push(r.map(function (v) { v = String(v == null ? "" : v); return /[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v }).join(","));
    });
    return rows.join("\n");
  }

  // ---------- example ----------
  function exampleState() {
    var st = fresh(); st.example = true;
    var seq = [
      ["DOUBLES", "INSIDE ZONE", "run", "4-3 OVER", "3", "No", "Rush", 6], ["TRIPS", "MESH", "pass", "4-3 OVER", "3", "No", "Complete", 9],
      ["TRIPS", "BUBBLE", "rpo", "4-3 UNDER", "1", "MIKE A-GAP", "Rush", 2], ["DOUBLES", "POWER", "run", "4-3 OVER", "3", "No", "Rush", 12],
      ["ACE", "OUTSIDE ZONE", "run", "4-3 OVER", "3", "MIKE A-GAP", "Rush", -2], ["TRIPS", "STICK", "pass", "4-3 UNDER", "1", "FIRE ZONE", "Complete", 7],
      ["DOUBLES", "INSIDE ZONE", "run", "4-3 OVER", "3", "No", "Rush", 4], ["EMPTY", "SMASH", "pass", "4-3 OVER", "4", "No", "Incomplete", 0],
      ["DOUBLES", "COUNTER", "run", "4-3 OVER", "3", "No", "Rush", 5], ["TRIPS", "GLANCE", "rpo", "4-3 UNDER", "1", "FIRE ZONE", "Complete", 16],
      ["DOUBLES", "INSIDE ZONE", "run", "4-3 OVER", "3", "No", "Rush", 8], ["ACE", "POWER", "run", "BEAR", "0", "MIKE A-GAP", "Rush", 1],
      ["TRIPS", "SCREEN", "pass", "4-3 UNDER", "1", "FIRE ZONE", "Complete", 11], ["DOUBLES", "INSIDE ZONE", "run", "4-3 OVER", "3", "No", "Rush", 3]
    ];
    S = st;
    var MAP = {};
    seq.forEach(function (q, i) { var m = MAP[q[1]]; q[1] = m ? m[i % m.length] : q[1]; q[2] = "sheet" });
    seq.forEach(function (q, i) {
      if (i === 7) S.cur.qtr = 2;
      pick = { form: q[0], call: q[1], callType: q[2], front: q[3], cov: q[4], blitz: q[5], res: q[6], td: false };
      var g = q[7], c = S.cur;
      var s = { n: S.snaps.length + 1, qtr: c.qtr, series: c.series, dn: c.dn, dist: c.dist, yl: c.yl, hash: c.hash, form: q[0], call: q[1], callType: q[2], front: q[3], cov: q[4], blitz: q[5], res: q[6], td: false, gain: g, prev: JSON.parse(JSON.stringify(c)) };
      s.shell = ({ "0": "ZERO", "1": "1-HIGH", "3": "1-HIGH", "4": "2-HIGH" })[s.cov] || null; s.box = s.res === "Rush" ? (i % 3 ? "6" : "7") : (i % 2 ? "6" : "5");
      if (S.dmode !== "full") { s.front = null; s.cov = null; s.blitz = s.blitz === "No" ? "No" : "Yes" }
      s.pt = playType(s); s.qb = "2";
      if (s.res === "Rush") s.carrier = ["22", "22", "2", "33"][i % 4];
      if (s.pt === "Pass") { s.target = ["10", "14", "18"][i % 3]; if (s.res === "Complete") s.carrier = s.target }
      S.snaps.push(s); advance(s);
    });
    pick = { form: null, call: null, callType: null, front: null, cov: null, blitz: "No", res: null, td: false };
    return S;
  }

  // ---------- wiring ----------
  document.querySelectorAll("nav button").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll("nav button").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false") });
      if (b.dataset.tab === "games") loadGames();
      if (b.dataset.tab === "setup") { renderCE(); fillWp() }
      ["home", "chart", "report", "log", "drives", "games", "setup"].forEach(function (t) { $("v-" + t).hidden = t !== b.dataset.tab });
      if (b.dataset.tab === "home") loadHome();
      document.body.classList.toggle("onhome", b.dataset.tab === "home");
      var hereLbl = document.querySelector("#solnav .snb-here b"); if (hereLbl) hereLbl.textContent = b.dataset.tab === "setup" ? (b.dataset.area === "week" ? "This week" : "Settings") : b.textContent.trim();
      if (b.dataset.tab === "setup") { document.body.dataset.area = b.dataset.area || "settings"; areaHead() } else delete document.body.dataset.area;
      if (b.dataset.tab === "drives" || b.dataset.tab === "log") $("t-report").setAttribute("aria-selected", "true");
      if (hereLbl && (b.dataset.tab === "drives" || b.dataset.tab === "log")) hereLbl.textContent = "OC Report";
      if (b.dataset.tab === "setup") renderSetup();
      window.scrollTo(0, 0);
    });
  });
  $("csSearch").addEventListener("input", renderSheet);
  $("penCancel").addEventListener("click", function () { $("penModal").hidden = true; renderChips() });
  $("penAccept").addEventListener("click", function () { if (penSel) logPen(penSel) });
  function eopGain() { var n = parseInt($("penPlayYds").value, 10); if (!n || n < 1 || n > 50) return null; return toY(spotYL($("penEopSide").value, n)) - toY(S.cur.yl) }
  function eopPreview() { if (!penSel) return; var g = eopGain(); $("penEopGain").textContent = g == null ? "" : (g >= 0 ? "Play gained " + g : "Play lost " + (-g));
    if (g == null) return; var p = Object.assign({}, penSel); p.play = g; $("penPreview").innerHTML = penSummary(p) + "<div class='note'>Showing end-of-play enforcement.</div>" }
  $("penEop").addEventListener("click", function () { if (!penSel) return; var g = eopGain(); if (g == null) { $("penEopGain").textContent = "Enter the yard line (1-50) first"; return } var p = Object.assign({}, penSel); p.play = g; logPen(p) });
  $("penPlayYds").addEventListener("input", eopPreview);
  $("penEopSide").addEventListener("change", eopPreview);
  $("penDecline").addEventListener("click", function () { if (!penSel) return; pick.declined = penSel.n + (penSel.side === "O" ? " on us" : " on them"); $("penModal").hidden = true; renderChips(); toast("Declined. Now tap the play's result and yards.") });
  $("pcGo").addEventListener("click", function () { var side = $("pcSide").value; pickPen({ k: "custom", n: "Penalty", side: side, y: Math.abs(parseInt($("pcYds").value, 10) || 0), afd: $("pcAfd").checked, lod: $("pcLod").checked }) });
  $("sMode").addEventListener("change", function () { S.dmode = $("sMode").value; save(); renderAll(); toast(S.dmode === "full" ? "Full defense tags on" : "Fast defense tags on") });
  gsWire(); wpsWire(); luWire(); htWire(); gpWire(); gmWire(); setTimeout(ncLoadSeason, 3000); setInterval(ncLoadSeason, 60000); ncSetupWire();
  if (!IS_HOME) { // other schools get generic examples, never Melissa's play names or opponents
    [["ceNew", "e.g. 2*3 ZONE  or  4*5 POWER / COUNTER"], ["cbName", "e.g. TRIPS or RED ZONE 20-10"], ["csSearch", "Or find any play: zone, power, mesh…"]].forEach(function (x) { var el = $(x[0]); if (el) el.placeholder = x[1] });
    document.querySelectorAll('input[placeholder="e.g. Anna"]').forEach(function (el) { el.placeholder = "e.g. Rival High" });
    document.querySelectorAll('input[placeholder="e.g. Cardinals"]').forEach(function (el) { el.placeholder = "e.g. Panthers" });
    $("fvStadium").textContent = "Home stadium (photo)";
  }
  $("fastLog").checked = S.fast !== false;
  // auto-advance: after a tap sets the play or result, scroll to the next input
  $("autoAdv").checked = S.autoAdv !== false;
  $("autoAdv").addEventListener("change", function () { S.autoAdv = $("autoAdv").checked; save(); toast("Auto-advance " + (S.autoAdv ? "on" : "off")) });
  (function () {
    var before = null, chart = $("v-chart");
    var go = function (el) { if (el && !el.hidden && el.offsetParent) el.scrollIntoView({ behavior: "smooth", block: "center" }) };
    chart.addEventListener("click", function () { before = { call: pick.call, form: pick.form, res: pick.res, snaps: S.snaps.length } }, true);
    chart.addEventListener("click", function (e) {
      if (S.autoAdv === false || !before) return; var b = before; before = null;
      if (e.target.closest("#spotSvg, .spotpanel, .nc-h, [data-noadv]")) return;
      setTimeout(function () {
        if (S.snaps.length !== b.snaps || pendingSnap()) return; // it logged: the spot jump already happens
        if (pick.res && pick.res !== b.res) { if (!$("rowPlayer").hidden) go($("rowPlayer")); return }
        if (pick.call && (pick.call !== b.call || pick.form !== b.form) && !pick.res) go($("cRes"));
      }, 30);
    });
  })();
  $("fastLog").addEventListener("change", function () { S.fast = $("fastLog").checked; save() });
  $("logBtn").addEventListener("click", logSnap);
  $("frzBtn").addEventListener("click", freeze); $("gsFrz").addEventListener("click", freeze);
  $("vicBtn").addEventListener("click", victory);
  $("plPrev").addEventListener("click", function () { plGo(PL.pos - 1) }); $("plNext").addEventListener("click", function () { plGo(PL.pos + 1) });
  $("plClose").addEventListener("click", closePl); $("plAdd").addEventListener("click", reelToggle);
  $("plVid").addEventListener("ended", function () { if ($("plAuto").checked && PL.pos < PL.ids.length - 1) plGo(PL.pos + 1) });
  $("plSpeed").addEventListener("change", function () { $("plVid").playbackRate = +this.value || 1 });
  $("plTA").addEventListener("click", function () { trimEdit(PL.ids[PL.pos], "a", $("plVid")) }); $("plTB").addEventListener("click", function () { trimEdit(PL.ids[PL.pos], "b", $("plVid")) }); $("plTF").addEventListener("click", function () { trimEdit(PL.ids[PL.pos], "full", $("plVid")) });
  var clipId = function () { var s = S.snaps[clipIdx]; return s && s.id };
  $("clipTA").addEventListener("click", function () { trimEdit(clipId(), "a", $("clipVid")) }); $("clipTB").addEventListener("click", function () { trimEdit(clipId(), "b", $("clipVid")) }); $("clipTF").addEventListener("click", function () { trimEdit(clipId(), "full", $("clipVid")) });
  $("plLoop").addEventListener("change", function () { $("plVid").loop = this.checked });
  $("plNoteIn").addEventListener("input", function () {
    var ta = this, id = ta.dataset.id; if (!id) return; clearTimeout(ta._t);
    ta._t = setTimeout(function () { if (!S.clipNotes || typeof S.clipNotes !== "object") S.clipNotes = {}; var v = ta.value.trim(); if (v) S.clipNotes[id] = v.slice(0, 400); else delete S.clipNotes[id]; save(); plList(); var rr = reels().filter(function (r) { return r.share && r.ids.indexOf(id) >= 0 }); rr.forEach(function (r) { reelPublish(r, true) }) }, 700);
  });
  $("plReelSel").addEventListener("change", function () {
    if (this.value === "__new") { var n = (prompt("Name the new reel", "Reel " + (reels().length + 1)) || "").trim(); REEL_PICK = n || REEL_PICK; plReelSel() } else REEL_PICK = this.value;
    plAddBtn();
  });
  $("cloudAuto").checked = cloudAuto(); $("cloudAuto").addEventListener("change", function () { try { localStorage.setItem("solutions-cloudauto" + NS, this.checked ? "1" : "0") } catch (e) {} cloudStatus(); if (this.checked) cloudRun() });
  $("cloudGo").addEventListener("click", function () { toast("Uploading clips…"); cloudRun(true) });
  setTimeout(function () { cloudStatus(); if (cloudAuto()) cloudRun() }, 3000);
  $("bkGo").addEventListener("click", bkDownload);
  $("tagNagOn").checked = tagNagOn(); $("tagNagOn").addEventListener("change", function () { try { localStorage.setItem("solutions-tagnag" + NS, this.checked ? "1" : "0") } catch (e) {} });
  $("endGameBtn").addEventListener("click", endGameOpen); $("egGo").addEventListener("click", endGameGo); $("egCancel").addEventListener("click", function () { $("egModal").hidden = true });
  $("gsQ").addEventListener("input", renderGsHits);
  micWire("gsMic", "gsQ", renderGsHits); micWire("csMic", "csSearch", renderSheet);
  $("penOff").addEventListener("click", function () { pickPen({ k: "offset", n: "Offsetting penalties", side: "X", y: 0, off: true }) });
  $("penAdd2").addEventListener("click", function () {
    if (!penSel) return; penFirst = penSel; penSel = null;
    $("penStep2").hidden = true; $("penOffRow").hidden = true;
    $("pen1").innerHTML = "1st flag: <b>" + esc(penFirst.n) + "</b> " + (penFirst.side === "O" ? "on us" : "on them") + ". Now tap the 2nd flag."; $("pen1").hidden = false;
    var mb = $("penModal").querySelector(".mbox"); if (mb) mb.scrollTop = 0;
  });
  $("penDead").addEventListener("change", function () { if (!penSel) return; penSel.dead = this.checked; $("penPreview").innerHTML = penSummary(penSel); $("penDecline").hidden = !!penSel.dead || !!penSel.off || $("penAlt").hidden === false && false });
  $("lkAll").addEventListener("click", function () { lockSet(LKU.users.map(function (u) { return u.uid }).filter(function (u) { return !LKU.locks[u] }), true) });
  $("lkNone").addEventListener("click", function () { lockSet(Object.keys(LKU.locks), false) });
  lockAdminInit(); lockCheck(); setInterval(lockCheck, 10000);
  $("undoBtn").addEventListener("click", undo);
  $("endSeries").addEventListener("click", function () {
    var ps = pendingSnap();
    if (ps && !S.endAfter) { S.endAfter = true; save(); renderAll(); window.scrollTo(0, 0); toast("Tap where the last play ended, or tap End series again to skip"); return }
    if (ps) { ps.gain = 0; ps.spotUnknown = true }
    S.endAfter = false; newSeries(S.cur); save(); renderAll(); window.scrollTo(0, 0); toast("Series " + S.cur.series + " ready: tap the starting spot");
  });
  $("gApply").addEventListener("click", function () { var ps = pendingSnap(); if (!ps) { toast("No play is waiting for yards"); return } finishPending(ps, parseInt($("gain").value, 10) || 0) });
  $("gMinus").addEventListener("click", function () { $("gain").value = (parseInt($("gain").value, 10) || 0) - 1 });
  $("gPlus").addEventListener("click", function () { $("gain").value = (parseInt($("gain").value, 10) || 0) + 1 });

  $("sideOwn").addEventListener("click", function () { pick.spotSide = "own"; renderSpot() });
  (function () {
    var svg = $("spotSvg"), down = false;
    svg.addEventListener("pointerdown", function (e) { down = true; try { svg.setPointerCapture(e.pointerId) } catch (x) {} dragY = stripY(e); drawStrip(); e.preventDefault() });
    svg.addEventListener("pointermove", function (e) { if (!down) return; dragY = stripY(e); drawStrip() });
    var end = function (e) { if (!down) return; down = false; var y = dragY; dragY = null; if (y != null) commitSpot(y); else drawStrip() };
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", function () { down = false; dragY = null; drawStrip() });
  })();
  $("nudL").addEventListener("click", function () { nudge(stripFlip() ? 1 : -1) });
  $("nudR").addEventListener("click", function () { nudge(stripFlip() ? -1 : 1) });
  $("flipFld").addEventListener("click", function () {
    var q = (pendingSnap() || S.cur).qtr || 1, k = (q <= 2 || q === 5) ? "q1" : "q3"; S.dir = S.dir || {};
    var cur = k === "q1" ? (S.dir.q1 || "R") : (S.dir.q3 || S.dir.q1 || "R"); S.dir[k] = cur === "L" ? "R" : "L";
    save(); renderAll(); try { renderDirBtns() } catch (e) {} toast("Field flipped · we're going " + (goesRight(q) ? "right →" : "← left") + " this quarter");
  });
  $("nudNG").addEventListener("click", function () { var ps = pendingSnap(); if (ps) { lastSpot = { snap: ps }; finishPending(ps, 0) } });
  $("sideOpp").addEventListener("click", function () { pick.spotSide = "opp"; renderSpot() });
  $("applyOvr").addEventListener("click", function () {
    var c = S.cur; c.dn = +$("oDn").value; c.dist = Math.max(1, parseInt($("oDist").value, 10) || 10);
    var yl = parseInt($("oYl").value, 10); if (!isNaN(yl) && Math.abs(yl) <= 50 && yl !== 0) c.yl = yl;
    c.qtr = Math.min(5, Math.max(1, parseInt($("oQtr").value, 10) || 1)); c.hash = $("oHash").value;
    save(); renderAll(); toast("Updated");
  });
  $("clearExample").addEventListener("click", function () { var o = S.opp, l = S.lists; S = fresh(); S.opp = o; S.lists = l; save(); renderAll(); toast("Ready for kickoff") });
  $("newGame").addEventListener("click", function () { $("newGameConfirm").hidden = false });
  $("newGameNo").addEventListener("click", function () { $("newGameConfirm").hidden = true });
  $("newGameYes").addEventListener("click", function () { var o = S.opp, l = S.lists, pre = S.pre, st = S.start, gt = S.gtype; S = fresh(); S.opp = o; S.lists = l; S.pre = pre; S.start = st; S.gtype = gt; S.cur.yl = +st || (gt === "7v7" ? -40 : -30); save(); $("newGameConfirm").hidden = true; renderAll(); toast("New game started") });
  ["sOpp", "sPre", "sStart"].forEach(function (id) { $(id).addEventListener("change", function () {
    S.opp = $("sOpp").value.trim() || "Opponent"; S.pre = $("sPre").value; var st = parseInt($("sStart").value, 10); S.start = isNaN(st) ? -30 : st; save(); renderAll() }) });
  if ($("sType")) $("sType").addEventListener("change", function () { var was = gtype(); S.gtype = $("sType").value; var t = gtype();
    if (t === "7v7" && (S.start === -30 || S.start == null)) S.start = -40; else if (was === "7v7" && S.start === -40) S.start = -30;
    if (!S.snaps.length) S.cur.yl = +S.start || -30;
    save(); renderAll(); toast(t === "7v7" ? "7-on-7: passes only, no clock or kicks" : t === "scrim" ? "Scrimmage: no clock or win chance, kept out of season stats" : "Regular game") });
  $("saveLists").addEventListener("click", function () {
    ["form", "run", "pass", "rpo", "motion", "front", "cov", "blitz"].forEach(function (k) { S.lists[k] = $("l" + k[0].toUpperCase() + k.slice(1)).value });
    try { localStorage.setItem(ROSTER_KEY, $("lRoster").value) } catch (e) {}
    pick.qb = null; save(); buildChips(); toast("Buttons and roster saved (" + roster().length + " players)");
  });
  $("copyCsv").addEventListener("click", function () {
    var t = csv(), box = $("csvOut"); box.value = t; box.hidden = false;
    var done = function () { toast("CSV copied") }, fail = function () { box.focus(); box.select(); toast("Selected. Copy it with your keyboard.") };
    try { navigator.clipboard.writeText(t).then(done, fail) } catch (e) { fail() }
  });
  $("dlCsv").addEventListener("click", function () { saveFile(fileBase() + "_hudl.csv", csv()) });
  $("xlsxBtn").addEventListener("click", exportXlsx); $("pdfBtn").addEventListener("click", exportPdf);
  document.querySelectorAll("#ocQtr button").forEach(function (b) { b.addEventListener("click", function () { ocQ = +b.dataset.q; renderReport() }) });
  $("ocPdf").addEventListener("click", exportOcPdf); $("ocXlsx").addEventListener("click", exportOcXlsx);
  $("logXlsx").addEventListener("click", exportXlsx); $("logPdf").addEventListener("click", exportPdf);
  $("editSave").addEventListener("click", saveEdit);
  $("sbUs").addEventListener("click", openScore); $("sbThem").addEventListener("click", openScore);
  $("scClose").addEventListener("click", function () { $("scoreModal").hidden = true });
  $("stadiumFile").addEventListener("change", function () { if (this.files && this.files[0]) loadStadium(this.files[0]); this.value = "" });
  $("liveToggle").addEventListener("click", function () { try { localStorage.setItem(LIVE_KEY, liveHidden() ? "on" : "off") } catch (e) {} renderLive() });
  $("fvStadium").addEventListener("click", function () { try { localStorage.setItem(FIELD_KEY, "stadium"); localStorage.removeItem(PHOTO_KEY) } catch (e) {} window.STADIUM_PHOTO = null; renderDrives(); toast("Melissa stadium view") });
  $("fvDrawn").addEventListener("click", function () { try { localStorage.setItem(FIELD_KEY, "drawn") } catch (e) {} renderDrives(); toast("Drawn field view") });
  $("stadiumClear").addEventListener("click", function () { try { localStorage.removeItem(PHOTO_KEY) } catch (e) {} window.STADIUM_PHOTO = null; renderDrives(); toast("Photo removed") });
  $("patGood").addEventListener("click", function () { logTry("PAT", true) });
  $("patNo").addEventListener("click", function () { logTry("PAT", false) });
  $("twoGood").addEventListener("click", function () { logTry("2PT", true) });
  $("twoNo").addEventListener("click", function () { logTry("2PT", false) });
  $("trySkip").addEventListener("click", function () { S.tryPending = false; save(); renderAll(); toast("Try skipped · tap where the next drive starts") });
  document.querySelectorAll(".chip.hs").forEach(function (b) { b.addEventListener("click", function () { setHash(b.dataset.h) }) });
  $("qsKo").addEventListener("click", function () { setSpot("own", 25) });
  $("qsPunt").addEventListener("click", function () { setSpot("own", 20) });
  $("editCancel").addEventListener("click", function () { $("editModal").hidden = true });
  try { navigator.wakeLock && navigator.wakeLock.request("screen").catch(function () {}) } catch (e) {}

  $("gamesRefresh").addEventListener("click", loadGames);
  $("mullBtn").addEventListener("click", mulligan);
  $("wpBadge").addEventListener("click", function () { document.getElementById("t-report").click(); setTimeout(function () { $("wpCard").scrollIntoView({ behavior: "smooth", block: "center" }) }, 60) });
  function fillWp() { var st = wpSettings(); $("wpUs").value = st.us; $("wpThem").value = st.them }
  ["wpUs", "wpThem"].forEach(function (id) { $(id).addEventListener("change", function () { S.wp = { us: Math.max(0, +$("wpUs").value || 0), them: Math.max(0, +$("wpThem").value || 0) }; S.wpAuto = false; save(); renderAll(); toast("Win chance updated") }) });
  (function () { var wm = $("wpMarks"); if (!wm) return; wm.value = wpMarkN(); wm.onchange = function () { try { localStorage.setItem("solutions-wp-marks" + NS, wm.value) } catch (e) {} renderWP() } })();
  $("wpReset").addEventListener("click", function () { delete S.wp; fillWp(); save(); renderAll(); toast("Back to the data-based start") });
  $("clkBadge").addEventListener("click", openClock);
  $("hsGo").addEventListener("click", scheduleGame);
  $("filmGo").addEventListener("click", function () { if (FILM.on) { filmOff(); toast("Filming stopped. Clips stay on this device.") } else filmOn() });
  $("filmCam").addEventListener("click", function () { FILM.facing = FILM.facing === "environment" ? "user" : "environment"; filmOff(); filmOn() });
  $("clipClose").addEventListener("click", closeClip);
  $("clipPrev").addEventListener("click", function () { var L = clipList(), at = L.indexOf(clipIdx); if (at > 0) openClip(L[at - 1]) });
  $("clipNext").addEventListener("click", function () { var L = clipList(), at = L.indexOf(clipIdx); if (at >= 0 && at < L.length - 1) openClip(L[at + 1]) });
  filmLoadKeys();
  // every fraction on the OC reports gets its percentage: 9/16 -> 9/16 (56%)
  function addPct(t) {
    return t.replace(/(^|[^\d\/.:])(\d{1,3})\/(\d{1,3})(?![\d\/]|\s*\(\d{1,3}%\)|\s*[·-]?\s*\d{1,3}%|%)/g, function (m, pre, a, b, off, str) { a = +a; b = +b; if (!b || a > b) return m; if (/\d%\s*\(\s*$/.test(str.slice(Math.max(0, off - 8), off + pre.length))) return m; return pre + a + "/" + b + " (" + Math.round(100 * a / b) + "%)" });
  }
  function addPctIn(root) {
    if (!root) return; var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, L = [];
    while ((n = w.nextNode())) { var p = n.parentNode; if (p && /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(p.nodeName)) continue; if (/\d\/\d/.test(n.nodeValue)) L.push(n) }
    L.forEach(function (x) { var v = addPct(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v });
  }
  (function () {
    var rr = renderReport; renderReport = function () { var r = rr.apply(this, arguments); try { addPctIn($("v-report")) } catch (e) {} return r };
  })();
  if (location.hash === "#selftest") window.__sol = { NC: function () { return ncScore(S.cur) }, S: function () { return S }, save: save, renderAll: renderAll, FILM: FILM };
  $("hnEd").addEventListener("click", openSchedEd); $("hnImp").addEventListener("click", openSchedEd);
  $("hnGo").addEventListener("click", function () { var n = WK.cur || schedNext(SCHED); if (!n) return; var r = realOf(HOME.list || {}, n.date); if (r) { FOLD_OPEN["wk:" + n.date] = true; homeAct("join", r); return } setupWeek(n.date) });
  $("hsToggle").addEventListener("click", openSchedEd);
  $("homeSend").addEventListener("click", sendOnline); $("syncSend").addEventListener("click", sendOnline);
  $("homeOff").addEventListener("click", function () { document.getElementById("t-chart").click() });
  // ---------- roles: each device picks its job for the night ----------
  // the job is asked again each game night: it is saved with today's date and forgotten the next day
  var ROLE_KEY = "solutions-role" + NS, ROLES = { chart: ["Offense charter", "Chart"], film: ["Filming", "Film"], theird: ["Their defense", "Their D"], view: ["View only", "Live"], oc: ["OC", "Live"], hc: ["Head coach", "Live"], all: ["All tools", "Chart"] };
  function roleRaw() { try { var v = JSON.parse(localStorage.getItem(ROLE_KEY) || "null"); return v && v.d === wkToday() ? v.r : "" } catch (e) { return "" } }
  function roleGet() { var r = roleRaw(); return r === "all" ? "" : r }
  function roleApply() {
    var r = roleGet(), raw = roleRaw(); ["chart", "film", "oc", "hc", "theird"].forEach(function (k) { document.body.classList.toggle("role-" + k, r === k) });
    document.body.classList.toggle("role-view", r === "view" || r === "oc" || r === "hc");
    $("roleChip").textContent = (ROLES[raw] ? ROLES[raw][0] : "Pick your job") + " ▾";
    $("roleChip").textContent = (ROLES[r] ? ROLES[r][0] : "Pick a role") + " ▾";
    $("t-chart").textContent = ROLES[r] ? ROLES[r][1] : "Chart";
    document.querySelectorAll("#roleModal [data-pick]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.pick === r) });
  }
  function goTo(g) {
    if (g === "impact") { location.href = "impact.html"; return }
    if (g === "chart") { roleSet("chart"); return }
    if (g === "home") $("t-home").click(); else if (g === "report") $("t-report").click(); else if (g === "week") $("t-week").click(); else if (g === "settings") $("t-setup").click(); else if (g === "games") $("t-games").click();
    else if (g === "practice") { if (typeof openPractice === "function") openPractice() }
    else if (g === "reels") { $("t-report").click(); setTimeout(function () { var rb = $("reelBar"); if (rb && rb.scrollIntoView) rb.scrollIntoView({ block: "start" }) }, 50) }
    else if (g === "export") { $("t-week").click(); setTimeout(function () { var ex = document.querySelector('#v-setup [data-sec="export"]'); if (ex && ex.scrollIntoView) ex.scrollIntoView({ block: "start" }) }, 50) }
  }
  function goHash() {
    var m = /^#(go|role|jump)=([a-z0-9]+)$/.exec(location.hash || ""); if (!m) return;
    try { history.replaceState(null, "", location.pathname + location.search) } catch (e) {}
    if (m[1] === "role") roleSet(m[2]); else if (m[1] === "jump") setTimeout(function () { solJump(m[2]) }, 300); else goTo(m[2]);
  }
  window.addEventListener("hashchange", goHash);
  function roleSet(r) {
    var was = roleGet(); if (window.SolTour && /^(theird|oc|hc|film)$/.test(r)) SolTour.page("role-" + r);
    try { localStorage.setItem(ROLE_KEY, JSON.stringify({ r: r, d: wkToday() })) } catch (e) {}
    // tell the offense charters whether a device is on their defense, so they stop being asked for it
    if (r === "theird" && !LOCK.on) {
      if (!S.dl) S.dl = {}; if (!S.dl.e) S.dl.e = {}; S.dl.on = today();
      // this role starts in Full detail (front, coverage, blitz) unless looks were already charted the fast way in this game
      if (S.dmode !== "full" && !Object.keys(S.dl.e).length && !S.snaps.some(function (x) { return x.shell || x.box })) S.dmode = "full";
      save(); renderAll();
    }
    else if (was === "theird" && S.dl && S.dl.on) { S.dl.on = ""; save() }
    if (r === "defense") { location.href = "defense.html"; return }
    roleApply(); $("roleModal").hidden = true; if (r === "all") return; $("t-chart").click();
    if (r === "chart") setTimeout(function () { var e = $("fullInPanel"); if (e && e.scrollIntoView) e.scrollIntoView({ block: "start" }) }, 60); else window.scrollTo(0, 0);
    renderChips(); toast(r === "theird" ? "Their defense: tap the look for each play" : r === "oc" || r === "hc" || r === "view" ? "Watching live: this device can't change plays" : r === "film" ? "Filming: tap Film this game to start" : r === "all" ? "All tools" : "Offense charter");
  }
  function roleOpen() { roleApply(); $("roleModal").hidden = false }
  // on a game day, a device that hasn't picked tonight's job gets asked once when the app opens
  var roleAsked = false;
  function roleAsk() { if (roleAsked || roleRaw()) return; var t = wkToday(); if ((WK.list || []).some(function (x) { return x.date === t })) { roleAsked = true; roleOpen() } }
  setTimeout(roleAsk, 2500);
  $("roleChip").addEventListener("click", roleOpen); $("roleClose").addEventListener("click", function () { roleSet("all") });
  document.querySelectorAll("#roleModal [data-pick]").forEach(function (b) { b.addEventListener("click", function () { roleSet(b.dataset.pick) }) });
  document.querySelectorAll("[data-role-open]").forEach(function (b) { b.addEventListener("click", roleOpen) });
  document.querySelectorAll(".h-door [data-role], .h-all [data-role]").forEach(function (b) { if (b.tagName === "BUTTON") b.addEventListener("click", function () { roleSet(b.dataset.role) }) });
  document.querySelectorAll(".h-doors [data-go], .h-setrow [data-go]").forEach(function (b) {
    b.addEventListener("click", function () {
      var g = b.dataset.go; if (g !== "practice" && g !== "reels" && g !== "export") return goTo(g);
      if (g === "report") $("t-report").click(); else if (g === "week") $("t-week").click(); else if (g === "settings") $("t-setup").click();
      else if (g === "practice") { if (typeof openPractice === "function") openPractice() }
      else if (g === "reels") { $("t-report").click(); setTimeout(function () { var rb = $("reelBar"); if (rb && rb.scrollIntoView) rb.scrollIntoView({ block: "start" }) }, 50) }
      else if (g === "export") { $("t-setup").click(); setTimeout(function () { var ex = document.querySelector('#v-setup [data-sec="export"]'); if (ex && ex.scrollIntoView) ex.scrollIntoView({ block: "start" }) }, 50) }
    });
  });
  // the old Setup page becomes two areas: This week (game prep) and Settings
  (function () {
    var WEEK = { "Game": 1, "Live sync": 1, "Export": 1, "Win probability": 1, "Game plan": 1, "Next Call": 1, "Call sheet": 1, "Buttons": 1 };
    document.querySelectorAll("#v-setup .panel").forEach(function (p) {
      var h = p.querySelector("h3"), t = h ? (h.childNodes[0] ? h.childNodes[0].textContent : h.textContent).trim() : "";
      if (p.parentElement && p.parentElement.closest && p.parentElement.closest("#v-setup .panel")) return;
      p.dataset.area = WEEK[t] ? "week" : "settings"; if (t === "Export") p.dataset.sec = "export";
    });
    var v = $("v-setup"), hd = document.createElement("div"); hd.className = "areahead"; hd.id = "areaHead"; v.insertBefore(hd, v.firstChild);
    var wk = document.createElement("div"); wk.className = "panel"; wk.dataset.area = "week"; wk.style.marginBottom = "14px";
    wk.innerHTML = "<h3>Scout &amp; reports <small>build Monday–Thursday</small></h3><div class='wklinks'><a class='btn' href='hub.html'>Reports: film, scout, game packet</a><a class='btn' href='reports.html'>Pregame Sim</a><button class='btn' type='button' id='wkPractice'>Practice game</button></div>";
    v.insertBefore(wk, hd.nextSibling);
    $("wkPractice").addEventListener("click", function () { if (typeof openPractice === "function") openPractice() });
  })();
  (function () {
    var G = { "Missing tags": "dev", "Call sheet view": "dev", "Chart input": "dev", "Season backup": "school", "Lock mode": "school", "School profile": "school", "Coaches": "school" };
    document.querySelectorAll('#v-setup .panel[data-area="settings"]').forEach(function (p) {
      var h = p.querySelector("h3"), t = h ? (h.childNodes[0] ? h.childNodes[0].textContent : h.textContent).trim() : "";
      p.dataset.grp = G[t] || "dev";
    });
    var bar = document.createElement("div"); bar.className = "setgrp"; bar.id = "setGrp"; bar.dataset.area = "settings"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Settings for");
    bar.innerHTML = "<button type='button' data-g='dev'>This device</button><button type='button' data-g='school'>School</button>";
    var v = $("v-setup"); v.insertBefore(bar, $("areaHead").nextSibling);
    function pick(g) {
      try { localStorage.setItem("solutions-set-grp", g) } catch (e) {}
      v.dataset.grp = g; bar.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.g === g ? "true" : "false") });
    }
    bar.querySelectorAll("button").forEach(function (b) { b.addEventListener("click", function () { pick(b.dataset.g) }) });
    var g0 = "dev"; try { g0 = localStorage.getItem("solutions-set-grp") || "dev" } catch (e) {} if (g0 !== "school") g0 = "dev"; pick(g0);
    window.setGrpPick = pick;
  })();
  // jump to any setting: solJump("sync"), <button data-jump="sync">, or app.html#jump=sync
  var SPOTS = { gtype: "sType", opp: "sOpp", scout: "scoutNow", dmode: "sMode", start: "sStart", sync: "syncPanel", export: "[data-sec=export]", wp: "wpPanel", callsheet: "cePanel",
    tags: "tagPanel", csview: "gsvPanel", lock: "lockPanel", profile: "profPanel", coaches: "invPanel", backup: "bkPanel" };
  function spotEl(k) { var s = SPOTS[k] || k; return s.charAt(0) === "[" ? document.querySelector("#v-setup " + s) : $(s) }
  function topPanel(el) { var p = el.closest(".panel"); while (p && p.parentElement && p.parentElement.closest("#v-setup .panel")) p = p.parentElement.closest(".panel"); return p }
  function solJump(k, el) {
    el = el || spotEl(k); if (!el) return false; var p = topPanel(el) || el;
    if (p.hidden) { toast("That's for school admins"); return false }
    (p.dataset.area === "settings" ? $("t-setup") : $("t-week")).click();
    if (p.dataset.area === "settings" && p.dataset.grp && window.setGrpPick) window.setGrpPick(p.dataset.grp);
    setTimeout(function () {
      var t = el.closest("label") || el; if (t.scrollIntoView) t.scrollIntoView({ block: "center" });
      t.classList.add("spot-flash"); setTimeout(function () { t.classList.remove("spot-flash") }, 2200);
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) try { el.focus({ preventScroll: true }) } catch (e) { }
    }, 60);
    return true;
  }
  window.solJump = solJump;
  document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-jump]"); if (b) { e.preventDefault(); solJump(b.dataset.jump) } });
  (function () {
    var v = $("v-setup"); if (!v) return;
    var box = document.createElement("div"); box.className = "setfind"; box.id = "setFind";
    box.innerHTML = "<input type='search' id='setFindIn' placeholder='Find a setting: 7v7, sync, call sheet, roster…' aria-label='Find a setting' autocomplete='off'><ul id='setFindOut' hidden></ul>";
    v.insertBefore(box, $("areaHead").nextSibling);
    function norm(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "") }
    function words(t) { return String(t || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean) }
    function idx() {
      var out = [];
      [].forEach.call(v.querySelectorAll(".panel"), function (p) {
        if (topPanel(p) !== p || p.hidden || p.closest("[hidden]")) return; var h = p.querySelector("h3"); if (!h) return;
        var title = (h.childNodes[0] ? h.childNodes[0].textContent : h.textContent).trim(), where = (p.dataset.area === "settings" ? "Settings" + (p.dataset.grp === "school" ? " → School" : " → This device") : "This week") + " → " + title;
        out.push({ label: title, where: where, text: h.textContent, el: p });
        [].forEach.call(p.querySelectorAll("label, .sub, button.btn, h4"), function (l) {
          var lt = l.cloneNode(true); [].forEach.call(lt.querySelectorAll("input,select,textarea,option"), function (x) { x.remove() });
          var txt = lt.textContent.replace(/\s+/g, " ").trim(); if (!txt || txt.length > 160) return;
          var shown = txt.split(/ game type /)[0];
          out.push({ label: shown.slice(0, 70), where: where, text: txt + " " + title, el: l });
        });
      });
      return out;
    }
    function find(q) {
      var qw = words(q), qn = norm(q); if (!qn) return [];
      return idx().map(function (r) {
        var n = norm(r.text), w = words(r.text), sc = 0;
        if (n.indexOf(qn) >= 0) sc += 10;
        qw.forEach(function (x) { if (w.some(function (y) { return y.indexOf(x) === 0 })) sc += 3 });
        if (norm(r.label).indexOf(qn) >= 0) sc += 5;
        return { r: r, sc: sc };
      }).filter(function (x) { return x.sc >= Math.max(3, qw.length * 3) }).sort(function (a, b) { return b.sc - a.sc }).slice(0, 6).map(function (x) { return x.r });
    }
    var cur = [];
    function draw() {
      cur = find($("setFindIn").value); var o = $("setFindOut");
      o.hidden = !$("setFindIn").value.trim();
      o.innerHTML = cur.length ? cur.map(function (r, i) { return "<li><button type='button' data-fi='" + i + "'>" + esc(r.label) + "<small>" + esc(r.where) + "</small></button></li>" }).join("") : "<li><button type='button' disabled>Nothing matches. Try a shorter word.<small></small></button></li>";
    }
    $("setFindIn").addEventListener("input", draw);
    $("setFindIn").addEventListener("keydown", function (e) { if (e.key === "Enter" && cur[0]) { e.preventDefault(); go(0) } if (e.key === "Escape") { this.value = ""; draw() } });
    function go(i) { var r = cur[i]; if (!r) return; $("setFindIn").value = ""; draw(); var f = r.el.querySelector && r.el.querySelector("input,select,textarea"); solJump(null, f || r.el) }
    $("setFindOut").addEventListener("click", function (e) { var b = e.target.closest("[data-fi]"); if (b) go(+b.dataset.fi) });
    window.solFind = find;
  })();
  // sticky things (Next Call) stop under the sticky header, not on top of it
  (function () { var h = document.querySelector("header"); if (!h) return; function set() { var b = Math.max(0, Math.round(h.getBoundingClientRect().height)); document.documentElement.style.setProperty("--hdrH", b + "px") } set(); window.addEventListener("resize", set); try { new ResizeObserver(set).observe(h) } catch (e) { } })();
  function areaHead() {
    var w = document.body.dataset.area === "week", el = $("areaHead"); if (!el) return;
    var sb = document.querySelector('#setGrp [data-g="school"]');
    if (sb) { var any = [].some.call(document.querySelectorAll('#v-setup .panel[data-grp="school"]'), function (p) { return !p.hidden }); sb.hidden = !any; if (!any && $("v-setup").dataset.grp === "school" && window.setGrpPick) setGrpPick("dev") }
    el.innerHTML = w ? "<h2>This week</h2><p>Everything for this game: what it is (game, scrimmage, 7-on-7), opponent and scout, live sync, call sheet, buttons and roster, game plan, Next Call and exports.</p>" : "<h2>Settings</h2><p>This device: how the chart and call sheet look here. School: profile, coaches, lock mode and backup (admin). Game stuff is in This week.</p>";
  }
  // OC Report and Plays in one tab: Report, every play, or by drive
  (function () {
    ["v-report", "v-log", "v-drives"].forEach(function (id) {
      var v = $(id), seg = document.createElement("div"); seg.className = "playseg"; seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Show");
      seg.innerHTML = "<button type='button' data-pv='report' aria-pressed='" + (id === "v-report") + "'>Report</button><button type='button' data-pv='log' aria-pressed='" + (id === "v-log") + "'>Every play</button><button type='button' data-pv='drives' aria-pressed='" + (id === "v-drives") + "'>Drives</button>";
      v.insertBefore(seg, v.firstChild);
      seg.querySelectorAll("button").forEach(function (b) { b.addEventListener("click", function () { $("t-" + b.dataset.pv).click() }) });
    });
  })();
  $("hnDay").addEventListener("click", function () { goTo($("hnDay").dataset.go) });
  if (DEMO) { $("demoBar").hidden = false; $("demoExit").addEventListener("click", function () {
    try { sessionStorage.removeItem("solutions-demo"); Object.keys(localStorage).forEach(function (k) { if (/-demo$/.test(k)) localStorage.removeItem(k) }) } catch (e) {}
    location.href = "index.html" }) ;
    var FULL = { "hub.html": "Reports build from your own Hudl exports", "reports.html": "The Pregame Sim runs your next matchup from your Hudl data", "defense.html": "The defense chart charts their plays against your calls", "impact.html": "How did we do grades every call after a real game",
      "stats.html": "Season stats add up every game you chart", "scout.html": "Scout PDFs print from your Hudl data", "film.html": "Film quizzes use your own Hudl clips", "admin.html": "Admin is for the Solutions owner" };
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]"); if (!a) return; var f = (a.getAttribute("href") || "").split(/[?#]/)[0].toLowerCase(); if (!FULL[f]) return;
      e.preventDefault(); e.stopPropagation();
      if ($("demoFull")) $("demoFull").remove();
      var d = document.createElement("div"); d.id = "demoFull"; d.setAttribute("role", "dialog"); d.style.cssText = "position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px";
      d.innerHTML = "<div style='background:#121a22;color:#e8edf2;border:1px solid #2a3442;border-radius:14px;max-width:420px;padding:18px;font:15px/1.45 Barlow,Inter,system-ui,sans-serif'><b style='font-size:19px'>Part of the full version</b><p style='margin:8px 0 14px'>" + FULL[f] + ". The demo keeps to the game-night chart, OC report, mock game and quizzes so nothing touches real data.</p><div style='display:flex;gap:8px;justify-content:flex-end'><button type='button' data-x style='font:700 14px inherit;padding:8px 14px;border-radius:8px;border:1px solid #2a3442;background:#141b24;color:#e8edf2'>Keep exploring</button><a href='index.html#demo' style='font:800 14px Barlow,sans-serif;padding:8px 14px;border-radius:8px;background:var(--brand,#6EC926);color:var(--on-brand,#0c1117);text-decoration:none'>Request a demo</a></div></div>";
      d.addEventListener("click", function (ev) { if (ev.target === d || ev.target.hasAttribute("data-x")) d.remove() }); document.body.appendChild(d);
    }, true) }
  document.body.classList.add("inapp"); roleApply(); setTimeout(goHash, 300);
  var PROF = ((ONLINE || DEMO) && ACC && ACC.profile) || {};
  if (ONLINE || DEMO) { SCHOOL_NAME_H = PROF.name || (ACC.school || "").replace(/(^|-)([a-z])/g, function (m, d, c) { return (d ? " " : "") + c.toUpperCase() }) }
  $("hSchool").textContent = SCHOOL_NAME_H + " Football";
  if (ONLINE || DEMO) { if (PROF.logo) $("logoImg").src = PROF.logo; else $("logoImg").removeAttribute("src") }
  $("teamLogoImg").src = $("logoImg").getAttribute("src") || ""; $("teamLogoImg").hidden = !$("logoImg").getAttribute("src");
  // school branding: name + primary color, from the school's profile when logged in
  var SCHOOL_DEF = (window.SolSchoolTheme && ACC && SolSchoolTheme.defaults[ACC.school]) || {};
  var SCHOOL = { name: SCHOOL_NAME_H, color: (ONLINE && (PROF.color || SCHOOL_DEF.color)) || "#e0302a" };
  var TH = (ONLINE || DEMO) ? solTheme(PROF) : null;
  if (ONLINE || DEMO) { $("tmUs").textContent = SCHOOL_NAME_H; if (!IS_HOME) { STADIUM = drawnStadium(/^#[0-9a-f]{6}$/i.test(SCHOOL.color || "") ? SCHOOL.color : "#3a7bd5"); $("fvStadium").textContent = "Field view"; renderAll() } }
  if (TH) { var lift = function (h, t) { var n = parseInt(h.slice(1), 16), m = function (v) { return Math.round(v + (255 - v) * t) }; return "#" + [m(n >> 16), m((n >> 8) & 255), m(n & 255)].map(function (v) { return v.toString(16).padStart(2, "0") }).join("") };
    var hi = TH.on === "#ffffff" ? lift(TH.c1, .45) : TH.c1, hv = $("v-home").style; hv.setProperty("--hi", hi); hv.setProperty("--ice", hi); document.documentElement.style.setProperty("--school-hi", hi); document.documentElement.style.setProperty("--on-hi", "#0b0c0f"); document.querySelector("header").style.borderBottomColor = TH.c1 }
  // the school profile can change on another device (new colors, logo): pick it up quietly and keep this login's copy fresh
  if (ONLINE && ACC && ACC.school) solToken().then(function (t) { return fetch(solSchoolBase() + "/profile.json?auth=" + t) }).then(function (r) { return r.ok ? r.json() : null }).then(function (p) {
    if (!p || typeof p !== "object" || JSON.stringify(p) === JSON.stringify(PROF)) return;
    var a = authGet(); if (!a) return; a.profile = p; authSet(a); solTheme(p);
  }, function () {});
  // ---------- invite coaches: a one-time join link for this school ----------
  if (ONLINE && ACC && ACC.school && !LOCK.on) (function () {
    $("invPanel").hidden = false;
    var base = SOL_DB, mine = function () { return solToken().then(function (t) { return "?auth=" + encodeURIComponent(t) }) };
    var dir = location.origin + location.pathname.replace(/[^/]*$/, "");
    var linkOf = function (c) { return dir + "index.html#join=" + c };
    var schoolLink = dir + "index.html?school=" + encodeURIComponent(ACC.school);
    // share through the phone's text/email sheet; on a computer, copy the whole message instead
    function share(text, url, done) {
      var msg = text + " " + url;
      var copy = function () { (navigator.clipboard ? navigator.clipboard.writeText(msg) : Promise.reject()).then(function () { toast("Message copied. Paste it in a text or email.") }, function () { window.prompt("Copy this and send it:", msg) }) };
      // the share sheet only opens right after a tap; if the phone says no, fall back to copying the message
      if (navigator.share) { navigator.share({ title: "Solutions · " + SCHOOL_NAME_H, text: text, url: url }).then(function () { done && done() }, function (e) { if (!e || e.name !== "AbortError") copy() }); return }
      copy();
    }
    var inviteMsg = function (who) { return (who ? who.split(/[\s@]/)[0] + ", y" : "Y") + "ou're invited to join " + SCHOOL_NAME_H + " football on Solutions. Tap the link to make your login (it works once, for 14 days):" };
    $("invSchoolLink").value = schoolLink;
    $("invSchoolCopy").addEventListener("click", function () { share("Log in to " + SCHOOL_NAME_H + " on Solutions here. Bookmark it:", schoolLink) });
    function draw(L, G) {
      L = L || {}; G = G || {};
      var open = Object.keys(L).filter(function (k) { return L[k] && !(G[k] && G[k].used) && Date.now() - (L[k].at || 0) < 14 * 864e5 }).sort(function (a, b) { return L[b].at - L[a].at });
      var used = Object.keys(L).filter(function (k) { return L[k] && G[k] && G[k].used }).sort(function (a, b) { return L[b].at - L[a].at });
      $("invOut").innerHTML = (open.length ? open.map(function (k) { return "<div class=\"invrow\"><b style=\"min-width:110px\">" + esc(L[k].for || "Coach") + "</b><input readonly value=\"" + esc(linkOf(k)) + "\" aria-label=\"Invite link\" onclick=\"this.select()\"><button class=\"btn primary\" data-invshare=\"" + k + "\">Share</button><button class=\"btn\" data-invdel=\"" + k + "\">Cancel</button><small>made " + new Date(L[k].at).toLocaleDateString() + "</small></div>" }).join("") : "<p class='note' style='margin:0'>No open invites.</p>") +
        (used.length ? "<p class='note' style='margin:6px 0 0'>Joined: " + used.map(function (k) { return esc(L[k].for || "a coach") + " ✓" }).join(", ") + "</p>" : "");
      $("invOut").querySelectorAll("[data-invshare]").forEach(function (b) { b.addEventListener("click", function () { var k = b.dataset.invshare; share(inviteMsg(L[k].for), linkOf(k)) }) });
      $("invOut").querySelectorAll("[data-invdel]").forEach(function (b) { b.addEventListener("click", function () { var c = b.dataset.invdel; mine().then(function (q) { return Promise.all([fetch(base + "/invites/" + c + ".json" + q, { method: "DELETE" }), fetch(solSchoolBase() + "/invites/" + c + ".json" + q, { method: "DELETE" })]) }).then(function () { toast("Invite canceled"); load() }, function () { toast("Couldn't cancel. Check the connection.") }) }) });
    }
    // the school's list says who each invite is for; the shared invite says whether it was used
    function load() { mine().then(function (q) { return fetch(solSchoolBase() + "/invites.json" + q) }).then(function (r) { return r.ok ? r.json() : null }).then(function (L) {
      var ks = Object.keys(L || {}).filter(function (k) { return Date.now() - (L[k].at || 0) < 60 * 864e5 }), G = {};
      return Promise.all(ks.map(function (k) { return fetch(base + "/invites/" + k + ".json").then(function (r) { return r.ok ? r.json() : null }).then(function (g) { if (g) G[k] = g }, function () {}) })).then(function () { draw(L, G) });
    }).catch(function () { draw(null) }) }
    $("invNew").addEventListener("click", function () {
      var who = $("invFor").value.trim().slice(0, 80);
      var c = ""; var A = "abcdefghjkmnpqrstuvwxyz23456789", R = new Uint32Array(24); crypto.getRandomValues(R); R.forEach(function (x) { c += A[x % A.length] });
      var th = window.SolSchoolTheme ? SolSchoolTheme.pick(ACC, PROF) : null;
      var inv = { school: ACC.school, by: ACC.uid, at: Date.now(), name: SCHOOL_NAME_H };
      if (th) { inv.color = th.c1; inv.color2 = th.c2 }
      mine().then(function (q) {
        return fetch(base + "/invites/" + c + ".json" + q, { method: "PUT", body: JSON.stringify(inv) }).then(function (r) { if (!r.ok) throw r.status; return fetch(solSchoolBase() + "/invites/" + c + ".json" + q, { method: "PUT", body: JSON.stringify({ at: inv.at, by: ACC.uid, for: who || null }) }) });
      }).then(function () { $("invFor").value = ""; load(); share(inviteMsg(who), linkOf(c)) },
        function (e) { toast(e === 401 || e === 403 ? "Invites need the new database rules turned on first (see the note from Solutions)." : "Couldn't make an invite. Check the connection.") });
    });
    load();
  })();
  if (ONLINE) {
    $("profPanel").hidden = false; $("pfColor2").value = /^#[0-9a-f]{6}$/i.test(PROF.color2 || "") ? PROF.color2 : (SCHOOL_DEF.color2 || "#ffffff"); $("pfSol").checked = !!PROF.solColors; $("pfName").value = SCHOOL_NAME_H; $("pfMascot").value = PROF.mascot || ""; $("pfColor").value = /^#[0-9a-f]{6}$/i.test(SCHOOL.color) ? SCHOOL.color : "#e0302a"; $("pfPrev").src = PROF.logo || ""; $("pfWho").textContent = (ACC.email || "") + " · school " + ACC.school;
    var newLogo = null;
    $("pfLogo").addEventListener("change", function () { var f = this.files[0]; if (!f) return; var img = new Image(), rd = new FileReader();
      rd.onload = function () { img.onload = function () { var c = document.createElement("canvas"), h = 160, w = Math.round(img.width * h / img.height); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h); newLogo = c.toDataURL("image/png"); $("pfPrev").src = newLogo; logoColors(c) }; img.src = rd.result }; rd.readAsDataURL(f) });
    // pull the school colors out of the logo: most common strong colors, ignoring white, black, grays and see-through pixels
    function logoColors(c) {
      var d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, m = {}, dark = 0, light = 0;
      var bgDark = d[3] > 200 && Math.max(d[0], d[1], d[2]) < 80, bgLight = d[3] > 200 && Math.min(d[0], d[1], d[2]) > 200;
      for (var i = 0; i < d.length; i += 16) {
        var r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3]; if (a < 200) continue;
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx - mn < 30) { if (mx < 60) dark++; else if (mn > 200) light++; continue }
        if (mx < 70 || mx - mn < 60) continue;
        var k = (r >> 4) + "," + (g >> 4) + "," + (b >> 4), o = m[k] || (m[k] = { n: 0, r: 0, g: 0, b: 0 }); o.n++; o.r += r; o.g += g; o.b += b;
      }
      var L = Object.keys(m).map(function (k) { var o = m[k]; return { n: o.n, r: o.r / o.n, g: o.g / o.n, b: o.b / o.n } }).sort(function (a, b) { return b.n - a.n });
      var picks = [];
      L.forEach(function (x) { if (picks.length >= 3 || (picks.length && x.n < picks[0].n * .12)) return; if (picks.every(function (p) { return Math.abs(p.r - x.r) + Math.abs(p.g - x.g) + Math.abs(p.b - x.b) > 120 })) picks.push(x) });
      // a school's second color is often black, white or gray: offer the main non-background neutral too
      var neut = (!bgDark && dark > light) || bgLight ? { r: 17, g: 17, b: 20 } : { r: 255, g: 255, b: 255 };
      var main = picks.length; picks.push({ r: 17, g: 17, b: 20 }, { r: 255, g: 255, b: 255 });
      var hex = function (x) { return "#" + [x.r, x.g, x.b].map(function (v) { return Math.round(v).toString(16).padStart(2, "0") }).join("") };
      var box = $("pfSw"); box.innerHTML = "";
      if (!picks.length) { box.innerHTML = "<span class='note'>No strong colors found in this logo. Pick them with the color boxes.</span>"; return }
      $("pfColor").value = hex(picks[0]); $("pfColor2").value = hex(main > 1 ? picks[1] : neut);
      box.innerHTML = "<span class='note' style='margin:0'>From the logo · tap to set:</span>";
      picks.forEach(function (x) { var h = hex(x); ["Primary", "Second"].forEach(function (lab, j) { var b = document.createElement("button"); b.className = "btn"; b.style.cssText = "font-size:12px;padding:4px 8px;display:inline-flex;gap:6px;align-items:center"; b.innerHTML = "<i style='width:18px;height:18px;border-radius:4px;background:" + h + ";display:inline-block;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)'></i>" + lab; b.addEventListener("click", function () { $(j ? "pfColor2" : "pfColor").value = h; previewTheme() }); box.appendChild(b) }) });
      previewTheme(); toast("Colors pulled from the logo. Tap Save profile to keep them.");
    }
    function previewTheme() { solTheme({ color: $("pfColor").value, color2: $("pfColor2").value, solColors: $("pfSol").checked }) }
    $("pfColor").addEventListener("input", previewTheme); $("pfColor2").addEventListener("input", previewTheme); $("pfSol").addEventListener("change", previewTheme);
    // Reset: back to the school's starting colors (or the last saved ones if it has no starting colors)
    $("pfReset").addEventListener("click", function () { $("pfColor").value = SCHOOL_DEF.color || (/^#[0-9a-f]{6}$/i.test(PROF.color || "") ? PROF.color : "#e0302a"); $("pfColor2").value = SCHOOL_DEF.color2 || (/^#[0-9a-f]{6}$/i.test(PROF.color2 || "") ? PROF.color2 : "#ffffff"); $("pfSol").checked = false; previewTheme(); toast("Colors reset. Tap Save profile to keep them.") });
    $("pfSave").addEventListener("click", function () {
      var prof = { name: $("pfName").value.trim() || SCHOOL_NAME_H, mascot: $("pfMascot").value.trim() || null, color: $("pfColor").value, color2: $("pfColor2").value, solColors: $("pfSol").checked || null, logo: newLogo || PROF.logo || null };
      solToken().then(function (t) { return fetch(solSchoolBase() + "/profile.json?auth=" + t, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(prof) }).then(function (r) {
        // public copy (name, colors, logo) so the school's own link can show its login page in its colors; skipped quietly until the rule is on
        if (r.ok) fetch(SOL_DB + "/pub/" + encodeURIComponent(ACC.school) + ".json?auth=" + t, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: prof.name, mascot: prof.mascot, color: prof.color, color2: prof.color2, solColors: prof.solColors, logo: prof.logo }) }).catch(function () {});
        return r }) }).then(function (r) { if (!r.ok) throw 0; var a = authGet(); a.profile = prof; authSet(a); toast("Profile saved. Reloading…"); setTimeout(function () { location.reload() }, 700) }, function () { toast("Couldn't save the profile") });
    });
  }
  // the school's season list lives with the school, so every staff login sees the same games
  if (ONLINE) solToken().then(function (t) {
    return fetch(solSchoolBase() + "/season.json?auth=" + t).then(function (r) { return r.json() }).then(function (v) {
      if (typeof v === "string" && v.length >= 16) { setSeason(v) }
      else { var k = seasonKey(true); return fetch(solSchoolBase() + "/season.json?auth=" + t, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(k) }) }
    });
  }).then(function () { if (!$("v-home").hidden) loadHome() }, function () {});
  (function () { var hm = $("hMode"); if (!hm) return; var dm = false; try { dm = sessionStorage.getItem("solutions-demo") === "1" } catch (e) {}
    if (dm || !ONLINE) { hm.hidden = true; return } try { localStorage.setItem("solutions-mode", "season") } catch (e) {}
    $("hModeOff").addEventListener("click", function () { try { localStorage.setItem("solutions-mode", "off") } catch (e) {} }) })();
  if (ONLINE) { $("navOut").hidden = false; $("navOut").addEventListener("click", function () { solLogout(); location.href = "index.html" });
    solToken().then(function (t) { return fetch(SOL_DB + "/admins/" + ACC.uid + ".json?auth=" + t).then(function (r) { return r.json() }) }).then(function (ok) { if (ok === true) { $("navAdm").hidden = false; try { localStorage.setItem("solutions-is-admin", "1"); if (window.SolNav) SolNav.draw() } catch (e) {} if ($("homeAdm")) $("homeAdm").hidden = false; if ($("allAdm")) $("allAdm").hidden = false; $("navOut").style.marginLeft = "12px" } }, function () {}) }
  $("schoolName").textContent = SCHOOL.name.toUpperCase(); document.documentElement.style.setProperty("--school", SCHOOL.color);
  $("hlGo").addEventListener("click", function () { var v = $("hlIn").value.trim(); if (v.length < 4) { toast("At least 4 letters or numbers"); return } seasonKey(true); S.lock = lockOf(v); lastIdx = null; save(); updateIndex(); $("hlIn").value = ""; toast("Game code set: " + v.toUpperCase()); setTimeout(loadHome, 600) });
  $("homeContinue").addEventListener("click", function () { if (!roleGet()) { roleOpen(); return } document.getElementById("t-chart").click() });
  function renderDirBtns() { var d = S.dir || {}; $("dirQ1").textContent = d.q1 === "L" ? "← Left" : "Right →"; var q3 = d.q3 || d.q1 || "R"; $("dirQ3").textContent = q3 === "L" ? "← Left" : "Right →" }
  $("dirQ1").addEventListener("click", function () { S.dir = S.dir || {}; S.dir.q1 = S.dir.q1 === "L" ? "R" : "L"; save(); renderAll(); renderDirBtns() });
  $("dirQ3").addEventListener("click", function () { S.dir = S.dir || {}; var cur = S.dir.q3 || S.dir.q1 || "R"; S.dir.q3 = cur === "L" ? "R" : "L"; save(); renderAll(); renderDirBtns() });
  document.getElementById("t-drives").addEventListener("click", renderDirBtns); renderDirBtns();
  $("scoutUse").addEventListener("click", function () { var pn = pendingScout(); if (pn) useScout(pn) });
  $("scoutSkip").addEventListener("click", function () { var pn = pendingScout(); if (pn) { S.scoutSkip = pn.at; save(); renderScoutBox() } });
  $("scoutBuiltin").addEventListener("click", function () { useScout(null) });
  $("scoutFile").addEventListener("change", function () {
    var f = this.files[0]; this.value = ""; if (!f) return;
    f.text().then(function (t) { var sc = JSON.parse(t); if (!sc || !sc.sits) throw new Error("bad"); useScout(sc) }).catch(function () { toast("That isn't a scout file from the Report Builder") });
  });
  document.getElementById("t-setup").addEventListener("click", renderScoutBox);
  $("lkClose").addEventListener("click", function () { $("lookModal").hidden = true });
  $("lkPrev").addEventListener("click", function () { openCell(+this.dataset.i, lookK) });
  $("lkNext").addEventListener("click", function () { openCell(+this.dataset.i, lookK) });
  $("ckClose").addEventListener("click", function () { $("clockModal").hidden = true });
  $("ckSet").addEventListener("click", function () {
    var m = String($("ckIn").value).trim().match(/^(\d{1,2})(?::(\d{1,2}))?$/); if (!m) { toast("Type the time like 7:30"); return }
    setClockNow((+m[1]) * 60 + (+(m[2] || 0))); $("clockModal").hidden = true; toast("Clock set " + fmtClock((+m[1]) * 60 + (+(m[2] || 0))));
  });
  document.querySelectorAll("#clockModal [data-d]").forEach(function (b) { b.addEventListener("click", function () {
    var cur = clockAt(S.cur.qtr, S.snaps.length).sec + (+b.dataset.d); setClockNow(cur); $("ckIn").value = fmtClock(Math.max(0, Math.min(QSEC, cur))); openClock() }) });
  $("ck2min").addEventListener("click", function () { setClockNow(120); openClock() });
  $("ck12").addEventListener("click", function () { setClockNow(QSEC); openClock() });
  ["ckRun", "ckStop"].forEach(function (id) { $(id).addEventListener("change", function () { S.clk = { run: Math.max(1, +$("ckRun").value || 25), stop: Math.max(0, +$("ckStop").value || 6) }; save(); renderAll(); openClock() }) });
  $("clkSet").addEventListener("click", function () {
    var m = String($("clkIn").value).trim().match(/^(\d{1,2})(?::(\d{1,2}))?$/); if (!m) { toast("Type the time like 7:30"); return }
    var sec = Math.min(720, (+m[1]) * 60 + (+(m[2] || 0))); setClockNow(sec);
    $("clkNote").textContent = "Set: " + m[1] + ":" + String(m[2] || 0).padStart(2, "0") + " left in " + (S.cur.qtr === 5 ? "OT" : "Q" + S.cur.qtr); toast("Clock set");
  });
  $("ceSec").addEventListener("change", function () { ceSel = +this.value; ceDelArm = null; renderCE() });
  $("ceSecName").addEventListener("change", function () { var v = this.value.trim().toUpperCase(); if (!v) return; ownSheet()[ceSel].name = v; ceSave("Box renamed") });
  $("ceSecForm").addEventListener("change", function () { ownSheet()[ceSel].form = this.value.trim().toUpperCase(); ceSave("Saved") });
  $("ceSecWhen").addEventListener("change", function () { ownSheet()[ceSel].key = this.value; ceSave("Saved") });
  $("ceSecDel").addEventListener("click", function () {
    if (ceDelArm !== "sec") { ceDelArm = "sec"; renderCE(); return }
    var sh = ownSheet(), name = sh[ceSel].name; sh.splice(ceSel, 1); ceSel = 0; ceDelArm = null; ceSave("Deleted " + name);
  });
  $("ceNew").addEventListener("input", cePreview);
  $("ceAdd").addEventListener("click", function () {
    var x = expandCall($("ceNew").value); if (!x.length) { toast("Type a play first"); return }
    var arr = ownSheet()[ceSel].plays, have = {}; arr.forEach(function (p) { have[p.t] = 1 });
    var c = $("ceNewC").value, n = 0; x.forEach(function (p) { if (have[p.t]) return; arr.push({ t: p.t, c: c, g: p.g }); n++ });
    $("ceNew").value = ""; cePreview(); ceSave(n ? "Added " + n + (n === 1 ? " play" : " plays") : "Already on the sheet");
  });
  $("ceNew").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("ceAdd").click() } });
  $("cbWhen").innerHTML = optList(CE_WHEN, "");
  $("cbType").addEventListener("change", function () { var sit = this.value === "sit"; $("cbFormL").hidden = sit; $("cbWhenL").hidden = !sit });
  $("cbAdd").addEventListener("click", function () {
    var name = $("cbName").value.trim().toUpperCase(); if (!name) { toast("Name the box"); return }
    var sit = $("cbType").value === "sit", sec = sit ? { name: name, kind: "sit", key: $("cbWhen").value, plays: [] } : { name: name, kind: "form", form: ($("cbForm").value.trim() || name).toUpperCase(), plays: [] };
    var sh = ownSheet(); if (sit) sh.push(sec); else { var firstSit = sh.findIndex(function (x) { return x.kind === "sit" }); sh.splice(firstSit < 0 ? sh.length : firstSit, 0, sec) }
    ceSel = sh.indexOf(sec); $("cbName").value = ""; $("cbForm").value = ""; ceSave("Added box " + name);
  });
  csWire();
  $("ceReset").addEventListener("click", function () {
    if (ceDelArm !== "reset") { ceDelArm = "reset"; this.textContent = "Tap again to reset the whole sheet"; return }
    ceDelArm = null; this.textContent = "Reset to the built-in sheet"; delete S.sheet; ceSel = 0; ceSave("Call sheet reset");
  });
  $("ngGo").addEventListener("click", startGame);
  $("gamesShare").addEventListener("click", function () { $("syncShare").click() });
  $("syncNew").addEventListener("click", function () { $("syncCode").value = newCode() });
  $("syncGo").addEventListener("click", function () {
    var url = cleanUrl($("syncUrl").value), code = $("syncCode").value.trim();
    if (!/firebaseio\.com|firebasedatabase\.app/.test(url)) { toast("Paste the database URL from Firebase (ends in firebaseio.com or firebasedatabase.app)"); return }
    if (code.length < 16 || /[.#$\[\]\/]/.test(code)) { toast("Game code needs 16+ letters or numbers. Tap New game code."); return }
    $("syncUrl").value = url; connectSync({ url: url, code: code });
  });
  $("syncUseRemote").addEventListener("click", function () { $("syncChoice").hidden = true; connectSync(SY.cfg, false) });
  $("syncUseLocal").addEventListener("click", function () { $("syncChoice").hidden = true; connectSync(SY.cfg, true) });
  $("syncOff").addEventListener("click", disconnectSync);
  $("syncShare").addEventListener("click", function () {
    var l = shareLink(); if (!l) { toast("Connect first"); return }
    var box = $("syncLinkOut"); box.value = l; box.hidden = false;
    try { navigator.clipboard.writeText(l).then(function () { toast("Share link copied") }, function () { box.focus(); box.select(); toast("Selected. Copy it and text it to your staff.") }) } catch (e) { box.focus(); box.select() }
  });
  $("pSync").addEventListener("click", function () { document.getElementById("t-setup").click(); setTimeout(function () { $("syncPanel").scrollIntoView({ behavior: "smooth" }) }, 50) });
  window.addEventListener("online", function () { if (SY.cfg) { openStream(); schedulePush() } });

  buildChips(); renderAll();
  if ($("wpNote")) $("wpNote").textContent = "Starts even: 24 points a side. Set your expected points and theirs (their average points per game) before kickoff. Both update live from tonight's drives.";
  if (ONLINE) loadSched();
  (function initSync() {
    var q = {}; try { location.search.replace(/^\?/, "").split("&").forEach(function (kv) { if (!kv) return; var i = kv.indexOf("="); q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)) }) } catch (e) {}
    if (q.season) setSeason(q.season);
    // A staff link only brings the season and database. It never switches this device's game:
    // games open from Home with their game code.
    var cfg = syncCfg(), linked = !!(q.db || q.game || q.season);
    if (q.db) { try { localStorage.setItem(SYNC_KEY + "-db", cleanUrl(q.db)) } catch (e) {} }
    if (linked) { try { history.replaceState(null, "", location.pathname) } catch (e) {} }
    if (q.game && (!cfg || cfg.code !== q.game)) HOME.open = q.game;
    if (!cfg) { $("syncUrl").value = (q.db && cleanUrl(q.db)) || DEFAULT_DB; $("syncCode").value = newCode(); document.getElementById("t-home").click(); return }
    $("syncUrl").value = cfg.url; $("syncCode").value = cfg.code;
    connectSync(cfg);
    var lu = 0; try { lu = +localStorage.getItem("cardinals-last-used" + NS) || 0 } catch (e) {}
    if (linked || Date.now() - lu > 4 * 3600000) document.getElementById("t-home").click();
  })();
})();
