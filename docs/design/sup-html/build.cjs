
const fs=require('node:fs'),path=require('node:path')
const react=require('react'),{renderToStaticMarkup}=require('react-dom/server'),icons=require('lucide-react')
const read=f=>fs.readFileSync(path.resolve(__dirname,f),'utf8').replace(/^\uFEFF/,'')
const target=path.resolve(process.argv[2])
const modules=['shell','sorting','calendar','dashboard','projects','cases','field','repairs','reports','admin','widths','experience','office']
const pmStyle=read('../pm-unslop/office.js').split('const officeStyle=`<style>')[1].split('</style>')[0]
const auditStyle=read('../pm-task-1/workbench.js').match(/<style>\s*(\.audit-view[\s\S]*?)<\/style>/)[1]
// Share the PM raster source, locale, toolbar markup and camera controls.
const geo=read('../pm-task-1/geo.js')
const shared=(a,b)=>{
 const start=geo.indexOf(a),end=geo.indexOf(b,start)
 if(start<0||end<=start)throw Error('Missing PM map block '+a)
 return geo.slice(start,end)
}
const pmCal=read('../pm-task-1/calendar.js')
function calendarBlock(a,b){
 const start=pmCal.indexOf(a),end=pmCal.indexOf(b,start)
 if(start<0||end<=start)throw Error('Missing PM calendar block '+a)
 return pmCal.slice(start,end)
}
const calendarParts=[
 read('../pm-task-1/app.js').match(/function pmStt\(index\)\{[\s\S]*?\n\}/)[0],
 'const '+calendarBlock('weekdays=', 'const names='),
 calendarBlock('const iso=', 'function events('),
 calendarBlock('const time=', 'function renderCalendar('),
 calendarBlock('const style=', "registerPM(['calendar']")
].join('\n')
const pmMapStyle=shared('.map-shell > .map-box{transition:', '</style>')
const pmMap=shared('function removeGeoMap(', 'function disposeMaps(')+shared('function mapViewButtons()', 'function mapBlock(')+shared('function mapData(', 'function fitGeo(')
// SUP §5 keeps both ends open. Use PM's metric projection, joins, easing,
// cross-section and interaction functions, replacing only the end caps.
const widthParts=[
 shared('const meters=','const lengthOf='),
 shared('const prettyWidth=', ' function cap(atEnd)'),
 "const edge={type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:[left,right]}};",
 shared('edge.properties={routeId:r.id}', 'let activeMaps=[]')
].join('\n')
const widthLayers=shared("{id:'road-border'", "{id:'draft-line'")+shared("{id:'ruler'", "{id:'density'")
const heatLayer=shared("{id:'density'","\n      ]};").trim()
const scripts=["const icon=k=>symbols[k]||'';",pmMap,`const pmWidthLayers=[${widthLayers}],pmDensity=${heatLayer};`,read('../pm-rebuild/office-layout.js')],styles=[read('../pm-task-1/preview.css'),pmStyle,auditStyle,pmMapStyle,shared('.pm-geo .geo-subtitle','</style>')]
for(const key of modules){
  if(fs.existsSync(path.join(__dirname,key+'.css'))) styles.push(read(key+'.css'))
  if(key==='office')continue
  if(process.argv.includes('--partial')&&!fs.existsSync(path.join(__dirname,key+'.js')))continue
  const js=read(key+'.js').replace('/* PM_CALENDAR */',()=>calendarParts).replace('/* PM_WIDTHS */',()=>widthParts)
  try { new Function(js) } catch(error) { if(process.argv.includes('--partial')){ console.warn('Skipping',key); continue }; throw error }
  scripts.push(js)
}
const code=scripts.join('\n;\n')+'\nSUP.start();'
const svg={}
for(const [,key] of code.matchAll(/['"]([a-z]+(?:-[a-z0-9]+)*)['"]/g)){
  const name=key.replace(/(^|-)(.)/g,(_,a,b)=>b.toUpperCase())
  if(!svg[key] && icons.icons[name])svg[key]=renderToStaticMarkup(react.createElement(icons.icons[name],{size:18,strokeWidth:1.8,'aria-hidden':true}))
}
const logo=fs.readFileSync(path.join(__dirname,'../../../src/assets/brand-logo.webp')).toString('base64')
const esbuild=require('esbuild')
const dist=path.resolve(__dirname,'../../../node_modules/maplibre-gl/dist')
function bundle(file,globalName){
 return esbuild.buildSync({entryPoints:[path.join(dist,file)],bundle:true,minify:true,write:false,format:'iife',globalName,define:{'import.meta.url':'location.href'}}).outputFiles[0].text
}
const worker=bundle('maplibre-gl-worker.mjs')
const library=bundle('maplibre-gl.mjs','maplibregl')
styles.unshift(read(path.join(dist,'maplibre-gl.css')))
// The bundled worker is self-contained. Select MapLibre's classic worker for local file origins.
const maps=library+';maplibregl.setWorkerUrl(URL.createObjectURL(new Blob(['+JSON.stringify(worker)+'],{type:"text/javascript"}))+"#worker.cjs");'
const html=read('../pm-rebuild/shell.html')
  .replace('Hoàng Hải – Hệ thống bảo trì bảo hành','Giám sát · Hoàng Hải')
  .replace('quản lý dự án','Giám sát').replace('#overview?project=all','#overview')
  .replaceAll('Chỉ huy trưởng','Giám sát').replace('Hoàng Anh','Minh An').replace('>HA<','>MA<')
  .replace('{{styles}}',()=>styles.join('\n')).replace('{{brand}}','data:image/webp;base64,'+logo)
  .replace('<span class="preview-label">Dữ liệu mẫu</span>','<button class="preview-label" id="scenario" aria-label="Chọn trạng thái mẫu">Dữ liệu mẫu</button>')
  .replace('<small>Dữ liệu mẫu</small>','<button id="sg-state">Dữ liệu mẫu</button>').replace('id="toast"','id="toast" hidden')
  .replace('{{scripts}}',()=>`<script>const symbols=${JSON.stringify(svg)};
${maps.replace(/<\/script/gi,'<\\/script')}\n${code.replace(/<\/script/gi,'<\\/script')}</script>`)
fs.mkdirSync(target,{recursive:true})
fs.writeFileSync(path.join(target,'SUP.html'),html)
console.log(Buffer.byteLength(html),Object.keys(svg).length,'icons')
