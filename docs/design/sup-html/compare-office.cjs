const {chromium}=require('playwright-core'),dir=process.argv[2],fs=require('fs')
fs.mkdirSync(dir,{recursive:true})
;(async()=>{const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{for(const role of ['PM','SUP']){
const pm=role==='PM',page=await b.newPage({reducedMotion:'reduce'})
const url=require('url').pathToFileURL(dir+'/'+role+'.html').href
page.on('pageerror',e=>(process.exitCode=1,console.error(role,e.message)))
const go=async k=>{await page.goto(url+'#'+k+'?'+(pm?'project':'projectId')+'=kenh-dong',{waitUntil:'domcontentloaded'});await page.waitForTimeout(160)}
await go('overview')
const keys=await page.locator('#nav a').evaluateAll(els=>els.map(a=>a.hash.slice(1).split('?')[0]))
const data=[]
for(const w of [1280,390,768]){
await page.setViewportSize({width:w,height:w===390?844:900})
for(const k of [...keys,'profile','notifications']){
await go(k)
for(const theme of ['light','dark']){
const row=await page.evaluate(({k,theme,w})=>{
document.documentElement.dataset.theme=theme
const q=s=>document.querySelector(s), visible=s=>[...document.querySelectorAll(s)].filter(e=>e.offsetWidth)
const h=q('h1'),css=getComputedStyle(h||document.body)
return {k,w,theme,title:h?.innerText,overflow:document.documentElement.scrollWidth-innerWidth,rail:q('#sidebar').offsetWidth,head:q('#header').offsetHeight,margin:getComputedStyle(q('main')).padding,font:css.fontSize+' '+css.fontWeight+' '+css.color,bg:getComputedStyle(document.body).backgroundColor,filters:visible('main select,main input').length,actions:visible('main button').slice(0,6).map(a=>a.innerText.trim()).join('|').slice(0,95),images:visible('main img').length,lines:visible('main table').length}
},{k,w,theme})
data.push(row)
if(theme==='light'&&[1280,390].includes(w)&&['projects','overview','crew','tasks','audit','packages','proposals','defects','results','fast'].includes(k)){
await page.waitForTimeout(350);await page.screenshot({path:dir+'/'+role+'-'+k+'-'+w+'.png'})}
}
await page.evaluate(()=>document.documentElement.dataset.theme='light')
}}
if(data.some(d=>d.overflow>0||!d.title))process.exitCode=1
fs.writeFileSync(dir+'/'+role+'.json',JSON.stringify(data,null,2));console.log(role,data.length,data.filter(d=>d.overflow>0||!d.title).map(d=>[d.k,d.w,d.overflow]))
await page.close()}}finally{await b.close()}})()