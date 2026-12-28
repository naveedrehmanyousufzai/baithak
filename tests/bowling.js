const fs=require('fs'),vm=require('vm'),assert=require('assert');
const c=vm.createContext({App:{register(){}},Math});vm.runInContext(fs.readFileSync(__dirname+'/../games/bowling.js','utf8')+';this.B=BowlingPhysics',c);const B=c.B;
const T=(r,f)=>B.score(r,f).total;
assert.equal(T(Array(12).fill(10),10),300);assert.equal(T(Array(21).fill(5),10),150);assert.equal(T(Array(20).fill(4),10),80);
assert.equal(T([10,3,4],10),24);assert.equal(T([6,4,5,0],10),20);assert.equal(T(Array(7).fill(10),5),150);assert.equal(T([10,7,3,9,0,10,0,8,8,2,0,6,10,10,10,8,1],10),167);
const hist=(x,a,v,jx,ja)=>{const h=Array(11).fill(0);for(let i=0;i<300;i++){const b=B.throwBall(x+(Math.random()-.5)*jx,a+(Math.random()-.5)*ja,v),p=B.rack();let n=0;while(!B.done(b,p)&&n++<4000)B.step(b,p);assert(n<4000);h[p.filter(q=>q.down).length]++}return h.map(v=>Math.round(v/3)).join(' ')};
console.log('percent by pins 0..10');
console.log('centre        ',hist(0,0,7000,10,.004));console.log('pocket        ',hist(75,0,7000,20,.004));console.log('pocket angled ',hist(250,-.03,7000,30,.006));console.log('casual thrower',hist(0,0,6500,400,.06));console.log('edge          ',hist(400,0,6500,20,.004));
