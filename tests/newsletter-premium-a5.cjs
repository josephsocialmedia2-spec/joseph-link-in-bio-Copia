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
 assert.equal(await page.locator('#a5Print .a6-panel').count(),4);
 assert.equal(await page.locator('#a5Print .a6-property').count(),8);
 assert.equal(await page.locator('.a5-front .a6-back').count(),1);
 assert.equal(await page.locator('.a5-front .a6-cover').count(),1);
 assert.equal(await page.locator('#topicEditor .link-editor').count(),8);
 assert.equal(await page.locator('#propertyEditor .link-editor').count(),3);
 await page.locator('#a5Print img').evaluateAll(async a=>Promise.all(a.map(x=>x.decode())));
 const edition=await page.evaluate(()=>window.CASE247_PRINT_EDITION);
 assert.match(edition.month,/^\d{4}-\d{2}$/);
 assert.equal(edition.listings.length,8);
 assert.equal(new Set(edition.listings.map(x=>x.id)).size,8);
 assert.equal(edition.pills.length,2);
 assert.equal(edition.catalogUrl,'https://lasacraimmobiliare.it');
 assert.equal(await page.locator('.a6-member').count(),2);
 assert.equal(await page.locator('.a6-member .a6-role').nth(1).textContent(),'Consulente marketing immobiliare');
 assert.equal(await page.locator('.a5-sheet').first().evaluate(e=>getComputedStyle(e).getPropertyValue('--forest').trim().toLowerCase()),'#0b4628');
 assert.equal(await page.locator('.a5-sheet').first().evaluate(e=>getComputedStyle(e).getPropertyValue('--gold').trim().toLowerCase()),'#c8962e');
 assert.equal(await page.locator('.a5-wave path[fill="#0B4628"]').count(),2);

 assert.equal(await page.locator('.a5-back .a6-grid').count(),2);
 assert.equal(await page.locator('.a6-grid').nth(0).locator('.a6-property').count(),4);
 assert.equal(await page.locator('.a6-grid').nth(1).locator('.a6-property').count(),4);
 assert.ok(await page.locator('.a6-price').evaluateAll(a=>a.every(e=>e.textContent.startsWith('€ '))));
 const qrExpected=[edition.reportUrl,edition.catalogUrl];
 fs.mkdirSync('artifacts/newsletter',{recursive:true});
 if(!edition.christianPortrait)fs.writeFileSync('artifacts/newsletter/LEGGIMI-BOZZA.txt','BOZZA TECNICA NON DEFINITIVA: manca il ritratto originale del Geom. Christian Raimondi. Non inviare in tipografia.\n');
 for(let i=0;i<2;i++){const buf=await page.locator('.a5-code').nth(i).screenshot();const p=PNG.sync.read(buf);const d=jsQR(new Uint8ClampedArray(p.data),p.width,p.height);assert.equal(d?.data,qrExpected[i]);}
 const geometry=()=>page.locator('.a5-sheet').evaluateAll(a=>a.map(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height,scroll:e.scrollHeight,children:[...e.children].map(c=>{const x=c.getBoundingClientRect();return [Math.round(x.left-r.left),Math.round(x.top-r.top),Math.round(x.width),Math.round(x.height)]})}}));
 await page.setViewportSize({width:1800,height:1100});await page.waitForFunction(()=>parseFloat(document.querySelector('#a5Print').style.getPropertyValue('--preview-scale'))===1);
 const assertBounds=async p=>{const over=await p.locator('.a5-sheet').evaluateAll(sheets=>sheets.flatMap(sheet=>{return [...sheet.querySelectorAll('h2,h3,p,strong,span,a,img,.a5-code,.a6-pill,.a6-property,.a5-action')].filter(e=>{const b=(e.closest('.a6-panel')||sheet).getBoundingClientRect();const x=e.getBoundingClientRect();return x.width>0&&(x.left<b.left-1||x.right>b.right+1||x.bottom>b.bottom+1||x.top<b.top-1)}).map(e=>e.className+': '+e.textContent.slice(0,40))}));assert.deepEqual(over,[],'Elements outside printable sheet');};
 await assertBounds(page);
 const before=await geometry();
 for(const x of before)assert.ok(x.scroll<=x.height+1,'Overflow: '+JSON.stringify(x));
 assert.ok(await page.locator('.a6-property').evaluateAll(a=>a.every(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)),'Card overflow');
 assert.ok(await page.locator('.a6-panel').evaluateAll(a=>a.every(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)),'Panel overflow');
 for(let i=0;i<2;i++)await page.locator('.a5-sheet').nth(i).screenshot({path:'artifacts/newsletter/preview-'+(i+1)+'.png'});
 await page.evaluate(()=>document.body.classList.add('delivery-letter-only'));
 await page.emulateMedia({media:'print'});
 const after=await geometry();assert.deepEqual(after,before,'Layout preview/print mismatch');await assertBounds(page);
 await page.pdf({path:'artifacts/newsletter/lettera-A5.pdf',preferCSSPageSize:true,printBackground:true});
 const info=execFileSync('pdfinfo',['artifacts/newsletter/lettera-A5.pdf'],{encoding:'utf8'});console.log(info);
 assert.match(info,/Pages:\s+2\b/);const m=info.match(/Page size:\s+([\d.]+) x ([\d.]+) pts/);assert.ok(m);assert.ok(Math.abs(+m[1]-595.28)<2&&Math.abs(+m[2]-419.53)<2);
 execFileSync('pdftoppm',['-png','-r','300','artifacts/newsletter/lettera-A5.pdf','artifacts/newsletter/print-300dpi']);
 // Bleed is derived from the validated two-page A5 PDF; no browser re-pagination.
 execFileSync('python3',['scripts/newsletter_pdf_bleed.py','artifacts/newsletter/lettera-A5.pdf','artifacts/newsletter/tipografia-216x154.pdf']);
 execFileSync('pdftoppm',['-png','-r','300','artifacts/newsletter/tipografia-216x154.pdf','artifacts/newsletter/tipografia-300dpi']);
 for(const i of [1,2]){const png=PNG.sync.read(fs.readFileSync('artifacts/newsletter/tipografia-300dpi-'+i+'.png'));assert.ok(Math.abs(png.width-216/25.4*300)<4&&Math.abs(png.height-154/25.4*300)<4,'Raster dimension');}
 await page.emulateMedia({media:'screen'});await page.evaluate(()=>document.body.classList.remove('delivery-letter-only'));await page.setViewportSize({width:980,height:850});await page.waitForFunction(()=>document.querySelector('.a5-sheet').getBoundingClientRect().right<=document.querySelector('#a5Print').getBoundingClientRect().right+1);await assertBounds(page);
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>{const a=document.querySelector('.a5-sheet').getBoundingClientRect(),b=document.querySelector('#a5Print').getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1;});await assertBounds(page);await page.screenshot({path:'artifacts/newsletter/preview-mobile.png',fullPage:true});
 const report=await browser.newPage({viewport:{width:390,height:844}});
 await report.goto('http://127.0.0.1:8765/osservatorio/'+edition.month+'/');
 for(const x of edition.listings)assert.ok(await report.locator('a[href="https://lasacraimmobiliare.it/products/'+x.slug+'"]').count()>0,'Missing report listing '+x.slug);
 assert.ok(await report.locator('a[href*="valuta-il-tuo-immobile-gratis"]').count()>0);
 assert.equal(await report.locator('a[href*="data.ecb.europa.eu"]').count(),1);
 assert.equal(await report.locator('#delivery,#fields,#topicEditor').count(),0);
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: due QR decodificati, otto immobili, quattro pannelli A6, due pagine A5 orizzontali, geometria identica.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
