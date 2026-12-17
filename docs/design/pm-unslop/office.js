'use strict';
// Independent server-response fixtures. Summary values are never derived from paginated lists.
let mockSnapshotAt=Date.parse('2026-12-16T08:30:00+07:00');
const snapshotTime=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'});
const summaries={
  [east]:{openDefects:3,metrics:[4,3,2,1],updatedAt:mockSnapshotAt},
  [west]:{openDefects:1,metrics:[0,1,0,0],updatedAt:mockSnapshotAt}
};
extraProjects.forEach(p=>summaries[p.id]={openDefects:2,metrics:[0,2,0,0],updatedAt:mockSnapshotAt});

// Preview only. Count the complete fixture set, independent of filters and pagination.
function workload(p){
  const tasks=crewPreview.tasks.filter(t=>belongs(p,t.project));
  const flights=window.pmFlights.filter(f=>belongs(p,f.project));
  const pendingTasks=tasks.filter(t=>!['SUBMITTED','CLOSED'].includes(crewPreview.taskState(t)));
  const pendingFlights=flights.filter(f=>!f.ready);
  const submitted=tasks.length-pendingTasks.length;
  const ready=flights.length-pendingFlights.length;
  return {tasks,flights,pendingTasks,pendingFlights,submitted,ready,done:submitted+ready,total:tasks.length+flights.length};
}
const countedDefects=new Set(defects.map(d=>d.id));
window.addEventListener('pm-defect',({detail:{projectId,id}})=>{
  if(!projects.some(p=>p.id===projectId)||countedDefects.has(id))return;
  countedDefects.add(id);
  mockSnapshotAt+=60_000;
  const snapshot=summaries[projectId];
  snapshot.metrics[1]++;
  snapshot.openDefects++;
  snapshot.updatedAt=mockSnapshotAt;
});
const jobs=[
  [east,'crew','CV-031','Kiểm tra hạn giao việc đo đạc','Trễ hạn','bad','clock-3'],
  [east,'packages','GS-024','Bổ sung phương án sửa chữa','Cần chỉnh sửa','warn','file-pen-line'],
  [east,'queue','HS-017','Xác minh nứt mặt đường','Thiếu 1 điểm','warn','message-square-text'],
  [west,'policy','','Thiết lập chính sách sửa nhanh','Thiếu chính sách','warn','sliders-horizontal'],
  [east,'results','KQ-041','Kiểm tra kết quả sửa nhanh','Chờ hậu kiểm','info','camera'],
  [east,'acceptance','GS-022','Nghiệm thu 3 lỗi đã thi công','Đã nộp trễ','warn','clipboard-check'],
  [east,'drone','BAY-021','Kiểm tra chặng bay thiếu dữ liệu','Cần bổ sung','info','video'],
  [east,'ai','AI-012','Thẩm định khung hình ổ gà','Chờ xác nhận','info','scan-line']
];
extraProjects.forEach((p,i)=>jobs.push([p.id,'crew','CV-'+(349+i),'Theo dõi nhiệm vụ hiện trường',i%2?'Chờ nhận':'Đã nhận','info','clipboard-list']));
const officeSttHeading='<span class="office-stt-heading">STT</span>';
const officeCardHeading=`<div class="office-column-label office-card-heading">${officeSttHeading}</div>`;
const readNotifications=new Set();
const finishedJobs=new Set();
function finishJob(key,id,pid=east){
  finishedJobs.add([pid,key,id].join('/'));
  readNotifications.add(key+id);
}
function stillOpen(j){return !finishedJobs.has(j.slice(0,3).join('/'))}
function hasUnread(p){return jobs.some(j=>belongs(p,j[0])&&!readNotifications.has(j[1]+j[2]))}
function destination([pid,key,id]){return url(key==='queue'?'case':key,pid,id)}
function workRow(job,index,notification=false){
  const [pid,key,id,title,status,tone]=job;
  const resolved=!stillOpen(job);
  const project=projects.find(p=>p.id===pid);
  const unread=notification&&!readNotifications.has(key+id);
  return `<a href="${destination(job)}" class="work-row${unread?' unread':''}${!resolved&&tone==='bad'?' office-overdue':''}" ${notification?`data-read="${key+id}"`:''}>
    ${pmStt(index)}<div class="office-work-copy"><b>${esc(title)}</b><small>${id?`<span class="mono">${id}</span>`:''}<span class="row-project">${esc(notification?project.name:pages[key])}</span>${notification?`<span class="office-visually-hidden">${unread?'Chưa đọc':'Đã đọc'}</span>`:''}</small></div>
    <span class="office-work-status">${resolved?'Đã xử lý':status}</span>${icon('chevron-right')}</a>`;
}
function metricSummary(p){
  // The mock refreshes the remaining counters from full in-memory fixtures.
  summaries[p.id].metrics[0]=inbox.filter(x=>belongs(p,x.pid)).length;
  summaries[p.id].metrics[2]=crewPreview.results.filter(r=>belongs(p,r.project)&&r.state==='PENDING_PM').length;
  summaries[p.id].metrics[3]=jobs.filter(j=>belongs(p,j[0])&&j[1]==='packages'&&stillOpen(j)).length;
  const metrics=summaries[p.id].metrics;
  const links=[['Hồ sơ xác minh','queue','files'],['Lỗi đã xác nhận','defects','map-pin'],['Chờ hậu kiểm','results','clipboard-list'],['Gói cần chỉnh sửa','packages','file-pen-line']];
  return `<nav class="panel office-metrics" aria-label="Chỉ số dự án">${links.map(([label,key,glyph],i)=>`<a href="${url(key,p.id)}"><span class="ico-box">${icon(glyph)}</span><strong>${metrics[i]}</strong><span>${label}</span>${icon('arrow-up-right')}</a>`).join('')}</nav>`;
}
function progressLine(label,done,total,href,glyph){
  const pct=total?Math.round(done/total*100):0;
  return `<a class="office-progress-row" href="${href}">
    <div class="between"><b>${icon(glyph)} ${label}</b><small>${total?`<strong>${done}</strong> / ${total}`:'Chưa có việc'}</small></div>
    <div class="office-progress-track" aria-hidden="true"><span style="width:${pct}%"></span></div>
  </a>`;
}
function projectBreakdown(){
  return `<section class="panel office-projects" data-pm-search="Tìm theo tên hoặc mã dự án" data-pm-rows=".office-project-row">
    <div class="section-head"><h2>Dự án đã bàn giao</h2></div>
    <div class="office-project-columns office-column-label">${officeSttHeading}<span>Dự án / Bảo hành</span><span>Lỗi đang mở</span><span></span></div>
    ${projects.map((pr,i)=>{
      const count=summaries[pr.id].openDefects;
      return `<a class="office-project-columns office-project-row" data-project-overview="${pr.id}" href="${url('overview',pr.id)}">
        ${pmStt(i)}<div><div class="line"><b>${esc(pr.name)}</b><span class="mono">${pr.code}</span></div><small>${pr.length} <span>Bảo hành đến ${pr.end}</span></small></div>
        <strong>${count}<span class="office-visually-hidden"> lỗi đang mở</span></strong>${icon('chevron-right')}</a>`;
    }).join('')}</section>`;
}
function progressCard(p){
  if(p.id==='all')return projectBreakdown();
  const s=workload(p);
  return `<section class="panel office-progress"><div class="section-head"><h2>Tiến độ công việc</h2>${link('reports','Xem chỉ số '+icon('arrow-up-right'),p.id,'','btn ghost')}</div>
    ${progressLine('Đội đã nộp',s.submitted,s.tasks.length,url('crew',p.id),'users')}
    ${progressLine('Đợt bay đủ dữ liệu',s.ready,s.flights.length,url('drone',p.id),'video')}</section>`;
}
function officeMap(p){
  return `<section class="panel office-map"><div class="section-head"><h2>Bản đồ dự án</h2>${link('map','Bản đồ tuyến '+icon('arrow-up-right'),p.id,'','btn ghost')}</div>
    ${mapBlock(p.id)}<div class="map-caption">${p.id==='all'?'Các vị trí lỗi đã xác nhận trên từng tuyến':'Tim tuyến và vị trí lỗi đã xác nhận'}</div></section>`;
}
function overview(page,p){
  const all=p.id==='all';
  const head=`<div class="page-head office-overview-head"><div><h1>Tổng quan điều hành</h1>
    <div class="line office-scope">${all?`<span>${icon('layers')} Chọn dự án để xem tiến độ và việc cần xử lý.</span>`:`<span>${icon('map-pin')} ${esc(p.route)}</span><span>${icon('clock-3')} Cập nhật lúc ${snapshotTime.format(summaries[p.id].updatedAt)}</span>`}</div></div>
    <div class="line">${link('calendar',icon('calendar-days')+' Lịch công việc',p.id)}<button class="btn primary" data-quick>${icon('plus')} Tạo công việc</button></div></div>`;
  if(all)return `${officeStyle}<div class="pm-office office-overview office-all">${head}<div class="office-layout">${projectBreakdown()}${officeMap(p)}</div></div>`;
  const list=jobs.filter(row=>belongs(p,row[0])&&stillOpen(row))
    .sort((a,b)=>Number(b[5]==='bad')-Number(a[5]==='bad'));
  return `${officeStyle}<div class="pm-office office-overview">${head}${metricSummary(p)}
    <div class="office-layout"><section class="panel office-priorities"><div class="section-head"><div class="line"><h2>Việc cần xử lý</h2><span class="office-queue-count">${list.length}<span class="office-visually-hidden"> việc</span></span></div>
      ${link('notifications','Xem tất cả '+icon('arrow-right'),p.id,'','btn ghost')}</div>
    ${list.length?officeCardHeading+list.slice(0,6).map((j,i)=>workRow(j,i)).join(''):'<p class="empty">Bạn đã xử lý hết công việc ưu tiên.</p>'}</section>
    <div class="stack">${officeMap(p)}${progressCard(p)}</div></div></div>`;
}
function showCreate(button){
  const {project:p}=view();
  if(p.id==='all')return requestProject({resume:'[data-quick]'});
  const actions=[['crew','users','Giao việc hiện trường','new'],['drone','video','Lập chuyến bay','new'],['packages','wrench','Gói sửa chữa','']];
  openDialog('Tạo công việc',`<div class="quick-actions">${actions.map(([page,glyph,name,id])=>link(page,icon(glyph)+name+icon('chevron-right'),p.id,id)).join('')}</div>`,button);
}
function projectLinks(p){
  return link('alignment','Tim tuyến',p.id)+link('policy','Chính sách',p.id)+link('personnel','Nhân sự',p.id)+link('retention','Hồ sơ',p.id);
}
function projectPage(page,p,id){
  if(id&&id!==p.id)return empty('Dự án ngoài phạm vi đã chọn.',link('projects','Về danh mục',p.id));
  const records=scoped(p).map((pr,i)=>`<article class="office-project-entry ${id?'':'office-numbered-card'}">${id?'':pmStt(i)}<div><div class="between"><div class="line">
    <span class="ico-box">${icon('folder-open')}</span><div><h3>${esc(pr.name)}</h3><span class="mono">${pr.code}</span></div></div><span class="pill good">Đang bảo hành</span></div>
    <dl class="office-project-facts"><div><dt>Tuyến</dt><dd>${esc(pr.route)}</dd></div><div><dt>Chiều dài</dt><dd>${pr.length}</dd></div><div><dt>Bảo hành đến</dt><dd>${pr.end}</dd></div></dl>
    <div class="line">${id?projectLinks(p):`<button class="btn" data-project-detail="${pr.id}" aria-haspopup="dialog">Chi tiết dự án</button>`}${link('overview','Tổng quan '+icon('arrow-up-right'),pr.id,'','btn ghost')}</div></div></article>`).join('');
  return `${officeStyle}<div class="pm-office office-catalog"><div class="page-head"><h1>${id?esc(p.name):'Danh mục dự án'}</h1>
    ${id?link('projects',icon('chevron-left')+' Về danh mục',p.id):link('map',icon('map')+' Xem trên bản đồ',p.id)}</div>
    <div class="office-layout"><div class="stack"><section class="panel"><div class="section-head"><h2>${id?'Thông tin dự án':'Dự án đã bàn giao'}</h2></div>
      ${id?'':officeCardHeading}${records}</section>${id?progressCard(p):''}</div>${officeMap(p)}</div></div>`;
}
const officeData={
  research:[projectFixtures[0],...extraProjects].map((project,i)=>{
    const correct=[82,89,84,87,91,86,85,90,83][i],missed=8-i%5,wrong=100-correct-missed;
    return [project.id,'VAL-'+String(12+i).padStart(3,'0'),'Đánh giá mẫu AI','Đã hoàn tất',
      `100 khung hình – ${correct} phát hiện đúng, ${wrong} sai, ${missed} bỏ sót`,'ai','',[correct,wrong,missed]];
  }),
  audit:[[east,'GS-024','Giám sát trả bản trình','15/12 – 17:35','Bổ sung cách xử lý phần nền yếu','packages','GS-024'],[east,'GS-022','Đội nộp kết quả','15/12 – 17:20','Nộp trễ – Vòng 1','acceptance','GS-022'],[east,'CV-031','Quản lý giao nhiệm vụ','14/12 – 07:00','Đội 01 – Chính sách V1','crew','CV-031'],[west,'DA-102','Tiếp nhận dự án','12/12 – 08:30','Quản lý được phân công','projects',west]],
  retention:[[east,'HS-041','Hồ sơ nghiệm thu','Đã đóng','GS-021 – Hồ sơ gồm 2 báo cáo, ảnh trước và sau thi công','acceptance','GS-021'],[east,'GS-020','Kế hoạch đã rút','Lưu lịch sử','Lý do – Cần đo lại chiều dài vết nứt','packages','GS-020']],
  offline:[[east,'CV-028','Khảo sát tuyến nhánh','Đã đồng bộ','2 kết quả – Nộp trễ 8 phút','results','']]
};
const officeStyle=`<style>
#main>.pm-office{display:grid;gap:18px;min-width:0;margin-top:0;--office-pad:20px;--office-stt:28px}
.pm-office .page-head{margin:0}
.pm-office .pm-stt{margin-inline-end:0;text-align:center}
.office-stt-heading{text-align:center}
.office-card-heading{display:grid;grid-template-columns:var(--office-stt);padding:9px var(--office-pad)}
.office-numbered-card{display:grid;grid-template-columns:var(--office-stt) minmax(0,1fr);align-items:start;gap:9px}
.office-heading-context{display:flex;flex-wrap:wrap;align-items:center;gap:3px 12px}
.office-heading-context>span+span{border-left:1px solid var(--line);padding-left:12px}
.pm-office .section-head,.office-progress .section-head{padding:12px var(--office-pad,20px);min-height:58px}
.pm-office .section-head h2,.office-progress h2{font-size:17px}
.pm-office .section-head .btn,.office-progress .section-head .btn{padding-inline:3px}
.office-layout,.office-report-layout,.office-profile-layout,.office-research-layout{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px;align-items:start}
.office-overview .office-layout>.stack{gap:16px}
.office-all .office-layout{grid-template-columns:minmax(0,1fr) minmax(0,1.1fr)}
.office-catalog .office-layout{grid-template-columns:minmax(0,1fr) minmax(0,1.1fr)}
.office-scope{gap:6px 16px;margin-top:8px;color:var(--muted);font-size:12px}
.office-scope span{display:inline-flex;align-items:center;gap:6px}
.office-scope svg{width:14px;height:14px;color:var(--brand)}
.office-scope span+span svg{color:inherit}
/* PM preview audit adapted from Unslop by Damir Sokolovsky, CC BY 4.0. */
.office-overview :is(.office-metrics,.office-priorities),
.office-reports :is(.office-report-main,.office-report-comparison,.office-remaining),
.pm-office .office-notice-list{box-shadow:none}
.office-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));overflow:hidden}
.office-metrics a{display:flex;align-items:center;gap:9px;padding:16px 14px;outline-offset:-3px;white-space:nowrap;font-size:16px;font-weight:550}
.office-metrics a:hover{background:var(--soft)}
.office-metrics a+a{border-left:1px solid var(--line)}
.office-metrics strong{font-size:26px;font-weight:650;line-height:1.2;font-variant-numeric:tabular-nums}
.office-metrics .ico-box{width:32px;height:32px}
.office-metrics a>svg{margin-left:auto;width:15px;color:var(--muted)}
@media(max-width:1450px){.office-metrics a{font-size:15px;gap:7px;padding:14px 10px}.office-metrics a>svg{display:none}}
@media(max-width:1220px){.office-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.office-metrics a:nth-child(odd){border-left:none}.office-metrics a:nth-child(n+3){border-top:1px solid var(--line)}}
@media(max-width:600px){.office-metrics{grid-template-columns:1fr}.office-metrics a{font-size:16px;padding:9px 14px;gap:10px}.office-metrics a+a{border-left:none;border-top:1px solid var(--line)}.office-metrics a>svg{display:block}.office-metrics strong{font-size:22px}}
.office-queue-count{color:var(--muted);font-size:13px;font-weight:500}
.office-map .map-shell{margin:12px 12px 0}
.office-map .map-box{height:202px;border-radius:11px}
:is(.office-all,.office-catalog) .office-map .map-box{height:clamp(345px,63vh,535px)}
.office-map .map-caption{padding:10px var(--office-pad);line-height:1.4}
.pm-office .work-row{grid-template-columns:var(--office-stt) minmax(0,1fr) minmax(0,auto) 16px;padding:12px var(--office-pad);gap:12px;min-height:60px;outline-offset:-3px}
.pm-office .work-row:hover{background:var(--soft);border-color:var(--line)}
.pm-office .work-row b{display:block;font-weight:600;line-height:1.4;overflow-wrap:anywhere}
.office-work-copy small,.office-person small,.office-archive summary small{display:flex;flex-wrap:wrap;gap:2px 8px;align-items:center;margin-top:4px}
.office-work-copy .mono,.office-person .mono,.office-project-row .mono,.office-project-entry .mono,.office-archive summary .mono,.office-experiment .mono{font-size:11px;color:var(--brand);letter-spacing:.025em}
.office-work-copy .mono{color:var(--muted)}
.office-work-status{color:var(--muted);font-size:12px;line-height:1.4;text-align:end}
.pm-office .office-overdue .office-work-copy b{font-weight:650}
.office-overdue .office-work-status{color:var(--bad);font-weight:600}
.pm-office .work-row.unread{background:var(--soft)}
.pm-office .work-row.unread:hover{background:var(--tint)}
.office-notifications .work-row .pm-stt{position:relative}
.office-notifications .work-row.unread .pm-stt::after{content:"";position:absolute;top:100%;left:50%;transform:translateX(-50%);width:6px;height:6px;border-radius:50%;background:var(--brand)}
.office-notice-summary{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;color:var(--muted);font-size:13px}
.office-notice-summary strong{color:var(--ink);font-weight:600}
.office-unread-count::before{content:"";display:inline-block;width:6px;height:6px;margin-inline-end:8px;border-radius:50%;vertical-align:middle;background:var(--brand)}
.office-progress-row{display:block;padding:9px var(--office-pad,20px);outline-offset:-3px}
.office-progress-row:last-child{padding-bottom:14px;border-radius:0 0 16px 16px}
.office-progress-row:hover,.office-project-row:hover,.office-report-row:hover{background:var(--soft)}
.office-progress-row svg{width:15px;height:15px;color:var(--muted);margin-right:2px}
.office-progress-track{height:7px;overflow:hidden;border-radius:8px;background:var(--soft);margin-top:7px;border:1px solid var(--line)}
.office-progress-track span{display:block;height:100%;border-radius:inherit;background:var(--accent)}
.office-project-columns{display:grid;grid-template-columns:var(--office-stt) minmax(0,1fr) 83px 16px;gap:9px;align-items:center;padding:9px var(--office-pad);min-width:0}
.office-projects .office-project-columns>:nth-child(3){text-align:right}
.office-project-columns.office-column-label{border-bottom:1px solid var(--line)}
.office-project-row{min-height:54px;outline-offset:-3px}
.office-project-row+.office-project-row{border-top:1px solid var(--line)}
.office-project-row:last-child{border-radius:0 0 16px 16px}
.office-project-row .line{gap:3px 9px}
.office-project-row small{display:flex;flex-wrap:wrap;gap:2px 8px}
.office-project-row>svg{width:15px;color:var(--muted)}
.office-project-row>strong{font-size:18px}
.office-project-entry{padding:14px var(--office-pad)}
.office-project-entry+.office-project-entry{border-top:1px solid var(--line)}
.office-project-entry .ico-box{border-radius:10px}
.office-project-facts{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.65fr) minmax(0,1fr);gap:8px;margin:12px 0;padding:9px 11px;border-radius:9px;background:var(--soft)}
@container workspace (860px < width <= 1100px){
 .office-layout:has(.map-shell[data-map-expanded]) > :is(.office-priorities,.office-projects),
 .office-catalog .office-layout:has(.map-shell[data-map-expanded]) > .stack{--office-pad:14px}
 .office-layout:has(.map-shell[data-map-expanded]) .office-priorities .work-row{grid-template-columns:var(--office-stt) minmax(0,1fr) 16px;gap:4px 8px}
 .office-layout:has(.map-shell[data-map-expanded]) .office-priorities .office-work-status{grid-area:2 / 2;text-align:start}
 .office-layout:has(.map-shell[data-map-expanded]) .office-priorities .work-row>svg{grid-area:1 / 3 / span 2}
 .office-layout:has(.map-shell[data-map-expanded]) .office-project-columns{grid-template-columns:var(--office-stt) minmax(0,1fr) 70px 16px;gap:6px}
 .office-layout:has(.map-shell[data-map-expanded]) .office-project-row small{display:block}
 .office-layout:has(.map-shell[data-map-expanded]) .office-project-row small span{display:block}
 .office-layout:has(.map-shell[data-map-expanded]) .office-project-facts{grid-template-columns:minmax(0,1fr);gap:4px}
 .office-layout:has(.map-shell[data-map-expanded]) .office-project-facts > div{display:grid;grid-template-columns:87px minmax(0,1fr);align-items:baseline;gap:6px}
}
.pm-office dl{min-width:0}
.pm-office dt{color:var(--muted);font-size:12px}
.pm-office dd{margin:0;font-weight:650}
.pm-office .office-counts{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin:0;max-width:100%;font-size:13px}
.pm-office .office-counts div{display:flex;align-items:baseline;gap:7px;white-space:nowrap}
.pm-office .office-counts dt{color:var(--muted)}
.pm-office .office-counts dd{margin:0;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}
@media(max-width:480px){.pm-office .office-counts{gap:4px 12px;font-size:12px}.pm-office .office-counts div{gap:5px}}
.pm-office .staff-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(160px,24%);gap:10px;margin:0}
.office-search{position:relative;min-width:0}
.office-search svg{position:absolute;inset:50% auto auto 12px;transform:translateY(-50%);color:var(--muted);width:17px;pointer-events:none}
.pm-office .office-search input{padding-left:37px}
.office-staff-columns{display:grid;grid-template-columns:var(--office-stt) minmax(0,1.05fr) minmax(0,.78fr) minmax(96px,.65fr) minmax(0,1.3fr) 16px;align-items:center;gap:8px 12px;padding:11px var(--office-pad)}
.office-staff-columns .pill{justify-self:start}
.office-column-label{background:var(--soft);font-size:12px;font-weight:650;color:var(--muted)}
.office-person{display:flex;align-items:center;gap:10px;min-width:0}
.office-person .avatar{width:34px;height:34px;flex:none;border-radius:10px;background:var(--soft);color:var(--brand);border:1px solid var(--line)}
.office-person strong,.office-task-peek{font-size:13px}
.office-staff summary .office-task-peek{color:var(--muted);font-weight:470}
.office-membership{font-size:12px;color:var(--good);font-weight:650}
.office-task-peek .mono{color:var(--ink)}
.office-staff details,.office-archive details{border-top:1px solid var(--line)}
.office-staff summary,.office-archive summary{list-style:none;margin:0;min-height:54px;outline-offset:-3px}
.office-staff summary::-webkit-details-marker,.office-archive summary::-webkit-details-marker{display:none}
.office-staff summary>svg,.office-archive summary>svg{width:16px;color:var(--muted)}
.office-staff details[open]>summary>svg,.office-archive details[open]>summary>svg{transform:rotate(180deg)}
.office-staff summary:hover,.office-archive summary:hover{background:var(--soft)}
.office-staff details:last-child>summary,.office-archive details:last-child>summary{border-radius:0 0 16px 16px}
.office-member-details,.office-archive-details{margin:0 var(--office-pad) 12px;padding:8px 11px;border-radius:9px;border:1px solid var(--line);background:var(--soft)}
.office-member-details small{display:block;margin-top:3px}
.office-related{gap:6px 14px}
.office-archive summary{display:grid;grid-template-columns:var(--office-stt) 36px minmax(0,1fr) auto 16px;align-items:center;gap:10px;padding:10px var(--office-pad)}
.office-archive .ico-box{width:34px;height:34px;border-radius:9px}
.office-archive-details>p{font-size:13px}
.office-profile-layout{grid-template-columns:minmax(0,1fr) minmax(0,1.35fr)}
.office-person-card{padding:var(--office-pad);display:grid;gap:14px}
.office-person-card .avatar{width:57px;height:57px;border-radius:16px;font-size:20px}
.office-person-card dl{display:grid;gap:10px;margin:0;padding:11px;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.office-person-card .btn{justify-self:start;padding-left:0}
.office-profile-projects .office-project-columns{grid-template-columns:var(--office-stt) minmax(0,1fr) 16px}
.office-report-layout{grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);align-items:stretch}
.office-report-total{display:grid;gap:8px;padding:16px var(--office-pad)}
.office-report-figure{display:flex;align-items:baseline;gap:8px;color:var(--muted);font-size:18px}
.office-report-figure strong{color:var(--ink);font-size:36px;font-weight:600;line-height:1}
.office-report-total .office-progress-track{height:8px;margin:0}
.office-report-row{display:grid;grid-template-columns:minmax(0,1fr) 16px;gap:12px;align-items:center;padding:12px var(--office-pad);outline-offset:-3px}
.office-report-row:last-child{border-radius:0 0 16px 16px;border-top:1px solid var(--line)}
.office-report-row h3{font-weight:600}
.office-report-row>svg{width:15px;color:var(--muted)}
.office-report-row small{margin-inline-start:auto}
.office-report-row .office-progress-track{height:4px;margin-top:8px;border:0;background:var(--line)}
.office-report-row .office-progress-track span{background:var(--brand)}
.office-result-legend dt:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--accent);flex:none}
.office-experiment{padding:15px var(--office-pad)}
.office-experiment+.office-experiment{border-top:1px solid var(--line)}
.office-experiment h3>.mono,.office-frame-count{margin-left:6px}
.office-frame-count{border-left:1px solid var(--line);padding-left:7px}
.office-result-track{height:11px;display:flex;gap:2px;border-radius:7px;overflow:hidden;background:var(--soft);margin:12px 0 7px}
.office-result-track span{background:var(--result)}
.office-result-legend{display:flex;flex-wrap:wrap;gap:7px 16px;margin:0}
.office-result-legend div,.office-result-legend dt{display:flex;align-items:center;gap:5px}
.office-result-legend dt:before{background:currentColor}
.office-result-legend .good dt:before{background:var(--good)}
.office-result-legend .bad dt:before{background:var(--bad)}
.office-result-legend .warn dt:before{background:var(--warn)}
.office-experiments .office-experiment>div>.btn{margin-top:6px;padding-left:0}
.office-research-layout{grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);align-items:stretch}
.office-sample .ico-box{border-radius:9px}
.office-sample-size{padding:7px 10px;border-radius:8px;background:var(--soft);margin:10px 0 3px}
.office-sample-size dd{font-size:18px}
.office-research-chart .office-result-track{height:18px;margin:2px 0 12px}
.office-research-chart .office-result-legend{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.office-research-chart .office-result-legend div{align-items:start;justify-content:space-between;flex-direction:column;gap:2px;padding:5px 8px;background:var(--soft);border-radius:8px}
.office-research-chart .office-result-legend dd{font-size:23px;line-height:1.15;font-variant-numeric:tabular-nums}
.office-remaining-columns{display:grid;grid-template-columns:var(--office-stt) minmax(0,1.4fr) minmax(115px,.9fr) minmax(100px,.7fr) 16px;gap:8px;align-items:center;padding:9px var(--office-pad)}
.office-remaining-row{min-height:54px;outline-offset:-3px}
.office-remaining-row+.office-remaining-row{border-top:1px solid var(--line)}
.office-remaining-row:last-child{border-radius:0 0 16px 16px}
.office-remaining-row:hover{background:var(--soft)}
.office-remaining-row small{display:block}
.office-remaining-row time{font-size:12px;color:var(--muted)}
.office-remaining-row time>span{font-weight:650}
.office-remaining-row .office-work-status{text-align:start}
.office-remaining-row .office-work-status.bad{color:var(--bad);font-weight:600}
.office-remaining-row svg{width:16px;color:var(--muted)}
.office-visually-hidden{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden;white-space:nowrap}
@container workspace (max-width:860px){
 :is(.office-catalog,.office-all,.office-overview) .office-layout{grid-template-columns:minmax(0,1fr)}
 :is(.office-all,.office-catalog) .office-map .map-box{height:300px}
 .office-map .map-box{height:250px}
}
@container workspace (max-width:645px){
 #main>.pm-office{--office-pad:13px;gap:14px}
 .office-report-layout,.office-profile-layout,.office-research-layout{grid-template-columns:minmax(0,1fr);gap:14px}
 .office-priorities .section-head .line{gap:8px}
 .pm-office .work-row{grid-template-columns:var(--office-stt) minmax(0,1fr) 16px;gap:4px 8px}
 .pm-office .work-row>.pm-stt,.pm-office .work-row>svg{align-self:start;margin-top:2px}
 .pm-office .work-row>svg{display:block;grid-area:1 / 3}
 .pm-office .work-row .office-work-status{grid-area:2 / 2;text-align:start}
 .office-staff-columns{grid-template-columns:var(--office-stt) minmax(0,1fr) 84px 15px;gap:5px 7px}
 .office-staff summary .office-staff-role{grid-area:2 / 2;max-width:100%}
 .office-staff summary .office-membership{grid-area:1 / 3 / span 2}
 .office-staff summary>svg{grid-area:1 / 4 / span 2}
 .office-staff .office-task-peek,.office-column-label>.office-staff-role{display:none}
 .office-member-details .line+.line{gap:5px}
 .office-archive summary{grid-template-columns:var(--office-stt) 30px minmax(0,1fr) auto 16px;gap:7px}
 .office-archive .ico-box{width:28px;height:28px}
 .office-remaining-columns{grid-template-columns:var(--office-stt) minmax(0,1fr) auto 16px;gap:4px 8px}
 .office-remaining-due{display:none}
 .office-remaining-row>.pm-stt{align-self:start;margin-top:2px}
 .office-remaining-row>span:nth-child(2){grid-column:2 / 4;overflow-wrap:anywhere}
 .office-remaining-row time,.office-remaining-row>small{grid-area:2 / 2}
 .office-remaining-row .office-work-status{grid-area:2 / 3;text-align:end}
 .office-remaining-row>svg{grid-area:1 / 4}
 .office-result-legend{gap:5px 9px}
 .office-result-legend dt{font-size:11px}
}
@container workspace (max-width:380px){
 .pm-office .staff-tools{grid-template-columns:minmax(0,1fr)}
 .office-project-entry .line{gap:6px}
 .office-overview-head .line:has(.btn){gap:7px}
 .office-overview-head .btn{padding-inline:8px}
}
@media(max-width:767px){
 .pm-office .btn,.office-progress .btn,.pm-office .map-buttons .btn{min-height:44px}
 .pm-office .staff-tools :is(input,select){min-height:44px}
 .office-overview-head>div:last-child{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);width:100%}
}
</style>`;
// Keep links scoped to the same sample project and the underlying Crew/Drone record.
const roleLabel=role=>({Crew:'Đội hiện trường','Drone Operator':'Người điều khiển bay'})[role];
// Existing assignment screens query whether the optional fourth crew member joined.
const memberAdded=()=>false;
const operatorMembers=()=>[
  {id:'op01',code:'OP-01',name:'Nguyễn Nhật Quang'},
  {id:'op02',code:'OP-02',name:'Trần Minh Tú'}
];
document.addEventListener('click',e=>{
 const contact=e.target.closest('[data-staff-contact]');
 const {page,project,invalid}=view();
 if(contact&&page==='personnel'&&!invalid){
   const row=officeRows('personnel',project).find(([pid,code])=>pid===contact.dataset.pid&&code===contact.dataset.staffContact);
   if(!row)return;
   const [pid,code,name,role]=row;
   const email=(role==='Crew'?'crew'+code.slice(-2):code.toLowerCase())+'@example.test';
   return openDialog('Liên hệ thành viên',`<div class="stack"><h3>${esc(name)}</h3><div>${esc(projects.find(p=>p.id===pid).name)} – ${roleLabel(role)}</div><div class="between"><span>Thư điện tử mẫu</span><b>${email}</b></div><div class="between"><span>Điện thoại</span><span class="muted">Chưa cập nhật</span></div></div>`,contact);
 }
});
function officeRows(page,p){
  const {tasks,flights}=workload(p);
  if(page==='personnel'){
    const rows=[];
    for(const pr of scoped(p)){
      const roster=crewPreview.members(pr.id);
      // W17 is paginated per route. Only search rows that the preview has actually loaded.
      const pages=routesFor(pr.id).map(route=>{
        const rows=tasks.filter(t=>t.project===pr.id&&t.routeId===route.id);
        return {route,items:rows.slice(0,5),more:rows.length>5};
      });
      roster.forEach(member=>{
        const assigned=pages.flatMap(page=>page.items).filter(t=>t.crewId===member.userId);
        const current=assigned.find(t=>['OFFERED','ACCEPTED'].includes(crewPreview.taskState(t)))||assigned.find(t=>t.state==='SUBMITTED')||assigned[0];
        const detail=current?[current.id,crewPreview.taskName(current),crewPreview.states[crewPreview.taskState(current)]]:'Chưa thấy việc trong dữ liệu đã tải';
        const loaded=current?pages.find(page=>page.route.id===current.routeId):null;
        const scope=loaded?loaded.route.name:pages.map(page=>page.route.name).join(', ');
        const more=loaded?loaded.more:pages.some(page=>page.more);
        rows.push([pr.id,member.team,member.name,'Crew',detail,'crew',current?.id||'',scope+' – Trang 1'+(more?' (còn trang sau)':'')]);
      });
      const missions=flights.filter(f=>f.project===pr.id);
      for(const {id,code,name} of operatorMembers()){
        const f=missions.find(f=>f.operatorId===id&&!f.ready)||missions.find(f=>f.operatorId===id);
        rows.push([pr.id,code,name,'Drone Operator',f?[f.id,'Khảo sát tuyến']:'Chưa thấy chuyến bay trong dữ liệu đã tải','drone',f?.id||'']);
      }
    }
    return rows;
  }
  if(page==='retention'){
    const history=tasks.filter(t=>t.project!==east&&t.package&&crewPreview.taskState(t)==='CLOSED');
    return [...officeData.retention.filter(r=>belongs(p,r[0])),...history.map(t=>[t.project,t.package.id,'Hồ sơ nghiệm thu','Đã đóng',
      t.package.crew+' – Nghiệm thu lúc '+t.package.closedAt,'acceptance',t.package.id])];
  }
  if(page==='offline'){
    const recent=tasks.filter(t=>(t.project!==east||t.id==='CV-031')&&!t.package&&['SUBMITTED','OFFERED'].includes(t.state));
    return [...officeData.offline.filter(r=>belongs(p,r[0])),...recent.reverse().map(t=>[t.project,t.id,crewPreview.taskName(t),
      t.state==='SUBMITTED'?'Đã đồng bộ':'Chờ nhận việc',t.state==='OFFERED'?crewPreview.teams[t.crew]+' – Chưa nhận nhiệm vụ':crewPreview.teams[t.crew]+' – '+t.history.at(-1),'crew',t.id])];
  }
  return officeData[page].filter(r=>belongs(p,r[0]));
}
function officeStats(stats,label){
  return `<dl class="office-counts" aria-label="${label}">${stats.map(([name,value,tone=''])=>
    `<div><dt>${name}</dt><dd class="${tone}">${value}</dd></div>`).join('')}</dl>`;
}
function officeRelated(p,keys){
  return `<nav class="line office-related" aria-label="Truy cập nhanh">${keys.map(key=>link(key,pages[key],p.id,'','btn ghost')).join('')}</nav>`;
}
function personnelRecords(p,rows){
  return `<section class="panel office-staff"><div class="section-head"><h2>Danh bạ dự án</h2>
    ${p.id==='all'?'':`<span class="pill">${rows.length} thành viên</span>`}</div>
    <div class="office-staff-columns office-column-label">${officeSttHeading}<span>Thành viên</span><span class="office-staff-role">Vai trò</span><span>Trạng thái</span><span class="office-task-peek">Việc trong dữ liệu đã tải</span><span></span></div>
    ${rows.map(([pid,code,name,role,desc,key,ref,taskScope],i)=>{
      const project=projects.find(pr=>pr.id===pid);
      const initials=name.split(' ').slice(-2).map(word=>word[0]).join('');
      const open=ref?(key==='crew'?'Xem nhiệm vụ':'Xem chuyến bay'):'Mở '+pages[key];
      return `<details ${i===0?'open':''}><summary class="office-staff-columns">
        ${pmStt(i)}<span class="office-person"><span class="avatar" aria-hidden="true">${esc(initials)}</span><span><strong>${esc(name)}</strong>
        <small><span class="mono">${code}</span>${p.id==='all'?`<span>${esc(project.name)}</span>`:''}</small></span></span>
        <span class="pill office-staff-role ${role==='Crew'?'good':'info'}">${roleLabel(role)}</span>
        <span class="office-membership">Đang tham gia</span>
        <span class="office-task-peek">${Array.isArray(desc)?`<span class="mono">${esc(desc[0])}</span> ${esc(desc[1])}`:esc(desc)}</span>
        ${icon('chevron-down')}</summary>
        <div class="office-member-details between"><div>
          ${Array.isArray(desc)?`<div class="line"><b class="mono">${esc(desc[0])}</b><span>${esc(desc[1])}</span>${desc[2]?`<span class="pill">${esc(desc[2])}</span>`:''}</div>`:`<p>${esc(desc)}</p>`}
          ${taskScope?`<small class="muted">${esc(taskScope)}</small>`:''}</div>
          <div class="line"><button class="btn" data-pid="${pid}" data-staff-contact="${code}">Liên hệ</button>${link(key,open+' '+icon('arrow-up-right'),pid,ref,'btn ghost')}</div></div>
      </details>`;
    }).join('')}</section>`;
}
function archiveCounts(page,rows){
  const offline=page==='offline';
  const labels=offline?['Chờ nhận việc','Đã đồng bộ']:['Đã đóng','Lưu lịch sử'];
  return officeStats(labels.map(label=>[label,rows.filter(row=>row[3]===label).length]),offline?'Trạng thái nhiệm vụ':'Trạng thái hồ sơ');
}
function archiveRecords(page,p,rows){
  const offline=page==='offline';
  return `<section class="panel office-archive" data-pm-search="Tìm theo tên, mã hoặc trạng thái" data-pm-rows="details"><div class="section-head"><h2>${offline?'Nhiệm vụ ngoại tuyến':'Hồ sơ lưu trữ'}</h2></div>${officeCardHeading}
      ${rows.map(([pid,code,name,state,desc,key,ref],i)=>{
        const project=projects.find(pr=>pr.id===pid);
        const tone=state==='Chờ nhận việc'?'warn':state==='Lưu lịch sử'?'info':'good';
        return `<details ${i===0?'open':''}><summary>${pmStt(i)}<span class="ico-box">${icon(offline?'radio':'files')}</span>
          <span><strong>${esc(name)}</strong><small><span class="mono">${code}</span>${p.id==='all'?` <span>${esc(project.name)}</span>`:''}</small></span>
          <span class="pill ${tone}">${state}</span>${icon('chevron-down')}</summary>
          <div class="between office-archive-details"><p>${esc(desc)}</p>${link(key,'Mở '+pages[key]+' '+icon('arrow-up-right'),pid,ref,'btn ghost')}</div>
        </details>`;
      }).join('')}</section>
    ${officeRelated(p,offline?['crew','results','calendar']:['acceptance','packages','audit'])}`;
}
function researchChart(counts){
  const labels=['Phát hiện đúng','Phát hiện sai','Bỏ sót'];
  const tones=['good','bad','warn'];
  const total=counts.reduce((sum,n)=>sum+n,0);
  return `<div class="office-result-track" aria-hidden="true">${counts.map((value,i)=>`<span style="--result:var(--${tones[i]});width:${total?value/total*100:0}%"></span>`).join('')}</div>
    <dl class="office-result-legend">${counts.map((value,i)=>
      `<div class="${tones[i]}"><dt>${labels[i]}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}
