const {chromium}=require('/opt/node22/lib/node_modules/playwright');const assert=require('assert');
const [W,H]=(process.argv[2]||'390x844').split('x').map(Number);const T=W+'';
(async()=>{const b=await chromium.launch();const cx=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:1,hasTouch:true,isMobile:true});
const p=await cx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message+e.stack));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
p.setDefaultTimeout(5000);
const shot=async n=>{await p.waitForTimeout(350);await p.screenshot({path:`/home/user/shots/${T}-${n}.png`});
 const o=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]);if(o[0]>0||(o[1]>0&&!/home|setup|check/.test(n)))console.log('OVERFLOW',T,n,o)};
const btn=n=>p.getByRole('button',{name:n,exact:false}).first();
const step=async(n,f)=>{if(process.argv[3]&&!process.argv[3].split(',').includes(n))return;try{await f();console.log('ok',T,n)}catch(e){console.log('FAIL',T,n,e.message.slice(0,500));await p.screenshot({path:`/home/user/shots/${T}-FAIL-${n}.png`})}};
const open=async(name,opts=[])=>{await p.goto('http://localhost:8123/games-app/');await p.evaluate(()=>{const o=App.play.bind(App);App.play=(g,m)=>{window.M=m;return o(g,m)}});
 await p.locator('.tile',{hasText:name}).tap();for(const [l,v] of opts)await p.getByRole('group',{name:l}).getByRole('button',{name:v,exact:true}).tap();};
const start=()=>p.getByRole('button',{name:'Start',exact:true}).tap();
const sheet=async()=>{await p.locator('.sheet').waitFor();return p.locator('.sheet').innerText()};
await p.goto('http://localhost:8123/games-app/');await p.evaluate(()=>localStorage.setItem('baithak.names',JSON.stringify(['Naveed','Ali','Zara','Bilal'])));
await p.reload();await p.waitForTimeout(500);await shot('home');
await step('box',async()=>{await open('Make the Box',[['Players','4'],['Board','Small']]);await shot('box-setup');await start();
 const r=await p.locator('.board').boundingBox();const W0=4*60+52,sc=r.width/W0;let k=0;
 const pts=[];for(let y=0;y<=4;y++)for(let x=0;x<4;x++)pts.push([26+(x+.5)*60,26+y*60]);for(let y=0;y<4;y++)for(let x=0;x<=4;x++)pts.push([26+x*60,26+(y+.5)*60]);
 pts.sort(()=>Math.random()-.5);for(const [x,y] of pts){await p.touchscreen.tap(r.x+x*sc+6,r.y+y*sc-5);if(++k===28)await shot('box')}
 assert.equal(await p.locator('.board rect').count(),16);const t=await sheet();await shot('box-end');const s=(await p.locator('.chip-score').allInnerTexts()).map(Number);assert.equal(s.reduce((a,b)=>a+b),16);await btn('Play again').tap();assert.equal(await p.locator('.board rect').count(),0)});
await step('ttt',async()=>{await open('Tic Tac Toe',[['Players','2']]);await start();const c=p.locator('.ttt button');for(const k of [0,3,1,4,2])await c.nth(k).tap();await shot('ttt');assert.match(await sheet(),/Naveed wins/);await btn('Play again').tap();assert.match(await p.locator('.status').innerText(),/Ali/);for(const k of [0,1,2,4,3,5,7,6,8])await c.nth(k).tap();assert.match(await sheet(),/draw/);
 await open('Tic Tac Toe',[['Players','4']]);await start();for(const k of [0,1,2,3,7,9,20,13,14])await c.nth(k).tap();await shot('ttt4');assert.match(await sheet(),/Naveed wins/)});
await step('badshah',async()=>{await open('Badshah',[['Rounds','3']]);await start();
 for(let r=0;r<3;r++){for(let i=0;i<4;i++){if(!r&&!i)await shot('badshah-cover');await btn("I'm").tap();assert(await btn('Done').isDisabled());const f=await p.locator('.fold').boundingBox();await p.mouse.move(f.x+90,f.y+90);await p.mouse.down();const role=await p.locator('.fold b').innerText();assert(role);if(!r&&!i)await shot('badshah-chit');await p.mouse.up();assert.equal(await p.locator('.fold b').count(),0);await btn('Done').tap();}
  if(!r)await shot('badshah-guess');await p.locator('button.chit').first().tap();if(!r)await shot('badshah-result');const s=(await p.locator('.chip-score').allInnerTexts()).map(Number);assert.equal(s.reduce((a,b)=>a+b),2300*(r+1));if(r<2)await btn('Next round').tap()}
 await sheet()});
