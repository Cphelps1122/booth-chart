// Game film for the full tracker on Play Tracking: a coach picks Wide and Tight clips, they are paired by clip number and
// uploaded away from the normal clips, a lost connection carries on, and plays show as tracked or left blank.
// Run: node tests/ui/fm.js   (needs ffmpeg)
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const ROOT=path.join(__dirname,'..','..'),{start}=require(path.join(ROOT,'tests/rtdb_server.js')),OUT=process.env.SHOT_DIR;if(OUT)fs.mkdirSync(OUT,{recursive:true});
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'fm-')),DBP=9163,WEB=8803;let pass=0,fail=0;const ok=(c,m)=>{console.log((c?'  PASS ':'  FAIL ')+m);c?pass++:fail++};
for(const c of ['blue','green'])execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i','color='+c+':s=320x180:r=30:d=3','-pix_fmt','yuv420p','-movflags','+faststart',path.join(TMP,c+'.mp4')]);
const clip=(name,color)=>{const f=path.join(TMP,name);fs.copyFileSync(path.join(TMP,color+'.mp4'),f);return f};
const FILES=[clip('WIDE - CLIP_012.mp4','blue'),clip('TIGHT - CLIP_012.mp4','green'),clip('TIGHT - CLIP_003.mp4','green'),clip('WIDE - CLIP_003.mp4','blue'),clip('WIDE - CLIP_020.mp4','blue'),clip('ENDZONE - CLIP_012.mp4','green'),clip('END ZONE - CLIP_040.mp4','blue'),clip('IMG_4411.mp4','blue')];
const auto=()=>{const n=90,first=100,snap=112,pl={};for(let i=0;i<22;i++){const off=i<11;pl[(off?'O':'D')+i]={label:off&&!i?'QB':String(i+1),off,line:false,xy:Array.from({length:n},(_,f)=>i===5&&f>40?null:[off?72+i%3:66-i%4,4+(i%11)*4.4,f>14?8:null,1])}}
  return {auto:true,hand:false,title:'Play 3',n:'p003',kind:'auto',first,last:first+n-1,snap,los:70,fd:null,players:pl,ev:[['Snap',snap]],rows:[['Yard line','Own 30','–',null],['Hash','L','–',null]],win:Array(n).fill(52),
    table:Object.values(pl).map(x=>({n:x.label,off:x.off,top:10,dist:9,seen:80,note:''})),facts:[['Filled in by itself',[['Yard line','Own 30']]]]}};
const DB={admins:{},members:{u1:'melissa'},schools:{melissa:{season:'season-aaaaaaaaaaaaaaaa',profile:{name:'Melissa'},games:{hudltest:{clips:{h1:{url:'https://firebasestorage.googleapis.com/v0/b/b/o/none?alt=media',at:1,type:'video/mp4',name:'Old test clip'}}}}},anna:{profile:{name:'Anna'},games:{}}}};
const R=start(DB,DBP),STORE={},TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'};
http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}r.setHeader('Content-Type',TYPES[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))}).listen(WEB);
let posts=0,failAt=0;
async function page(b,vp,school='melissa'){const ctx=await b.newContext({viewport:vp});await ctx.route(/gstatic|fonts\.|securetoken/,r=>r.fulfill({status:200,body:''}));
  await ctx.route(/firebasestorage/,r=>{const q=r.request(),u=new URL(q.url()),H={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:200,headers:H});
    if(q.method()==='POST'){posts++;if(failAt&&posts===failAt)return r.fulfill({status:503,headers:H,body:'{}'});const n=u.searchParams.get('name');STORE[n]={b:q.postDataBuffer(),t:q.headers()['content-type']};return r.fulfill({status:200,headers:H,contentType:'application/json',body:JSON.stringify({name:n,downloadTokens:'tok'})})}
    const x=STORE[decodeURIComponent(u.pathname.split('/o/')[1]||'')];if(!x)return r.fulfill({status:404,headers:H});const m=/bytes=(\d+)-(\d*)/.exec(q.headers().range||'');if(!m)return r.fulfill({status:200,headers:{...H,'Accept-Ranges':'bytes'},contentType:x.t,body:x.b});
    const a=+m[1],z=m[2]?+m[2]:x.b.length-1;return r.fulfill({status:206,headers:{...H,'Accept-Ranges':'bytes','Content-Range':`bytes ${a}-${z}/${x.b.length}`},contentType:x.t,body:x.b.subarray(a,z+1)})});
  const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
  await p.addInitScript(([DBP,school])=>{window.SOL_TEST=1;window.SOL_CONFIG={db:'http://localhost:'+DBP,apiKey:'x',bucket:'b'};localStorage.setItem('solutions-auth-v1',JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school,profile:{name:school}}))},[DBP,school]);
  await p.goto('http://localhost:'+WEB+'/track.html');await (school==='melissa'?p.waitForSelector('#plays button'):p.waitForTimeout(800));return p}
