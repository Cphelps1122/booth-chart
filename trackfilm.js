// Hudl game film for the full tracker: every play needs its Wide and its Tight clip, and its End Zone clip helps when there is one. The film goes into the school's own
// storage under "gametape", away from games/, so today's clip tracking never picks it up. tools/filmtrack does the tracking.
//   gametape/<game>            { name, at, plays: { p001: { n, wide, tight, endzone?, at } }, ready, adding? }     ready is set once every play is up; adding while more plays are being sent to a game that was ready
//   gametape/_engine           { url, size, at }                                             the tracker itself, added once
//   tracking/<game>, trackdata/<game>   written by the job, read by the page like any other game
(function () {
  "use strict";
  var ENGINE = { name: "solutions-tracker-13.zip", size: 44490930 };      // the newest tracker file; tools/filmtrack/run.py has its fingerprint
  var ROOT = "gametape", MAX = 60 * 1024 * 1024; // storage takes video under 60 MB
  function plain(m) { var e = new Error(m); e.plain = true; return e }
  function s(n, word) { return n + " " + word + (n === 1 ? "" : "s") }
  // "WIDE - CLIP_103.mp4" -> { cam: "wide", n: 103 }
  function read(name) {
    var base = String(name).replace(/\.[a-z0-9]+$/i, ""), cam = /(^|[^a-z])wide([^a-z]|$)/i.test(base) ? "wide" : /(^|[^a-z])tight([^a-z]|$)/i.test(base) ? "tight" : /(^|[^a-z])end[ _-]?zone([^a-z]|$)/i.test(base) ? "endzone" : null;
    // A phone can rename a clip (IMG_4411), and that number isn't the clip's, so only a name that says the camera or "clip" is believed.
    // A second download gets a copy number at the end ("CLIP_012 2", "CLIP_012 (1)"), so the number right after "clip" comes first.
    var c = /clip[ _-]*(\d+)/i.exec(base), nums = c ? [c[1]] : cam ? base.replace(/\s*\(\d+\)$/, "").match(/\d+/g) : null; return { cam: cam, n: nums ? +nums[nums.length - 1] : null };
  }
  // A phone hands over one folder at a time, so picks add up. Each angle has its own button (cam); a file name that says another angle wins over the button.
  // The same clip picked again replaces the earlier one. Items are { f: file, cam, n }, n null when the name has no clip number.
  function add(before, files, cam) {
    var more = files.map(function (f) { var r = read(f.name); return { f: f, cam: r.cam || cam || null, n: r.n } }), key = function (i) { return i.cam + "/" + (i.n == null ? i.f.name + i.f.size : i.n) }, have = {};
    more.forEach(function (i) { have[key(i)] = 1 }); return before.filter(function (i) { return !have[key(i)] }).concat(more);
  }
  // Puts each play's clips together by the clip number in the file name. Says plainly what doesn't fit.
  function pair(items) {
    var by = {}, out = { plays: [], unnamed: [], twice: [], oneCam: [], big: [], endzone: 0, wide: 0, tight: 0, picked: { wide: 0, tight: 0, endzone: 0 } };
    items.forEach(function (i) { if (i.cam) out.picked[i.cam]++ });
    // Clips with no number can only be matched when there is one play: one clip of each angle.
    var one = items.some(function (i) { return i.n == null }) && Math.max(out.picked.wide, out.picked.tight, out.picked.endzone) === 1, nums = items.filter(function (i) { return i.n != null }).map(function (i) { return i.n });
    if (one && nums.some(function (n) { return n !== nums[0] })) one = false;
    items.forEach(function (i) {
      var f = i.f, r = { cam: i.cam, n: i.n == null && one ? (nums.length ? nums[0] : 1) : i.n };
      if (!r.cam || r.n == null) { out.unnamed.push(f.name); return }
      if (f.size >= MAX) { out.big.push(f.name); return }
      var p = by[r.n] = by[r.n] || { n: r.n }; if (p[r.cam]) out.twice.push(r.n); else { p[r.cam] = f; if (r.cam !== "endzone") out[r.cam]++ }
    });
    Object.keys(by).map(Number).sort(function (a, b) { return a - b }).forEach(function (n) { if (by[n].wide && by[n].tight) { out.plays.push(by[n]); if (by[n].endzone) out.endzone++ } else out.oneCam.push(n) });
    return out;
  }
  function list(a) { return a.length > 6 ? a.slice(0, 6).join(", ") + " and " + (a.length - 6) + " more" : a.join(", ") }
  // g: the game they go to when it is already there
  function tell(p, g) {
    var o = [], next = !p.wide ? "Wide" : !p.tight ? "Tight" : null;
    if (next) { if (p.oneCam.length) o.push(s(p.oneCam.length, "play") + " so far. Now pick the " + next + (p.oneCam.length === 1 ? " clip" : " clips") + "; what you picked stays.") }
    else o.push(s(p.plays.length, "play") + " with both Wide and Tight." + (p.plays.length ? " Nothing is sent until you tap Upload and track." : ""));
    if (g && p.plays.length) {
      var old = p.plays.filter(function (x) { return (g.plays || {})[id(x.n)] });
      o.push("They go into " + g.name + ", which has " + s(Object.keys(g.plays || {}).length, "play") + " now." + (old.length ? " Already there and left as they are: clip " + list(old.map(function (x) { return x.n })) + "." : ""));
    }
    if (p.endzone) o.push(p.endzone === p.plays.length ? "End Zone too, on every play. It helps most with the linemen." : "End Zone too, on " + p.endzone + " of them. The rest are tracked from Wide and Tight.");
    else if (p.plays.length && !next) o.push("No End Zone picked. Add it if you have it; it works without.");
    if (!next && p.oneCam.length) o.push("Left out, Wide or Tight is missing: clip " + list(p.oneCam) + ".");
    if (p.twice.length) o.push("Picked twice, first one used: clip " + list(p.twice) + ".");
    if (p.unnamed.length) o.push("Left out, the file name has no clip number, so I can't tell which play it is: " + list(p.unnamed) + ". One play at a time works without numbers.");
    if (p.big.length) o.push("Left out, 60 MB or more: " + list(p.big) + ".");
    return o;
  }
  var id = function (n) { return "p" + ("00" + n).slice(-3) };
  // the game with this name, if it is there already
  function find(all, name) { name = String(name || "").trim().toLowerCase(); return Object.keys(all || {}).filter(function (k) { return name && k[0] !== "_" && String((all[k] || {}).name || "").toLowerCase() === name })[0] }
  // io: { get(path), put(path, value), upload(path, blob) -> link, say(text) }. Picking the same clips again after a lost connection carries on. A game that is there already gets the new plays.
  function send(name, plays, io) {
    name = String(name || "").trim().slice(0, 60);
    if (!name) return Promise.reject(plain("Name the game first.")); if (!plays.length) return Promise.reject(plain("No play has both a Wide and a Tight clip."));
    return io.get(ROOT).then(function (all) {
      all = all || {}; var same = find(all, name), more = !!(same && all[same].ready);
      var game = same || "film" + Date.now().toString(36), have = (same && all[same].plays) || {}, at = Date.now(), i = 0, fresh = plays.filter(function (p) { return !have[id(p.n)] }).length;
      if (more && !fresh) throw plain((plays.length === 1 ? "That play is" : "Those plays are") + " already in " + all[same].name + ".");
      var start = more ? io.put(ROOT + "/" + game + "/adding", at) : same ? Promise.resolve() : io.put(ROOT + "/" + game, { name: name, at: at });      // the tracker waits while more plays are on their way
      function next() {
        if (i >= plays.length) return io.put(ROOT + "/" + game + "/ready", Date.now()).then(function () { return more ? io.put(ROOT + "/" + game + "/adding", null) : null }).then(function () { return { game: game, plays: more ? fresh : plays.length, to: more ? all[same].name : null } });
        var p = plays[i++], k = id(p.n); if (have[k]) return next();
        var up = function (cam) { io.say("Uploading play " + i + " of " + plays.length + ", " + cam + "…"); var f = p[cam], type = /^video\//.test(f.type) ? f.type : "video/mp4", ext = /quicktime|mov/i.test(type) ? ".mov" : ".mp4"; return io.upload("clips/" + game + "/" + k + "_" + cam.replace(" ", "") + ext, f.slice(0, f.size, type)) };
        var rec = { n: p.n, at: at + p.n };
        return up("Wide").then(function (u) { rec.wide = u; return up("Tight") }).then(function (u) { rec.tight = u; return p["End Zone"] ? up("End Zone") : null })
          .then(function (u) { if (u) rec.endzone = u; return io.put(ROOT + "/" + game + "/plays/" + k, rec) }).then(next);
      }
      plays = plays.map(function (p) { return { n: p.n, Wide: p.wide, Tight: p.tight, "End Zone": p.endzone } });
      return start.then(next);
    });
  }
  function addEngine(file, io) {
    if (!/^solutions-tracker.*\.zip$/i.test(file.name)) return Promise.reject(plain("That isn't the tracker file. Its name starts with solutions-tracker."));
    io.say("Adding the tracker…"); return io.upload("clips/_engine/" + Date.now().toString(36) + ".zip", file.slice(0, file.size, "application/zip")).then(function (u) { return io.put(ROOT + "/_engine", { url: u, size: file.size, at: Date.now() }) });
  }
  // What the page lists: one entry per finished upload, and its plays in the shape games/<code>/clips has.
  function games(all) { return Object.keys(all || {}).filter(function (k) { return k[0] !== "_" && all[k] && all[k].plays && all[k].ready }).map(function (k) { return { code: k, name: all[k].name, at: all[k].at } }) }
  function clips(g) { var o = {}; Object.keys((g && g.plays) || {}).forEach(function (k) { var p = g.plays[k]; o[k] = { url: p.wide, at: p.at, type: "video/mp4", name: "Play " + p.n } }); return o }
  window.TrackFilm = { ROOT: ROOT, ENGINE: ENGINE, read: read, add: add, pair: pair, tell: tell, send: send, find: find, addEngine: addEngine, games: games, clips: clips };
})();
