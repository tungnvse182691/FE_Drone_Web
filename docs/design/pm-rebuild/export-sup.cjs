const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
const out = process.argv[2]
fs.mkdirSync(out,{recursive:true})
const dir=__dirname, read=p=>fs.readFileSync(path.resolve(dir,p),'utf8')
const names={overview:'Tổng quan',projects:'Dự án',personnel:'Nhân sự',drones:'Thiết bị Drone',inbox:'Định tuyến phản ánh',acceptance:'Bản trình và nghiệm thu',control:'Kiểm soát hệ thống'}
const pages={}
for (const id of ['overview','projects','inbox','acceptance','control']){
 let html=read('sup-'+id+'.html')
 if(id==='projects'){
 const base=read('sup-overview.html')
 const fragment=html.slice(html.indexOf('<template id="office-fixture"'))
 html=base.slice(0,base.indexOf('<main')).replace(/<nav id="nav"[^]*?<\/nav>/,'<nav id="nav">'+['projects','personnel','drones'].map(k=>'<a class="nav-link" href="?mode='+k+'">'+names[k]+'</a>').join('')+'</nav>').replace(/<label class="scope[^]*?<\/label>/,'').replace('Tổng quan giám sát','Danh mục giám sát')+
 '<main id="main"></main></div><dialog id="action"><h2></h2><div></div><form method="dialog"><button class="btn">Đóng</button></form></dialog><script>function openDialog(title,body,button){const d=document.getElementById("action");d.querySelector("h2").textContent=title;d.querySelector("div").innerHTML=body;d.onclose=()=>button.focus();d.showModal()}\n'+base.slice(base.indexOf('const theme ='),base.indexOf('const calendar =')).replace(/const scope[^]*?;/,'')+'</script>'+fragment
 }
 html=html.replaceAll('../../../public/logo.png','../../../src/assets/brand-logo.webp').replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+read(p)+'</style>').replace(/src="(\.\.\/[^"]+\.(webp|png))"/g,(_,p,ext)=>'src="data:image/'+ext+';base64,'+fs.readFileSync(path.resolve(dir,p)).toString('base64')+'"')
 const picker='<select style="flex:none;width:clamp(98px,16vw,210px);margin:0" aria-label="Màn hình Giám sát" onchange="location.search=this.value">'+Object.entries(names).map(([key,label])=>'<option value="?mode='+key+'">'+label+'</option>').join('')+'</select>'
 html=html.replace(/<header id="header">/,'$&'+picker).replace('</head>','<style>#header{height:auto;min-height:68px;flex-wrap:wrap;padding-block:8px}#header>*{max-width:100%;min-width:0}@media(max-width:767px){#header{min-height:60px;gap:6px}.preview-label{display:none}}</style></head>')
 if(!html.includes(picker)) throw Error(id)
 for(const match of html.matchAll(/<script>([^]*?)<\/script>/g))new vm.Script(match[1])
 pages[id]=html.slice(html.indexOf('<head>')+6)
}
const result='<!doctype html><html lang="vi" data-theme="light"><head><meta charset="utf-8"><script>(()=>{const pages='+JSON.stringify(pages).replaceAll('<','\\u003c')+';const mode=new URLSearchParams(location.search).get("mode")||"overview";const key=["personnel","drones"].includes(mode)?"projects":mode;document.write(Object.hasOwn(pages,key)?pages[key]:pages.overview);addEventListener("DOMContentLoaded",()=>{const picker=document.querySelector("[aria-label=\\"Màn hình Giám sát\\"]");picker.value="?mode="+mode})})()</script>'
new vm.Script(result.split('<script>')[1].split('</script>')[0])
fs.writeFileSync(path.join(out,'SUP.html'),result)
