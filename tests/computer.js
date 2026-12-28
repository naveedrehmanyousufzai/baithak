// Every game against the computer on a phone screen. The "person" is played by the same brains, so whole games finish by themselves.
// node tests/computer.js 390x844 box,ttt   (OFFLINE=1 to cut the internet first)
const {chromium}=require('/opt/node22/lib/node_modules/playwright');const assert=require('assert');
const [W,HH]=(process.argv[2]||'390x844').split('x').map(Number),want=process.argv[3]&&process.argv[3].split(',');
const GAMES={box:['Make the Box',{'Board':'Small'}],box4:['Make the Box',{Players:'4','Board':'Small'}],ttt:['Tic Tac Toe',{Players:'2'}],ttt4:['Tic Tac Toe',{Players:'4'}],battleship:['Battleship',{}],
 ludo:['Ludo',{Players:'2',Dice:'1 dice','Pieces for each player':'2, shorter','To come out, roll':'1 or 6'}],ludo4:['Ludo',{Players:'4','Play as':'Teams of 2',Dice:'2 dice','Pieces for each player':'2, shorter','To come out, roll':'1 or 6'}],
 carrom:['Carrom',{Players:'2'}],bookcricket:['Book Cricket',{Players:'4'}],bowling:['Bowling',{Players:'2','Turns for each player':'3'}],golf:['Mini Golf',{Players:'2',Holes:'3'}],darts:['Darts',{Players:'2','Start from':'101'}],
 skeeball:['Skeeball',{Players:'2','Balls for each player':'6'}],basketball:['Basketball',{Players:'2'}],archery:['Archery',{Players:'2'}],hangman:['Hangman',{}],number:['Guess the Number',{}],npat:['Name Place',{Players:'2',Rounds:'1'}],badshah:['Badshah',{Rounds:'3'}],wordchain:['Word Chain',{Players:'2',Lives:'3','Seconds for each word':'8'}],flags:['Flags Quiz',{Players:'2','How many flags':'5'}]};
