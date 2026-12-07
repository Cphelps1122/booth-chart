// Offseason: login fork, courses from the Football Library, our words, player codes, the player app, progress, code reset/turn off
// Run: node tests/ui/os.js   (screenshots go to $SHOT_DIR, default a temp folder; PHONE=1 runs the coach side on a phone too)
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT='/home/claude/booth-chart', OUT=(process.env.SHOT_DIR || path.join(require('os').tmpdir(),'booth-shots')+'/');
fs.mkdirSync(OUT,{recursive:true});
const PB={name:'Book',pass:[{t:'STICK'}],runs:{'BANG 4':{form:'DOUBLES'}},drawn:{'SPOT':{o:[{x:-4.2,y:0},{x:-2.1,y:0},{x:0,y:0},{x:2.1,y:0},{x:4.2,y:0},{x:0,y:-5},{x:-18,y:-1},{x:-12,y:-1},{x:12,y:-1},{x:18,y:-1},{x:2,y:-5}],p:[[],[],[],[],[],[],[[0,10]],[[0,6]],[[0,6]],[[0,10]],[[4,2]]],d:[]}}};
const R=start({admins:{},members:{u1:'melissa'},schools:{melissa:{profile:{name:'Melissa',color:'#C8102E'},mock:{playbook:JSON.stringify(PB)}}}},9131);
const srv=http.createServer((q,r)=>{ const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
  r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r) }).listen(8771);
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
const wait=async(fn,ms=8000)=>{ const t=Date.now(); while(Date.now()-t<ms){ try{ if(await fn()) return true }catch(e){} await new Promise(r=>setTimeout(r,150)) } return false };
const U='http://localhost:8771/';
(async()=>{
  const b=await chromium.launch();
  const block=async c=>{ await c.route(/fonts\.|youtube/, r=>r.fulfill({status:200,body:''}));
    await c.route(/identitytoolkit\.googleapis\.com/, r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({localId:'u1',email:'c@x.com',idToken:'t',refreshToken:'r',expiresIn:'3600'})}));
    await c.route(/securetoken\.googleapis\.com/, r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id_token:'t',refresh_token:'r',expires_in:'3600'})})) };

  // ---------- login fork on the home page ----------
  const lc=await b.newContext({viewport:{width:1024,height:900}}); await block(lc);
  await lc.route(/firebaseio\.com/, async r=>{ const u=new URL(r.request().url()); r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(R.getAt(u.pathname))}) });
  const LP=await lc.newPage(); const lerr=[]; LP.on('pageerror',e=>lerr.push(e.message));
  await LP.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9131',apiKey:'x'} });
  await LP.goto(U+'index.html#login');
  ok(await LP.isVisible('#playerBtn'), 'Home page has a Players button for code sign-in');
  await LP.fill('#lgEmail','c@x.com'); await LP.fill('#lgPass','pw12345678'); await LP.click('#lgGo');
  ok(await wait(()=>LP.isVisible('#modePick')), 'After logging in, the coach picks In season or Offseason');
  await LP.screenshot({path:OUT+'os-login-fork.png'});
  ok(await LP.isVisible('#modePick a[href="app.html"]') && await LP.isVisible('#modePick a[href="offseason.html"]'), 'Both choices are there');
  await LP.click('#modePick a[href="offseason.html"]');
  ok(await wait(async()=>/offseason\.html/.test(LP.url())), 'Offseason opens the offseason app');
  ok(await LP.evaluate(()=>localStorage.getItem('solutions-mode'))==='off', 'The choice is remembered');
  await lc.close();

  // ---------- coach: offseason app ----------
  const phone=!!process.env.PHONE;
  const cc=await b.newContext(phone?{viewport:{width:390,height:844},deviceScaleFactor:2}:{viewport:{width:1024,height:1366}}); await block(cc);
  const C=await cc.newPage(); const cerr=[]; C.on('pageerror',e=>cerr.push(e.message)); C.on('dialog',d=>d.accept());
  await cc.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9131',apiKey:'x'}; window.SOL_TEST=1;
    localStorage.setItem('solutions-auth-v1', JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'melissa',profile:{name:'Melissa',color:'#C8102E'}}));
    localStorage.setItem('cardinals-booth-roster-v1', '22 RB Marcus Hill*\n7 QB Jaylen Brooks\n4 WR Deshawn Ray'); });
  await C.goto(U+'offseason.html');
  ok(await wait(()=>C.isVisible('#hTiles')), 'Offseason home loads');
  ok(/Offseason/.test(await C.textContent('#snbPanel')) && /Switch to In season/.test(await C.textContent('#snbPanel')), 'Solutions menu has the Offseason group and the switch back');
  ok(+(await C.textContent('#nLib'))>=50, 'Library has 50+ lessons ('+(await C.textContent('#nLib'))+')');
  await C.screenshot({path:OUT+'os-home.png',fullPage:true});

  // our words
  await C.click('#t-words');
  await C.fill('[data-wd="iz"]','Bang'); await C.fill('[data-ww="iz"]','Our inside zone: aim at the guard, read the 1-tech.');
  ok(await wait(()=>{ const w=R.getAt('/schools/melissa/off/words/iz'); return w&&w.d==='Bang' }), 'Our word for Inside Zone saves');
  await C.click('#gBook');
  ok(await wait(async()=>(await C.$$('#gList [data-gt]')).length===3), 'Play names pull from the playbook into the glossary');

  // library: turn one off, edit one, preview with diagrams
  await C.click('#t-lib');
  await C.click('#libCats [data-c="scheme"]');
  ok(/Bang/.test(await C.textContent('#libList')), 'Library titles use our word (Bang)');
  await C.click('[data-open="s-zone"]');
  ok(await wait(()=>C.isVisible('#tp .ldia')), 'Lesson preview draws its diagrams');
  ok((await C.$$('#tpq .lq')).length===3, 'Lesson preview has its quiz');
  await C.click('#tp .lw[data-w="iz"]'); ok(await wait(()=>C.isVisible('.lpop')) && /1-tech/.test(await C.textContent('.lpop')), 'Tapping our word shows what it means here');
  await C.screenshot({path:OUT+'os-lib-lesson.png'});
  await C.click('#tpEdit'); await C.fill('#etb','Bang is our base run.\n- Aim at the guard'); await C.click('#etSave');
  ok(await wait(()=>{ const e=R.getAt('/schools/melissa/off/lib/edits/s-zone'); return e&&e.b&&e.b[0]==='Bang is our base run.' }), 'Edit for our program saves');
  await C.uncheck('[data-on="s-option"]');
  ok(await wait(()=>R.getAt('/schools/melissa/off/lib/off/s-option')===true), 'Turning a lesson off saves');

  // course from a ready-made one
  await C.click('#t-courses'); await C.click('#tplCourse');
  await C.click('.mbox [data-t="4"]'); // RB room
  ok(await wait(()=>C.isVisible('#cEdit')), 'RB room course opens in the editor');
  const cid=await C.evaluate(()=>Object.keys(window.__off.S.courses)[0]);
  const c0=R.getAt('/schools/melissa/off/courses/'+cid)||{};
  ok(c0.t==='RB room' && c0.who && c0.who.pos && c0.who.pos[0]==='RB', 'Course saved, assigned to RBs');
  ok(!(JSON.stringify(c0.units)||'').includes('s-option'), 'A lesson turned off in the library is left out of the ready-made course');
  // write our own lesson with a question
  await C.click('[data-addown="0"]'); await C.fill('#olT','Our RB alignment'); await C.fill('#olTxt','FLD means line up to the field.\n- OPP: opposite the call');
  await C.fill('.qb .qq','What does FLD mean?'); const qa=await C.$$('.qb .qa'); await qa[0].fill('Line up to the field'); await qa[1].fill('Line up to the boundary');
  await C.click('#olSave');
  ok(await wait(async()=>/Our RB alignment/.test(await C.textContent('#ceUnits'))), 'Our own lesson is added');
  // play from the playbook
  await C.click('[data-addplay="1"]'); await C.waitForSelector('#ppL [data-p]'); await C.click('#ppL [data-p] >> text=SPOT');
  await C.waitForSelector('#olSave'); await C.fill('#olTxt','Spot: read the flat.'); await C.click('#olSave');
  ok(await wait(async()=>/SPOT/.test(await C.textContent('#ceUnits'))), 'A drawn play from the playbook becomes a lesson');
  await C.check('#ceOn'); await C.waitForTimeout(900);
  ok(await wait(()=>{ const c=R.getAt('/schools/melissa/off/courses/'+cid); return c&&c.on }), 'Players see it turns on');
  await C.screenshot({path:OUT+'os-course.png',fullPage:true});

  // players & codes
  await C.click('#t-players'); await C.click('#plRoster');
  ok(/Marcus Hill/.test(await C.inputValue('#imT')), 'Add from our roster fills in the chart roster');
  await C.fill('#imT', (await C.inputValue('#imT'))+'\n44 LB Kobe Grant 11'); await C.click('#imOk');
  ok(await wait(async()=>(await C.$$('#plList .item')).length===4), 'Four players added');
  const pl=R.getAt('/schools/melissa/off/players')||{}, byN=n=>Object.values(pl).find(p=>p.name===n)||{};
  const rb=byN('Marcus Hill'), lb=byN('Kobe Grant');
  ok(/^[A-Z2-9]{6}$/.test(rb.code||'') && rb.pos==='RB' && lb.pos==='LB' && lb.grade==='11', 'Each player has a 6-letter code, position and grade');
  const pc=R.getAt('/pcodes/'+rb.code)||{}; ok(pc.s==='melissa' && pc.pid===rb.pid && pc.on===true && /^[a-z0-9]{28}$/.test(pc.key||''), 'Code record points to the school and its player copy');
  await C.screenshot({path:OUT+'os-players.png',fullPage:true});
  const key=pc.key;
  ok(await wait(()=>{ const B=R.getAt('/coursepub/'+key); return B && B.courses && B.courses.length===1 && B.pos[rb.pid]==='RB' }), 'Player copy published with the course and positions');
  const B=R.getAt('/coursepub/'+key)||{courses:[{units:[]}]};
  const allL=[].concat(...B.courses[0].units.map(u=>u.ls));
  ok(B.words.iz.d==='Bang' && allL.some(l=>l.t==='Our RB alignment') && allL.some(l=>l.play&&l.play.spec), 'Player copy has our words, our lesson and the drawn play');
  ok(!JSON.stringify(B).includes('Marcus'), 'Player copy holds no player names');

  // ---------- player app ----------
  const pcx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}); await block(pcx);
  const P=await pcx.newPage(); const perr=[]; P.on('pageerror',e=>perr.push(e.message));
  await P.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9131'} });
  await P.goto(U+'learn.html');
  await P.fill('#codeIn','zzzzzz'); await P.click('#inGo');
  ok(await wait(async()=>/doesn't match/.test(await P.textContent('#inMsg'))), 'A wrong code is turned away');
  await P.fill('#codeIn',rb.code.toLowerCase()); await P.click('#inGo');
  ok(await wait(()=>P.isVisible('#v-home')), 'RB signs in with his code (lowercase typed is fine)');
  ok(/Hey Marcus/.test(await P.textContent('#hi')) && /RB room/.test(await P.textContent('#courses')), 'He sees his name and the RB room');
  ok(await P.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--brand').trim().toLowerCase())==='#c8102e', 'Player app wears the school colors');
  await P.screenshot({path:OUT+'os-player-home.png'});
  await P.click('#next .card');
  ok(await wait(()=>P.isVisible('#v-lesson')), 'Up next opens the first lesson');
  await P.screenshot({path:OUT+'os-player-lesson.png',fullPage:true});
  // finish the first lesson's quiz: click the right answer on each
  const n=(await P.$$('#lQuiz .lq')).length; ok(n>0, 'Lesson has a check-yourself quiz ('+n+')');
  // answer the first choice on each card (answers are shuffled, so some are right and some wrong)
  const cards=await P.$$('#lQuiz .lq');
  for(let i=0;i<cards.length;i++){ const btns=await cards[i].$$('button.ans'); await btns[0].click(); }
  ok(await wait(async()=>/of/.test(await P.textContent('#lEnd'))), 'Finishing the quiz shows the score');
  const fl=B.courses[0].units[0].ls[0].key;
  ok(await wait(()=>{ const r=R.getAt('/cprog/melissa/'+rb.code+'/'+fl); return r&&r.done&&r.tot===n }), 'Progress saves for his code');
  await P.click('#lEnd [data-l]'); ok(await wait(()=>P.isVisible('#v-lesson')), 'Next lesson button works');
  // our lesson (no library quiz) and the words tab
  await P.click('#lBack'); await P.waitForSelector('#v-course:not([hidden])'); await P.click('.ls >> text=Our RB alignment'); ok(await wait(async()=>/FLD means/.test(await P.textContent('#lBody'))), 'Our own lesson shows for the player');
  await P.click('#tabsb [data-t="gloss"]'); await P.fill('#gFind','bang');
  ok(await wait(async()=>/Our inside zone/.test(await P.textContent('#gList'))), 'Our words tab shows our word and meaning');
  await P.reload(); ok(await wait(async()=>await P.isVisible('#v-gloss') && /Our inside zone/.test(await P.textContent('#gList'))), 'Device remembers him after a reload');
  // the LB doesn't get the RB course
  const lbx=await b.newContext({viewport:{width:390,height:844}}); await block(lbx); const Q=await lbx.newPage(); await Q.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9131'} });
  await Q.goto(U+'learn.html?code='+lb.code);
  ok(await wait(()=>Q.isVisible('#v-home')) && /No courses for you yet/.test(await Q.textContent('#courses')), 'The LB does not see the RB-only course (code link signs him in)');

  // ---------- coach: progress, reset code, turn off ----------
  await C.click('#t-prog'); await C.click('#prRefresh');
  ok(await wait(async()=>/1 \//.test(await C.textContent('#prBody'))), 'Progress shows the RB finished a lesson');
  ok(await wait(async()=>(await C.$$('#prMiss .item')).length>0), 'Most-missed questions list fills in');
  await C.screenshot({path:OUT+'os-progress.png',fullPage:true});
  await C.click('#t-players'); const rbRow=C.locator('#plList .item', {hasText:'Marcus Hill'});
  await rbRow.locator('[data-reset]').click();
  ok(await wait(()=>{ const p=R.getAt('/schools/melissa/off/players/'+rb.pid); return p && p.code!==rb.code }), 'New code saves');
  const nc=R.getAt('/schools/melissa/off/players/'+rb.pid).code;
  ok(!R.getAt('/pcodes/'+rb.code) && R.getAt('/pcodes/'+nc) && R.getAt('/cprog/melissa/'+nc+'/'+fl), 'Old code stops working; progress moves to the new code');
  await rbRow.locator('[data-tog]').click();
  ok(await wait(()=>{ const x=R.getAt('/pcodes/'+nc); return x && x.on===false }), 'Turning a player off turns his code off');
  const ox=await b.newContext({viewport:{width:390,height:844}}); await block(ox); const O=await ox.newPage(); await O.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9131'} });
  await O.goto(U+'learn.html'); await O.fill('#codeIn',nc); await O.click('#inGo');
  ok(await wait(async()=>/turned off/.test(await O.textContent('#inMsg'))), 'A turned-off code cannot sign in');

  // coach preview link
  const [pv]=await Promise.all([cc.waitForEvent('page'), (async()=>{ await C.click('#t-courses'); if(await C.isVisible('#ceBack')) await C.click('#ceBack'); await C.click('#courseList [data-e]'); await C.click('#cePrev') })()]);
  await pv.waitForURL(/learn\.html/); ok(await wait(()=>pv.isVisible('#prevBar'),10000) && await wait(async()=>/RB room/.test(await pv.textContent('#courses'))), 'See it as a player opens a preview of the course');

  ok(lerr.length===0, 'No page errors on the home page'+(lerr.length?': '+lerr.join(' | '):''));
  ok(cerr.length===0, 'No page errors on the offseason app'+(cerr.length?': '+cerr.join(' | '):''));
  ok(perr.length===0, 'No page errors on the player app'+(perr.length?': '+perr.join(' | '):''));
  await b.close(); R.srv.close(); srv.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})().catch(e=>{ console.error(e); process.exit(1) });
