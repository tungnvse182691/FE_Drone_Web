'use strict';
const inbox=[
  {id:'HS-017',ready:false,suggestedOutcome:'NEEDS_EVIDENCE',defectIds:['DF-015'],evidenceIds:['E17'],title:'Nứt mặt đường bê tông',pid:'kenh-dong',reports:[
    {id:'R17',routeId:'KD-MAIN',point:'P-084',gps:'10.77000, 106.70000',accuracy:8,defect:'DF-015',photos:[0,1,2]},
    {id:'R18',routeId:'KD-MAIN',point:'P-085',gps:'10.77020, 106.70000',accuracy:9,photos:[]}]},
  {id:'HS-021',ready:true,suggestedOutcome:'CONFIRMED',defectIds:['DF-023'],evidenceIds:['E21'],title:'Hư hỏng cục bộ tại mép đường',pid:'kenh-dong',reports:[
    {id:'R21',routeId:'KD-MAIN',point:'P-091',gps:'10.77220, 106.70420',accuracy:6,defect:'DF-023',photos:[2,1,0],failed:1}]},
  {id:'HS-024',ready:false,title:'Bong tróc bề mặt',pid:'kenh-dong',reports:[
    {id:'R24',routeId:null,candidateRouteIds:['KD-MAIN','KD-NE'],point:'P-096',photos:[1,0,2],gps:'10.77022, 106.70017',accuracy:10}]},
  {id:'HS-026',ready:true,suggestedOutcome:'NO_DEFECT',defectIds:[],evidenceIds:['E26'],title:'Kiểm tra vệt tối trên mặt đường',pid:'kenh-dong',reports:[
    {id:'R26',routeId:'KD-MAIN',point:'P-098',photos:[2],gps:'10.77034, 106.70025',accuracy:8,noDefect:true}]}
];
const inboxFilters=new Map();
function currentFilters(p){
  if(!inboxFilters.has(p.id))inboxFilters.set(p.id,{q:'',tab:'all',mode:'normal'});
  return inboxFilters.get(p.id);
}
const caseOutcomes={CONFIRMED:'Đã xác nhận hư hỏng',NO_DEFECT:'Không phát hiện hư hỏng',NEEDS_EVIDENCE:'Cần bổ sung bằng chứng'};
function ready(item){
  return item.ready===true&&item.evidenceIds?.length>0&&
    (item.suggestedOutcome==='CONFIRMED'&&item.defectIds.length>0||item.suggestedOutcome==='NO_DEFECT'&&!item.defectIds.length);
}
function statusOf(item){return item.conclusion?['Đã kết luận','good']:item.request?['Chờ bổ sung','warn']:ready(item)?['Sẵn sàng kết luận','good']:['Chờ xác minh','warn']}
const inboxPoints=i=>i.reports.filter(r=>r.defect||r.noDefect).length;
function inboxMeter(i){
  return `<span class="inbox-meter" aria-hidden="true">${i.reports.map(r=>`<i class="${r.defect||r.noDefect?'is-ready':''}"></i>`).join('')}</span>`;
}
function inboxRows(p){
  const f=currentFilters(p);
  if(f.mode==='error')return '<div class="empty" role="alert"><h3>Không tải được hàng chờ</h3><button class="btn" data-scenario="normal">Thử lại</button></div>';
  if(f.mode==='denied')return '<div class="empty"><h3>Bạn chưa có quyền xem hồ sơ</h3><button class="btn" data-scenario="normal">Về dữ liệu mẫu</button></div>';
  const rows=inbox.filter(i=>belongs(p,i.pid));
  if(!rows.length||f.mode==='empty')return '<div class="empty">Chưa có hồ sơ xác minh</div>';
  const filtered=rows.filter(item=>simplified([item.id,item.title,...item.reports.map(r=>r.id)].join(' ')).includes(simplified(f.q))&&
    (f.tab==='all'||(item.conclusion?'closed':ready(item)?'ready':'waiting')===f.tab));
  return filtered.map((i,index)=>{
    const [state,tone]=statusOf(i);
    return `<a href="${url('case',i.pid,i.id)+(p.id==='all'?'&from=all':'')}" class="inbox-row row" aria-label="Xem ${i.id}">
      ${pmStt(index)}<div class="inbox-record"><span class="mono">${i.id}</span><b>${esc(i.title)}</b>${p.id==='all'?`<small>${esc(projects.find(pr=>pr.id===i.pid).name)}</small>`:''}</div>
      <div class="inbox-progress"><b>${inboxPoints(i)} / ${i.reports.length}</b><small>điểm sẵn sàng</small>${inboxMeter(i)}</div>
      <span class="pill ${tone}">${state}</span>${icon('chevron-right')}</a>`;
  }).join('')||'<div class="empty"><h3>Không tìm thấy hồ sơ</h3><button class="btn" data-clear-inbox>Xóa bộ lọc</button></div>';
}
const inboxStyle=`<style>
.case-heading .line{margin-top:8px}
.case-heading .mono{color:var(--brand)}
.case-workspace,.inbox-workspace{grid-template-columns:minmax(0,1.85fr) minmax(245px,1fr);align-items:start}
.case-workspace .section-head,.inbox-workspace .section-head{padding-block:15px}
.case-workspace .line>.verify-choice{flex:1 1 100%;width:100%;min-width:0}
.case-workspace .verify-choice .map-box{height:245px}
.case-workspace .verify-choice .pin{width:auto;padding-inline:8px;border-radius:15px}
.case-workspace .item{padding-block:0}
.case-workspace summary{display:grid;grid-template-columns:28px 46px minmax(0,1fr) auto 18px;align-items:center;gap:10px;min-height:67px;padding-block:8px}
.case-workspace summary::-webkit-details-marker{display:none}
.case-workspace summary>svg{width:18px;color:var(--muted)}
.case-workspace summary:hover{color:var(--brand)}
.case-workspace details[open] summary>svg{transform:rotate(180deg)}
.case-workspace .case-report-label{display:grid;gap:3px}
.case-workspace .case-report-label small{color:var(--muted)}
.case-workspace .case-report-cover{display:grid;place-items:center;aspect-ratio:1;background:var(--soft);border-radius:8px;overflow:hidden;color:var(--muted)}
.case-workspace .case-report-cover img{display:block;width:100%;height:100%;object-fit:cover}
.case-workspace details>.stack{padding:9px 0 18px 94px;gap:12px}
.case-workspace .thumbs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.case-workspace .photo{width:100%;max-width:none}
.case-workspace .photo img{aspect-ratio:1.45}
.case-workspace .case-location{justify-content:flex-start;color:var(--muted)}
.case-workspace .case-location .mono{color:var(--ink)}
.case-workspace .case-location svg{width:16px;height:16px}
.case-workspace .case-empty{display:flex;align-items:center;gap:9px;background:var(--soft);border-radius:9px;padding:12px;color:var(--muted)}
.case-workspace .case-empty svg{flex:none;color:var(--warn)}
.case-workspace .case-decision .case-score{font-size:23px;letter-spacing:-.025em}
.case-workspace .case-decision .case-score small{font-size:13px;color:var(--muted);letter-spacing:normal;font-weight:500}
.case-workspace .case-decision .case-path{display:grid;gap:8px;border-top:1px solid var(--line);padding-top:10px}
.case-workspace .case-decision .case-path .btn{justify-self:start}
.inbox-workspace .inbox-list-top{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.inbox-workspace .inbox-list-top .segment{justify-self:start}
.inbox-workspace .inbox-record{display:grid;gap:2px;min-width:0}
.inbox-workspace .inbox-record .mono{color:var(--brand);font-size:12px}
.inbox-workspace .inbox-record small,.inbox-workspace .inbox-progress small{color:var(--muted);font-size:12px}
.inbox-workspace .inbox-progress{display:grid;gap:2px;line-height:1.35;font-variant-numeric:tabular-nums}
.inbox-workspace .inbox-row{display:grid;grid-template-columns:28px minmax(0,1fr) 95px 106px 15px;gap:10px;min-height:70px;padding:10px 14px;border-top:1px solid var(--line);align-items:center}
.inbox-workspace a.inbox-row:hover{background:var(--soft)}
.inbox-workspace .inbox-row .pill{justify-self:start;text-align:center;white-space:normal}
.inbox-workspace .inbox-row>svg{width:15px;color:var(--muted)}
.inbox-workspace .inbox-table-head{min-height:0;padding-block:7px;background:var(--soft);color:var(--muted);font-size:12px}
.inbox-meter{display:flex;gap:4px;max-width:115px}
.inbox-meter i{display:block;flex:1;height:4px;border-radius:4px;background:var(--line)}
.inbox-meter i.is-ready{background:var(--good)}
.case-workspace .inbox-stt-head,.inbox-workspace .inbox-stt-head{color:var(--muted);font-size:12px;font-weight:650}
.case-workspace .inbox-stt-head{background:var(--soft);padding:6px 15px}
.inbox-workspace .inbox-point{display:grid;grid-template-columns:28px 24px minmax(0,1fr) 15px;align-items:center;gap:8px;padding-block:8px;border-bottom:1px solid var(--line)}
.inbox-workspace .inbox-point svg{width:14px;color:var(--brand)}
.inbox-workspace .inbox-point small{display:block;color:var(--muted)}
.inbox-workspace #inbox-peek .thumbs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.inbox-workspace #inbox-peek .photo{width:100%;max-width:none}
.inbox-workspace #inbox-peek .photo img{aspect-ratio:1.20}
.inbox-workspace:has(#inbox-peek:empty){grid-template-columns:minmax(0,1fr)}
@container workspace (max-width:720px){
  .inbox-workspace,.case-workspace{grid-template-columns:minmax(0,1fr)}
}
@container workspace (max-width:520px){
  .inbox-workspace .segment{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%;text-align:center}
  .inbox-workspace .segment button,.case-workspace .btn{min-height:44px}
  .inbox-workspace .inbox-row{grid-template-columns:28px minmax(0,1fr) 100px 15px;gap:7px}
  .inbox-workspace .inbox-row .inbox-progress{grid-row:2;grid-column:2/4;grid-template-columns:auto 1fr 70px;gap:5px;align-items:center}
  .inbox-workspace .inbox-row .pill,.inbox-workspace .inbox-table-head span:last-child{justify-self:end}
  .inbox-workspace .inbox-table-head .inbox-progress-head{display:none}
  .case-workspace summary{gap:7px;grid-template-columns:28px 33px minmax(0,1fr) minmax(0,84px) 15px}
  .case-workspace details>.stack{padding-left:0}
  .case-workspace .line>.btn{flex:auto}
  .case-workspace .case-location{gap:6px}
}
</style>`;
function queuePage(page,p){
  const f=currentFilters(p);
  return `<div class="page-head"><div><h1>${pages.queue}</h1><p class="muted">${esc(p.name)}</p></div>${link('map',icon('map')+' Xem bản đồ',p.id)}</div>
  ${inboxStyle}<div class="split inbox-workspace"><section class="panel"><div class="section-head inbox-list-top">
  <label><input type="search" placeholder="Tìm mã hồ sơ, báo cáo…" id="search" aria-label="Tìm hồ sơ" value="${esc(f.q)}"></label>
  <div class="segment" role="group" aria-label="Trạng thái hồ sơ">${[['all','Tất cả'],['waiting','Chờ xác minh'],['ready','Sẵn sàng'],['closed','Đã kết luận']].map(([key,name])=>`<button data-inbox-tab="${key}" aria-pressed="${f.tab===key}">${name}</button>`).join('')}</div></div>
  <div class="inbox-row inbox-table-head" aria-hidden="true"><span>STT</span><span>Hồ sơ</span><span class="inbox-progress-head">Tiến độ</span><span>Trạng thái</span></div>
  <div id="rows">${inboxRows(p)}</div></section><aside class="stack" id="inbox-peek"></aside></div>
  <details class="muted"><summary>Trạng thái thử nghiệm</summary><div class="line">${[['normal','Có hồ sơ'],['empty','Danh sách trống'],['error','Lỗi tải'],['denied','Thiếu quyền']].map(([key,name])=>`<button class="btn" data-scenario="${key}">${name}</button>`).join('')}</div></details>`;
}
// W37 selection belongs to the preview until a result identifies the source route.
function verificationPoint(){
  const item=inbox.find(i=>i.reports.some(r=>r.id==='R24'));
  return {item,point:item?.reports.find(r=>r.id==='R24')};
}
function verificationRequest(projectId){
  const q=new URLSearchParams(location.hash.split('?')[1]);
  const {item,point}=verificationPoint(),routeId=q.get('routeId');
  if(q.get('target')!=='R24'||!point||point.job||point.routeId||item.conclusion||item.pid!==projectId||
     item.id!==q.get('caseId')||!point.candidateRouteIds.includes(routeId)||point.previewRoute!==routeId)return null;
  return {routeId,targets:[{caseId:item.id,reportId:point.id,pointId:point.point}],label:[item.id,point.id,point.point].join(' – ')};
}
function reserveVerification(routeId,[target],jobId){
  const {item,point}=verificationPoint();
  if(!point||item.conclusion||point.routeId||point.job||item.id!==target.caseId||point.id!==target.reportId||
     point.point!==target.pointId||!point.candidateRouteIds.includes(routeId))return false;
  point.job={id:jobId,routeId};
  return true;
}
function routeChoice(r){
  const {item}=verificationPoint();
  if(r.job)return `<div class="stack"><strong>Chờ kết quả từ ${esc(r.job.id)}</strong><span>${esc(routeById(r.job.routeId).name)}</span>
    <button class="btn" data-verify-result>Nạp kết quả xác minh mẫu</button></div>`;
  const routes=routesFor(item.pid).filter(t=>r.candidateRouteIds.includes(t.id));
  const route=routes.find(t=>t.id===r.previewRoute);
  const q=route?'&'+new URLSearchParams({caseId:item.id,target:r.id,routeId:route.id}):'';
  return `<div class="stack verify-choice"><label class="field">Tuyến cần xác minh<select id="verify-route">
    <option value="">Chọn tuyến để xem trước</option>${routes.map(t=>`<option value="${t.id}" ${t===route?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label>
    <p class="muted">Chỉ có thể gắn lỗi khi đã nhận kết quả xác minh đúng tuyến.</p>
    ${route?`<div><strong>${esc(route.name)}</strong><small> ${lengthOf(route).toLocaleString('vi-VN')} m</small></div>
      ${mapBlock(item.pid,route.id,false)}
      <div class="line"><a class="btn primary" data-verify-crew href="${url('crew',item.pid,'new')+q}">Giao đội xác minh</a>
      ${route.id==='KD-MAIN'?`<a class="btn" data-verify-drone href="${url('drone',item.pid,'new')+q}">Giao chuyến bay</a>`:'<small>Tuyến chưa có cấu hình dải bay.</small>'}</div>`:''}</div>`;
}
document.addEventListener('change',event=>{
  if(event.target.id!=='verify-route')return;
  const {point}=verificationPoint();
  point.previewRoute=event.target.value;
  render();
  $('#verify-route')?.focus({preventScroll:true});
});
document.addEventListener('click',event=>{
  if(!event.target.closest('[data-verify-result]'))return;
  const {point,item}=verificationPoint();
  if(!point?.job||item.id!==view().id||point.routeId)return;
  // Simulate a fresh verification read, independent of the PM's preview selection.
  const task=crewPreview.tasks.find(t=>t.id===point.job.id);
  const job=task||pmFlights.find(m=>m.id===point.job.id);
  const target=job?.verificationTargets?.find(t=>t.caseId===item.id&&t.reportId===point.id&&t.pointId===point.point);
  const results=[
    {pointId:'P-096',routeId:'KD-MAIN',evidenceId:'E24-1'},
    {pointId:'P-096',routeId:'KD-NE',evidenceId:'E24-2'}
  ];
  const result=results.find(r=>r.pointId===target?.pointId&&r.routeId===(task?.routeId||job?.geometry?.routeId));
  if(!result||job.project!==item.pid||result.routeId!==point.job.routeId){
    return toast('Kết quả chưa xác định đúng tuyến. Cần kiểm tra lại điểm phản ánh.');
  }
  if(task){task.state='SUBMITTED';task.history.push('Đội đã nộp kết quả xác minh mẫu')}
  point.verified=result;
  point.routeId=result.routeId;
  render();
});
function sameRouteDefects(projectId,report){
  return defects.filter(d=>report.routeId&&d.projectId===projectId&&d.routeId===report.routeId);
}
function reportCard(r,index,open,locked){
  const label=r.noDefect?'Không có lỗi':r.defect?'Đã gắn lỗi':!r.routeId?(r.job?'Chờ kết quả':'Chọn tuyến'):r.photos.length?'Cần phân loại':'Thiếu bằng chứng';
  return `<details class="item" ${open?'open':''}><summary>${pmStt(index)}<span class="case-report-cover" aria-hidden="true">${r.photos.length?`<img src="${images[r.photos[0]]}" alt="">`:icon('image')}</span>
    <span class="case-report-label"><b>Báo cáo <span class="mono">${r.id}</span></b><small>${r.point} / ${r.photos.length} ảnh</small></span>
    <span class="pill ${r.defect||r.noDefect?'good':'warn'}">${label}</span>${icon('chevron-down')}</summary>
    <div class="stack"><div class="line case-location">${icon('map-pin')}<span>${r.gps?`${r.gps} (±${r.accuracy} m)`:'Thiếu GPS'}</span></div>
    ${r.verified?'<strong class="good">Đã xác minh trên '+esc(routeById(r.routeId).name)+'</strong>':''}
    ${r.photos.length?`<div class="thumbs">${r.photos.map((src,i)=>evidence(src,`Xem ảnh ${i+1} của ${r.id}`).replace('<button ',i===r.failed?'<button data-failed="1" ':'<button ')).join('')}</div>`:`<div class="case-empty">${icon('image')}<span>Chưa có ảnh xác minh cho điểm này.</span></div>`}
    <div class="line">${r.defect?link('defects',r.defect,east,r.defect):''}
    ${locked||r.noDefect?'':!r.routeId?routeChoice(r):r.photos.length?`<button class="btn ${r.defect?'':'primary'}" data-source="${r.id}">${r.defect?'Tách thành lỗi mới':'Gắn hoặc tạo lỗi'}</button>`:`<a class="btn primary" href="${url('crew',east,'new')}&target=R18">Giao xác minh</a>`}
    ${r.id==='R17'&&!locked?'<button class="btn" data-compare>Đối chiếu phản ánh</button>':''}</div></div></details>`;
}
function casePage(page,p,id){
  const item=inbox.find(i=>i.pid===p.id&&i.id===id);
  if(!item)return `<div class="panel empty"><h1>Không tìm thấy hồ sơ</h1>${link('queue','Về hàng chờ',p.id)}</div>`;
  const [label,tone]=statusOf(item);
  const active=Math.max(0,item.reports.findIndex(r=>!r.defect&&!r.noDefect));
  return `${link('queue',icon('arrow-left')+' Xác minh phản ánh',new URLSearchParams(location.hash.split('?')[1]).get('from')==='all'?'all':p.id,'','btn ghost')}
    ${inboxStyle}<div class="page-head case-heading"><div><h1>${item.title}</h1><div class="line muted"><span class="mono">${item.id}</span><span>${esc(item.reports.length===1&&item.reports[0].routeId?routeById(item.reports[0].routeId).name:p.name)}</span><span class="pill ${tone}">${label}</span></div></div></div>
    <div class="split case-workspace"><section class="panel"><div class="section-head"><h2>Báo cáo trong hồ sơ</h2><span class="muted">${item.reports.length} báo cáo</span></div><div class="inbox-stt-head">STT</div>${item.reports.map((r,i)=>reportCard(r,i,i===active,item.conclusion)).join('')}</section>
    <aside class="panel case-decision"><div class="section-head"><h2>Kết luận hồ sơ</h2></div><div class="pad stack"><div><strong class="case-score">${inboxPoints(item)} / ${item.reports.length} <small>điểm sẵn sàng</small></strong>${inboxMeter(item)}</div>
    ${item.conclusion?`<p class="good">${caseOutcomes[item.suggestedOutcome]}</p><p>${esc(item.conclusion)}</p>${item.suggestedOutcome==='CONFIRMED'?link('publication','Xem tiến độ công bố',p.id):''}`:`${item.request?`<p class="warn">Đang chờ bổ sung</p><p>${esc(item.request)}</p>`:ready(item)?`<p>${caseOutcomes[item.suggestedOutcome]}</p>`:'<p class="muted">Hoàn tất xác minh các điểm còn thiếu.</p>'}
    ${item.suggestedOutcome==='NEEDS_EVIDENCE'&&!item.request?'<button class="btn primary" data-more-evidence>Yêu cầu bổ sung</button>':''}<button class="btn ${ready(item)?'primary':''}" data-conclude ${ready(item)?'':'disabled'}>Xem kết luận mẫu</button>`}
    <div class="case-path">${link('map',icon('map')+' Mở bản đồ tuyến',p.id,'','btn ghost')}</div></div></aside></div>`;
}
function inboxSummary(){
  const side=$('#inbox-peek');if(!side)return;
  const ids=Array.from(document.querySelectorAll('#rows a.row'),a=>new URLSearchParams(a.hash.split('?')[1]).get('id'));
  const visible=inbox.filter(x=>ids.includes(x.id));
  if(!visible.length){side.innerHTML='';return}
  const missing=visible.flatMap(item=>item.reports.filter(r=>!r.defect&&!r.noDefect).map(r=>({item,r})));
  const first=visible[0].reports.find(r=>r.photos.length);
  const origin=view().project.id==='all'?'&from=all':'';
  side.innerHTML=`<section class="panel pad stack inbox-priority"><div class="between"><h2>Điểm cần xử lý</h2><span class="pill ${missing.length?'warn':'good'}">${missing.length}</span></div>
    ${missing.length?'<div class="inbox-stt-head">STT</div>':''}${missing.map(({item,r},index)=>`<a href="${url('case',item.pid,item.id)+origin}" class="inbox-point">${pmStt(index)}${icon('map-pin')}<div><b>${r.id} / ${r.point}</b><small>${item.id} / ${!r.photos.length?'Thiếu ảnh xác minh':r.job?'Chờ kết quả':r.routeId?'Chưa gắn lỗi':'Chưa xác định tuyến'}</small></div>${icon('chevron-right')}</a>`).join('')||'<p class="good">Không còn điểm cần xử lý.</p>'}</section>
    ${first?`<section class="panel pad stack"><div class="between"><h3>Ảnh hiện trường</h3><span class="mono">${first.id}</span></div><div class="thumbs">${first.photos.map((src,i)=>evidence(src,first.id+' – Ảnh '+(i+1)).replace('<button ',i===first.failed?'<button data-failed="1" ':'<button ')).join('')}</div>
    <small class="muted">${first.gps?`${esc(first.gps)} (±${first.accuracy} m)`:'Thiếu GPS'}</small><a href="${url('case',visible[0].pid,visible[0].id)+origin}" class="btn">Mở ${visible[0].id}</a></section>`:''}`;
}
window.addEventListener('pm-render',inboxSummary);
registerPM(['queue'],queuePage);registerPM(['case'],casePage);
document.addEventListener('input',e=>{
  if(e.target.id==='search'){
    const p=view().project;
    currentFilters(p).q=e.target.value;$('#rows').innerHTML=inboxRows(p);inboxSummary();
  }
  if(e.target.id==='source-type'){
    $('#target-group select').disabled=$('#target-group').hidden=e.target.value!=='link';$('#type-group').hidden=e.target.value==='link';
  }
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset,{project:p,id,page}=view();
  if(page==='queue'){
    const f=currentFilters(p);
    if(d.inboxTab){f.tab=d.inboxTab;render()}
    if(d.clearInbox!==undefined){inboxFilters.delete(p.id);render()}
    if(d.scenario){f.mode=d.scenario;$('#rows').innerHTML=inboxRows(p);inboxSummary()}
  }
  if(page!=='case')return;
  const item=inbox.find(i=>i.pid===p.id&&i.id===id);if(!item||item.conclusion)return;
  if(d.moreEvidence!==undefined&&item.suggestedOutcome==='NEEDS_EVIDENCE'&&!item.request){
    openDialog('Yêu cầu bổ sung cho '+id,`<form class="stack" id="request-form"><p>Hồ sơ vẫn mở để tiếp tục xác minh.</p><label class="field">Bằng chứng cần bổ sung<textarea name="reason" required rows="3"></textarea></label><button class="btn primary">Lưu yêu cầu mẫu</button></form>`,b);
  }
  if(d.conclude!==undefined&&ready(item)){
    openDialog('Kết luận '+id,`<form class="stack" id="conclude-form"><p>${caseOutcomes[item.suggestedOutcome]} ${item.defectIds.join(', ')}</p><label class="field">Lý do kết luận<textarea name="reason" required rows="3"></textarea></label><p class="muted">Chưa gửi kết luận. ${item.suggestedOutcome==='CONFIRMED'?'Công bố riêng cho từng phản ánh khi đủ điều kiện.':'Hồ sơ không gắn lỗi sửa chữa.'}</p><button class="btn primary">Lưu kết luận mẫu</button></form>`,b);
  }
  if(d.source){
    const r=item.reports.find(r=>r.id===d.source);
    if(!r?.photos.length||!r.routeId||r.noDefect)return;
    const available=sameRouteDefects(p.id,r);
    const canLink=!r.defect&&available.length>0;
    openDialog('Xử lý điểm '+r.point,`<form class="stack" id="source-form" data-report="${r.id}">
      <label class="field">Cách xử lý<select name="action" id="source-type">${r.defect?'<option value="split">Tách thành lỗi mới</option>':(canLink?'<option value="link">Gắn vào lỗi đã có</option>':'')+'<option value="create">Tạo lỗi mới</option>'}</select></label>
      <label class="field" id="target-group" ${canLink?'':'hidden'}>Lỗi cùng tuyến<select name="defect" required ${canLink?'':'disabled'}><option value="">Chọn lỗi để gắn</option>${available.map(x=>`<option value="${x.id}">${x.id} – ${esc(x.title)}</option>`).join('')}</select></label>
      <div class="form-grid" id="type-group" ${canLink?'hidden':''}><label class="field">Loại lỗi<select name="kind">${['Nứt dọc','Nứt ngang','Ổ gà','Nứt da cá','Nứt xiên','Miếng vá'].map(s=>`<option>${s}</option>`).join('')}</select></label><label class="field">Mức độ<select name="severity"><option>Nhẹ</option><option>Trung bình</option><option>Nặng</option><option>Nghiêm trọng</option></select></label></div>
      <button class="btn primary">Xác nhận xử lý</button></form>`,b);
  }
  if(d.compare!==undefined){
    const target=inbox.find(i=>i.id==='HS-024');
    const canGroup=target&&!target.conclusion&&!target.reports[0].job&&!target.reports[0].defect;
    openDialog('Đối chiếu phản ánh',canGroup?`<div class="stack"><div class="form-grid"><div><h3>R17 – Ảnh gốc</h3><img style="width:100%;border-radius:12px" src="${images[0]}" alt="Ảnh R17"></div><div><h3>R24 – Cách 31 m</h3><img style="width:100%;border-radius:12px" src="${images[1]}" alt="Ảnh R24"></div></div><p>Chỉ nhóm nếu hai phản ánh cùng sự việc. Mỗi báo cáo vẫn giữ điểm và ảnh riêng.</p><button class="btn primary" data-group-report>Nhóm R24 vào HS-017</button></div>`:empty('Chưa có phản ánh phù hợp.'),b);
  }
  if(d.groupReport!==undefined){
    const pos=inbox.findIndex(i=>i.id==='HS-024');
    if(pos<0||item.id!=='HS-017')return;
    item.ready=false;item.reports.push(...inbox.splice(pos,1)[0].reports);closeDialog();render();toast('Đã nhóm R24 vào HS-017 trong bản mẫu.');
  }
});
document.addEventListener('submit',e=>{
  if(!['conclude-form','source-form','request-form'].includes(e.target.id))return;
  e.preventDefault();
  const item=inbox.find(i=>i.pid===view().project.id&&i.id===view().id);
  if(!item||item.conclusion)return;
  const data=Object.fromEntries(new FormData(e.target));
  if(e.target.id!=='source-form'&&!data.reason.trim()){
    const field=e.target.elements.reason;
    field.setCustomValidity('Vui lòng nhập nội dung trước khi lưu.');field.reportValidity();
    field.oninput=()=>field.setCustomValidity('');return;
  }
  if(e.target.id==='request-form'){
    if(item.suggestedOutcome!=='NEEDS_EVIDENCE'||item.request)return;
    item.request=data.reason.trim();
    logPM(item.pid,item.id,'Yêu cầu bổ sung bằng chứng','case',item.id,item.request);
    closeDialog();render();toast('Đã lưu yêu cầu mẫu. Hồ sơ vẫn mở.');return;
  }
  if(e.target.id==='conclude-form'){
    if(!ready(item))return;
    item.conclusion=data.reason.trim();
  }else{
    const r=item.reports.find(x=>x.id===e.target.dataset.report);
    if(!r?.photos.length||!r.routeId||r.noDefect)return;
    if(data.action==='link'){
      const def=sameRouteDefects(item.pid,r).find(x=>x.id===data.defect);
      if(!def)return;
      r.defect=def.id;def.source+=' – '+r.id;
    }else{
      if(r.defect){
        const prior=defects.find(x=>x.id===r.defect);
        if(prior)prior.source=prior.source.split(' – ').filter(x=>x!==r.id).join(' – ');
      }
      r.defect='DF-'+(200+defects.length);
      window.dispatchEvent(new CustomEvent('pm-defect',{detail:{projectId:item.pid,routeId:r.routeId,id:r.defect,title:data.kind,source:r.id+' – Hiện trường',coords:r.gps.split(',').map(Number).reverse(),severity:data.severity,photo:r.photos[0]}}));
    }
  }
  // Simulate W10 root values only for the two single-point fixtures.
  if(item.id==='HS-024'&&item.reports[0].defect&&item.reports[0].verified)Object.assign(item,{ready:true,suggestedOutcome:'CONFIRMED',evidenceIds:[item.reports[0].verified.evidenceId],defectIds:[item.reports[0].defect]});
  if(item.id==='HS-021'&&item.reports[0].defect)item.defectIds=[item.reports[0].defect];
  logPM(item.pid,item.id,item.conclusion?'Đã kết luận hồ sơ':'Đã xử lý điểm phản ánh','case',item.id,item.conclusion||item.title);
  closeDialog();render();toast('Đã cập nhật hồ sơ mẫu.');
});
