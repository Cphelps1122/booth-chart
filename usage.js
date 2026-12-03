// Anonymous usage counts: one +1 per event per browser tab session. No names, emails, schools or IDs are sent.
// Counts live at /usage/<day>/<event> and only admins can read them (admin.html > Usage).
(function () {
  var DB = (window.SOL && window.SOL.db) || "https://cardinal-booth-default-rtdb.firebaseio.com";
  function day() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) }
  function clean(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) }
  function count(ev) {
    ev = clean(ev); if (!ev || /^(localhost|127\.|file)/.test(location.hostname || "file")) return;
    var k = "sol-usage-" + ev;
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1") } catch (e) { }
    try { fetch(DB + "/usage/" + day() + "/" + ev + ".json", { method: "PUT", body: JSON.stringify({ ".sv": { increment: 1 } }), keepalive: true }).catch(function () { }) } catch (e) { }
  }
  window.solCount = count;
  var page = clean((location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "")) || "index";
  var demo = /[?&]demo=1/.test(location.search); try { demo = demo || sessionStorage.getItem("solutions-demo") === "1" } catch (e) { }
  count((demo ? "demo_page_" : "page_") + page);
  function hash() { var m = /(?:role|go)=([a-z0-9]+)/i.exec(location.hash); if (m) count((demo ? "demo_" : "") + (/role=/.test(location.hash) ? "role_" : "go_") + m[1]) }
  hash(); window.addEventListener("hashchange", hash);
})();
