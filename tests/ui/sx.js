// Pregame Sim v2: confidence, drive endings, who's out, learning from past games (replay), and Game Impact's "What the sim learns from"
// Run: node tests/ui/sx.js   (screenshots go to $SHOT_DIR, default a temp folder)
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT='/home/claude/booth-chart', OUT=(process.env.SHOT_DIR || path.join(require('os').tmpdir(),'booth-shots')+'/'), SEASON='season-aaaaaaaaaaaaaaaa';
fs.mkdirSync(OUT,{recursive:true});
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
const wait=async(fn,ms=12000)=>{ const t=Date.now(); while(Date.now()-t<ms){ if(await fn()) return true; await new Promise(r=>setTimeout(r,250)) } return false };
// a defense's Hudl film: ODK D rows from two of its games
const H=['PLAY #','ODK','QTR','SERIES','DN','DIST','YARD LN','PLAY TYPE','RESULT','GN/LS','O FORMATION','FRONT','COVERAGE','BLITZ','MFC/MFO/0','TEAM'];
const film=(teams,soft)=>{ const r=[]; teams.forEach((tm,g)=>{ for(let i=1;i<=70;i++){ const run=i%2===0, dn=1+i%3; r.push([i,'D',1+Math.floor((i-1)/18),1+Math.floor(i/6),dn,10,(i*7)%2?-(15+i%30):(10+i%35),run?'Run':'Pass',run?'Rush':(i%3?'Complete':'Incomplete'),run?[2,4,6,1,9,3][i%6]+soft:(i%3?[8,12,5,16][i%4]+soft:0),i%3?'TRIPS RT':'DBLS','OVER','3',i%5?'No':'Yes',i%3?'1-HIGH':'2-HIGH',tm]) } }); return [{name:'film.xlsx',data:JSON.stringify({h:H,r})}] };
// one of our charted games: 40 plays, ball carriers #22 and #5
const snaps=(g,bonus)=>{ const o={}; for(let i=1;i<=40;i++){ const run=i%2===0; o['s'+i]={id:'s'+i,n:i,t:i,qtr:1+Math.floor((i-1)/10),series:1+Math.floor((i-1)/5),dn:1+i%3,dist:10,yl:'O'+(20+i%30),form:i%3?'TREY RT':'DOUBLES',call:run?(i%4?'INSIDE VEER':'COUNTER 44'):(i%3?'SNAG':'DAGGER'),callType:run?'run':'pass',pt:run?'Run':'Pass',res:run?'Rush':(i%3?'Complete':'Incomplete'),gain:run?[3,6,4,8,2,11][i%6]+bonus:(i%3?[7,12,5,18][i%4]+bonus:0),carrier:run?(i%4?'22':'5'):null,target:run?null:'3',shell:'1-HIGH',blitz:'No'} } return o };
const past=[['2026-09-04','Prosper',2],['2026-09-11','Celina',-1],['2026-09-18','Lovejoy',0],['2026-09-25','Royse City',1]];
const list={}, games={}, weeks={};
past.forEach(([d,opp,b],i)=>{ const c='g'+(i+1); list[c]={opp,date:d,plays:40,real:1,gc:'X',updated:1,final:{us:21+7*b,them:14}}; games[c]={meta:{opp,gameDate:d,gc:'X',final:{us:21+7*b,them:14,at:1}},snaps:snaps(c,b)}; weeks[d]={report:{files:film([opp+' A',opp+' B'],b)}} });
weeks['2026-12-11']={report:{files:film(['Anna A','Anna B','Anna C'],0)}};
const seed={admins:{},members:{u1:'melissa'},schools:{melissa:{season:SEASON,profile:{name:'Melissa'},schedule:past.map(([d,opp])=>({date:d,opp,ha:'H'})).concat([{date:'2026-12-11',opp:'Anna',ha:'H'}]),weeks,games:Object.assign({[SEASON]:{list}},games)}}};
http.createServer((q,r)=>{ const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
  r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r) }).listen(8771);
