import assert from 'node:assert/strict';import fs from 'node:fs';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);const{chromium}=require('/Users/tochukwunkwocha/projects/myfaya/node_modules/playwright');
const fixtures=JSON.parse(fs.readFileSync('/private/tmp/sma-admin-access/fixtures.json','utf8')),origin='http://localhost:3061';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});const out='/private/tmp/sma-admin-access/screens';fs.mkdirSync(out,{recursive:true});
function cookie(raw){const i=raw.indexOf('=');return {name:raw.slice(0,i),value:raw.slice(i+1),domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'};}
try {
 for(const theme of ['light','dark'])for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:1000}});await context.addCookies([cookie(fixtures.owner.cookie)]);await context.addInitScript(t=>localStorage.setItem('smahope:appearance:v1',t),theme);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/admin/access',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Administrator accounts',exact:true}).waitFor();await page.getByRole('button',{name:'Add administrator',exact:true}).click();await page.getByRole('heading',{name:'Create administrator',exact:true}).waitFor();
  await page.getByRole('checkbox',{name:'Clinician learning'}).check();await page.getByRole('textbox',{name:'Name',exact:true}).fill('Course reviewer');await page.getByRole('textbox',{name:'Email address',exact:true}).fill('not-sent@example.test');
  assert.equal(await page.getByRole('checkbox',{name:'Clinician learning'}).isChecked(),true);
  const width=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,view:innerWidth}));assert(width.doc<=width.view,JSON.stringify(width));
  const check=await page.getByRole('checkbox',{name:'Clinician learning'}).evaluate(e=>({radius:getComputedStyle(e).borderRadius,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}));assert.equal(check.radius,'0px');assert.equal(check.w,check.h);
  await page.screenshot({path:out+`/administrators-${theme}-${mobile?'mobile':'desktop'}.png`,fullPage:true});assert.deepEqual(errors,[]);await context.close();console.log('PASS '+theme+' '+(mobile?'mobile':'desktop')+' form, checkboxes, overflow and page errors');
 }
 const context=await browser.newContext({viewport:{width:1440,height:1000}});await context.addCookies([cookie(fixtures.scoped.cookie)]);const page=await context.newPage();
 await page.goto(origin+'/admin',{waitUntil:'domcontentloaded'});await page.waitForURL('**/admin/learning/clinicians');await page.getByRole('heading',{name:'Clinician learning',exact:true}).waitFor();
 const nav=page.getByRole('navigation',{name:'Admin navigation'});assert.deepEqual(await nav.locator('a').allTextContents(),['Clinician learning']);assert.equal(await page.getByRole('link',{name:'Family-course reporting',exact:true}).count(),0);
 await page.screenshot({path:out+'/scoped-clinician-learning.png',fullPage:true});
 await page.goto(origin+'/admin/access',{waitUntil:'domcontentloaded'});await page.waitForURL('**/admin/learning/clinicians');assert.equal(await page.getByRole('heading',{name:'Administrator accounts',exact:true}).count(),0);
 await page.goto(origin+'/admin/diagnostics',{waitUntil:'domcontentloaded'});await page.waitForURL('**/admin/learning/clinicians');
 await page.getByRole('link',{name:'Preview all 25 lessons'}).click();await page.waitForURL('**/admin/learning/clinicians/preview');await page.getByText('Choose a module',{exact:true}).waitFor();
 console.log('PASS scoped landing, minimal navigation, forbidden client/server redirects and course preview');await context.close();
}finally{await browser.close();}
