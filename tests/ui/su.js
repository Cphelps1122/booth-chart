// Season upload: many Hudl exports at once, each game filed to its week (opponent scout) or the Self scout folder (our games)
// Run: node tests/ui/su.js   (screenshots go to $SHOT_DIR, default a temp folder)
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'), fs=require('fs'), path=require('path'), os=require('os');
const ROOT='/home/claude/booth-chart', OUT=(process.env.SHOT_DIR || path.join(os.tmpdir(),'booth-shots')+'/'), SEASON='season-aaaaaaaaaaaaaaaa';
fs.mkdirSync(OUT,{recursive:true});
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
const wait=async(fn,ms=12000)=>{ const t=Date.now(); while(Date.now()-t<ms){ if(await fn()) return true; await new Promise(r=>setTimeout(r,250)) } return false };
// Hudl CSV exports: play numbers restart each game; TEAM names both sides
const H='PLAY #,ODK,QTR,SERIES,DN,DIST,YARD LN,PLAY TYPE,RESULT,GN/LS,O FORMATION,FRONT,COVERAGE,BLITZ,TEAM';
const game=(teamA,teamB,odk)=>{ const r=[]; for(let i=1;i<=40;i++){ const run=i%2===0; r.push([i,odk,1,1+Math.floor(i/6),1+i%3,10,-(20+i%30),run?'Run':'Pass',run?'Rush':'Complete',run?4:9,'TRIPS','OVER','3','No',i%2?teamA:teamB].join(',')) } return r };
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sup-')), f1=path.join(dir,'desoto scout.csv'), f2=path.join(dir,'our games.csv'), f3=path.join(dir,'broken.csv');
fs.writeFileSync(f1,[H].concat(game('DeSoto High School','North Mesquite','D'),game('DeSoto High School','Cedar Hill','D'),game('Lamar','Arlington','D')).join('\n'));
fs.writeFileSync(f2,[H].concat(game('Melissa','Lebanon Trail','O'),game('Melissa','Liberty','O')).join('\n'));
fs.writeFileSync(f3,'nothing,useful\n1,2');
const seed={admins:{},members:{u1:'melissa'},schools:{melissa:{season:SEASON,profile:{name:'Melissa',mascot:'Cardinals'},
  schedule:[{date:'2026-10-23',opp:'Lebanon Trail',ha:'H'},{date:'2026-11-06',opp:'Liberty',ha:'A'},{date:'2026-11-20',opp:'DeSoto',ha:'H'}],
  weeks:{'2026-11-20':{report:{files:[{name:'already here.xlsx',data:JSON.stringify({h:['PLAY #'],r:[[1]]})}]}}}, games:{[SEASON]:{list:{}}}}}};
http.createServer((q,r)=>{ const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
  r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r) }).listen(8772);
(async()=>{
 const R=start(seed,9132), b=await chromium.launch(), ctx=await b.newContext({viewport:{width:1280,height:1300}});
 await ctx.route(/googleapis\.com|gstatic|fonts\./, r=>r.fulfill({status:200,body:'{}'}));
 const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
 await p.addInitScript(([SEASON])=>{ window.SOL_CONFIG={db:'http://localhost:9132',apiKey:'x'}; localStorage.setItem('solutions-auth-v1', JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'melissa',profile:{name:'Melissa',mascot:'Cardinals'}})); localStorage.setItem('cardinals-booth-season-v1', SEASON) },[SEASON]);
 await p.goto('http://localhost:8772/reports.html'); await p.waitForTimeout(3000);
 ok(await p.evaluate(()=>!!document.getElementById('seasonUp')),'Season upload sits next to the week folders');
 await p.click('#seasonUp'); await p.setInputFiles('#supFile',[f1,f2,f3]);
 ok(await wait(()=>p.evaluate(()=>document.querySelectorAll('[data-supi]').length===5)),'every game in every file is listed (5 games from 2 files)');
 const L=await p.evaluate(()=>[...document.querySelectorAll('[data-supi]')].map(s=>({g:s.closest('tr').querySelector('b').textContent, v:s.value})));
 console.log('   ',JSON.stringify(L));
 ok(L.filter(x=>x.v==='2026-11-20').length===2,'DeSoto\'s two games go to the DeSoto week');
 ok(L.filter(x=>x.v==='self').length===2,'our two games go to Self scout');
 ok(L.filter(x=>x.v==='').length===1,'a game of two teams not on our schedule is skipped');
 ok(await p.evaluate(()=>/couldn't be read/.test(document.getElementById('supList').textContent)),'a file that isn\'t a Hudl export says so');
 await p.screenshot({path:OUT+'season_upload.png',fullPage:true});
 await p.click('#supSave');
 ok(await wait(()=>p.evaluate(()=>/Saved 4 games to 2 folders/.test(document.getElementById('supMsg').textContent))),'saves 4 games to 2 folders');
 const wk=R.db.schools.melissa.weeks['2026-11-20'].report.files, self=R.db.schools.melissa.selfscout.report.files;
 const arr=x=>Array.isArray(x)?x:Object.values(x);
 ok(arr(wk).length===3 && arr(wk)[0].name==='already here.xlsx','the DeSoto week keeps what was already there and adds 2');
 ok(arr(self).length===2 && JSON.parse(arr(self)[0].data).r.length===40,'Self scout gets our 2 games, 40 plays each');
 // the saved files read back as Hudl data the reports and sim understand
 const back=await p.evaluate(f=>{ const d=JSON.parse(f.data), x=SK.load([{name:f.name,header:d.h,rows:d.r}],{}); return {games:x.games.length, plays:SK.plays(x).length} }, arr(wk)[1]);
 ok(back.games===1 && back.plays===40,'a saved game reads back as one game of 40 plays');
 console.log('   uploading the same files again');
 await p.click('#supX'); await p.click('#seasonUp'); await p.setInputFiles('#supFile',[f1,f2]);
 await wait(()=>p.evaluate(()=>document.querySelectorAll('[data-supi]').length===5)); await p.click('#supSave');
 ok(await wait(()=>p.evaluate(()=>/0 games.*4 already there/.test(document.getElementById('supMsg').textContent))),'the same games aren\'t added twice');
 ok(arr(R.db.schools.melissa.weeks['2026-11-20'].report.files).length===3,'still 3 files in the DeSoto week');
 ok(p.errs.length===0,'no page errors'+(p.errs.length?': '+p.errs.join(' | '):''));
 console.log('\n'+pass+' passed, '+fail+' failed'); await b.close(); process.exit(fail?1:0);
})().catch(e=>{ console.log('Error:',e.message); process.exit(1) });
