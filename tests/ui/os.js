// Offseason: login fork + in-season switch, Football Library (class-style lessons), lesson editor, Our System, courses (pass mark, lock order, unit tests),
// player codes, the player app (objective, parts with checks that can be retried, exit ticket, reteach, warm-up, locks), progress and reteach flags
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
// answer the open question in a box (right or wrong), reading the question from the card
const answer=(P,sel,right)=>P.evaluate(([sel,right])=>{ const cards=[...document.querySelectorAll(sel+' .lq')].filter(c=>!c.classList.contains('fin')); const card=cards[cards.length-1]; if(!card) return 'none'; const q=card.__q;
  const click=el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  if(q.t==='mc'){ const b=[...card.querySelectorAll('.ans')].find(x=>right? +x.dataset.k===(q.c||0) : +x.dataset.k!==(q.c||0) && !x.disabled); click(b); }
  else if(q.t==='tf'){ const want=right?(q.c?'1':'0'):(q.c?'0':'1'); click(card.querySelector(`.ans[data-k="${want}"]`)); }
  else if(q.t==='tap'){ const g=[...card.querySelectorAll('.ltg')].find(x=>right? +x.dataset.i===q.c : +x.dataset.i!==q.c && !x.hasAttribute('disabled')); click(g); }
  else if(q.t==='ord'){ if(right){ const ol=card.querySelector('.lord'); [...ol.children].sort((a,b)=>a.dataset.k-b.dataset.k).forEach(li=>ol.appendChild(li)); } click(card.querySelector('.chk')); }
  else if(q.t==='mt'){ const s=[...card.querySelectorAll('.lmt select')]; s.forEach((x,i)=>{ x.value=right? x.dataset.k : String((+x.dataset.k+1)%s.length) }); click(card.querySelector('.chk')); }
  return q.t },[sel,right]);
