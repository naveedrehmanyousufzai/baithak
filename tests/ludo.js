// Plays thousands of whole Ludo games with the real rules and checks every move.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const c=vm.createContext({App:{register(){}},Math,Set,Array});vm.runInContext(fs.readFileSync(__dirname+'/../games/ludo.js','utf8')+';this.L=Ludo',c);const L=c.L;
assert.equal(L.TRACK.length,52);assert.equal(new Set(L.TRACK.map(String)).size,52);
L.TRACK.forEach(([x,y],i)=>{const [a,b]=L.TRACK[(i+1)%52];assert(Math.max(Math.abs(a-x),Math.abs(b-y))===1,'gap '+i);assert.equal(String(L.spin([x,y],1)),String(L.TRACK[(i+13)%52]))});
for(let q=0;q<4;q++){assert.equal(String(L.cell(q,0,0)),String(L.TRACK[q*13]));const [x,y]=L.cell(q,50,0),[a,b]=L.cell(q,51,0);assert.equal(Math.abs(a-x)+Math.abs(b-y),1)}
const at=(st,rows)=>{rows.forEach((r,p)=>r.forEach((v,k)=>{st.at[p][k]=v}));return st};
let s=L.create(2);assert.equal(L.moves(s,0,5).length,0);assert.equal(L.moves(s,0,6).length,4);assert.equal(L.moves(L.create(2,{out:1}),0,1).length,4);
// two players sit opposite: 26 squares apart. Player 1 on 30 is player 2 on 4.
s=at(L.create(2),[[27,-1,-1,-1],[4,-1,-1,-1]]);let r=L.move(s,0,0,3);assert.equal(JSON.stringify(r.caught),'[[1,0]]');assert(r.again);assert.equal(s.at[1][0],-1);
s=at(L.create(2),[[27,-1,-1,-1],[4,4,-1,-1]]);r=L.move(s,0,0,3);assert.equal(r.caught.length,0,'a pair is safe');
s=at(L.create(2),[[31,-1,-1,-1],[8,-1,-1,-1]]);r=L.move(s,0,0,3);assert.equal(s.at[0][0],34);assert.equal(r.caught.length,0,'a star is safe');
s=at(L.create(2),[[53,56,56,56],[0,0,0,0]]);assert.equal(L.moves(s,0,4).length,0);r=L.move(s,0,0,3);assert(r.home&&r.again);assert.equal(JSON.stringify(L.winners(s,0)),'[0]');
s=at(L.create(4,{teams:true}),[[27,-1,-1,-1],[-1,-1,-1,-1],[4,-1,-1,-1]]);assert.equal(L.move(s,0,0,3).caught.length,0,'partners are friends');
s=at(L.create(4,{teams:true}),[[56,56,56,56],[-1,-1,-1,-1],[50,56,56,56]]);assert.equal(L.plays(s,0),2);assert.equal(L.winners(s,0),null);L.move(s,2,0,6);assert.equal(JSON.stringify(L.winners(s,2)),'[0,2]');
for(const [n,o] of [[2,{}],[3,{}],[4,{}],[4,{teams:true}],[2,{pieces:2}],[4,{teams:true,pieces:2,out:1}],[3,{out:1}]]){const wins=Array(n).fill(0);let throws=0,catches=0;const G=400;
 for(let g=0;g<G;g++){const st=L.create(n,o);let p=g%n,six=0,k=0;for(;;){assert(++k<20000);throws++;const roll=1+Math.floor(Math.random()*6);six=roll===6?six+1:0;if(six===3){six=0;p=(p+1)%n;continue}
  const w=L.plays(st,p),m=L.moves(st,w,roll);let again=roll===6;if(m.length){const i=m[Math.floor(Math.random()*m.length)],x=L.move(st,w,i,roll);catches+=x.caught.length;again=x.again;assert(st.at.flat().every(a=>a>=-1&&a<=56));const win=L.winners(st,w);if(win){win.forEach(q=>wins[q]++);break}}
  if(!again){six=0;p=(p+1)%n}}}
 console.log(n+' players',JSON.stringify(o),'throws per game',Math.round(throws/G),'catches',(catches/G).toFixed(1),'wins',wins.join(' '))}
console.log('ludo rules ok');