(async()=>{
 const R=start(seed,9131), b=await chromium.launch();
 const open=async(page)=>{ const ctx=await b.newContext({viewport:{width:1280,height:1400}}); await ctx.route(/googleapis\.com|gstatic|fonts\./, r=>r.fulfill({status:200,body:'{}'}));
   const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
   await p.addInitScript(([SEASON])=>{ window.SOL_CONFIG={db:'http://localhost:9131',apiKey:'x'}; localStorage.setItem('solutions-auth-v1', JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'melissa',profile:{name:'Melissa'}})); localStorage.setItem('cardinals-booth-season-v1', SEASON) },[SEASON]);
   await p.goto('http://localhost:8771/'+page); await p.waitForTimeout(3000); return p };
 console.log('1. The preview shows how sure it is, and how drives end');
 const P=await open('reports.html');
 await P.evaluate(()=>{ const o=[...document.querySelectorAll('button')].find(x=>/open report/i.test(x.textContent)); if(o) o.click() }); await P.waitForTimeout(800);
 await P.evaluate(()=>{ const t=document.querySelector('[data-tpl="sim"]'); if(t) t.click() }); await P.waitForTimeout(500);
 ok(await wait(()=>P.evaluate(()=>!!document.querySelector('.pv-conf'))),'the confidence line shows');
 const v=await P.evaluate(()=>({conf:(document.querySelector('.pv-conf')||{}).textContent||'', ends:!!document.querySelector('.pv-ends'), endsLeg:[...document.querySelectorAll('.pv-ends span')].length, like:[...document.querySelectorAll('.pv-models')].map(x=>x.textContent).join(' | ')}));
 console.log('   ',v.conf.slice(0,160)); ok(/confidence/.test(v.conf) && /of their plays/.test(v.conf) && /8 of 10/.test(v.conf),'it says what the forecast stands on and what the range means');
 ok(v.ends && v.endsLeg>=3,'how our drives end, across every simulated game'); ok(/Calling it like we do/.test(v.like) && /Best call every time/.test(v.like),'calling it like us vs the best call every time');
 await P.screenshot({path:OUT+'simv2.png',fullPage:true});
 console.log("2. Who's out");
 const pts0=await P.evaluate(()=>+((document.querySelector('.pv-score b')||{}).textContent||0));
 await P.fill('#simOut','22'); await P.dispatchEvent('#simOut','change');
 ok(await wait(()=>P.evaluate(()=>/Leaving out #22/.test((document.querySelector('.pv-conf')||{}).textContent||''))),'leaving out #22 shows on the forecast');
 console.log('3. Learn from past games: replays each past week against that week\'s film');
 await P.click('[data-simreplay]');
 ok(await wait(()=>{ const r=R.db.schools.melissa.simReplay; return r && Object.keys(r).length>=2 },30000),'replayed past games are saved: '+Object.keys(R.db.schools.melissa.simReplay||{}).join(', '));
 const rec=Object.values(R.db.schools.melissa.simReplay||{})[0]||{};
 ok(rec.f && rec.a && isFinite(rec.f.ypp) && isFinite(rec.a.ypp) && rec.src==='app','each holds the forecast and what really happened ('+(rec.f&&rec.f.ypp)+' vs '+(rec.a&&rec.a.ypp && rec.a.ypp.toFixed(2))+' yards a play)');
 ok(!Object.keys(R.db.schools.melissa.simReplay||{}).includes('2026-09-04'),'the first game is skipped: no games of ours before it to forecast from');
 const al=R.db.schools.melissa.simAllowed||{}; ok(Object.keys(al).length>=4 && al['2026-09-11'].run!=null,'what each past defense allowed is saved for opponent strength');
 ok(await wait(()=>P.evaluate(()=>/Learned from \d+ past game/.test((document.getElementById('simReplayMsg')||{}).textContent||''))),'it says how many games it learned from');
 ok(P.errs.length===0,'no page errors on Reports'+(P.errs.length?': '+P.errs.join(' | '):''));
 console.log('4. Game Impact: what the sim learns from');
 const I=await open('impact.html');
 ok(await wait(()=>I.evaluate(()=>/What the sim learns from/.test(document.body.textContent))),'the section shows on the season page');
 ok(await wait(()=>{ const c=R.db.schools.melissa.simCal; return c && c.n>=2 && 'pd' in c }),'it learns from the replayed games, points a drive included: '+JSON.stringify(R.db.schools.melissa.simCal||{}));
 const boxes=await I.evaluate(()=>[...document.querySelectorAll('[data-simoff]')].length); ok(boxes>=2,'every game it learns from has a checkbox ('+boxes+')');
 await I.screenshot({path:OUT+'simlearn.png',fullPage:true});
 const n0=R.db.schools.melissa.simCal.n;
 await I.evaluate(()=>{ const c=document.querySelector('[data-simoff]'); c.checked=false; c.dispatchEvent(new Event('change')) });
 ok(await wait(()=>{ const o=R.db.schools.melissa.simLearnOff; const c=R.db.schools.melissa.simCal; return o && Object.keys(o).length===1 && c.n===n0-1 }),'unchecking a game leaves it out of the learning');
 ok(I.errs.length===0,'no page errors on Game Impact'+(I.errs.length?': '+I.errs.join(' | '):''));
 console.log('\n'+pass+' passed, '+fail+' failed'); await b.close(); process.exit(fail?1:0);
})().catch(e=>{ console.log('Error:',e.message); process.exit(1) });
