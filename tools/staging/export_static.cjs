#!/usr/bin/env node
'use strict';
// Narrow static preview for Command Center only. Never copy the full repository.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, '.staging-preview');
const source = path.join(root,'gestione/ztd/command-center/index.html');
const original = fs.readFileSync(source, 'utf8');
function replaceRequired(value, search, replacement) {
  if (!value.includes(search)) throw new Error('Preview contract changed: '+search);
  return value.replace(search,replacement);
}
let page=replaceRequired(original,'inspect(localStorage.getItem(key),kind)','inspect(null,kind)');
page=replaceRequired(page,'<main>','<main><p role="status" style="border:2px solid #ffe1a1;padding:12px">ANTEPRIMA DI COLLAUDO · metriche sintetiche, archivi locali non letti, collegamenti operativi disabilitati.</p>');
page=replaceRequired(page,'</head>', '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'self\'; base-uri \'none\'; form-action \'none\'; object-src \'none\'"></head>');
page=page.replace(/href="\.\.\/[^"]*"/g,'href="#preview" aria-disabled="true"');
if (/localStorage\.(?:getItem|setItem)|https?:\/\//i.test(page)) throw new Error('Unexpected storage or network reference');
const prefix='joseph-link-in-bio-Copia/gestione/ztd';
const paths={
 'index.html':'<!doctype html><html lang="it"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>ZTD collaudo</title><h1>ZTD collaudo sintetico</h1><p><a href="/'+prefix+'/command-center/">Apri anteprima Command Center</a></p></html>',
 [prefix+'/command-center/index.html']:page,
 [prefix+'/social-growth/metrics.json']:JSON.stringify({checked_at:new Date().toISOString(),rows:[{id:'TEST-1',followers:0,status:'VERIFIED'},{id:'TEST-2',followers:3,status:'VERIFIED'},{id:'TEST-3',followers:null,status:'UNKNOWN'}]})
};
fs.rmSync(output,{recursive:true,force:true});
for(const [rel,contents] of Object.entries(paths)){
 const dest=path.join(output,rel);
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 fs.writeFileSync(dest,contents);
}
console.log('ZTD preview: '+Object.keys(paths).length+' explicitly allowed files; no production data.');
