// Plays thousands of whole Ludo games with the real rules and checks every move.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const c=vm.createContext({App:{register(){}},Math,Set,Array});vm.runInContext(fs.readFileSync(__dirname+'/../games/ludo.js','utf8')+';this.L=Ludo',c);const L=c.L;
assert.equal(L.TRACK.length,52);assert.equal(new Set(L.TRACK.map(String)).size,52);
L.TRACK.forEach(([x,y],i)=>{const [a,b]=L.TRACK[(i+1)%52];assert(Math.max(Math.abs(a-x),Math.abs(b-y))===1,'gap '+i);assert.equal(String(L.spin([x,y],1)),String(L.TRACK[(i+13)%52]))});
for(let q=0;q<4;q++){assert.equal(String(L.cell(q,0,0)),String(L.TRACK[q*13]));const [x,y]=L.cell(q,50,0),[a,b]=L.cell(q,51,0);assert.equal(Math.abs(a-x)+Math.abs(b-y),1)}
const at=(st,rows)=>{rows.forEach((r,p)=>r.forEach((v,k)=>{st.at[p][k]=v}));return st};
let s=L.create(2);assert.equal(L.moves(s,0,5).length,0);assert.equal(L.moves(s,0,6).length,4);assert.equal(L.moves(L.create(2,{out:1}),0,1).length,4);
// two players sit opposite: 26 squares apart. Player 1 on 30 is player 2 on 4.
s=at(L.create(2),[[27,-1,-1,-1],[4,-1,-1,-1]]);let r=L.move(s,0,0,3);assert.equal(JSON.stringify(r.caught),'[[1,0]]');assert(r.extra);assert.equal(s.at[1][0],-1);
s=at(L.create(2),[[27,-1,-1,-1],[4,4,-1,-1]]);r=L.move(s,0,0,3);assert.equal(r.caught.length,0,'a pair is safe');
s=at(L.create(2),[[31,-1,-1,-1],[8,-1,-1,-1]]);r=L.move(s,0,0,3);assert.equal(s.at[0][0],34);assert.equal(r.caught.length,0,'a star is safe');
// without a kill the way home is shut and pieces go around again
s=at(L.create(2),[[48,-1,-1,-1],[-1,-1,-1,-1]]);assert.equal(L.path(s,0,48,4).join(),'49,50,-2,0');r=L.move(s,0,0,3);assert.equal(s.at[0][0],-2);assert.equal(String(L.cell(3,-2,0)),String(L.TRACK[(39+51)%52]));L.move(s,0,0,2);assert.equal(s.at[0][0],1);
s=at(L.create(2),[[27,48,-1,-1],[4,-1,-1,-1]]);r=L.move(s,0,0,3);assert(r.opened);assert.equal(L.path(s,0,48,4).join(),'49,50,51,52');assert(!L.open(s,1));
s=at(L.create(2),[[50,-1,-1,-1],[-1,-1,-1,-1]]);L.move(s,0,0,1);s.at[1][0]=22;assert.equal(L.ring(1,25),L.ring(3,-2));r=L.move(s,1,0,3);assert.equal(r.caught.length,1,'the square before the start is not safe');
s=L.create(4,{teams:true});s.kills[1]=true;assert(L.open(s,3)&&!L.open(s,0));
s=at(L.create(2),[[53,56,56,56],[0,0,0,0]]);assert.equal(L.moves(s,0,4).length,0);r=L.move(s,0,0,3);assert(r.home&&r.extra);assert.equal(JSON.stringify(L.winners(s,0)),'[0]');
s=at(L.create(4,{teams:true}),[[27,-1,-1,-1],[-1,-1,-1,-1],[4,-1,-1,-1]]);assert.equal(L.move(s,0,0,3).caught.length,0,'partners are friends');
s=at(L.create(4,{teams:true}),[[56,56,56,56],[-1,-1,-1,-1],[50,56,56,56]]);s.kills[0]=true;assert.equal(L.plays(s,0),2);assert.equal(L.winners(s,0),null);L.move(s,2,0,6);assert.equal(JSON.stringify(L.winners(s,2)),'[0,2]');
for(const [n,o] of [[2,{}],[3,{}],[4,{}],[4,{teams:true}],[2,{pieces:2}],[4,{teams:true,pieces:2,out:1}],[3,{out:1}],[2,{dice:2}],[4,{dice:2}],[4,{teams:true,dice:2}]]){const wins=Array(n).fill(0);let throws=0,catches=0;const G=400;
 const D=o.dice||1;let wait=0,worst=0;
 for(let g=0;g<G;g++){const st=L.create(n,o),dry=Array(n).fill(0);let p=g%n,k=0,over=false;while(!over){assert(++k<20000);
  let nums=[],six=true,lost=false;for(let i=0;i<3&&six;i++){const w=L.plays(st,p),x=L.throwDice(st,w,D,dry[p],i>0);throws++;assert(x.length===D&&x.every(v=>v>=1&&v<=6));const any=x.includes(6);six=x.every(v=>v===6);nums.push(...x);
   dry[p]=!any&&st.at[w].every(a=>a===-1||a===56)?dry[p]+1:0;worst=Math.max(worst,dry[p]);if(i===2&&six)lost=true}
  let extra=false;while(!lost){const w=L.plays(st,p),m=L.options(st,w,nums);if(!m.length)break;const [v,i]=m[Math.floor(Math.random()*m.length)];nums.splice(nums.indexOf(v),1);const x=L.move(st,w,i,v);catches+=x.caught.length;extra=extra||x.extra;assert(st.at.flat().every(a=>a>=-2&&a<=56));const win=L.winners(st,w);if(win){assert(L.open(st,win[0]));win.forEach(q=>wins[q]++);over=true;break}}
  if(!extra)p=(p+1)%n}}
 assert(worst<=2,'a six must come by the third try');
 console.log(n+' players',JSON.stringify(o),'throws per game',Math.round(throws/G),'catches',(catches/G).toFixed(1),'wins',wins.join(' '))}
console.log('ludo rules ok');
