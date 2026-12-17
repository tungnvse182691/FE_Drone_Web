const {chromium}=require('playwright-core'),dir=process.argv[2],url=require('url').pathToFileURL(dir+'/SUP.html').href
;(async()=>{
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
const page=await b.newPage({reducedMotion:'reduce'})
page.on('pageerror',e=>{console.error(e.message);process.exitCode=1})
await page.goto(url,{waitUntil:'domcontentloaded'})
const keys=await page.locator('#nav a').evaluateAll(els=>els.map(a=>a.hash.slice(1).split('?')[0]))
keys.push('profile','notifications','overview?projectId=all','projects/kenh-dong','tasks/NV101','proposals/GSC01','acceptance/GSC03','fast/KQ101','defects/L101','routing/HS101?reportId=PA101')
const dialogs={'projects':['[data-pr-create]'],'personnel':['[data-admin-action=invite]'],'drones':['[data-admin-action=register]'],'tasks':['.ux-bar>.btn','.ux-preview'],'audit':['.ux-bar>.btn'],'defects':['.ux-bar>.btn'],'reports':['.ux-bar>.btn']}
for(const theme of ['light','dark']){
await page.evaluate(t=>document.documentElement.dataset.theme=t,theme)
for(const width of [390,320,768,1280,1024]){
await page.setViewportSize({width,height:850})
for(const k of keys)for(const trigger of [null,...dialogs[k]||[]]){
const issues=await page.evaluate(({k,trigger})=>{
history.replaceState({},'','#'+k+(k.includes('?')?'':'?projectId=kenh-dong'));window.onpopstate()
if(trigger)document.querySelector('main').querySelector(trigger).click()
const root=document.querySelector(trigger?'dialog[open]':'main'),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),bad=new Set()
if(document.documentElement.scrollWidth>innerWidth)bad.add('page')
for(let node;node=walker.nextNode();){
const e=node.parentElement
if(!e.offsetWidth||e.closest('style,script,svg,option,.maplibregl-map'))continue
for(const m of node.data.matchAll(/[\p{L}\p{M}\d]+(?:[-/:.][\p{L}\p{M}\d]+)*/gu)){
const r=new Range();r.setStart(node,m.index);r.setEnd(node,m.index+m[0].length)
const rects=[...r.getClientRects()].filter(q=>q.width>0)
if(rects.length>1&&rects.at(-1).top-rects[0].top>5)bad.add(e.tagName+':'+m[0])
}
}
for(const e of root.querySelectorAll('table,.table-wrap,button,.pill,td,th,h1,h2,h3,.panel,form,.line'))if(e.clientWidth&&e.scrollWidth>e.clientWidth+3&&!e.closest('.maplibregl-map'))bad.add(e.tagName+'.'+e.className+'+'+(e.scrollWidth-e.clientWidth))
if(trigger){
 if(root.scrollWidth>root.clientWidth+2)bad.add('dialog')
 root.close()
}
return [...bad]
},{k,trigger})
if(issues.length){console.log(width,k,trigger,issues.slice(0,10).join(' '));process.exitCode=1}
if(!trigger&&theme==='light'&&width===390&&process.argv.includes('--shots')){
 if(await page.locator('.ux-map').count())await page.waitForTimeout(1400)
 await page.screenshot({path:dir+'/SUP-'+k.replace(/\W/g,'-')+'-390.png'})
}
}
console.log(theme,width,keys.length,'views',Object.values(dialogs).flat().length,'dialogs')
}
}
}finally{await b.close()}
})()