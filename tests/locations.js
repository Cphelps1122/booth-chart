// Directions in the app must point at places that exist.
// Fails on "Setup" (the old tab), on "This week → X" / "Settings → X" where X isn't a panel in that area,
// and on data-jump / #jump= keys the app doesn't know.  Run: node tests/locations.js
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); c ? pass++ : fail++ };
const html = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8'), js = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
// panel titles: the first text of each <h3> inside #v-setup
const setup = html.slice(html.indexOf('<section id="v-setup"'), html.indexOf('</section>', html.indexOf('<section id="v-setup"')));
const titles = [...setup.matchAll(/<h3[^>]*>([^<]+)/g)].map(m => m[1].trim());
const WEEK = Object.keys(eval('(' + /var WEEK = (\{[^}]*\})/.exec(js)[1] + ')'));
const G = eval('(' + /var G = (\{[^}]*\})/.exec(js)[1] + ')');
const settings = titles.filter(t => !WEEK.includes(t));
const SPOTS = Object.keys(eval('(' + /var SPOTS = (\{[\s\S]*?\});/.exec(js)[1] + ')'));
ok(WEEK.every(t => titles.includes(t)), 'every This week panel exists: ' + WEEK.join(', '));
ok(Object.keys(G).every(t => titles.includes(t)), 'every Settings group panel exists');
// sub-places inside a panel that directions may name
const SUB = { 'Game': ['Opponent scout', 'What is this?', 'Opponent'], 'Call sheet': ['Upload this week'] };
const files = fs.readdirSync(ROOT).filter(f => /\.(html|js)$/.test(f));
let bad = [];
for (const f of files) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  src.split('\n').forEach((line, i) => {
    if (/\b(in|open|to|Go to) Setup\b|Setup →|Setup ›/.test(line)) bad.push(`${f}:${i + 1} names the old Setup tab`);
    for (const m of line.matchAll(/(This week|Settings) → ([^→<"'.]+?)(?: → ([^→<"'.(]+?))?(?=[<"'.(]| to | if |$| and | for |\)| →)/g)) {
      const area = m[1], a = m[2].trim(), b = (m[3] || '').trim();
      if (area === 'This week') { if (!WEEK.includes(a)) bad.push(`${f}:${i + 1} "This week → ${a}" isn't a This week panel`); else if (b && !(SUB[a] || []).some(s => b.startsWith(s))) bad.push(`${f}:${i + 1} "${a} → ${b}" not found`) }
      else {
        if (a === 'This device' || a === 'School') { const want = a === 'School' ? 'school' : 'dev'; if (b && G[b] !== want) bad.push(`${f}:${i + 1} "Settings → ${a} → ${b}" isn't there`) }
        else if (!settings.includes(a)) bad.push(`${f}:${i + 1} "Settings → ${a}" isn't a Settings panel`);
      }
    }
    for (const m of line.matchAll(/data-jump=\\?['"]([a-z0-9]+)|#jump=([a-z0-9]+)|solJump\("([a-z0-9]+)"\)/g)) { const k = m[1] || m[2] || m[3]; if (!SPOTS.includes(k)) bad.push(`${f}:${i + 1} jump to unknown spot "${k}"`) }
  });
}
ok(bad.length === 0, 'every direction points somewhere real' + (bad.length ? '\n    ' + bad.join('\n    ') : ''));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