function researchRecords(p,rows){
  if(p.id!=='all'){
    const [pid,code,name,state,,key,ref,counts]=rows[0];
    const total=counts.reduce((sum,n)=>sum+n,0);
    return `<div class="office-research-layout"><section class="panel office-sample"><div class="section-head"><h2>Mẫu thực nghiệm</h2></div>
      <div class="office-experiment"><div class="between"><div class="line"><span class="ico-box">${icon('scan-line')}</span><div><h3>${name}</h3><span class="mono">${code}</span></div></div><span class="pill good">${state}</span></div>
      <dl class="office-sample-size between"><dt>Số khung hình</dt><dd>${total}</dd></dl>
      <div class="line">${link(key,'Mở thẩm định AI '+icon('arrow-up-right'),pid,ref,'btn ghost')}${link('drone','Chuyến bay',p.id,'','btn ghost')}</div></div></section>
      <section class="panel office-research-chart"><div class="section-head"><h2>Phân tích kết quả</h2></div>
        <div class="office-experiment">${researchChart(counts)}</div></section></div>`;
  }
  return `<section class="panel office-experiments" data-pm-search="Tìm theo tên dự án hoặc mã thực nghiệm" data-pm-rows=".office-experiment"><div class="section-head"><h2>Kết quả đánh giá theo dự án</h2></div>${officeCardHeading}
    ${rows.map(([pid,code,name,state,,key,ref,counts],i)=>{
      const project=projects.find(pr=>pr.id===pid);
      const total=counts.reduce((sum,n)=>sum+n,0);
      return `<article class="office-experiment office-numbered-card">${pmStt(i)}<div><div class="between"><div><h3>${esc(project.name)} <span class="mono">${code}</span></h3>
        <small>${name} <span class="office-frame-count">${total} khung hình</span></small></div><span class="pill good">${state}</span></div>
        ${researchChart(counts)}${link(key,'Mở thẩm định AI '+icon('arrow-up-right'),pid,ref,'btn ghost')}</div></article>`;
    }).join('')}</section>${officeRelated(p,['drone'])}`;
}
function remainingWork(p,s){
  const taskTone={OFFERED:'warn',ACCEPTED:'good',DECLINED:'bad'};
  const remaining=[
    ...s.pendingTasks.map(t=>{
      const state=crewPreview.taskState(t);
      return {id:t.id,title:crewPreview.taskName(t),due:t.package?.due||t.due,key:'crew',status:crewPreview.states[state],tone:taskTone[state]||'info'};
    }),
    ...s.pendingFlights.map(f=>({id:f.id,title:'Chuyến bay',due:f.due,key:'drone',status:'Chờ đủ độ phủ',tone:'info'}))
  ].sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
  return `<section class="panel office-remaining"><div class="section-head"><div class="line"><h2>Việc còn lại</h2><span class="pill">${remaining.length}</span></div></div>
    ${remaining.length?`<div class="office-remaining-columns office-column-label">${officeSttHeading}<span>Công việc</span><span class="office-remaining-due">Hạn</span><span>Trạng thái</span><span></span></div>
      ${remaining.map(({id,title,due,key,status,tone},i)=>{
        const [date,time]=due?.split('T')||[];
        return `<a class="office-remaining-columns office-remaining-row" href="${url(key,p.id,id)}">${pmStt(i)}<span><strong>${esc(title)}</strong><small><span class="mono">${id}</span></small></span>
          ${date?`<time datetime="${due}">${date.split('-').reverse().join('/')}${time?` <span>${time.slice(0,5)}</span>`:''}</time>`:'<small>Chưa có hạn</small>'}
          <span class="office-work-status ${tone}">${esc(status)}</span>${icon('chevron-right')}</a>`;
      }).join('')}`:'<p class="empty">Không có công việc còn lại.</p>'}</section>`;
}
function reportPanel(p){
  if(p.id==='all')return projectBreakdown()+officeRelated(p,['calendar']);
  const s=workload(p);
  const pct=s.total?Math.round(s.done/s.total*100):0;
  const comparison=[
    {name:'Đội hiện trường',label:'đã nộp',value:s.submitted,total:s.tasks.length,key:'crew'},
    {name:'Chuyến bay',label:'đủ dữ liệu',value:s.ready,total:s.flights.length,key:'drone'}
  ];
  return `<div class="office-report-layout"><section class="panel office-report-main">
    <div class="section-head"><h2>Tiến độ công việc</h2></div>
    <div class="office-report-total">${s.total?`<div class="office-report-figure"><strong>${s.done}</strong><span>/ ${s.total}</span></div>
      <small>Đã nộp hoặc đủ dữ liệu</small>
      <div class="office-progress-track" aria-hidden="true"><span style="width:${pct}%"></span></div>`:'<small>Chưa có việc</small>'}</div>
    </section>
    <section class="panel office-report-comparison"><div class="section-head"><h2>Tiến độ theo hoạt động</h2></div>
      ${comparison.map(({name,label,value,total,key})=>`<a class="office-report-row" href="${url(key,p.id)}">
        <div><div class="between"><h3>${name}</h3><small>${total?`${value} / ${total} ${label}`:'Chưa có việc'}</small></div>
          ${total?`<div class="office-progress-track" aria-hidden="true"><span style="width:${value/total*100}%"></span></div>`:''}
        </div>${icon('arrow-up-right')}</a>`).join('')}</section></div>
    ${remainingWork(p,s)}${officeRelated(p,['calendar','audit'])}`;
}
function office(page,p){
  const head=(action='',sub=p.name,detail='')=>`<div class="page-head"><div><h1>${pages[page]}</h1>${sub?`<p class="muted office-heading-context"><span>${esc(sub)}</span>${detail?`<span>${esc(detail)}</span>`:''}</p>`:''}</div>${action}</div>`;
  let body;
  if(page==='personnel'){
    const rows=officeRows(page,p);
    const roles=['Crew','Drone Operator'];
    const counts=p.id==='all'?'':officeStats(roles.map(role=>[roleLabel(role),rows.filter(row=>row[3]===role).length]),'Vai trò trong dự án');
    body=`${head(counts)}
      <div class="staff-tools"><div class="office-search">${icon('search')}<input id="staff-query" type="search" placeholder="Tìm theo tên hoặc mã" aria-label="Tìm thành viên"></div>
      <select id="staff-role" aria-label="Vai trò"><option value="">Tất cả vai trò</option>${roles.map(role=>`<option value="${role}">${roleLabel(role)}</option>`).join('')}</select></div>
      <div id="staff-list">${personnelRecords(p,rows)}</div>${officeRelated(p,['crew','drone','calendar'])}`;
  }else if(page==='notifications'){
    const list=jobs.filter(j=>belongs(p,j[0]));
    const unread=list.filter(j=>!readNotifications.has(j[1]+j[2])).length;
    const open=list.filter(stillOpen).length;
    body=`${head(`<button class="btn" data-read-all ${unread?'':'disabled'}>${icon('check')} Đánh dấu tất cả đã đọc</button>`)}
      <section class="panel office-notice-list office-notifications" data-pm-search="Tìm theo thông báo, mã hoặc dự án" data-pm-rows=".work-row">
        <div class="section-head"><h2 tabindex="-1">Hộp thông báo</h2>
          <div class="office-notice-summary"><span class="${unread?'office-unread-count':''}"><strong>${unread}</strong> chưa đọc / ${list.length}</span><span><strong>${open}</strong> cần xử lý</span></div></div>
        ${list.length?officeCardHeading+list.map((j,i)=>workRow(j,i,true)).join(''):'<p class="empty">Chưa có thông báo.</p>'}</section>${officeRelated(p,['overview','calendar'])}`;
  }else if(page==='profile'){
    body=`${head('','')}<div class="office-profile-layout"><div class="stack"><section class="panel office-person-card">
      <div class="line"><span class="avatar" aria-hidden="true">HA</span><div><h2>Hoàng Anh</h2><div class="muted">Chỉ huy trưởng</div></div></div>
      <dl><div><dt>Đơn vị</dt><dd>Bê tông Hoàng Hải</dd></div><div><dt>Vai trò</dt><dd>Quản lý dự án</dd></div></dl>
      ${link('projects','Danh mục dự án '+icon('arrow-up-right'),p.id,'','btn ghost')}</section>${p.id==='all'?'':progressCard(p)}</div>
      <section class="panel office-profile-projects" data-pm-search="Tìm theo tên hoặc mã dự án" data-pm-rows=".office-project-row"><div class="section-head"><h2>Quyền truy cập dự án</h2></div>
      <div class="office-project-columns office-column-label">${officeSttHeading}<span>Dự án / Bảo hành</span><span></span></div>
      ${scoped(p).map((pr,i)=>`<a class="office-project-columns office-project-row" href="${url('overview',pr.id)}">${pmStt(i)}<div><div class="line"><strong>${esc(pr.name)}</strong><span class="mono">${pr.code}</span></div>
        <small>${pr.length} <span>Bảo hành đến ${pr.end}</span></small></div>${icon('arrow-up-right')}</a>`).join('')}</section></div>`;
  }else if(page==='reports'){
    body=head('',p.name,p.id==='all'?'':'Cập nhật lúc '+snapshotTime.format(summaries[p.id].updatedAt))+reportPanel(p);
  }else{
    const rows=officeRows(page,p);
    body=head(rows.length&&p.id!=='all'&&['offline','retention'].includes(page)?archiveCounts(page,rows):'')+(!rows.length?empty('Chưa có dữ liệu trong dự án này.',link('projects','Xem dự án',p.id)):
      page==='research'?researchRecords(p,rows):archiveRecords(page,p,rows));
  }
  return `${officeStyle}<div class="pm-office office-${page}">${body}</div>`;
}
document.addEventListener('click',e=>{
  const t=e.target.closest('button,a');if(!t)return;
  if(t.hasAttribute('data-quick'))showCreate(t);
  if(t.dataset.projectDetail){
    const p=scoped(view().project).find(pr=>pr.id===t.dataset.projectDetail);
    if(p)openDialog(p.name,`<div class="stack"><div class="between"><span class="mono">${p.code}</span><span class="pill good">Đang bảo hành</span></div>
      <div class="between"><b>${p.route}</b><span>${p.length}</span></div><p>Bảo hành đến ${p.end}</p>
      ${progressCard(p)}<div class="line">${projectLinks(p)}${link('map','Bản đồ tuyến',p.id)}</div></div>`,t);
  }
  if(t.dataset.read)readNotifications.add(t.dataset.read);
  if(t.hasAttribute('data-read-all')){
    jobs.filter(j=>belongs(view().project,j[0])).forEach(j=>readNotifications.add(j[1]+j[2]));render();
    main.querySelector('.office-notifications h2')?.focus({preventScroll:true});
  }
});
registerPM(['overview'],overview);
registerPM(['projects'],projectPage);
registerPM(['personnel','offline','retention','research','reports','notifications','profile'],office);


document.addEventListener('input',e=>{
 if(!e.target.matches('#staff-query,#staff-role'))return;
 const p=view().project,query=simplified($('#staff-query').value),role=$('#staff-role').value;
 const rows=officeRows('personnel',p).filter(([,code,name,state])=>
   (!role||role===state)&&simplified([code,name].join(' ')).includes(query));
 $('#staff-list').innerHTML=rows.length?personnelRecords(p,rows):`<div class="panel empty" role="status">Không có thành viên phù hợp.</div>`;
});
