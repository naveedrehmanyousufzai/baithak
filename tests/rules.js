const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('/home/user/baithak/games/carrom.js','utf8');
const c=vm.createContext({App:{register(){}},Math,console});
vm.runInContext(src+';this.R=carromRules;this.P=CarromPhysics',c);
const {R,P}=c;const S=(l,d,q)=>({left:[l,d],queen:q}),T=(light,dark,queen=0,striker=0)=>({light,dark,queen,striker});
const J=x=>JSON.parse(JSON.stringify(x));
let r=J(R(S(9,9,'board'),0,T(1,0)));assert(r.again&&r.st.left[0]===8);
r=J(R(S(9,9,'board'),0,T(0,1)));assert(!r.again&&r.st.left[1]===8);
r=J(R(S(9,9,'board'),0,T(0,0,1)));assert(!r.again&&r.back[0]==='queen'&&r.st.queen==='board');
r=J(R(S(8,9,'board'),0,T(0,0,1)));assert(r.again&&r.st.queen==='pending');
r=J(R(S(8,9,'pending'),0,T(0,0)));assert(!r.again&&r.back[0]==='queen'&&r.st.queen==='board');
r=J(R(S(8,9,'pending'),0,T(1,0)));assert(r.again&&r.st.queen===0);
r=J(R(S(7,9,'board'),0,T(1,0,0,1)));assert(!r.again&&r.back.length===2&&r.st.left[0]===8);
r=J(R(S(9,9,'board'),0,T(0,0,0,1)));assert(r.back.length===0);
r=J(R(S(1,5,'board'),0,T(1,0)));assert(r.winner===null&&!r.again&&r.st.left[0]===1);
r=J(R(S(1,5,'pending'),0,T(1,0)));assert(r.winner===0);
r=J(R(S(1,5,0),0,T(1,0)));assert(r.winner===0);
r=J(R(S(3,1,1),0,T(0,1)));assert(r.winner===1);
r=J(R(S(3,1,'board'),0,T(0,1)));assert(r.winner===null&&r.st.left[1]===1);
r=J(R(S(3,1,1),0,T(0,1,0,1)));assert(r.winner===1);
// random AI-free playthroughs: must finish rolling, never escape board/NaN, coin count conserved
let games=0,shots=0,pots=0,fouls=0,wins=0,maxT=0;
for(let g=0;g<6;g++){let b=P.layout(),st=S(9,9,'board'),t=0;
 for(let k=0;k<150;k++){const x=370+(Math.random()*2-1)*P.REACH;if(!P.free(b,x,P.LINE,P.STRIKER))continue;
  // aim at random own coin
  const own=b.filter(o=>o.kind===(t?'dark':'light')||o.kind==='queen');const o=own[Math.floor(Math.random()*own.length)];
  let ux=o.x-x+(Math.random()*20-10),uy=Math.min(-20,o.y-P.LINE);const d=Math.hypot(ux,uy);const v=P.MAX_SPEED*(.4+.6*Math.random());
  b.push({kind:'striker',x,y:P.LINE,vx:ux/d*v,vy:uy/d*v,r:P.STRIKER,m:2.2});const sh=T(0,0);let n=0;
  while(P.moving(b)){P.step(b,q=>sh[q.kind]++);n++;assert(n<9000,'never stops')}
  maxT=Math.max(maxT,n/600);shots++;b=b.filter(o=>o.kind!=='striker');
  for(const o of b)assert(o.x>=18.9&&o.x<=721.1&&o.y>=18.9&&o.y<=721.1,'escaped '+o.x+' '+o.y);
  pots+=sh.light+sh.dark+sh.queen;fouls+=sh.striker;const res=R(st,t,sh);st=J(res.st);
  for(const kind of res.back)b.push({kind,...P.spot(b,P.COIN),vx:0,vy:0,r:P.COIN,m:1});
  assert.equal(b.filter(o=>o.kind==='light').length,st.left[0]);assert.equal(b.filter(o=>o.kind==='dark').length,st.left[1]);
  assert.equal(b.filter(o=>o.kind==='queen').length,st.queen==='board'?1:0);
  if(res.winner!==null){wins++;break}
  if(!res.again){t=1-t;b.forEach(o=>{o.x=740-o.x;o.y=740-o.y})}}}
console.log('carrom ok',{shots,pots,fouls,wins,longestRollSeconds:maxT});
