// School colors + inviting coaches: the whole app wears the school's colors after login, Settings can switch back,
// invites carry the coach's name and open the share sheet, and the school link / invite link show the school's look.
// Run: node tests/ui/th.js   (screenshots go to $SHOT_DIR, default a temp folder)
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT='/home/claude/booth-chart', OUT=(process.env.SHOT_DIR || path.join(require('os').tmpdir(),'booth-shots')+'/'), SEASON='season-aaaaaaaaaaaaaaaa';
fs.mkdirSync(OUT,{recursive:true});
const DB={admins:{},members:{u1:'melissa',u2:'anna'},invites:{abcdefghjkmnpqrstuvwxyz2:{school:'anna',by:'u2',at:Date.now(),name:'Anna',color:'#6a1b9a'}},
  pub:{melissa:{name:'Melissa',color:'#C8102E',color2:'#FFFFFF'}},
  schools:{melissa:{season:SEASON,profile:{name:'Melissa'},games:{[SEASON]:{list:{}}}},anna:{season:SEASON,profile:{name:'Anna',solColors:true},games:{[SEASON]:{list:{}}}}}};
const R=start(DB,9131);
http.createServer((q,r)=>{ const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
  r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r) }).listen(8771);
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
const brand=p=>p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--brand').trim());
async function page(b,school,prof){ const ctx=await b.newContext({viewport:{width:1024,height:1100}}); await ctx.route(/googleapis\.com|gstatic|fonts\./, r=>r.fulfill({status:200,body:'{}'}));
  // the public site has the live database address built in: answer it from the fake one
  await ctx.route(/firebaseio\.com/, async r=>{ const u=new URL(r.request().url()); const x=R.getAt(u.pathname); r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(x)}) });
  const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); p.on('dialog',d=>{p.lastDialog=d.message();d.accept()});
  await p.addInitScript(([SEASON,school,prof])=>{ window.SOL_TEST=1; window.SOL_CONFIG={db:'http://localhost:9131',apiKey:'x'}; window.__shared=[];
    try{ Object.defineProperty(navigator,'share',{value:o=>{window.__shared.push(o);return Promise.resolve()},configurable:true}) }catch(e){}
    if(school) localStorage.setItem('solutions-auth-v1', JSON.stringify({uid:school==='melissa'?'u1':'u2',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school,profile:prof}));
    localStorage.setItem('cardinals-booth-season-v1', SEASON) },[SEASON,school,prof]);
  return p }
