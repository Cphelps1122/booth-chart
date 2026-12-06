// School theme: once a coach logs in, the whole app wears that school's colors instead of the Solutions green.
// Loaded in the <head> of every coach page so the colors are set before anything draws (no green flash).
// Colors come from the school profile (Settings > School profile). A school can switch back to Solutions colors there.
(function () {
  var AUTH_KEY = "solutions-auth-v1";
  // starting colors for schools that haven't picked their own yet
  var DEFAULTS = { melissa: { color: "#C8102E", color2: "#FFFFFF" } };
  var VARS = ["--brand", "--on-brand", "--brand-txt", "--brand2", "--brand-soft", "--school", "--red", "--on-school", "--school2", "--hi", "--ice", "--school-hi", "--on-hi"];
  function hex(h) { return /^#[0-9a-f]{6}$/i.test(h || "") }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] }
  function toHex(a) { return "#" + a.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0") }).join("") }
  function lum(h) { var f = function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }, c = rgb(h); return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]) }
  function mix(h, to, t) { var a = rgb(h), b = rgb(to); return toHex(a.map(function (v, i) { return v + (b[i] - v) * t })) }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
  function auth() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || "null") } catch (e) { return null } }
  // which two colors a school uses, or null for Solutions colors
  function pick(a, prof) {
    if (!a || !a.school) return null;
    var p = prof || a.profile || {}; if (p.solColors) return null;
    var d = DEFAULTS[a.school] || {};
    var c1 = hex(p.color) ? p.color : d.color; if (!hex(c1)) return null;
    var c2 = hex(p.color2) ? p.color2 : (hex(d.color2) ? d.color2 : c1);
    return { c1: c1, c2: c2 };
  }
  function apply(t) {
    var r = document.documentElement.style;
    if (!t) { VARS.forEach(function (v) { r.removeProperty(v) }); document.documentElement.removeAttribute("data-school-theme"); return null }
    var c1 = t.c1, on = lum(c1) > .45 ? "#0b0c0f" : "#ffffff";
    // text and lines drawn in the school color sit on the dark charcoal panels, so lift a dark color until it reads
    var txt = c1, k = 0; while (contrast(txt, "#121a22") < 3.2 && k < 8) { txt = mix(c1, "#ffffff", ++k * .1) }
    var set = { "--brand": c1, "--on-brand": on, "--brand-txt": txt, "--brand2": t.c2, "--brand-soft": mix(c1, "#0c1117", .78),
      "--school": c1, "--red": c1, "--on-school": on, "--school2": t.c2, "--hi": txt, "--ice": txt, "--school-hi": txt, "--on-hi": "#0b0c0f" };
    Object.keys(set).forEach(function (v) { r.setProperty(v, set[v]) });
    document.documentElement.setAttribute("data-school-theme", "1");
    return { c1: c1, c2: t.c2, on: on, txt: txt };
  }
  function refresh(prof) { var a = auth(); return apply(pick(a, prof)) }
  // any [data-school-name] element shows the logged-in school's name (pages with their own school line use it)
  function fillName() { var a = auth(); if (!a || !a.school) return; var n = (a.profile && a.profile.name) || a.school.replace(/(^|-)([a-z])/g, function (m, d, c) { return (d ? " " : "") + c.toUpperCase() });
    document.querySelectorAll("[data-school-name]").forEach(function (e) { e.textContent = n; e.hidden = false }) }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fillName); else fillName();
  window.SolSchoolTheme = { defaults: DEFAULTS, pick: pick, apply: apply, refresh: refresh, mix: mix, lum: lum };
  var demo = false; try { demo = sessionStorage.getItem("solutions-demo") === "1" } catch (e) {}
  if (/^https?:/.test(location.protocol) && !demo) refresh();
})();
