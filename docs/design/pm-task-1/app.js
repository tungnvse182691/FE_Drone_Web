'use strict';
// Projects handed off to the PM by the Supervisor in this preview.
const supervisorHandoffs=new Set(['kenh-dong','ben-vam','da-103','da-104','da-105','da-106','da-107','da-108','da-109','da-110']);
const projectFixtures = [
  {id:'kenh-dong',name:'Kênh Đông',code:'DA-101',route:'Tuyến Kênh Đông', length:'9,0 km',end:'31/12/2027'},
  {id:'ben-vam',name:'Bến Vàm',code:'DA-102',route:'Tuyến Bến Vàm', length:'2,3 km',end:'31/05/2027'}
];
const extraProjects=['Bình An','Cát Lái','Phú Mỹ','An Phú','Tân Thuận','Thủ Thiêm','Thanh Đa','Hiệp Bình'].map((name,i)=>({
  id:'da-'+(103+i),code:'DA-'+(103+i),name,route:'Tuyến '+name,length:'9,0 km',end:'30/09/2027'
}));
const projects=[...projectFixtures,...extraProjects].filter(p=>supervisorHandoffs.has(p.id));
const allProjects={id:'all',name:'Tất cả dự án',code:'',route:'Tất cả tuyến'};
const scopes=[allProjects,...projects];
// Fixture route IDs belong to the project's route catalogue, not its road sections.
const pmRoutes=[
  {id:'KD-MAIN',projectId:'kenh-dong',name:projectFixtures[0].route},
  {id:'KD-NE',projectId:'kenh-dong',name:'Tuyến nhánh Đông Bắc'},
  {id:'KD-1',projectId:'kenh-dong',name:'Nhánh Kênh Đông 1'},
  {id:'KD-2',projectId:'kenh-dong',name:'Nhánh Kênh Đông 2'},
  {id:'KD-3',projectId:'kenh-dong',name:'Nhánh Kênh Đông 3'},
  {id:'BV-MAIN',projectId:'ben-vam',name:projectFixtures[1].route}
];
pmRoutes.push(...extraProjects.map(p=>({id:p.code+'-MAIN',projectId:p.id,name:p.route})));
// Fixture builders also look up routes by an explicit project ID before UI scope is selected.
const routeById=id=>pmRoutes.find(route=>route.id===id);
const routesFor=projectId=>pmRoutes.filter(route=>projectId==='all'?belongs(allProjects,route.projectId):route.projectId===projectId);
const groups=[
  ['Dự án & tuyến','folder-kanban',[
    ['projects','Danh mục dự án'],['map','Bản đồ tuyến'],['alignment','Tim tuyến & phân đoạn'],['personnel','Nhân sự dự án'],['policy','Chính sách sửa nhanh']]],
  ['Điều phối hiện trường','radio-tower',[
    ['calendar','Lịch công việc'],['crew','Phân công đội'],['drone','Chuyến bay'],['offline','Đồng bộ ngoại tuyến']]],
  ['Xử lý hư hỏng','inbox',[
    ['queue','Xác minh phản ánh'],['ai','Thẩm định AI'],['results','Kết quả hiện trường'],['defects','Kho lỗi']]],
  ['Sửa chữa','hard-hat',[
    ['packages','Gói sửa chữa'],['acceptance','Nghiệm thu sửa chữa'],['publication','Công bố tiến độ']]],
  ['Báo cáo & hồ sơ','chart-no-axes-combined',[
    ['reports','Báo cáo chỉ số'],['research','Thực nghiệm AI'],['audit','Nhật ký hoạt động'],['retention','Lưu trữ hồ sơ']]]
];
const pages=Object.fromEntries([['overview','Tổng quan'],...groups.flatMap(g=>g[2]),['profile','Hồ sơ cá nhân'],['notifications','Thông báo'],['case','Chi tiết hồ sơ'],['fasttrack','Duyệt sửa nhanh']]);
const parentPage=page=>page==='case'?'queue':page==='fasttrack'?'results':page;
const pageGlyphs={
  projects:'folder',map:'map',alignment:'route',personnel:'users',policy:'sliders-horizontal',
  calendar:'calendar-days',crew:'clipboard-list',drone:'video',offline:'radio',
  queue:'message-square-text',ai:'scan-line',results:'camera',defects:'map-pin',
  packages:'wrench',acceptance:'clipboard-check',publication:'file-text',
  reports:'chart-no-axes-combined',research:'target',audit:'clock-3',retention:'files'
};
const routes=new Map();
function registerPM(names,handler){for(const name of names) routes.set(name,handler)}
function esc(str){return String(str??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))}
function pmStt(index){
  const position=index+1;
  return `<span class="pm-stt" aria-label="Số thứ tự ${position}">${String(position).padStart(2,'0')}</span>`;
}
function icon(name){return symbols[name]||symbols['circle-dot']||''}
const $=s=>document.querySelector(s);
const main=$('#main'),modal=$('#dialog'),picker=$('#picker'),choices=$('#choices'),flyout=$('#flyout');
const mobile=matchMedia('(max-width:767px)');
const sidebar=$('#sidebar');
let renderedPage,renderedProject;
let compact=false,openGroup=0,lastTrigger,toastTimer,readPhoto;
function view(){
  const [key,query]=location.hash.slice(1).split('?');
  const params=new URLSearchParams(query);
  const project=scopes.find(p=>p.id===(params.get('project')??'all'));
  return {page:Object.hasOwn(pages,key)?key:'overview',project:project||allProjects,id:params.get('id')||'',invalid:!project};
}
function url(page,projectId='all',id=''){
  const q=new URLSearchParams({project:projectId});
  if(id)q.set('id',id);
  return '#'+page+'?'+q;
}
function link(page,label,projectId,id='',cssClass='btn'){
  return `<a class="${esc(cssClass)}" href="${url(page,projectId,id)}">${label}</a>`;
}
function goTo(page,projectId,id=''){
  const hash=url(page,projectId,id);
  if(location.hash===hash) render();else location.hash=hash;
}
function scoped(p){return projects.filter(project=>p.id==='all'||project.id===p.id)}
function belongs(p,id){return supervisorHandoffs.has(id)&&(p.id==='all'||p.id===id)}
function empty(message,action=''){return `<div class="panel empty"><p>${message}</p>${action}</div>`}
function toast(message){
  clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3400);
}
function openDialog(title,html,trigger){
  if(!modal.open)lastTrigger=trigger||document.activeElement;
  $('#dialog-title').textContent=title;
  $('#dialog-content').innerHTML=html;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  modal.querySelector('[autofocus],input:not([type=hidden]),textarea,select')?.focus({preventScroll:true});
}
function closeDialog(){if(modal.open)modal.close()}
function evidence(index,label){
  const i=Number(index)%images.length;
  return `<button type="button" class="photo" data-picture="${i}" aria-label="${esc(label)}"><img loading="lazy" alt="${esc(label)}" src="${images[i]}"></button>`;
}
function showPicture(){
  const {items,pos}=readPhoto;
  const btn=items[pos],src=btn.dataset.picture;
  const body=btn.dataset.failed&&!btn.dataset.retried?'<div class="empty" role="alert"><p>Không tải được ảnh</p><button class="btn" data-photo-step="retry">Tải lại ảnh mẫu</button></div>':`<img src="${images[src]}" alt="${esc(btn.getAttribute('aria-label'))}">`;
  const film=items.map((item,i)=>`<button type="button" data-photo-index="${i}" aria-label="Ảnh ${i+1}" aria-pressed="${pos===i}">${item.dataset.failed&&!item.dataset.retried?icon('images'):`<img src="${images[item.dataset.picture]}" alt="">`}</button>`).join('');
  openDialog(btn.getAttribute('aria-label'),`<div class="viewer stack">${body}
    ${items.length>1?`<div class="photo-nav">
      <button class="btn" aria-label="Ảnh trước" data-photo-step="-1" ${pos?'':'disabled'}>${icon('chevron-left')}</button>
      <div class="photo-strip">${film}</div>
      <button class="btn" aria-label="Ảnh tiếp" data-photo-step="1" ${pos+1<items.length?'':'disabled'}>${icon('chevron-right')}</button>
    </div>`:''}</div>`,readPhoto.trigger);
}
function movePhoto(index){
  if(index<0||index>=readPhoto.items.length)return;
  const focusStep=document.activeElement?.dataset.photoStep;
  readPhoto.pos=index;
  showPicture();
  const previous=focusStep&&modal.querySelector(`[data-photo-step="${focusStep}"]:enabled`);
  (previous||modal.querySelector('[data-photo-index][aria-pressed=true]'))?.focus({preventScroll:true});
}
function updateSidebar(){
  const {page,project}=view(),current=parentPage(page);
  const rail=compact&&!mobile.matches;
  document.body.classList.toggle('rail',rail);
  const navLink=([key,label],glyph='')=>`<a class="nav-link" href="${url(key,project.id)}" aria-label="${label}" ${key===current?'aria-current="page"':''}>${glyph}<span>${label}</span></a>`;
  $('#nav').innerHTML=navLink(['overview','Tổng quan'],icon('layout-dashboard'))+groups.map(([label,glyph,items],i)=>{
    const selected=items.some(row=>row[0]===current);
    return `<button class="group-toggle ${selected?'selected':''}" data-group="${i}" title="${label}" aria-label="${label}" aria-expanded="${!rail&&openGroup===i}">${icon(glyph)}<span>${label}</span>${icon('chevron-down')}</button>
      <div class="nav-children" ${openGroup===i?'':'hidden'}>${items.map(item=>navLink(item,icon(pageGlyphs[item[0]]))).join('')}</div>`;
  }).join('');
  const here=$('#nav [aria-current=page]');
  if(here&&!rail)here.scrollIntoView({block:'nearest'});
  $('#brand').href=url('overview',project.id);
  const label=mobile.matches?'Mở điều hướng':rail?'Mở rộng thanh bên':'Thu gọn thanh bên';
  $('#toggle').setAttribute('aria-label',label);$('#toggle').title=label+' – Ctrl+B';
  $('#toggle').innerHTML=icon(mobile.matches?'menu':rail?'panel-left-open':'panel-left-close');
  $('#toggle').setAttribute('aria-expanded',String(mobile.matches?document.body.classList.contains('drawer'):!rail));
}
function drawer(show){
  const wasOpen=document.body.classList.contains('drawer');
  document.body.classList.toggle('drawer',show);
  $('#workspace').inert=show;
  sidebar.inert=mobile.matches&&!show;
  $('#toggle').setAttribute('aria-expanded',String(show));
  if(wasOpen===show)return;
  if(show){$('#brand').focus({preventScroll:true});$('#nav [aria-current=page]')?.scrollIntoView({block:'nearest'})}else $('#toggle').focus({preventScroll:true});
}
function toggleRail(){
  if(mobile.matches)return drawer(!document.body.classList.contains('drawer'));
  compact=!compact;hidePopovers();updateSidebar();
  try{localStorage.setItem('rg-pm-rail',String(compact))}catch{}
}
let pendingScope;
function hidePopovers(){
  pendingScope=null;
  choices.hidden=true;picker.setAttribute('aria-expanded','false');
  flyout.hidden=true;document.querySelectorAll('.rail .group-toggle').forEach(b=>b.setAttribute('aria-expanded','false'));
}
function requestProject(action){
  hidePopovers();
  pendingScope=action;
  projectMenu();
  choices.hidden=false;
  picker.setAttribute('aria-expanded','true');
  $('#project-query').focus({preventScroll:true});
}
function projectMenu(){
  const p=view().project;
  picker.innerHTML=icon(p.id==='all'?'layers':'folder-open')+`<span>${p.name}</span>${p.code?`<small>${p.code}</small>`:''}`+icon('chevron-down');
  picker.setAttribute('aria-label','Chọn dự án – '+p.name);
  const rows=(pendingScope?projects:scopes).map(s=>{
    const detail=s.id==='all'?`${projects.length} dự án đã được Giám sát bàn giao`:
      `<span>${s.code}</span><span>${s.length}</span><span>Bảo hành đến ${s.end.replaceAll('/','-')}</span>`;
    return `<button class="${s.id===p.id?'chosen':''}" data-scope="${s.id}">${icon(s.id==='all'?'layers':'folder')}<span>${s.name}<small>${detail}</small></span>${s.id===p.id?icon('check'):''}</button>`;
  });
  choices.innerHTML=`<input type="search" placeholder="${pendingScope?'Chọn dự án để tiếp tục':'Tìm tên hoặc mã dự án'}" aria-label="Tìm dự án" id="project-query">
    <div id="project-options">${rows.join('')}<div class="empty" id="no-project" hidden>Không tìm thấy dự án</div></div>`;
}
const simplified=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d').trim();
choices.oninput=e=>{
  $('#project-options').scrollTop=0;
  for(const button of choices.querySelectorAll('[data-scope]'))button.hidden=!simplified(button.textContent).includes(simplified(e.target.value));
  $('#no-project').hidden=!!choices.querySelector('[data-scope]:not([hidden])');
};
function chooseScope(id){
  if(!scopes.some(scope=>scope.id===id))return;
  const {project,page}=view();
  const action=pendingScope;
  hidePopovers();picker.focus();
  if(action){
    if(action.resume)window.addEventListener('hashchange',()=>{
      if(view().page===page&&view().project.id===id)main.querySelector(action.resume)?.click();
    },{once:true});
    return goTo(page,id,action.id);
  }
  if(project.id===id)return;
  goTo(page==='case'?'queue':page,id);
}
// Search only records available to this preview in the selected project.
function recordCommands(project){
  const rows=scoped(project).map(p=>['projects',p.code+' – '+p.name,pageGlyphs.projects,p.name,'',url('projects',p.id,p.id)]);
  function add(pid,key,id,title,keywords=''){
    if(!belongs(project,pid))return;
    const pr=projects.find(p=>p.id===pid);
    if(pr)rows.push([key,id+' – '+title,pageGlyphs[parentPage(key)],pr.name,keywords,url(key,pid,id)]);
  }
  crewPreview.tasks.forEach(t=>add(t.project,'crew',t.id,crewPreview.taskName(t),routeById(t.routeId)?.name));
  crewPreview.results.forEach(r=>add(r.project,r.fast?'fasttrack':'results',r.id,r.fast?'Sửa nhanh':'Kết quả hiện trường',r.defect));
  pmFlights.forEach(m=>add(m.project,'drone',m.id,'Chuyến bay',m.operator));
  inbox.forEach(c=>add(c.pid,'case',c.id,c.title,c.reports.map(r=>r.id).join(' ')));
  defects.forEach(d=>add(d.projectId,'defects',d.id,d.title));
  window.dispatchEvent(new CustomEvent('pm-search-records',{detail:add}));
  return rows;
}
function commands(){
  const {project,invalid}=view();
  const aliases={crew:'crew hien truong',acceptance:'normal',drone:'drone',reports:'kpi',alignment:'lap tim tuyen do rong phan doan duong',results:'nghiem thu anh truoc sau',policy:'chinh sach sua nhanh fast track fasttrack',fasttrack:'sua nhanh fast track fasttrack ket qua',ai:'clip anh drone video',map:'mat do heatmap',audit:'lich su timeline'};
  const entries=[['overview','Tổng quan','layout-dashboard','Điều hành'],...groups.flatMap(([group,glyph,rows])=>rows.map(([key,name])=>[key,name,glyph,group])),['fasttrack',pages.fasttrack,'zap',pages.results],['profile','Hồ sơ cá nhân','user','Tài khoản'],['notifications','Thông báo','bell','Tài khoản']];
  const records=invalid?[]:recordCommands(project);
  openDialog('Tìm nhanh',`<div class="command-box">${icon('search')}<input autofocus type="search" id="command-search" placeholder="Tên chức năng hoặc mã công việc" aria-label="Tìm nhanh" role="combobox" aria-expanded="true" aria-controls="command-rows" autocomplete="off"></div><div class="command-list" id="command-rows" role="listbox" aria-label="Kết quả"></div><div class="command-foot between"><span id="found" role="status"></span><span>↑ ↓ Chọn &nbsp; Enter Mở &nbsp; Esc Đóng</span></div>`,$('#find'));
  const input=$('#command-search'),list=$('#command-rows');
  let pos=0;
  function select(index){
    const rows=list.querySelectorAll('a');
    if(!rows.length){input.removeAttribute('aria-activedescendant');return}
    pos=(index+rows.length)%rows.length;
    for(const a of rows)a.setAttribute('aria-selected',String(a===rows[pos]));
    input.setAttribute('aria-activedescendant',rows[pos].id);
    rows[pos].scrollIntoView({block:'nearest'});
  }
  function filter(){
    const normalized=s=>simplified(s).replaceAll('-','');
    const words=normalized(input.value).split(/\s+/);
    const found=(words[0]?[...entries,...records]:entries).filter(([key,name,,group,keywords,dest])=>{
      const text=normalized([name,group,dest?keywords:aliases[key]].join(' '));
      return words.every(w=>text.includes(w));
    });
    const starts=row=>Number(normalized(row[1]).startsWith(words.join(' ')));
    found.sort((a,b)=>starts(b)-starts(a));
    list.innerHTML=found.map(([key,name,glyph,group,,dest],i)=>`<a href="${dest||url(key,project.id)}" role="option" id="cmd-${i}">${icon(pageGlyphs[parentPage(key)]||glyph)}<span>${esc(name)}</span><small>${esc(group)}</small>${icon('arrow-up-right')}</a>`).join('')||empty('Không tìm thấy kết quả trong phạm vi đã chọn.');
    $('#found').textContent=found.length+' kết quả';
    list.scrollTop=0;select(0);
  }
  input.oninput=filter;filter();
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();closeDialog();return}
    if(e.key==='Enter'){e.preventDefault();list.querySelector('[aria-selected=true]')?.click()}
    if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();select(pos+(e.key==='ArrowUp'?-1:1))}
  };
}
function render(){
  const {page,project,id,invalid}=view();
  disposeMaps();hidePopovers();
  main.dataset.page=page;
  const entering=renderedPage!==undefined&&(renderedPage!==page||renderedProject!==project.id);
  renderedPage=page;renderedProject=project.id;
  if(document.body.classList.contains('drawer'))drawer(false);
  const group=groups.findIndex(g=>g[2].some(row=>row[0]===parentPage(page)));
  if(group!==-1)openGroup=group;
  updateSidebar();projectMenu();
  document.title=pages[page]+' – '+project.name+' – Hoàng Hải';
  $('#bell').classList.toggle('unread',!invalid&&hasUnread(project));
  if(invalid)main.innerHTML=empty('Dự án không thuộc phạm vi được giao.',link('overview','Về tổng quan','all'));
  else if(page==='alignment'&&id&&!belongs(project,routeById(id)?.projectId)){
    main.innerHTML=empty('Tuyến không thuộc phạm vi đã chọn.',link('alignment','Về danh sách tuyến',project.id));
  }else if(!projects.length)main.innerHTML=empty('Chưa có dự án được Giám sát bàn giao.');
  else main.innerHTML=routes.get(page)(page,project,id);
  if(entering)main.querySelector('h1')?.classList.add('route-enter');
  // A route change may replace the map host again in the same turn.
  const host=main.querySelector('[data-geo]');
  if(host)queueMicrotask(()=>{
    if(!host.isConnected)return;
    mountMaps();
    window.dispatchEvent(new Event('pm-maps-mounted'));
  });
  window.dispatchEvent(new Event('pm-render'));
}
function startPreview(){
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  try{compact=localStorage.getItem('rg-pm-rail')==='true'}catch{}
  drawer(false);
  $('#toggle').onclick=toggleRail;
  $('#scrim').hidden=false;$('#scrim').onclick=()=>drawer(false);
  $('#find').setAttribute('aria-label','Tìm nhanh');$('#find').title='Tìm nhanh (Ctrl+K)';
  $('#find').innerHTML=icon('search')+'<span>Tìm nhanh</span><kbd>Ctrl K</kbd>';$('#find').onclick=commands;
  $('.identity').insertAdjacentHTML('beforeend',icon('chevron-right'));
  $('#bell').innerHTML=icon('bell');$('#theme').innerHTML=icon('moon');
  $('[data-close-modal]').innerHTML=icon('x');
  $('#theme').onclick=()=>{
    const dark=document.documentElement.dataset.theme!=='dark';
    document.documentElement.dataset.theme=dark?'dark':'light';$('#theme').innerHTML=icon(dark?'sun':'moon');
  };
  picker.onclick=()=>{
    if(choices.hidden)requestProject();else hidePopovers();
  };
  document.addEventListener('focusin',e=>{
    if(!choices.hidden&&!e.target.closest('.scope'))hidePopovers();
  });
  // Require both ends of the gesture on the backdrop, never a drag from inside.
  const backdrop=e=>{
    const r=modal.getBoundingClientRect();
    return e.target===modal&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);
  };
  let outside=false;
  modal.addEventListener('pointerdown',e=>{outside=backdrop(e)});
  modal.addEventListener('click',e=>{
    if(outside&&backdrop(e))closeDialog();
    outside=false;
  });
  modal.addEventListener('close',()=>{
    if(modal.open)return;
    $('#dialog-content').replaceChildren();
    if(lastTrigger?.isConnected)lastTrigger.focus({preventScroll:true});
  });
  mobile.addEventListener('change',()=>{drawer(false);hidePopovers();updateSidebar()});
  window.addEventListener('hashchange',()=>{closeDialog();render();window.scrollTo(0,0);main.focus({preventScroll:true})});
  document.addEventListener('click',event=>{
    if(!event.target.closest('.scope,#flyout,[data-group]'))hidePopovers();
  },true);
  document.addEventListener('click',event=>{
    const t=event.target.closest('button,a');
    if(!t)return;
    const d=t.dataset;
    if(t.matches('a[href^="#"]')){
      if(t.classList.contains('skip')){event.preventDefault();main.focus();return}
      hidePopovers();closeDialog();if(document.body.classList.contains('drawer'))drawer(false);
    }
    if(d.jump)goTo(d.jump,view().project.id);
    if(d.scope)chooseScope(d.scope);
    if(d.group!==undefined){
      const n=Number(d.group);
      if(compact&&!mobile.matches){
        const shown=!flyout.hidden&&flyout.dataset.groupId===d.group;hidePopovers();
        if(!shown){
          flyout.dataset.groupId=d.group;flyout.hidden=false;
          flyout.innerHTML=`<h3>${groups[n][0]}</h3>`+t.nextElementSibling.innerHTML;
          flyout.style.top=Math.max(8,Math.min(innerHeight-flyout.offsetHeight-10,t.getBoundingClientRect().top))+'px';
          t.setAttribute('aria-expanded','true');flyout.querySelector('a').focus();
        }
      }else{
        openGroup=openGroup===n?-1:n;
        document.querySelectorAll('#nav [data-group]').forEach(btn=>{
          const open=openGroup===Number(btn.dataset.group);
          btn.setAttribute('aria-expanded',String(open));btn.nextElementSibling.hidden=!open;
        });
        if(openGroup===n)t.nextElementSibling.scrollIntoView({block:'nearest'});
      }
    }
    if(d.closeModal!==undefined)closeDialog();
    if(d.picture!==undefined){
      const items=[...t.parentElement.querySelectorAll('[data-picture]')];
      readPhoto={items,pos:items.indexOf(t),trigger:t};showPicture();
    }
    if(d.photoIndex!==undefined)movePhoto(Number(d.photoIndex));
    if(d.photoStep){
      if(d.photoStep==='retry')readPhoto.items[readPhoto.pos].dataset.retried='true';
      movePhoto(readPhoto.pos+(d.photoStep==='retry'?0:Number(d.photoStep)));
    }
  });
  document.addEventListener('keydown',e=>{
    if(modal.open){
      if(modal.querySelector('.viewer')&&['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();movePhoto(readPhoto.pos+(e.key==='ArrowLeft'?-1:1));
      }
      return;
    }
    if((e.ctrlKey||e.metaKey)&&['b','k'].includes(e.key.toLowerCase())){
      e.preventDefault();if(e.key.toLowerCase()==='b')toggleRail();else commands();return;
    }
    if(e.key==='Escape'){
      if(!choices.hidden)picker.focus();else if(!flyout.hidden)$(`[data-group="${flyout.dataset.groupId}"]`)?.focus();
      else if(document.body.classList.contains('drawer'))drawer(false);
      hidePopovers();
    }
    if(e.key==='Tab'&&document.body.classList.contains('drawer')){
      if(e.shiftKey&&document.activeElement===$('#brand')){e.preventDefault();$('.identity').focus()}
      else if(!e.shiftKey&&document.activeElement===$('.identity')){e.preventDefault();$('#brand').focus()}
    }
    if(e.target.id==='project-query'&&e.key==='Enter'){choices.querySelector('button:not([hidden])')?.click();return}
    if(e.target.closest('.scope')&&['ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();if(choices.hidden)picker.click();
      const items=[...choices.querySelectorAll('button:not([hidden])')];
      const pos=items.indexOf(document.activeElement);
      items[((pos<0&&e.key==='ArrowUp'?0:pos)+(e.key==='ArrowUp'?-1:1)+items.length)%items.length]?.focus();
    }
  });
  render();
}