(async()=>{
 const b=await chromium.launch();
 console.log('1. Melissa logs in: red and white everywhere');
 let p=await page(b,'melissa',{name:'Melissa'});
 await p.goto('http://localhost:8771/app.html'); await p.waitForTimeout(2500);
 ok((await brand(p)).toUpperCase()==='#C8102E','app uses Melissa red ('+(await brand(p))+')');
 ok(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--on-brand').trim()==='#ffffff'),'white text on the red');
 const grn=await p.evaluate(()=>{ let n=0; document.querySelectorAll('body *').forEach(e=>{ if(e.offsetParent===null) return; const s=getComputedStyle(e); if([s.backgroundColor,s.color,s.borderTopColor].includes('rgb(110, 201, 38)')) n++ }); return n });
 ok(grn===0,'no Solutions green left on the home screen ('+grn+')');
 await p.screenshot({path:OUT+'theme_home.png'});
 for (const x of ['reports.html','defense.html','mock.html','impact.html','track.html']) { await p.goto('http://localhost:8771/'+x); await p.waitForTimeout(1200); ok((await brand(p)).toUpperCase()==='#C8102E',x+' is red too'); }
 ok(p.errs.length===0,'no page errors '+p.errs.join(' | '));
 console.log('2. Settings: preview, Solutions colors switch, invites');
 await p.goto('http://localhost:8771/app.html#go=settings'); await p.waitForTimeout(2500);
 await p.click('#setGrp button[data-g=school]'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>!document.getElementById('profPanel').hidden && document.getElementById('pfColor').value.toUpperCase()==='#C8102E'),'School profile starts on Melissa red');
 await p.check('#pfSol'); await p.waitForTimeout(200);
 ok((await brand(p))==='','ticking Use Solutions colors previews the green');
 await p.click('#pfReset'); await p.waitForTimeout(200);
 ok((await brand(p)).toUpperCase()==='#C8102E' && !(await p.isChecked('#pfSol')),'Reset brings the school colors back');
 await p.fill('#invFor','Coach Smith'); await p.click('#invNew'); await p.waitForTimeout(1500);
 const inv=R.db.schools.melissa.invites||{}, ik=Object.keys(inv)[0];
 ok(ik && inv[ik].for==='Coach Smith','the invite remembers who it is for');
 ok(ik && R.db.invites[ik] && R.db.invites[ik].color.toUpperCase()==='#C8102E','the invite carries the school color');
 const sh=await p.evaluate(()=>window.__shared.slice(-1)[0]);
 ok(sh && /Coach, you're invited to join Melissa/.test(sh.text) && /#join=/.test(sh.url),'the share sheet opens with the message and link');
 ok(await p.evaluate(()=>/Coach Smith/.test(document.getElementById('invOut').textContent) && !!document.querySelector('[data-invshare]')),'the open invite shows the name and a Share button');
 ok(/index\.html\?school=melissa$/.test(await p.inputValue('#invSchoolLink')),'the school link is shown');
 await p.screenshot({path:OUT+'theme_settings.png',fullPage:false});
 R.db.invites[ik].used='u9'; await p.reload(); await p.waitForTimeout(2500); await p.click('#setGrp button[data-g=school]').catch(()=>{}); await p.waitForTimeout(800);
 ok(await p.evaluate(()=>/Joined: Coach Smith/.test(document.getElementById('invOut').textContent)),'a used invite moves to Joined');
 ok(p.errs.length===0,'no page errors '+p.errs.join(' | '));
 await p.click('#snbBtn'); await p.waitForTimeout(300); await p.click("#snbPanel a[href='#addhome']"); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ const d=document.getElementById('a2hs'); return !!d && /Add to Home Screen/.test(d.textContent) && /Android/.test(d.textContent) }),'menu opens the Add to Home Screen steps');
 await p.screenshot({path:OUT+'a2hs.png'}); await p.click("#a2hs [data-a=done]"); ok(!(await p.$('#a2hs')),'Got it closes it');
 console.log('3. A school that picked Solutions colors');
 p=await page(b,'anna',{name:'Anna',solColors:true}); await p.goto('http://localhost:8771/app.html'); await p.waitForTimeout(2000);
 ok((await brand(p))==='','Anna keeps the Solutions green');
 console.log('4. School link and invite link');
 p=await page(b,null,null); await p.goto('http://localhost:8771/index.html?school=melissa'); await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>!document.getElementById('loginModal').hidden && !document.getElementById('lgSchool').hidden && document.getElementById('lgSchName').textContent==='Melissa'),'school link opens the login with the school name');
 ok(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ice').trim().toUpperCase()==='#C8102E'),'login page in Melissa red');
 await p.screenshot({path:OUT+'theme_schoollink.png'});
 await p.goto('http://localhost:8771/index.html'); await p.waitForTimeout(800);
 ok(await p.evaluate(()=>document.getElementById('loginModal').hidden && getComputedStyle(document.documentElement).getPropertyValue('--ice').trim().toUpperCase()==='#6EC926'),'the plain home page stays Solutions');
 await p.goto('http://localhost:8771/index.html#join=abcdefghjkmnpqrstuvwxyz2'); await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>document.getElementById('jnSchName').textContent==='Anna' && getComputedStyle(document.documentElement).getPropertyValue('--ice').trim()==='#6a1b9a'),'invite link shows the school name and color');
 ok(p.errs.length===0,'no page errors '+p.errs.join(' | '));
 await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
