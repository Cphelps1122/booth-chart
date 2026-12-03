// Game Preview sim: what it learns from finished games moves the forecast the right way.
// Run: node tests/sim.js
const fs=require('fs'), path=require('path'), vm=require('vm');
const ctx={window:{}, Math, Date}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','sim.js'),'utf8'), ctx);
const S=ctx.window.SolSim;
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'  PASS ':'  FAIL ')+m); c?pass++:fail++ };
// their film and our charted snaps: plain, so the learned numbers are what moves things
const opp=[], ours=[]; let n=0;
for (let i=0;i<240;i++) { const dn=1+i%3, run=i%2===0, y=10+(i*7)%85; opp.push({dn, dist:10, y, run, gain:[2,4,6,9,-1,12,3,5][i%8], shell:i%3?'2-HIGH':'1-HIGH', blitz:i%5?'No':'Yes', res:'', td:false}) }
for (let i=0;i<200;i++) { const dn=1+i%3, run=i%2===0; ours.push({kind:'play', res:'Rush', pt:run?'Run':'Pass', gain:[3,5,7,1,-2,14,4,6][i%8], call:run?'2 POWER':'MESH', dn, dist:10, yl:'O'+(20+(i*3)%30), series:Math.floor(i/6), gid:'g'+Math.floor(i/60)}) }
const f=(cal)=>S.forecast(opp, ours, cal, 1500).tend;
const base=f({g:0,n:3});
const pr=(k,a,b2)=>console.log('   ',k, a.toFixed(2),'→',b2.toFixed(2));
let t=f({g:0,n:3,ef:10}); pr('efficient %',base.eff.m,t.eff.m); ok(t.eff.m>base.eff.m+4,'learning "we were more efficient than forecast" raises efficient plays');
t=f({g:0,n:3,ef:-10}); ok(t.eff.m<base.eff.m-4,'and the other way lowers it');
t=f({g:0,n:3,t3:15}); pr('3rd down %',base.third.m,t.third.m); ok(t.third.m>base.third.m+5,'learning a better 3rd-down rate raises 3rd down');
t=f({g:0,n:3,ex:0.04}); pr('explosives',base.expl.m,t.expl.m); ok(t.expl.m>base.expl.m+1,'learning more explosives raises explosive plays');
t=f({g:0,n:3,ex:-0.04}); ok(t.expl.m<base.expl.m-1,'and fewer lowers them');
t=f({g:0,n:3,to:0.03}); pr('turnovers',base.to.m,t.to.m); ok(t.to.m>base.to.m+0.5,'learning more turnovers raises turnovers');
t=f({g:1.5,n:3}); ok(t.ypp.m>base.ypp.m+0.8,'yards a play still learns the way it did');
t=f({g:0,n:3,ef:999,t3:-999,ex:5,to:-5}); ok(isFinite(t.pts.m) && t.eff.m<=100 && t.to.m>=0,'wild numbers are capped, nothing breaks');
t=f(null); ok(Math.abs(t.pts.m-f({g:0,n:0}).pts.m)<1e-9,'nothing learned yet: same forecast as before');
// red zone: a defense that stiffens inside the 20 costs us points
const tough=opp.map(o=>o.y>=80?Object.assign({},o,{gain:o.gain-4}):o), soft=opp.map(o=>o.y>=80?Object.assign({},o,{gain:o.gain+4}):o);
const pt=S.forecast(tough,ours,{g:0,n:0},1500).tend.pts.m, ps=S.forecast(soft,ours,{g:0,n:0},1500).tend.pts.m; console.log('    red zone tough',pt.toFixed(1),'soft',ps.toFixed(1));
ok(ps>pt,'their red-zone defense counts: a softer red zone means more points');

