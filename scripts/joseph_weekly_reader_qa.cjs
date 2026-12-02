#!/usr/bin/env node
/* Read-only browser QA for the actual published issue and future approval gate. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const ROOT='http://127.0.0.1:8765';
const PATH='/gestione/rivista/';
const DATE='2026-12-07';
const fixture={status:'approved',issue_date:DATE,approved_issue:'QA-ONLY',
qr_target:'https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/gestione/rivista/sfoglia/',
magazine:'Real-Estate-Weekly-'+DATE+'.pdf',double_pages:'Real-Estate-Weekly-Doppie-Pagine-'+DATE+'.pdf',seller_letter:'Seller-Letter-'+DATE+'.pdf',
previews:Array.from({length:8},(_,i)=>'previews/'+DATE+'/pagina-'+String(i+1).padStart(2,'0')+'.jpg')};
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.JOSEPH_CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
try {
const page=await browser.newPage({viewport:{width:390,height:844}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/gestione/rivista/edizioni/auto/latest.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({...fixture,status:'demonstration'})}));
await page.goto(ROOT+PATH,{waitUntil:'networkidle'});
await page.locator('#book img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
assert.match(await page.locator('#download').getAttribute('href'),/N02_30_Novembre_2026_FOTO_ARTICOLI\.pdf$/);
assert.equal(await page.locator('#thumbs button').count(),8);
assert.equal(await page.locator('#prev').isDisabled(),true);
assert.equal(await page.locator('#book img').count(),1);
assert.equal(await page.locator('#letter').isVisible(),false);
const pdf=await page.request.get(ROOT+PATH+'edizioni/latest.pdf');
assert.equal(pdf.status(),200);assert.equal((await pdf.body()).subarray(0,5).toString(),'%PDF-');
for(let i=0;i<4;i++){await page.locator('#next').click();await page.locator('#book img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));}
assert.equal(await page.locator('#counter').textContent(),'Pagina 8 / 8');
assert.equal(await page.locator('#next').isDisabled(),true);
assert.match(await page.locator('#book img').getAttribute('src'),/pagina-08\.jpg$/);
await page.locator('#thumbs button').first().click();assert.equal(await page.locator('#counter').textContent(),'Pagina 1 / 8');
console.log('PASS: finished N02, actual PDF, eight page thumbnails, cover and back cover, no drafts.');
await page.unrouteAll({behavior:'wait'});
await page.route('**/gestione/rivista/edizioni/auto/latest.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({...fixture,qr_target:'https://example.com/wrong/'})}));
await page.reload({waitUntil:'networkidle'});assert.match(await page.locator('#download').getAttribute('href'),/N02_30_Novembre_2026_FOTO_ARTICOLI\.pdf$/);
console.log('PASS: future issue with incorrect QR is not displayed.');
await page.unrouteAll({behavior:'wait'});
await page.route('**/gestione/rivista/edizioni/auto/latest.json*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(fixture)}));
await page.route('**/gestione/rivista/edizioni/auto/previews/2026-12-07/*.jpg',r=>r.fulfill({status:200,contentType:'image/jpeg',path:'gestione/rivista/edizioni/previews/2026-11-30-foto/'+new URL(r.request().url()).pathname.split('/').pop()}));
await page.reload({waitUntil:'networkidle'});
assert.match(await page.locator('#download').getAttribute('href'),/Real-Estate-Weekly-2026-12-07\.pdf$/);
assert.equal(await page.locator('#letter').isVisible(),true);assert.equal(await page.locator('#spreads').isVisible(),true);
console.log('PASS: approved future issue uses its own PDF and related documents.');
await page.unrouteAll({behavior:'wait'});
await page.goto(ROOT+PATH+'sfoglia/?source=qa',{waitUntil:'load'});await page.waitForURL(/\/gestione\/rivista\/\?source=qa/);
assert.deepEqual(errors,[]);
console.log('PASS: existing flipbook link resolves to a single final reader.');
}finally{await browser.close()}
})().catch(err=>{console.error(err.stack||err);process.exitCode=1});
