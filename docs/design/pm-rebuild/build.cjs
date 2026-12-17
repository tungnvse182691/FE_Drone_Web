// Build the HTML proof from the new shell + overview. No React or network dependency.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/^\uFEFF/, '')
const shared = name => read('../pm-task-1/' + name)
const variant = name => read('../pm-unslop/' + name)
const source = shared('index.html')
const out = path.resolve(process.argv[2] || path.join(__dirname, 'dist'))
const embedded = process.argv.includes('--portable')
fs.mkdirSync(out, { recursive: true })
const styles = source.match(/<style>([\s\S]*?)<\/style>/)[1]
assert(styles.includes(shared('preview.css')), 'Update the embedded stylesheet in the reference first')
const brand = source.match(/id="brand"[^>]*><img[^>]+src="([^"]+)"/)[1]
const runtime = source.match(/<script>(const demoVideo=[\s\S]*?)<\/script>/)[1]
let media = 0
function externalMedia(data, kind, bytes) {
  const name = 'media-' + (++media) + (kind === 'video/mp4' ? '.mp4' : '.jpg')
  fs.writeFileSync(path.join(out, name), Buffer.from(bytes, 'base64'))
  return './' + name
}
function office() {
  const base = variant('office.js')
  const start = base.indexOf('function metricSummary(')
  const end = base.indexOf('function showCreate(')
  assert(start > 0 && end > start)
  return base.slice(0, start) + read('office-layout.js') + read('overview.js') + '\n' + base.slice(end)
}
function script(code) {
  return '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>'
}
const engine = runtime.indexOf('var maplibregl=')
assert(engine > 0)
if (!embedded) fs.writeFileSync(path.join(out, 'map-engine.js'), runtime.slice(engine))
const parts = [embedded ? runtime : runtime.slice(0, engine).replace(/data:(video\/mp4|image\/jpeg);base64,([\w+/=]+)/g, externalMedia)]
for (const name of ['app','inbox','geo','office','crew','repairs','flight','workbench','calendar']) {
  let code = name === 'office' ? office() : (['crew','flight'].includes(name) ? variant : shared)(name + '.js')
  code = code.replace('id="project-query"', 'id="project-query" maxlength="255"')
             .replace('id="staff-query"', 'id="staff-query" maxlength="255"')
             .replace('min="2026-12-16T08:01" value="2026-12-18T17:00"', '$' + '{pmInput.deadline()}')
  if (!embedded && name === 'app') {
    const mount = 'if(host)queueMicrotask(()=>{'
    assert(code.includes(mount))
    code = code.replace(mount, 'if(host)loadMapEngine().then(()=>{') + `
let mapEnginePromise
function loadMapEngine() {
  return mapEnginePromise ??= new Promise((resolve,reject)=>{
    const script = document.createElement('script')
    script.src='./map-engine.js'
    script.onload=resolve
    script.onerror=()=>reject(Error('Thiếu map-engine.js'))
    requestAnimationFrame(()=>setTimeout(()=>document.head.append(script),0))
  }).catch(error=>{
    mapEnginePromise=undefined
    toast(error.message)
  })
}`
    code = code.replace('if(!host.isConnected)return;', 'if(!host.isConnected || !window.maplibregl)return;')
  }
  if (!embedded && name === 'flight') {
    const marker = 'if(panel.hidden)return;'
    assert.equal(code.split(marker).length, 2)
    code = code.replace(marker, marker + `
    if(!window.maplibregl){
      loadMapEngine().then(()=>{
        if(window.maplibregl && host.isConnected && !panel.hidden)showPosition()
      })
      return
    }`)
  }
  if (!embedded && name === 'geo') {
    const marker = 'if(previewMap)return;'
    assert.equal(code.split(marker).length, 2)
    code = code.replace(marker, marker + `
     if(!window.maplibregl){
       loadMapEngine().then(()=>{
         if(window.maplibregl && form.isConnected && !previewMap)form.requestSubmit()
       })
       return
     }`)
  }
  parts.push(code)
}
parts.push(variant('validation.js'), "if(!location.hash) location.replace('#overview?project=kenh-dong');startPreview();")
let scripts
if (embedded) {
  scripts = parts.map(script).join('\n')
} else {
  const bundle = parts.join('\n;\n')
  new (require('node:vm').Script)(bundle)
  fs.writeFileSync(path.join(out, 'preview.js'), bundle)
  scripts = '<script defer src="./preview.js"></script>'
}
const html = read('shell.html').replace('{{styles}}', () => styles).replace('{{brand}}', () => brand)
  .replace('{{scripts}}', () => scripts)
const file = path.join(out, embedded ? 'PM-Portable.html' : 'PM.html')
fs.writeFileSync(file, html)
console.log(file, Buffer.byteLength(html), 'bytes,', media, 'deferred media files')