(async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const cx=await b.newContext({viewport:{width:W,height:HH},hasTouch:true,isMobile:true});
const p=await cx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message+e.stack));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.setDefaultTimeout(6000);
const url='http://localhost:8123/games-app/';await p.goto(url);await p.evaluate(()=>localStorage.setItem('baithak.names',JSON.stringify(['Naveed','Ali','Zara','Bilal'])));
if(process.env.OFFLINE){await p.waitForFunction(()=>App.offlineState==='ready');await p.reload();await p.waitForFunction(()=>navigator.serviceWorker.controller);await cx.setOffline(true)}
for(const [id,[name,opts]] of Object.entries(GAMES)){if(want&&!want.includes(id))continue;const t0=Date.now();try{
 await p.goto(url);await p.evaluate(()=>{const o=App.play.bind(App);App.play=(g,m)=>{window.M=m;return o(g,m)}});
 await p.locator('.tile',{hasText:name}).tap();const set=(l,v)=>p.getByRole('group',{name:l}).getByRole('button',{name:v,exact:true}).tap();
 await set('Play against','Computer');for(const [l,v] of Object.entries(opts))await set(l,v);if(opts.Players==='4'||id==='badshah')await p.getByRole('group',{name:'How many of you?'}).filter({visible:true}).getByRole('button',{name:'1',exact:true}).tap();
 if(!/badshah|bookcricket/.test(id))await set('Computer level',process.env.LEVEL||'Hard');await p.screenshot({path:`/home/user/shots/bot-${W}-${id}-setup.png`,fullPage:true});
 assert.equal(await p.locator('.names input').count(),1);
 // time goes faster, and the 3D is drawn rarely
 await p.evaluate(async()=>{const st=setTimeout;window.setTimeout=(f,ms)=>st(f,ms>=300?ms/5:ms);try{await Stage3D.load();Stage3D.ratio=.25;const r=Stage3D.renderer,d=r.render.bind(r);let n=0;r.shadowMap.enabled=false;r.render=(s,c)=>{c.updateMatrixWorld();if(n++%8===0)d(s,c)}}catch(e){}});
 await p.getByRole('button',{name:'Start',exact:true}).tap();
 const own=/box|ttt|battleship|ludo|carrom|bowling|skeeball|golf|darts|basketball|archery|bookcricket/.test(id);
 // the person's seat is handed to the computer after the first of the person's own turns has been seen
 if(own){await p.waitForFunction(()=>window.M&&document.querySelector('.stage').children.length&&!/Setting up/.test(document.querySelector('.stage').textContent),null,{timeout:30000});
  assert.equal(await p.locator('.stage.locked').count(),0,'person starts unlocked');assert.match(await p.locator('.chip.active').innerText(),/Naveed/);
  await p.getByRole('button',{name:'Leave game'}).tap();await p.getByRole('button',{name:'Leave',exact:true}).tap();
  await p.evaluate(id=>{const g=App.games.find(g=>g.id===id),m={...M,bots:M.bots.map(()=>true),round:1};App.play(g,m)},id.replace(/\d$/,''));}
 if(own)await p.evaluate(async()=>{if(!/view3d/.test(document.querySelector('.stage').innerHTML))await new Promise(r=>setTimeout(r,1500));const v=Stage3D.live;if(!v||!document.querySelector('.view3d'))return;const f=v.frame;v.frame=dt=>{let on;for(let i=0;i<7;i++)on=f(dt)||on;return on}});
 if(/ludo/.test(id))await p.evaluate(()=>{const d=M.debug;d.st.at.forEach(r=>{r[0]=44;r[1]=30});d.st.kills.fill(true);d.refresh()});
 if(id==='carrom')await p.evaluate(()=>{M.debug.st.left=[3,3];const s=[0,0];M.debug.bodies=M.debug.bodies.filter(b=>b.kind==='queen'||++s[+(b.kind==='dark')]<=3)});
 let shot=0,locked=0,n=0;const end=Date.now()+(+process.env.MAX||52000);
 while(Date.now()<end&&!(await p.locator('.sheet').count())){n++;
  if(await p.locator('.stage.locked').count()){locked++;if(locked===3&&!shot){shot=1;await p.screenshot({path:`/home/user/shots/bot-${W}-${id}.png`})}}
  assert.equal(await p.locator('.cover').count(),0,'no cover when alone');
  if(!own)await p.evaluate(id=>{const st=document.querySelector('.stage');if(st.classList.contains('locked')&&!document.querySelector('.still:not([hidden])'))return;const q=s=>[...st.querySelectorAll(s)],any=l=>l[Math.floor(Math.random()*l.length)],b=t=>q('button').find(x=>x.textContent.includes(t)&&!x.disabled&&!x.hidden);
   if(id==='hangman'){const k=q('.keys button:not(:disabled)');(b('Let the phone')||any(k))?.click()}
   if(id==='number'){const s=q('.go')[0];if(s){const e=q('.ends span').map(x=>+x.textContent),v=e.length?Math.round((e[0]+e[1])/2):42;[...String(v)].forEach(d=>q('.pad button').find(x=>x.textContent===d).click());s.click()}}
   if(id==='npat'){const i=q('.answer input');if(i.length){const L=q('.letter')[0].textContent;i[0].value=L+'li';i[0].dispatchEvent(new Event('input'))}(b('Done')||b('Final')||b('Next'))?.click()}
   if(id==='badshah'){const f=q('.fold')[0];if(f){f.dispatchEvent(new PointerEvent('pointerdown'));f.dispatchEvent(new PointerEvent('pointerup'))}(b('Done')||b('Next round')||any(q('button.chit')))?.click()}
   if(id==='wordchain'&&!st.classList.contains('locked')){(b('Start the clock')||(Math.random()<.35&&b('Wrong word'))||any(q('.keys button')))?.click()}
   if(id==='flags'){(any(q('.pick'))||(Math.random()<.5?b("I don't know"):q('.buzzers button')[0]))?.click()}
  },id);await p.waitForTimeout(own?120:id==='flags'||id==='wordchain'?350:80);}
 const status=await p.locator('.status').innerText();assert(await p.locator('.sheet').count(),'not finished: '+status+' '+(await p.locator('.chip-score').allInnerTexts()));assert(locked>0||/npat|hangman/.test(id),'the computer never played');
 const o=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]);
 console.log('ok',W,id,JSON.stringify((await p.locator('.sheet').innerText()).split('\n').filter(Boolean).slice(0,2)),await p.locator('.chip-score').allInnerTexts().then(x=>x.join(' ')),o[0]>0||(o[1]>0&&id!=='npat')?'OVERFLOW '+o:'',Math.round((Date.now()-t0)/1000)+'s')
}catch(e){console.log('FAIL',W,id,e.message.slice(0,400));await p.screenshot({path:`/home/user/shots/bot-${W}-${id}-FAIL.png`}).catch(()=>{})}}
console.log(errs.length?errs:'no page errors');await b.close()})();