await step('npat',async()=>{await open('Name Place',[['Players','2'],['Rounds','1']]);await shot('npat-setup');await start();
 await btn("I'm").tap();const L=await p.locator('.letter').innerText();const w=['aa','bb','cc'].map(x=>L+x);for(const [i,v] of [[0,w[0]],[1,w[1]],[2,'1zz']])await p.locator('.answer input').nth(i).fill(v);await shot('npat');assert.equal(await p.evaluate(()=>!!document.activeElement.closest('.answer')),true);await btn('Done').tap();
 await btn("I'm").tap();await p.locator('.answer input').nth(0).fill(w[0].toLowerCase()+' ');await p.locator('.answer input').nth(1).fill(w[2]);await btn('Done').tap();
 await shot('npat-check');assert.deepEqual(await p.locator('.chip-score').allInnerTexts(),['15','15']);await p.locator('.check button').nth(3).tap();assert.deepEqual(await p.locator('.chip-score').allInnerTexts(),['15','5']);await btn('Final').tap();assert.match(await sheet(),/Naveed wins/)});
await step('hangman',async()=>{await open('Hangman');await start();await btn("I'm Ali").tap();await p.locator('#hw').fill('123');await btn('Use this').tap();assert.match(await p.locator('.error').innerText(),/letters/);await p.locator('#hw').fill('Ice cream');await p.locator('#hh').fill('Cold');await shot('hangman-set');await btn('Use this').tap();await btn("I'm Naveed").tap();for(const c of 'IXZEQ')await p.locator('.keys button',{hasText:c}).tap();await shot('hangman');for(const c of 'CRAM')await p.locator('.keys button',{hasText:c}).tap();assert.match(await sheet(),/Naveed wins[\s\S]*ICE CREAM/);
 await btn('Swap').tap();await btn("I'm Naveed").tap();await btn('Let the phone').tap();await btn("I'm Ali").tap();for(const c of 'QXZJVUWFKYG')if(!(await p.locator('.sheet').count())){const k=p.locator('.keys button',{hasText:c});await k.tap({timeout:800}).catch(()=>{})}});
await step('battleship',async()=>{await open('Battleship');await start();await btn("I'm Naveed").tap();const g=await p.locator('.sea').boundingBox();await shot('battle-place');
 const ship=async()=>p.locator('.sea g rect').first().evaluate(r=>['x','y','width','height'].map(a=>+r.getAttribute(a)));
 let s0=await ship();const u=g.width/320;await p.mouse.move(g.x+(s0[0]+15)*u,g.y+(s0[1]+15)*u);await p.mouse.down();await p.mouse.up();let s1=await ship();console.log('  turned',s0[2]!==s1[2]);
 await btn('Shuffle').tap();await btn('Ships are ready').tap();await btn("I'm Ali").tap();const ships=await p.locator('.sea g rect').evaluateAll(rs=>rs.map(r=>['x','y','width','height'].map(a=>+r.getAttribute(a))));await btn('Ships are ready').tap();await btn("I'm Naveed").tap();
 const G=await p.locator('.sea').first().boundingBox();const U=G.width/320;const cells=[];for(const [x,y,w,h] of ships)for(let a=x;a<x+w;a+=40)for(let c=y;c<y+h;c+=40)cells.push([(a-5)/40,(c-5)/40]);assert.equal(cells.length,14);
 assert(!(await btn('Pass to').isVisible()));const fire=async([x,y])=>p.touchscreen.tap(G.x+(x*40+20)*U,G.y+(y*40+20)*U);for(const c of cells.slice(0,6))await fire(c);
 let miss;for(let y=0;y<8&&!miss;y++)for(let x=0;x<8;x++)if(!cells.some(c=>c[0]===x&&c[1]===y)){miss=[x,y];break}
 await fire(miss);await shot('battle');await btn('Pass to').tap();await btn("I'm Ali").tap();
 for(let k=0;k<64&&!(await btn('Pass to').isVisible());k++)await fire([k%8,Math.floor(k/8)]);await btn('Pass to').tap();await btn("I'm Naveed").tap();await shot('battle2');for(const c of cells.slice(6))await fire(c);assert.match(await sheet(),/Naveed wins/)});
