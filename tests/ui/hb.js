// Reports page (hub.html): folders per opponent and Us, film checks, auto-built reports, game packet, team names, uploads
// Run: node tests/ui/hb.js
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'), fs=require('fs'), path=require('path'), os=require('os');
const ROOT='/home/claude/booth-chart';
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
const H=['PLAY #','ODK','QTR','SERIES','DN','DIST','YARD LN','PLAY TYPE','RESULT','GN/LS','O FORMATION','FRONT','COVERAGE','BLITZ','HASH','TEAM'];
// one game: their defense (D) and their offense (O), Hudl style; TEAM names the other side
const game=(opp,n=60,team)=>{ const h=[...opp].reduce((a,c)=>a*31+c.charCodeAt(0)&65535,7), r=[]; for(let i=1;i<=n;i++){ const odk=i%3===0?'O':i%7===0?'K':'D', run=i%2===0; r.push([i,odk,1+Math.floor(i/(n/4+1)),1+Math.floor(i/6),odk==='K'?null:1+(i+h)%3,1+(i*h)%12,-(20+(i*7+h)%30),odk==='K'?'KO':run?'Run':'Pass',odk==='K'?null:run?'Rush':'Complete',(i*h)%15-2,'TRIPS',['OVER','UNDER'][i%2],['3','4','2'][i%3],i%4===0?'FIRE':null,'LMR'[i%3],team||(odk==='D'?'BOBCATS':opp)]) } return r };
const file=(name,games)=>({name, data:JSON.stringify({h:H,r:[].concat(...games)})});
const cap=[]; for(let g=0;g<8;g++) cap.push(game('TEAM'+g,125));
const seed={admins:{},members:{u1:'lo'},schools:{lo:{profile:{name:'Lone Oak'},schedule:[{date:'2026-10-30',opp:'Copper Springs',ha:'H'},{date:'2099-12-11',opp:'Pine Ridge',ha:'A'}],
  selfscout:{report:{files:[file('our season.xlsx',[game('CS'),game('PR')]),file('other export.xlsx',[game('CS',60,'LONE OAK')])]}},
  weeks:{'2099-12-11':{report:{files:[file('pine ridge a.xlsx',[game('NORTH'),game('EAST')]),file('pine ridge b.xlsx',[game('EAST'),game('WEST')])]}},'2026-10-30':{report:{files:[file('big export.xlsx',cap)]}}}}}};
const csv=[H.join(',')].concat(game('SOUTH').map(r=>r.map(v=>v==null?'':v).join(','))).join('\n'), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hb-')), up=path.join(tmp,'pine ridge vs south.csv'); fs.writeFileSync(up,csv);
const bad=path.join(tmp,'notes.csv'); fs.writeFileSync(bad,'hello,world\n1,2');
http.createServer((q,r)=>{ const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
  r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r) }).listen(8802);
