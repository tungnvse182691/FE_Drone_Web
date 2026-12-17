// Visual audit approach adapted from Unslop by Damir Sokolovsky (CC BY 4.0).
const crewPreview=(()=>{
  // Preview only. All records and permissions are local fixtures from the R4 examples.
  const east = 'kenh-dong', west = 'ben-vam';
  const policy = { [east]: { revisions: [[3, 3, 500, 300, 40, '0.006000000']] }, [west]: { revisions: [] } };
  const codes = [
    ['ALLIGATOR_CRACK', 'Nứt da cá'], ['LONGITUDINAL_CRACK', 'Nứt dọc'],
    ['OBLIQUE_CRACK', 'Nứt xiên'], ['POTHOLE', 'Ổ gà'],
    ['REPAIR_PATCH', 'Miếng vá'], ['TRANSVERSE_CRACK', 'Nứt ngang']
  ];
  const fields = ['Độ mở nứt dọc dưới (mm)', 'Độ mở nứt ngang dưới (mm)', 'Dài tối đa (mm)', 'Rộng tối đa (mm)', 'Sâu tối đa (mm)', 'Thể tích tối đa (m³)'];
  const types = {SURVEY:'Khảo sát', MEASURE:'Đo hư hỏng', FIELD:'Xác minh hiện trường'};
  const states = {DRAFT:'Chưa giao', OFFERED:'Chờ nhận', DECLINED:'Đã từ chối', ACCEPTED:'Đã nhận', SUBMITTED:'Đã nộp', CLOSED:'Đã hoàn tất'};
  const verdicts = { PENDING_PM:'Chờ hậu kiểm', ACCEPTED:'Đã xác nhận', VERIFICATION_REQUIRED:'Cần xác minh lại', TO_NORMAL:'Chuyển sang kế hoạch' };
  const teams = ['Đội 01 – Nguyễn Văn An','Đội 02 – Trần Bình','Đội 03 – Lê Thị Minh','Đội 04 – Phan Minh Hà'];
  const users=teams.map((label,i)=>{
    const [team,name]=label.split(' – ');
    return {team,name,userId:'crew0'+(i+1)};
  });
  const members=pid=>users.filter((u,i)=>i===3?memberAdded(pid,u.userId):pid!==west||i===0);
  const canAssign=(pid,i)=>i===3?memberAdded(pid,'crew04'):i>=0&&i<3&&(pid!==west||i===0);
  const tasks = [
    { id:'CV-033', project:east, routeId:'KD-3', kind:'SURVEY', state:'ACCEPTED', due:'2026-12-18T17:00', crew:2, transfers:0, rev:1, history:['16/12/2026 – 07:00 — Giao Đội 03 – V1','16/12/2026 – 07:15 — Đội 03 đã nhận việc khi có mạng'] },
    { id:'CV-032', project:east, routeId:'KD-2', kind:'SURVEY', state:'DECLINED', due:'2026-12-18T17:00', crew:0, transfers:0, rev:1, history:['16/12/2026 – 07:00 — Giao Đội 01 – V1','16/12/2026 – 07:12 — Đội 01 đã từ chối'] },
    { id:'CV-031', project:east, routeId:'KD-MAIN', kind:'MEASURE', state:'OFFERED', due:'2026-12-15T17:00', target:'HH-031', crew:0, transfers:0, rev:1, history:['14/12/2026 – 07:00 — Giao Đội 01 – Hạn 15/12/2026 17:00 – V1'] },
    { id:'CV-028', project:east, routeId:'KD-NE', kind:'SURVEY', state:'SUBMITTED', due:'2026-12-14T17:00', crew:2, transfers:0, rev:1, late:true, history:['14/12/2026 – 07:00 — Giao Đội 03 – V1','14/12/2026 – 07:15 — Đã nhận','14/12/2026 – 17:08 — Đã nộp trễ 8 phút'] }
  ];
  // Seven field visits per additional project. Only the last one may hold the route.
  const sampleKinds=[...Array(17).fill('SURVEY'),...Array(19).fill('MEASURE'),...Array(20).fill('FIELD')];
  extraProjects.forEach((pr,i)=>{
    policy[pr.id]={revisions:[policy[east].revisions[0].slice()]};
    for(let j=0;j<7;j++){
      const n=j*8+i, kind=sampleKinds[(n*17)%56], crew=(i+j)%3;
      const day=String(j===6?16+i%5:1+2*j+i%2).padStart(2,'0');
      const state=j<6?'SUBMITTED':i%2?'OFFERED':'ACCEPTED';
      const stamp=(j===6?'16':day)+'/12/2026 – ';
      const history=[stamp+'07:00 — Giao '+teams[crew]+' – V1'];
      if(state!=='OFFERED')history.push(stamp+'07:10 — Đã nhận việc khi có mạng');
      if(state==='SUBMITTED')history.push(stamp+'15:30 — Nộp kết quả hiện trường');
      tasks.push({id:'CV-'+(301+n),project:pr.id,routeId:routesFor(pr.id)[0].id,kind,state,
        due:`2026-12-${day}T${[10,14,17][crew]}:00`,crew,transfers:0,rev:1,history,
        target:kind==='SURVEY'?'':kind==='MEASURE'?'DF-'+(101+2*i+j%2):'P-'+(301+n)});
    }
  });
  tasks.forEach(t=>t.crewId=users[t.crew]?.userId);
  const results = [
    { id:'KQ-041', defect:'HH-041', fast:true, severity:'MEDIUM', state:'PENDING_PM', canReview:true, task:'CV-028', rev:1, project:east },
    { id:'KQ-042', defect:'HH-042', fast:false, state:'PENDING_PM', canReview:true, task:'CV-028', rev:1, project:east }
  ];
  const severity = {LOW:'Nhẹ', MEDIUM:'Trung bình', HIGH:'Nặng', CRITICAL:'Nghiêm trọng'};
  const filters = {}, forms = {}, backTo = {};
  function registerNormal(pkg,state,history=[]) {
    const crew=teams.findIndex(name=>name.startsWith(pkg.crew+' –'));
    const project=pkg.project||east, rev=policy[project].revisions.length;
    const id='CV-'+pkg.id;
    tasks[pkg.project?'push':'unshift']({id,project,routeId:pkg.routeId,kind:'NORMAL',state,due:pkg.due,
      target:pkg.id,crew,crewId:users[crew]?.userId,transfers:0,rev,package:pkg,late:pkg.late,
      history:history.length?history:[fmt(new Date())+' — Giao cả gói '+pkg.id+' – '+teams[crew]+' – V'+rev]});
    pkg.taskId=id;
    filters['crew'+east]='';filters.crewall='';
  }
  const taskName=t=>t.package?'Sửa theo kế hoạch':types[t.kind];
  const taskRoute=t=>routeById(t.routeId).name;
  const taskState=t=>t.package?.routeReleased?'CLOSED':
    t.package&&!t.package.submitted&&t.state==='SUBMITTED'?'ACCEPTED':t.state;
  const holder = (projectId,routeId) => tasks.find(t=>t.project===projectId&&t.routeId===routeId&&
    (t.package?t.package.state!=='CLOSED'||!t.package.routeReleased:['OFFERED','ACCEPTED'].includes(t.state)));
  const overdue = t => ['OFFERED','ACCEPTED'].includes(taskState(t)) && new Date(t.package?.due||t.due) < new Date();
  const hasPolicy = projectId => !!policy[projectId]?.revisions.length;
  const canTransfer=t=>{
    const busy=holder(t.project,t.routeId);
    return !t.transfers&&['OFFERED','DECLINED'].includes(t.state)&&(!busy||busy===t);
  };
  const fmt = value => new Date(value).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  function future(){
    const d = new Date();
    d.setDate(d.getDate()+2);
    d.setHours(17,0,0,0);
    return new Date(d - d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  const badge = (s,c='info') => `<span class="pill ${c}">${esc(s)}</span>`;
  const mono = s => `<span class="mono">${esc(s)}</span>`;
  const act = (a,s,c='') => `<button type="button" class="btn ${c}" data-crew-do="${a}">${s}</button>`;
  const nav = (page,label,p,id='',css='btn') => link(page,label,p.id,id,css);
  const row = (s,b='') => `<div class="item between"><div>${s}</div>${b}</div>`;
  const head = (s,b='') => `<div class="page-head"><h1>${s}</h1><div class="line">${b}</div></div>`;
  const box = (title,content) => `<section class="panel"><div class="section-head"><h2>${title}</h2></div>${content}</section>`;
  const opt = (key,name,selected) => `<option value="${esc(String(key))}"${String(key)===String(selected)?' selected':''}>${esc(name)}</option>`;
  const select = (label,name,items,value) => `<label class="field">${label}<select name="${name}" required>${Object.entries(items).map(([key,s])=>opt(key,s,value)).join('')}</select></label>`;
  const dateField = s => `<label class="field">Hạn hoàn thành<input name="due" type="datetime-local" required value="${esc(s)}"></label>`;
  const reason = '<label class="field">Lý do<textarea name="reason" rows="3" required></textarea></label>';
  const form = (type,body,submit,disabled=false,modal=false) => `<form class="stack" data-crew-form="${type}">${body}<div role="alert" data-crew-error hidden></div><div class="actions">${modal?act('cancel','Hủy'):''}<button type="submit" class="btn primary" ${disabled?'disabled':''}>${submit}</button></div></form>`;
  const empty = s => `<div class="empty">${s}</div>`;
  const missing = (page,p) => empty(`Không có hồ sơ này trong dự án. ${nav(page,'Quay lại',p)}`);
  const projectLink = (p,id) => nav('policy',`Chính sách V${id}`,p,`v${id}`);
  const styles = `<style>
    .pm-crew{min-width:0;overflow-wrap:anywhere}
    .pm-crew .crew-layout{grid-template-columns:minmax(0,1fr) minmax(245px,30%);align-items:start}
    .pm-crew .crew-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .pm-crew .crew-toolbar .line{gap:8px}
    .pm-crew .crew-toolbar [data-crew-query]{width:195px;max-width:100%}
    .pm-crew .crew-stt-head{color:var(--muted);font-size:12px;font-weight:650}
    .pm-crew .crew-policy-card:hover{border-color:var(--line);background:var(--soft)}
    .pm-crew .crew-policy-head{grid-column:1/-1;padding-inline:16px}
    .pm-crew .crew-list-head{padding-inline:16px}
    .pm-crew :is(.crew-policy-card,.crew-policy-link,.crew-route){display:grid;grid-template-columns:28px minmax(0,1fr);gap:8px;align-items:start}
    .pm-crew .crew-route{grid-template-columns:28px minmax(0,1fr) auto;align-items:center}
    .pm-crew :is(.crew-policy-card,.crew-policy-link,.crew-route,.crew-result-card)>.pm-stt{justify-self:start}
    .pm-crew .crew-label{color:var(--muted);font-weight:650;font-size:12px}
    .pm-crew .crew-title{display:flex;align-items:center;gap:10px}
    .pm-crew .crew-title svg{color:var(--brand);flex:none}
    .pm-crew .crew-table{width:100%;border-collapse:collapse;table-layout:fixed}
    .pm-crew .crew-table :is(th,td){padding:12px;text-align:left;border-bottom:1px solid var(--line);vertical-align:middle}
    .pm-crew .crew-table thead th{background:var(--soft);color:var(--muted);font-size:12px;font-weight:650}
    .pm-crew .crew-table .crew-stt-col{width:48px;text-align:center}
    .pm-crew .crew-table :is(th,td):last-child{padding-inline-end:19px}
    .pm-crew .crew-table tbody th{background:none;color:var(--ink);font-weight:inherit}
    .pm-crew .crew-table tbody :is(th,td){font-variant-numeric:tabular-nums}
    .pm-crew .crew-table tbody tr:last-child>*{border-bottom:0}
    .pm-crew .crew-table tbody tr:hover{background:var(--soft)}
    .pm-crew .crew-id{display:inline-flex;font-weight:750;color:var(--brand);text-underline-offset:3px}
    .pm-crew .crew-id{white-space:nowrap}
    .pm-crew .crew-id:hover{text-decoration:underline}
    .pm-crew .crew-table .crew-open{text-align:right}
    .pm-crew .crew-open .btn{white-space:nowrap}
    .pm-crew .crew-table .mono{white-space:nowrap}
    .pm-crew .crew-flags>div{display:flex;gap:4px;align-items:flex-start;flex-direction:column}
    .pm-crew .crew-mobile-label{display:none}
    .pm-crew .crew-status .line:empty{display:none}
    .pm-crew .crew-dispatch{display:grid;gap:12px;padding:16px}
    .pm-crew .crew-dispatch-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
    .pm-crew .crew-dispatch-head .crew-title{gap:7px}
    .pm-crew .crew-dispatch-head h2{font-size:16px}
    .pm-crew .crew-dispatch svg{width:15px;height:15px}
    .pm-crew .crew-dispatch-status{padding:9px 11px;background:var(--soft);border-radius:9px}
    .pm-crew .crew-dispatch-route{display:flex;align-items:center;gap:8px;font-size:13px}
    .pm-crew .crew-dispatch-route svg{color:var(--muted)}
    .pm-crew .crew-dispatch-quota{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:7px 0 0;padding-top:7px;border-top:1px solid var(--line);font-size:12px}
    .pm-crew .crew-dispatch-quota dt{color:var(--muted)}
    .pm-crew .crew-dispatch-quota dd{margin:0;font-weight:700}
    .pm-crew .crew-dispatch > p{color:var(--muted);font-size:13px}
    .pm-crew .crew-dispatch-actions{display:grid;justify-items:start;gap:8px}
    .pm-crew .crew-dispatch-actions:has(> :nth-child(2)){grid-template-columns:repeat(2,minmax(0,1fr));justify-items:stretch}
    .pm-crew .crew-dispatch-actions .btn{min-width:0;white-space:normal;padding-inline:10px}
    .pm-crew .crew-dispatch-policy{display:flex;align-items:center;gap:7px;min-height:36px;padding-top:4px;border-top:1px solid var(--line);color:var(--brand);font-size:13px;font-weight:650}
    .pm-crew .crew-dispatch-policy svg:last-child{margin-inline-start:auto}
    .pm-crew .crew-dispatch-policy:hover span{text-decoration:underline;text-underline-offset:3px}
    @media(max-width:767px){
      .pm-crew .crew-dispatch-policy{min-height:44px}
    }
    .pm-crew .crew-callout{background:color-mix(in srgb,var(--warn) 7%,var(--surface));padding:11px 13px;border-radius:9px}
    .pm-crew .crew-route.is-current{background:var(--tint)}
    .pm-crew .crew-route.is-current>strong{color:var(--brand)}
    .pm-crew .crew-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0}
    .pm-crew .crew-facts>div{padding:13px 18px;border-bottom:1px solid var(--line)}
    .pm-crew .crew-facts>div:nth-child(odd){border-right:1px solid var(--line)}
    .pm-crew .crew-facts>div:last-child,.pm-crew .crew-facts>div:nth-last-child(2):nth-child(odd){border-bottom:0}
    .pm-crew .crew-facts dt{color:var(--muted);font-size:12px;margin-bottom:4px}
    .pm-crew .crew-facts dd{margin:0;font-weight:600;font-variant-numeric:tabular-nums}
    .pm-crew .crew-history{padding:15px 19px}
    .pm-crew .crew-task-detail{grid-template-areas:"facts decision" "history decision"}
    .pm-crew .crew-task-detail>section:first-child{grid-area:facts}
    .pm-crew .crew-task-detail>aside{grid-area:decision}
    .pm-crew .crew-task-detail>section:last-child{grid-area:history}
    .pm-crew .crew-facts>div:last-child:nth-child(odd){grid-column:1/-1;border-right:0}
    .pm-crew .crew-task-table thead .crew-task-heading{width:22%}
    .pm-crew .crew-task-table thead th:nth-child(3){width:25%}
    .pm-crew .crew-task-table thead th:nth-child(4){width:18%}
    .pm-crew .crew-task-table thead th:last-child{width:76px;white-space:nowrap}
    .pm-crew .crew-decision .btn{max-width:100%;white-space:normal}
    .pm-crew .crew-results{container:crew-results / inline-size}
    .pm-crew .crew-results :is(.crew-result-head,.crew-result-card){
      display:grid;grid-template-columns:28px clamp(168px,26cqi,232px) minmax(0,1fr);gap:12px;
      padding-inline:clamp(12px,2cqi,20px);align-items:start;
    }
    .pm-crew .crew-results .crew-result-head{padding-block:7px;background:var(--soft)}
    .pm-crew .crew-results .crew-result-head>span:last-child{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline}
    .pm-crew .crew-results .crew-sample-note{font-size:12px;font-weight:400}
    .pm-crew .crew-results .crew-result-card{padding-block:13px}
    .pm-crew .crew-results .crew-result-card>.pm-stt{padding-top:2px}
    .pm-crew .crew-results .crew-summary{display:grid;gap:7px;justify-items:start;min-width:0}
    .pm-crew .crew-results .crew-result-title{display:flex;align-items:baseline;gap:2px 8px;flex-wrap:wrap}
    .pm-crew .crew-results .crew-result-facts{display:grid;gap:4px;margin:1px 0 0;width:100%;font-size:13px}
    .pm-crew .crew-results .crew-result-facts>div{display:grid;grid-template-columns:76px minmax(0,1fr);gap:8px;align-items:baseline}
    .pm-crew .crew-results .crew-result-facts dt{color:var(--muted)}
    .pm-crew .crew-results .crew-result-facts dd{margin:0;font-weight:600;font-variant-numeric:tabular-nums}
    .pm-crew .crew-results :is(.crew-result-action,.crew-gallery){
      display:inline-flex;align-items:center;gap:6px;min-height:44px;color:var(--ink);font-size:13px;font-weight:650;
    }
    .pm-crew .crew-results :is(.crew-result-action,.crew-gallery):hover{text-decoration:underline}
    .pm-crew .crew-results :is(.crew-result-action,.crew-gallery) svg{width:16px;height:16px;flex:none}
    .pm-crew .crew-results .crew-gallery{grid-column:1/-1;justify-self:end}
    .pm-crew .crew-results .crew-result-photos{display:grid;gap:6px;min-width:0}
    .pm-crew .crew-results .crew-result-photos .thumbs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 8px}
    .pm-crew .crew-results .crew-result-photos .photo{width:100%;max-width:none;border-radius:6px}
    .pm-crew .crew-results .crew-result-photos .photo img{aspect-ratio:1.9;min-height:44px}
    .pm-crew .crew-results .crew-result-photo-heading{display:none}
    @container workspace (max-width:1050px){
      .pm-crew .crew-fasttrack-list{grid-template-columns:minmax(0,1fr)}
    }
    @container crew-results (max-width:540px){
      .pm-crew .crew-results :is(.crew-result-head,.crew-result-card){grid-template-columns:28px minmax(0,1fr);column-gap:8px}
      .pm-crew .crew-results .crew-result-head>span:last-child{grid-column:1/-1}
      .pm-crew .crew-results .crew-result-head .crew-result-photo-title{display:none}
      .pm-crew .crew-results .crew-result-photos{grid-column:1/-1}
      .pm-crew .crew-results .crew-result-photo-heading{display:block}
    }
    .pm-crew .crew-result-volume{font-variant-numeric:tabular-nums}
    .pm-crew .crew-result-volume strong{font-size:20px}
    .pm-crew .crew-proof{display:grid;gap:8px;min-width:0}
    .pm-crew .crew-proof-label{display:flex;align-items:center;gap:6px;margin:0;font-size:13px;font-weight:650}
    .pm-crew .crew-proof-label svg{width:16px;height:16px;flex:none;color:var(--muted)}
    .pm-crew .crew-proof .thumbs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    .pm-crew .crew-proof .crew-proof-pair{
      grid-template-columns:repeat(2,minmax(0,1fr));
      grid-template-areas:"before after" "first second" "before-time after-time" "shared-photo shared-label";
      align-items:start;
    }
    .pm-crew .crew-proof-before{grid-area:before}
    .pm-crew .crew-proof-after{grid-area:after}
    .pm-crew .crew-proof-pair .photo:nth-of-type(1){grid-area:first}
    .pm-crew .crew-proof-pair .photo:nth-of-type(2){grid-area:second}
    .pm-crew .crew-proof-before-time{grid-area:before-time}
    .pm-crew .crew-proof-after-time{grid-area:after-time}
    .pm-crew .crew-proof-pair .photo:nth-of-type(3){grid-area:shared-photo;width:64px;align-self:center}
    .pm-crew .crew-proof-shared{grid-area:shared-label;align-self:center}
    .pm-crew .crew-proof .photo{max-width:100%;width:100%;border-radius:6px}
    .pm-crew .crew-proof .photo img{min-height:44px;aspect-ratio:1.6;object-fit:cover}
    .pm-crew .policy-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,29%);align-items:start;gap:16px}
    .pm-crew .policy-rules{grid-column:1;grid-row:1;display:grid;gap:12px;min-width:0}
    .pm-crew .policy-version{grid-column:2;grid-row:1;display:grid;gap:12px;padding:17px}
    .pm-crew .policy-version-head{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px}
    .pm-crew .policy-version-head .pill{margin:0}
    .pm-crew .policy-history{display:grid;gap:8px;padding-top:11px;border-top:1px solid var(--line)}
    .pm-crew .policy-history h3{display:flex;align-items:center;gap:7px;color:var(--muted);font-size:13px}
    .pm-crew .policy-history svg,.pm-crew .policy-other h2 svg{width:16px;height:16px}
    .pm-crew .policy-history a[aria-current=page]{background:var(--tint);color:var(--brand)}
    .pm-crew .policy-fast{padding:16px;display:grid}
    .pm-crew .policy-heading,.pm-crew .policy-type{display:flex;align-items:center;gap:8px}
    .pm-crew .policy-mark,.pm-crew .policy-defect{display:grid;place-items:center;flex:none;color:var(--brand)}
    .pm-crew .policy-mark,.pm-crew .policy-defect{width:24px;height:24px}
    .pm-crew .policy-defect svg{width:21px;height:21px}
    .pm-crew .policy-pothole,.pm-crew .policy-cracks{padding-top:12px;margin-top:12px;border-top:1px solid var(--line);display:grid;gap:8px;min-width:0}
    .pm-crew .policy-measures{display:grid;margin:0}
    .pm-crew .policy-measure{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:baseline;gap:8px;min-width:0;padding-block:4px}
    .pm-crew .policy-measure :is(dt,span){font-size:13px;color:var(--muted)}
    .pm-crew .policy-measure dd{margin:0;font-weight:700;font-variant-numeric:tabular-nums}
    .pm-crew .policy-measure input{min-width:0;width:100%}
    .pm-crew .policy-condition{color:var(--muted);font-size:13px}
    .pm-crew .policy-condition strong{color:var(--ink);margin-inline-end:5px}
    .pm-crew .policy-crack-grid{display:grid;gap:8px}
    .pm-crew .policy-crack-grid article{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:baseline;gap:8px;min-width:0}
    .pm-crew .policy-other{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:12px}
    .pm-crew .policy-other section{padding:13px 15px}
    .pm-crew .policy-other h2{display:flex;align-items:center;gap:7px;font-size:15px}
    .pm-crew .policy-other h2 svg{color:var(--brand)}
    .pm-crew .policy-types{display:flex;gap:8px 16px;flex-wrap:wrap;padding:0;margin:9px 0 0;list-style:none;font-weight:650}
    .pm-crew .policy-types .policy-defect{width:20px;height:20px;color:var(--muted)}
    .pm-crew .policy-types .policy-defect svg{width:17px;height:17px}
    .pm-crew .policy-types-empty{margin:0}
    @container workspace (max-width:710px){
      .pm-crew .policy-layout{grid-template-columns:minmax(0,1fr);gap:12px}
      .pm-crew .policy-version,.pm-crew .policy-rules{grid-column:auto;grid-row:auto}
      .pm-crew .policy-history{grid-template-columns:auto minmax(0,1fr);align-items:center;column-gap:12px}
    }
    @container workspace (max-width:480px){
      .pm-crew .policy-fast,.pm-crew .policy-version{padding:12px}
      .pm-crew .policy-crack-grid article{grid-template-columns:minmax(0,1fr);gap:0}
      .pm-crew .policy-other{grid-template-columns:minmax(0,1fr);gap:8px}
    }
    @media(max-width:1050px){
      .pm-crew .crew-layout{grid-template-columns:minmax(0,1fr)}
      .pm-crew .crew-task-detail{grid-template-areas:"facts" "decision" "history"}
    }
    @media(max-width:840px){
      .pm-crew .crew-table thead{display:block;background:var(--soft);padding:5px 15px}
      .pm-crew .crew-task-table tr{display:grid;grid-template-columns:28px minmax(0,1fr) minmax(90px,32%);gap:9px 8px}
      .pm-crew .crew-task-table thead th:not(.crew-stt-col,.crew-task-heading,.crew-status-heading){position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)}
      .pm-crew .crew-task-table thead tr th:is(.crew-stt-col,.crew-task-heading,.crew-status-heading){width:auto;padding:0;border:0}
      .pm-crew .crew-task-table thead .crew-status-heading{text-align:right}
      .pm-crew .crew-table tbody{display:block}
      .pm-crew .crew-table tbody tr{padding:13px 15px;border-bottom:1px solid var(--line)}
      .pm-crew .crew-table tbody tr:last-child{border-bottom:0}
      .pm-crew .crew-table tbody :is(th,td){padding:0;border:0;min-width:0}
      .pm-crew .crew-table tbody :is(th,td):is(:first-child,:last-child){padding:0}
      .pm-crew .crew-open .btn{min-width:44px;min-height:44px}
      .pm-crew .crew-mobile-label{display:block}
      .pm-crew .crew-task-table tbody .crew-stt-col{width:auto;grid-row:1/4}
      .pm-crew .crew-task-table .crew-flags{grid-area:1/3}
      .pm-crew .crew-flags>div{align-items:flex-end}
      .pm-crew .crew-task-table .crew-due{grid-column:2}
      .pm-crew .crew-task-table .crew-open{grid-column:3;grid-row:2/4;align-self:end}
    }
    @media(max-width:520px){
      .pm-crew .crew-toolbar .line{width:100%}
      .pm-crew .crew-toolbar .line select{min-width:0}
      .pm-crew .crew-toolbar .line [data-crew-query]{grid-column:1/-1;width:100%}
      .pm-crew .crew-facts>div{padding:11px 13px}
      .pm-crew .crew-facts dd .btn{padding-inline:8px}
    }
  </style>`;
  const crewView = content => styles + `<div class="pm-crew stack">${content}</div>`;
  const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const statusTone = state => ['ACCEPTED','CLOSED'].includes(state)?'good':state==='DECLINED'?'bad':state==='SUBMITTED'?'info':'';
  const taskPriority = t => overdue(t)?0:({DECLINED:1, OFFERED:2, ACCEPTED:2, SUBMITTED:3, DRAFT:4, CLOSED:5})[taskState(t)];
  const resultTone = state => state==='ACCEPTED'?'good':state==='PENDING_PM'||state==='VERIFICATION_REQUIRED'?'warn':'info';
  function proof(r) {
    const photo = (index, label) => evidence(index, r.id+' – '+label);
    if (!r.fast) {
      const gallery = `<div class="thumbs">${[0,1,2].map(index=>photo(index,'Hiện trạng – Ảnh mẫu '+(index+1))).join('')}</div>`;
      return `<section class="crew-proof"><h3 class="crew-proof-label">${icon('camera')} Hiện trạng – Ảnh mẫu dùng lại</h3>
        ${gallery}<small class="muted">Ảnh cuối đã ký lúc 09:12 ngày 14/12/2026</small></section>`;
    }
    return `<section class="crew-proof" aria-label="So sánh ảnh mẫu">
      <small class="muted">Ảnh minh họa dùng lại giữa các hồ sơ. Chưa có bộ ảnh riêng cho từng thời điểm.</small>
      <div class="thumbs crew-proof-pair">
        <h3 class="crew-proof-label crew-proof-before">${icon('camera')} Trước sửa</h3>
        ${photo(0,'Trước sửa – Ảnh mẫu')}
        <small class="muted crew-proof-before-time">Ảnh cuối đã ký lúc 09:12 ngày 14/12/2026</small>
        <h3 class="crew-proof-label crew-proof-after">${icon('clipboard-check')} Sau sửa</h3>
        ${photo(2,'Sau sửa – Ảnh mẫu')}
        <small class="muted crew-proof-after-time">Ảnh cuối đã ký lúc 10:20 ngày 14/12/2026</small>
        ${photo(1,'Ảnh mẫu dùng chung')}
        <small class="muted crew-proof-shared">Ảnh mẫu dùng chung</small>
      </div>
    </section>`;
  }
  const defectPaths = [
    '<path d="m1 8 6-3 4 5 6-2 6 3M3 18l3-6-1-6 5-4M6 12l7 3 1 7m-1-7 4-7 4-5m-4 5 3 7 3 2m-3-2-3 5-3 2m-1-7-5 6-5-3"/>',
    '<path d="m13 1-3 5 3 4-2 4 2 4-2 5m0-9-4-2m6 6 4 2"/>',
    '<path d="m3 21 2-5 5-2 1-4 6-1 1-4 4-3m-12 12 5 3m2-8-3-4"/>',
    '<path d="m2 12 4-5 5 1 4-4 5 3 3 6-4 3-1 4-7-1-4 1-3-4Z"/><path d="m6 13 3-2 4 1 3-3 3 2-3 3-1 3-4-1-3 1Z"/>',
    '<path d="m4 6 14-2 3 13-14 3Z"/><path d="m9 9 2 2m3-3 2 2m-6 4 2 2m3-3 2 2"/>',
    '<path d="m1 13 5-3 4 3 4-2 4 2 5-3m-13 3-2 4m10-4 2-4"/>'
  ];
  const defectType = (i,tag='li') => `<${tag} class="policy-type"><span class="policy-defect"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">${defectPaths[i]}</svg></span>${codes[i][1]}</${tag}>`;
  function policyPage(p,id) {
    if (p.id === 'all') return head('Chính sách sửa nhanh',badge(projects.filter(pr=>hasPolicy(pr.id)).length+' trong '+projects.length+' dự án đã thiết lập','good'))+`<div class="policy-grid"><div class="crew-stt-head crew-policy-head">STT</div>${projects.map((proj,index)=>{
      const s=policy[proj.id];
      return `<a class="panel pad crew-policy-card" href="${url('policy',proj.id)}">${pmStt(index)}<div class="stack"><div class="between"><strong>${esc(proj.name)}</strong>${icon('arrow-up-right')}</div>
        <div class="between">${s.revisions.length?badge(`Đang áp dụng V${s.revisions.length}`,'good'):badge('Thiếu 6 loại','warn')}<span class="muted">${s.draft?'Có bản nháp':s.revisions.length?'Đủ 6 loại hư hỏng':'Thiết lập chính sách'}</span></div></div></a>`;
    }).join('')}</div>`;
    const s=policy[p.id], n=s.revisions.length, editing=id==='edit', draft=id==='draft', v=id.startsWith('v')?Number(id.slice(1)):n;
    const cfg = draft?s.draft:editing?(s.draft||s.revisions[n-1]||policy[east].revisions[0]):s.revisions[v-1];
    const ret = backTo[p.id];


    const title = editing?'Soạn chính sách':draft?'Bản nháp chính sách':'Chính sách sửa nhanh';
    const top = head(title,id?nav('policy','Bản hiện hành',p):ret?nav(ret[0],'Quay lại công việc',p,ret[1]):nav('fasttrack','Xem kết quả sửa nhanh',p));
    if (!cfg) return id?missing('policy',p):top+box('Chưa có chính sách áp dụng',`<div class="pad stack"><p>Hoàn tất cả 6 loại trước khi tạo và giao việc cho đội.</p><div>${s.draft?nav('policy','Mở bản nháp',p,'draft','btn primary'):nav('policy','Tạo chính sách',p,'edit','btn primary')}</div><ul class="policy-types policy-types-empty" aria-label="Các loại chưa áp dụng">${codes.map((_,i)=>defectType(i)).join('')}</ul></div>`);
    const measurement = (i,label,unit) => {
      const value = String(cfg[i]);
      const attrs = i===5||i<2?'type="text" inputmode="decimal"':'type="number" min="1" max="2147483647" step="1"';
      return editing?`<label class="policy-measure"><span>${label} (${unit})</span><input aria-label="${fields[i]}" ${attrs} name="n${i}" required value="${esc(value)}"></label>`:
        `<div class="policy-measure"><dt>${label}</dt><dd>${i===5?volumeLabel(cfg[i]):`${esc(i<2?value.replace('.',','):value)} ${unit}`}</dd></div>`;
    };
    const measures = items => editing?
      `<div class="policy-measures">${items.join('')}</div>`:
      `<dl class="policy-measures">${items.join('')}</dl>`;
    const rules = `<section class="panel policy-fast" aria-label="Sửa nhanh có điều kiện">
      <div class="policy-heading"><span class="policy-mark">${icon('clipboard-check')}</span><h2>Sửa nhanh có điều kiện</h2></div>
      <article class="policy-pothole">
        ${defectType(3,'h3')}
        ${measures([[2,'Dài tối đa','mm'],[3,'Rộng tối đa','mm'],[4,'Sâu tối đa','mm'],[5,'Thể tích tối đa','m³']].map(args=>measurement(...args)))}
        <p class="policy-condition"><strong>Điều kiện</strong> Khu trú, nền còn tốt, không hỏng khe nối, an toàn và có sẵn phương án.</p>
      </article>
      <div class="policy-cracks">
        <div class="policy-crack-grid">
          ${[1,5].map((defect,i)=>`<article>${defectType(defect,'h3')}${measures([measurement(i,'Độ mở dưới','mm')])}</article>`).join('')}
        </div>
        <p class="policy-condition"><strong>Điều kiện chung</strong> Vết nứt đơn, không bong cạnh, không chênh cao, ổn định, cần xử lý và an toàn.</p>
      </div>
    </section>`;
    const other = `<div class="policy-other">
      <section class="panel"><h2>${icon('calendar-days')} Theo kế hoạch</h2><ul class="policy-types">${[0,2].map(i=>defectType(i)).join('')}</ul></section>
      <section class="panel"><h2><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg> Theo dõi</h2><ul class="policy-types">${defectType(4)}</ul></section>
    </div>`;
    const actions = draft?act('publish',`Phát hành V${n+1}`,'primary')+nav('policy','Sửa nháp',p,'edit'):(!id?nav('policy',s.draft?'Mở bản nháp':'Soạn bản mới',p,s.draft?'draft':'edit','btn primary'):'');
    const history = s.revisions.map((_,i)=>i+1).reverse().map(rev=>
      `<a class="btn" href="${url('policy',p.id,'v'+rev)}"${id==='v'+rev?' aria-current="page"':''}>V${rev}</a>`).join('');
    return top+`<div class="policy-layout">
      <div class="policy-rules">${editing?form('save',rules,'Lưu bản nháp'):rules}${other}</div>
      <aside class="panel policy-version" aria-label="Phiên bản chính sách">
        <div class="policy-version-head"><div class="policy-heading"><span class="policy-mark">${icon('sliders-horizontal')}</span><h2>Phiên bản chính sách</h2></div>${editing||draft?badge(`Dự kiến V${n+1}`,'warn'):badge(`V${v} ${v===n?'đang áp dụng':'đã lưu'}`,v===n?'good':'info')}</div>
        <p class="muted">Việc đã giao giữ nguyên phiên bản lúc giao.</p>
        ${actions?`<div class="line">${actions}</div>`:''}
        ${history?`<nav class="policy-history" aria-label="Lịch sử phiên bản"><h3>${icon('clock-3')} Lịch sử phiên bản</h3><div class="line">${history}</div></nav>`:''}
      </aside>
    </div>`;
  }
  const volumeLabel=value=>String(value).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'').replace('.',',')+' m³';
  const canReviewResult=r=>r?.state==='PENDING_PM' && r.canReview===true;
  const resultVolume=r=>r.fast?1800000:6000000; // mm³
  const resultTabs=(p,page)=>`<nav class="segment result-tabs" aria-label="Loại kết quả">${['results','fasttrack'].map((key,i)=>`<a href="${url(key,p.id)}" ${page===key?'aria-current="page"':''}>${i?'Sửa nhanh':'Tất cả kết quả'}</a>`).join('')}</nav>`;
  function resultPhotos(r) {
    const galleryLabel = 'Xem cả 3 ảnh';
    const labels = r.fast ? ['Trước sửa','Sau sửa'] : ['Hiện trạng 1','Hiện trạng 2'];
    const indices = r.fast ? [0,2] : [0,1];
    return `<section class="crew-result-photos" aria-label="Ảnh hiện trường của ${esc(r.id)}">
      <h4 class="crew-label crew-result-photo-heading">Ảnh hiện trường</h4>
      <div class="thumbs">
        ${labels.map(label=>`<span class="crew-label">${label}</span>`).join('')}
        ${indices.map((index,i)=>evidence(index,r.id+' – '+labels[i])).join('')}
        <button type="button" class="crew-gallery" data-picture="${r.fast?1:2}" aria-label="${galleryLabel} của ${esc(r.id)}" aria-haspopup="dialog">${icon('images')} ${galleryLabel}</button>
      </div></section>`;
  }
  function resultCard(r,index,page,all) {
    const project=projects.find(pr=>pr.id===r.project);
    const action=page==='fasttrack'&&canReviewResult(r)?'Duyệt kết quả':'Mở kết quả';
    const kind=r.fast?'Sửa nhanh':'Chỉ đo';
    return `<article class="item crew-result-card">${pmStt(index)}<div class="crew-summary">
      <div class="crew-result-title"><h3>${mono(r.id)}</h3><span class="muted">${kind}</span></div>
      ${all?`<small class="muted">${esc(project.name)}</small>`:''}
      ${badge(verdicts[r.state],resultTone(r.state))}
      <dl class="crew-result-facts">
        ${fact('Nhiệm vụ',mono(r.task))}
        ${fact('Hư hỏng','Ổ gà '+mono(r.defect))}
        ${fact('Mức độ',severity[r.severity]||'Chưa đánh giá')}
        ${fact('Thể tích',volumeLabel(resultVolume(r)/1e9))}
      </dl>
      <a class="crew-result-action" href="${url(page,project.id,r.id)}" aria-label="${action} ${esc(r.id)}">${action} ${icon('arrow-right')}</a>
      </div>${resultPhotos(r)}</article>`;
  }
  function resultRows(rows,page,all) {
    return `<div class="crew-results">
      <div class="crew-stt-head crew-result-head"><span>STT</span><span>Hồ sơ</span>
        <span><span class="crew-result-photo-title">Ảnh hiện trường</span><small class="crew-sample-note">Ảnh mẫu dùng lại giữa các hồ sơ</small></span>
      </div>
      ${rows.map((r,index)=>resultCard(r,index,page,all)).join('')}
    </div>`;
  }
  function list(page,p) {
    const crew=page==='crew', all=p.id==='all', k=page+p.id, filter=filters[k]||'';
    const options=crew?states:verdicts;
    const kind=filters['kind'+k]||'';
    const query=filters['query'+k]||'';
    const rows=visibleRecords(page,p);
    const create=all?(crew?'<button class="btn primary" data-pick-crew>Tạo công việc</button>':''):crew?nav('crew','Tạo công việc',p,'new','btn primary'):nav('acceptance','Nghiệm thu sửa chữa',p);
    const top=head(pages[page],(crew?nav('calendar',icon('calendar-days')+' Lịch công việc',p):'')+create)+(crew?'':resultTabs(p,page));
    const bar=`<div class="section-head crew-toolbar"><h2 data-crew-count${crew?' aria-live="polite"':''}>${rows.length} ${crew?'công việc':'kết quả'}</h2><div class="line">${crew?`<input type="search" data-crew-query placeholder="Tìm mã, đội, tuyến" aria-label="Tìm mã công việc, đội hoặc tuyến" value="${esc(query)}"><select aria-label="Loại nhiệm vụ" data-crew-filter="kind${k}">${Object.entries({'':'Tất cả loại',...types,NORMAL:'Sửa theo kế hoạch'}).map(([key,l])=>opt(key,l,kind)).join('')}</select>`:''}<select aria-label="Lọc trạng thái" data-crew-filter="${k}">${opt('','Tất cả trạng thái',filter)}${Object.entries(options).map(([key,l])=>opt(key,l,filter)).join('')}</select></div></div>`;
    const notice=crew&&!all&&!policy[p.id].revisions.length?`<div class="panel pad between"><strong>Chưa đủ chính sách cho 6 loại hư hỏng.</strong> ${nav('policy','Thiết lập chính sách',p)}</div>`:'';
    return top+`<div class="stack">${notice}<section class="panel">${bar}<div data-crew-records>${recordList(page,p,rows)}</div></section>
      </div>`;
  }
  function visibleRecords(page,p) {
    const crew=page==='crew', key=page+p.id, state=filters[key], kind=filters['kind'+key];
    const query=simplified(filters['query'+key]||'');
    const rows=(crew?tasks:results).filter(t=>belongs(p,t.project)&&
      (!kind||t.kind===kind)&&(!state||(crew?taskState(t):t.state)===state)&&
      (!query||simplified([t.id,teams[t.crew],taskRoute(t)].join(' ')).includes(query)));
    if(crew)rows.sort((a,b)=>taskPriority(a)-taskPriority(b)||
      (a.package?.due||a.due).localeCompare(b.package?.due||b.due));
    return rows;
  }
  function recordList(page,p,rows) {
    const crew=page==='crew', all=p.id==='all', key=page+p.id;
    if(!rows.length){
      return empty(filters[key]||filters['kind'+key]||filters['query'+key]
        ?`Không có dòng phù hợp. ${act('reset','Xóa bộ lọc')}`
        :`Chưa có ${crew?'công việc':'kết quả đồng bộ'} trong dự án.`);
    }
    if(!crew)return resultRows(rows,page,all);
    const content=rows.map((t,index)=>{
      const proj=projects.find(x=>x.id===t.project), state=taskState(t), due=t.package?.due||t.due, late=t.package?t.package.late:t.late;
      const href=url(page,proj.id,t.id);
      return `<tr><td class="crew-stt-col">${pmStt(index)}</td><th scope="row"><a class="crew-id mono" href="${href}">${t.id}</a><div>${taskName(t)}</div></th>
        <td><b>${esc(taskRoute(t))}</b><p class="muted">${teams[t.crew]||'Chưa phân công'}</p>${all?`<small class="muted">${esc(proj.name)}</small>`:''}</td>
        <td class="crew-due"><small class="crew-label crew-mobile-label">Hạn hoàn thành</small><time datetime="${due}">${fmt(due)}</time></td>
        <td class="crew-flags"><div>${badge(states[state],statusTone(state))}${overdue(t)?badge('Trễ hạn','bad'):late?badge('Đã nộp trễ','warn'):''}</div></td>
        <td class="crew-open"><a class="btn" href="${href}" aria-label="Mở ${t.id}">Mở</a></td></tr>`;
    }).join('');
    return `<table class="crew-table crew-task-table" aria-label="Danh sách phân công"><thead><tr><th scope="col" class="crew-stt-col">STT</th><th scope="col" class="crew-task-heading">Công việc</th><th scope="col">Tuyến và đội</th><th scope="col">Hạn hoàn thành</th><th scope="col" class="crew-status-heading">Trạng thái</th><th scope="col">Chi tiết</th></tr></thead><tbody>${content}</tbody></table>`;
  }
  function createTask(p) {
    const params=new URLSearchParams(location.hash.split('?')[1]);
    const target=params.get('target'), requestedRoute=params.get('routeId');
    const verification=verificationRequest(p.id);
    if(target==='R24'&&!verification)return missing('crew',p);
    const routes=routesFor(p.id).filter(r=>!verification||r.id===verification.routeId);
    if(verification)forms[p.id]={kind:'FIELD',routeId:verification.routeId,due:future(),from:'R24'};
    else if(forms[p.id]?.from==='R24')delete forms[p.id];
    if (p.id===east && target==='R18' && forms[p.id]?.from!==target) forms[p.id]={kind:'FIELD',routeId:'KD-MAIN',due:future(),from:target};
    const f=forms[p.id] ||= {kind:'SURVEY',routeId:routes[0].id,due:future()};
    if(requestedRoute!==f.fromRoute&&routes.some(r=>r.id===requestedRoute)){
      f.routeId=requestedRoute;f.fromRoute=requestedRoute;
    }
    const busy=holder(p.id,f.routeId), ready=hasPolicy(p.id);
    let points=[];
    if(f.kind==='MEASURE')points={ 'KD-MAIN':['HH-031'],'KD-NE':['HH-044'] }[f.routeId]||[];
    if(f.kind==='MEASURE'&&p.id!==east)points=defects.filter(d=>d.routeId===f.routeId).map(d=>d.id);
    if(f.kind==='FIELD'&&f.routeId==='KD-MAIN')points=['HS-017 / R18 / P-085'];
    if(f.kind==='FIELD'&&f.routeId==='KD-NE')points=results.filter(r=>r.state==='VERIFICATION_REQUIRED'&&!r.follow).map(r=>`${r.id} / ${r.point}`);
    if(verification)points=[verification.label];
    const field=f.kind==='SURVEY'?'<p class="muted">Khảo sát toàn tuyến. Chuyến có thể kết thúc với 0 lỗi.</p>':points.length?select(f.kind==='MEASURE'?'Mã hư hỏng':'Nguồn và điểm xác minh','target',Object.fromEntries(points.map(x=>[x,x])),f.target):'<p>Chưa có điểm phù hợp trên tuyến này.</p>';
    const locked = !ready || !!busy || (f.kind!=='SURVEY'&&!points.length);
    const html=`<div class="form-grid">${select('Loại công việc','kind',verification?{FIELD:types.FIELD}:types,f.kind)}
      ${select('Tuyến','routeId',Object.fromEntries(routes.map(r=>[r.id,r.name])),f.routeId)}</div>${field}${dateField(f.due)}
      ${busy?`<div class="crew-callout between"><strong>Tuyến đang bận</strong>${nav('crew',`Xem ${busy.id} giữ tuyến`,p,busy.id)}</div>`:''}
      ${!ready?`<div class="crew-callout between">Cần phát hành chính sách trước khi tạo việc. ${act('setup','Thiết lập chính sách')}</div>`:''}`;
    const statuses=routes.map((r,index)=>{
      const owner=holder(p.id,r.id);
      return `<div class="item between crew-route ${f.routeId===r.id?'is-current':''}">${pmStt(index)}<strong>${esc(r.name)}</strong>${owner?nav('crew',owner.id,p,owner.id,'btn'):badge('Còn trống','good')}</div>`;
    }).join('');
    return head('Tạo việc hiện trường',nav('crew','Quay lại',p))+`<div class="split crew-layout"><div class="stack">${box('Thông tin công việc',`<div class="pad">${form('create',html,'Tạo bản nháp',locked)}</div>`)}</div>
      <aside class="stack">${box('Tình trạng tuyến','<div class="crew-stt-head crew-list-head">STT</div>'+statuses)}<div class="panel pad stack"><h2>Giao gói sửa chữa</h2><p>Giao cả gói sau khi Giám sát phê duyệt phương án.</p><div>${nav('packages','Mở gói sửa chữa',p)}</div></div></aside></div>`;
  }
  function taskDetail(p,t) {
    if(!t)return missing('crew',p);
    const busy=holder(p.id,t.routeId), n=policy[p.id].revisions.length, state=taskState(t);
    const due=t.package?.due||t.due, late=t.package?t.package.late:t.late;
    const other=busy&&busy!==t;
    const busyLink=other?nav('crew',`Tuyến do ${busy.id} giữ`,p,busy.id):'';
    let controls='';
    if(state==='DRAFT')controls=busyLink||(n?act('assign','Giao việc','primary'):act('setup','Thiết lập chính sách'));
    if(['OFFERED','DECLINED'].includes(state))controls=canTransfer(t)?act('transfer',icon('users')+' Đổi đội','primary'):busyLink;
    if(state==='OFFERED'&&overdue(t))controls+=act('extend',icon('clock-3')+' Gia hạn');
    if(state==='SUBMITTED'&&!t.package)controls=results.some(r=>r.task===t.id)?nav('results','Xem kết quả',p):nav('audit','Nhật ký dự án',p);
    if(t.verificationTargets)controls+=nav('case','Xem hồ sơ xác minh',p,t.verificationTargets[0].caseId);
    const descriptions={
      DRAFT:n?`Khi giao, đội sẽ sử dụng chính sách V${n}.`:'Cần phát hành chính sách trước khi giao.',
      OFFERED:t.transfers?'Đội mới tải đủ hồ sơ và chỉ có thể nhận việc khi có mạng.':'Đội tải đủ hồ sơ và nhận việc khi có mạng. Sau đó có thể làm việc khi mất mạng.',
      DECLINED:'Đội đã từ chối. Bạn có thể chuyển nếu còn lượt và tuyến còn trống.',
      ACCEPTED:'Đội đã nhận việc khi có mạng và có thể làm việc khi mất mạng. Bạn không thể đổi đội.',
      SUBMITTED:t.package?'Đã nộp cả vòng. Tuyến mở sau khi Giám sát xác nhận hoàn tất.':'Đội đã nộp kết quả.',
      CLOSED:'Giám sát đã xác nhận hoàn tất và nhả tuyến.'
    };
    const facts = fact('Tuyến',esc(taskRoute(t)))+fact('Người được giao',teams[t.crew]||'Chưa giao')+
      fact('Hạn hoàn thành',`<div class="line"><time datetime="${due}">${fmt(due)}</time>${overdue(t)?badge('Trễ hạn','bad'):late?badge('Đã nộp trễ','warn'):''}</div>`)+
      fact('Chính sách ghim',t.rev?projectLink(p,t.rev):'Ghim khi giao')+
      (t.package?fact('Gói sửa chữa',nav('acceptance',t.target,p,t.target)):t.target?fact('Điểm cần thực hiện',mono(t.target)):'');
    const routeStatus=busy===t?`Đang giữ tuyến – ${t.id}`:other?`Tuyến do ${busy.id} giữ`:'Tuyến còn trống';
    return head(`${t.id} – ${taskName(t)}`,nav('crew','Danh sách công việc',p))+`<div class="split crew-layout crew-task-detail">
      ${box('Thông tin công việc',`<dl class="crew-facts">${facts}</dl>`)}
      <aside class="panel crew-status crew-dispatch" aria-labelledby="crew-dispatch-title">
        <div class="crew-dispatch-head"><div class="crew-title">${icon('clipboard-list')}<h2 id="crew-dispatch-title">Điều phối công việc</h2></div>
        ${badge(states[state],statusTone(state))}</div>
        <div class="crew-dispatch-status"><strong class="crew-dispatch-route">${icon('route')} ${routeStatus}</strong>
        ${state!=='DRAFT'?`<dl class="crew-dispatch-quota"><dt>Lượt chuyển đã dùng</dt><dd>${t.transfers}/1</dd></dl>`:''}</div>
        <p>${descriptions[state]}</p>
        ${controls?`<div class="crew-dispatch-actions">${controls}</div>`:''}
        ${nav('policy',icon('file-text')+'<span>Chính sách hiện hành</span>'+icon('arrow-right'),p,'','crew-dispatch-policy')}
      </aside>
      ${box('Lịch sử công việc',`<div class="crew-history">${timeline(t.history)}</div>`)}</div>`;
  }
  function resultDetail(p,r,page) {
    if(!r)return missing('results',p);
    const review=canReviewResult(r)?`<div class="stack">${act('accept','Xác nhận kết quả','primary')}<div class="line">${act('verify','Xác minh lại')}${r.fast?act('normal','Chuyển sang kế hoạch'):''}</div></div>`:`<div>${esc(r.reason || 'Chưa đủ điều kiện hậu kiểm')}</div><div class="line">${r.point?`${mono(r.point)}${r.follow?nav('crew','Xem chuyến xác minh',p,r.follow):act('follow','Lập chuyến xác minh')}`:r.state==='TO_NORMAL'?nav('defects','Xem lỗi '+r.defect,p,r.defect)+nav('packages','Lập gói sửa chữa',p,'new'):''}</div>`;
    const facts = fact('Nhiệm vụ',mono(r.task))+fact('Kích thước',r.fast?'300 × 200 × 30 mm':'500 × 300 × 40 mm')+
      fact('Thể tích',volumeLabel(resultVolume(r)/1e9))+fact('GPS hiện trạng','10.77000, 106.70000 ±8 m')+
      fact('Mức độ',severity[r.severity]||'Chưa đánh giá')+(r.fast?fact('Điều kiện sửa tại chỗ',badge('Đạt 5/5','good')):'');
    return head(`${r.id} – ${r.fast?'Sửa nhanh':'Chỉ đo'}`,nav(page,page==='fasttrack'?'Về kết quả sửa nhanh':'Danh sách kết quả',p))+`<div class="split crew-layout">
      <div class="stack"><section class="panel"><div class="section-head"><h2>Ổ gà – ${r.defect}</h2>${badge(verdicts[r.state],resultTone(r.state))}</div>
      <dl class="crew-facts">${facts}</dl></section>
      <section class="panel"><div class="section-head"><h2>Ảnh hiện trường</h2><span class="crew-label">3 ảnh mẫu</span></div>
      <div class="pad stack">${proof(r)}</div></section></div>
      <aside class="stack"><section class="panel pad stack crew-status crew-decision"><div class="crew-title">${icon('clipboard-check')}<h2>Hậu kiểm kết quả</h2></div>
      ${review}</section>
      ${box('Nguồn đồng bộ',row('Công việc',nav('crew',r.task,p,r.task))+row('Phiên bản',projectLink(p,r.rev))+row('Hạn nộp','14/12/2026 – 17:00')+row('Đồng bộ lúc 17:08',badge('Trễ 8 phút','warn'))+row('Lý do','Chưa có'))}</aside></div>`;
  }
  function context(){
    const state=view();
    const v={...state,project:state.project?.id||state.project,id:state.id||state.caseId||''};
    const p=projects.find(x=>x.id===v.project);
    return {v,p,t:tasks.find(x=>x.project===v.project&&x.id===v.id),r:results.find(x=>x.project===v.project&&x.id===v.id)};
  }
  document.addEventListener('input',e=>{
    if(!e.target.matches('[data-crew-query]'))return;
    const {project:p}=view();
    filters['querycrew'+p.id]=e.target.value;
    const rows=visibleRecords('crew',p);
    $('[data-crew-count]').textContent=rows.length+' công việc';
    $('[data-crew-records]').innerHTML=recordList('crew',p,rows);
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.dataset.crewFilter){
      const key=el.dataset.crewFilter;
      filters[key]=el.value;
      render();
      document.querySelector(`[data-crew-filter="${key}"]`)?.focus({preventScroll:true});
      return;
    }
    const f=el.closest('[data-crew-form="create"]');
    if(!f)return;
    const {p}=context();
    if(!p)return;
    const data=Object.fromEntries(new FormData(f));
    Object.assign(forms[p.id],data);
    if(el.name==='kind'||el.name==='routeId'){
      render();
      document.querySelector(`[data-crew-form="create"] [name="${el.name}"]`)?.focus({preventScroll:true});
    }
  });
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-crew-do]');
    if(!el)return;
    const a=el.dataset.crewDo,{v,p,t,r}=context();
    if(a==='cancel')return closeDialog();
    if(a==='reset'){
      const key=v.page+v.project;
      for(const prefix of ['','kind','query'])delete filters[prefix+key];
      render();
      ($('[data-crew-query]')||$('[data-crew-filter]'))?.focus({preventScroll:true});
      return;
    }
    if(!p)return;
    const s=policy[p.id],n=s.revisions.length;
    const popup=(title,body,label)=>openDialog(title,form(a,body,label,false,true),el);
    if(a==='setup'){backTo[p.id]=['crew',v.id];return goTo('policy',p.id);}
    if(a==='publish'&&s.draft)return popup(`Phát hành chính sách V${n+1}`,`<p>${esc(p.name)} – Đủ 6 loại. Chỉ công việc giao từ bây giờ dùng V${n+1}. Công việc đã giao giữ bản cũ.</p>`,'Phát hành');
    if(t){
      const eligible=Object.fromEntries(teams.map((name,i)=>[i,name]).filter(([i])=>i!==t.crew&&canAssign(p.id,i)));
      const choose=select('Đội đủ điều kiện','crew',eligible);
      if(a==='assign')return popup('Giao việc cho đội',`<div>${t.id} – ${esc(taskRoute(t))} – Chính sách V${n}</div>${choose}<input type="hidden" name="rev" value="${n}">`,'Xác nhận giao');
      if(a==='transfer'&&canTransfer(t))return popup('Đổi đội',`<div>Đang giao cho ${teams[t.crew]}. Chuyển lần này dùng 1/1 lượt. Đội mới chỉ có thể nhận việc. Giữ chính sách V${t.rev} và hạn hiện tại.</div>${choose}<p>Xác nhận sau khi đã liên hệ với đội mới.</p>`,'Xác nhận đã liên hệ và chuyển');
      if(a==='extend')return popup('Gia hạn công việc',`<div>Hạn cũ – ${fmt(t.due)}</div>${dateField(future())}${reason}`,'Lưu hạn mới');
    }
    if(!r)return;
    if(a==='follow'){forms[p.id]={routeId:'KD-NE',kind:'FIELD',target:`${r.id} / ${r.point}`,due:future()};return goTo('crew',p.id,'new');}
    const label={accept:'Xác nhận kết quả',verify:'Xác minh lại',normal:'Chuyển sang kế hoạch'}[a];
    if(label&&canReviewResult(r))return popup(label,`<div>${r.id} – ${r.defect}</div>${a==='verify'?'<p>Tạo điểm xác minh mới. Bộ ảnh đã nộp được giữ nguyên.</p>':r.severity?`<div>Mức độ – ${severity[r.severity]}</div>`:select('Mức độ','severity',{'':'Chọn mức độ',...severity})}${reason}`,label);
  });
  document.addEventListener('submit',e=>{
    const f=e.target, a=f.dataset.crewForm;
    if(!a)return;
    e.preventDefault();
    const {v,p,t,r}=context();
    if(!p)return;
    const d=Object.fromEntries(new FormData(f)), s=policy[p.id], n=s.revisions.length;
    function error(text){const el=f.querySelector('[data-crew-error]');el.hidden=false;el.textContent=text;}
    function done(text,page,id){
      logPM(p.id,id||t?.id||r?.id||p.code,text,page||v.page,id||v.id,teams[t?.crew]||p.name);
      if(a!=='create'&&a!=='save')closeDialog();
      if(page)goTo(page,p.id,id);else render();
      toast(text+' – Dữ liệu mẫu');
    }
    if('reason' in d&&!d.reason.trim())return error('Nhập lý do trước khi xác nhận.');
    if(d.due&&!(new Date(d.due)>new Date()))return error('Chọn hạn sau thời điểm hiện tại.');
    if(a==='save'){
      const values=fields.map((_,i)=>String(d['n'+i]??'').trim().replace(',','.'));
      for(const [i,value] of values.entries()){
        const decimal=i<2||i===5;
        const fraction=value.split('.')[1]||'';
        if(decimal){
          if(!/^\d+(?:\.\d+)?$/.test(value)||!/[1-9]/.test(value)||fraction.length>(i===5?9:28)||value.replace(/^0+/,'').replace('.','').length>28)
            return error(fields[i]+' cần số dương, tối đa 28 chữ số'+(i===5?' và 9 chữ số sau dấu phẩy.':'.'));
          values[i]=value.replace(/^0+(?=\d)/,'');
        }else{
          if(!/^\d+$/.test(value)||Number(value)<1||Number(value)>2147483647)return error(fields[i]+' cần số nguyên dương trong phạm vi cho phép.');
          values[i]=Number(value);
        }
      }
      s.draft=values;
      return done('Đã lưu nháp','policy','draft');
    }
    if(a==='publish'&&s.draft){
      s.revisions.push(s.draft);delete s.draft;
      finishJob('policy','',p.id);
      return done(`Đã phát hành V${n+1}`,'policy','');
    }
    if(a==='create'){
      const busy=holder(p.id,d.routeId);
      if(busy)return error(`Tuyến do ${busy.id} giữ. Mở lại để kiểm tra.`);
      if(!n||routeById(d.routeId)?.projectId!==p.id)return error('Kiểm tra chính sách và tuyến công việc.');
      if(d.kind!=='SURVEY'&&!d.target)return error('Chọn điểm cần thực hiện.');
      const verify=verificationRequest(p.id);
      if(new URLSearchParams(location.hash.split('?')[1]).get('target')==='R24'&&(!verify||d.routeId!==verify.routeId||d.kind!=='FIELD'||d.target!==verify.label))return error('Điểm hoặc tuyến đã thay đổi. Hãy mở lại hồ sơ.');
      const id=`CV-N${tasks.length+1}`;
      tasks.unshift({id,project:p.id,verificationTargets:verify?.targets,routeId:d.routeId,kind:d.kind,due:d.due,target:d.target,state:'DRAFT',transfers:0,history:[`${fmt(new Date())} — Tạo bản nháp`]});
      const source=results.find(x=>x.project===p.id&&x.point&&d.target===`${x.id} / ${x.point}`);
      if(source)source.follow=id;
      delete forms[p.id];delete backTo[p.id];filters['crew'+p.id]='';
      return done('Đã tạo công việc','crew',id);
    }
    const now=fmt(new Date());
    if(t&&a==='assign'&&t.state==='DRAFT'){
      const busy=holder(p.id,t.routeId);
      if(busy)return error(`Tuyến do ${busy.id} giữ. Mở lại để kiểm tra.`);
      if(!n||n!==Number(d.rev)||!teams[d.crew]||!canAssign(p.id,+d.crew))return error('Chính sách hoặc đội đã đổi. Mở lại để kiểm tra.');
      if(t.verificationTargets&&!reserveVerification(t.routeId,t.verificationTargets,t.id))return error('Điểm đã thay đổi. Hãy kiểm tra lại hồ sơ.');
      t.crew=Number(d.crew);t.crewId=users[t.crew].userId;t.rev=n;t.state='OFFERED';
      t.history.push(`${now} — Giao ${teams[t.crew]} – V${n} – Hạn ${fmt(t.due)}`);
      return done('Đã giao, chờ đội nhận');
    }
    if(t&&a==='transfer'&&canTransfer(t)&&teams[d.crew]&&canAssign(p.id,+d.crew)&&t.crew!==Number(d.crew)){
      t.history.push(`${now} — Quản lý đã liên hệ và chuyển từ ${teams[t.crew]} sang ${teams[d.crew]} – V${t.rev}`);
      t.crew=Number(d.crew);t.crewId=users[t.crew].userId;t.transfers=1;t.state='OFFERED';
      if(t.package)t.package.crew=teams[t.crew].split(' – ')[0];
      return done('Đã đổi đội');
    }
    if(t&&a==='extend'&&t.state==='OFFERED'&&overdue(t)){
      t.history.push(`${now} — Đổi hạn ${fmt(t.due)} → ${fmt(d.due)} – ${d.reason.trim()}`);
      t.due=d.due;if(t.package)t.package.due=t.due;finishJob('crew',t.id);
      return done('Đã gia hạn');
    }
    if(r&&canReviewResult(r)&&['accept','verify','normal'].includes(a)&&(a!=='normal'||r.fast)){
      if(a==='verify')r.point=`P-${r.id.slice(-3)}`;
      else if(!r.severity&&!severity[d.severity])return error('Chọn mức độ hư hỏng.');
      else r.severity ||= d.severity;
      r.state={accept:'ACCEPTED',verify:'VERIFICATION_REQUIRED',normal:'TO_NORMAL'}[a];
      r.reason=d.reason.trim();
      if(a==='normal'||(a==='accept'&&!r.fast)){
        const routeId=tasks.find(task=>task.id===r.task).routeId;
        window.dispatchEvent(new CustomEvent('pm-defect',{detail:{projectId:r.project,routeId,id:r.defect,title:'Ổ gà',source:'Đội – '+r.id,coords:[106.70000,10.77000],photo:0,severity:severity[r.severity],normal:a==='normal'}}));
      }
      finishJob('results',r.id);
      return done(verdicts[r.state]);
    }
    error('Thao tác không còn khả dụng. Đóng và kiểm tra lại hồ sơ.');
  });
  registerPM(['policy','crew','results','fasttrack'],(page,p,id='')=>{
    if(page==='fasttrack'&&id&&p.id!=='all')return crewView(resultDetail(p,results.find(r=>r.fast&&r.id===id&&r.project===p.id),page));
    if(page==='fasttrack'){
      const rows=results.filter(r=>r.fast&&belongs(p,r.project));
      const count=state=>rows.filter(r=>r.state===state).length;
      const current=projects.filter(pr=>belongs(p,pr.id));
      return crewView(head(pages.results,nav('policy',icon('sliders-horizontal')+' Chính sách sửa nhanh',p))+resultTabs(p,page)+`<div class="split crew-layout crew-fasttrack-list">
      <section class="panel"><div class="section-head"><h2>Kết quả sửa nhanh</h2><span class="crew-label">${rows.length} hồ sơ</span></div>
      ${rows.length?resultRows(rows,page,p.id==='all'):empty('Chưa có kết quả sửa nhanh được đồng bộ.')}</section>
      <aside class="stack">${box('Trạng thái xử lý',Object.entries(verdicts).map(([k,title])=>row(title,count(k))).join(''))}
      <section class="panel pad stack"><h2>Chính sách áp dụng</h2><p class="muted">Kiểm tra ảnh, số đo và phiên bản chính sách khi giao việc.</p>
      ${rows.length?'<div class="crew-stt-head">STT</div>':''}${rows.map((r,index)=>`<div class="crew-policy-link">${pmStt(index)}${nav('policy',r.id+' phiên bản '+r.rev,current.find(pr=>pr.id===r.project),'v'+r.rev)}</div>`).join('')}</section></aside></div>`);
    }
    if(page==='policy')return crewView(policyPage(p,id||''));
    if(!id||p.id==='all')return crewView(list(page,p));
    if(page==='crew')return crewView(id==='new'?createTask(p):taskDetail(p,tasks.find(t=>t.id===id&&t.project===p.id)));
    return crewView(resultDetail(p,results.find(r=>r.id===id&&r.project===p.id),page));
  });
  return {members,canAssign,holder,hasPolicy,registerNormal,tasks,taskName,taskState,states,teams,types,results};
})();
