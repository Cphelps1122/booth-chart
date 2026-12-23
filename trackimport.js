// Loads a file of fully tracked plays into the school's own online film, so film never goes in the public code.
// The file is a plain .zip (nothing squeezed) with plays.json and each play's film and card.
// The play is marked tracked before its clip is listed, so the automatic tracking job leaves it alone.
(function () {
  "use strict";
  var GAME = "trackedplays";
  function bad(m) { var e = new Error(m); e.plain = true; return e }
  // names and places of the files inside the .zip, read from its index at the end; nothing big is loaded here
  function open(file) {
    var tail = Math.min(file.size, 66000);
    return file.slice(file.size - tail).arrayBuffer().then(function (b) {
      var v = new DataView(b), i = b.byteLength - 22; while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
      if (i < 0) throw bad("That isn't a tracked plays file.");
      var n = v.getUint16(i + 10, true), size = v.getUint32(i + 12, true), at = v.getUint32(i + 16, true);
      return file.slice(at, at + size).arrayBuffer().then(function (d) {
        var w = new DataView(d), out = {}, p = 0;
        for (var k = 0; k < n; k++) {
          if (p + 46 > d.byteLength || w.getUint32(p, true) !== 0x02014b50) throw bad("That file is damaged. Download it again.");
          var a = w.getUint16(p + 28, true), name = new TextDecoder().decode(new Uint8Array(d, p + 46, a));
          out[name] = { squeezed: w.getUint16(p + 10, true) !== 0, size: w.getUint32(p + 20, true), at: w.getUint32(p + 42, true) };
          p += 46 + a + w.getUint16(p + 30, true) + w.getUint16(p + 32, true);
        }
        return out;
      });
    });
  }
  function part(file, list, name, type) {
    var x = list[name]; if (!x || x.squeezed) return Promise.reject(bad("That isn't a tracked plays file."));
    return file.slice(x.at, x.at + 30).arrayBuffer().then(function (h) { var v = new DataView(h), s = x.at + 30 + v.getUint16(26, true) + v.getUint16(28, true); if (s + x.size > file.size) throw bad("That file is damaged. Download it again."); return file.slice(s, s + x.size, type) });
  }
  // io: { get(path), put(path, value), upload(path, blob) -> link, say(text) }
  function load(file, io) {
    var list;
    return open(file).then(function (l) { list = l; return part(file, l, "plays.json", "application/json") }).then(function (b) { return b.text() }).then(function (t) {
      var pack; try { pack = JSON.parse(t) } catch (e) { throw bad("That file is damaged. Download it again.") }
      if (pack.kind !== "solutions-tracked-plays" || !Array.isArray(pack.plays)) throw bad("That isn't a tracked plays file.");
      return io.get("tracking/" + GAME).catch(function () { return null }).then(function (have) {
        have = have || {}; var start = Date.now(), made = 0, kept = 0, i = 0;
        function next() {
          if (i >= pack.plays.length) return { added: made, kept: kept, game: GAME };
          var p = pack.plays[i], n = ++i, st = have[p.id];
          if (st && st.status === "done" && st.pack === pack.id) { kept++; return next() }      // already here from this same file
          io.say("Adding play " + n + " of " + pack.plays.length + ": " + p.name + "…");
          var links = {}, names = Object.keys(p.files), step = function (j) {
            if (j >= names.length) return null; var f = p.files[names[j]], video = /\.mp4$/.test(f), type = video ? "video/mp4" : /\.png$/.test(f) ? "image/png" : "image/jpeg";
            return part(file, list, f, type).then(function (b) { return io.upload((video ? "clips/" : "frames/") + GAME + "/" + p.id + "_" + f.replace(/^.*\//, ""), b) }).then(function (u) { links[names[j]] = u; return step(j + 1) });
          };
          return Promise.resolve(step(0)).then(function () {
            var at = start + n; return io.put("trackdata/" + GAME + "/" + p.id, JSON.stringify({ v: 3, film: links, full: p.full }))
              .then(function () { return io.put("tracking/" + GAME + "/" + p.id, { status: "done", at: at, clipAt: at, tries: 1, players: Object.keys(p.full.players).length, pack: pack.id }) })
              .then(function () { return io.put("games/" + GAME + "/clips/" + p.id, { url: links.wide, at: at, type: "video/mp4", name: p.name }) });
          }).then(function () { made++; return next() });
        }
        return next();
      });
    });
  }
  window.TrackImport = { GAME: GAME, load: load };
})();