(async()=>{
 const R=start(seed,9182), b=await chromium.launch(), ctx=await b.newContext({viewport:{width:1280,height:1000}});
 await ctx.route(/googleapis\.com|gstatic|fonts\./, r=>r.fulfill({status:200,body:'{}'}));
 await ctx.addInitScript(()=>{ window.SOL_TEST=1; window.SOL_CONFIG={db:'http://localhost:9182',apiKey:'x'}; localStorage.setItem('solutions-auth-v1',JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'lo',profile:{name:'Lone Oak'}})); window.print=()=>{ window.__printed=(window.__printed||0)+1 } });
 const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
 const ev=f=>p.evaluate(f), wait=ms=>p.waitForTimeout(ms);
 await p.goto('http://localhost:8802/hub.html'); await wait(3000);
 ok(await ev(()=>/Reports/.test(document.getElementById('solnav').textContent)),'the Solutions bar says Reports');
 ok(await ev(()=>/Pine Ridge/.test(document.getElementById('wkWhen').textContent)),'This week opens the next opponent (Pine Ridge)');
 const chk=await ev(()=>[...document.querySelectorAll('#chkList li')].map(l=>l.className==='ok'));
 ok(chk[0]&&chk[1]&&chk[2]&&!chk[3]&&!chk[4],'checklist: film in, ours in, scout ready; not sent, packet not printed');
 const g=await ev(()=>[...document.querySelectorAll('#wkFolder .gtab tbody tr')].map(t=>[t.cells[0].firstChild.textContent,t.className]));
 ok(g.length===4 && g.filter(x=>x[1]==='dup').length===1,'the same game in two files shows once and the copy is crossed out: '+g.map(x=>x[0]+(x[1]?'*':'')).join(', '));
 ok(await ev(()=>/more than one file/.test(document.querySelector('#wkFolder [data-film]').textContent)),'it says a game was in more than one file');
 ok(await ev(()=>document.querySelectorAll('#wkFolder .skquick li').length>=3 && document.querySelector('#wkFolder [data-rsel]').value==='quick'),'the folder opens on a Quick look: a few plain sentences, no button needed');
 ok(await ev(()=>/^\d+ games? · \d+ files?/.test(document.querySelector('#wkFolder .filmsum summary').textContent.trim())),'the film list is folded into one line');
 await ev(()=>document.querySelector('#wkFolder .skquick li[data-sec]').click()); await wait(800);
 ok(await ev(()=>document.querySelector('#wkFolder [data-rsel]').value==='opp' && document.querySelectorAll('#wkFolder .skfsec.skfold:not(.shut)').length>=1),'tapping a Quick look line opens the full scout at that section');
 ok(await ev(()=>document.querySelectorAll('#wkFolder .skfsec.shut').length>5),'full scout sections start closed, showing just their titles');
 ok(await ev(()=>['Call sheet matchup','Field heat maps','Game flow'].every(t=>[...document.querySelectorAll('#wkFolder .skfsec>h3')].some(h=>h.textContent.indexOf(t)===0))),'the full scout includes the matchup, field maps and game flow sections');
 ok(await ev(()=>!!document.querySelector('#wkFolder .skmore')),'wide tables show 6 columns with a More columns button');
 ok(await ev(()=>![...document.querySelectorAll('#wkFolder th')].some(th=>/^Eff ?%$|MFC|MFO/.test(th.textContent))),'plain words: Success, 1-high and 2-high instead of Eff%, MFC and MFO');
 await p.selectOption('#wkFolder [data-rsel]','gm'); await wait(500);
 ok(await ev(()=>document.querySelectorAll('#wkFolder [data-prev] .skfsec').length>=1),'Game plan card builds');
 await ev(()=>document.querySelector('#wkFolder [data-packet]').click()); await wait(800);
 ok(await ev(()=>window.__printed===1 && document.querySelectorAll('#pages .skpage').length>4),'Print game packet prints the scout and the card together');
 ok(await ev(()=>document.querySelectorAll('#chkList li')[4].className==='ok'),'the checklist ticks Game packet printed');
 // reports, styles, position views
 ok(await ev(()=>document.querySelectorAll('#wkFolder [data-rsel] > option').length===4 && document.querySelectorAll('#wkFolder [data-ssel] > option').length===4 && document.querySelectorAll('#wkFolder [data-ssel] optgroup option').length===13 && document.querySelectorAll('#wkFolder [data-psel] option').length===9),'opponent folder: 4 reports, 4 looks (13 more tucked away), 9 positions');
 ok(await ev(()=>document.getElementById('posSel').value==='all' && /All \(no position\)/.test(document.querySelector('#posSel option').textContent)),'position is set in Settings and starts on All (no position)');
 for (const r of ['summary']) { await p.selectOption('#wkFolder [data-rsel]',r); await wait(250); ok(await ev(()=>!document.querySelector('#wkFolder [data-prev] .empty') && document.querySelectorAll('#wkFolder [data-prev] .skfsec, #wkFolder [data-prev] .skpage').length>0),'new report builds: '+r) }
 await p.selectOption('#wkFolder [data-rsel]','summary'); await wait(300); ok(await ev(()=>!document.querySelector('#wkFolder [data-gwrap]').hidden && document.querySelectorAll('#wkFolder [data-gsel] option').length>=2),'game summary lets you pick the game');
 await p.selectOption('#wkFolder [data-rsel]','opp'); await p.setViewportSize({width:390,height:844}); await wait(600);
 const styleChecks={visual:'.sktiles',dashboard:'.sktiles',heat:'td[style*="background"]',field:'svg.skviz',multiples:'.skmult',deviation:'.skbars.deviation',goal:'.skbars.goal',waffle:'.skbars.waffle,.skbars.bars',corners:'svg.skviz',gameflow:'svg.skviz',flow:'.sksank',thennow:'.skdumb,.sknote',trend:'.skdatabar',cards:'.skcards',ranked:'.skbars.ranked',ink:'.st-ink',classic:'table.skt'};
 for (const [st,sel] of Object.entries(styleChecks)) { await p.selectOption('#wkFolder [data-ssel]',st); await wait(200); ok(await p.evaluate(([sel])=>!!document.querySelector('#wkFolder [data-prev] .skflow').querySelector(sel) || document.querySelector('#wkFolder [data-prev] .skflow').matches(sel),[sel]) && await ev(()=>document.documentElement.scrollWidth<=innerWidth+2),'style draws and fits a phone: '+st) }
 ok(await ev(()=>/^solutions-style-u1$/.test(Object.keys(localStorage).find(k=>/solutions-style/.test(k))||'')),'the style choice is remembered for this coach');
 await p.selectOption('#wkFolder [data-ssel]','classic'); await p.selectOption('#wkFolder [data-rsel]','opp'); await ev(()=>{const x=document.getElementById('posSel');x.value='rb';x.dispatchEvent(new Event('change',{bubbles:true}))}); await wait(300);
 ok(await ev(()=>/RB view/.test(document.querySelector('#wkFolder .skflow').textContent) && !!document.querySelector('#wkFolder .skrest')),'RB view leads with the run game and folds the rest under Everything else');
 await ev(()=>{const x=document.getElementById('posSel');x.value='all';x.dispatchEvent(new Event('change',{bubbles:true}))}); await wait(300);
 ok(await ev(()=>document.querySelector('#wkFolder [data-psel]').value==='all'),'the report and Settings position pickers stay in sync');
 await p.selectOption('#wkFolder [data-psel]','wr'); await wait(300);
 ok(await ev(()=>/WR \/ TE view/.test(document.querySelector('#wkFolder .skflow').textContent) && document.getElementById('posSel').value==='wr'),'picking WR / TE above the report switches the view and Settings follows');
 await p.selectOption('#wkFolder [data-rsel]','quick'); await p.selectOption('#wkFolder [data-psel]','rb'); await wait(300);
 ok(await ev(()=>/RB · the top things/.test(document.querySelector('#wkFolder .skquick').parentNode.textContent) && /runs/i.test(document.querySelector('#wkFolder .skquick li').textContent)),'the Quick look changes for an RB: it leads with the run game');
 await p.selectOption('#wkFolder [data-psel]','dl'); await wait(300);
 ok(await ev(()=>/They run \d+% of the time/.test(document.querySelector('#wkFolder .skquick').textContent)),'a DL / LB Quick look reads their offense');
 await p.selectOption('#wkFolder [data-psel]','all'); await wait(300);
 ok(await ev(()=>!/the top things for your position/.test(document.querySelector('#wkFolder .skquick').parentNode.textContent)),'All (no position) gives the general Quick look');
 for (const pos of ['qb','rb','ol','wr','dl','db','st','hc']) { await p.selectOption('#wkFolder [data-rsel]','pos:'+pos); await wait(250); ok(await ev(()=>{const pv=document.querySelector('#wkFolder [data-prev]');return !pv.querySelector('.empty') && /Quick look/.test(pv.querySelector('.skfsec>h3').textContent)}),'Report list has a '+pos.toUpperCase()+' report: its own Quick look plus its sections') }
 ok(await ev(()=>document.querySelectorAll('#wkFolder [data-rsel] optgroup[label="Position reports"] option').length===8),'Report dropdown lists 8 position reports');
 await p.selectOption('#wkFolder [data-rsel]','opp'); await wait(300);
 ok(await ev(()=>!document.querySelector('#wkFolder .skrest')),'All (no position) shows the whole report');
 await ev(()=>document.querySelector('#wkFolder [data-present]').click()); await wait(400);
 ok(await ev(()=>!!document.querySelector('.skpresent') && /1 \//.test(document.querySelector('.skp-n').textContent)),'Present opens the report full screen, one section at a time');
 await p.keyboard.press('ArrowRight'); await wait(200);
 ok(await ev(()=>/^2 \//.test(document.querySelector('.skp-n').textContent)),'arrow key moves to the next section');
 await p.keyboard.press('Escape'); await wait(200);
 ok(await ev(()=>!document.querySelector('.skpresent')),'Escape closes it');
 await ev(()=>localStorage.setItem('solutions-motion','on')); await p.selectOption('#wkFolder [data-ssel]','dashboard'); await wait(150);
 ok(await ev(()=>document.querySelector('#wkFolder .skflow').classList.contains('moving')),'with motion on, charts animate in');
 await ev(()=>localStorage.setItem('solutions-motion','off')); await p.selectOption('#wkFolder [data-ssel]','goal'); await wait(150);
 ok(await ev(()=>document.querySelector('#wkFolder .skflow').classList.contains('still')),'with motion off, nothing moves');
 await p.selectOption('#wkFolder [data-ssel]','classic'); await p.setViewportSize({width:1280,height:1000}); await wait(500);
 // upload a CSV into this week's folder
 await p.setInputFiles('#wkFolder [data-up]',[up]); await wait(1500);
 ok((R.db.schools.lo.weeks['2099-12-11'].report.files||[]).length===3,'an uploaded CSV is saved to the opponent folder');
 ok(await ev(()=>[...document.querySelectorAll('#wkFolder .gtab tbody tr')].length===5),'its game shows up in the list');
 await p.setInputFiles('#wkFolder [data-up]',[bad]); await wait(800);
 ok(await ev(()=>/doesn't look like a Hudl export/.test(document.getElementById('toast').textContent)) && R.db.schools.lo.weeks['2099-12-11'].report.files.length===3,'a file that is not a Hudl export is refused and nothing is saved');
 // Opponents tab
 await p.click('[data-v="opps"]'); await wait(1500);
 const cards=await ev(()=>document.getElementById('oppCards').innerText);
 ok(/COPPER SPRINGS/i.test(cards) && /played/.test(cards) && /PINE RIDGE/i.test(cards) && /this week/.test(cards),'Opponents lists every game on the schedule, played and this week');
 await p.click('[data-open="2026-10-30"]'); await wait(1500);
 ok(await ev(()=>/Hudl's export limit/.test(document.getElementById('oppFolder').textContent)),'a 1,000-play file warns that Hudl cut it off');
 // Us
 await p.click('[data-v="us"]'); await wait(2000);
 await p.selectOption('#usFolder [data-rsel]','self'); await wait(500); ok(await ev(()=>document.querySelectorAll('#usFolder [data-prev] .skfsec').length>3),'Us builds the offensive self scout');
 ok(await ev(()=>!!document.querySelector('#vUs a[href="stats.html"]')),'Us links to season stats');
 ok(await ev(()=>document.querySelectorAll('#usFolder [data-rsel] > option').length===4),'Us has 4 reports');
 for (const r of ['quick','giving','weekly']) { await p.selectOption('#usFolder [data-rsel]',r); await wait(250); ok(await ev(()=>!document.querySelector('#usFolder [data-prev] .empty')),'our report builds: '+r) }
 await p.selectOption('#usFolder [data-rsel]','self'); await wait(300);
 const us=await ev(()=>[...document.querySelectorAll('#usFolder .gtab tbody tr')].map(t=>[t.cells[0].firstChild.textContent,t.className]));
 ok(us.filter(x=>!x[1]).length===2 && us.some(x=>x[1]==='dup'),'the same game in another file under our own team name counts once: '+us.map(x=>x[0]+(x[1]?'*':'')).join(', '));
 ok(!us.some(x=>!x[1]&&/lone oak/i.test(x[0])),'the copy kept is named for the opponent, not us');
 // Settings: team names
 await p.click('[data-v="set"]'); await wait(400);
 ok(await ev(()=>!!document.getElementById('motionOn')),'Settings has the motion switch');
 ok(await ev(()=>!!document.querySelector('[data-name="NORTH"]')),'Settings lists the Hudl team codes');
 await p.fill('[data-name="NORTH"]','North Mesquite'); await p.click('#nameSave'); await wait(600);
 ok(R.db.schools.lo.teamnames && R.db.schools.lo.teamnames.NORTH==='North Mesquite','team names save for the whole school');
 await p.click('[data-v="week"]'); await wait(2000);
 ok(await ev(()=>/North Mesquite/.test(document.querySelector('#wkFolder .gtab').textContent)),'the game list uses the new name');
 // phone: pages shrink to fit
 await p.setViewportSize({width:390,height:844}); await wait(600);
 ok(await ev(()=>!!document.querySelector('#wkFolder [data-prev] .skflow') && !document.querySelector('#wkFolder [data-prev] .skpage')),'on a phone the report opens in reading view');
 ok(await ev(()=>{const t=document.querySelector('#wkFolder .skflow table.skt td');return t && parseFloat(getComputedStyle(t).fontSize)>=13}),'reading view tables use phone-size text (13px+)');
 ok(await ev(()=>[...document.querySelectorAll('#wkFolder .skflow .skfscroll')].every(w=>w.getBoundingClientRect().right<=innerWidth+1)),'wide tables slide inside their own box, the page never does');
 ok(await ev(()=>[...document.querySelectorAll('#wkFolder .skflow table.wrap td:last-child')].every(td=>td.getBoundingClientRect().right<=innerWidth)),'long tendency notes wrap instead of running off');
 await ev(()=>document.querySelector('#wkFolder [data-vm="page"]').click()); await wait(500);
 ok(await ev(()=>{const pg=document.querySelector('#wkFolder [data-prev] .skpage');return pg && +pg.style.zoom>0 && +pg.style.zoom<1}),'Printed pages shows the letter pages shrunk to fit');
 await ev(()=>document.querySelector('#wkFolder [data-vm="read"]').click()); await wait(400);
 const wide=await ev(()=>[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+2&&!e.closest('.prev')}).slice(0,6).map(e=>(e.id||e.tagName)+'.'+String(e.className).slice(0,20)+' '+Math.round(e.getBoundingClientRect().right)));
 ok(await ev(()=>document.documentElement.scrollWidth<=innerWidth+2),'nothing runs off the side on a phone '+wide.join(' | '));
 ok(p.errs.length===0,'no page errors '+p.errs.join(' | '));
 await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
