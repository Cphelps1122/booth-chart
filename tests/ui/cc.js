// Mock game coordinator modes: board view, matchup odds, Play Lab, Def Coord, AI vs AI, Matrix
// Run: node tests/ui/cc.js   (screenshots go to $SHOT_DIR, default a temp folder)
const {chromium}=require('playwright'); const http=require('http'), fs=require('fs'), path=require('path'), os=require('os');
const ROOT='/home/claude/booth-chart', OUT=(process.env.SHOT_DIR || path.join(os.tmpdir(),'booth-shots')+'/'); fs.mkdirSync(OUT,{recursive:true});
const TMP=path.join(os.tmpdir(),'cc-files'); fs.mkdirSync(TMP,{recursive:true});
// their film: fronts, coverages (with shell), some pressure
const H=["PLAY #","ODK","QTR","SERIES","DN","DIST","YARD LN","HASH","PLAY TYPE","RESULT","GN/LS","O FORMATION","FRONT","COVERAGE","BLITZ","MFC/MFO/0","TEAM"];
const FRONTS=['OVER','UNDER','ODD'], COVS=[['3','MFC'],['1','MFC'],['4','MFO'],['2','MFO'],['3','MFC'],['0','0']];
const game=(n,seed)=>Array.from({length:n},(_,i)=>{ const d=i%3!==2, cv=COVS[(i+seed)%COVS.length]; return [i+1,d?'D':'O',1+i%4,1+(i>>3),1+i%3,10-(i%3)*3,-30+(i%40),'M',i%2?'Run':'Pass',i%2?'Rush':'Complete',(i*5+seed)%11-2,'TRIPS',d?FRONTS[(i+seed)%3]:'',d?cv[0]:'',d&&(i%5===0||cv[1]==='0')?'MIKE':'',d?cv[1]:'','THEM'] });
const F1=path.join(TMP,'Them vs A.csv'); fs.writeFileSync(F1,[H.join(',')].concat(game(240,1).map(r=>r.join(','))).join('\n'));
http.createServer((q,r)=>{ const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
  r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r) }).listen(8781);
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
const wait=async(fn,ms=10000)=>{ const t=Date.now(); while(Date.now()-t<ms){ if(await fn()) return true; await new Promise(r=>setTimeout(r,200)) } return false };
async function page(b,vp,film){ const ctx=await b.newContext({viewport:vp,deviceScaleFactor:2}); await ctx.route(/googleapis\.com|gstatic|firebaseio|fonts\./, r=>r.fulfill({status:200,body:'{}'}));
  await ctx.addInitScript(()=>{ window.SOL_TEST=1 });
  const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); await p.goto('http://localhost:8781/mock.html'); await p.waitForTimeout(1200);
  if(film){ await p.setInputFiles('#fThem',[F1]); await p.waitForTimeout(800) }
  return p }
