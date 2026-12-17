// node check-layout.cjs [đường dẫn đến HTML độc lập]
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const entry=pathToFileURL(process.argv[2]?path.resolve(process.argv[2]):path.join(__dirname,'index.html')).href;

// Quét dữ liệu hiển thị. Ca tương tác nằm trong check-preview.cjs.
async function inspect(theme){
 document.documentElement.dataset.theme=theme;
 const issues=[],seen=new Set();
 // Thẻ và mục điều hướng có thể đổi nền, nhưng không được có vạch cam ở mép.
 const orange=value=>[...value.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)]
   .some(([,r,g,b])=>r-g>45&&g-b>10);
 const cards=['.panel','.kpi','.work-row','.project-card','.office-project-entry','.office-project-row',
   '.defect-card','.flight-leg','.flight-action','.crew-route','.policy-grid a','.policy-history a',
   '.cal-day','.inbox-priority','.case-decision','.crew-status','.policy-fast','.repair-status-panel',
   '#sidebar [aria-current]','#sidebar .selected','#flyout [aria-current]'].join(',');
 async function visit(page,project,id=''){
   const hash=url(page,project,id);
   if(seen.has(hash))return;
   seen.add(hash);
   history.replaceState(null,'',hash);
   render();
   await new Promise(done=>setTimeout(done,main.querySelector('[data-geo]')?130:16));
   const problem=description=>issues.push([hash,description]);
   if(view().page!==page||view().project.id!==project||!main.innerText.trim())problem('Sai phạm vi hoặc mất nội dung');
   const text=document.body.innerText;
   const bad=text.match(/.{0,20}(?:[·•�]|[a-zA-Z]\?[a-zA-Z]|\?\?|undefined|\bNaN\b|\[object Object\]|\b(?:[A-Z]+_)+(?:[A-Z]+)\b|DEMO-(?:PATCH|CRACK)|\b(?:POTHOLE|NORMAL|Crew)\b).{0,20}/);
   if(bad)problem(bad[0]);
   if(document.documentElement.scrollWidth>innerWidth)problem('Tràn ngang');
   for(const el of document.querySelectorAll(cards)){
     if(!el.getClientRects().length)continue;
     const css=getComputedStyle(el);
     if(orange(css.boxShadow)||['Left','Top','Right','Bottom'].some(side=>
       parseFloat(css['border'+side+'Width'])>0&&orange(css['border'+side+'Color'])))
       problem('Viền cam '+el.className);
   }
   for(const el of main.querySelectorAll('.mono,.pill,.btn,th,.nav-link')){
     if(!el.clientWidth||el.closest('[data-geo]'))continue;
     if(el.matches('thead th')&&el.clientWidth===1&&getComputedStyle(el).clipPath==='inset(50%)')continue;
     if(el.scrollWidth>el.clientWidth+2)problem('Tràn ô '+el.innerText.slice(0,50));
     if(el.matches('.mono,.pill')&&el.getBoundingClientRect().height>parseFloat(getComputedStyle(el).lineHeight)*2+12)problem('Nhãn quá hẹp '+el.innerText.slice(0,50));
   }
 }
 for(const {id} of scopes){
   for(const page of Object.keys(pages))if(page!=='case')await visit(page,id);
 }
 for(const route of ['publication/R17','publication/R18','publication/R19','case/HS-024','case/HS-017','case/HS-021','crew/CV-031','crew/CV-GS-022','crew/new','results/KQ-041','fasttrack/KQ-041','drone/BAY-021','defects/DF-015','acceptance/GS-022','packages/GS-024','publication/PA-043','policy/edit','policy/v1','alignment/KD-MAIN','ai/AI-012']){
   const [page,id]=route.split('/');
   await visit(page,'kenh-dong',id);
 }
 await visit('ai','da-103','AI-104');
 return {count:seen.size,issues};
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
   for(const width of [390,1280]){
     const page=await browser.newPage({viewport:{width,height:width===390?844:800},reducedMotion:'reduce'});
     page.on('pageerror',e=>errors.push(e.stack));
     await page.goto(entry+'#policy?project=kenh-dong');
     for(const theme of ['light','dark']){
       const {count,issues}=await page.evaluate(inspect,theme);
       console.log(width,theme,count,'lượt',issues.length,'vấn đề',issues.slice(0,12));
       errors.push(...issues);
     }
     await page.close();
   }
   assert.equal(errors.length,0,JSON.stringify(errors.slice(0,15)));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
