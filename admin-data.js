// Admin > Data: every coach session from login to log out (what gets used, how, on what device, for how long),
// and Admin > Problems: the notes coaches send with Report a problem. Reads /act and /problems (admins only).
(function () {
  var K = window.AdminKit; if (!K) return;
  var $ = function (i) { return document.getElementById(i) }, esc = K.esc;
  var D = { days: 7, school: "", user: "", raw: null, open: {} };
  var FEATURES = [["app", "Home"], ["app#go=week", "This week"], ["app#go=settings", "Settings"], ["app#go=report", "OC report"], ["app#go=games", "Games"], ["app#go=reels", "Film & reels"], ["app#go=export", "Exports"],
    ["app#role=chart", "Offense charter"], ["app#role=theird", "Their defense"], ["app#role=oc", "Offensive coordinator"], ["app#role=hc", "Head coach"], ["app#role=film", "Film camera"],
    ["defense", "Defense chart"], ["hub", "Reports"], ["reports", "Report builder / Pregame Sim"], ["mock", "Mock game"], ["quizzes", "Player quizzes"], ["impact", "How did we do?"], ["stats", "Stats"], ["scout", "Scout PDFs"], ["film", "Film quiz"], ["track", "Tracking"]];
  var NICE = {}; FEATURES.forEach(function (f) { NICE[f[0]] = f[1] });
  function nice(p) { return NICE[p] || NICE[p.split("#")[0]] && (NICE[p.split("#")[0]] + (p.indexOf("#") > 0 ? " · " + p.split("#")[1].replace(/^(go|role)=/, "") : "")) || p }
  function dstr(t) { var d = new Date(t); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) }
  function dur(ms) { var m = Math.round(ms / 60000); return m < 1 ? "<1 min" : m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min" }
  function when(t) { return new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) }
  var KIND = { login: "Logged in", open: "Opened page", view: "Switched view", tap: "Tapped", role: "Picked role", pick: "Picked", away: "Left the app", back: "Came back", leave: "Closed page", logout: "Logged out", error: "Error", report: "Reported a problem", tour: "Tour" };

  function load() {
    var from = dstr(Date.now() - (D.days - 1) * 864e5);
    $("daBody").innerHTML = "<p class='mute'>Loading…</p>";
    K.token().then(function (t) { return fetch(K.db + "/act.json?orderBy=%22$key%22&startAt=%22" + from + "%22&auth=" + encodeURIComponent(t)) }).then(function (r) { return r.json() }).then(function (j) {
      if (j && j.error) throw new Error(/denied/i.test(j.error) ? "Turn on the new database rules first (database.rules.json)." : j.error);
      D.raw = j || {}; draw();
    }).catch(function (e) { $("daBody").innerHTML = "<p class='mute'>Couldn't load: " + esc(e.message || e) + "</p>" });
  }
  // flatten /act/<day>/<school>/<uid>/<session> into sessions with sorted events and time spent per page
  function sessions() {
    var out = [];
    Object.keys(D.raw).forEach(function (day) { var S = D.raw[day] || {}; Object.keys(S).forEach(function (sc) { var U = S[sc] || {}; Object.keys(U).forEach(function (u) { var X = U[u] || {}; Object.keys(X).forEach(function (sid) {
      var s = X[sid] || {}, m = s.meta || {}, ev = [].concat.apply([], Object.keys(s.ev || {}).map(function (k) { var v = s.ev[k]; return v && v.t ? [v] : Object.keys(v || {}).map(function (j) { return v[j] }) })).filter(function (e) { return e && e.t }).sort(function (a, b) { return a.t - b.t });
      ev = ev.filter(function (e, i) { return !(e.k === "away" && ((ev[i + 1] && ev[i + 1].k === "leave" && ev[i + 1].t - e.t < 3000) || (ev[i - 1] && ev[i - 1].k === "leave" && e.t - ev[i - 1].t < 3000))) });
      var start = m.start || (ev[0] && ev[0].t) || 0, end = Math.max(m.last || 0, ev.length ? ev[ev.length - 1].t : 0);
      var time = {}, active = 0;
      for (var i = 0; i < ev.length; i++) { var e = ev[i]; if (e.k === "away" || e.k === "logout") continue; var nx = ev[i + 1] ? ev[i + 1].t : e.t + 30e3, g = Math.min(nx - e.t, 5 * 60e3); if (g > 0) { time[e.p] = (time[e.p] || 0) + g; active += g } }
      out.push({ day: day, school: sc, uid: u, sid: sid, email: m.email || u, device: m.device || {}, start: start, end: end, ev: ev, time: time, active: active, out: ev.some(function (e) { return e.k === "logout" }) });
    }) }) }) });
    return out.filter(function (s) { return (!D.school || s.school === D.school) && (!D.user || s.uid === D.user) }).sort(function (a, b) { return b.start - a.start });
  }
  function table(head, rows, empty) { return "<div class='wrap'><table><thead><tr>" + head.map(function (h) { return "<th>" + h + "</th>" }).join("") + "</tr></thead><tbody>" + (rows.length ? rows.join("") : "<tr><td class='mute' colspan='" + head.length + "'>" + (empty || "Nothing yet.") + "</td></tr>") + "</tbody></table></div>" }
  function bar(v, max) { return "<span style='display:inline-block;height:8px;border-radius:4px;background:var(--ice);vertical-align:middle;width:" + Math.max(2, Math.round(80 * v / (max || 1))) + "px'></span>" }
  function draw() {
    var L = sessions(), schools = {};
    Object.keys(D.raw).forEach(function (d) { Object.keys(D.raw[d] || {}).forEach(function (s) { schools[s] = 1 }) });
    $("daSchool").innerHTML = "<option value=''>All schools</option>" + Object.keys(schools).sort().map(function (s) { return "<option value=\"" + esc(s) + "\"" + (s === D.school ? " selected" : "") + ">" + esc(s) + "</option>" }).join("");
    var tours = {}, users = {}, feat = {}, taps = {}, errs = {}, devs = {}, hours = {}, total = 0, ntap = 0, nerr = 0;
    L.forEach(function (s) {
      var u = users[s.uid] = users[s.uid] || { email: s.email, school: s.school, n: 0, time: 0, last: 0, pages: {}, devs: {} };
      u.n++; u.time += s.active; u.last = Math.max(u.last, s.end); total += s.active;
      var dv = [s.device.type, s.device.os, s.device.browser].filter(Boolean).join(" · ") || "unknown"; u.devs[dv] = 1; devs[dv] = (devs[dv] || 0) + 1;
      if (s.device.homeScreen) devs["(opened from Home Screen)"] = (devs["(opened from Home Screen)"] || 0) + 1;
      Object.keys(s.time).forEach(function (p) { var f = feat[p] = feat[p] || { opens: 0, users: {}, time: 0 }; f.time += s.time[p]; f.users[s.uid] = 1; u.pages[p] = (u.pages[p] || 0) + s.time[p] });
      s.ev.forEach(function (e) {
        if (e.k === "open" || e.k === "view") { var f = feat[e.p] = feat[e.p] || { opens: 0, users: {}, time: 0 }; f.opens++; f.users[s.uid] = 1 }
        if (e.k === "tap" || e.k === "role" || e.k === "pick") { ntap++; var key = nice(e.p) + " › " + (e.d || ""); taps[key] = (taps[key] || 0) + 1 }
        if (e.k === "tour") { var m = /^(.*?): (started|done|skipped|closed|refresher)/.exec(e.d || ""), tn = m ? m[1] : (e.d || "").split(":")[0]; var tr = tours[tn] = tours[tn] || { started: {}, done: {}, skipped: {} };
          if (/started/.test(e.d)) tr.started[s.uid] = 1; else if (/done/.test(e.d)) tr.done[s.uid] = 1; else if (/skipped|closed/.test(e.d)) tr.skipped[s.uid] = 1; else if (/^refresher/.test(e.d)) { tours["Refresher check-ins"] = tours["Refresher check-ins"] || { started: {}, done: {}, skipped: {} }; var rc = tours["Refresher check-ins"]; if (/offered/.test(e.d)) rc.started[s.uid] = 1; else if (/tour|howto/.test(e.d)) rc.done[s.uid] = 1; else rc.skipped[s.uid] = 1 } }
        if (e.k === "error") { nerr++; errs[e.d] = errs[e.d] || { n: 0, page: e.p, last: 0 }; errs[e.d].n++; errs[e.d].last = Math.max(errs[e.d].last, e.t) }
        var d = new Date(e.t), hk = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]; hours[hk] = hours[hk] || [0, 0, 0, 0]; hours[hk][d.getHours() < 12 ? 0 : d.getHours() < 17 ? 1 : d.getHours() < 21 ? 2 : 3]++;
      });
    });
    var nu = Object.keys(users).length, fmax = 0, F = Object.keys(feat).sort(function (a, b) { return feat[b].time - feat[a].time }); F.forEach(function (p) { fmax = Math.max(fmax, feat[p].time) });
    var tile = function (v, l) { return "<div style='flex:1 1 120px;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px'><div style='font:800 24px Inter'>" + v + "</div><div class='mute'>" + l + "</div></div>" };
    var never = FEATURES.filter(function (f) { return !Object.keys(feat).some(function (p) { return p === f[0] || (f[0].indexOf("#") < 0 && p.split("#")[0] === f[0] && f[0] !== "app") }) }).map(function (f) { return f[1] });
    var T = Object.keys(taps).sort(function (a, b) { return taps[b] - taps[a] }).slice(0, 40), tmax = T.length ? taps[T[0]] : 1;
    var h = "";
    h += "<div style='display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px'>" + tile(nu, "coaches active") + tile(L.length, "sessions") + tile(dur(total), "time in the app") + tile(L.length ? dur(total / L.length) : "–", "average session") + tile(ntap, "taps") + tile(nerr, "errors") + "</div>";
    h += "<h3>What gets used</h3><p class='mute'>Time is counted while a coach is on that screen (gaps over 5 minutes and time away from the app don't count).</p>" +
      table(["Screen", "Opened", "Coaches", "Time", ""], F.map(function (p) { var f = feat[p]; return "<tr><td>" + esc(nice(p)) + "</td><td>" + f.opens + "</td><td>" + Object.keys(f.users).length + "</td><td>" + dur(f.time) + "</td><td>" + bar(f.time, fmax) + "</td></tr>" }), "No activity in this range yet.");
    h += "<p class='mute' style='margin-top:6px'><b>Not opened in this range:</b> " + (never.length ? esc(never.join(", ")) : "everything got used") + "</p>";
    h += "<h3>Most tapped</h3>" + table(["Screen › button", "Taps", ""], T.map(function (k) { return "<tr><td>" + esc(k) + "</td><td>" + taps[k] + "</td><td>" + bar(taps[k], tmax) + "</td></tr>" }));
    h += "<h3>Coaches</h3>" + table(["Coach", "School", "Sessions", "Time", "Last seen", "Uses most", "Devices", ""], Object.keys(users).sort(function (a, b) { return users[b].last - users[a].last }).map(function (k) { var u = users[k], top = Object.keys(u.pages).sort(function (a, b) { return u.pages[b] - u.pages[a] }).slice(0, 3).map(nice).join(", ");
      return "<tr><td>" + esc(u.email) + "</td><td>" + esc(u.school) + "</td><td>" + u.n + "</td><td>" + dur(u.time) + "</td><td>" + when(u.last) + "</td><td>" + esc(top) + "</td><td>" + esc(Object.keys(u.devs).join("; ")) + "</td><td><button class=\"g\" data-dau=\"" + esc(k) + "\">" + (D.user === k ? "Show all" : "Only this coach") + "</button></td></tr>" }));
    h += "<h3>Devices</h3>" + table(["Device", "Sessions"], Object.keys(devs).sort(function (a, b) { return devs[b] - devs[a] }).map(function (k) { return "<tr><td>" + esc(k) + "</td><td>" + devs[k] + "</td></tr>" }));
    h += "<h3>When they use it</h3>" + table(["Day", "Morning", "Afternoon", "Evening (5–9)", "Late"], ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (d) { var r = hours[d] || [0, 0, 0, 0]; return "<tr><td>" + d + "</td>" + r.map(function (v) { return "<td>" + (v || "") + "</td>" }).join("") + "</tr>" }));
    var cnt = function (o) { return Object.keys(o).length };
    h += "<h3>Tours <span class='mute'>coaches who started, finished or skipped each one</span></h3>" + table(["Tour", "Started", "Finished", "Skipped"], Object.keys(tours).sort(function (a, b) { return cnt(tours[b].started) - cnt(tours[a].started) }).map(function (k) { var t = tours[k];
      return "<tr><td>" + esc(k) + (k === "Refresher check-ins" ? " <span class='mute'>(offered · took one · said no)</span>" : "") + "</td><td>" + cnt(t.started) + "</td><td>" + cnt(t.done) + "</td><td>" + cnt(t.skipped) + "</td></tr>" }), "No tours in this range yet.");
    h += "<h3>Errors coaches hit</h3>" + table(["Error", "Screen", "Times", "Last"], Object.keys(errs).sort(function (a, b) { return errs[b].n - errs[a].n }).map(function (k) { var e = errs[k]; return "<tr><td>" + esc(k) + "</td><td>" + esc(nice(e.page)) + "</td><td>" + e.n + "</td><td>" + when(e.last) + "</td></tr>" }), "No errors. 👍");
    h += "<h3>Sessions <span class='mute'>login to log out · tap one for every step</span></h3>" + table(["Started", "Coach", "School", "Device", "Length", "Taps", "Ended"], L.slice(0, 150).map(function (s) {
      var key = s.day + "/" + s.sid, open = D.open[key], n = s.ev.filter(function (e) { return e.k === "tap" || e.k === "role" }).length;
      var row = "<tr style='cursor:pointer' data-das=\"" + esc(key) + "\"><td>" + (open ? "▾ " : "▸ ") + when(s.start) + "</td><td>" + esc(s.email) + "</td><td>" + esc(s.school) + "</td><td>" + esc([s.device.type, s.device.os].filter(Boolean).join(" · ")) + "</td><td>" + dur(s.active) + "</td><td>" + n + "</td><td>" + (s.out ? "Logged out" : "Closed / still open") + "</td></tr>";
      if (open) row += "<tr><td colspan='7' style='background:var(--bg)'>" + s.ev.map(function (e) { return "<div style='display:flex;gap:10px;padding:2px 0;font-size:13px" + (e.k === "error" ? ";color:var(--bad)" : "") + "'><span class='mute' style='min-width:70px'>" + new Date(e.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) + "</span><b style='min-width:110px'>" + esc(KIND[e.k] || e.k) + "</b><span style='min-width:140px'>" + esc(nice(e.p)) + "</span><span>" + esc(e.d || "") + "</span></div>" }).join("") + "</td></tr>";
      return row }), "No sessions in this range yet.");
    $("daBody").innerHTML = h;
  }
  function csv() {
    var rows = [["time", "school", "coach", "device", "session", "what", "screen", "detail"]];
    sessions().forEach(function (s) { s.ev.forEach(function (e) { rows.push([new Date(e.t).toISOString(), s.school, s.email, [s.device.type, s.device.os, s.device.browser].join(" "), s.sid, KIND[e.k] || e.k, nice(e.p), e.d || ""]) }) });
    var b = new Blob([rows.map(function (r) { return r.map(function (v) { v = String(v).replace(/^[=+\-@]/, "'$&"); return /[",\n]/.test(v) ? "\"" + v.replace(/"/g, "\"\"") + "\"" : v }).join(",") }).join("\n")], { type: "text/csv" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "solutions-activity-" + dstr(Date.now()) + ".csv"; a.click();
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-dad],[data-das],[data-dau],#daCsv,#daRe"); if (!t) return;
    if (t.dataset.dad) { D.days = +t.dataset.dad; document.querySelectorAll("[data-dad]").forEach(function (b) { b.classList.toggle("pri", b === t) }); load() }
    else if (t.dataset.das) { D.open[t.dataset.das] = !D.open[t.dataset.das]; draw() }
    else if (t.dataset.dau) { D.user = D.user === t.dataset.dau ? "" : t.dataset.dau; draw() }
    else if (t.id === "daCsv") csv(); else if (t.id === "daRe") load();
  });
  document.addEventListener("change", function (e) { if (e.target.id === "daSchool") { D.school = e.target.value; D.user = ""; draw() } });

  // ---------- Problems ----------
  var P = { show: "open", raw: {} };
  function pload() {
    $("prBody").innerHTML = "<p class='mute'>Loading…</p>";
    K.api("problems").then(function (j) { P.raw = j || {}; pdraw() }, function (e) { $("prBody").innerHTML = "<p class='mute'>Couldn't load: " + esc(/denied|401|403/i.test(e.message) ? "turn on the new database rules first." : e.message) + "</p>" });
  }
  function pdraw() {
    var ks = Object.keys(P.raw).filter(function (k) { return P.raw[k] && (P.show === "all" || (P.raw[k].status || "open") === P.show) }).sort(function (a, b) { return P.raw[b].at - P.raw[a].at });
    var nOpen = Object.keys(P.raw).filter(function (k) { return P.raw[k] && (P.raw[k].status || "open") === "open" }).length;
    var tab = document.querySelector("nav.tabs button[data-t=problems]"); if (tab) tab.textContent = "Problems" + (nOpen ? " (" + nOpen + ")" : "");
    $("prBody").innerHTML = ks.length ? ks.map(function (k) { var r = P.raw[k], dv = r.device || {};
      return "<div class='card' style='background:var(--bg)'><div style='display:flex;flex-wrap:wrap;gap:8px;align-items:baseline'><b>" + esc(r.email) + "</b><span class='mute'>" + esc(r.school) + " · " + when(r.at) + " · " + esc(r.page) + " · " + esc([dv.type, dv.os, dv.browser].filter(Boolean).join(" ") || dv.ua || "") + " · " + esc(r.size || "") + "</span><span style='margin-left:auto'>" +
        ((r.status || "open") === "open" ? "<button class=\"b\" data-prf=\"" + k + "\">Mark fixed</button> " : "<span class='mute'>Fixed ✓</span> <button class=\"g\" data-pro=\"" + k + "\">Reopen</button> ") + "<button class=\"g\" data-prd=\"" + k + "\">Delete</button></span></div>" +
        "<p style='white-space:pre-wrap;margin:8px 0'>" + esc(r.note) + "</p>" + (r.shot ? "<a href=\"" + esc(r.shot) + "\" target='_blank' rel='noopener'><img src=\"" + esc(r.shot) + "\" alt='Screenshot' style='max-width:260px;max-height:220px;border-radius:8px;border:1px solid var(--line)'></a>" : "") +
        (r.trail && r.trail.length ? "<details style='margin-top:6px'><summary class='mute'>Last " + r.trail.length + " steps before sending</summary>" + r.trail.map(function (e) { return "<div style='font-size:13px'><span class='mute'>" + new Date(e.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) + "</span> <b>" + esc(KIND[e.k] || e.k) + "</b> " + esc(nice(e.p)) + " " + esc(e.d || "") + "</div>" }).join("") + "</details>" : "") + "</div>" }).join("")
      : "<p class='mute'>" + (P.show === "open" ? "No open problems. 👍" : "Nothing here.") + "</p>";
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-prs],[data-prf],[data-pro],[data-prd]"); if (!t) return;
    if (t.dataset.prs) { P.show = t.dataset.prs; document.querySelectorAll("[data-prs]").forEach(function (b) { b.classList.toggle("pri", b === t) }); pdraw(); return }
    var k = t.dataset.prf || t.dataset.pro || t.dataset.prd;
    if (t.dataset.prd) { if (!confirm("Delete this problem report?")) return; K.api("problems/" + k, "DELETE").then(function () { delete P.raw[k]; pdraw() }, function (er) { K.toast(er.message, 1) }); return }
    var st = t.dataset.prf ? "fixed" : "open"; K.api("problems/" + k + "/status", "PUT", st).then(function () { P.raw[k].status = st; pdraw() }, function (er) { K.toast(er.message, 1) });
  });
  window.AdminData = { load: function () { if (!D.raw) load(); else draw() }, problems: pload };
  pload();
})();
