const SUP=(()=>{

const $=id=>document.getElementById(id),icon=k=>symbols[k]||symbols['circle-dot']||''
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('đ','d').trim()
const projects=['Kênh Đông','Bến Vàm','An Phú'].map((name,i)=>({id:['kenh-dong','ben-vam','an-phu'][i],code:'DA-10'+(i+1),name,route:'Tuyến '+name}))
const groups=[
 ['Dự án & tuyến','folder-kanban',[['projects','Danh mục dự án','folder'],['map','Bản đồ tuyến','map'],['alignment','Tim tuyến & phân đoạn','route'],['members','Nhân sự dự án','users']]],
 ['Xử lý hư hỏng','inbox',[['routing','Điều phối','send'],['history','Lịch sử phản ánh','history']]],
 ['Điều phối hiện trường','radio-tower',[['calendar','Lịch công việc','calendar-days'],['tasks','Nhiệm vụ đội','clipboard-list'],['defects','Kho lỗi','map-pin'],['fast','Kết quả sửa nhanh','zap'],['offline','Đồng bộ ngoại tuyến','refresh-cw']]],
 ['Sửa chữa','hard-hat',[['proposals','Duyệt kế hoạch','clipboard-check'],['acceptance','Nghiệm thu','badge-check'],['closed','Lịch sử sửa chữa','archive']]],
 ['Báo cáo & hồ sơ','chart-no-axes-combined',[['reports','Báo cáo chỉ số','chart-column'],['audit','Nhật ký hoạt động','history'],['research','Kiểm định','flask-conical'],['exports','Xuất hồ sơ','download']]],
 ['Quản trị','settings',[['personnel','Tài khoản','user-round'],['drones','Thiết bị Drone','drone'],['catalog','Danh mục lỗi','list-tree'],['retention','Lưu trữ hồ sơ','archive']]]]
groups.splice(1,0,groups.splice(2,1)[0])
const home=['overview','Tổng quan','layout-dashboard']
const entries=[home,...groups.flatMap(g=>g[2]),['notifications','Thông báo','bell'],['profile','Hồ sơ cá nhân','user-round']]
const labels=new Map(entries.map(row=>row.slice(0,2))),screens=new Map(),mobile=matchMedia('(max-width:767px)')
const company=new Set(['routing','history','personnel','drones','catalog','profile'])
const scenarios={normal:'Dữ liệu mẫu',loading:'Đang tải',empty:'Danh sách trống',denied:'Không có quyền',conflict:'Xung đột khi lưu','photo-error':'Lỗi tải ảnh','read-error':'Đã lưu, lỗi đọc lại'}
let state='normal',page,id,params,projectId='all',project,opened=0,compact=false,timeout,focusBefore
const register=(keys,render)=>keys.forEach(key=>{if(screens.has(key))throw Error(key);screens.set(key,render)})
const groupOf=k=>groups.findIndex(g=>g[2].some(row=>row[0]===k))
function url(key,record='',query={}){
 const q=new URLSearchParams(query)
 if(!q.has('projectId')&&projectId!=='all'&&!company.has(key))q.set('projectId',projectId)
 return '#'+key+(record?'/'+encodeURIComponent(record):'')+(q.size?'?'+q:'')
}
function go(key,record='',query={}){
 const dest=url(key,record,query)
 if(location.hash!==dest){
  history.replaceState({...history.state,y:scrollY,projectId},'',location.href)
  history.pushState({inside:true,projectId},'',dest)
 }
 render()
}
function back(){if(history.state?.inside)history.back();else go(page)}
function patch(changes){
 const q=new URLSearchParams(params)
 for(const [k,v] of Object.entries(changes))v==null?q.delete(k):q.set(k,v)
 const el=document.activeElement,focus=el?.id,caret=el?.selectionStart,y=scrollY
 history.replaceState(history.state,'',url(page,id,q))
 render(y,true)
 if(focus&&$(focus)){$(focus).focus({preventScroll:true});if(caret!=null)$(focus).setSelectionRange?.(caret,caret)}
}
function toast(message){
 clearTimeout(timeout);$('toast').textContent=message;$('toast').hidden=false
 timeout=setTimeout(()=>$('toast').hidden=true,3000)
}
function modal(title,html,bind){
 const d=$('dialog'),body=$('dialog-content')
 if(!d.open)focusBefore=document.activeElement
 $('dialog-title').textContent=title;body.innerHTML=html
 if(!d.open)d.showModal()
 bind?.(body,()=>d.close())
}
function tabs(rows){return `<nav class="sup-tabs" aria-label="Các mục liên quan">${rows.map(([k,title])=>`<a href="${esc(url(k))}" ${page===k?'aria-current="page"':''}>${esc(title)}</a>`).join('')}</nav>`}
function head(title,subtitle='',actions=''){
 return (id?`<nav class="sg-back" aria-label="Đường dẫn"><button class="btn" data-sg-back>${icon('arrow-left')}Quay lại</button><a href="${esc(url(page))}">${labels.get(page)}</a>${icon('chevron-right')}<span>${esc(title)}</span></nav>`:'')+
 `<div class="page-head"><div><h1>${esc(title)}</h1>${subtitle?`<p class="muted">${esc(subtitle)}</p>`:''}</div>${actions?`<div class="line">${actions}</div>`:''}</div>`
}
const chooseProject=()=>head(labels.get(page),'Chọn dự án để xem hồ sơ trong phạm vi được giao.')+`<section class="panel sg-rows">${projects.map(p=>`<a href="${esc(url(page,'',{projectId:p.id}))}">${icon('folder-open')}<strong>${esc(p.name)}</strong><small>${esc(p.code)}</small>${icon('chevron-right')}</a>`).join('')}</section>`
function closeMenus(){
 $('choices').hidden=$('flyout').hidden=true
 $('picker').setAttribute('aria-expanded','false')
 document.querySelectorAll('#nav [aria-haspopup]').forEach(b=>b.setAttribute('aria-expanded','false'))
}
function drawer(show){
 const active=mobile.matches&&show
 $('workspace').inert=active;$('sidebar').inert=mobile.matches&&!active
 document.body.classList.toggle('drawer',active);$('scrim').hidden=!active
 $('toggle').setAttribute('aria-expanded',String(mobile.matches?active:!compact))
 if(active)$('brand').focus()
}
const navLink=([key,title,glyph])=>`<a class="nav-link" aria-label="${title}" href="${esc(url(key))}" ${page===key?'aria-current="page"':''}>${icon(glyph)}<span>${title}</span></a>`
function sidebar(){
 const rail=compact&&!mobile.matches
 document.body.classList.toggle('rail',rail)
 $('brand').href=url('overview')
 $('nav').innerHTML=navLink(home)+groups.map(([title,glyph,items],i)=>`<button class="group-toggle ${groupOf(page)===i?'selected':''}" data-group="${i}" title="${title}" aria-label="${title}" aria-expanded="${!rail&&opened===i}" ${rail?'aria-haspopup="true"':''}>${icon(glyph)}<span>${title}</span>${icon('chevron-down')}</button><div class="nav-children" ${!rail&&opened===i?'':'hidden'}>${items.map(navLink).join('')}</div>`).join('')
 $('toggle').innerHTML=icon(mobile.matches?'menu':rail?'panel-left-open':'panel-left-close')
 $('toggle').setAttribute('aria-label',mobile.matches?'Mở điều hướng':rail?'Mở rộng thanh bên':'Thu gọn thanh bên')
 $('nav').querySelector('[aria-current]')?.scrollIntoView({block:'nearest'})
}
function toggle(){closeMenus();if(mobile.matches)drawer(true);else{compact=!compact;sidebar();drawer(false)}}

function search(input,box){
 input.focus()
 input.oninput=()=>{
  for(const item of box.querySelectorAll('a,button'))item.hidden=!norm(item.textContent).includes(norm(input.value))
  box.querySelector('.empty').hidden=!!box.querySelector(':is(a,button):not([hidden])')
 }
 input.onkeydown=e=>{if(['ArrowDown','Enter'].includes(e.key)){e.preventDefault();box.querySelector(':is(a,button):not([hidden])')?.[e.key==='Enter'?'click':'focus']()}}
}
function pick(){
 if(!$('choices').hidden){closeMenus();return}
 closeMenus()
 const rows=[{id:'all',name:'Tất cả dự án',code:projects.length+' dự án trong phạm vi'},...projects]
 $('choices').innerHTML=`<input id="project-query" type="search" aria-label="Tìm dự án" placeholder="Tìm tên hoặc mã dự án"><div id="project-options">${rows.map(p=>`<button data-sg-project="${esc(p.id)}" class="${projectId===p.id?'chosen':''}">${icon(p.id==='all'?'layers':'folder')}<span>${esc(p.name)}<small>${esc(p.code)}</small></span>${projectId===p.id?icon('check'):''}</button>`).join('')}<div class="empty" hidden>Không tìm thấy dự án</div></div>`
 $('choices').hidden=false;$('picker').setAttribute('aria-expanded','true')
 search($('project-query'),$('project-options'))
}
function find(){
 closeMenus()
 modal('Tìm nhanh',`<input type="search" id="command-search" aria-label="Tìm nhanh" placeholder="Tìm chức năng hoặc dự án"><div class="sg-rows" id="sg-matches">${entries.map(([key,title,glyph])=>`<a href="${esc(url(key))}">${icon(glyph)}<span>${title}</span><small>${groups[groupOf(key)]?.[0]||''}</small></a>`).join('')}${projects.map(p=>`<a href="${esc(url('projects',p.id,{projectId:p.id}))}">${icon('folder')}<span>${esc(p.name)}</span><small>${esc(p.code)}</small></a>`).join('')}<p class="empty" hidden>Không tìm thấy kết quả</p></div>`,()=>search($('command-search'),$('sg-matches')))
}
function render(y=0,quiet=false){
 const [route,query]=location.hash.slice(1).split('?')
 const [key,record]=route.split('/')
 page=key||'overview';params=new URLSearchParams(query)
 try{id=decodeURIComponent(record||'')}catch{id='?'}
 const org=company.has(page)
 projectId=org?(history.state?.projectId||'all'):(params.get('projectId')||'all')
 project=projects.find(p=>p.id===projectId)||null
 if(groupOf(page)>=0)opened=groupOf(page)
 else if(page==='overview')opened=0
 SUP.dispose?.();$('dialog').close();closeMenus();drawer(false);sidebar()
 $('picker').disabled=org
 $('picker').innerHTML=icon(org?'building-2':project?'folder-open':'layers')+`<span>${org?'Toàn công ty':esc(project?.name||'Tất cả dự án')}</span>`+(project?`<small>${esc(project.code)}</small>`:'')+(org?'':icon('chevron-down'))
 $('sg-state').textContent=$('scenario').textContent=scenarios[state]
 document.title=(labels.get(page)||'Không tìm thấy')+' · Giám sát Hoàng Hải'
 const root=document.createElement('main')
 root.id='main';root.dataset.screen=page;root.classList.toggle('sg-detail',!!id);root.tabIndex=-1;$('main').replaceWith(root)
 const ctx={root,page,id,params,projectId:org?'all':projectId,projects,project:org?null:project,state,go,back,patch,esc,icon,modal,toast,head,tabs,chooseProject}
 const issue=!screens.has(page)?'Không tìm thấy màn hình':(!org&&projectId!=='all'&&!project)||state==='denied'?'Không có quyền truy cập':state==='empty'?'Chưa có dữ liệu':state==='loading'?'Đang tải dữ liệu…':''
 if(issue){
  root.innerHTML=head(labels.get(page)||'Giám sát')+`<div class="panel empty" role="status">${issue}<p><button class="btn" id="sg-retry">Trở về dữ liệu mẫu</button></p></div>`
  $('sg-retry').onclick=()=>{state='normal';go(screens.has(page)?page:'overview','',{projectId:'all'})}
 }else {screens.get(page)(ctx); SUP.enhance(ctx)}
 if(!quiet)root.focus({preventScroll:true})
 window.scrollTo(0,y)
}
function start(){
 if(!location.hash)history.replaceState({},'','#overview?projectId=kenh-dong')
 $('find').innerHTML=icon('search')+'<span>Tìm nhanh</span><kbd>Ctrl K</kbd>'
 $('theme').innerHTML=icon('moon');$('bell').innerHTML=icon('bell')
 $('theme').onclick=()=>{
  const dark=document.documentElement.dataset.theme==='light'
  document.documentElement.dataset.theme=dark?'dark':'light'
  $('theme').innerHTML=icon(dark?'sun':'moon')
 }
 $('toggle').onclick=toggle;$('find').onclick=find;$('picker').onclick=pick
 $('sg-state').onclick=()=>$('scenario').click()
 $('scenario').onclick=()=>modal('Trạng thái bản mẫu',`<div class="sg-rows">${Object.entries(scenarios).map(([k,v])=>`<button data-state="${k}">${v}${state===k?icon('check'):''}</button>`).join('')}</div>`,body=>body.onclick=e=>{
  const b=e.target.closest('[data-state]');if(b){state=b.dataset.state;render()}
 })
 $('scrim').onclick=()=>{drawer(false);$('toggle').focus()}
 const close=document.querySelector('[data-close-modal]')
 close.innerHTML=icon('x');close.onclick=()=>$('dialog').close()
 $('dialog').onclose=()=>{if(!$('dialog').open&&focusBefore?.isConnected)focusBefore.focus({preventScroll:true})}
 $('nav').onclick=e=>{
  const b=e.target.closest('[data-group]');if(!b)return
  const i=Number(b.dataset.group)
  if(compact&&!mobile.matches){
   const active=b.getAttribute('aria-expanded')==='true'
   closeMenus();if(active)return
   const f=$('flyout')
   f.innerHTML=`<h3>${groups[i][0]}</h3>`+groups[i][2].map(navLink).join('')
   f.hidden=false;f.style.top=Math.max(8,Math.min(b.getBoundingClientRect().top,innerHeight-f.offsetHeight-10))+'px'
   b.setAttribute('aria-expanded','true');f.querySelector('a').focus()
  }else{opened=opened===i?-1:i;sidebar();$('nav').querySelector(`[data-group="${i}"]`).focus()}
 }
 document.addEventListener('click',e=>{
  if(!e.target.closest('.scope,#flyout,[data-group]'))closeMenus()
  if(e.defaultPrevented)return
  const el=e.target.closest('a[href^="#"],[data-jump],[data-sg-project],[data-sg-back]')
  if(!el||e.ctrlKey||e.metaKey||e.shiftKey)return
  const d=el.dataset
  if(d.sgProject)return go(page,'',{...(page==='calendar'?Object.fromEntries(params):{}),projectId:d.sgProject})
  if(d.jump)return go(d.jump)
  if('sgBack' in d)return back()
  const [path,query]=el.hash.slice(1).split('?'),[key,record]=path.split('/')
  if(!labels.has(key))return
  e.preventDefault();go(key,decodeURIComponent(record||''),new URLSearchParams(query))
 })
 document.addEventListener('keydown',e=>{
  if($('dialog').open)return
  if(e.key==='Escape'){
   if(!$('scrim').hidden)$('scrim').click()
   if(!$('choices').hidden)$('picker').focus()
   if(!$('flyout').hidden)$('nav').querySelector('[aria-expanded=true]')?.focus()
   closeMenus()
  }
  if((e.ctrlKey||e.metaKey)&&['b','k'].includes(e.key.toLowerCase())){
   e.preventDefault();if(e.key.toLowerCase()==='b')toggle();else find()
  }
 })
 mobile.onchange=()=>{closeMenus();drawer(false);sidebar()}
 window.onpopstate=()=>render(history.state?.y||0)
 history.scrollRestoration='manual'
 render()
}
function workList(label,filters,rows,empty){
 const columns=(values)=>values.map(v=>'<div>'+v+'</div>').join('')
 return `<section class="panel sg-list"><div class="sg-list-head"><h2>${rows.length} ${label}</h2>${filters}</div>
 ${rows.length?`<div class="sg-list-row office-column-label">${columns(['STT',label[0].toUpperCase()+label.slice(1),'Dự án và tuyến','Trạng thái',''])}</div>
 ${rows.map(({code,photo,title,scope,info,badge,open},i)=>`<article class="sg-list-row ux-task">${columns([String(i+1).padStart(2,'0'),`<div class="sg-object">${photo}<span><strong class="mono">${code}</strong>${title}</span></div>`,`<b>${scope}</b><small>${info}</small>`,badge,open])}</article>`).join('')}`:`<p class="empty">${empty}</p>`}</section>`
}
return {register,start,workList}

})();
