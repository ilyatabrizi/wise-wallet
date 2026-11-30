const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const crypto=require('node:crypto');
const [dir,driver]=process.argv.slice(2);
const {webkit,chromium}=require(driver);
const walletDir=path.join(dir,'wallet');
const dataUri='data:image/png;base64,'+fs.readFileSync(path.join(walletDir,'icon.png')).toString('base64');
const pack={format:'personal-wallet-2',artRevision:3,icon:dataUri,film:Object.fromEntries(['card','lock','explore','partners','travelHeadline'].map(k=>[k,dataUri]))};
const key=crypto.randomBytes(32),iv=crypto.randomBytes(12),aes=crypto.createCipheriv('aes-256-gcm',key,iv);
fs.writeFileSync(path.join(walletDir,'personal-layout-v3.bin'),Buffer.concat([iv,aes.update(JSON.stringify(pack)),aes.final(),aes.getAuthTag()]));
const types={'.js':'application/javascript','.css':'text/css','.html':'text/html','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
let originAvailable=true;
const srv=http.createServer((req,res)=>{
 if(!originAvailable){req.socket.destroy();return}
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.join(dir,pathname.endsWith('/')?pathname+'index.html':pathname);
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
async function test(engine,base){
 const browser=await engine.launch({args:engine===chromium?['--no-sandbox']:[]});
 try{
 const ctx=await browser.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true});
 const page=await ctx.newPage(),errors=[];
 await page.addInitScript(()=>{
  window.launchedAnimations=[];
  const nativeTimer=window.setTimeout.bind(window);window.setTimeout=(fn,ms,...args)=>nativeTimer(fn,(ms===1600||ms===6500)?60000:ms,...args);
  document.addEventListener('animationstart',e=>window.launchedAnimations.push(e.animationName));
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',async d=>{errors.push(d.message());await d.accept()});
 const url=base+'install.html#look='+key.toString('base64url');
 const click=sel=>page.locator(sel).first().click({timeout:6000});
 const view=id=>click('[data-v="'+id+'"]');
 const edit=async(selector,value)=>page.locator('#editor '+selector).fill(value);
 const save=async()=>{await click('#save');await page.locator('#sheet').waitFor({state:'hidden'})};
 const expectText=async(sel,part)=>{await page.waitForFunction(({sel,part})=>document.querySelector(sel)?.textContent.includes(part),{sel,part},{timeout:7000})};
 await page.goto(url);
 await expectText('.vbalance','130.38 EUR');
 await page.waitForFunction(()=>!document.documentElement.classList.contains('wallet-opening'));
 await page.evaluate(()=>{
  document.documentElement.classList.add('wallet-opening');
  walletMotion.launch(Promise.resolve(),true);
  const observer=new MutationObserver(()=>{
   if(!document.documentElement.classList.contains('wallet-departing'))return;
   observer.disconnect();
   const animations=document.getAnimations().filter(a=>a.effect?.target?.closest('#launch-cover')||a.effect?.target?.matches('.v-home'));
   for(const a of animations){a.pause();a.currentTime=0}
   window.sampleLaunch=async f=>{
    for(const a of animations)a.currentTime=a.effect.getComputedTiming().endTime*f;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   };
  });
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 });
 await page.waitForFunction(()=>!!window.sampleLaunch);
 for(const fraction of [0,.18,.36,.54,.72,.90]){
  await page.evaluate(f=>window.sampleLaunch(f),fraction);
  await page.screenshot({path:'/tmp/wallet-review/'+engine.name()+'-'+String(Math.round(fraction*100)).padStart(2,'0')+'.jpg',type:'jpeg',quality:78});
 }
 }finally{await browser.close()}
}
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));try{
 const base='http://127.0.0.1:'+srv.address().port+'/wallet/';
 for(const engine of [chromium,webkit])await test(engine,base);
 }finally{srv.close()}})().catch(e=>{console.error(e);process.exitCode=1});
