
(()=>{
const jobs=[
 ['proposals','GSC01','Duyệt kế hoạch sửa chữa','kenh-dong',17,'09:00','Chờ duyệt'],
 ['acceptance','GSC03','Nghiệm thu gói sửa chữa','kenh-dong',17,'14:30','Chờ nghiệm thu'],
 ['tasks','NV101','Theo dõi nhiệm vụ đội','kenh-dong',18,'08:00','Hiện trường'],
 ['alignment','','Duyệt hình học tuyến','an-phu',18,'10:00','Chờ duyệt'],
 ['projects','','Rà soát hồ sơ bảo hành','an-phu',21,'08:30','Bảo hành']
]
const seen=new Set()
const demoUser={name:'Minh An',email:'minhan@example.invalid'}
function routeMap(rows,esc){
 const routes=rows.flatMap(p=>SUP.projectInfo(p).routes.map(r=>({...r,scope:p.id})))
 return `<section class="panel office-map"><div class="section-head"><h2>Bản đồ dự án</h2><button class="btn ghost" data-jump="alignment">Tim tuyến ↗</button></div>${routes.length?`${SUP.map({routes:routes.map(r=>SUP.road(r)),pins:routes.map((r,i)=>[r.versions[0].points[0],r.name,i])})}<div class="sg-rows">${routes.map(r=>`<button data-line="${r.id}" data-scope="${r.scope}">${esc(r.name)}<small>Xem bản đồ →</small></button>`).join('')}</div>`:'<p class="empty">Chưa có tuyến đã công bố.</p>'}</section>`
}
SUP.routeMap=routeMap
function dashboard(ctx){
 const {root,params,patch,project,projects,head,go,icon,esc,modal}=ctx
 const rows=project?[project]:projects
 const queue=SUP.repairQueue(project?.id)
 const items=jobs.filter(j=>(!project||j[3]===project.id)&&!['proposals','acceptance'].includes(j[0])&&(j[0]!=='alignment'||SUP.projectInfo(projects.find(p=>p.id===j[3])).pending))
 const work=queue.map(p=>[p.status==='READY'?'acceptance':'proposals',p.id,p.status==='READY'?'Nghiệm thu gói sửa chữa':p.revision>1?'Duyệt kế hoạch trình lại':'Duyệt kế hoạch sửa chữa',p.projectId,17,p.status==='READY'?'14:30':'09:00',p.status==='READY'?'Chờ nghiệm thu':'Chờ duyệt'])
 items.unshift(...work)
 const tab=ctx.page==='calendar'?'schedule':params.get('tab')||'summary'
 if(tab==='schedule')return SUP.calendar(ctx)
 const submitted=queue.filter(p=>p.status==='SUBMITTED')
 const counts=[submitted.length,submitted.filter(p=>p.revision===1).length,submitted.filter(p=>p.revision>1).length,queue.length-submitted.length]
 const choices=[['Chờ duyệt','clipboard-check','proposals'],['Kế hoạch mới','file-plus-2','proposals'],['Trình lại','rotate-ccw','proposals'],['Chờ nghiệm thu','badge-check','acceptance']]
 const metrics=`<nav class="panel office-metrics" aria-label="Tình hình sửa chữa">${choices.map(([title,glyph,target],i)=>`<a href="#${target}" data-metric="${i}"><span class="ico-box">${icon(glyph)}</span><strong>${counts[i]}</strong><span>${title}</span>${icon('arrow-up-right')}</a>`).join('')}</nav>`
 const list=arr=>arr.length?`<div class="office-column-label office-card-heading"><span class="office-stt-heading">STT</span></div>${arr.map((j,i)=>`<button class="work-row" data-job="${items.indexOf(j)}"><span class="pm-stt">${String(i+1).padStart(2,'0')}</span><span class="office-work-copy"><b>${j[2]}</b><small><span class="mono">${j[1]}</span>${esc(projects.find(p=>p.id===j[3])?.name)} · ${j[5]} ${j[4]}/12</small></span><span class="office-work-status">${j[6]}</span>${icon('chevron-right')}</button>`).join('')}`:'<p class="empty">Không có việc trong khoảng này.</p>'
 const priority=`<section class="panel office-priorities"><div class="section-head"><div class="line"><h2>Việc cần xử lý</h2><span class="office-queue-count">${items.length}</span></div>${tab==='summary'?`<button class="btn ghost" data-tab="priorities">Xem tất cả ${icon('arrow-right')}</button>`:''}</div>${list(items)}</section>`
 const catalog=`<section class="panel"><div class="section-head"><h2>${project?'Hồ sơ dự án':'Dự án trong phạm vi'}</h2><button class="btn ghost" data-catalog>Danh mục ${icon('arrow-right')}</button></div><div class="sg-rows">${rows.map((p,i)=>`<button data-record="${esc(p.id)}"><small>${String(i+1).padStart(2,'0')}</small><span><b>${esc(p.name)}</b><small>${esc(p.code)}</small></span><span class="pill ${SUP.projectInfo(p).end<'2026-12-17'?'':'good'}">${SUP.projectInfo(p).end<'2026-12-17'?'Hết bảo hành':'Đang bảo hành'}</span>${icon('chevron-right')}</button>`).join('')}</div></section>`
 const heading=`<div class="page-head office-overview-head"><div><h1>Tổng quan giám sát</h1><div class="line office-scope">${project?`<span>${icon('map-pin')} ${esc(project.route)}</span><span>${icon('clock-3')} Cập nhật lúc 08:00 17/12/2026</span>`:`<span>${icon('layers')} Chọn dự án để xem tiến độ và việc cần xử lý.</span>`}</div></div><div class="line"><button class="btn" data-jump="calendar">${icon('calendar-days')} Lịch công việc</button><button class="btn primary" data-route>${icon('inbox')} Điều phối phản ánh</button></div></div>`
 const progress=`<section class="panel office-progress"><div class="section-head"><h2>Tiến độ công việc</h2><button class="btn ghost" data-jump="reports">Xem chỉ số ${icon('arrow-up-right')}</button></div>${[0,3].map(i=>`<a class="office-progress-row" href="#${choices[i][2]}?projectId=${project?.id}"><div class="between"><b>${icon(choices[i][1])} ${choices[i][0]}</b><small>${counts[i]} gói</small></div></a>`).join('')}</section>`
 root.innerHTML=tab==='summary'?officeOverviewLayout(heading,metrics,project?priority:catalog,routeMap(rows,esc)+(project?progress:''),!project)
 :`<div class="pm-office">${head('Việc ưu tiên','','<button class="btn" data-jump="overview">← Tổng quan</button>')}${priority}</div>`
 root.onclick=e=>{
  const b=e.target.closest('button,[data-metric]');if(!b)return
  const d=b.dataset
  if(d.tab&&d.tab!==tab)go('overview','',{tab:d.tab})

  if('route'in d)go('routing')
  if('catalog'in d)go('projects')
  if(d.line)go('alignment',d.line,{projectId:d.scope})
  if(d.record)go('overview','',{projectId:d.record})
  if(d.job){const j=items[d.job];go(j[0],j[0]==='projects'?j[3]:j[1],{projectId:j[3]})}
  if(d.metric){
   e.preventDefault()
   const [title,,target]=choices[d.metric]
   if(!counts[d.metric])return modal(title,'<p>Chưa có gói phù hợp trong phạm vi đã chọn.</p>')
   const filter={status:target==='acceptance'?'READY':'SUBMITTED',revision:['','new','again',''][d.metric]}
   if(project)return go(target,'',filter)
   modal(title,`<div class="sg-rows"><button>${icon('folder')} ${esc(projects[0].name)} <small>${counts[d.metric]} gói</small>${icon('chevron-right')}</button></div>`,body=>body.querySelector('button').onclick=()=>go(target,'',{...filter,projectId:'kenh-dong'}))
  }
 }
}
function notifications({root,head,project,projects,params,patch,go,icon,esc}){
 const q=params.get('q')||'',unread=params.get('unread')==='1'
 const list=SUP.sorted({page:"notifications",params},jobs.filter(j=>(!project||j[3]===project.id)&&(!unread||!seen.has(j))&&j.join(' ').toLowerCase().includes(q.toLowerCase())))
 root.innerHTML=head('Thông báo','Các cập nhật dành cho Giám sát','<button class="btn" id="all-read">Đánh dấu đã đọc</button>')+`<section class="panel"><form class="section-head" id="notice-form"><input type="search" name="q" placeholder="Tìm thông báo" aria-label="Tìm thông báo" value="${esc(q)}"><button class="btn">Tìm</button><label><input type="checkbox" id="only-new" ${unread?'checked':''}> Chưa đọc</label>${SUP.sortControl({page:"notifications",params})}</form><div class="sg-rows">${list.map((j,i)=>`<button data-index="${i}">${icon(seen.has(j)?'mail-open':'mail')}<span>${j[2]} ${j[1]}<small>${esc(projects.find(p=>p.id===j[3])?.name)} · ${j[4]}/12/2026</small></span>${icon('chevron-right')}</button>`).join('')||'<p class="empty">Không có thông báo phù hợp.</p>'}</div></section>`
 root.querySelector('#notice-form').onsubmit=e=>{e.preventDefault();patch({q:e.target.q.value})}
 root.querySelector('#only-new').onchange=()=>patch({unread:unread?null:'1',q:root.querySelector('#notice-form input[name=q]').value.trim()||null})
 root.querySelector('#all-read').onclick=()=>{list.forEach(j=>seen.add(j));patch({})}
 root.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>{const j=list[b.dataset.index];seen.add(j);go(j[0],j[0]==='projects'?j[3]:j[1],{projectId:j[3]})})
}
function profile({head,root,modal,esc,toast,state,patch}){
 root.innerHTML=head('Hồ sơ cá nhân','Giám sát · Hoàng Hải')+`<section class="panel"><div class="section-head"><h2>Thông tin tài khoản</h2></div><form class="stack item" id="sg-user"><label>Họ và tên<input name="displayName" required maxlength="100" value="${esc(demoUser.name)}"></label><label>Email<input type="email" name="email" required value="${esc(demoUser.email)}"></label><div class="line"><button class="btn primary">Lưu thay đổi</button><button type="button" class="btn" id="sg-pass">Đổi mật khẩu</button><button type="button" class="btn" id="sg-out">Đăng xuất</button></div><p role="alert"></p></form></section>`
 root.querySelector('form').onsubmit=e=>{
  e.preventDefault();const form=e.target
  if(state==='conflict'){form.querySelector('[role=alert]').textContent='Hồ sơ đã thay đổi. Kiểm tra phiên bản mới trước khi lưu lại.';return}
  demoUser.name=form.displayName.value.trim();demoUser.email=form.email.value
  document.querySelector('.identity span:last-child').firstChild.textContent=demoUser.name
  toast(state==='read-error'?'Đã lưu, chưa đọc lại được hồ sơ.':'Đã lưu hồ sơ mẫu');patch({})
 }
 root.querySelector('#sg-pass').onclick=()=>modal('Đổi mật khẩu','<p>Đây là bản mẫu. Không nhập mật khẩu thật.</p><div class="stack"><label>Mật khẩu hiện tại<input type="password" disabled value="example"></label><label>Mật khẩu mới<input type="password" disabled value="example"></label><button class="btn primary">Xem bước tiếp theo</button></div>',body=>body.querySelector('button').onclick=()=>modal('Đăng nhập lại','<p>Sau khi đổi mật khẩu, hãy đăng nhập lại nếu phiên đã hết hạn.</p>'))
 root.querySelector('#sg-out').onclick=()=>modal('Đăng xuất','<p>Kết thúc phiên mẫu và xóa các thay đổi?</p><button class="btn primary">Kết thúc phiên mẫu</button>',body=>body.querySelector('button').onclick=()=>{history.replaceState(null,'','#overview');location.reload()})
}
SUP.register(['overview','calendar'],dashboard)
SUP.register(['notifications'],notifications)
SUP.register(['profile'],profile)
})()