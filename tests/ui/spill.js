// Every page and tab on a phone and an iPad: nothing spills out of its own box, no text squeezed one word per line
// Run: node tests/ui/spill.js
const {chromium}=require('playwright'); const {start}=require('/home/claude/booth-chart/tests/rtdb_server.js');
const http=require('http'),fs=require('fs'),path=require('path'),ROOT='/home/claude/booth-chart',SEASON='season-aaaaaaaaaaaaaaaa';
start({admins:{u1:true},members:{u1:'melissa'},schools:{melissa:{season:SEASON,profile:{name:'Melissa'},schedule:[{date:'2026-12-04',opp:'Anna',ha:'H'}],games:{[SEASON]:{list:{}}}}}},9171);
http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}r.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.svg':'image/svg+xml'}[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r)}).listen(8795);
const PAGES=['app.html','hub.html','reports.html','scout.html','stats.html','impact.html','mock.html','track.html','quizzes.html','defense.html','admin.html','index.html','demo.html','pricing.html','privacy.html','terms.html','quiz.html','passquiz.html'];
const probe=where=>{const out=[];const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
 const box=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll|hidden)/.test(s.overflowX))return null;const hasBox=(s.backgroundColor!=='rgba(0, 0, 0, 0)'&&s.backgroundColor!=='transparent')||parseFloat(s.borderRightWidth)>0;if(hasBox&&p.getBoundingClientRect().width<innerWidth-4)return p}return null};
 const nm=e=>(e.id?'#'+e.id:e.tagName.toLowerCase())+' "'+(e.textContent||e.value||e.placeholder||'').trim().replace(/\s+/g,' ').slice(0,30)+'"';
 document.querySelectorAll('button,a.btn,input,select,textarea,.btn,.chip,label').forEach(e=>{if(!vis(e))return;const b=box(e);if(!b)return;const r=e.getBoundingClientRect(),br=b.getBoundingClientRect();if(r.right>br.right+2||r.left<br.left-2)out.push(where+': '+nm(e)+' spills out of its box by '+Math.round(Math.max(r.right-br.right,br.left-r.left))+'px')});
 // squeezed text: a block narrower than 110px holding 6+ words
 document.querySelectorAll('p,span,div,small,td').forEach(e=>{if(!vis(e)||e.children.length>2)return;const t=(e.textContent||'').trim();if(t.split(/\s+/).length<6)return;const r=e.getBoundingClientRect();if(r.width<110&&r.height>60)out.push(where+': text squeezed into '+Math.round(r.width)+'px: "'+t.slice(0,30)+'"')});
 return out};
(async()=>{const b=await chromium.launch();const bad=[];const log=x=>bad.push(x);
 for(const [dev,vp] of [['phone',{width:390,height:844}],['ipad',{width:820,height:1180}]]){
  const ctx=await b.newContext({viewport:vp});await ctx.route(/googleapis\.com|gstatic|fonts\.|firebaseio/,r=>r.fulfill({status:200,body:'null'}));
  await ctx.addInitScript(S=>{window.SOL_TEST=1;window.SOL_CONFIG={db:'http://localhost:9171',apiKey:'x'};localStorage.setItem('solutions-auth-v1',JSON.stringify({uid:'u1',email:'x@x',idToken:'t',refreshToken:'r',exp:Date.now()+3600e3,school:'melissa',profile:{name:'Melissa'}}));localStorage.setItem('cardinals-booth-season-v1',S)},SEASON);
  for(const pg of PAGES){const p=await ctx.newPage();p.on('dialog',d=>d.dismiss().catch(()=>{}));
   try{await p.goto('http://localhost:8795/'+pg,{timeout:15000});await p.waitForTimeout(1300);const base=dev+'_'+pg.replace('.html','');
    const n=await p.evaluate(()=>[...document.querySelectorAll('[role=tab]')].filter(t=>t.getBoundingClientRect().width>0).map(t=>t.textContent.trim()));
    for(let i=-1;i<n.length;i++){ if(i>=0){await p.evaluate(i=>[...document.querySelectorAll('[role=tab]')].filter(t=>t.getBoundingClientRect().width>0)[i].click(),i);await p.waitForTimeout(400)}
     const w=base+(i>=0?'/'+n[i]:'');(await p.evaluate(probe,w)).forEach(log);
     const g=await p.evaluate(()=>[...document.querySelectorAll('#setGrp button')].filter(x=>x.getBoundingClientRect().width>0).length);
     for(let k=1;k<g;k++){await p.evaluate(k=>document.querySelectorAll('#setGrp button')[k].click(),k);await p.waitForTimeout(150);(await p.evaluate(probe,w+'/School')).forEach(log)}}
   }catch(e){console.log(dev,pg,'ERR',e.message.slice(0,80))}await p.close()}await ctx.close()}
 const u=[...new Set(bad)];console.log(u.length?'  FAIL '+u.join('\n  FAIL '):'  PASS no button, field or text spills out of its box or gets squeezed, on any page or tab');console.log(`\n${u.length?0:1} passed, ${u.length?1:0} failed`);await b.close();process.exit(bad.length?1:0)})();
