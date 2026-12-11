// Tracking page: Jersey colors (save for every game / one game / clear) and the note saying how teams were split
// and how many players Re-ID picked back up.
// Run: node tests/ui/jer.js   (screenshots go to $SHOT_DIR, default a temp folder)
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT='/home/claude/booth-chart', OUT=(process.env.SHOT_DIR || path.join(require('os').tmpdir(),'booth-shots')+'/'), SEASON='season-aaaaaaaaaaaaaaaa';
fs.mkdirSync(OUT,{recursive:true});
const TD={v:2,W:960,H:540,t:[0,0.17,0.33],Hs:[[1,0,0,0,1,0,0,0],[1,0,0,0,1,0,0,0],[1,0,0,0,1,0,0,0]],snap:0.17,snapK:1,preK:0,preDets:[],pre:{},oline:null,
  tracks:[{id:1,side:'o',cls:'',p:[[0,100,100],[1,110,100],[2,120,100]],reid:1},{id:2,side:'d',cls:'',p:[[0,300,100],[1,290,100],[2,280,100]]}],
  field:{ok:false},unit:40,camFails:0,calls:3,secs:1,teamColors:true,teamFrom:'settings',reid:1,card:null};
const DB={admins:{},members:{u1:'melissa'},pub:{melissa:{name:'Melissa',color:'#C8102E',color2:'#FFFFFF'}},
  schools:{melissa:{season:SEASON,profile:{name:'Melissa'},games:{[SEASON]:{list:{g1:{opp:'Anna',date:'2026-09-01'}}},g1:{clips:{p1:{url:'',at:1,a:0,b:1}}}},
    tracking:{g1:{p1:{status:'done',at:2,clipAt:1}}},trackdata:{g1:{p1:JSON.stringify(TD)}}}}};
const R=start(DB,9161);
http.createServer((q,r)=>{ const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
  r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream'); fs.createReadStream(f).pipe(r) }).listen(8791);
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
const wait=async(fn,ms=8000)=>{ const t=Date.now(); while(Date.now()-t<ms){ if(await fn()) return true; await new Promise(r=>setTimeout(r,200)) } return false };
(async()=>{
  const b=await chromium.launch(); const errs=[];
  for (const vp of [{name:'ipad',width:1024,height:1300},{name:'phone',width:390,height:844}]) {
    const ctx=await b.newContext({viewport:{width:vp.width,height:vp.height}});
    await ctx.route(/googleapis\.com|fonts\./, r=>r.fulfill({status:200,body:'{}'}));
    await ctx.addInitScript(S=>{window.SOL_TEST=1;window.SOL_CONFIG={db:'http://localhost:9161',apiKey:'x'};localStorage.setItem('solutions-auth-v1',JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'melissa',profile:{name:'Melissa'}}));localStorage.setItem('cardinals-booth-season-v1',S)},SEASON);
    const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(vp.name+': '+e.message));
    await p.goto('http://localhost:8791/track.html');
    ok(await wait(()=>p.evaluate(()=>!document.getElementById('main').hidden)), vp.name+': game opens');
    if (vp.name==='ipad') {
      await p.click('#jerBtn');
      ok(await wait(()=>p.evaluate(()=>/No colors saved/.test(document.getElementById('jerNote').textContent))), 'panel opens and says nothing is saved');
      await p.evaluate(()=>{ const a=document.getElementById('jerA'), c=document.getElementById('jerB'); a.value='#c8102e'; c.value='#14418f' });
      await p.click('#jerSave');
      ok(await wait(()=>{ const v=R.getAt('/schools/melissa/tracksettings/jerseys/default'); return !!(v&&v.a==='#c8102e'&&v.b==='#14418f') }), 'saves colors for every game');
      await p.check('#jerGame'); await p.evaluate(()=>{ document.getElementById('jerB').value='#ffffff' }); await p.click('#jerSave');
      ok(await wait(()=>{ const v=R.getAt('/schools/melissa/tracksettings/jerseys/g1'); return !!(v&&v.b==='#ffffff') }), 'saves colors for this game only');
      await p.evaluate(()=>{ document.getElementById('jerB').value='#c8102e' }); await p.click('#jerSave');
      ok(await wait(()=>p.evaluate(()=>/two different/.test(document.getElementById('jerNote').textContent))), 'refuses the same color twice');
      await p.click('#jerClear');
      ok(await wait(()=>R.getAt('/schools/melissa/tracksettings/jerseys/g1')===null), 'clears this game\'s colors');
      ok(!!R.getAt('/schools/melissa/tracksettings/jerseys/default'), 'every-game colors kept');
    } else {
      await p.click('#jerBtn');
      await wait(()=>p.evaluate(()=>!/Loading/.test(document.getElementById('jerNote').textContent)));
      const spill=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
      ok(spill<=1, 'phone: jersey panel fits without sideways scrolling');
    }
    await p.evaluate(()=>{ const b=[...document.querySelectorAll('#plays button, #plays [data-k], #plays > *')][0]; b&&b.click() });
    ok(await wait(()=>p.evaluate(()=>/your jersey colors/.test(document.getElementById('info').textContent)&&/1 player picked back up/.test(document.getElementById('info').textContent))), vp.name+': play says how teams were split and Re-ID count');
    await p.screenshot({path:OUT+'jer_'+vp.name+'.png',fullPage:true});
    await ctx.close();
  }
  ok(!errs.length, 'no page errors'+(errs.length?' ('+errs.join('; ')+')':''));
  await b.close(); R.srv.close(); console.log('\n'+pass+' passed, '+fail+' failed'); process.exit(fail?1:0);
})().catch(e=>{ console.error(e); process.exit(1) });
