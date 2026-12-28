// The 3D games must open with no internet, on a phone that has only seen the home screen.
const {chromium}=require('/opt/node22/lib/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const c=await b.newContext({viewport:{width:390,height:844}});const p=await c.newPage();
await p.goto('http://localhost:8123/games-app/');await p.waitForFunction(()=>App.offlineState==='ready');await c.setOffline(true);await p.reload();
for(const n of ['Bowling','Darts']){await p.locator('.tile',{hasText:n}).click();await p.getByRole('button',{name:'Start',exact:true}).click();await p.locator('.view3d canvas').waitFor({timeout:25000});console.log('offline ok',n);await p.reload()}await b.close()})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
