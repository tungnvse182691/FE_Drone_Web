const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
const browser=await chromium.launch({channel:'chrome'});try{
const p=await browser.newPage({reducedMotion:'reduce'});p.setDefaultTimeout(6000);
const errors=[];p.on('pageerror',err=>errors.push(err.message));
await p.route(/^https?:/,r=>r.abort());
const file=path.resolve(process.argv[2]);
await p.goto(pathToFileURL(file).href+'#personnel?project=kenh-dong',{waitUntil:'domcontentloaded'});
const go=async(k,id='')=>{await p.evaluate(([k,id])=>{history.replaceState(null,'',url(k,'kenh-dong',id));render();scrollTo(0,0)},[k,id]);await p.waitForTimeout(180)};
assert.equal(await p.locator('#staff-query').getAttribute('maxlength'),'255');
for(const width of [1280,1536,390]){
 await p.setViewportSize({width,height:width===390?844:800});
 for(const theme of ['light','dark']){
 await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);await go('overview');
 const m=await p.locator('.office-metrics a').evaluateAll(links=>links.map(a=>{const s=a.querySelector('strong'),t=s.nextElementSibling;return [a.scrollWidth-a.clientWidth,parseFloat(getComputedStyle(t).fontSize),Math.abs(s.getBoundingClientRect().y+s.offsetHeight/2-t.getBoundingClientRect().y-t.offsetHeight/2)]}));
 console.log(width,theme,m);assert(m.length===4&&m.every(([over,size,y])=>over<=1&&size>=15&&y<2));
 if(process.argv[3])await p.locator('.office-metrics').screenshot({path:path.join(process.argv[3],'KPI-'+width+'-'+theme+'.png'),timeout:5000});
 }}
await go('packages','GS-023');await p.click('[data-repair-cmd=dispatch]');const f=p.locator('[data-repair-form=dispatch]');await f.locator('select').selectOption({index:1});const due=f.locator('[name=due]');
assert(await due.evaluate(el=>new Date(el.value)>new Date()));await due.fill('2026-12-16T08:02');assert(await due.evaluate(el=>!el.checkValidity()));await due.evaluate(el=>el.removeAttribute('min'));await f.locator('[type=submit]').click();assert(await due.evaluate(el=>el.validity.customError));await due.fill('2031-01-01T12:00');assert(await due.evaluate(el=>el.checkValidity()));await f.locator('[type=submit]').click();await f.waitFor({state:'hidden'});
await go('results','KQ-041');await p.click('[data-crew-do=accept]');const reason=p.locator('[data-crew-form=accept] textarea');
for(const text of ['   ','x'.repeat(2001)]){await reason.fill(text);await p.click('[data-crew-form=accept] [type=submit]');assert(await reason.evaluate(el=>el.validity.customError))}
await reason.fill('x'.repeat(2000));await p.click('[data-crew-form=accept] [type=submit]');assert.deepEqual(await p.evaluate(()=>crewPreview.results.map(r=>r.state)),['ACCEPTED','PENDING_PM']);
await go('policy','edit');
const policy=p.locator('[data-crew-form=save]');
const save=policy.locator('[type=submit]');
for(const [name,value] of [['n0','-1'],['n0','0'],['n0','1e4'],['n0','9'.repeat(29)],['n5','0,0000000001']]){
 const field=policy.locator('[name='+name+']');await field.fill(value);await save.click();assert(await policy.locator('[data-crew-error]').isVisible());await field.fill(name==='n5'?'0,000000001':'2,45');
}
const length=policy.locator('[name=n2]');await length.fill('2147483648');assert(await length.evaluate(el=>el.validity.rangeOverflow));await length.fill('500');await save.click();await policy.waitFor({state:'hidden'});
assert((await p.locator('main').innerText()).includes('0,000000001'));
assert((await p.locator('main').innerText()).includes('2,45'));
const cases=await p.evaluate(()=>{
 const results=[];
 for(const [attr,name,cap] of [['data-crew-form="extend"','reason',500],['data-flight-form="CONFIRM"','reason',1000],['id="request-form"','reason',1000],['id="conclude-form"','reason',1000],['data-repair-editor="new"','method',2000]]){
 const root=document.createElement('div');root.innerHTML='<form '+attr+'>'+(name==='method'?'<input name="method">':'<textarea name="reason"></textarea>')+'</form>';document.body.append(root);
 const form=root.firstChild,field=form.firstChild;form.onsubmit=e=>{e.preventDefault();e.stopPropagation()};
 for(const n of [cap+1,cap]){field.value='a'.repeat(n);field.dispatchEvent(new Event('input',{bubbles:true}));form.requestSubmit();results.push(field.validity.customError===(n>cap))}
 root.remove();
 }
 return results;
});
assert(cases.every(Boolean));assert.deepEqual(errors,[]);console.log('PASS');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});