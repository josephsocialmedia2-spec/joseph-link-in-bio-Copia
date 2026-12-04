/* Actual Chromium smoke test. All school data are synthetic and local. */
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=__dirname,types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.py':'text/plain','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');let f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)&&f!==root){res.writeHead(403);return res.end()}if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});
const fixture={version:1,current:'test-ui',projects:[{id:'test-ui',name:'Sistemi lineari — TEST',subject:'Matematica',source:'Un sistema lineare è un insieme di equazioni lineari.',filename:'test.txt',exercises:'',index:'',goal:'Spiegare il sistema lineare',days:'5',minutes:'100',idea:'',solution:'',vision:'',schema:'Sistema lineare\n  Equazioni',approved:false,cards:[],active:0,step:0,filter:'Tutti',quiz:null,cornell:{question:'Che cosa è un sistema lineare?',answer:'Un insieme di equazioni lineari.',rows:[{cue:'Sistema',notes:'Insieme di equazioni lineari.'}],summary:'',keywords:'',confirmed:false}}],paos:Array.from({length:100},()=>({person:'',action:'',object:''}))};
(async()=>{await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.ATLANTE_CHROME?{executablePath:process.env.ATLANTE_CHROME}:{})});
try{
 for(const [w,h,touch] of [[390,844,true],[320,640,true],[711,320,true],[1280,800,false]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch,serviceWorkers:'block'});await ctx.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());await ctx.addInitScript(data=>{if(!localStorage.getItem('atlante.ocme.v1'))localStorage.setItem('atlante.ocme.v1',JSON.stringify(data));localStorage.setItem('atlante.visual.open.v1','0')},fixture);
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e.message)));await page.goto(origin+'/?test-ui',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.atlanteMobile,{timeout:30000});
  if(touch){
   await page.locator('#mobileHome').waitFor({state:'visible'});assert.equal(await page.locator('.ocme-square').count(),4);assert.equal(await page.locator('.ocme-shortcut').count(),3);assert.equal(await page.locator('#mobileNav').isVisible(),false);assert.equal(await page.locator('#visualPanel').isVisible(),false);
   assert.ok((await page.locator('#simpleCourse option:checked').innerText()).includes('Matematica'));assert.ok((await page.locator('#simpleTopic option:checked').innerText()).includes('Sistemi lineari'));
   await page.locator('[data-simple-phase="org"]').click();await page.locator('#ocmeBank').waitFor({state:'visible'});
   await page.locator('[data-simple-tool="c"]').click();await page.locator('.cornell-card').waitFor({state:'visible'});
   await page.locator('details[data-mobile-fold="rows"] summary').click();await page.locator('[data-ocme-row="0:cue"]').waitFor({state:'visible'});
   const widths=await page.locator('.cornell-pair').first().evaluate(el=>({columns:getComputedStyle(el).gridTemplateColumns.split(' ').length,width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
   assert.equal(widths.columns,1);assert.ok(widths.scroll<=widths.width+2,JSON.stringify(widths));
   await page.locator('[data-ocme-row="0:cue"]').fill('Sistema — modifica test');await page.locator('[data-ocme-row="0:cue"]').blur();
   await page.locator('[data-simple-tool="cascade"]').click();await page.locator('#schema').waitFor({state:'visible'});
   assert.equal(await page.locator('[data-simple-phase="m"]').getAttribute('aria-disabled'),'true');
   await page.locator('[data-simple-phase="org"]').click();await page.locator('#ocmeBank').waitFor({state:'visible'});await page.locator('[data-simple-phase="c"]').click();await page.locator('.cornell-card').waitFor({state:'visible'});
   assert.equal(await page.locator('[data-ocme-row="0:cue"]').inputValue(),'Sistema — modifica test');
  }else{
   assert.equal(await page.locator('#mobileNav').isVisible(),false);await page.locator('#steps [data-step="2"]').click();await page.locator('.cornell-card').waitFor({state:'visible'});
   assert.equal(await page.locator('.cornell-pair').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  }
  assert.deepEqual(errors,[]);await page.screenshot({path:path.join(process.env.RUNNER_TEMP||'/tmp','atlante-'+w+'x'+h+'.png'),fullPage:true});await ctx.close();console.log('PASS actual browser '+w+'x'+h);
 }
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
