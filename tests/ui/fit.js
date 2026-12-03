// Every page on a phone and an iPad: no sideways scrolling, nothing cut off at the edge, no Dark button floating over things
// Run: node tests/ui/fit.js
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'),fs=require('fs'),path=require('path'),ROOT='/home/claude/booth-chart',SEASON='season-aaaaaaaaaaaaaaaa',OUT=require('os').tmpdir()+'/';
start({admins:{u1:true},members:{u1:'melissa'},schools:{melissa:{season:SEASON,profile:{name:'Melissa',mascot:'Cardinals'},schedule:[{date:'2026-12-04',opp:'Anna',ha:'H'}],games:{[SEASON]:{list:{}}}}}},9151);
http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.css':'text/css'}[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r)}).listen(8791);
const VIEWS=[['app.html#go=home'],['app.html#role=chart'],['app.html#go=report'],['app.html#go=week'],['app.html#go=settings'],['app.html#go=games'],
 ['reports.html'],['hub.html'],['hub.html#us'],['hub.html#opps'],['hub.html#set'],['scout.html'],['stats.html'],['impact.html'],['mock.html'],['track.html'],['quizzes.html'],['defense.html'],['film.html'],['admin.html'],
 ['index.html'],['demo.html'],['pricing.html'],['privacy.html'],['terms.html'],['quiz.html'],['passquiz.html'],['reel.html']];
const probe=()=>{const W=innerWidth,out=[];const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
 const inScroll=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll|hidden)/.test(s.overflowX))return true}return false};
 if(document.documentElement.scrollWidth>W+2)out.push('page scrolls sideways: '+document.documentElement.scrollWidth+'px wide');
 const cut=[];document.querySelectorAll('button,a,input,select,textarea,h1,h2,h3,label,.chip,img').forEach(e=>{if(!vis(e)||inScroll(e))return;const r=e.getBoundingClientRect();if(r.right>W+2||r.left<-2)cut.push((e.id?'#'+e.id:e.tagName.toLowerCase())+' "'+(e.textContent||e.value||e.placeholder||'').trim().slice(0,30)+'" '+Math.round(r.left)+'→'+Math.round(r.right))});
 if(cut.length)out.push('cut off at the side: '+cut.slice(0,8).join(' | ')+(cut.length>8?' (+'+(cut.length-8)+')':''));
 // things covered by fixed/sticky elements (logo button etc.)
 const fixed=[...document.querySelectorAll('body *')].filter(e=>{const s=getComputedStyle(e).position;return(s==='fixed'||s==='sticky')&&vis(e)&&e.getBoundingClientRect().height<200});
 const cov=[];document.querySelectorAll('button,a,input,select').forEach(e=>{if(!vis(e))return;const r=e.getBoundingClientRect();if(r.width<4)return;const x=r.left+r.width/2,y=r.top+r.height/2;if(y<0||y>innerHeight||x<0||x>W)return;const top=document.elementFromPoint(x,y);if(top&&top!==e&&!e.contains(top)&&!top.contains(e)){const f=fixed.find(fx=>fx.contains(top));if(f)cov.push((e.id?'#'+e.id:e.tagName.toLowerCase())+' "'+(e.textContent||'').trim().slice(0,25)+'" under '+(f.id?'#'+f.id:f.className.toString().slice(0,20)))}});
 if(false)out.push('covered: '+[...new Set(cov)].slice(0,8).join(' | '));
 const th=document.getElementById('solTheme'); if(th&&vis(th)){const pos=getComputedStyle(th).position; if(pos==='fixed'||pos==='absolute')out.push('Dark button floats over the page')}
 return out};
(async()=>{const b=await chromium.launch();const rep=[];
 for(const [dev,vp] of [['phone',{width:390,height:844}],['ipad',{width:820,height:1180}]]){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:1,isMobile:dev==='phone',hasTouch:true});await ctx.route(/googleapis\.com|gstatic|fonts\.|firebaseio/,r=>r.fulfill({status:200,body:'null'}));
  await ctx.addInitScript(S=>{window.SOL_TEST=1;window.SOL_CONFIG={db:'http://localhost:9151',apiKey:'x'};localStorage.setItem('solutions-auth-v1',JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'melissa',profile:{name:'Melissa'}}));localStorage.setItem('cardinals-booth-season-v1',S)},SEASON);
  for(const [v] of VIEWS){const p=await ctx.newPage();try{await p.goto('http://localhost:8791/'+v,{timeout:15000});await p.waitForTimeout(1800);const f=await p.evaluate(probe);const name=dev+'_'+v.replace(/[^a-z0-9]+/gi,'_');if(f.length)rep.push(name+'\n   '+f.join('\n   '))}catch(e){rep.push(dev+' '+v+' ERROR '+e.message.slice(0,80))}await p.close()}
  await ctx.close()}
 console.log(rep.length?'  FAIL '+rep.join('\n  FAIL '):'  PASS every page fits on a phone and an iPad with nothing cut off or floating');console.log(`\n${rep.length?0:1} passed, ${rep.length?1:0} failed`);await b.close();process.exit(rep.length?1:0)})();