(async()=>{
 const b=await chromium.launch();
 console.log('1. Off Coord on the board view');
 let P=await page(b,{width:1366,height:1024},true);
 await P.click('#sampleBtn'); await P.waitForTimeout(700);
 ok(await P.evaluate(()=>__coord.VIEW==='top' && /Board/.test(document.getElementById('viewBtn').textContent)),'opens on the board view');
 ok(await P.evaluate(()=>[...document.querySelectorAll('#modeBar [data-m]')].map(b=>b.textContent).join('|'))==='Off Coord|Def Coord|Play Lab|AI vs AI|Matrix','mode bar: Off Coord, Def Coord, Play Lab, AI vs AI, Matrix');
 ok(/Tap a play/.test(await P.textContent('#mx')),'matchup card asks for a play first');
 const t0=Date.now(); await P.evaluate(()=>{ const x=[...document.querySelectorAll('#grid .gc button')].find(b=>/MESH/.test(b.textContent)); x.click() }); await P.waitForTimeout(300); const ms=Date.now()-t0;
 const card=await P.evaluate(()=>({t:document.getElementById('mx').innerText, sub:document.getElementById('mxSub').textContent, o:__coord.ODDS&&__coord.ODDS.S}));
 console.log('  card in',ms,'ms:',card.sub); ok(/Success/i.test(card.t)&&/Exp EPA/i.test(card.t)&&/Comp/i.test(card.t)&&/Sack/i.test(card.t),'tapping MESH shows success, EPA, completion, sack');
 ok(card.o && card.o.n===400 && Object.keys(card.o.tg).length>=2,'route target shares are worked out ('+JSON.stringify(card.o&&card.o.tg)+')');
 ok(/Toughest look/.test(card.t),'card names the toughest look for the call');
 const zl=await P.evaluate(()=>{ const z=__coord.zonesFor(); return {n:z.filter(Boolean).length, kinds:[...new Set(z.filter(Boolean).map(q=>q.t))], cov:__coord.look.cov, sh:__coord.look.sh} }); console.log('  ',zl);
 ok(zl.n>=6,'their coverage is drawn: zones / man for the back seven');
 await P.locator('#game .fieldbox').screenshot({path:OUT+'cc_board_mesh.png'});
 // the same spot, two looks: the tilts move the numbers the right way
 const tl=await P.evaluate(()=>{ const all=__mock.allPlays(), V=all.find(p=>/VERTS/.test(p.name)), R=all.find(p=>p.run);
   const e=(c,L)=>{ const S=__coord.sim(c,L,600); return S.epa/S.n };
   return { v2:e(V,{sh:'MFO',cov:'Cover 2'}), v1:e(V,{sh:'MFC',cov:'Cover 1'}), r2:e(R,{sh:'MFO',cov:'Cover 4'}), r0:e(R,{sh:'0',cov:'Cover 0',blitz:'All out'}) } }); console.log('  ',tl);
 ok(tl.v1>tl.v2,'verts do better against 1-high than 2-high');
 ok(tl.r2>tl.r0 || Math.abs(tl.r2-tl.r0)<.05,'runs are not hurt by a light 2-high box');
 await P.click('#snapBtn'); await wait(()=>P.evaluate(()=>!__coord.anim && __mock.G.snaps.length===1),12000);
 ok(await P.evaluate(()=>__mock.G.snaps.length===1),'snapping it plays the down');

 console.log('2. Matrix');
 await P.evaluate(()=>{ const G=__mock.G; G.wait=false; G.fourth=false });
 const tm=Date.now(); await P.click('#modeBar [data-m=mx]'); await wait(()=>P.evaluate(()=>!!document.querySelector('.mxt')),15000); console.log('  matrix in',Date.now()-tm,'ms');
 const mx=await P.evaluate(()=>({rows:document.querySelectorAll('.mxt tbody tr').length, cols:document.querySelectorAll('.mxt thead th').length, best:document.querySelectorAll('.mxt td.best').length, head:[...document.querySelectorAll('.mxt thead th')].map(t=>t.innerText.split('\n')[0])}));
 console.log('  ',mx); ok(mx.rows>=5 && mx.cols>=4 && mx.best>=3,'matrix: calls by their looks, best call boxed per look');
 await P.locator('#mxModal > div').screenshot({path:OUT+'cc_matrix.png'});
 await P.evaluate(()=>document.querySelector('.mxt [data-mxp]').click()); await P.waitForTimeout(400);
 ok(await P.evaluate(()=>document.getElementById('mxModal').hidden && !document.getElementById('snapbar').hidden),'tapping a call in the matrix picks it, ready to snap');
 await P.click('#unsel');

 console.log('3. Play Lab');
 const before=await P.evaluate(()=>{ const G=__mock.G; return {dn:G.dn,dist:G.dist,ball:G.ball,snaps:G.snaps.length,us:G.us} });
 await P.click('#modeBar [data-m=lab]'); await P.waitForTimeout(400);
 ok(await P.evaluate(()=>__coord.MODE==='lab' && !!document.getElementById('labPlay')),'Play Lab opens with its controls');
 await P.selectOption('#labDn','3'); await P.fill('#labDist','8'); await P.dispatchEvent('#labDist','change');
 await P.selectOption('#labCov','Cover 2'); await P.waitForTimeout(400);
 ok(await P.evaluate(()=>__coord.LAB.L.sh==='MFO' && __coord.LAB.L.cov==='Cover 2' && __mock.G.dn===3 && __mock.G.dist===8),'picking Cover 2 sets a 2-high shell; 3rd & 8 is set');
 ok(/vs Cover 2/.test(await P.textContent('#mxSub')),'card shows the call against the chosen look');
 await P.locator('#game .fieldbox').screenshot({path:OUT+'cc_lab.png'});
 for(let i=0;i<2;i++){ await P.click('#labSnap'); await wait(()=>P.evaluate(()=>!__coord.anim),12000); await P.waitForTimeout(300) }
 ok(await P.evaluate(()=>(__coord.LAB.log||[]).length===2),'lab snaps run and are listed');
 await P.click('#labBack'); await P.waitForTimeout(400);
 const after=await P.evaluate(()=>{ const G=__mock.G; return {dn:G.dn,dist:G.dist,ball:G.ball,snaps:G.snaps.length,us:G.us} });
 ok(JSON.stringify(before)===JSON.stringify(after),'leaving the lab puts the game back exactly; lab snaps did not count');

 console.log('4. Def Coord');
 await P.click('#modeBar [data-m=def]'); await wait(()=>P.evaluate(()=>document.querySelectorAll('[data-look]').length>0),10000);
 const looks=await P.evaluate(()=>[...document.querySelectorAll('[data-look]')].map(b=>b.innerText.replace(/\n/g,' | '))); console.log('  ',looks.slice(0,3));
 ok(looks.length>=3 && looks.every(t=>/Their best answer/.test(t)),'look buttons show how their AI would answer each look');
 ok(await P.evaluate(()=>[...document.querySelectorAll('#grid .gc button')].every(b=>b.disabled)),'our sheet is locked: their AI calls it');
 await P.locator('#act').screenshot({path:OUT+'cc_def.png'});
 const n0=await P.evaluate(()=>__mock.G.snaps.length);
 await P.evaluate(()=>document.querySelector('[data-look]').click()); await wait(()=>P.evaluate(n=>__mock.G.snaps.length>n && !__coord.anim,n0),15000);
 const ds=await P.evaluate(()=>__mock.G.snaps[__mock.G.snaps.length-1]); console.log('  AI called',ds.call,'vs',ds.sh,ds.cov);
 ok(!!ds.call,'picking a look snaps a call from our sheet against it');

 console.log('5. AI vs AI');
 await P.click('#modeBar [data-m=ai]');
 const n1=await P.evaluate(()=>__mock.G.snaps.length);
 await wait(()=>P.evaluate(n=>__mock.G.snaps.length>=n+6||__mock.G.over,n1),90000);
 const n2=await P.evaluate(()=>__mock.G.snaps.length); ok(n2>=n1+6,'AI vs AI plays on its own ('+(n2-n1)+' snaps)');
 await P.click('#aiPause'); await P.waitForTimeout(3500); const n3=await P.evaluate(()=>__mock.G.snaps.length); await P.waitForTimeout(3000);
 ok(await P.evaluate(n=>__mock.G.snaps.length===n,n3),'pause stops it');
 await P.locator('#game .fieldbox').screenshot({path:OUT+'cc_ai.png'});
 await P.click('#viewBtn'); ok(await P.evaluate(()=>__coord.VIEW==='cam' && localStorage.getItem('sol-mock-view')==='"cam"'),'View switches to Behind and is kept on this device');
 await P.click('#viewBtn');
 ok(P.errs.length===0,'no page errors '+P.errs.join(' | '));

 console.log('6. Phone, no film');
 let Q=await page(b,{width:390,height:844},false); await Q.click('#sampleBtn'); await Q.waitForTimeout(700);
 await Q.evaluate(()=>{ const x=[...document.querySelectorAll('#grid .gc button')].find(b=>/STICK/.test(b.textContent)); x.click() }); await Q.waitForTimeout(400);
 ok(/high school averages/.test(await Q.textContent('#mx')),'no film: the card says it uses high school averages');
 ok(await Q.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'nothing runs off the side of a phone');
 await Q.locator('#game .fieldbox').screenshot({path:OUT+'cc_phone_board.png'}); await Q.screenshot({path:OUT+'cc_phone.png'});
 await Q.click('#modeBar [data-m=def]'); await wait(()=>Q.evaluate(()=>document.querySelectorAll('[data-look]').length>0),10000);
 ok(await Q.evaluate(()=>[...document.querySelectorAll('[data-look] b')].map(b=>b.textContent).join('|')).then(t=>/Cover 3/.test(t)&&/Cover 0/.test(t)),'no film: Def Coord offers the standard looks');
 ok(Q.errs.length===0,'no page errors on the phone '+Q.errs.join(' | '));
 console.log('\n'+pass+' passed, '+fail+' failed'); process.exit(fail?1:0);
})();
