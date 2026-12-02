'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PNG}=require('pngjs');
const jsQR=require('jsqr');
const {execFileSync}=require('node:child_process');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1450,height:1000},deviceScaleFactor:3});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://raw.githubusercontent.com/josephsocialmedia2-spec/immobili-in-zona/**',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({schema:1,center:'Avigliana',radius_km:20,rows:[],status:'QA fixture'})}));
 await page.goto('http://127.0.0.1:8765/gestione/newsletter/',{waitUntil:'load'});
 await page.locator('.a5-back').waitFor();
 assert.equal(await page.locator('#a5Print .a5-sheet').count(),2);
 assert.equal(await page.locator('#a5Print .a5-code').count(),2);
 assert.equal(await page.locator('#topicEditor .link-editor').count(),8);
 assert.equal(await page.locator('#propertyEditor .link-editor').count(),3);
 await page.locator('#a5Print img').evaluateAll(async a=>Promise.all(a.map(x=>x.decode())));
 const qrExpected=['https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/osservatorio/2026-12/','https://wa.me/393713708294'];
 fs.mkdirSync('artifacts/newsletter',{recursive:true});
 for(let i=0;i<2;i++){const buf=await page.locator('.a5-code').nth(i).screenshot();const p=PNG.sync.read(buf);const d=jsQR(new Uint8ClampedArray(p.data),p.width,p.height);assert.equal(d?.data,qrExpected[i]);}
 const geometry=()=>page.locator('.a5-sheet').evaluateAll(a=>a.map(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height,scroll:e.scrollHeight,children:[...e.children].map(c=>{const x=c.getBoundingClientRect();return [Math.round(x.left-r.left),Math.round(x.top-r.top),Math.round(x.width),Math.round(x.height)]})}}));
 await page.waitForFunction(()=>parseFloat(document.querySelector('#a5Print').style.getPropertyValue('--preview-scale'))===1);
 const assertBounds=async p=>{const over=await p.locator('.a5-sheet').evaluateAll(sheets=>sheets.flatMap(sheet=>{const b=sheet.getBoundingClientRect();return [...sheet.querySelectorAll('h2,h3,p,strong,span,a,img,.a5-code,.a5-pill,.a5-property,.a5-action')].filter(e=>{const x=e.getBoundingClientRect();return x.width>0&&(x.left<b.left-1||x.right>b.right+1||x.bottom>b.bottom+1||x.top<b.top-1)}).map(e=>e.className+': '+e.textContent.slice(0,40))}));assert.deepEqual(over,[],'Elements outside printable sheet');};
 await assertBounds(page);
 const before=await geometry();
 for(const x of before)assert.ok(x.scroll<=x.height+1,'Overflow: '+JSON.stringify(x));
 for(let i=0;i<2;i++)await page.locator('.a5-sheet').nth(i).screenshot({path:'artifacts/newsletter/preview-'+(i+1)+'.png'});
 await page.evaluate(()=>document.body.classList.add('delivery-letter-only'));
 await page.emulateMedia({media:'print'});
 const after=await geometry();assert.deepEqual(after,before,'Layout preview/print mismatch');await assertBounds(page);
 await page.pdf({path:'artifacts/newsletter/lettera-A5.pdf',preferCSSPageSize:true,printBackground:true});
 const info=execFileSync('pdfinfo',['artifacts/newsletter/lettera-A5.pdf'],{encoding:'utf8'});console.log(info);
 assert.match(info,/Pages:\s+2\b/);const m=info.match(/Page size:\s+([\d.]+) x ([\d.]+) pts/);assert.ok(m);assert.ok(Math.abs(+m[1]-419.53)<2&&Math.abs(+m[2]-595.28)<2);
 execFileSync('pdftoppm',['-png','-r','150','artifacts/newsletter/lettera-A5.pdf','artifacts/newsletter/print']);
 await page.emulateMedia({media:'screen'});await page.evaluate(()=>document.body.classList.remove('delivery-letter-only'));await page.setViewportSize({width:980,height:850});await page.waitForFunction(()=>document.querySelector('.a5-sheet').getBoundingClientRect().right<=document.querySelector('#a5Print').getBoundingClientRect().right+1);await assertBounds(page);
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>{const a=document.querySelector('.a5-sheet').getBoundingClientRect(),b=document.querySelector('#a5Print').getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1;});await assertBounds(page);await page.screenshot({path:'artifacts/newsletter/preview-mobile.png',fullPage:true});
 const report=await browser.newPage({viewport:{width:390,height:844}});
 await report.goto('http://127.0.0.1:8765/osservatorio/2026-12/');
 assert.equal(await report.locator('a[href*="lasacraimmobiliare.it/products/"]').count(),5);
 assert.equal(await report.locator('a[href*="data.ecb.europa.eu"]').count(),1);
 assert.equal(await report.locator('#delivery,#fields,#topicEditor').count(),0);
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: due QR decodificati, 14 link originari, A5 due pagine, geometria identica, fotografie decodificate.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