// ---------- v2: every new piece moves the forecast the right way ----------
const F=(o,u,opt,cal)=>S.forecast(o,u,cal||{g:0,n:0},1500,opt||{});
// points a drive is learned too
t=f({g:0,n:3,pd:1}); pr('points a drive',base.ppd.m,t.ppd.m); ok(t.ppd.m>base.ppd.m+0.1,'learning "we scored more a drive than forecast" raises points a drive');
t=f({g:0,n:3,pd:-1}); ok(t.ppd.m<base.ppd.m-0.1,'and the other way lowers it');
// drive endings add up
const e=base.ends; ok(e && Math.abs(e.td+e.fg+e.miss+e.to+e.downs+e.punt-100)<0.6,'drive endings add up to 100%: TD '+e.td+'%, punt '+e.punt+'%');
// recent games count more: our last 3 games great, early ones poor
const early=ours.map((s,i)=>Object.assign({},s,{gid:'g'+Math.floor(i/40),gain:Math.floor(i/40)<2?s.gain-3:s.gain+3}));
const dates={g0:'2026-08-28',g1:'2026-09-04',g2:'2026-09-11',g3:'2026-09-18',g4:'2026-09-25'};
const rec=F(opp,early,{gameDates:dates}).tend.ypp.m, flip=F(opp,early,{gameDates:{g0:'2026-09-25',g1:'2026-09-18',g2:'2026-09-11',g3:'2026-09-04',g4:'2026-08-28'}}).tend.ypp.m;
console.log('    improving team',rec.toFixed(2),'vs fading team',flip.toFixed(2)); ok(rec>flip+0.3,'recent games count more than early ones');
// who it was against: the same yards against a stingy defense count for more
const strong={},weak={}; ['g0','g1','g2','g3'].forEach(g=>{strong[g]={run:3,pass:4.5}; weak[g]={run:6,pass:8.5}});
const vs=F(opp,ours,{oppStr:strong}).tend.ypp.m, vw=F(opp,ours,{oppStr:weak}).tend.ypp.m; ok(vs>vw+0.5,'yards against good defenses count for more ('+vs.toFixed(2)+' vs '+vw.toFixed(2)+')');
// who's out: a back who carried for big gains is hurt
const star=ours.map((s,i)=>Object.assign({},s,{carrier:s.pt==='Run'?(i%4===0?'22':'5'):null,gain:s.pt==='Run'&&i%4===0?s.gain+8:s.gain}));
const wi=F(opp,star).tend.ypp.m, wo=F(opp,star,{out:['22']}); ok(wo.tend.ypp.m<wi-0.3 && wo.outN>0,'leaving out an injured star lowers the forecast ('+wi.toFixed(2)+' → '+wo.tend.ypp.m.toFixed(2)+', '+wo.outN+' plays left out)');
// formation: they blitz everything vs 3x1 and nothing vs 2x2, and we lose yards to the blitz
const fo=opp.map((o,i)=>Object.assign({},o,{form:i%2?'TRIPS RT':'DBLS',blitz:i%2?'Yes':'No'}));
const fu=(form)=>ours.map((s,i)=>Object.assign({},s,{form,blitz:i%3===0?'Yes':'No',gain:i%3===0?s.gain-6:s.gain}));
const trips=F(fo,fu('TREY RT')).tend.ypp.m, dbl=F(fo,fu('DOUBLES')).tend.ypp.m; console.log('    vs their 3x1 answer',trips.toFixed(2),'2x2',dbl.toFixed(2));
ok(dbl>trips+0.3,'their looks are matched to our formation family');
ok(S.famOf('Trips Rt')==='3x1' && S.famOf('DBLS')==='2x2' && S.famOf('','10')==='2x2' && S.famOf('Empty Gun')==='Empty' && S.famOf('Pro I')==='2-back','formation names from any team map to the same families');
// field zones: a defense that stiffens on the goal line costs points
const gl=opp.map(o=>Object.assign({},o,{y:o.y>=80?96:o.y,gain:o.y>=80?o.gain-5:o.gain}));
ok(F(gl,ours).tend.pts.m<F(opp,ours).tend.pts.m,'their goal-line defense counts');
// the defense adjusts: turning it off scores more against the same film
ok(F(opp,ours,{adapt:false}).tend.pts.m>=F(opp,ours).tend.pts.m,'a defense that adjusts during the game takes points away');
// confidence
ok(base && F(opp,ours).conf && F(opp.slice(0,40),ours.slice(0,40)).conf==='Low','a thin sample says Low confidence');
console.log('\n'+pass+' passed, '+fail+' failed'); process.exit(fail?1:0);
