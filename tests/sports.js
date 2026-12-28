const fs=require('fs'),vm=require('vm'),assert=require('assert');const src=f=>fs.readFileSync(__dirname+'/../games/'+f+'.js','utf8');
const c=vm.createContext({App:{register(){}},Math});vm.runInContext(src('golf')+src('darts').replace("'use strict'","")+src('basketball').replace("'use strict'","")+';this.G=GolfCourse;this.D=DartBoard;this.H=Hoop',c);const {G,D,H}=c;
// darts
const at=(deg,r)=>D.score(Math.sin(deg*Math.PI/180)*r,-Math.cos(deg*Math.PI/180)*r).points;
assert.equal(at(0,.3),20);assert.equal(at(0,.59),60);assert.equal(at(0,.95),40);assert.equal(at(18,.3),1);assert.equal(at(-18,.3),5);assert.equal(at(90,.3),6);assert.equal(at(180,.3),3);assert.equal(at(270,.3),11);assert.equal(at(0,0),50);assert.equal(at(0,.1),25);assert.equal(at(0,1.1),0);assert.equal(at(8.9,.3),20);assert.equal(at(9.1,.3),1);
// golf: every hole can be finished, found by random search from good positions
G.holes.forEach((hole,i)=>{let front=[{x:hole.ball[0],y:hole.ball[1]}],best=0;for(let shot=1;shot<=7&&!best;shot++){const next=[];for(const p of front)for(let k=0;k<90;k++){const a=Math.random()*6.283,v=G.MAX*(.15+.85*Math.random());const b={x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v};let t=Math.random()*5,r,n=0;while(!(r=G.step(hole,b,t+=G.STEP))&&n++<6000);assert(n<6000,'never stops '+i);assert(b.x>=6.9&&b.x<=353.1&&b.y>=6.9&&b.y<=433.1);if(r==='cup'){best=shot;break}if(r==='stop')next.push({x:b.x,y:b.y})}
 next.sort((p,q)=>Math.hypot(p.x-hole.cup[0],p.y-hole.cup[1])-Math.hypot(q.x-hole.cup[0],q.y-hole.cup[1]));front=[...next.slice(0,10),...next.sort(()=>Math.random()-.5).slice(0,25)]}assert(best,'hole '+(i+1)+' not finished');console.log('hole',i+1,'finished in',best)});
// basketball: which flick slants score, per power
for(const vy of [-740,-795,-860]){let s='';for(let k=-10;k<=10;k++){const b={x:180,y:385,r:26,t:0,vx:k*4,vy};let r;while(!(r=H.step(b,180)));s+=r==='in'?(b.touched?'2':'3'):'.'}console.log('vy',vy,s)}
{const b={x:180,y:385,r:26,t:0,vx:0,vy:-795};while(b.vy<0||b.y<150)H.step(b,900);console.log('flight s',b.t.toFixed(2))}
