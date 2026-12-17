// RoadGuard PM – B5 – Local preview only. No network or persistence.
// W10 proposes scope only. W45 must still check the live links and progress.
function publicationScope(first,source,last,reportId){
  const sameSet=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&
    new Set(a).size===a.length&&new Set(b).size===b.length&&a.every(id=>id&&b.includes(id));
  if(!first?.id||first.id!==last?.id||source?.caseId!==last.id||!last.etag||first.etag!==last.etag||
     !source.version||!source.ready||!Array.isArray(source.reports)||!sameSet(first.reportIds,last.reportIds)||
     !sameSet(last.reportIds,source.reports.map(r=>r.reportId)))return null;
  const report=source.reports.find(r=>r.reportId===reportId);
  if(!report?.ready||!Array.isArray(report.points)||!report.points.length||report.points.some(p=>!p?.pointId||!p.ready||!Array.isArray(p.defectIds)||!p.defectIds.length))return null;
  const defectIds=[...new Set(report.points.flatMap(p=>p.defectIds))].sort();
  if(defectIds.some(id=>!id||!last.defectIds?.includes(id)))return null;
  return {defectIds,etag:last.etag,verification:source.version};
}
;(() => {
  'use strict';
  const pid = 'kenh-dong';
  const titles = pages;
  const states = {
    RETURNED: ['Cần chỉnh sửa', 'warn'], APPROVED: ['Đã duyệt', 'good'],
    SUBMITTED: ['Chờ giám sát duyệt', 'info'], WITHDRAWN: ['Đã rút', ''],
    DISPATCHED: ['Đã giao', 'info'], CLOSED: ['Đã nghiệm thu', 'good'],
    ACCEPT: ['Đạt', 'good'], REWORK: ['Sửa lại', 'warn'], VERIFY_AGAIN: ['Xác minh lại', 'warn'],
    REVIEW: ['Chờ quản lý kiểm tra', 'info'], PENDING: ['Chờ công bố', 'info'],
    PUBLISHED: ['Đã công bố', 'good'], UNVERIFIED: ['Chưa rõ phạm vi', 'warn'],
    WAIT: ['Chờ đội nộp', ''], FINAL: ['Chờ nghiệm thu', 'info'], OFFERED: ['Chờ đội nhận', 'info']
  };
  const badge = state => '<span class="pill ' + states[state][1] + '">' + states[state][0] + '</span>';
  const marker = id => '<strong class="mono repair-code">' + esc(id) + '</strong>';
  const btn = (cmd, label, cls = '', ref = '') =>
    `<button type="button" class="btn ${cls}" data-repair-cmd="${cmd}" data-repair-ref="${esc(ref)}">${label}</button>`;
  const pageLink = (page, id, label = 'Chi tiết', cls = 'btn') => link(page, label, view().project.id==='all'?pid:view().project.id, id, cls);
  const mainRouteId = 'KD-MAIN';
  const routeName = p => esc(routeById(p.routeId).name);
  const defect = (id, name, method, photo, gps, routeId = mainRouteId) => ({ id, name, method, photo, gps, routeId });
  const crack = (id, n) => defect(id, 'Nứt dọc', 'Làm sạch và trám khe nứt', 0, '10.77' + n + '1, 106.70' + n + '4');
  const hole = (id, n) => defect(id, 'Ổ gà', 'Cắt mép và vá cục bộ', 1, '10.77' + n + '2, 106.70' + n + '7');
  const plan = (id, state, rows, extra = {}) => ({ id, state, rows, routeId: mainRouteId, revision: 1, ...extra });
  const pending = [crack('DF-071', 7), hole('DF-072', 7)];
  window.addEventListener('pm-defect',({detail:d})=>{
    if(d.normal&&d.projectId===pid&&!pending.some(x=>x.id===d.id))
      pending.unshift(defect(d.id,d.title,'',d.photo,d.coords.slice().reverse().join(', '),d.routeId));
  });
  const closed = plan('GS-021', 'CLOSED', [crack('DF-041', 1), hole('DF-042', 1)], {
    round: 1, crew: 'Đội 01', due: '2026-12-10T16:00', closedAt: '10/12/2026 – 16:30', routeReleased: true
  });
  closed.rows.forEach(row => row.decision = 'ACCEPT');
  const ready = plan('GS-022', 'DISPATCHED', [hole('DF-051', 3), crack('DF-052', 3),
    defect('DF-053', 'Nứt ngang', 'Vệ sinh và trám khe ngang', 2, '10.7735, 106.7039')], {
    routeId: 'KD-1', round: 1, crew: 'Đội 02', due: '2026-12-15T16:00', submitted: '15/12/2026 – 17:20',
    normalReviewReady: true, late: true
  });
  ready.rows.forEach(row => row.canReview = true);
  ready.rows[1].distance = 83;
  const plans = [
    plan('GS-024', 'RETURNED', [hole('DF-061', 5), crack('DF-062', 5)], {
      comment: 'DF-061 – Bổ sung cách xử lý phần nền yếu trước khi vá.'
    }),
    plan('GS-023', 'APPROVED', [crack('DF-058', 4), hole('DF-059', 4)], { routeId: 'KD-2' }),
    ready, closed,
    plan('GS-020', 'WITHDRAWN', [crack('DF-038', 2)], { reason: 'Cần đo lại chiều dài vết nứt.', withdrawn: '08/12/2026 – 14:00' })
  ];
  crewPreview.registerNormal(ready,'SUBMITTED',['14/12/2026 – 08:00 — Giao cả gói GS-022 – Đội 02 – V1','14/12/2026 – 08:15 — Đội 02 đã nhận việc khi có mạng','15/12/2026 – 17:20 — Đã nộp trễ – Vòng 1']);
  crewPreview.registerNormal(closed,'CLOSED',['10/12/2026 – 16:30 — Giám sát đã xác nhận hoàn tất – W31']);
  for(let i=0;i<18;i++){
    const project=extraProjects[i%8].id, routeId=routesFor(project)[0].id;
    const day=String([3,7,11][Math.floor(i/8)]+i%2).padStart(2,'0');
    const row=i%2?hole('DF-H'+i,1):crack('DF-H'+i,1);
    Object.assign(row,{routeId,gps:lines[routeId][3].slice().reverse().join(', '),decision:'ACCEPT'});
    const pkg=plan('GS-'+(101+i),'CLOSED',[row],{project,routeId,round:1,crew:'Đội 0'+(1+i%3),due:'2026-12-'+day+'T17:00',
      submitted:day+'/12/2026 – 16:00',closedAt:day+'/12/2026 – 16:40',routeReleased:true});
    plans.push(pkg);
    crewPreview.registerNormal(pkg,'CLOSED',[pkg.submitted+' — Đội nộp cả gói',pkg.closedAt+' — Giám sát xác nhận hoàn tất – W31']);
  }
  window.addEventListener('pm-search-records',({detail:add})=>{
    plans.forEach(p=>add(p.project||pid,'packages',p.id,'Gói sửa chữa',routeName(p)));
  });
  // C7 is an independent publication scenario. R17/R18 here are aliases, not the live inbox.
  const reports = [
    ...['R17','R18','R19'].map((id,index)=>({
      id,caseId:'C7',person:index===1?'Người 2':'Người 1',state:index===2?'FINAL':'PENDING',
      rows:[{id:index===2?'B':'A',name:index===2?'Sửa theo kế hoạch':'Sửa nhanh'}]
    })),
    { id: 'PA-041', caseId: 'HS-041', rows: [closed.rows[0]], state: 'PENDING' },
    { id: 'PA-042', caseId: 'HS-041', rows: [closed.rows[1]], state: 'PENDING' },
    { id: 'PA-043', caseId: 'HS-043', rows: [], state: 'UNVERIFIED' }
  ];
  const caseVersions=new Map();
  const caseReports=id=>reports.filter(r=>r.caseId===id);
  const readCase=id=>({
    id,etag:'"case-'+(caseVersions.get(id)||1)+'"',
    reportIds:caseReports(id).map(r=>r.id),
    defectIds:[...new Set(caseReports(id).flatMap(r=>r.rows.map(d=>d.id)))]
  });
  const readSources=id=>({caseId:id,ready:true,version:'verification-v1',reports:caseReports(id).map(r=>({
    reportId:r.id,ready:!!r.rows.length,points:r.rows.map(d=>({pointId:'P'+r.id.split('-').at(-1).replace(/^R/,''),ready:true,defectIds:[d.id]}))
  }))});
  function proposal(r){
    if(r.state!=='PENDING')return null;
    return publicationScope(readCase(r.caseId),readSources(r.caseId),readCase(r.caseId),r.id);
  }
  const proposals=new WeakMap();
  const filters = {};
  const drafts = {};
  let draftRouteId=mainRouteId;
  const isExecution = p => p.state === 'CLOSED' || p.state === 'DISPATCHED';
  const scope = () => view().project?.id || view().project;
  const available = () => pending.filter(d => !plans.some(p => p.state !== 'WITHDRAWN' && p.rows.some(r => r.id === d.id)));
  const when = date => new Date(date).toLocaleString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
  const reviewState = p => p.state==='CLOSED' ? 'CLOSED' : p.offered ? 'OFFERED' :
    p.rows.every(r => r.decision === 'ACCEPT') ? 'FINAL' : p.normalReviewReady ? 'REVIEW' : 'WAIT';
  const head = (title, description, actions = '') => `<header class="page-head"><div><h1>${title}</h1>${description?`<div class="muted">${description}</div>`:''}</div><div class="line">${actions}</div></header>`;
  const back = page => pageLink(page, '', 'Về danh sách', 'btn ghost');
  const holdingTask = p => crewPreview.holder(pid,p.routeId);
  const holderLink = t => pageLink('crew',t.id,'Tuyến do '+t.id+' giữ');
  const blank = (text, action) => `<section class="panel pad"><div class="empty">${text}</div><div class="line">${action}</div></section>`;
  const styles = `<style>
    .rg-repair{min-width:0;overflow-wrap:anywhere}
    .rg-repair .repair-layout{grid-template-columns:minmax(0,1fr) minmax(244px,29%);align-items:start}
    .rg-repair p,.rg-repair-form p{margin:0;line-height:1.55}
    .rg-repair h2,.rg-repair h3{margin:0}
    .rg-repair .rg-grid{display:grid;gap:5px;min-width:0}
    .rg-repair .repair-label{color:var(--muted);font-size:12px;font-weight:650}
    .rg-repair .repair-code{white-space:nowrap}
    .rg-repair .repair-id{color:var(--brand);white-space:nowrap;text-underline-offset:3px}
    .rg-repair a.repair-id:hover{text-decoration:underline}
    .rg-repair .repair-table{width:100%;border-collapse:collapse;table-layout:fixed}
    .rg-repair .repair-table :is(th,td){padding:11px 9px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
    .rg-repair .repair-table thead th{background:var(--soft);color:var(--muted);font-size:12px;font-weight:650}
    .rg-repair .repair-stt-head{color:var(--muted);font-size:12px;font-weight:650}
    .rg-repair .repair-table .repair-stt-col{width:48px;text-align:center}
    .rg-repair :is(.repair-row-title,.repair-history-entry,.repair-next a,.repair-linked){display:grid;grid-template-columns:28px minmax(0,1fr);gap:8px;align-items:start}
    .rg-repair :is(.repair-next a,.repair-linked){grid-template-columns:28px minmax(0,1fr) auto}
    .rg-repair .repair-detail-head{padding:5px 15px;background:var(--soft)}
    .rg-repair .repair-table thead th:nth-child(2){width:25%}
    .rg-repair .repair-table thead th:nth-child(3){width:19%}
    .rg-repair .repair-table:not(.is-publication) thead th:nth-child(4){width:22%}
    .rg-repair .repair-table thead th:last-child{width:76px;white-space:nowrap}
    .rg-repair .repair-table.is-publication thead th:nth-child(2){width:32%}
    .rg-repair .repair-table.is-publication thead th:nth-child(3){width:25%}
    .rg-repair .repair-table :is(th,td):last-child{padding-inline-end:17px;text-align:right}
    .rg-repair .repair-table tbody th{background:none;color:var(--ink);font-weight:inherit}
    .rg-repair .repair-table tbody :is(th,td){font-variant-numeric:tabular-nums}
    .rg-repair .repair-table tbody tr:hover{background:var(--soft)}
    .rg-repair .repair-table tbody tr:last-child>*{border-bottom:0}
    .rg-repair .repair-table .repair-open .btn{white-space:nowrap;padding-inline:9px}
    .rg-repair .repair-table .pill{white-space:normal}
    .rg-repair .repair-table .muted{font-size:12px}
    .rg-repair .repair-mobile-label{display:none}
    .rg-repair .repair-stat{display:flex;justify-content:space-between;align-items:center;gap:9px}
    .rg-repair .repair-stat b{font-variant-numeric:tabular-nums}
    .rg-repair .repair-step{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:10px}
    .rg-repair .repair-step svg{margin-top:2px;color:var(--brand)}
    .rg-repair .repair-next{display:grid;gap:8px}
    .rg-repair .repair-next a{justify-content:space-between;text-align:left}
    .rg-repair .repair-callout{background:color-mix(in srgb,var(--warn) 8%,var(--surface));padding:11px 13px;border-radius:9px}
    .rg-repair .repair-technical{display:grid;grid-template-columns:minmax(0,1fr) minmax(112px,26%);align-items:start;gap:16px}
    .rg-repair .repair-technical .photo{width:100%;max-width:100%}
    .rg-repair .repair-progress{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    .rg-repair .repair-progress strong{font-size:27px;line-height:1.2;font-variant-numeric:tabular-nums}
    .rg-repair .repair-progress-meter{display:block;width:100%;height:7px;appearance:none;border:0;border-radius:5px;overflow:hidden;background:var(--soft)}
    .rg-repair .repair-progress-meter::-webkit-progress-bar{background:var(--soft)}
    .rg-repair .repair-progress-meter::-webkit-progress-value{background:var(--accent)}
    .rg-repair .repair-progress-meter.is-accepted::-webkit-progress-value{background:var(--good)}
    .rg-repair .repair-progress-meter::-moz-progress-bar{background:var(--accent)}
    .rg-repair .repair-progress-meter.is-accepted::-moz-progress-bar{background:var(--good)}
    .rg-repair .repair-date-grid{display:grid;align-items:start;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;border-top:1px solid var(--line);padding-top:12px}
    .rg-repair .repair-scope{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px}
    .rg-repair .repair-scope>div{border:1px solid var(--line);background:var(--soft);border-radius:12px;padding:12px;min-width:0}
    .rg-repair .repair-scope>svg{color:var(--muted)}
    .rg-repair .repair-linked{border-top:1px solid var(--line);padding-top:10px}
    .rg-repair .rg-media{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
    .rg-repair .rg-media .thumbs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    .rg-repair .rg-media .photo{width:100%;max-width:100%;min-width:0;border-radius:8px}
    .rg-repair .rg-media .photo:first-child{grid-column:1/-1}
    .rg-repair .rg-media img{width:100%;aspect-ratio:1.35;object-fit:cover}
    .rg-repair .rg-media .photo:first-child img{aspect-ratio:1.9}
    .rg-repair .rg-media h3{display:flex;align-items:center;gap:7px}
    .rg-repair .rg-media h3 svg{color:var(--muted)}
    .rg-repair .rg-media>div:last-child h3 svg{color:var(--good)}
    .rg-repair label.rg-check,.rg-repair-form .rg-check{display:flex;gap:9px;align-items:flex-start;cursor:pointer;line-height:1.6}
    .rg-repair .rg-check input,.rg-repair-form .rg-check input{width:17px;height:17px;accent-color:var(--accent);flex:none;margin-top:3px}
    .rg-repair summary{cursor:pointer;font-weight:600;padding-block:6px}
    .rg-repair-form [hidden],.rg-repair [hidden]{display:none!important}
    .rg-repair-form [role=alert]:empty,.rg-repair [role=alert]:empty{display:none}
    .rg-repair-form [role=alert],.rg-repair [role=alert]{color:var(--bad);font-weight:600}
    @media(max-width:1050px){.rg-repair .repair-layout{grid-template-columns:minmax(0,1fr)}}
    @media(max-width:840px){
      .rg-repair .repair-table thead{display:block;background:var(--soft);padding:5px 15px}
      .rg-repair .repair-table tr{display:grid;grid-template-columns:28px minmax(0,1fr) minmax(96px,33%);gap:8px}
      .rg-repair .repair-table thead th:not(.repair-stt-col,.repair-record-heading,.repair-status-heading){position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)}
      .rg-repair .repair-table thead tr th:is(.repair-stt-col,.repair-record-heading,.repair-status-heading){width:auto;padding:0;border:0}
      .rg-repair .repair-table thead .repair-status-heading{text-align:right}
      .rg-repair .repair-table tbody{display:block}
      .rg-repair .repair-table tbody tr{padding:13px 15px;border-bottom:1px solid var(--line)}
      .rg-repair .repair-table tbody tr:last-child{border:0}
      .rg-repair .repair-table tbody :is(th,td){padding:0;border:0;min-width:0}
      .rg-repair .repair-table tbody :is(th,td):is(:first-child,:last-child){padding:0}
      .rg-repair .repair-table .repair-open .btn{min-width:44px;min-height:44px}
      .rg-repair .repair-table .repair-due.is-empty{display:none}
      .rg-repair .repair-table tbody .repair-stt-col{width:auto;grid-row:1/4}
      .rg-repair .repair-table .repair-table-status{grid-area:1/3;justify-self:end}
      .rg-repair .repair-table .repair-open{grid-column:3;align-self:end}
      .rg-repair .repair-table tr:has(.repair-due:not(.is-empty)) .repair-open{grid-row:2/4}
      .rg-repair .repair-mobile-label{display:block}
    }
    @media(max-width:520px){
      .rg-repair .repair-table .repair-table-status{text-align:right}
      .rg-repair .repair-technical{grid-template-columns:minmax(0,1fr) minmax(88px,30%);gap:10px}
      .rg-repair .repair-scope{gap:7px}
      .rg-repair .repair-scope>div{padding:9px}
    }
  </style>`;
  const meter = (value,total,label,accepted=false) => `<progress class="repair-progress-meter ${accepted?'is-accepted':''}" value="${value}" max="${Math.max(total,1)}" aria-label="${label}"></progress>`;
  function list(page, project) {
    const pub = page === 'publication', execution = page === 'acceptance';
    const all = project.id === 'all', selected = project.id === pid;
    const records = (pub ? reports : execution ? plans.filter(isExecution) : plans).filter(x=>belongs(project,x.project||pid));
    const stateOf = p => execution ? reviewState(p) : p.state;
    const key = page + project.id, state = filters[key] || '';
    const rows = records.filter(p => !state || stateOf(p) === state);
    const action = page !== 'packages' || all ? '' :
      selected && available().length ? pageLink('packages', 'new', 'Lập kế hoạch', 'btn primary') : '';
    const title = head(titles[page], pub ? 'Mỗi lần công bố chỉ gửi cho một phản ánh.' : '', action);
    if (!all && !selected && !records.length) return title + blank(pub ? 'Chưa có phản ánh sẵn sàng công bố.' : 'Dự án chưa có gói sửa chữa. Chính sách dự án chưa đầy đủ.', link(pub ? 'queue' : 'policy', pub ? 'Xem hàng chờ' : 'Xem chính sách', project.id));
    const statesShown = [...new Set(records.map(stateOf))];
    const opts = statesShown.map(s => `<option value="${s}" ${state === s ? 'selected' : ''}>${states[s][0]}</option>`).join('');
    const recordCount = pub ? 'phản ánh' : 'gói sửa chữa';
    const closedCount = records.filter(r=>stateOf(r)===(pub?'PUBLISHED':'CLOSED')).length;
    const progressLabel = pub?'Đã công bố':'Đã nghiệm thu';
    const stats = (pub?['PENDING','FINAL','PUBLISHED','UNVERIFIED']:statesShown).map(k=>`<div class="repair-stat">${badge(k)}<b>${records.filter(r=>stateOf(r)===k).length}</b></div>`).join('');
    const priorities = records.filter(r=>pub?r.state==='UNVERIFIED':['REVIEW','RETURNED','APPROVED'].includes(stateOf(r)));
    const table = `<table class="repair-table ${pub?'is-publication':''}" aria-label="${titles[page]}"><thead><tr>
      <th scope="col" class="repair-stt-col">STT</th><th scope="col" class="repair-record-heading">${pub?'Phản ánh':'Gói sửa chữa'}</th><th scope="col">${pub?'Lỗi liên kết':execution?'Vòng nghiệm thu':'Phiên bản'}</th>
      <th scope="col" class="repair-status-heading">Trạng thái</th>${pub?'':'<th scope="col">Hạn hoàn thành</th>'}<th scope="col">Mở</th></tr></thead><tbody>
      ${rows.map((p,index)=>{
        const href=url(page,p.project||pid,p.id);
        const subtitle=pub?(p.person?p.person+' – Mẫu C7':'Hồ sơ '+p.caseId):routeName(p);
        const volume=pub?(p.rows[0]?.name||'Thiếu liên kết'):execution?p.rows.filter(r=>r.decision==='ACCEPT').length+'/'+p.rows.length+' lỗi đạt':p.rows.length+' lỗi';
        return `<tr><td class="repair-stt-col">${pmStt(index)}</td><th scope="row"><a class="repair-id mono" href="${href}"><strong>${p.id}</strong></a>
          <p>${subtitle}</p>${all?`<small class="muted">${esc(projects.find(pr=>pr.id===(p.project||pid)).name)}</small>`:''}</th>
          <td><b>${pub?(p.rows[0]?.id||'Chưa đối chiếu'):execution?'Vòng '+p.round:'Bản '+p.revision}</b><p class="muted">${volume}</p></td>
          <td class="repair-table-status">${badge(stateOf(p))}</td>
          ${pub?'':`<td class="repair-due ${p.due?'':'is-empty'}"><small class="repair-label repair-mobile-label">Hạn hoàn thành</small>${p.due?`<time datetime="${p.due}">${when(p.due)}</time>`:'<span aria-label="Chưa đặt hạn">—</span>'}</td>`}
          <td class="repair-open"><a class="btn" href="${href}" aria-label="Mở ${p.id}">Mở</a></td></tr>`;
      }).join('')}</tbody></table>`;
    return title + `<div class="split repair-layout ${pub?'publication-grid':'package-grid'}"><section class="panel">
      <div class="section-head"><h2>${rows.length} ${recordCount}</h2><label class="field"><select aria-label="Lọc trạng thái" data-repair-filter="${key}"><option value="">Tất cả trạng thái</option>${opts}</select></label></div>
      ${rows.length?table:'<div class="empty">Không có hồ sơ phù hợp.</div>'}</section>
      <aside class="stack"><section class="panel pad stack repair-status-panel"><h2>${pub?'Tiến độ công bố':execution?'Tiến độ nghiệm thu':'Tình trạng gói'}</h2>
      <div class="between"><span>${progressLabel}</span><strong>${closedCount}/${records.length}</strong></div>${meter(closedCount,records.length,progressLabel,true)}
      ${stats}</section>
      <section class="panel pad stack"><h3>${pub?'Hồ sơ cần đối chiếu':execution?'Chờ quản lý xử lý':'Cần theo dõi'}</h3>
      <div class="repair-next">${priorities.length?'<div class="repair-stt-head">STT</div>':''}${priorities.map((r,index)=>link(page,`${pmStt(index)}<span>${marker(r.id)}<br><small>${pub?esc(r.caseId):states[stateOf(r)][0]}</small></span>${icon('chevron-right')}`,r.project||pid,r.id)).join('')||`<span class="muted">${pub?'Đã đối chiếu đủ.':'Không còn gói cần xử lý.'}</span>`}</div>
      ${pub?'':link(execution?'packages':'acceptance',execution?'Mở gói sửa chữa':'Nghiệm thu sửa chữa',project.id,'','btn ghost')}</section>
      ${pub&&records.some(r=>r.caseId==='C7')?`<section class="panel pad stack"><h3>Tình huống mẫu C7</h3><p>R17 và R18 cùng báo lỗi A. R19 báo lỗi B, ${reports.find(r=>r.id==='R19').state==='FINAL'?'đang chờ Giám sát xác nhận':'đã nghiệm thu và đủ bằng chứng'}.</p>
      <small class="muted">Các phản ánh được công bố riêng. Mở R19 để xem bước sau nghiệm thu.</small></section>`:''}
      </aside></div>`;
  }
  const check = (name, label, checked = false, required = true) => `<label class="rg-check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''} ${required ? 'required' : ''}><span>${label}</span></label>`;
  const submit = (label, cancel) => `<div role="alert"></div><div class="actions">${cancel}<button class="btn primary" type="submit">${label}</button></div>`;
  const rowTitle = (row,index) => `<div class="rg-grid repair-row-title">${pmStt(index)}<div class="rg-grid"><div>${marker(row.id)} – <strong>${row.name}</strong></div><span class="muted mono">${row.gps}</span></div></div>`;
  function editor(p) {
    const candidates=p?p.rows:available();
    if (!candidates.length) return blank('Không còn lỗi đã đo và hậu kiểm để lập gói.', back('packages'));
    const routes=routesFor(pid).filter(r=>candidates.some(d=>d.routeId===r.id));
    const routeId=p?.routeId||(routes.some(r=>r.id===draftRouteId)?draftRouteId:routes[0].id);
    const key=p?.id||'new', rows=p?p.rows:candidates.filter(d=>d.routeId===routeId);
    const draft=drafts[p?.id||routeId]||{};
    return head(p ? 'Chỉnh kế hoạch ' + p.id : 'Lập kế hoạch sửa chữa', routeName({routeId}) + ' – Các lỗi đã đo và hậu kiểm', back('packages')) +
      `<form class="stack" data-repair-editor="${key}" data-route-id="${routeId}">${p ? '<div class="panel pad repair-callout"><b>Góp ý của Giám sát</b><p>' + p.comment + '</p></div>' : routes.length>1?`<section class="panel pad"><label class="field">Tuyến<select data-repair-route>${routes.map(r=>`<option value="${r.id}" ${r.id===routeId?'selected':''}>${esc(r.name)}</option>`).join('')}</select></label></section>`:''}
      ${rows.length?'<div class="repair-stt-head repair-detail-head">STT</div>':''}${rows.map((r,index) => {
        const d = draft[r.id] || { selected: true, method: p ? r.method : '' };
        return `<section class="panel pad stack" data-repair-line="${r.id}"><div class="between">${rowTitle(r,index)}${p ? badge('RETURNED') : check('include', 'Đưa vào gói', d.selected, false)}</div>
          <div class="repair-technical" data-repair-fields ${d.selected ? '' : 'hidden'}><div class="stack">
          <label class="field">Phương án kỹ thuật<input name="method" value="${esc(d.method)}" placeholder="Nhập cách xử lý tại hiện trường" ${d.selected ? 'required' : 'disabled'}></label>
          ${check('proof', 'Đã đối chiếu bằng chứng hiện trường', d.proof, d.selected)}
          ${check('feasible', 'Xác nhận phương án khả thi', d.feasible, d.selected)}</div>
          <div class="rg-grid"><span class="repair-label">Ảnh hiện trạng</span>${evidence(r.photo,'Hiện trạng '+r.id)}</div></div></section>`;
      }).join('')}
      <section class="panel pad stack"><p class="muted">${p ? 'Trình lại đầy đủ các dòng trong một phiên bản mới.' : 'Đánh dấu ít nhất một lỗi và kiểm tra từng phương án trước khi trình.'}</p>
      ${submit(p ? 'Trình lại toàn bộ' : 'Trình kế hoạch', pageLink('packages', p?.id || '', 'Hủy', 'btn ghost'))}</section></form>`;
  }
  function detail(p) {
    const edit = p.state === 'RETURNED', approved = p.state === 'APPROVED';
    const busy=approved&&holdingTask(p), hasPolicy=crewPreview.hasPolicy(pid);
    const actions = (edit ? pageLink('packages', 'edit-' + p.id, 'Chỉnh và trình lại', 'btn primary') :
      approved ? (busy?holderLink(busy):hasPolicy?btn('dispatch', 'Giao thi công', 'primary', p.id):pageLink('policy','','Thiết lập chính sách')) :
      isExecution(p) ? pageLink('acceptance', p.id, 'Xem thi công', 'btn primary') : '') +
      (edit || approved || p.state === 'SUBMITTED' ? btn('withdraw', 'Rút kế hoạch', 'danger', p.id) : '');
    const next = edit ? p.comment :
      approved ? busy ? 'Tuyến đang được giữ bởi công việc khác. Chờ tuyến trống để giao cả gói.' :
        hasPolicy ? 'Phương án đã được duyệt. Giao toàn bộ phiên bản này cho một đội.' : 'Cần phát hành chính sách trước khi giao thi công.' :
      p.state==='SUBMITTED' ? 'Đang chờ Giám sát duyệt phương án.' : '';
    return head('Gói ' + p.id, routeName(p) + ' – Bản ' + p.revision, back('packages')) +
      `<div class="split repair-layout"><section class="panel"><div class="section-head"><h2>Phương án kỹ thuật</h2><span class="repair-label">${p.rows.length} lỗi</span></div><div class="repair-stt-head repair-detail-head">STT</div>
      ${p.rows.map((r,index) => `<article class="item repair-technical"><div class="stack">${rowTitle(r,index)}
        <div class="rg-grid"><span class="repair-label">Cách xử lý</span><p>${esc(r.method)}</p></div>
        <div class="line"><span class="pill good">Khả thi</span><small class="muted">Đã đối chiếu bằng chứng</small></div></div>
        <div class="rg-grid"><span class="repair-label">Ảnh hiện trạng</span>${evidence(r.photo,'Hiện trạng '+r.id)}</div></article>`).join('')}</section>
      <aside class="stack"><section class="panel pad stack repair-status-panel"><h2>Xử lý kế hoạch</h2><div>${badge(p.state)}</div>
      ${next?`<p class="${edit||busy?'repair-callout':''}">${esc(next)}</p>`:''}
      ${actions?`<div class="line">${actions}</div>`:''}
      ${p.taskId?`<div>${pageLink('crew',p.taskId,'Phân công '+p.taskId)}</div>`:''}</section>
      <section class="panel pad stack"><h2>Lịch sử kế hoạch</h2><div class="timeline plan-log">
      ${p.comment ? '<p><b>Bản 1 – Giám sát trả cả gói</b><br>' + esc(p.comment) + '</p>' : ''}
      ${p.original ? `<details><summary>Xem phương án bản 1</summary><div class="repair-stt-head">STT</div>` + p.original.map((r,index) => `<div class="repair-history-entry">${pmStt(index)}<p>${r.id} – ${esc(r.method)}</p></div>`).join('') + '</details>' : ''}
      ${!edit ? '<p>Bản ' + p.revision + ' – ' + states[p.state][0] + '</p>' : ''}
      ${p.reason ? '<p>Quản lý rút ngày ' + esc(p.withdrawn) + '<br>' + esc(p.reason) + '</p>' : ''}
      </div></section></aside></div>`;
  }
  function media(r) {
    const group = (label, start) => `<div class="rg-grid"><h3>${icon(start?'clipboard-check':'camera')} ${label}</h3>
      <div class="thumbs">${[0,1,2].map(i => evidence((r.photo+start+i)%3,r.id+' – '+label+' – Ảnh '+(i+1))).join('')}</div></div>`;
    return `<div class="rg-media">${group('Trước sửa',0)}${group('Sau sửa',1)}</div>`;
  }
  function execution(p) {
    const state = reviewState(p), accepted = p.rows.filter(r => r.decision === 'ACCEPT').length;
    const reviewRows = p.rows.length - p.rows.filter(r=>r.inherited).length;
    const received = p.offered || p.history ? 0 : p.rows.length;
    const next = p.routeReleased ? 'Giám sát đã nghiệm thu '+p.closedAt+'. Đã nhả tuyến.' :
      state === 'FINAL' ? 'Tất cả lỗi đã đạt. Chờ Giám sát xác nhận hoàn tất (W31).' :
      p.offered ? 'Đã gửi lời mời. Đợi đội nhận việc khi có mạng trên điện thoại.' :
      p.history ? 'Chờ cùng đội nộp lại các dòng chưa đạt.' : 'Đội đã nộp cả vòng. Kiểm tra từng lỗi trước khi chuyển Giám sát.';
    return head('Thi công – ' + p.id, routeName(p) + ' – ' + p.crew + ' – Vòng ' + p.round, back('acceptance')) +
      `<div class="split repair-layout"><div class="stack"><section class="panel pad stack"><div class="between"><h2>Tiến độ vòng ${p.round}</h2>${badge(state)}</div>
      <div class="repair-progress">
        <div class="rg-grid"><span class="repair-label">Lỗi đạt</span><strong>${accepted}/${p.rows.length}</strong>${meter(accepted,p.rows.length,'Lỗi đạt',true)}</div>
        <div class="rg-grid"><span class="repair-label">Đã nhận vòng này</span><strong>${received}/${reviewRows}</strong>${meter(received,reviewRows,'Đã nhận vòng này')}</div>
      </div>
      <div class="repair-date-grid"><div class="rg-grid"><span class="repair-label">Hạn hoàn thành</span><time datetime="${p.due}">${when(p.due)}</time></div>
      ${p.submitted?`<div class="rg-grid"><span class="repair-label">Đã nộp</span><div class="line">${p.submitted}${p.late?'<span class="pill warn">Đã nộp trễ</span>':''}</div></div>`:''}</div></section>
      <div class="repair-stt-head repair-detail-head">STT</div>${p.rows.map((r,index) => `<section class="panel"><div class="section-head">${rowTitle(r,index)}${badge(r.decision || r.required || state)}</div>
        <div class="pad stack">
        ${r.inherited ? '<p class="muted">Giữ kết quả đạt từ vòng trước.</p>' : ''}
        ${r.required ? '<p class="repair-callout"><b>' + states[r.required][0] + '</b> – ' + esc(r.reason) + '</p>' :
        p.offered ? '<p class="muted">Chưa có bằng chứng thi công.</p>' :
        media(r) + (r.distance ? '<div class="repair-callout">GPS ảnh sau cách lỗi <strong>' + r.distance + ' m</strong></div>' : '') +
        (r.reason ? '<p>' + esc(r.reason) + '</p>' : '')}
        ${p.normalReviewReady && r.canReview ? '<div class="line">' + btn('review', 'Đánh giá ' + r.id, 'primary', r.id) + '</div>' : ''}</div>
        </section>`).join('')}</div>
      <aside class="stack"><section class="panel pad stack repair-status-panel"><h2>Bước tiếp theo</h2>
      <div class="repair-step">${icon('clipboard-check')}<p>${next}</p></div>
      ${!p.routeReleased?`<p class="repair-callout">Tuyến đang được giữ bởi ${marker(p.taskId)}.</p>`:''}
      ${p.nextDue ? '<p>Hạn vòng sau – ' + when(p.nextDue) + '</p>' : ''}
      <div class="line">${pageLink('packages',p.id,'Xem kế hoạch')}${p.taskId?pageLink('crew',p.taskId,'Phân công '+p.taskId):''}</div>
      ${p === closed ? pageLink('publication', '', 'Mở công bố tiến độ', 'btn primary') +
        (p.recurrence ? '<p>Đã liên kết ' + p.recurrence.from + ' → DF-081<br>' + esc(p.recurrence.reason) + '</p>' : btn('recur', 'Liên kết lỗi tái phát', '', p.id)) : ''}
      </section>
      ${p.history ? `<section class="panel pad stack"><h2>Lịch sử vòng 1</h2><p>Đã nộp trễ – ${p.history.submitted}<br>Hạn ${when(p.history.due)}</p>
      <div class="timeline"><div class="repair-stt-head">STT</div>${p.history.rows.map((r,index) => `<details><summary class="repair-history-entry">${pmStt(index)}<span>${r.id} – ${states[r.decision][0]}</span></summary><p>${esc(r.reason || '')}</p>${media(r)}</details>`).join('')}</div></section>` : ''}
      </aside></div>`;
  }
  function publication(r) {
    const title=head('Phản ánh '+r.id, r.person?'Tình huống mẫu C7 – '+r.person:'Hồ sơ '+r.caseId,back('publication'));
    const unverified=r.state==='UNVERIFIED', waiting=r.state==='FINAL';
    const desc=unverified?'Chưa xác minh được lỗi thuộc riêng phản ánh này. Cần đối chiếu nguồn trước khi công bố.':
      waiting?'PM đã duyệt đủ các dòng. Chờ Giám sát xác nhận cuối và kiểm tra bằng chứng.':
      r.rows[0].id==='A'?'PM đã duyệt sửa nhanh. Có thể công bố riêng cho phản ánh này.':'Đã nghiệm thu và đủ bằng chứng.';
    return title+`<div class="split repair-layout"><section class="panel"><div class="section-head"><h2>Phạm vi công bố</h2>${badge(r.state)}</div>
      <div class="pad stack"><div class="repair-scope"><div class="rg-grid"><span class="repair-label">Phản ánh</span>${marker(r.id)}</div>
      ${icon('arrow-right')}<div class="rg-grid"><span class="repair-label">Lỗi liên kết</span>${unverified?'<strong>Chưa xác định</strong>':marker(r.rows[0].id)+'<span>'+esc(r.rows[0].name)+'</span>'}</div></div>
      <p class="${waiting||unverified?'repair-callout':''}">${desc}</p>
      ${r.summary?'<div class="rg-grid"><h3>Nội dung đã công bố</h3><p>'+esc(r.summary)+'</p></div>':''}
      <div class="line">${unverified?pageLink('queue','','Về hàng chờ'):r.person?'':pageLink('acceptance',closed.id,'Xem gói '+closed.id)}
        ${waiting?btn('sample-final','Nạp dữ liệu mẫu sau nghiệm thu','',r.id):proposal(r)?btn('publish','Công bố tiến độ','primary',r.id):''}
      </div>${unverified?'':`<small class="muted">Chỉ gửi cho ${r.id}. Không kèm ảnh nội bộ.</small>`}</div></section>
      <aside class="panel pad stack"><h2>Cùng hồ sơ ${r.caseId}</h2>
      <div class="repair-stt-head">STT</div>${caseReports(r.caseId).map((other,index)=>`<div class="between repair-linked">${pmStt(index)}<span>${other===r?`<span aria-current="page">${marker(other.id)}</span>`:pageLink('publication',other.id,other.id)}</span>${badge(other.state)}</div>`).join('')}
      </aside></div>`;
  }
  registerPM(['packages', 'acceptance', 'publication'], (page, project, id) => {
    const p = plans.find(x => x.id === id), report = reports.find(x => x.id === id);
    const edit = plans.find(x => 'edit-' + x.id === id && x.state === 'RETURNED');
    let html;
    if (!id) html = list(page, project);
    else if (project.id !== (p?.project||pid)) html = blank('Hồ sơ không thuộc phạm vi đã chọn.', link(page, 'Về danh sách', project.id));
    else if (page === 'packages' && (id === 'new' || edit)) html = editor(edit);
    else if (page === 'packages' && p) html = detail(p);
    else if (page === 'acceptance' && p && isExecution(p)) html = execution(p);
    else if (page === 'publication' && report) html = publication(report);
    else html = blank('Không tìm thấy hồ sơ trong dự án này.', back(page));
    return styles + '<div class="rg-repair stack">' + html + '</div>';
  });

  const reason = '<label class="field">Lý do<textarea name="reason" required maxlength="2000" rows="3"></textarea></label>';
  const deadline = label => `<label class="field">${label}<input type="datetime-local" name="due" required min="2026-12-16T08:01" value="2026-12-18T17:00"></label>`;
  const error = (form, message) => { form.querySelector('[role=alert]').textContent = message; };
  function dialog(trigger, title, content, label) {
    openDialog(title, `<form class="stack rg-repair-form" data-repair-form="${trigger.dataset.repairCmd}" data-repair-ref="${trigger.dataset.repairRef}">
      ${content}${submit(label, btn('close', 'Hủy', 'ghost'))}</form>`, trigger);
  }
  document.addEventListener('click', event => {
    const t = event.target.closest('[data-repair-cmd]');
    if (!t || scope() !== pid) return;
    const cmd = t.dataset.repairCmd, id = t.dataset.repairRef;
    const p = plans.find(x => x.id === id), r = reports.find(x => x.id === id);
    if (cmd === 'close') return closeDialog();
    if (cmd === 'withdraw' && p && ['APPROVED','SUBMITTED','RETURNED'].includes(p.state)) {
      dialog(t, 'Rút toàn bộ kế hoạch', `<p>${marker(id)} – Bản ${p.revision} – ${p.rows.length} lỗi</p><p>Kế hoạch đã rút chỉ còn trong lịch sử.</p>${reason}`, 'Xác nhận rút');
    } else if (cmd === 'dispatch' && p?.state === 'APPROVED' && !holdingTask(p) && crewPreview.hasPolicy(pid)) {
      dialog(t, 'Giao thi công', `<p>${marker(id)} – Bản ${p.revision} – ${routeName(p)}</p>
        <p class="muted">Tuyến sẵn sàng – Đã có chính sách – ${p.rows.length} lỗi</p>
        <label class="field">Đội thi công<select required name="crew"><option value="">Chọn đội đủ quyền</option><option>Đội 01</option><option>Đội 03</option>${memberAdded(pid,'crew04')?'<option>Đội 04</option>':''}</select></label>
        ${deadline('Hạn hoàn thành')}`, 'Giao cả gói');
    } else if (cmd === 'review' && ready.normalReviewReady && ready.rows.some(row => row.id === id && row.canReview)) {
      dialog(t, 'Đánh giá ' + id, `<p>${ready.id} – Vòng ${ready.round} – ${ready.crew}</p>
        <label class="field">Kết quả<select name="decision" data-repair-decision required>
        <option value="">Chọn kết quả</option><option value="ACCEPT">Đạt</option>
        <option value="REWORK">Sửa lại</option><option value="VERIFY_AGAIN">Xác minh lại</option></select></label>
        <div class="stack" data-repair-follow hidden></div>`, 'Lưu đánh giá');
    } else if (cmd === 'recur' && p === closed && !closed.recurrence) {
      dialog(t, 'Liên kết lỗi tái phát', `<p>Lỗi mới đã lưu – ${marker('DF-081')} – Nứt dọc</p>
        <p class="muted">Đối chiếu lỗi cũ trong gói GS-021 đã nghiệm thu. Lỗi mới giữ mã và bằng chứng riêng.</p>
        <label class="field">Lỗi đã nghiệm thu<select name="previous" required><option value="">Chọn lỗi cũ</option>
        ${closed.rows.map(row => '<option value="' + row.id + '">' + row.id + ' – ' + row.name + '</option>').join('')}</select></label>
        ${reason}${check('confirmed', 'Đã đối chiếu bằng chứng của hai lỗi')}`, 'Xác nhận liên kết');
    } else if(cmd==='sample-final'&&r?.id==='R19'&&r.state==='FINAL'){
      // Load a different fixture, never perform W31 as PM or auto-publish.
      r.state='PENDING';render();toast('Đã nạp kết quả mẫu. R19 vẫn chờ công bố.');
    } else if (cmd === 'publish' && r?.state === 'PENDING') {
      const snapshot=proposal(r);
      if(!snapshot)return toast('Phạm vi đã thay đổi. Vui lòng kiểm tra lại.');
      dialog(t, 'Công bố cho ' + id, `<div class="line">${marker(r.caseId)}${marker('Lỗi '+snapshot.defectIds.join(', '))}${r.person||''}</div>
        <label class="field">Nội dung gửi người phản ánh<textarea required rows="3" maxlength="1000" name="summary">Đã hoàn tất sửa chữa ${r.person?'lỗi '+r.rows[0].id:r.rows[0].name.toLowerCase()}.</textarea></label>
        <p class="muted">Chỉ cập nhật phản ánh ${id}. Không kèm ảnh nội bộ.</p>`, 'Xác nhận công bố');
      proposals.set(modal.querySelector('form'),snapshot);
    }
  });
  document.addEventListener('change', event => {
    const t = event.target;
    if (t.dataset.repairFilter) {
      const key=t.dataset.repairFilter;
      filters[key] = t.value;
      render();
      document.querySelector(`[data-repair-filter="${key}"]`)?.focus({preventScroll:true});
    }
    if(t.matches('[data-repair-route]')){
      draftRouteId=t.value;
      render();
      document.querySelector('[data-repair-route]')?.focus({preventScroll:true});
    }
    if (t.hasAttribute('data-repair-decision')) {
      const container = t.form.querySelector('[data-repair-follow]');
      const again = t.value === 'REWORK' || t.value === 'VERIFY_AGAIN';
      container.hidden = !again;
      container.innerHTML = again ? '<p class="muted">' + (t.value === 'REWORK' ?
        'Thi công lại và nộp 3–5 ảnh trước cùng 3–5 ảnh sau mới.' :
        'Chỉ chụp 3–5 ảnh hiện trạng mới. Giữ nguyên ảnh cũ.') + '</p>' + reason +
        (ready.nextDue ? '<p>Hạn chung vòng mới – ' + when(ready.nextDue) + '</p>' : deadline('Hạn mới cho cả vòng')) : '';
    }
  });
  function readDraft(form) {
    const data = {};
    form.querySelectorAll('[data-repair-line]').forEach(line => {
      const selected = line.querySelector('[name=include]')?.checked ?? true;
      const fields = line.querySelector('[data-repair-fields]');
      fields.hidden = !selected;
      fields.querySelectorAll('input').forEach(input => { input.disabled = !selected; input.required = selected; });
      data[line.dataset.repairLine] = { selected, method: line.querySelector('[name=method]').value,
        proof: line.querySelector('[name=proof]').checked, feasible: line.querySelector('[name=feasible]').checked };
    });
    drafts[form.dataset.repairEditor==='new'?form.dataset.routeId:form.dataset.repairEditor] = data;
    return data;
  }
  document.addEventListener('input', event => {
    const form = event.target.closest('[data-repair-editor]');
    if (form) readDraft(form);
  });
  function submitPlan(form) {
    const key = form.dataset.repairEditor, draft = readDraft(form);
    let p = plans.find(x => x.id === key);
    if (key !== 'new' && p?.state !== 'RETURNED') return error(form, 'Kế hoạch đã thay đổi. Hãy mở lại bản hiện hành.');
    const routeId=p?.routeId||form.dataset.routeId;
    const rows = (p ? p.rows : available().filter(r=>r.routeId===routeId)).filter(r => draft[r.id]?.selected);
    if (!rows.length) return error(form, 'Chọn ít nhất một lỗi để trình.');
    if (p && rows.length !== p.rows.length) return error(form, 'Cần trình lại toàn bộ các dòng.');
    if (rows.some(r => !draft[r.id].method.trim() || !draft[r.id].proof || !draft[r.id].feasible))
      return error(form, 'Nhập phương án và xác nhận đủ điều kiện cho từng lỗi.');
    const nextRows = rows.map(r => ({ ...r, method: draft[r.id].method.trim() }));
    if (p) {
      p.original = p.rows;
      p.revision++;
      p.state = 'SUBMITTED';
      p.rows = nextRows;
    } else {
      p = plan('GS-' + String(20 + plans.length).padStart(3, '0'), 'SUBMITTED', nextRows, {routeId});
      plans.unshift(p);
    }
    delete drafts[key==='new'?routeId:key];finishJob('packages',p.id);
    filters['packages' + pid] = '';
    goTo('packages', pid, p.id);
    toast('Đã trình ' + p.id + ' – Bản ' + p.revision + ' (mẫu)');
  }
  function review(r, data) {
    r.decision = data.decision;
    r.reason = data.reason;
    r.canReview = false;
    if (data.due) ready.nextDue = data.due;
    if (ready.rows.some(row => row.canReview)) return;
    ready.normalReviewReady = false;finishJob('acceptance',ready.id);
    if (ready.rows.every(row => row.decision === 'ACCEPT')) return;
    ready.history = { rows: ready.rows, submitted: ready.submitted, due: ready.due };
    ready.round++;
    ready.due = ready.nextDue;
    ready.nextDue = ready.submitted = null;
    ready.late = false;
    ready.rows = ready.rows.map(row => row.decision === 'ACCEPT' ?
      { ...row, inherited: true } : { ...row, required: row.decision, decision: null });
  }
  document.addEventListener('submit', event => {
    const form = event.target;
    if (!form.matches('[data-repair-editor],[data-repair-form]')) return;
    event.preventDefault();
    if (scope() !== pid) return error(form, 'Chọn lại dự án trước khi tiếp tục.');
    if (form.dataset.repairEditor) return submitPlan(form);
    const cmd = form.dataset.repairForm, id = form.dataset.repairRef;
    const data = Object.fromEntries(new FormData(form));
    const p = plans.find(x => x.id === id), report = reports.find(x => x.id === id);
    const row = ready.rows.find(x => x.id === id);
    if ('reason' in data && !data.reason.trim()) return error(form, 'Nhập lý do trước khi xác nhận.');
    if ('summary' in data && !data.summary.trim()) return error(form, 'Nhập nội dung công bố.');
    if (data.reason) data.reason = data.reason.trim();
    let message;
    if (cmd === 'withdraw' && p && ['APPROVED','SUBMITTED','RETURNED'].includes(p.state)) {
      Object.assign(p, { state: 'WITHDRAWN', reason: data.reason, withdrawn: when(new Date()) });
      delete drafts[p.id];finishJob('packages',p.id);
      message = 'Đã rút toàn bộ kế hoạch';
    } else if (cmd === 'dispatch' && p?.state === 'APPROVED') {
      const busy=holdingTask(p);
      if(busy)return error(form,'Tuyến do '+busy.id+' giữ. Mở phân công để kiểm tra.');
      if(!crewPreview.hasPolicy(pid))return error(form,'Phát hành chính sách trước khi giao thi công.');
      if(!['Đội 01','Đội 03'].includes(data.crew)&&!(data.crew==='Đội 04'&&memberAdded(pid,'crew04')))return error(form,'Chọn một đội đủ điều kiện.');
      Object.assign(p, { state: 'DISPATCHED', crew: data.crew, due: data.due, round: 1, offered: true });
      crewPreview.registerNormal(p,'OFFERED');
      message = 'Đã giao gói, chờ đội nhận';
    } else if (cmd === 'review' && ready.normalReviewReady && row?.canReview) {
      review(row, data);
      message = 'Đã lưu đánh giá ' + id;
    } else if (cmd === 'recur' && p === closed && !p.recurrence && data.confirmed) {
      p.recurrence = { from: data.previous, reason: data.reason };
      message = 'Đã liên kết lỗi tái phát';
    } else if (cmd === 'publish' && report?.state === 'PENDING' && report.rows.length) {
      const snapshot=proposals.get(form);
      if(!snapshot||JSON.stringify(snapshot)!==JSON.stringify(proposal(report))){
        closeDialog();render();return toast('Dữ liệu đã đổi. Kiểm tra lại trước khi công bố.');
      }
      const body={reportIds:[id],defectIds:snapshot.defectIds,evidenceIds:[],summary:data.summary.trim(),repairProgressStatus:'ACCEPTED'};
      report.command={body,ifMatch:snapshot.etag,idempotencyKey:crypto.randomUUID()};
      window.dispatchEvent(new CustomEvent('pm-publication-sample',{detail:structuredClone(report.command)}));
      report.state='PUBLISHED';
      report.summary=body.summary;
      caseVersions.set(report.caseId,(caseVersions.get(report.caseId)||1)+1);
      message = 'Đã công bố cho ' + id;
    } else return error(form, 'Dữ liệu đã thay đổi. Mở lại hồ sơ để kiểm tra.');
    logPM(pid,id,message,view().page,view().id,data.reason||data.crew||data.summary||'Quyết định của quản lý');
    closeDialog();
    render();
    toast(message + ' (mẫu)');
  });
})();