const note=(p,re)=>p.waitForFunction(re=>new RegExp(re).test(document.getElementById('upNote').textContent),re.source,{timeout:30000}).then(()=>p.textContent('#upNote'));
const wide=p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),shot=(p,n)=>OUT&&p.screenshot({path:path.join(OUT,'fm_'+n+'.png'),fullPage:true});
(async()=>{const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{});
 console.log('1. One-time setup');let p=await page(b,{width:390,height:844}),S=R.db.schools.melissa;
 await p.click('#filmOpen');ok(await p.isVisible('#filmSetup')&&!(await p.isVisible('#filmForm')),'the tracker file is asked for first');await shot(p,'setup');
 const z=n=>{const f=path.join(TMP,n);fs.writeFileSync(f,'PK');return f};await p.setInputFiles('#engFile',z('something.zip'));ok(/isn't the tracker file/.test(await note(p,/isn't/)),'a wrong file is turned away');
 await p.setInputFiles('#engFile',z('solutions-tracker-1.zip'));await note(p,/tracker is ready/);ok(!!S.gametape._engine.url&&await p.isVisible('#filmForm'),'the tracker is added once, then film can be picked');
 console.log('2. Picking film');ok(await p.isDisabled('#filmGo'),'nothing to upload yet');await p.setInputFiles('#filmFiles',FILES);const t=await p.textContent('#filmTell');
 ok(/^2 plays with both/.test(t),'two plays pair up by clip number');ok(/Wide or Tight is missing: clip 20, 40\./.test(t),'a play without Wide or Tight is named, also when it only has End Zone');ok(/IMG_4411/.test(t),'a file with no camera in its name is named');ok(/End Zone too, on 1 of them/.test(t),'End Zone goes along where there is one');
 ok(await p.isDisabled('#filmGo'),'the game needs a name');await p.fill('#filmName','Reedy, 2026');ok(!(await p.isDisabled('#filmGo')),'then it can go');ok(await wide(p)<=0,'the phone screen has no sideways scroll');await shot(p,'picked');
 await p.click('#filmClear');ok(!(await p.textContent('#filmTell'))&&await p.isDisabled('#filmGo')&&!(await p.isVisible('#filmClear')),'clearing starts the picking over');
 const by=re=>FILES.filter(f=>re.test(path.basename(f))),said=()=>p.textContent('#filmTell');await p.setInputFiles('#filmFiles',by(/^WIDE/));ok(/^3 plays so far\. Now pick the Tight clips/.test(await said())&&!/Left out/.test(await said())&&await p.isDisabled('#filmGo'),'Wide alone asks for Tight next');await shot(p,'wide_only');
 await p.setInputFiles('#filmFiles',by(/^TIGHT/));ok(/^2 plays with both/.test(await said())&&!(await p.isDisabled('#filmGo')),'Tight picked after Wide adds up');await p.setInputFiles('#filmFiles',[]);
 await p.setInputFiles('#filmFiles',by(/^END/));ok(/End Zone too, on 1 of them/.test(await said()),'End Zone picked last adds up');await p.setInputFiles('#filmFiles',by(/^WIDE/));ok(!/twice/.test(await said())&&/^2 plays with both/.test(await said()),'picking the same clips again changes nothing');
 ok(await p.evaluate(()=>{const f=(n,size)=>({name:n,size}),r=TrackFilm.pair([f('WIDE - CLIP_1.mp4',60*1024*1024),f('TIGHT - CLIP_1.mp4',60*1024*1024-1)]);return r.big.length===1&&r.tight===1}),"a clip storage would refuse is named before uploading");
 console.log('3. Uploading');posts=0;failAt=4;await p.click('#filmGo');ok(/carries on where it stopped/.test(await note(p,/upload stopped/)),'losing the connection says how to carry on');let g=Object.keys(S.gametape).filter(k=>k!=='_engine');
 ok(g.length===1&&!S.gametape[g[0]].ready,'a half-finished game is not handed to the tracker');failAt=0;posts=0;await p.click('#filmGo');await note(p,/2 plays uploaded/);g=Object.keys(S.gametape).filter(k=>k!=='_engine');
 ok(g.length===1&&S.gametape[g[0]].ready>0&&posts===3,'tapping again finishes the same game and sends only what was missing');const G=S.gametape[g[0]],Q=u=>STORE[decodeURIComponent(u.split('/o/')[1].split('?')[0])];
 ok(Object.keys(G.plays).join()==='p003,p012'&&Q(G.plays.p003.wide).b.equals(fs.readFileSync(FILES[3]))&&Q(G.plays.p003.tight).b.equals(fs.readFileSync(FILES[2])),'Wide and Tight of the same clip end up together');
 ok(Q(G.plays.p012.endzone).b.equals(fs.readFileSync(FILES[5]))&&!('endzone' in G.plays.p003),'End Zone is saved with its play, and a play without one is fine');
 ok(Object.keys(S.games).join()==='hudltest'&&!S.tracking,"nothing was added where today's tracking looks");
 console.log('4. On the page');await p.waitForFunction(g=>document.getElementById('game').value===g&&document.querySelectorAll('#plays button').length===2,g[0]);ok(/Reedy, 2026 film \(no tracking yet\)/.test(await p.textContent('#game')),'the game is in the list');
 ok(/Play 3/.test(await p.textContent('#plays'))&&/Waiting to be tracked/.test(await p.textContent('#info')),'its plays are waiting');await shot(p,'waiting');
 S.tracking={[g[0]]:{p003:{status:'done',at:9,clipAt:9e15,players:22},p012:{status:'error',err:"Couldn't find the snap."}}};S.trackdata={[g[0]]:{p003:JSON.stringify({v:3,film:{wide:G.plays.p003.wide,tight:G.plays.p003.tight},full:auto()})}};
 for(const [n,vp] of [['phone',{width:390,height:844}],['desktop',{width:1200,height:900}]]){p=await page(b,vp);await p.selectOption('#game',g[0]);await p.waitForSelector('#full .ft');const f=await p.evaluate(()=>FullTrack.live().info());
  ok(f.frames===90&&/No hand marks/.test(await p.textContent('#full'))&&!(await p.isVisible('#simple')),n+': the tracked play opens in the full view');await shot(p,'done_'+n);
  await p.click('#plays button[data-k="p012"]');ok(/Left blank\. Couldn't find the snap\./.test(await p.textContent('#info'))&&await p.isVisible('#vid')&&!(await p.isVisible('#full')),n+': a blank play says why and still shows its film');
  await p.selectOption('#game','hudltest');await p.waitForTimeout(500);ok(/Old test clip/.test(await p.textContent('#plays'))&&await p.isVisible('#simple'),n+': the normal test clips still open');ok(await wide(p)<=0&&!p.errs.length,n+': no sideways scroll, no errors '+p.errs.join())}
 await p.click('#filmOpen');await p.fill('#filmName','reedy, 2026');await p.setInputFiles('#filmFiles',FILES);await p.click('#filmGo');ok(/already a game called/.test(await note(p,/already/)),'a name already used is turned away');
 console.log('5. Another school');p=await page(b,{width:390,height:844},'anna');ok(!(await p.isVisible('#filmOpen')),'only Melissa sees Track Hudl film');
 await b.close();fs.rmSync(TMP,{recursive:true,force:true});console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0)})().catch(e=>{console.error(e);process.exit(1)});