const nextOn=P=>P.evaluate(()=>{ const b=[...document.querySelectorAll('#lRun .lnext')].find(x=>!x.dataset.c && !x.dataset.l); return !!b && !b.disabled });
const clickNext=P=>P.evaluate(()=>{ const b=[...document.querySelectorAll('#lRun .lnext')].find(x=>!x.disabled && !x.dataset.c && !x.dataset.l); if(b) b.click(); return !!b });
// run a whole lesson in the player app: Start, warm-up, parts (wrong first if asked), exit ticket all right or all wrong
async function runLesson(P, {wrongFirst=false, exitRight=true}={}){
  const seen={warm:0,parts:0,retryOk:true,exit:0};
  for(let guard=0; guard<90; guard++){
    const kick=((await P.textContent('#lRun .lkick').catch(()=>''))||'').trim();
    if(/Lesson complete|Reteach/.test(kick)) return Object.assign(seen,{end:kick});
    if(/Today's lesson/.test(kick) || kick==='Exit ticket'){ await clickNext(P); continue }
    if(/Warm-up/.test(kick)){ seen.warm++; await answer(P,'#lRun',true); await clickNext(P); continue }
    if(/Learn it/.test(kick)){ seen.parts++; if(await P.$('#lRun .lq')){ if(wrongFirst){ await answer(P,'#lRun',false); if(await nextOn(P)) seen.retryOk=false } await answer(P,'#lRun',true) } await clickNext(P); continue }
    if(/Exit ticket ·/.test(kick)){ seen.exit++; await answer(P,'#lRun',exitRight); await clickNext(P); continue }
    await P.waitForTimeout(100);
  }
  return seen;
}
(async()=>{
  const b=await chromium.launch();
  const block=async c=>{ await c.route(/fonts\.|youtube/, r=>r.fulfill({status:200,body:''}));
    await c.route(/identitytoolkit\.googleapis\.com/, r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({localId:'u1',email:'c@x.com',idToken:'t',refreshToken:'r',expiresIn:'3600'})}));
    await c.route(/securetoken\.googleapis\.com/, r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id_token:'t',refresh_token:'r',expires_in:'3600'})}));
    await c.route(/firebaseio\.com/, async r=>{ const u=new URL(r.request().url()); r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(R.getAt(u.pathname.replace(/\.json$/,''))===undefined?null:R.getAt(u.pathname.replace(/\.json$/,'')))}) }) };

  // ---------- login fork on the home page ----------
  const lc=await b.newContext({viewport:{width:1024,height:900}}); await block(lc);
  const LP=await lc.newPage(); const lerr=[]; LP.on('pageerror',e=>lerr.push(e.message));
  await LP.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9131',apiKey:'x'} });
  await LP.goto(U+'index.html#login');
  ok(await LP.isVisible('#playerBtn'), 'Home page has a Players button for code sign-in');
  await LP.fill('#lgEmail','c@x.com'); await LP.fill('#lgPass','pw12345678'); await LP.click('#lgGo');
  ok(await wait(()=>LP.isVisible('#modePick')), 'After logging in, the coach picks In season or Offseason');
  await LP.screenshot({path:OUT+'os-login-fork.png'});
  await LP.click('#modePick a[href="app.html"]'); await LP.waitForURL(/app\.html/);
  ok(await wait(()=>LP.isVisible('#hMode'),10000) && /Offseason/.test(await LP.textContent('#hMode')), 'In Season home shows the In season / Offseason switch');
  await LP.screenshot({path:OUT+'os-season-switch.png'});
  await LP.goto(U+'index.html');
  ok(await LP.isVisible('#dashBtn'), 'Signed in: the home page shows Open dashboard');
  await LP.click('#dashBtn'); ok(await wait(()=>LP.isVisible('#modePick')), 'Open dashboard (already signed in) asks In season or Offseason too');
  await LP.click('#modePick a[href="offseason.html"]');
  ok(await wait(async()=>/offseason\.html/.test(LP.url())), 'Offseason opens the offseason app');
  await LP.waitForSelector('#modeSw'); await LP.click('#toSeason'); await LP.waitForURL(/app\.html/);
  ok(await LP.evaluate(()=>localStorage.getItem('solutions-mode'))==='season', 'The switch back to In season works and is remembered');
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
  ok(/Switch to In season/.test(await C.textContent('#snbPanel')), 'Solutions menu has the switch back');
  ok(+(await C.textContent('#nLib'))>=65, 'Library has 65+ lessons ('+(await C.textContent('#nLib'))+')');

  // our words
  await C.click('#t-words'); await C.fill('[data-wd="iz"]','Bang'); await C.fill('[data-ww="iz"]','Our inside zone: aim at the guard, read the 1-tech.');
  ok(await wait(()=>{ const w=R.getAt('/schools/melissa/off/words/iz'); return w&&w.d==='Bang' }), 'Our word for Inside Zone saves');

  // library: every lesson has an objective and 5+ questions; review shows parts with checks
  const lib=await C.evaluate(()=>SolLib.topics.map(t=>({id:t.id,obj:!!t.obj,n:SolLib.pool(t).length,parts:t.ch.length,unchecked:t.ch.filter(c=>!c.q).length})));
  ok(lib.every(t=>t.obj), 'Every library lesson has an objective');
  ok(lib.every(t=>t.n>=5), 'Every library lesson has 5+ questions (fewest: '+Math.min(...lib.map(t=>t.n))+')');
  ok(lib.every(t=>t.unchecked===0), 'Every part of every library lesson has a check for understanding');
  ok(lib.filter(t=>/^f-/.test(t.id)).length>=20, 'Football 101 has 20+ player lessons');
  await C.click('#t-lib'); await C.click('#libCats [data-c="scheme"]');
  ok(/Bang/.test(await C.textContent('#libList')), 'Library titles use our word (Bang)');
  await C.click('[data-open="s-zone"]');
  ok(await wait(()=>C.isVisible('#tp .lrq')) && (await C.$$('#tp .lrq')).length>=8, 'Lesson review shows every check and exit question with answers');
  await C.click('#tp .lw[data-w="iz"]'); ok(await wait(()=>C.isVisible('.lpop')) && /1-tech/.test(await C.textContent('.lpop')), 'Tapping our word shows what it means here');
  await C.screenshot({path:OUT+'os-lib-review.png'});
  await C.click('#tpEdit'); await C.waitForSelector('#leO');
  await C.fill('#leO','I can run Bang like a Cardinal.'); await C.fill('#leParts .pcard .pp','Bang is our base run.\n- Aim at the guard');
  await C.click('#leSave');
  ok(await wait(()=>{ const e=R.getAt('/schools/melissa/off/lib/edits/s-zone'); return e&&e.ch&&e.ch[0].p==='Bang is our base run.\n- Aim at the guard'&&e.obj==='I can run Bang like a Cardinal.' }), 'Edit for our program saves parts and objective');
  await C.uncheck('[data-on="s-option"]'); ok(await wait(()=>R.getAt('/schools/melissa/off/lib/off/s-option')===true), 'Turning a lesson off saves');

  // Our System
  await C.click('#t-sys'); await C.click('#sysAdd'); await C.waitForSelector('#seName');
  await C.selectOption('#seCat','form'); await C.fill('#seName','TRIPS RT'); await C.fill('#seWhat','Three receivers to the right, the X alone on the left.');
  await C.selectOption('#seForm','3x1'); ok(await wait(async()=>(await C.$$('#seDia .ltg')).length===11), 'Diagram builder starts from a formation with 11 players');
  await C.fill('[data-job="WR"]','Line up on the ball to the right if you are the Z, off if you are the H.'); await C.fill('[data-job="RB"]','Line up to the left of the QB.');
  await C.click('#seSave'); ok(await wait(()=>Object.values(R.getAt('/schools/melissa/off/sys')||{}).some(e=>e.name==='TRIPS RT'&&e.dia&&e.dia.o.length===11)), 'A formation entry saves with its diagram');
  await C.click('#sysAdd'); await C.selectOption('#seCat','form'); await C.fill('#seName','DOUBLES'); await C.fill('#seWhat','Two receivers to each side.'); await C.selectOption('#seForm','2x2'); await C.fill('[data-job="RB"]','Line up to the right of the QB.'); await C.click('#seSave');
  await C.click('#sysAdd'); await C.selectOption('#seCat','rpo'); await C.fill('#seName','BANG BUBBLE'); await C.fill('#seWhat','Bang with a bubble to the slot.');
  await C.fill('[data-job="QB"]','Read the overhang: he plays the run, throw the bubble.'); await C.fill('[data-job="OL"]','Block Bang. Do not go downfield.'); await C.click('#seSave');
  await C.click('#sysBook'); ok(await wait(()=>Object.values(R.getAt('/schools/melissa/off/sys')||{}).some(e=>e.name==='SPOT'&&e.dia)), 'Bring in plays from our playbook adds them to Our System (drawn plays keep the drawing)');
  const sl=await C.evaluate(()=>{ const e=Object.values(window.__off.S.sys).find(x=>x.name==='TRIPS RT'); const L=window.__off.sysLesson(e); return {parts:L.ch.length, types:SolLib.pool(L).map(p=>p.q.t)} });
  ok(sl.parts>=3 && sl.types.includes('tap') && sl.types.includes('mc'), 'An Our System entry becomes a lesson with tap-the-field and job questions ('+sl.types.join(',')+')');
  const vis=await C.evaluate(()=>{ const e=Object.values(window.__off.S.sys).find(x=>x.name==='TRIPS RT'); const L=window.__off.sysLesson(e); const wr=L.ch.find(c=>/^WR on/.test(c.h)); return {all:L.ch.every(c=>c.dia||c.img), hl:wr&&wr.dia&&wr.dia.hl&&wr.dia.hl.length, qspec:!!(wr&&wr.q&&wr.q.spec)} });
  ok(vis.all && vis.hl>=3 && vis.qspec, 'Every part of a formation lesson shows the diagram; the WR part rings the receivers and its question carries the diagram ('+vis.hl+' ringed)');
  await C.click('#sysAdd'); await C.selectOption('#seCat','form'); await C.fill('#seName','NO PICTURE'); await C.click('#seSave');
  ok(await wait(async()=>/need a diagram/.test(await C.textContent('#toast'))) && await C.isVisible('#seName'), 'A formation can\'t be saved without a diagram or picture');
  await C.click('.mbox [data-x]');
  await C.screenshot({path:OUT+'os-system.png',fullPage:true});

  // course: ready-made RB room + our own lesson + an Our System entry
  await C.click('#t-courses'); await C.click('#tplCourse'); await C.click('.mbox [data-t="4"]');
  ok(await wait(()=>C.isVisible('#cEdit')), 'RB room course opens in the editor');
  const cid=await C.evaluate(()=>Object.keys(window.__off.S.courses)[0]);
  await C.selectOption('#cePass','80'); await C.fill('#ceDue','2027-01-15'); await C.dispatchEvent('#ceDue','change');
  await C.click('[data-addown="0"]'); await C.waitForSelector('#leT'); await C.fill('#leT','Our RB alignment'); await C.fill('#leO','I can line up by our tags.');
  await C.fill('#leParts .pcard .ph','FLD and BND'); await C.fill('#leParts .pcard .pp','FLD means line up to the field. BND means to the boundary.');
  await C.click('#leParts .pqadd'); await C.fill('#leParts .qed .qq','What does FLD mean?'); const qa=await C.$$('#leParts .qed .qa'); await qa[0].fill('Line up to the field'); await qa[1].fill('Line up to the boundary');
  await C.click('#leAddQ'); const ex=await C.$('#leEx .qed'); await (await ex.$('.qt')).selectOption('tf'); await (await ex.$('.qq')).fill('OPP means line up opposite the play call.'); await (await ex.$('.qtf')).selectOption('1');
  await C.click('#leSave'); ok(await wait(async()=>/Our RB alignment/.test(await C.textContent('#ceUnits'))), 'Our own lesson (parts, check, exit question) is added');
  await C.click('[data-addsys="1"]'); await C.waitForSelector('.mbox .pick input'); await C.check('.mbox .pick label:has-text("BANG BUBBLE") input'); await C.click('#psOk');
  ok(await wait(async()=>/BANG BUBBLE/.test(await C.textContent('#ceUnits'))), '+ From Our System adds an entry as a lesson');
  ok(/Unit test/.test(await C.textContent('#ceUnits')) && /Course final/.test(await C.textContent('#ceUnits')), 'Unit tests and the course final show in the course');
  await C.check('#ceOn'); await C.waitForTimeout(900);
  const c0=R.getAt('/schools/melissa/off/courses/'+cid)||{};
  ok(c0.on && c0.pass===80 && c0.due==='2027-01-15' && c0.lock!==false, 'Course saves on, pass mark, due date and lock order');
  ok(!(JSON.stringify(c0.units)||'').includes('s-option'), 'A lesson turned off in the library is left out of the ready-made course');
  await C.screenshot({path:OUT+'os-course.png',fullPage:true});

  // players & codes
  await C.click('#t-players'); await C.click('#plRoster');
  await C.fill('#imT', (await C.inputValue('#imT'))+'\n44 LB Kobe Grant 11'); await C.click('#imOk');
  ok(await wait(async()=>(await C.$$('#plList .item')).length===4), 'Four players added from the roster');
  const pl=R.getAt('/schools/melissa/off/players')||{}, byN=n=>Object.values(pl).find(p=>p.name===n)||{};
  const rb=byN('Marcus Hill'), lb=byN('Kobe Grant');
  ok(/^[A-Z2-9]{6}$/.test(rb.code||'') && rb.pos==='RB' && lb.pos==='LB', 'Each player has a 6-letter code and position');
  const key=(R.getAt('/pcodes/'+rb.code)||{}).key;
  ok(await wait(()=>{ const B=R.getAt('/coursepub/'+key); return B && B.v===2 && B.courses && B.courses.length===1 && B.pos && B.pos[rb.pid]==='RB' }), 'Player copy published with positions');
  const B=R.getAt('/coursepub/'+key)||{courses:[{units:[]}]}, allL=[].concat(...B.courses[0].units.map(u=>u.ls));
  ok(allL.every(l=>l.ch&&l.ch.length&&l.obj!==undefined), 'Every lesson in the player copy is in parts with an objective');
  ok(allL.some(l=>l.t==='BANG BUBBLE'&&l.ch.some(c=>/overhang/.test(c.p))), 'Our System lesson is in the player copy');
  ok(!JSON.stringify(B).includes('Marcus'), 'Player copy holds no player names');

  // ---------- player app ----------
  const pcx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}); await block(pcx);
  const P=await pcx.newPage(); const perr=[]; P.on('pageerror',e=>perr.push(e.message));
  await P.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9131'} });
  await P.goto(U+'learn.html'); await P.fill('#codeIn',rb.code.toLowerCase()); await P.click('#inGo');
  ok(await wait(()=>P.isVisible('#v-home')) && /RB room/.test(await P.textContent('#courses')), 'RB signs in with his code and sees the RB room');
  await P.click('#courses .card'); await P.waitForSelector('#cUnits .ls');
  const locks=await P.$$eval('#cUnits .ls',x=>x.map(e=>e.classList.contains('lock')));
  ok(!locks[0] && locks[1] && locks[locks.length-1], 'Only the first lesson is open; the rest unlock in order');
  ok(/Unit test/.test(await P.textContent('#cUnits')) && /Course final/.test(await P.textContent('#cUnits')), 'Player sees unit tests and the final in the course');
  await P.click('#cUnits .ls >> nth=1',{force:true}); await P.waitForTimeout(300); ok(await P.isVisible('#v-course'), 'Tapping a locked lesson does nothing');
  await P.click('#cUnits .ls >> nth=0'); await P.waitForSelector('#lRun .lobj');
  ok(/Objective/.test(await P.textContent('#lRun')), 'Lesson opens with the objective and the plan');
  await P.screenshot({path:OUT+'os-player-intro.png'});
  // first part: a wrong answer keeps Next locked; choices stay in the same order
  await clickNext(P); await P.waitForSelector('#lRun .lq');
  const order1=await P.$$eval('#lRun .lq .ans, #lRun .lq .lord li, #lRun .lq .ltg',x=>x.map(e=>e.textContent));
  await answer(P,'#lRun',false); ok(!(await nextOn(P)) && /Try again/.test(await P.textContent('#lRun .why')), 'Wrong answer: try again, and Next stays locked');
  await answer(P,'#lRun',true); ok(await nextOn(P), 'Right answer unlocks Next');
  await P.screenshot({path:OUT+'os-player-part.png',fullPage:true});
  await P.click('#lBack'); await P.click('#cUnits .ls >> nth=0'); await P.waitForSelector('#lRun .lobj'); await clickNext(P); await P.waitForSelector('#lRun .lq');
  const order2=await P.$$eval('#lRun .lq .ans, #lRun .lq .lord li, #lRun .lq .ltg',x=>x.map(e=>e.textContent));
  ok(JSON.stringify(order1)===JSON.stringify(order2), 'Answer choices stay in the same order when the lesson is opened again');
  await P.click('#lBack'); await P.click('#cUnits .ls >> nth=0'); await P.waitForSelector('#lRun .lobj');
  const r1=await runLesson(P,{wrongFirst:true});
  ok(r1.retryOk, 'Every part with a wrong first answer kept Next locked until it was right');
  ok(/Lesson complete/.test(r1.end||'') && r1.exit===5, 'Exit ticket: 5 questions, passed ('+r1.parts+' parts)');
  const k1=B.courses[0].units[0].ls[0].key;
  ok(await wait(()=>{ const r=R.getAt('/cprog/melissa/'+rb.code+'/'+k1); return r&&r.done&&r.tot===5&&r.pct===100 }), 'Progress saves: done, 5 of 5');
  await P.screenshot({path:OUT+'os-player-done.png'});
  // next lesson: warm-up from the last lesson; fail the exit ticket twice → reteach
  await P.click('#lRun .lnext[data-l]'); await P.waitForSelector('#lRun .lobj');
  const r2=await runLesson(P,{exitRight:false});
  ok(r2.warm===2, 'Second lesson starts with a 2-question warm-up from the lesson before');
  ok(/Reteach/.test(r2.end||'') && /need 80%/.test(await P.textContent('#lRun')), 'Failing the exit ticket shows the reteach');
  ok((await P.$$('#lRun details.lrd')).length>0 && await P.isVisible('#lRun .lmiss'), 'Reteach lists the parts to review and the missed questions');
  await P.screenshot({path:OUT+'os-player-reteach.png',fullPage:true});
  await clickNext(P); for(let i=0;i<5;i++){ await P.waitForSelector('#lRun .lq'); await answer(P,'#lRun',false); await clickNext(P) }
  const k2=B.courses[0].units[0].ls[1].key;
  ok(await wait(()=>{ const r=R.getAt('/cprog/melissa/'+rb.code+'/'+k2); return r&&!r.done&&r.tries===2 }), 'Two failed exit tickets are saved (tries 2, not passed)');
  // the LB doesn't get the RB course
  const lbx=await b.newContext({viewport:{width:390,height:844}}); await block(lbx); const Q=await lbx.newPage(); await Q.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9131'} });
  await Q.goto(U+'learn.html?code='+lb.code);
  ok(await wait(()=>Q.isVisible('#v-home')) && /No courses for you yet/.test(await Q.textContent('#courses')), 'The LB does not see the RB-only course');

  // ---------- coach: progress and reteach flags, codes ----------
  await C.click('#t-prog'); await C.click('#prRefresh');
  ok(await wait(async()=>/Marcus Hill/.test(await C.textContent('#prFlag'))), 'Needs reteach lists the RB after two failed exit tickets');
  ok(await wait(async()=>/Reteach/.test(await C.textContent('#prBody'))), 'Progress table flags him');
  ok(await wait(async()=>(await C.$$('#prMiss .item')).length>0), 'Most-missed questions list fills in');
  await C.screenshot({path:OUT+'os-progress.png',fullPage:true});
  await C.click('#t-players'); const rbRow=C.locator('#plList .item', {hasText:'Marcus Hill'});
  await rbRow.locator('[data-reset]').click();
  ok(await wait(()=>{ const p=R.getAt('/schools/melissa/off/players/'+rb.pid); return p && p.code!==rb.code }), 'New code saves');
  const nc=R.getAt('/schools/melissa/off/players/'+rb.pid).code;
  ok(!R.getAt('/pcodes/'+rb.code) && R.getAt('/cprog/melissa/'+nc+'/'+k1), 'Old code stops working; progress moves to the new code');

  // Import entries from a file (built from the program's PDFs)
  const imp={type:'solutions-import',v:1,title:'Test import',sys:[{cat:'form',name:'GOLD',what:'2x2.',dia:{o:[[-4.2,0,''],[-2.1,0,''],[0,0,'C'],[2.1,0,''],[4.2,0,''],[0,-4,'QB'],[-17,-0.6,'1'],[-11,-1.8,'2'],[19,-1.8,'3'],[27,-0.6,'4']],L:[],vx:[-21,34.5],vy:[-7,3],hm:[[0,'Hash']]},jobs:{WR:'#1 and #4 wide.'}},{cat:'align',name:'1 WR SPLITS',what:'Single WR splits.',jobs:{WR:'Boundary: STD.'}},{cat:'form',name:'TRIPS RT',what:'dup'}],
    lib:[{cat:'off',title:'Our personnel groupings',obj:'I can name our personnel.',ch:[{h:'Animals',p:'CHEETAH = 10 P',lv:'b',q:{t:'tf',q:'CHEETAH is 10 personnel.',c:true}}],ex:[]}],gloss:[{t:'STD',w:'Split the difference.'}],words:{f2x2:{d:'Gold'}}};
  fs.writeFileSync(OUT+'imp.json', JSON.stringify(imp));
  await C.click('#t-sys'); await C.setInputFiles('#sysImport', OUT+'imp.json');
  ok(await wait(()=>C.isVisible('#imGo')) && (await C.$$('.mbox .pick input[disabled]')).length===1, 'Import shows a checklist and skips what we already have (TRIPS RT)');
  await C.click('#imGo');
  ok(await wait(()=>{ const s=Object.values(R.getAt('/schools/melissa/off/sys')||{}); return s.some(e=>e.name==='GOLD'&&e.dia&&e.dia.vx) && s.some(e=>e.cat==='align') && s.filter(e=>e.name==='TRIPS RT').length===1 }), 'Imported entries saved (formation with its field view, a splits entry), no duplicates');
  ok(await wait(()=>Object.values(R.getAt('/schools/melissa/off/lib/own')||{}).some(t=>t.title==='Our personnel groupings') && Object.values(R.getAt('/schools/melissa/off/gloss')||{}).some(g=>g.t==='STD') && (R.getAt('/schools/melissa/off/words/f2x2')||{}).d==='Gold'), 'Imported library lesson, glossary term and our word saved');
  ok(/Splits & alignment/.test(await C.textContent('#sysCats')), 'Our System has the Splits & alignment kind');
  await C.locator('#sysList .item',{hasText:'2x2.'}).locator('[data-se]').click(); await C.waitForSelector('#seDia svg');
  ok(await C.evaluate(()=>document.querySelector('#seDia svg').getAttribute('viewBox')==='0 0 777 140'), 'Diagram builder keeps the imported field view');
  await C.click('.mbox [data-x]');

  // Learn our system course
  await C.click('#t-sys'); await C.click('#sysCourse'); ok(await wait(async()=>await C.isVisible('#cEdit') && /Formations/.test(await C.inputValue('[data-ut="0"]'))), 'Make a "Learn our system" course builds units by category');

  ok(lerr.length===0, 'No page errors on the home and in-season pages'+(lerr.length?': '+lerr.join(' | '):''));
  ok(cerr.length===0, 'No page errors on the offseason app'+(cerr.length?': '+cerr.join(' | '):''));
  ok(perr.length===0, 'No page errors on the player app'+(perr.length?': '+perr.join(' | '):''));
  await b.close(); R.srv.close(); srv.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})().catch(e=>{ console.error(e); process.exit(1) });