await step('number',async()=>{await open('Guess the Number',[['Numbers from 1 to','100']]);await start();const key=async n=>{for(const d of String(n))await p.locator('.pad button',{hasText:d}).first().tap()};
 await btn("I'm Naveed").tap();await key(70);await btn('Set').tap();await btn("I'm Ali").tap();await key(500);await btn('Set').tap();assert.match(await p.locator('.error').innerText(),/from 1 to 100/);await key(33);await btn('Set').tap();
 await key(50);await btn('Guess').tap();await shot('number-res');assert.match(await p.locator('.status').innerText(),/lower/);await btn("Ali's turn").tap();await key(50);await btn('Guess').tap();await btn("Naveed's turn").tap();await key(60);await btn('Guess').tap();assert.match(await p.locator('.error').innerText(),/between 1 and 49/);await shot('number');await key(33);await btn('Guess').tap();await btn("Ali's turn").tap();await key(70);await btn('Guess').tap();assert.match(await sheet(),/draw/)});
await step('carrom',async()=>{for(const n of ['2','4']){await open('Carrom',[['Players',n]]);await shot('carrom-setup'+n);await start();const c=await p.locator('canvas').boundingBox();
 const wait=()=>p.waitForFunction(()=>M.debug.mode==='aim'||M.debug.mode==='over',null,{timeout:15000});
 for(let i=0;i<6;i++){await wait();const s=await p.locator('.slide').boundingBox();await p.mouse.move(s.x+s.width*(.3+i*.08),s.y+28);await p.mouse.down();await p.mouse.up();await p.mouse.move(c.x+180,c.y+200);await p.mouse.down();await p.mouse.move(c.x+190-i*4,c.y+340,{steps:4});if(!i)await shot('carrom-aim'+n);await p.mouse.up();assert.equal(await p.evaluate(()=>M.debug.mode),'roll')}
 await wait();await shot('carrom'+n);}
 await open('Carrom',[['Players','2']]);await start();
 await p.evaluate(()=>{const d=M.debug;d.st={left:[1,5],queen:0};d.bodies=[{kind:'light',x:370,y:200,vx:0,vy:0,r:19,m:1},...[0,1,2,3,4].map(i=>({kind:'dark',x:100+i*60,y:350,vx:0,vy:0,r:19,m:1}))];
  // roll the last white coin straight into a pocket
  d.bodies[0].x=80;d.bodies[0].y=80;d.bodies[0].vx=-300;d.bodies[0].vy=-300;});
 const c=await p.locator('canvas').boundingBox();await p.mouse.move(c.x+180,c.y+200);await p.mouse.down();await p.mouse.move(c.x+181,c.y+225,{steps:3});await p.mouse.up();
 const t=await sheet();assert.match(t,/Naveed wins[\s\S]*8 points, with the Queen/);await shot('carrom-win')});
await step('leave',async()=>{await open('Carrom');await start();await btn('How to play').tap();await shot('rules-sheet');await btn('Got it').tap();await btn('Leave game').tap();await btn('Keep playing').tap();await btn('Leave game').tap();await p.locator('.sheet').getByRole('button',{name:'Leave',exact:true}).tap();await p.locator('.tiles').waitFor()});
await step('offline',async()=>{await p.goto('http://localhost:8123/games-app/');await p.waitForFunction(()=>App.offlineState==='ready');await cx.setOffline(true);await p.goto('http://localhost:8123/games-app/');await p.locator('.tile').nth(7).waitFor();const q=await cx.newPage();await q.goto('http://localhost:8123/games-app/?x=1');assert.equal(await q.locator('.tile').count(),8);await cx.setOffline(false)});
console.log(errs.length?errs:'no page errors');await b.close()})();
