(function PMFlight(){
  'use strict';
  // Preview R4 Lần 2. All IDs, missions, frames and decisions are in-memory fixtures.
  const main = 'kenh-dong';
  const assignedOperator=(pid,index)=>{
    const member=operatorMembers(pid)[index];
    return member?{operatorId:member.id,operator:member.name}:null;
  };
  const operatorsFor=pid=>operatorMembers(pid).map(member=>member.name);
  const labels = {POTHOLE:'Ổ gà',LONGITUDINAL_CRACK:'Nứt dọc',TRANSVERSE_CRACK:'Nứt ngang',OBLIQUE_CRACK:'Nứt xiên',ALLIGATOR_CRACK:'Nứt da cá',REPAIR_PATCH:'Miếng vá'};
  const levels = {LOW:'Nhẹ',MEDIUM:'Trung bình',HIGH:'Nặng',CRITICAL:'Nghiêm trọng'};
  const decisions = {CONFIRM:'Tạo lỗi mới',LINK:'Gắn vào lỗi có sẵn',DISMISS:'Loại ứng viên'};
  const requests = {FIRST_UPLOAD:'Nộp đoạn quay đầu tiên',REPLACE_VIDEO:'Thay MP4 có GPS nhúng',PARTIAL_REFILM:'Bay bù 5.720 – 6.000 m'};

  const strips = [['A',0,9000],['B',3400,6100]];
  const metres = n => n.toLocaleString('vi-VN');
  const range = leg => `${metres(leg.fromM)} – ${metres(leg.toM)} m`;
  const legs = strips.flatMap(([stripId,start,end])=>{
    const result=[];
    for(let fromM=start;fromM<end;fromM+=3000){
      result.push({legId:stripId+(result.length+1),stripId,fromM,toM:Math.min(fromM+3000,end)});
    }
    return result;
  });
  const missions = [
    {id:'BAY-021',project:main,...assignedOperator(main,0),version:1,selected:1,legs:legs.map((l,i)=>({
      ...l,clip:i===3?null:`MP4-21-${i+1}`,review:i===0?'RV-021':null,
      action:[null,'PARTIAL_REFILM','REPLACE_VIDEO','FIRST_UPLOAD'][i]
    }))},
    {id:'BAY-020',project:main,...assignedOperator(main,1),version:1,selected:0,ready:true,
      legs:legs.slice(0,3).map((l,i)=>({...l,clip:`MP4-20-${i+1}`}))}
  ];
  const candidates = [
    {id:'AI-012',project:main,code:'POTHOLE',photo:0,point:'10.77000, 106.70000',vertex:4,source:'KH-088'},
    {id:'AI-013',project:main,code:'LONGITUDINAL_CRACK',photo:1,point:'10.77218, 106.70422',vertex:5,source:'KH-089'},
    {id:'AI-014',project:main,code:'REPAIR_PATCH',photo:2,point:'10.77570, 106.71090',vertex:6,source:'KH-090',goodPatch:true}
  ];
  missions[0].due='2026-12-16T15:00';
  missions[1].due='2026-12-14T14:00';
  candidates.forEach(c=>c.mission='BAY-020');
  for(let i=0;i<18;i++){
    const project=extraProjects[i%8].id, id='BAY-'+(101+i);
    const ready=i<10, day=String(5+i).padStart(2,'0');
    missions.push({id,project,...assignedOperator(project,i%2),version:1,selected:0,ready,fresh:!ready,
      due:`2026-12-${day}T${i%2?10:15}:00`,legs:legs.slice(0,3).map((l,j)=>({...l,clip:ready?'MP4-'+id+'-'+j:null}))});
    if(ready)for(let j=0;j<(i<7?2:1);j++){
      const coords=lines[routesFor(project)[0].id][3+j];
      candidates.push({id:'AI-'+(101+candidates.length),mission:id,project,code:j?'LONGITUDINAL_CRACK':'POTHOLE',photo:j,
        point:coords.slice().reverse().join(', '),vertex:3+j,source:'KH-'+(201+candidates.length)});
    }
  }
  function snapshot(pid){
    const r=routesFor(pid)[0];
    return {routeId:r.id,version:sets.get(r.id)?.version||1,rows:segmentRows(r).map(row=>({...row}))};
  }
  for(const m of missions)m.geometry=snapshot(m.project);
  // Explicit sample media bindings. W12 alone cannot supply these relationships.
  const sampleFrames=new Map([
    ['AI-012',{offset:0,scene:0}],['AI-013',{offset:4,scene:1}],['AI-014',{offset:8,scene:2}]
  ]);
  function frame(c){
    const m=missions.find(x=>x.project===c.project&&x.id===c.mission);
    if(!m?.ready||c.project!==main||m.id!=='BAY-020'||m.geometry?.routeId!=='KD-MAIN'||
       m.geometry.version!==1||!m.legs.some(l=>l.legId==='A1'&&l.clip==='MP4-20-1'))return null;
    return sampleFrames.get(c.id);
  }
  window.pmFlights=missions;
  window.addEventListener('pm-search-records',({detail:add})=>{
    candidates.forEach(c=>add(c.project,'ai',c.id,'Thẩm định '+labels[c.code],c.mission));
  });
  const targetIds = pid=>defects.filter(d=>d.projectId===pid).map(d=>d.id);
  const draft = {id:'new',project:main,selected:0,legs};
  let seq=21;
  const filters={};
  const style=`<style>
    .flight-work .flight-legs{display:grid;gap:11px}
    .flight-work .flight-strip{display:grid;grid-template-columns:42px minmax(0,1fr);gap:8px;align-items:stretch}
    .flight-work .flight-strip h3{display:grid;place-content:center;align-self:stretch;border-radius:9px;background:var(--soft);text-align:center;font-size:12px}
    .flight-work .flight-strip>div{display:grid;grid-template-columns:repeat(var(--legs),minmax(0,1fr));gap:8px}
    .flight-work .flight-leg{display:grid;gap:4px;justify-items:start;text-align:left;white-space:normal;height:auto;padding:9px 8px;color:inherit;border:1px solid var(--line);border-radius:9px;background:var(--surface);font:inherit;font-size:13px;cursor:pointer}
    .flight-work .flight-leg[aria-pressed=true]{background:var(--tint);color:var(--brand)}
    .flight-work .flight-leg:hover:not([aria-pressed=true]){background:var(--soft)}
    .flight-work .flight-leg>span:not(.pill){font-variant-numeric:tabular-nums;color:var(--muted)}
    .flight-work .flight-meta{gap:5px 14px;margin-top:4px;font-size:12px;color:var(--muted)}
    .flight-work .flight-meta span{display:inline-flex;gap:5px;align-items:center}
    .flight-work .flight-meta svg{width:14px;height:14px;flex:none;color:var(--brand)}
    .flight-work [data-flight-filter]{width:auto;max-width:100%}
    .flight-work .flight-jump{display:none}
    .flight-work .flight-board{display:grid;gap:16px;grid-template-columns:minmax(0,1.85fr) minmax(250px,1fr);grid-template-areas:"legs inspect" "map inspect";align-items:start}
    .flight-work .flight-planning{grid-area:legs}
    .flight-work .flight-mapping{grid-area:map}
    .flight-work [data-flight-inspect]{grid-area:inspect;align-content:start}
    .flight-work .flight-count{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
    .flight-work .flight-track-card{padding:12px;background:var(--soft);border-radius:10px;border:1px solid var(--line)}
    .flight-work .flight-track{display:block;width:100%;height:64px;color:inherit}
    .flight-work .flight-track-legend{display:flex;align-items:center;gap:6px;color:var(--brand);font-weight:650}
    .flight-work .flight-track-legend::before{content:"";width:18px;height:2px;border-radius:2px;background:var(--brand)}
    .flight-work .flight-track-axis{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:6px;font-size:11px;color:var(--muted)}
    .flight-work .flight-track-axis span:nth-child(2){text-align:center}
    .flight-work .flight-list{display:grid;grid-template-columns:minmax(0,2.2fr) minmax(250px,1fr);grid-template-areas:"flights priority";gap:16px;align-items:start}
    .flight-work .flight-list:not(:has(.flight-priority)){grid-template-columns:minmax(0,1fr);grid-template-areas:"flights"}
    .flight-work .flight-list-main{grid-area:flights;display:grid;gap:10px;min-width:0}
    .flight-work .flight-list-head{padding:0 2px;gap:8px}
    .flight-work .flight-filter{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted)}
    .flight-work .flight-rows,.flight-work .flight-progress,.flight-work .flight-priority-list,.flight-work .flight-priority-groups{padding:0;margin:0;list-style:none}
    .flight-work .flight-rows{display:grid;gap:10px}
    .flight-work .flight-stt-head,#ai-queue-rows .flight-stt-head{color:var(--muted);font-size:12px;font-weight:650}
    .flight-work .flight-list-main>.flight-stt-head{padding-inline:13px}
    .flight-work .flight-priority .flight-stt-head{padding:5px 16px 0}
    .flight-work .flight-card{display:grid;grid-template-columns:28px minmax(0,1fr);gap:12px 8px;padding:15px 12px}
    .flight-work .flight-card>.pm-stt{grid-row:1/3;align-self:start;padding-top:2px}
    .flight-work .flight-card>:not(.pm-stt){min-width:0}
    .flight-work .flight-card-footer{grid-column:2}
    .flight-work .flight-width-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:8px}
    #ai-queue-rows .flight-stt-head{padding-inline:12px}
    #ai-queue-rows .queue-card{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:8px;padding-inline:12px;text-align:start}
    #ai-queue-rows .queue-card .pill{white-space:normal}
    .flight-work .flight-identity{display:flex;align-items:center;gap:9px}
    .flight-work .flight-identity>svg{box-sizing:content-box;width:18px;height:18px;padding:9px;border-radius:10px;color:var(--brand);background:var(--tint);flex:none}
    .flight-work .flight-identity h3{font-size:16px;line-height:1.3}
    .flight-work .flight-card-top{flex-wrap:nowrap;align-items:center}
    .flight-work .flight-card-top .pill{text-align:center;white-space:normal}
    .flight-work .flight-card-meta{margin:0;padding:0 0 10px;border-bottom:1px solid var(--line);gap:5px 16px}
    .flight-work .flight-progress{display:grid;grid-template-columns:repeat(var(--legs),minmax(0,1fr));gap:5px}
    .flight-work .flight-progress li{display:grid;min-width:0}
    .flight-work .flight-progress a{display:flex;flex-direction:column;gap:1px;min-height:48px;padding:5px 8px;border-radius:7px;color:var(--ink);background:color-mix(in srgb,var(--flight-tone) 7%,var(--surface));border:1px solid var(--line);font-size:12px;line-height:1.3}
    .flight-work .flight-progress a:hover{background:color-mix(in srgb,var(--flight-tone) 13%,var(--surface))}
    .flight-work .flight-progress b{font-size:12px}
    .flight-work .flight-progress small{color:var(--flight-tone);font-size:inherit}
    .flight-work .flight-progress .good{--flight-tone:var(--good)}
    .flight-work .flight-progress .warn{--flight-tone:var(--warn)}
    .flight-work .flight-progress .info{--flight-tone:var(--info)}
    .flight-work .flight-progress .quiet{--flight-tone:var(--muted)}
    .flight-work .flight-card-footer{display:grid;gap:6px;min-width:0;container:flight-card-footer / inline-size}
    .flight-work .flight-card-footer .btn{min-height:32px;margin:-4px 0;padding-inline:6px}
    .flight-work .flight-list-dense .flight-rows{gap:0}
    .flight-work .flight-list-dense .flight-card:not(.flight-card-compact):not(:last-child),
    .flight-work .flight-card-compact:has(+.flight-card:not(.flight-card-compact)){margin-bottom:10px}
    .flight-work .flight-card.flight-card-compact{gap:4px 8px;padding:8px 12px;box-shadow:none}
    .flight-work .flight-card-compact:has(+.flight-card-compact){border-end-start-radius:0;border-end-end-radius:0}
    .flight-work .flight-card-compact+.flight-card-compact{border-start-start-radius:0;border-start-end-radius:0;border-top:0}
    .flight-work .flight-compact-detail{display:flex;align-items:center;gap:6px;min-height:44px;border-radius:4px}
    .flight-work .flight-compact-detail>svg{width:14px;color:var(--brand)}
    .flight-work .flight-compact-detail:hover h3{text-decoration:underline}
    .flight-work .flight-card-compact .flight-identity small{display:block;font-size:12px}
    .flight-work .flight-compact-status{display:grid;justify-items:end;gap:2px;text-align:right}
    .flight-work .flight-card-compact .flight-card-meta{gap:2px 12px;padding:0;border:0;align-self:start}
    .flight-work .flight-card-compact .flight-progress a{flex-direction:row;align-items:center;justify-content:center;flex-wrap:wrap;gap:0 5px;min-height:44px;padding:4px;text-align:center}
    .flight-work .flight-priority{grid-area:priority;overflow:clip}
    .flight-work .flight-priority .section-head{background:var(--soft);padding:13px 16px}
    .flight-work .flight-priority h2{font-size:16px}
    .flight-work .flight-priority-groups{padding:4px 14px 8px}
    .flight-work .flight-priority-groups>li+li{border-top:1px solid var(--line)}
    .flight-work .flight-priority-groups h3{font-size:12px;color:var(--muted);padding:8px 2px 2px}
    .flight-work .flight-priority-groups h3 small{font-weight:400}
    .flight-work .flight-priority-list a{display:grid;grid-template-columns:28px 32px minmax(0,1fr) 16px;align-items:center;gap:9px;padding:7px 2px;min-height:44px;border-radius:6px}
    .flight-work .flight-priority-list a:hover{background:var(--soft)}
    .flight-work .flight-priority-list a>b{line-height:25px;text-align:center;border-radius:5px;background:var(--soft);border:1px solid var(--line)}
    .flight-work .flight-priority-list strong{display:block;font-size:12px}
    .flight-work .flight-priority-list small{display:block;color:var(--muted);margin-top:1px}
    .flight-work .flight-priority-list svg{width:15px;color:var(--brand)}
    .flight-work .flight-action .btn{width:100%}
    .flight-work .flight-gap strong{display:block}
    .flight-work .flight-frame button{width:100%;max-width:none;height:auto}
    .flight-work .flight-frame img{width:100%;aspect-ratio:auto;max-height:350px;object-fit:contain;display:block;border-radius:10px}
    .flight-work .flight-leg .pill{padding-inline:7px;font-size:11.5px;white-space:normal}
    .flight-work .map-box{height:325px}
    .flight-work .flight-metric{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;border:1px solid var(--line);border-radius:9px;overflow:hidden}
    .flight-work .flight-metric>div{padding:8px 10px;min-width:0;overflow-wrap:anywhere}
    .flight-work .flight-metric>div:nth-child(even){border-left:1px solid var(--line)}
    .flight-work .flight-metric>div:nth-child(n+3){border-top:1px solid var(--line)}
    .flight-work .flight-metric dt{font-size:12px;color:var(--muted)}
    .flight-work .flight-metric dd{margin:3px 0 0}
    .flight-work .flight-gap{padding:9px 10px;border:1px solid var(--line);background:var(--soft);border-radius:8px}
    .flight-work .flight-data{display:grid;gap:8px;min-width:0}
    .flight-work .flight-data>div,.flight-work .flight-note{overflow-wrap:anywhere}
    .flight-work .flight-note{white-space:pre-wrap}
    .flight-form .flight-option{display:flex;gap:10px;align-items:flex-start;cursor:pointer}
    .flight-form .flight-option input{flex:none;width:18px;height:18px;accent-color:var(--accent,#f97316)}
    .flight-form [role=alert]{color:var(--bad)}
    .flight-form [role=alert]:empty{display:none}
    .flight-work .split>*{min-width:0}
    .flight-work .ai-grid{align-items:start;grid-template-columns:minmax(0,1fr) minmax(265px,31%)}
    .flight-work .ai-source-label{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 14px}
    .flight-work .ai-source-label small{color:var(--muted);font-size:12px}
    .flight-work .ai-source-label span{display:grid;gap:2px}
    .flight-work .ai-viewer{display:grid;overflow:hidden;border-radius:12px;border:1px solid var(--line);background:var(--soft)}
    .flight-work .ai-stage{border-radius:0}
    .flight-work .clip-bar{position:static;inset:auto;color:var(--ink);background:var(--soft);padding:0 10px 0 4px;min-height:43px}
    .flight-work .clip-bar .bare:hover{background:var(--tint);color:var(--brand)}
    .flight-work .ai-evidence-actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:7px 0;border-bottom:1px solid var(--line)}
    .flight-work .ai-controls{display:grid;align-items:center;grid-template-columns:1fr auto 1fr;gap:7px}
    .flight-work .ai-controls .btn{min-height:38px;padding:5px 10px;gap:6px;font-size:13px;white-space:nowrap}
    .flight-work .ai-controls span{display:inline-flex;align-items:center;justify-content:center;gap:7px}
    .flight-work .ai-controls button:disabled small{display:none}
    .flight-work .ai-controls small{color:inherit;font-size:12px;font-weight:450;border-left:1px solid color-mix(in srgb,currentColor 40%,transparent);padding-left:7px}
    .flight-work .ai-controls svg{width:17px;height:17px}
    .flight-work .ai-tools{justify-content:flex-end;gap:6px}
    .flight-work .ai-tools .btn{min-height:34px}
    .flight-work .ai-controls button:disabled{color:var(--muted);background:var(--soft);border-color:var(--line);opacity:.8}
    .flight-work .ai-controls button:active:not(:disabled){transform:scale(.98)}
    .flight-work [data-ai-map][aria-expanded=true]{color:var(--brand);background:var(--tint)}
    .flight-work [data-ai-map][aria-expanded=true] svg:last-child{transform:rotate(180deg)}
    .flight-work .ai-location{gap:6px 12px}
    .flight-work .ai-location svg{color:var(--brand);margin-right:6px}
    .flight-work #ai-map{display:grid;gap:8px}
    .flight-work #ai-map .map-box{height:clamp(225px,34vh,330px)}
    .flight-work #ai-map .pin{display:none}
    .flight-work .ai-pin{pointer-events:none;text-align:center}
    .flight-work .ai-pin b{display:block;border-radius:6px;padding:4px 8px;background:#231105;color:#ffcf8c;box-shadow:0 2px 6px #0003}
    .flight-work .ai-pin::after{content:"";display:block;width:13px;height:13px;background:var(--accent);border:3px solid white;border-radius:50%;margin:4px auto 0;box-shadow:0 0 0 2px #54260e}
    .flight-work .ai-legend::before{content:"";display:inline-block;width:22px;height:5px;border-radius:4px;background:#075985;outline:1px solid #fff9;margin-right:7px;vertical-align:middle}
    .flight-work .ai-verdict .verdict-head{padding-bottom:12px;border-bottom:1px solid var(--line)}
    .flight-work .ai-verdict .verdict-head h2{font-size:21px;margin-block:6px 2px}
    .flight-work .ai-verdict .verdict-lock{background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:11px 12px}
    .flight-work .ai-verdict .decision{width:100%}
    .flight-work .flight-mapping .map-box{height:clamp(245px,34vh,325px)}
    @container flight-card-footer (max-width:470px){
      .flight-work .flight-progress-many{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
    @container workspace (width > 740px){
      .flight-work .flight-list-dense .flight-priority[data-flight-sticky]{position:sticky;top:var(--flight-sticky-top)}
      .flight-work .flight-card.flight-card-compact{grid-template-columns:28px minmax(0,1fr) minmax(0,1.15fr);grid-template-rows:auto 1fr}
      .flight-work .flight-card-compact .flight-card-footer{grid-area:1/3/3/4;align-self:center}
      .flight-work .flight-compact-detail{min-height:34px}
      .flight-work .flight-card-compact .flight-progress a{min-height:36px}
    }
    @container workspace (max-width:700px){
      .flight-work .ai-grid{grid-template-columns:minmax(0,1fr)}
      .flight-work .flight-board{grid-template-columns:minmax(0,1fr);grid-template-areas:"legs" "inspect" "map"}
      .flight-work .flight-jump{display:inline-flex}
    }
    @container workspace (max-width:740px){
      .flight-work .flight-list{grid-template-columns:minmax(0,1fr);grid-template-areas:"priority" "flights"}
    }
    @container workspace (max-width:560px){
      .flight-work .flight-card{padding:12px;gap:9px}
      .flight-work .flight-card-footer .btn{min-height:44px}
      .flight-work .flight-identity>svg{padding:6px}
      .flight-work .flight-strip{grid-template-columns:minmax(0,1fr)}
      .flight-work .flight-strip h3{display:block;padding:4px 8px;text-align:left}
      .flight-work .ai-media,.flight-work .ai-verdict{padding:12px}
      .flight-work .ai-evidence-actions>.ai-controls{width:100%}
      .flight-work .ai-evidence-actions>.ai-tools{width:100%;justify-content:flex-start}
      .flight-work .ai-controls .btn{gap:2px;padding:5px 4px;min-height:42px}
      .flight-work .ai-controls small{font-size:11px;padding-left:4px}.flight-work .ai-controls span{gap:4px}
      .flight-work .btn,.flight-work .segment button{min-height:44px}
      .flight-work .film button{flex-direction:column;gap:5px;text-align:center}
      .flight-work .film img{width:100%;aspect-ratio:1.8}
      .flight-work .ai-box[data-scene="1"] span{left:50%;transform:translateX(-50%)}
      .flight-work .clip-bar{gap:6px;padding:0 8px 0 3px}
      .flight-work .clip-bar .bare{width:44px;height:44px}
      .flight-work .clip-bar .mono{font-size:11px}
      .flight-work .flight-leg{padding:8px 7px}
      .flight-work .flight-leg>span:not(.pill){font-size:11px}
      .flight-work [data-flight-filter]{flex:1}
      .flight-work [data-flight-inspect]{scroll-margin-top:70px}
    }
  </style>`;
  const pill=(title,kind='info')=>`<span class="pill ${kind}">${esc(title)}</span>`;
  const action=(key,title,css='')=>`<button type="button" class="btn ${css}" data-flight-click="${key}">${title}</button>`;
  const head=(title,subtitle,actions='',meta='')=>`<div class="page-head"><div><h1>${esc(title)}</h1>${meta||`<div class="muted">${esc(subtitle)}</div>`}</div><div class="line">${actions}</div></div>`;
  const options=(dict,selected)=>Object.entries(dict).map(([id,name])=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(name)}</option>`).join('');
  const back=(page,p)=>link(page,icon('arrow-left')+' '+(page==='ai'?'Danh sách ứng viên':'Danh sách chuyến'),p.id,'','btn ghost');
  const status=m=>m.ready?'AI sẵn sàng':m.fresh?'Chờ nộp đoạn quay':m.legs.some(l=>l.action&&!l.requested)?'Cần bổ sung':'Chờ bổ sung';
  const aiStatus=c=>c.result?({CONFIRM:'Đã tạo lỗi',LINK:'Đã gắn nguồn',DISMISS:c.goodPatch?'Đã ghi nhận':'Đã loại'})[c.result.decision]:frame(c)?'Chờ thẩm định':'Chưa rõ nguồn';
  const findRecord=(page,pid,id)=>(page==='ai'?candidates:missions).find(r=>r.project===pid&&r.id===id);
  const footage=m=>m.legs.filter(l=>l.clip).length;
  const deadline=m=>m.due?`Hạn ${m.due.slice(11,16)} ngày ${m.due.slice(0,10).split('-').reverse().join('/')}`:'Chưa đặt hạn';
  const legUrl=(m,l)=>`${url('drone',m.project,m.id)}&leg=${encodeURIComponent(l.legId)}`;
  function legStatus(l){
    if(l.requested)return ['Chờ bổ sung','warn'];
    if(l.action==='PARTIAL_REFILM')return ['Thiếu 280 m','warn'];
    if(l.action==='REPLACE_VIDEO')return ['Thiếu GPS nhúng','warn'];
    if(!l.clip)return ['Chưa nộp','quiet'];
    if(l.review)return ['Chờ xác nhận dải','info'];
    return ['Đã đạt','good'];
  }
  function flightCard(m,index,dense,allProjects){
    const {name,route}=projects.find(p=>p.id===m.project);
    const compact=dense&&m.legs.every(l=>!l.action&&!l.requested&&!l.review&&
      (m.ready?!!l.clip:m.fresh&&!l.clip));
    const detailUrl=url('drone',m.project,m.id);
    const identity=`<div><h3 class="mono">${m.id}</h3><small class="muted">${esc(allProjects?'Dự án '+name:route)}</small></div>`;
    const coverage=`Đã nhận ${footage(m)}/${m.legs.length} đoạn quay`;
    const statusPill=pill(status(m),m.ready?'good':m.fresh?'info':'warn');
    return `<li class="panel flight-card${compact?' flight-card-compact':''}">${pmStt(index)}
      <div class="between flight-card-top"><div class="flight-identity">
        ${compact?`<a class="flight-compact-detail" href="${detailUrl}" aria-label="Chi tiết ${m.id}">${identity}${icon('arrow-up-right')}</a>`:icon('video')+identity}
      </div>${compact?`<div class="flight-compact-status">${statusPill}<span class="flight-count">${coverage}</span></div>`:statusPill}</div>
      <div class="line flight-meta flight-card-meta">
        <span>${compact?'':icon('user')}${esc(m.operator||'Chưa phân công')}</span>
        <span>${compact?'':icon('calendar')}${deadline(m)}</span>
      </div>
      <div class="flight-card-footer">
        ${compact?'':`<div class="between"><strong>${coverage}</strong>
        <a class="btn ghost" href="${detailUrl}" aria-label="Chi tiết ${m.id}">Chi tiết ${icon('arrow-up-right')}</a></div>`}
        <ul class="flight-progress${m.legs.length>=4?' flight-progress-many':''}" aria-label="Tiến độ theo chặng" style="--legs:${m.legs.length}">${m.legs.map(l=>{
          const [label,tone]=legStatus(l);
          return `<li><a href="${legUrl(m,l)}" class="${tone}" aria-label="${m.id}, chặng ${l.legId}: ${label}">
            <b class="mono">${l.legId}</b><small>${label}</small></a></li>`;
        }).join('')}</ul>
      </div>
    </li>`;
  }
  function priorityQueue(items,allProjects){
    const groups=items.map(m=>{
      const pending=m.legs.filter(l=>l.action&&!l.requested);
      const reviews=m.legs.filter(l=>l.review&&l.clip);
      return {m,legs:[...pending,...reviews]};
    }).filter(group=>group.legs.length);
    if(!groups.length)return '';
    return `<aside class="panel flight-priority" aria-labelledby="flight-priority-title">
      <div class="section-head"><h2 id="flight-priority-title">Chặng cần xử lý</h2>${pill(groups.reduce((n,group)=>n+group.legs.length,0),'warn')}</div>
      <div class="flight-stt-head">STT</div><ul class="flight-priority-groups">${groups.map(({m,legs})=>`<li><h3 class="mono">${m.id}${allProjects?` <small>${esc(projects.find(p=>p.id===m.project).name)}</small>`:''}</h3>
        <ul class="flight-priority-list">${legs.map((l,index)=>{
          const actionLabel=l.action?requests[l.action]:'Xác nhận bề rộng dải';
          const statusLabel=l.review?'Đã nhận đoạn quay':legStatus(l)[0];
          return `<li><a href="${legUrl(m,l)}" aria-label="${m.id}, chặng ${l.legId}: ${actionLabel}">
            ${pmStt(index)}<b class="mono">${l.legId}</b><span><strong>${actionLabel}</strong><small>${statusLabel}</small></span>${icon('chevron-right')}</a></li>`;
        }).join('')}</ul></li>`).join('')}</ul>
    </aside>`;
  }
  function list(page,p){
    const key=page+p.id;
    const selected=filters[key]||'all';
    const filtered=missions.filter(item=>belongs(p,item.project)&&
      (selected==='all'||(selected==='done')===!!item.ready));
    const dense=filtered.length>=6;
    const allProjects=p.id==='all';
    const control=`<label class="flight-filter">Trạng thái <select data-flight-filter="${key}">${options({all:'Tất cả',open:'Chưa có kết quả AI',done:'AI sẵn sàng'},selected)}</select></label>`;
    const create=allProjects?action('choose',icon('plus')+' Tạo chuyến bay','primary'):link('drone',icon('plus')+' Tạo chuyến bay',p.id,'new','btn primary');
    return head('Chuyến bay',p.name,create)+`<div class="flight-list${dense?' flight-list-dense':''}">
      ${priorityQueue(filtered,allProjects)}<section class="flight-list-main">
      <div class="between flight-list-head"><h2>${filtered.length} chuyến bay</h2>${control}</div>
      ${filtered.length?`<div class="flight-stt-head">STT</div><ul class="flight-rows">${filtered.map((m,index)=>flightCard(m,index,dense,allProjects)).join('')}</ul>`:
        `<div class="panel empty"><p>Không có chuyến bay phù hợp.</p>${selected!=='all'?action('reset','Bỏ lọc'):''}</div>`}
      </section></div>`;
  }
  function track(l,rows){
    const start=rows[0].from,end=rows.at(-1).to;
    const x=m=>900*(m-start)/(end-start);
    const scale=24/Math.max(...rows.map(r=>r.width));
    const center=32, from=x(Math.max(start,l.fromM)), to=x(Math.min(end,l.toM));
    // The curves meet each constant-width section with a horizontal tangent.
    const edges=[-1,1].map(side=>{
      let path=`M 0 ${center+side*scale*rows[0].width}`;
      for(let i=0;i<rows.length-1;i++){
        const row=rows[i],next=rows[i+1],boundary=x(row.to);
        const span=Math.min(42,(x(row.to)-x(row.from))/2,(x(next.to)-x(next.from))/2);
        const y=center+side*scale*row.width,nextY=center+side*scale*next.width;
        path+=` H ${boundary-span} C ${boundary} ${y} ${boundary} ${nextY} ${boundary+span} ${nextY}`;
      }
      return path+' H 900';
    });
    const edge=(d,stroke,width)=>`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" vector-effect="non-scaling-stroke" stroke-linecap="round"/>`;
    return `<div class="flight-data">
      <div class="between"><strong>Sơ đồ bề rộng tuyến</strong><span class="flight-track-legend">Chặng ${l.legId}</span></div>
      <svg class="flight-track" viewBox="-2 0 904 64" preserveAspectRatio="none" role="img" aria-label="Hai mép đường và tim tuyến. Màu cam đánh dấu chặng ${l.legId}, dải ${l.stripId}, ${range(l)}.">
        <defs><clipPath id="flight-track-selection"><rect x="${from}" y="0" width="${Math.max(0,to-from)}" height="64"/></clipPath></defs>
        <path d="M 0 ${center} H 900" fill="none" stroke="var(--muted)" stroke-opacity=".58" stroke-width="1" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>
        ${edges.map(d=>edge(d,'var(--muted)',1.5)).join('')}
        <g clip-path="url(#flight-track-selection)">${edges.map(d=>edge(d,'var(--brand)',2.6)).join('')}</g>
      </svg>
      <div class="flight-track-axis"><span>${metres(start)} m</span><span>Bề rộng phóng đại</span><span>${metres(end)} m</span></div>
    </div>`;
  }
  function legButton(l,i,m){
    const [label,tone]=m===draft?[`${metres(l.toM-l.fromM)} m`,'info']:legStatus(l);
    return `<button type="button" class="flight-leg" aria-pressed="${m.selected===i}" data-flight-click="leg" data-flight-index="${i}" data-from="${l.fromM}" data-to="${l.toM}"><b>Chặng ${l.legId}</b><span>${range(l)}</span>${pill(label,tone==='quiet'?'warn':tone)}</button>`;
  }
  function media(m){
    const l=m.legs[m.selected], missing=l.action==='FIRST_UPLOAD'||!l.clip, gps=l.action==='REPLACE_VIDEO';
    return `<div class="stack"><div class="between"><div><h2>Chặng ${l.legId}</h2><div class="flight-count">${range(l)}</div></div>${pill(l.clip||'Chưa có đoạn quay',missing?'warn':'info')}</div>
      ${l.action?`<div class="flight-gap"><strong>${requests[l.action]}</strong>${l.requested?`<div class="flight-count">Đã yêu cầu bổ sung</div><div class="flight-note">${esc(l.requested)}</div>`:''}</div>`:''}
      ${missing?'<div class="empty">Chưa có MP4 để kiểm tra.</div>':`<div class="flight-frame">${evidence(m.selected%3,`Khung mẫu ${l.clip}`)}</div><span class="flight-count">Ảnh mẫu của đoạn quay</span>`}
      <dl class="flight-metric"><div><dt>Đoạn quay</dt><dd>${missing?'Chưa nộp':'Đã nhận MP4'}</dd></div>
      <div><dt>GPS</dt><dd>${missing?'Chưa có':gps?'Thiếu GPS nhúng':'Đạt'}</dd></div>
      <div><dt>Chiều dài</dt><dd><b>${missing||gps?'Chưa xác định':l.action==='PARTIAL_REFILM'?'2.720 / 3.000 m':metres(l.toM-l.fromM)+' m'}</b></dd></div>
      <div><dt>Bề rộng</dt><dd>${l.review?'Chờ quản lý kiểm tra':missing||l.action?'Chưa đủ dữ liệu':'Đạt'}</dd></div></dl>
      ${l.review?action('review','Xác nhận dải quay','primary'):''}
      </div>`;
  }
  function mission(p,m){
    const creating=m===draft, blocked=creating&&p.id!==main;
    const target=creating&&verificationRequest(p.id);
    if(creating&&new URLSearchParams(location.hash.split('?')[1]).has('target')&&target?.routeId!=='KD-MAIN')
      return empty('Cần chọn lại tuyến và điểm xác minh.',link('queue','Về phản ánh',p.id));
    const title=creating?'Tạo chuyến bay':m.id;
    const meta=creating?'':`<div class="line flight-meta"><span>${icon('route')}${esc(p.route)}</span>
      <span>${icon('user')}${esc(m.operator||'Chưa phân công')}</span><span>${icon('calendar')}${deadline(m)}</span></div>`;
    const body=head(title,p.route,back('drone',p),meta);
    if(blocked)return body+`<div class="panel pad stack">${pill('Chưa thể giao bay','warn')}<strong>Tuyến chưa có cấu hình dải quay.</strong><div>Chờ công bố dải trước khi lập chặng. Bề rộng đường không xác định số dải.</div>${mapBlock(p.id)}<div class="line"><button type="button" disabled class="btn primary">Giao chuyến bay</button>${link('map','Xem bản đồ',p.id,'')}</div></div>`;
    const geometry=m.geometry||snapshot(p.id);
    const pending=m.legs.filter(l=>l.action&&!l.requested);
    const stripsUsed=[...new Set(m.legs.map(l=>l.stripId))];
    return body+`<div class="flight-board"><section class="panel pad stack flight-planning">
        <div class="between"><div><h2>Chặng và độ phủ</h2><div class="flight-count">${m.legs.length} chặng / ${stripsUsed.length} dải quay${creating?'':` / ${footage(m)} đoạn quay đã nhận`}</div></div>${pill(creating?'Kế hoạch mẫu':status(m),m.ready?'good':creating?'info':'warn')}</div>
        <div class="flight-legs">${stripsUsed.map(strip=>{
          const stripLegs=m.legs.filter(l=>l.stripId===strip);
          return `<div class="flight-strip"><h3>Dải ${strip}</h3><div style="--legs:${stripLegs.length}">${stripLegs.map(l=>legButton(l,m.legs.indexOf(l),m)).join('')}</div></div>`;
        }).join('')}</div>
        ${action('jump',creating?'Chọn người điều khiển':'Kiểm tra chặng đã chọn','flight-jump')}
      </section><aside class="stack" data-flight-inspect tabindex="-1">${creating?`<form class="panel pad stack flight-form" data-flight-form="create" data-flight-project="${p.id}" data-flight-id="new">
        <h2>Giao chuyến bay</h2><div class="flight-data">${esc(p.route)} / 9 km<div class="muted">Tối đa 3.000 m mỗi chặng.${target?' Xác minh '+esc(target.label):''}</div></div>
        <label class="field">Người điều khiển<select name="operator" required><option value="">Chọn người điều khiển</option>${options(operatorsFor(p.id))}</select></label><div role="alert"></div><button class="btn primary" type="submit">Giao chuyến bay</button></form>`:
        `<div class="panel pad stack flight-action"><div class="between"><h2>Phân tích AI</h2>${pill(m.ready?'Sẵn sàng':'Chờ đủ độ phủ',m.ready?'good':'warn')}</div>${m.ready?link('ai','Xem ứng viên AI',p.id,candidates.find(c=>c.mission===m.id)?.id,'btn primary'):pending.length?action('supplement',`Yêu cầu bổ sung (${pending.length})`,'primary'):`<div class="muted">${m.fresh?'Chờ người điều khiển nộp MP4.':'Đã có yêu cầu cho các chặng thiếu. Giữ nguyên đoạn quay đã đạt.'}</div>`}${m.verificationTargets?link('case','Xem hồ sơ xác minh',p.id,m.verificationTargets[0].caseId):''}</div>
          <div class="panel pad" data-flight-media aria-live="polite">${media(m)}</div>`}</aside>
        <section class="panel pad stack flight-mapping"><div class="between"><h2>Vị trí chặng</h2>${link('map',icon('map')+' Bản đồ tuyến',p.id,'','btn ghost')}</div>
        <div class="flight-track-card" data-flight-track>${track(m.legs[m.selected],geometry.rows)}</div>${mapBlock(p.id,'',false,m.id)}
        <div class="flight-data"><strong>Bề rộng theo đoạn (V${geometry.version})</strong><div class="flight-stt-head">STT</div>${geometry.rows.map(({from:fromM,to:toM,width},index)=>`<div class="flight-width-row">${pmStt(index)}<span>${range({fromM,toM})}</span><b>${prettyWidth(width)}</b></div>`).join('')}</div></section>
      </div>`;
  }

  let active,queue=[],mode='video',decision='CONFIRM',showBox=true;
  const aiQueueStatuses={all:'Tất cả ứng viên',pending:'Chờ thẩm định',missing:'Chưa rõ nguồn',reviewed:'Đã thẩm định'};
  const aiQueueStatus=c=>c.result?'reviewed':frame(c)?'pending':'missing';
  function aiQueueRows(project,status){
    const rows=candidates.filter(c=>belongs(project,c.project)&&(status==='all'||aiQueueStatus(c)===status));
    return rows.length?'<div class="flight-stt-head">STT</div>'+rows.map((c,index)=>
      `<button class="item between queue-card" data-card="${c.id}">${pmStt(index)}<span>${c.id} – ${labels[c.code]}<small>${esc(projects.find(x=>x.id===c.project).name)} – ${c.mission}</small></span>${pill(aiStatus(c),c.result?'good':'warn')}</button>`
    ).join(''):`<p class="empty">Không có ứng viên phù hợp.</p>`;
  }
  modal.addEventListener('change',e=>{
    if(!e.target.matches('[data-ai-queue-status]'))return;
    $('#ai-queue-rows').innerHTML=aiQueueRows(view().project,e.target.value);
  });
  const notes=new Map();
  const stamp=c=>frame(c)?'00:0'+frame(c).offset:'';
  const scene=c=>queue.filter(x=>x.project===c.project&&x.mission===c.mission);
  function aiDesk(p,id){
    const available=candidates.filter(c=>belongs(p,c.project));
    const chosen=id?available.find(c=>c.id===id):available.find(c=>!c.result&&frame(c))||available[0];
    queue=chosen?available.filter(c=>c.project===chosen.project&&c.mission===chosen.mission):[];
    active=id?queue.find(c=>c.id===id):queue.find(c=>!c.result)||queue[0];
    if(!active)return head('Thẩm định AI',p.name)+empty('Chưa có khung hình trong phạm vi này.',link('drone','Xem chuyến bay',p.id));
    return `<div class="flight-work stack ai-work">
      ${head('Thẩm định AI',p.name,
      `<span id="ai-count"></span>${action('catalog',icon('list')+' Hàng chờ')}`)}
      <div class="split ai-grid"><section class="panel pad stack ai-media">
      <div class="between"><div class="ai-source-label"><span><small>Chuyến bay</small><strong class="mono" id="ai-source"></strong></span>
      <span><small id="ai-source-kind"></small><strong class="mono" id="ai-source-media"></strong></span></div>
      <div class="segment" role="group" aria-label="Loại bằng chứng"><button data-mode="video">${icon('video')} Đoạn quay</button><button data-mode="photo">${icon('images')} Ảnh</button></div></div>
      <div class="ai-viewer"><div class="ai-stage"></div><div data-ai-playback></div></div>
      <div class="ai-evidence-actions">
      <div class="ai-controls" role="group" aria-label="Chuyển phát hiện">
        <button class="btn" data-move="-1" aria-keyshortcuts="ArrowLeft">${icon('chevron-left')}<span>Trước<small></small></span></button>
        <span id="ai-pos" aria-live="polite"></span>
        <button class="btn" data-move="1" aria-keyshortcuts="ArrowRight"><span>Tiếp<small></small></span>${icon('chevron-right')}</button>
      </div>
      <div class="between ai-tools"><button class="btn" data-box>${icon('scan')} Vùng AI</button><button class="btn" data-ai-map aria-expanded="false" aria-controls="ai-map">${icon('map')} Bản đồ ${icon('chevron-down')}</button></div></div>
      <div class="between muted ai-location"><span>${icon('map-pin')}<span id="ai-route"></span></span><span class="mono" id="ai-gps"></span></div>
      <div id="ai-map" hidden><div id="ai-canvas"></div><div class="between muted"><span class="ai-legend"></span><button class="btn" data-ai-width title="Xem gần hai mép đường"></button></div></div>
      <div class="between"><h2>Khung hình</h2><span id="ai-mission"></span></div>
      <div class="film"></div>
      </section><aside class="panel pad stack ai-verdict"></aside></div></div>`;

  }
  function coordinates(c){
    const pair=c.point?.split(',');
    if(pair?.length!==2||pair.some(v=>!v.trim()))return null;
    const [lat,lng]=pair.map(Number);
    return Math.abs(lat)<=90&&Math.abs(lng)<=180?[lng,lat]:null;
  }

  let aiMap;
  function showPosition(){
    const c=active,route=frame(c)?routeById('KD-MAIN'):null,line=lines[route?.id],coords=coordinates(c);
    const panel=$('#ai-map'),host=$('#ai-canvas'),toggle=$('[data-ai-map]');
    const available=coords&&line?.[c.vertex];
    $('#ai-route').textContent=route?.name||'Chưa có thông tin tuyến';
    $('#ai-gps').textContent=coords?c.point:'Chưa có tọa độ';
    toggle.disabled=!available;
    if(!available)toggle.setAttribute('aria-expanded','false');
    panel.hidden=toggle.getAttribute('aria-expanded')!=='true';
    if(aiMap&&(!available||aiMap.project!==c.project||aiMap.mission!==c.mission)){
      disposeMaps();
      host.replaceChildren();
      aiMap=null;
    }
    if(panel.hidden)return;
    const station=Math.round(lengthOf(route)*meters(line.slice(0,c.vertex+1))/meters(line));
    const assigned=missions.find(m=>m.id===c.mission&&m.project===c.project);
    const part=(assigned?.geometry.rows||segmentRows(route)).find(v=>station>=v.from&&station<v.to);
    const segment={fromM:station-300,toM:station+300};
    panel.querySelector('.ai-legend').textContent='Đoạn đường '+range(segment);
    const widthButton=panel.querySelector('[data-ai-width]');
    widthButton.hidden=!part;
    if(part){
      widthButton.textContent='Rộng '+prettyWidth(part.width)+' ↗';
      widthButton.onclick=()=>aiMap?.map.jumpTo({center:coords,zoom:19});
    }
    if(!aiMap){
      host.innerHTML=mapBlock(c.project,'',false,c.mission);
      mountMaps();
      const entry=activeMaps.find(m=>m.map.getContainer()===host.querySelector('[data-geo]'));
      host.querySelector('.map-error').textContent='Không tải được nền bản đồ. Xem tên tuyến và tọa độ phía trên.';
      if(!entry)return;
      const pin=document.createElement('div');
      pin.className='ai-pin mono';
      pin.append(document.createElement('b'));
      const marker=new maplibregl.Marker({element:pin,anchor:'bottom',offset:[0,9]}).setLngLat(coords).addTo(entry.map);
      aiMap={...entry,marker,project:c.project,mission:c.mission};
      entry.map.once('style.load',()=>{
        if(host.isConnected&&!panel.hidden&&aiMap?.map===entry.map)showPosition();
      });
    }
    aiMap.map.getContainer().setAttribute('aria-label',`Vị trí mẫu ${c.id} trên ${route.name}`);
    aiMap.marker.getElement().firstChild.textContent=c.id;
    aiMap.marker.setLngLat(coords);
    aiMap.map.resize();
    aiMap.drawLeg(segment);
  }
  function verdict(){
    const c=active,d=c.result,pr=projects.find(p=>p.id===c.project);
    const header=`<div class="verdict-head"><div class="between"><span class="mono">${c.id}</span>${pill(aiStatus(c),d?'good':'warn')}</div>
      <h2>${labels[c.code]}</h2><p class="muted line"><span>${pr.name}</span><span class="mono">${c.source}</span>${stamp(c)?`<span>${stamp(c)}</span>`:''}</p></div>`;
    if(!frame(c))return header+`<div class="verdict-lock stack"><strong>Chưa xác minh được nguồn ảnh</strong><p class="muted">Chưa đối chiếu được khung hình với phiên bản đoạn quay. Tạm khóa quyết định và vị trí trên tuyến.</p></div>${link('drone','Kiểm tra chuyến bay',c.project,c.mission)}`;
    if(d)return header+`<b>${decisions[d.decision]}</b>${d.classification?labels[d.classification.defectTypeCode]+' – '+levels[d.classification.severity]:''}<p>${esc(d.reason)}</p>${c.defect?link('defects','Mở '+c.defect,c.project,c.defect):''}`;
    const choices=c.goodPatch?'<p>Vùng vá còn tốt. Chỉ ghi nhận hiện trạng.</p>':`<div class="segment decision">${[['CONFIRM','Tạo lỗi'],['LINK','Gắn lỗi'],['DISMISS','Loại']].map(([k,name])=>`<button data-decision="${k}" aria-pressed="${k===decision}">${name}</button>`).join('')}</div>`;
    const fields=decision==='CONFIRM'?`<label class="field">Loại hư hỏng<select required name="type">${options(labels,c.code)}</select></label><label class="field">Mức độ<select required name="severity"><option value="">Chọn mức độ</option>${options(levels)}</select></label>`:
      decision==='LINK'?`<label class="field">Lỗi cùng dự án<select required name="target"><option value="">Chọn lỗi cần gắn nguồn</option>${defects.filter(x=>x.projectId===c.project).map(x=>`<option value="${x.id}">${x.id} – ${esc(x.title)}</option>`).join('')}</select></label>`:'';
    return header+choices+`<form class="flight-form stack" data-flight-form="${decision}" data-flight-project="${c.project}" data-flight-id="${c.id}" data-flight-version="1">
      ${fields}${reasonField('Lý do quyết định')}<div role="alert"></div><button class="btn primary">${icon('check')} ${c.goodPatch?'Ghi nhận vùng vá tốt':decisions[decision]}</button></form>`;
  }
  function paintVerdict(){
    const panel=$('.ai-verdict');
    panel.innerHTML=verdict();
    const form=panel.querySelector('form');
    if(!form)return;
    const key=active.id+decision;
    for(const [name,val] of Object.entries(notes.get(key)||{}))form.elements[name].value=val;
    form.oninput=()=>notes.set(key,Object.fromEntries(new FormData(form)));
    panel.onfocusin=()=>$('.ai-stage video')?.pause();
  }
  function selectCard(c,sync=false){
    if(!c)return;
    active=c;decision=c.goodPatch?'DISMISS':'CONFIRM';
    const siblings=scene(c),i=queue.indexOf(c),stage=$('.ai-stage'),playback=$('[data-ai-playback]');
    const binding=frame(c);
    const videoButton=$('[data-mode="video"]');
    videoButton.disabled=!binding;
    if(!binding)mode='photo';
    if(!sync){
      stage.querySelector('video')?.pause();
      stage.innerHTML=(mode==='video'?'<video playsinline preload="auto" disablepictureinpicture aria-label="Đoạn quay mô phỏng"></video>':
        `<img alt="${c.id} – ${labels[c.code]}" src="${images[c.photo]}">`)+'<div class="ai-box"></div>';
      playback.innerHTML=mode==='video'?`<div class="clip-bar"><button class="bare" data-play aria-label="Phát đoạn quay">${icon('play')}</button>
        <input type="range" aria-label="Tua đoạn quay" min="0" step="0.01" max="${siblings.length*4}" value="${binding.offset}">
        <span class="mono"></span></div>`:'';
      const video=stage.querySelector('video');
      if(video){
        const seek=playback.querySelector('input'),play=playback.querySelector('[data-play]'),clock=playback.querySelector('.mono');
        const duration=siblings.length*4,format=n=>'00:'+String(Math.floor(n)).padStart(2,'0');
        const display=n=>{seek.value=n;clock.textContent=format(n)+' / '+format(duration)};
        display(binding.offset);
        video.src=demoVideo;
        video.onloadedmetadata=()=>{video.currentTime=binding.offset};
        video.onplay=()=>{play.innerHTML=icon('pause');play.setAttribute('aria-label','Tạm dừng')};
        video.onpause=()=>{play.innerHTML=icon('play');play.setAttribute('aria-label','Phát đoạn quay')};
        video.onerror=()=>toast('Không phát được đoạn quay. Chọn Ảnh để tiếp tục thẩm định.');
        play.onclick=video.onclick=()=>{
          if(!video.paused)return video.pause();
          if(video.currentTime>=duration-.05)video.currentTime=0;
          video.play().catch(()=>{if(video.isConnected)toast('Chọn Ảnh để xem từng khung hình.')});
        };
        seek.oninput=()=>{video.pause();video.currentTime=Math.min(duration-.04,Number(seek.value))};
        video.ontimeupdate=video.onseeked=()=>{
          if(!video.isConnected)return;
          if(video.currentTime>=duration&&!video.ended){
            video.pause();video.currentTime=duration-.04;
          }
          display(video.currentTime>=duration-.05?duration:video.currentTime);
          const next=siblings.findLast(x=>frame(x)&&frame(x).offset<=video.currentTime);
          if(active!==next)selectCard(next,true);
        };
      }
    }
    const box=$('.ai-box');
    box.hidden=!binding||!showBox;box.dataset.scene=binding?.scene??'';
    $('[data-box]').disabled=!binding;box.innerHTML=`<span>${c.id} – ${labels[c.code]}</span>`;
    $('[data-box]').setAttribute('aria-pressed',String(!!binding&&showBox));
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    $('#ai-source').textContent=c.mission;
    $('#ai-source-kind').textContent=mode==='video'?'Bản quay mẫu':binding?'Khung hình mẫu':'Ảnh chưa xác minh';
    $('#ai-source-media').textContent=mode==='video'?'MP4-20-1':c.source;
    showPosition();
    $('#ai-pos').textContent=(i+1)+' / '+queue.length;
    $('#ai-count').textContent=queue.filter(x=>x.result).length+' / '+queue.length+' đã duyệt';
    $('#ai-mission').innerHTML=link('drone','Chuyến bay '+icon('arrow-up-right'),c.project,c.mission,'btn ghost');
    $('.film').innerHTML=siblings.map(x=>`<button data-card="${x.id}" aria-pressed="${x===c}"><img src="${images[x.photo]}" alt=""><span><b>${stamp(x)} ${x.result?'✓':''}</b><small>${labels[x.code]}</small></span></button>`).join('');
    document.querySelectorAll('[data-move]').forEach(b=>{
      const step=Number(b.dataset.move),adjacent=queue[i+step];
      b.disabled=!adjacent;
      b.querySelector('small').textContent=adjacent?labels[adjacent.code]:step<0?'Đầu danh sách':'Cuối danh sách';
      b.title=adjacent?adjacent.id+' – '+labels[adjacent.code]+(step<0?' (←)':' (→)'):'';
    });
    paintVerdict();
    const v=view();history.replaceState(null,'',url('ai',v.project.id,c.id));
  }
  function updatePriorityPosition(){
    const queue=$('.flight-list-dense .flight-priority');
    if(!queue)return;
    const top=$('#header').offsetHeight+14;
    queue.style.setProperty('--flight-sticky-top',top+'px');
    queue.toggleAttribute('data-flight-sticky',top+queue.offsetHeight+12<=document.documentElement.clientHeight);
  }
  const prioritySize=new ResizeObserver(updatePriorityPosition);
  window.addEventListener('resize',updatePriorityPosition);
  window.addEventListener('pm-render',()=>{
    prioritySize.disconnect();
    const priority=$('.flight-list-dense .flight-priority');
    if(priority){
      prioritySize.observe(priority);
      updatePriorityPosition();
    }
    aiMap=null;
    if($('.ai-stage'))selectCard(active);
  });
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b||!$('.ai-stage'))return;
    const d=b.dataset;
    if(b.hasAttribute('data-ai-map')){
      b.setAttribute('aria-expanded',String($('#ai-map').hidden));
      showPosition();
    }
    if(d.mode){const saved=decision;mode=d.mode;selectCard(active);decision=saved;paintVerdict()}
    if(d.move)selectCard(queue[queue.indexOf(active)+Number(d.move)]);
    if(d.card){
      const candidate=candidates.find(c=>c.id===d.card&&belongs(view().project,c.project));
      const fromFilm=!!b.closest('.film');
      closeDialog();
      if(queue.includes(candidate)){
        selectCard(candidate);
        if(fromFilm)$('.film [aria-pressed=true]')?.focus({preventScroll:true});
      }
      else if(candidate)goTo('ai',candidate.project,candidate.id);
    }
    if(d.decision){
      $('.ai-stage video')?.pause();decision=d.decision;paintVerdict();
      $('.decision [aria-pressed=true]')?.focus({preventScroll:true});
    }
    if(b.hasAttribute('data-box')){showBox=!showBox;$('.ai-box').hidden=!showBox;b.setAttribute('aria-pressed',String(showBox))}
    if(d.flightClick==='catalog'){
      $('.ai-stage video')?.pause();
      openDialog('Hàng chờ thẩm định',`<div class="stack"><label class="field">Trạng thái ứng viên
        <select data-ai-queue-status aria-label="Trạng thái ứng viên" aria-controls="ai-queue-rows">${options(aiQueueStatuses,'all')}</select></label>
        <div id="ai-queue-rows">${aiQueueRows(view().project,'all')}</div></div>`,b);
    }
  });
  document.addEventListener('keydown',e=>{
    if(modal.open||!choices.hidden||!$('.ai-stage')||e.target.closest('input,select,textarea,video,#ai-map')||e.altKey||e.ctrlKey)return;
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();selectCard(queue[queue.indexOf(active)+(e.key==='ArrowLeft'?-1:1)])}
  });
  function dialog(trigger,record,kind,title,contents,label){
    openDialog(title,`<form class="flight-form stack" data-flight-form="${kind}" data-flight-project="${record.project}" data-flight-id="${record.id}" data-flight-version="${record.version||1}">
      ${contents}<div role="alert"></div><div class="actions">${action('cancel','Hủy')}<button type="submit" class="btn primary">${label}</button></div></form>`,trigger);
  }
  function reasonField(name,max=''){
    return `<label class="field">${name}<textarea name="reason" rows="3" ${max?'maxlength="'+max+'"':''} required></textarea></label>`;
  }
  function current(){
    if(view().page==='ai'&&active)return {...view(),pid:active.project,record:active};
    const v=view(), pid=typeof v.project==='string'?v.project:v.project.id;
    const record=v.page==='drone'&&v.id==='new'&&pid===main?draft:findRecord(v.page,pid,v.id);
    return {...v,pid,record};
  }
  function updateLegLink(leg){
    const q=new URLSearchParams(location.hash.split('?')[1]);
    if(!q.has('leg'))return;
    q.set('leg',leg.legId);
    history.replaceState(null,'','#drone?'+q);
  }
  document.addEventListener('change',event=>{
    const el=event.target.closest('[data-flight-filter]');
    if(el){filters[el.dataset.flightFilter]=el.value;render();}
  });
  document.addEventListener('click',event=>{
    const el=event.target.closest('[data-flight-click]');
    if(!el)return;
    const cmd=el.dataset.flightClick, {page,pid,record:r}=current();
    if(cmd==='cancel')return closeDialog();
    if(cmd==='reset'){delete filters[page+pid];return render();}
    if(cmd==='choose')return requestProject({id:'new'});
    if(!r||page==='ai')return;
    if(cmd==='jump'){
      const target=el.closest('.flight-work').querySelector('[data-flight-inspect]');
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'center'});
      return;
    }
    if(cmd==='leg'&&r.legs){
      const i=Number(el.dataset.flightIndex),l=r.legs[i];
      if(!l)return;
      r.selected=i;
      updateLegLink(l);
      const panel=el.closest('.flight-work');
      panel.querySelectorAll('[data-flight-index]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));
      panel.querySelector('[data-flight-track]').innerHTML=track(l,(r.geometry||snapshot(r.project)).rows);
      if(r!==draft)panel.querySelector('[data-flight-media]').innerHTML=media(r);
      window.dispatchEvent(new CustomEvent('pm-segment',{detail:{fromM:l.fromM,toM:l.toM}}));
    }
    if(cmd==='supplement'&&r.legs){
      const eligible=r.legs.filter(l=>l.action&&!l.requested);
      if(!eligible.length)return;
      dialog(el,r,cmd,`Yêu cầu bổ sung – ${r.id}`,`<div>Chọn chặng cần bổ sung. Các đoạn quay đã đạt sẽ được giữ nguyên.</div>
        ${eligible.map(l=>`<label class="flight-option"><input type="checkbox" name="legIds" value="${l.legId}" ${l===r.legs[r.selected]?'checked':''}><span><b>${l.legId} – ${range(l)}</b><br>${requests[l.action]}</span></label>`).join('')}
        ${reasonField('Lý do bổ sung (tối đa 1.000 ký tự)',1000)}`,'Gửi yêu cầu');
    }
    if(cmd==='review'&&r.legs){
      const l=r.legs[r.selected];
      if(!l.review||!l.clip)return;
      dialog(el,r,cmd,`Xác nhận dải ${l.stripId} – ${r.id}`,`<div>${l.clip} – ${range(l)}</div>
        <label class="flight-option"><input type="checkbox" name="reviewIds" value="${l.review}" required><span>Tôi đã kiểm tra ảnh mẫu của đoạn quay hiện hành và xác nhận bề rộng dải này.</span></label>`,'Xác nhận dải');
    }
  });
  document.addEventListener('submit',event=>{
    const form=event.target.closest('[data-flight-form]');
    if(!form)return;
    event.preventDefault();
    const {page,pid,record:r}=current(),data=new FormData(form),ds=form.dataset,kind=ds.flightForm;
    const error=msg=>{form.querySelector('[role=alert]').textContent=msg;};
    if(!r||pid!==ds.flightProject||r.id!==ds.flightId||pid==='all')return error('Phạm vi đã thay đổi. Hãy mở lại hồ sơ.');
    if(kind==='create'&&r===draft){
      const operator=assignedOperator(pid,data.get('operator'));
      if(!operator||pid!==main||legs.some(l=>l.toM-l.fromM>3000))return error('Kiểm tra người điều khiển và dải quay.');
      const id=`BAY-${String(++seq).padStart(3,'0')}`;
      const target=verificationRequest(pid);
      if(new URLSearchParams(location.hash.split('?')[1]).has('target')&&
        (target?.routeId!=='KD-MAIN'||!reserveVerification(target.routeId,target.targets,id)))return error('Điểm xác minh đã thay đổi. Hãy chọn lại tuyến.');
      missions.unshift({id,project:pid,verificationTargets:target?.targets,geometry:snapshot(pid),due:'2026-12-18T16:00',...operator,version:1,fresh:true,selected:0,legs:legs.map(l=>({...l}))});
      delete filters['drone'+pid];
      goTo('drone',pid,id);toast('Đã tạo chuyến bay mẫu.');return;
    }
    if(!form.isConnected||String(r.version||1)!==ds.flightVersion||r.result)return error('Hồ sơ đã thay đổi. Hãy mở lại để kiểm tra.');
    const reason=String(data.get('reason')||'').trim();
    if(kind!=='review'&&!reason)return error('Nhập lý do trước khi xác nhận.');
    if(kind==='supplement'&&r.legs){
      const ids=data.getAll('legIds'),selected=r.legs.filter(l=>ids.includes(l.legId)&&l.action&&!l.requested);
      if(!ids.length||selected.length!==ids.length)return error('Chọn ít nhất một chặng còn thiếu và chưa có yêu cầu.');
      if(reason.length>1000)return error('Lý do tối đa 1.000 ký tự.');
      selected.forEach(l=>{l.requested=reason;});r.selected=r.legs.indexOf(selected[0]);r.version++;
      updateLegLink(selected[0]);
      if(!r.legs.some(l=>l.action&&!l.requested))finishJob('drone',r.id);
    }else if(kind==='review'&&r.legs){
      const l=r.legs[r.selected];
      if(!l.review||!l.clip||l.review!==data.get('reviewIds'))return error('Kiểm tra lại phiên bản đoạn quay hiện hành.');
      l.review=null;r.version++;
    }else if(page==='ai'&&Object.hasOwn(decisions,kind)&&(!r.goodPatch||kind==='DISMISS')){
      if(!frame(r)||view().id!==r.id||!queue.includes(r))return error('Chưa xác minh được nguồn ảnh.');
      const result={decision:kind,targetDefectId:null,reason};
      if(kind==='CONFIRM'){
        if(!coordinates(r))return error('Khung hình mẫu thiếu tọa độ để tạo điểm trên bản đồ.');
        const code=data.get('type'),severity=data.get('severity');
        if(!Object.hasOwn(labels,code)||!Object.hasOwn(levels,severity))return error('Chọn loại hư hỏng và mức độ.');
        result.classification={defectTypeCode:code,severity};
        r.defect='DF-A'+r.id.slice(-3);
        // The shared defect list is updated by pm-defect after confirmation.
      }else if(kind==='LINK'){
        if(!targetIds(pid).includes(data.get('target')))return error('Chọn lỗi cùng dự án.');
        r.defect=result.targetDefectId=data.get('target');
      }
      r.result=result;finishJob('ai',r.id,pid);
      logPM(pid,r.id,aiStatus(r),'ai',r.id,reason);
      if(r.defect)window.dispatchEvent(new CustomEvent(kind==='LINK'?'pm-defect-link':'pm-defect',{detail:{projectId:pid,routeId:'KD-MAIN',id:r.defect,title:labels[result.classification?.defectTypeCode||r.code],source:r.id,coords:coordinates(r),photo:r.photo,severity:levels[result.classification?.severity]}}));
    }else return;
    if(page==='ai'){
      const next=queue.slice(queue.indexOf(r)+1).concat(queue.slice(0,queue.indexOf(r))).find(c=>!c.result);
      selectCard(next||r);toast(r.id+' – '+aiStatus(r));return;
    }
    closeDialog();render();toast('Đã ghi nhận trong bản mẫu.');
  });
  registerPM(['drone','ai'],(page,p,id)=>{
    if(page==='ai')return style+aiDesk(p,id);
    const record=findRecord(page,p.id,id);
    const leg=new URLSearchParams(location.hash.split('?')[1]).get('leg');
    if(record&&leg){
      const index=record.legs.findIndex(l=>l.legId===leg);
      if(index>=0)record.selected=index;
    }
    const content=!id?list(page,p):page==='drone'&&id==='new'&&p.id!=='all'?mission(p,draft):
      record?mission(p,record):
      `<div class="panel pad stack">Không có bản ghi này trong dự án đang chọn.${back(page,p)}</div>`;
    return `${style}<div class="flight-work stack">${content}</div>`;
  });
})();
