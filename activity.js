// Coach activity log, from login to logout, for the owner's Admin > Data page.
// Only for logged-in coaches (never players taking quizzes, never demo visitors). Records which pages and views are
// opened, which buttons are tapped (their label, never anything typed), roles picked, time spent, device, errors and log out.
// Stored at /act/<day>/<school>/<uid>/<session>: meta + events. Only admins can read it.
(function () {
  var AUTH_KEY = "solutions-auth-v1", SID_KEY = "sol-act-sid";
  var DB = (window.SOL_CONFIG && window.SOL_CONFIG.db) || "https://cardinal-booth-default-rtdb.firebaseio.com";
  var KEY = (window.SOL_CONFIG && window.SOL_CONFIG.apiKey) || "AIzaSyDm0t01_w92gL5sm4_1RnVLip7xWkjb9ME";
  function auth() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || "null") } catch (e) { return null } }
  var demo = false; try { demo = /[?&]demo=1/.test(location.search) || sessionStorage.getItem("solutions-demo") === "1" } catch (e) {}
  var A = auth();
  if (demo || !A || !A.school || !A.uid || (/^(localhost|127\.)/.test(location.hostname) && !window.SOL_TEST) || location.protocol === "file:") { window.solAct = function () {}; window.solActTrail = function () { return [] }; return }
  function day(t) { var d = new Date(t); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) }
  function dev() {
    var u = navigator.userAgent || "", w = screen.width, h = screen.height, touch = navigator.maxTouchPoints > 1;
    var os = /iphone/i.test(u) ? "iPhone" : /ipad/i.test(u) || (/macintosh/i.test(u) && touch) ? "iPad" : /android/i.test(u) ? "Android" : /windows/i.test(u) ? "Windows" : /mac os/i.test(u) ? "Mac" : /cros/i.test(u) ? "Chromebook" : /linux/i.test(u) ? "Linux" : "Other";
    var type = os === "iPhone" || (os === "Android" && /mobile/i.test(u)) ? "phone" : os === "iPad" || os === "Android" ? "tablet" : "computer";
    var br = /edg\//i.test(u) ? "Edge" : /crios|chrome/i.test(u) ? "Chrome" : /fxios|firefox/i.test(u) ? "Firefox" : /safari/i.test(u) ? "Safari" : "Other";
    var app = false; try { app = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches } catch (e) {}
    return { type: type, os: os, browser: br, screen: Math.min(w, h) + "x" + Math.max(w, h), homeScreen: app };
  }
  // one session per tab from login (or first page) until log out or the tab closes
  var sess = null; try { sess = JSON.parse(sessionStorage.getItem(SID_KEY) || "null") } catch (e) {}
  var fresh = !sess || sess.uid !== A.uid;
  if (fresh) { sess = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), start: Date.now(), uid: A.uid }; try { sessionStorage.setItem(SID_KEY, JSON.stringify(sess)) } catch (e) {} }
  var base = DB + "/act/" + day(sess.start) + "/" + encodeURIComponent(A.school) + "/" + encodeURIComponent(A.uid) + "/" + sess.id;
  var page = (location.pathname.split("/").pop() || "app.html").replace(/\.html$/, "") || "app";
  var Q = [], trail = [], pageStart = Date.now(), visStart = Date.now(), visible = 0;
  try { trail = JSON.parse(sessionStorage.getItem("sol-act-trail") || "[]") } catch (e) {}
  function log(k, d) {
    var e = { t: Date.now(), k: k, p: page + (location.hash && /^#(go|role)=/.test(location.hash) ? location.hash : "") };
    if (d != null && d !== "") e.d = String(d).slice(0, 120);
    Q.push(e); trail.push(e); if (trail.length > 40) trail = trail.slice(-40);
    try { sessionStorage.setItem("sol-act-trail", JSON.stringify(trail)) } catch (x) {}
    clearTimeout(log.tm); if (Q.length >= 25) flush(); else log.tm = setTimeout(function () { flush() }, 2000);
  }
  // a fresh token when the saved one is about to run out (same refresh the app uses)
  function token() {
    var a = auth(); if (!a) return Promise.reject();
    if (a.idToken && a.exp > Date.now() + 60e3) return Promise.resolve(a.idToken);
    return fetch("https://securetoken.googleapis.com/v1/token?key=" + KEY, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(a.refreshToken) })
      .then(function (r) { return r.json() }).then(function (j) { if (!j.id_token) throw 0; a.idToken = j.id_token; a.refreshToken = j.refresh_token; a.exp = Date.now() + (+j.expires_in || 3600) * 1000; localStorage.setItem(AUTH_KEY, JSON.stringify(a)); return a.idToken });
  }
  var tok = A.idToken && A.exp > Date.now() + 60e3 ? A.idToken : null;
  function send(path, method, body, keep) { var go = function (t) { tok = t; return fetch(base + path + ".json?auth=" + encodeURIComponent(t), { method: method, body: JSON.stringify(body), keepalive: !!keep }) }; return tok ? go(tok).catch(function () {}) : token().then(go).catch(function () {}) }
  function flush(leaving) {
    if (!Q.length) return; var batch = Q; Q = [];
    var obj = {}; batch.forEach(function (e, i) { obj[e.t.toString(36) + "_" + Math.random().toString(36).slice(2, 6) + i] = e });
    // a page that is closing can't wait for a normal request: hand the batch to the browser to deliver (Admin flattens it)
    if (leaving && tok && navigator.sendBeacon) { try { if (navigator.sendBeacon(base + "/ev.json?auth=" + encodeURIComponent(tok), JSON.stringify(obj))) return } catch (e) {} }
    send("/ev", "PATCH", obj, leaving);
    send("/meta/last", "PUT", Date.now(), leaving);
  }
  if (fresh) send("/meta", "PUT", { start: sess.start, last: Date.now(), email: A.email || "", school: A.school, device: dev() });
  var how = null; try { how = sessionStorage.getItem("sol-act-login"); sessionStorage.removeItem("sol-act-login") } catch (e) {}
  if (how) log("login", how);
  log("open", document.title);
  window.addEventListener("hashchange", function () { log("view", (location.hash || "#home").replace(/^#(go|role)=/, "")) });
  // taps: the label on the button or link, plus the role or page it goes to
  document.addEventListener("click", function (e) {
    var el = e.target.closest && e.target.closest("button,a[href],[role=button],summary,select,input[type=checkbox],input[type=radio],label");
    if (!el || el.closest("[data-act-skip]")) return;
    var lab = (el.getAttribute("aria-label") || el.innerText || el.title || el.value || el.id || el.tagName).replace(/\s+/g, " ").trim().slice(0, 60);
    if (el.matches("input[type=text],input[type=email],input[type=password],textarea")) return;
    var extra = el.dataset && (el.dataset.role || el.dataset.go || el.dataset.door); var href = el.getAttribute && el.getAttribute("href");
    if (el.dataset && el.dataset.role) log("role", el.dataset.role);
    if (/^log ?out$/i.test(lab)) { log("logout", ""); flush(true); try { sessionStorage.removeItem(SID_KEY); sessionStorage.removeItem("sol-act-trail") } catch (x) {} return }
    log("tap", lab + (extra ? " [" + extra + "]" : href && !/^#/.test(href) ? " → " + href.split("?")[0] : ""));
  }, true);
  document.addEventListener("change", function (e) { var el = e.target; if (el && el.tagName === "SELECT") log("pick", (el.getAttribute("aria-label") || el.id || "list") + ": " + (el.options[el.selectedIndex] || {}).text) }, true);
  window.addEventListener("error", function (e) { log("error", (e.message || "error") + " @" + String(e.filename || "").split("/").pop() + ":" + e.lineno) });
  window.addEventListener("unhandledrejection", function (e) { var m = e.reason && (e.reason.message || e.reason); if (m && typeof m === "string") log("error", "promise: " + m) });
  // time actually looking at the page (not just open in a background tab)
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { visible += Date.now() - visStart; log("away", Math.round((Date.now() - visStart) / 1000) + "s"); flush(true) } else { visStart = Date.now(); log("back", "") }
  });
  window.addEventListener("pagehide", function () { var on = visible + (document.hidden ? 0 : Date.now() - visStart); log("leave", Math.round(on / 1000) + "s on page"); flush(true) });
  setInterval(function () { flush() }, 15000);
  window.solAct = log; window.solActTrail = function () { return trail.slice() }; window.solActToken = token; window.solActDevice = dev;
})();
