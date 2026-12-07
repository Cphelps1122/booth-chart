// Run: node tests/ui/ep.js  (expected points screenshots + checks on the deep-pass game)
// based on  (PHONE=1 for a phone-size screen)
// Deep pass: chart a whole scripted game through the real chart screen (iPad), then check every number against
// an independent count: downs/distance/spot on each snap, score, drives, OC report, stats page, Hudl CSV.
const {chromium}=require('playwright');const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');const http=require('http'),fs=require('fs'),path=require('path');
const ROOT='/home/claude/booth-chart',SEASON='season-aaaaaaaaaaaaaaaa',d='2026-11-06',G='/schools/melissa/games/mel-anna';const GAME=require('./fixtures/deep_game.js');const OUTD=(process.env.SHOT_DIR||require('path').join(require('os').tmpdir(),'booth-shots')+'/');require('fs').mkdirSync(OUTD,{recursive:true});
const R=start({members:{u1:'melissa'},schools:{melissa:{season:SEASON,profile:{name:'Melissa'},schedule:[{date:d,opp:'Anna',ha:'H'}],games:{[SEASON]:{list:{'mel-anna':{opp:'Anna',date:d,plays:0,real:1,gc:'A1106',updated:1}}},'mel-anna':{meta:{opp:'Anna',gameDate:d,gc:'A1106'}}}}}},9181);
http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}r.setHeader('Content-Type',f.endsWith('.html')?'text/html':'text/javascript');fs.createReadStream(f).pipe(r)}).listen(8794);
const CALL=['2 POWER','CROSS SHOOT','GANG','4 ZIP'];
let pass=0,fail=0,notes=[];const ok=(c,m)=>{console.log((c?'  PASS ':'  FAIL ')+m);c?pass++:fail++};
// ---- the independent count ----
const E={snaps:[],score:0,drives:[]};{let st=null,dr=null;
 for(const x of GAME){ if(!Array.isArray(x)){ if(x.start){st={dn:0,dist:10,y:x.start==='ko'?25:20};dr={startY:st.y,plays:0,yds:0,end:''};E.drives.push(dr)} if(x.try==='good')E.score+=1; if(x.end&&dr&&!dr.end)dr.end='ended'; continue}
  const [res,g0,pl,c,td]=x;let g=(res==='Incomplete'||res==='Interception'||res==='Fumble')?0:g0;
  E.snaps.push({res,dn:st.dn,dist:st.dist,y:st.y,gain:td?100-st.y:g,td:!!td,call:CALL[c],pt:res==='Rush'?'Run':res==='Fumble'?'Run':'Pass',pl});
  dr.plays++;dr.yds+=td?100-st.y:g;
  if(td){E.score+=6;dr.end='TD';st={dn:0,dist:10,y:25};continue}
  if(res==='Interception'||res==='Fumble'){dr.end=res;continue}
  const y=Math.max(1,st.y+g);
  if(g>=st.dist)st={dn:1,dist:Math.min(10,100-y),y};else if(st.dn>=4){dr.end='Downs';}else st={dn:(st.dn||1)+1,dist:st.dist-g,y};}}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:process.env.PHONE?{width:390,height:844}:{width:1024,height:1366},hasTouch:!!process.env.PHONE});await ctx.route(/googleapis|fonts\./,r=>r.fulfill({status:200,body:'{}'}));
 const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('dialog',d=>d.accept());
 await p.addInitScript(([S])=>{window.SOL_TEST=1;window.SOL_CONFIG={db:'http://localhost:9181',apiKey:'x'};if(sessionStorage.s)return;sessionStorage.s=1;localStorage.setItem('solutions-auth-v1',JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'melissa',profile:{name:'Melissa'}}));localStorage.setItem('cardinals-booth-season-v1',S);localStorage.setItem('solutions-role','chart');localStorage.setItem('cardinals-booth-sync-v1',JSON.stringify({url:'http://localhost:9181',code:'mel-anna'}));localStorage.setItem('cardinals-last-used',String(Date.now()))},[SEASON]);
 await p.goto('http://localhost:8794/app.html');await p.waitForTimeout(2500);await p.click('#t-chart');await p.waitForTimeout(400);
 let shotN=0;
 const tap=async(sel,why)=>{ if(await p.isVisible(sel)&&await p.isEnabled(sel)){await p.click(sel);return true}
   notes.push(why+' — '+sel+' is hidden (state: '+JSON.stringify(await p.evaluate(()=>{const S=window.__sol.S,l=S.snaps.slice(-1)[0]||{};return {n:S.snaps.length,last:l.res,td:l.td,gain:l.gain,tryP:!!S.tryPending,cur:S.cur}}))+')');
   await p.screenshot({path:OUTD+'hidden_'+(++shotN)+'.png'}); if(!/logBtn/.test(sel))await p.evaluate(s=>document.querySelector(s).click(),sel); return false };
 const toast=()=>p.evaluate(()=>{const t=document.querySelector('.toast,#toast');return t?t.textContent:''});
 console.log('1. Chart the game through the chart screen');
 let i=0;
 for(const x of GAME){
  if(!Array.isArray(x)){
   if(x.q)await p.click(`#cQtr button:text-is("${x.q===5?'OT':'Q'+x.q}")`);
   if(x.start){ const id=x.start==='ko'?'#qsKo':'#qsPunt'; if(await p.isVisible(id))await p.click(id);else notes.push('quick start button not shown before drive at snap '+(i+1)); }
   if(x.try){ await tap(x.try==='good'?'#patGood':'#patNo','PAT after snap '+i) }
   if(x.end){ if(!await p.isVisible('#endSeries'))await p.click('#chartMore summary'); await tap('#endSeries','End series after snap '+i) }
   await p.waitForTimeout(150);continue}
  const [res,g,pl,c,td]=x;i++;
  { const sel=`#csPlays button:text-is("${CALL[c]}")`;
    if(await p.$(sel)&&await p.isVisible(sel))await p.click(sel);
    else { await p.fill('#csSearch',CALL[c].toLowerCase()); await p.waitForTimeout(150); let done=false; for(let tr=0;tr<3&&!done;tr++){ await p.waitForTimeout(150); for(const h of await p.$$(`#csPlays button:has-text("${CALL[c]}")`)){ try{ if(await h.isVisible()){await h.click({timeout:2000});done=true;break} }catch(e){ if(tr===2)notes.push('click fail: '+e.message.split('\n').filter(l=>/intercept|not |outside/.test(l)).slice(0,2).join(' ').slice(0,200)) } } } if(!done)notes.push('could not find play '+CALL[c]+' for snap '+i) } }
  if(!await tap(`#cRes [data-v="${res}"]`,'Result '+res+' for snap '+i)) {}
  if(td)await tap('#cRes [data-v="TD"]','TD chip for snap '+i);
  await p.waitForTimeout(120);
  const chips=[];for(const c of await p.$$('#cPlayer button'))if(await c.isVisible())chips.push(c);
  if(pl!=null){ if(chips.length>pl)await chips[pl].click().catch(async()=>{await p.waitForTimeout(200);const c2=[];for(const c of await p.$$('#cPlayer button'))if(await c.isVisible())c2.push(c);if(c2[pl])await c2[pl].click()}); else notes.push('no player chips showing for '+res+' at snap '+i+' ('+chips.length+')') }
  await p.waitForTimeout(120);
  if(await p.evaluate(()=>{const s=window.__sol.S.snaps;return s.length})<i){ await tap('#logBtn','Log snap for '+i) }
  await p.waitForTimeout(120);
  const pend=await p.evaluate(()=>{const l=window.__sol.S.snaps.slice(-1)[0];return l&&l.gain==null});
  if(pend){ // spot where the ball ended, the way a coach does: Own/Opp, then the yard line
   const y0=await p.evaluate(()=>{const l=window.__sol.S.snaps.slice(-1)[0];return l.yl<0?-l.yl:100-l.yl}),y=y0+g;
   await p.evaluate(()=>document.getElementById('spotSvg').scrollIntoView({block:'center'}));await p.waitForTimeout(80);
   const pt=await p.evaluate(yy=>{const sv=document.getElementById('spotSvg');const our=[...sv.querySelectorAll('text')].find(t=>t.textContent==='OUR SIDE');const flip=our&&+our.getAttribute('x')>500;
     const vx=yy>=100?(flip?30:970):(flip?930-yy*8.6:70+yy*8.6),r=sv.getBoundingClientRect();return{x:r.left+vx*r.width/1000,y:r.top+r.height*0.7}},Math.min(100,Math.max(1,y)));
      await p.mouse.click(pt.x,pt.y);await p.waitForTimeout(100);}
  await p.waitForTimeout(150);
 }
 const S=await p.evaluate(()=>JSON.parse(JSON.stringify(window.__sol.S)));
 const real=S.snaps.filter(s=>s.kind!=='try');
 ok(real.length===E.snaps.length,`all ${E.snaps.length} plays logged (${real.length})`);
 const toY=yl=>yl<0?-yl:100-yl;   // app stores own side negative
 let bad=[];E.snaps.forEach((e,k)=>{const s=real[k];if(!s){bad.push(k+1+': missing');return}
  const sy=s.yl<0?-s.yl:(s.yl===50?50:100-s.yl);
  if(s.res!==e.res||s.dn!==e.dn||s.dist!==e.dist||sy!==e.y||s.gain!==e.gain||!!s.td!==e.td||s.call!==e.call)bad.push(`#${k+1} app ${s.res} dn${s.dn}&${s.dist} @${sy} g${s.gain}${s.td?' TD':''} ${s.call} | expected ${e.res} dn${e.dn}&${e.dist} @${e.y} g${e.gain}${e.td?' TD':''} ${e.call}`)});
 ok(!bad.length,'down, distance, spot, gain and call right on every snap'+(bad.length?'\n      '+bad.join('\n      '):''));
 const tries=S.snaps.filter(s=>s.kind==='try');ok(tries.length===2&&tries[0].good===true&&tries[1].good===false,'both PATs logged (good, no good)');
 const carriers=real.map(s=>s.carrier||s.target||null);
 fs.writeFileSync(OUTD+'snaps.json',JSON.stringify(S,null,1));
 console.log('2. Scoreboard and drives');
 await p.waitForTimeout(800);
 const sc=await p.evaluate(()=>{const e=document.querySelector('#scUs,#sbUs,.sb-us,#ourScore');return e?e.textContent.replace(/\D/g,''):''});
 ok(String(sc).trim()===String(E.score),`our score shows ${E.score} (${sc})`);
 // OC report
 await p.click('#t-report').catch(()=>{});await p.waitForTimeout(800);
 const rep=await p.evaluate(()=>document.getElementById('v-report')?document.getElementById('v-report').innerText:'');
 fs.writeFileSync(OUTD+'report.txt',rep);
 const runs=E.snaps.filter(s=>s.pt==='Run'),passes=E.snaps.filter(s=>s.pt==='Pass');
 const yds=E.snaps.reduce((a,s)=>a+s.gain,0);
 console.log('   expected: plays',E.snaps.length,'runs',runs.length,'passes',passes.length,'yards',yds,'score',E.score,'drives',E.drives.length);
 // independent totals (scrambles and fumbled runs count as rushes; sacks count against passing, like the app says)
 const R2=E.snaps.filter(s=>['Rush','Scramble','Fumble'].includes(s.res)),A2=E.snaps.filter(s=>['Complete','Incomplete','Interception'].includes(s.res)),C2=A2.filter(s=>s.res==='Complete');
 const ry=R2.reduce((a,s)=>a+s.gain,0),py=C2.reduce((a,s)=>a+s.gain,0),sk=E.snaps.filter(s=>s.res==='Sack');
 const effN=E.snaps.filter(s=>s.td||s.gain>=Math.ceil((s.dn<=1?.4:s.dn===2?.5:1)*s.dist)).length,effP=Math.round(100*effN/E.snaps.length);
 const tot=`Totals\t${E.snaps.length}\t${yds}\t${(yds/E.snaps.length).toFixed(1)}\t${R2.length} for ${ry}\t${(ry/R2.length).toFixed(1)}\t${C2.length}/${A2.length} (${Math.round(100*C2.length/A2.length)}%), ${py} yds (${sk.length} sack, ${sk.reduce((a,s)=>a+s.gain,0)})`;
 ok(rep.includes(tot),'OC report offense totals: '+tot.replace(/\t/g,' | '));
 ok(rep.includes(effP+'%'),'efficiency '+effP+'%');
 ok(/Melissa\t7\t0\t6\t0\t13/.test(rep),'score by quarter 7-0-6-0 = 13');
 ok(!/NEXT SERIES\n\.\n/.test(rep),'Next series line is never just a period');
 const third=E.snaps.filter(s=>s.dn===3),t3=third.filter(s=>s.td||s.gain>=s.dist).length;
 const dd=E.drives.map((d,k)=>`D${k+1} · ${d.end==='TD'?'TD':d.end==='Interception'||d.end==='Fumble'?'Turnover':d.end==='Downs'?'Downs':'Punt / end'}`);
 const drvTxt=await (async()=>{await p.click('#t-report').catch(()=>{});return rep})();
 // drives
 await p.click('#t-drives').catch(()=>{});await p.waitForTimeout(500);
 const drv=await p.evaluate(()=>{const v=document.querySelector('#v-drives,#driveTable,#drives');return v?v.innerText:''});fs.writeFileSync(OUTD+'drives.txt',drv);
 ok(drv.includes(E.drives.length+' drives · '+E.drives.filter(d=>d.end==='TD').length+' TD'),'drive chart: '+E.drives.length+' drives, 2 TD');
 E.drives.forEach((d,k)=>{ const want=dd[k]+(d.end==='TD'?' ('+(k===0?7:6)+')':'')+' · +'+d.yds; ok(drv.includes(want),'drive '+(k+1)+': '+want+', '+d.plays+' plays') });
 // Hudl CSV
 await p.goto('http://localhost:8794/app.html#go=export');await p.waitForTimeout(800);
 await p.evaluate(()=>{const b=document.getElementById('showCsv')||[...document.querySelectorAll('button')].find(x=>/show csv|copy csv|show.*hudl/i.test(x.textContent));if(b)b.click()});await p.waitForTimeout(300);
 const csvT=await p.evaluate(()=>document.getElementById('csvOut').value);fs.writeFileSync(OUTD+'hudl.csv',csvT);
 const pc=l=>{const o=[];let c='',q=false;for(let k=0;k<l.length;k++){const ch=l[k];if(q){if(ch==='"'&&l[k+1]==='"'){c+='"';k++}else if(ch==='"')q=false;else c+=ch}else if(ch==='"')q=true;else if(ch===','){o.push(c);c=''}else c+=ch}o.push(c);return o};
 const rows=csvT.trim().split('\n').slice(1).map(pc);
 ok(rows.length===E.snaps.length+2,'Hudl CSV has every play and both tries ('+rows.length+')');
 ok(rows.every(r=>r[4]===''||['1','2','3','4'].includes(r[4])),'Hudl downs are 1-4 only ('+[...new Set(rows.map(r=>r[4]))].join('/')+')');
 const csvY=rows.filter(r=>r[4]!=='').reduce((a,r)=>a+(+r[9]||0),0);ok(csvY===E.snaps.reduce((a,s)=>a+s.gain,0),'Hudl CSV yards add up ('+csvY+')');
 ok(rows.filter(r=>r[7]==='Extra Pt.').map(r=>r[8]).join()==='Good,No Good','tries go out as Extra Pt. Good / No Good');
 // ---- expected points ----
 const sd=process.env.SHOT_DIR||'/tmp/ep/';fs.mkdirSync(sd,{recursive:true});
 await p.click('#t-report');await p.waitForTimeout(600);
 const tc=await p.evaluate(()=>document.getElementById('tCall').innerText);
 ok(/EPA\/play/i.test(tc),'calls table has EPA/play');
 ok(/EPA/.test(await p.evaluate(()=>document.getElementById('tTotals').innerText)),'totals have EPA');
 ok(!await p.evaluate(()=>document.getElementById('epaBest').hidden),'best/worst by EPA line shows');
 await p.evaluate(()=>document.getElementById('tTotals').scrollIntoView({block:'start'}));await p.waitForTimeout(200);await p.screenshot({path:sd+'1_totals.png'});
 await p.evaluate(()=>document.getElementById('tCall').scrollIntoView({block:'start'}));await p.waitForTimeout(200);await p.screenshot({path:sd+'2_calls.png'});
 await p.evaluate(()=>window.scrollTo(0,0));await p.click('#htBtn');await p.waitForTimeout(600);await p.screenshot({path:sd+'3_halftime.png'});
 ok(/Biggest plays \(EPA\)/i.test(await p.evaluate(()=>document.getElementById('htBody').innerText)),'halftime has biggest plays by EPA');
 await p.keyboard.press('Escape');await p.evaluate(()=>{document.getElementById('htModal').hidden=true});
 await p.evaluate(()=>{const b=[...document.querySelectorAll('[data-tab="log"]')][0];if(b)b.click()});await p.waitForTimeout(500);
 await p.evaluate(()=>{const e=document.getElementById('logList');if(e)e.scrollIntoView({block:'start'})});await p.waitForTimeout(200);await p.screenshot({path:sd+'4_log.png'});
 ok(await p.evaluate(()=>document.querySelectorAll('#logList .epa-tag').length)>20,'every play in the log table shows EPA');ok(await p.evaluate(()=>document.querySelectorAll('.pbp .epa-tag').length)>20,'every play-by-play card shows EPA');
 await p.click('#t-setup');await p.waitForTimeout(500);await p.evaluate(()=>document.getElementById('epShowSel').scrollIntoView({block:'center'}));await p.screenshot({path:sd+'5_settings.png'});
 await p.selectOption('#epShowSel','sr');await p.waitForTimeout(300);await p.click('#t-report');await p.waitForTimeout(400);
 ok(!/EPA/.test(await p.evaluate(()=>document.getElementById('tCall').innerText)),'Success only hides EPA');
 await p.click('#t-setup');await p.selectOption('#epShowSel','epa');await p.click('#t-report');await p.waitForTimeout(400);
 ok(!/\tEff\t/.test(await p.evaluate(()=>document.getElementById('tCall').innerText)),'EPA only hides Eff');
 await p.click('#t-setup');await p.selectOption('#epShowSel','both');
 // ---- win chance: biggest swings ----
 await p.click('#t-report');await p.waitForTimeout(500);
 const nm=await p.evaluate(()=>document.querySelectorAll('#wpChart .wpm').length), nr=await p.evaluate(()=>document.querySelectorAll('#wpSwings tr[data-si]').length);
 ok(nm===5&&nr===5,'win chart marks the 5 biggest swings and lists them ('+nm+'/'+nr+')');
 const sw=await p.evaluate(()=>[...document.querySelectorAll('#wpSwings tr[data-si]')].map(t=>Math.abs(parseInt(t.cells[2].textContent.replace('\u2212','-')))));
 ok(sw.every((v,i)=>!i||v<=sw[i-1]),'swings are biggest first ('+sw.join(',')+')');
 await p.evaluate(()=>{const c=document.getElementById('wpCard');window.scrollTo(0,c.getBoundingClientRect().top+scrollY-190)});await p.waitForTimeout(250);await p.screenshot({path:sd+'6_winchart.png'});
 await p.click('#wpSwings tr[data-si]');await p.waitForTimeout(500);
 ok(await p.evaluate(()=>[...document.querySelectorAll('.modal')].some(m=>!m.hidden)),'tapping a swing opens that play');
 await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
 await p.click('#t-setup');await p.selectOption('#wpMarks','3');await p.click('#t-report');await p.waitForTimeout(400);
 ok(await p.evaluate(()=>document.querySelectorAll('#wpChart .wpm').length)===3,'Settings: Top 3 shows 3');
 await p.click('#t-setup');await p.selectOption('#wpMarks','0');await p.click('#t-report');await p.waitForTimeout(400);
 ok(await p.evaluate(()=>document.getElementById('wpSwings').hidden&&!document.querySelectorAll('#wpChart .wpm').length),'Settings: Off hides them');
 await p.click('#t-setup');await p.selectOption('#wpMarks','5');
 // ---- game replay ----
 await p.click('#t-report');await p.waitForTimeout(400);await p.evaluate(()=>window.scrollTo(0,0));
 await p.click('#rpOpenBtn');await p.waitForTimeout(1200);
 ok(await p.evaluate(()=>!document.getElementById('rpModal').hidden),'replay opens');
 const n0=await p.evaluate(()=>+document.getElementById('rpSeek').max+1), nreal=await p.evaluate(()=>window.__sol.S.snaps.filter(x=>x.kind!=='try').length);
 ok(n0===nreal,'replay has every play ('+n0+'/'+nreal+')');
 await p.waitForTimeout(2500);
 ok(await p.evaluate(()=>+document.getElementById('rpSeek').value)>=1,'it plays on its own');
 await p.screenshot({path:sd+'7_replay_playing.png'});
 // jump to the first TD and check the score after it
 const td=await p.evaluate(()=>{const S=window.__sol.S,L=S.snaps.map((x,i)=>i).filter(i=>S.snaps[i].kind!=='try');return L.findIndex(i=>S.snaps[i].td)});
 await p.click('#rpPlay');await p.evaluate(k=>{const r=document.getElementById('rpSeek');r.value=k;r.dispatchEvent(new Event('input'))},td);await p.waitForTimeout(300);
 const card=await p.evaluate(()=>document.getElementById('rpCard').innerText), us=await p.evaluate(()=>+document.getElementById('rpUs').textContent);
 ok(/TOUCHDOWN/i.test(card)&&/EPA/.test(card)&&/Win chance/i.test(card),'TD card shows result, EPA and win chance');
 ok(us>=6,'scoreboard counts the TD ('+us+')');
 await p.screenshot({path:sd+'8_replay_td.png'});
 const sw1=await p.evaluate(()=>{const b=document.querySelector('#rpSwings [data-si]');b.click();return +b.dataset.si});await p.waitForTimeout(300);
 await p.click('#rpPlay');
 ok(await p.evaluate(si=>{const S=window.__sol.S;return document.getElementById('rpN').textContent.startsWith('Play '+(S.snaps.map((x,i)=>i).filter(i=>S.snaps[i].kind!=='try').indexOf(si)+1)+' ')},sw1),'swing chip jumps to that play');
 await p.selectOption('#rpDrive',{index:2});await p.waitForTimeout(200);await p.click('#rpPlay');
 ok(await p.evaluate(()=>{const S=window.__sol.S,L=S.snaps.map((x,i)=>i).filter(i=>S.snaps[i].kind!=='try'),k=+document.getElementById('rpSeek').value;return String(S.snaps[L[k]].series)===document.getElementById('rpDrive').value}),'jump to a drive');
 await p.click('#rpNext');const a1=+await p.evaluate(()=>document.getElementById('rpSeek').value);await p.click('#rpNext');
 ok(+await p.evaluate(()=>document.getElementById('rpSeek').value)===a1+1,'next play steps one play');
 await p.click('#rpPrev');ok(+await p.evaluate(()=>document.getElementById('rpSeek').value)===a1,'previous play steps back');
 await p.click('#rpClose');ok(await p.evaluate(()=>document.getElementById('rpModal').hidden),'replay closes');
 await p.click('#t-setup');await p.selectOption('#rpCardPref','none');await p.click('#t-report');await p.evaluate(()=>window.scrollTo(0,0));await p.click('#rpOpenBtn');await p.click('#rpPlay');
 await p.evaluate(k=>{const r=document.getElementById('rpSeek');r.value=k;r.dispatchEvent(new Event('input'))},td);
 ok(!/EPA|Win chance/i.test(await p.evaluate(()=>document.getElementById('rpCard').innerText)),'Settings: card can hide EPA and win chance');
 await p.click('#rpClose');await p.click('#t-setup');await p.selectOption('#rpCardPref','both');
 // stats page
 await p.waitForTimeout(1500);
 await p.goto('http://localhost:8794/stats.html');await p.waitForTimeout(2500);
 const st=await p.evaluate(()=>document.body.innerText);fs.writeFileSync(OUTD+'stats.txt',st);
 ok(st.includes(`13–0\t${E.snaps.length}\t${yds}\t${(yds/E.snaps.length).toFixed(1)}\t${R2.length}-${ry} (${(ry/R2.length).toFixed(1)})\t${C2.length}/${A2.length}, ${py} · 1 sk`),'Stats page team line matches the OC report');
 ok(st.includes(`${t3}/${third.length} (${Math.round(100*t3/third.length)}%)`),'Stats page 3rd down '+t3+'/'+third.length);
 await p.goto('http://localhost:8794/impact.html');await p.waitForTimeout(2500);fs.writeFileSync(OUTD+'impact.txt',await p.evaluate(()=>document.body.innerText));
 fs.writeFileSync(OUTD+'expected.json',JSON.stringify(E,null,1));
 ok(p.errs.length===0,'no page errors '+p.errs.join(' | '));
 if(notes.length)console.log('NOTES:\n  '+notes.join('\n  '));
 console.log(`\n${pass} passed, ${fail} failed`);await b.close();process.exit(fail?1:0)})();
