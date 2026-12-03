// Spring / 7-on-7 mode, invite join page, forgot password
// Run: node tests/ui/gt.js
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT='/home/claude/booth-chart', CODE='abcdefghij0123456789abcd';
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
http.createServer((q,r)=>{ const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
  r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r) }).listen(8781);
(async()=>{
 const R=start({admins:{},members:{u1:'melissa'},schools:{melissa:{season:'season-aaaaaaaaaaaaaaaa',profile:{name:'Melissa'},games:{'season-aaaaaaaaaaaaaaaa':{list:{}}}}},invites:{[CODE]:{school:'melissa',by:'u1',at:Date.now(),name:'Melissa'},['old'+CODE.slice(3)]:{school:'melissa',by:'u1',at:Date.now()-20*864e5}}},9141);
 const b=await chromium.launch(), ctx=await b.newContext({viewport:{width:1280,height:1100}});
 await ctx.route(/googleapis\.com|gstatic|fonts\./, r=>r.fulfill({status:200,body:'{}'}));
 const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
 await p.addInitScript(()=>{ if(location.pathname.indexOf('app.html')<0) return; window.SOL_TEST=1; window.SOL_CONFIG={db:'http://localhost:9141',apiKey:'x'};
   localStorage.setItem('solutions-auth-v1', JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'melissa',profile:{name:'Melissa'}}));
   localStorage.setItem('cardinals-booth-season-v1','season-aaaaaaaaaaaaaaaa') });
 await p.goto('http://localhost:8781/app.html#role=chart'); await p.waitForTimeout(2500);
 const st=()=>p.evaluate(()=>({cls:document.body.className, res:[...document.querySelectorAll('#cRes .chip, #cRes button')].map(x=>x.textContent.trim()), clk:getComputedStyle(document.getElementById('clkBadge')).display, wp:getComputedStyle(document.getElementById('wpBadge')).display}));
 let s=await st(); ok(s.res.includes('Rush') && !/gt-/.test(s.cls),'regular game: Rush result and no mode tag');
 await p.evaluate(()=>{const e=document.getElementById('sType'); e.value='7v7'; e.dispatchEvent(new Event('change'))}); await p.waitForTimeout(400);
 s=await st(); ok(/gt-7v7/.test(s.cls),'7-on-7 sets the page mode');
 ok(!s.res.includes('Rush') && !s.res.includes('Sack') && s.res.includes('Complete'),'7-on-7 results are passes only: '+s.res.join(','));
 ok(s.clk==='none' && s.wp==='none','7-on-7 hides the clock and win chance');
 ok(await p.evaluate(()=>document.getElementById('sStart').value==='-40'),'7-on-7 series start at the 40');
 await p.evaluate(()=>{const e=document.getElementById('sType'); e.value='scrim'; e.dispatchEvent(new Event('change'))}); await p.waitForTimeout(400);
 s=await st(); ok(/gt-scrim/.test(s.cls) && s.res.includes('Rush') && s.wp==='none','scrimmage keeps all results, hides win chance');
 ok(await p.evaluate(()=>document.getElementById('sStart').value==='-30'),'leaving 7-on-7 puts the start back at -30');
 await p.reload(); await p.waitForTimeout(2000);
 ok(await p.evaluate(()=>document.body.classList.contains('gt-scrim') && document.getElementById('gtTag').textContent==='SCRIMMAGE'),'mode survives a reload and shows a tag');
 ok(await p.evaluate(()=>!document.getElementById('invPanel').hidden),'signed-in coach sees the Coaches invite panel');
 await p.evaluate(()=>document.getElementById('invNew').click()); await p.waitForTimeout(1200);
 const inv=Object.keys(R.db.invites||{}).find(k=>R.db.invites[k].by==='u1'&&!/^abc|^old/.test(k));
 ok(!!inv && /^[a-z0-9]{24}$/.test(inv) && R.db.schools.melissa.invites && R.db.schools.melissa.invites[inv],'New invite writes a 24-character code for this school');
 ok(await p.evaluate(c=>document.getElementById('invOut').textContent.indexOf('join='+c)>=0||document.getElementById('invOut').innerHTML.indexOf(c)>=0,inv),'the invite link is shown to copy');
 const p2=await (await b.newContext()).newPage(); p2.errs=[]; p2.on('pageerror',e=>p2.errs.push(e.message)); await p2.route(/firebaseio\.com/, r=>{ const u=new URL(r.request().url()); const parts=u.pathname.replace(/\.json$/,'').split('/').filter(Boolean); let v=R.db; for(const k of parts) v=v==null?null:v[k]; r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(v==null?null:v)}) }); await p2.route(/googleapis\.com|gstatic|fonts\./, r=>r.fulfill({status:200,body:'{}'}));
 // index: forgot password + join link
 await p2.addInitScript(()=>{ window.SOL_CONFIG={db:'http://localhost:9141',apiKey:'x'} });
 await p2.goto('http://localhost:8781/index.html'); await p2.waitForTimeout(800);
 ok(await p2.evaluate(()=>!!document.getElementById('lgForgot')),'login has Forgot your password');
 await p2.goto('http://localhost:8781/index.html#join='+CODE); await p2.waitForTimeout(1500);
 const j=await p2.evaluate(()=>({open:!document.getElementById('joinModal').hidden, lead:document.getElementById('jnLead').textContent}));
 ok(j.open && /join|staff|melissa|coach/i.test(j.lead) && !/expired|no longer|not found/i.test(j.lead),'invite link opens the join form: '+j.lead);
 await p2.goto('http://localhost:8781/index.html#join=old'+CODE.slice(3)); await p2.waitForTimeout(1500);
 ok(await p2.evaluate(()=>/expired|no longer|old|ask/i.test(document.getElementById('jnLead').textContent)),'an old invite says it expired');
 ok(p.errs.length===0&&p2.errs.length===0,'no page errors '+p.errs.concat(p2.errs).join(' | '));
 await b.close(); R.close&&R.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
