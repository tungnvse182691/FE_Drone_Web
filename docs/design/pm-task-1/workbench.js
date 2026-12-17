'use strict';
function timeline(history){
  return `<div class="timeline pad"><span class="pm-sequence-heading timeline-sequence-heading">STT</span>${history.map((entry,i)=>{
    const [time,...text]=entry.split(' — ');
    return `<div class="timeline-row">${pmStt(i)}<div><small>${esc(time)}</small><p>${esc(text.join(' — '))}</p></div></div>`;
  }).join('')}</div>`;
}
let auditTab='all',auditClock=8*60+30;
function logPM(pid,code,title,page,id,detail){
  const n=++auditClock;
  officeData.audit.unshift([pid,code,title,'16/12 – '+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'),detail,page,id]);
}
for(const flight of window.pmFlights.filter(x=>x.ready)){
  officeData.audit.push([flight.project,flight.id,'Phân tích đoạn quay hoàn tất',flight.due.slice(8,10)+'/12 – 16:30','Đã có khung hình cần thẩm định','drone',flight.id]);
}
for(const t of crewPreview.tasks){
  if(['CV-031','CV-GS-022'].includes(t.id))continue;
  for(const entry of t.history){
    const [time,title]=entry.split(' — ');
    officeData.audit.push([t.project,t.id,title,time.replace('/2026',''),crewPreview.taskName(t)+' – '+routeById(t.routeId).name,'crew',t.id]);
  }
}
const categories={all:'Tất cả hoạt động',crew:'Hiện trường',ai:'Thẩm định AI',repairs:'Sửa chữa',projects:'Dự án'};
const categoryIcons={all:'list',crew:'users',ai:'scan-line',repairs:'wrench',projects:'folder-open'};
const categoryOf=r=>r[1].startsWith('CV-GS-')?'repairs':['packages','acceptance','publication'].includes(r[5])?'repairs':r[5]==='drone'?'ai':['policy','alignment','personnel'].includes(r[5])?'projects':['results','case'].includes(r[5])?'crew':r[5];
const auditTimestamp=time=>{
  const [day,month]=time.match(/\d+/g);
  const hour=time.match(/\d{2}:\d{2}/)?.[0]||'';
  return ['2026-'+month+'-'+day,hour];
};
registerPM(['audit'],(_,p)=>{
  const entries=officeData.audit.filter(r=>belongs(p,r[0])).sort((a,b)=>auditTimestamp(b[3]).join('T').localeCompare(auditTimestamp(a[3]).join('T')));
  const groups=new Map();
  for(const entry of entries){
    const category=categoryOf(entry);
    if(auditTab!=='all'&&category!==auditTab)continue;
    const [date,hour]=auditTimestamp(entry[3]);
    if(!groups.has(date))groups.set(date,[]);
    groups.get(date).push({entry,category,hour});
  }
  let position=0;
  const events=Array.from(groups,([date,group])=>{
    const day=date.slice(5).split('-').reverse().join('/');
    const label=day==='16/12'?'Hôm nay':day==='15/12'?'Hôm qua':'';
    return `<section class="audit-day"><h3><time datetime="${date}">${day}/2026</time>${label?`<span>${label}</span>`:''}</h3><ol>
      ${group.map(({entry:[pid,code,title,,desc,key,ref],category,hour})=>{
        const project=projects.find(pr=>pr.id===pid);
        return `<li>${pmStt(position++)}<a class="audit-entry" href="${url(key,pid,ref)}"><time datetime="${date}T${hour}">${hour}</time>
          <span class="audit-icon" aria-hidden="true">${icon(categoryIcons[category]||'files')}</span>
          <div><div class="line"><span class="mono">${esc(code)}</span>${p.id==='all'?`<small>${esc(project.name)}</small>`:''}</div>
            <b>${esc(title)}</b><p class="muted">${esc(desc)}</p></div>
          ${icon('chevron-right')}</a></li>`;
      }).join('')}</ol></section>`;
  }).join('');
  return `<div class="audit-view"><div class="page-head"><div><h1>Nhật ký hoạt động</h1><p class="muted audit-context"><span>${esc(p.name)}</span><span>Mới nhất trước</span></p></div>
    ${link('calendar',icon('calendar-days')+' Lịch công việc',p.id)}</div>
    <section class="panel"><div class="section-head"><h2>${categories[auditTab]}</h2>
      ${link('reports','Xem báo cáo chỉ số '+icon('arrow-up-right'),p.id,'','btn ghost')}</div>
    <div class="audit-filters" role="group" aria-label="Nhóm hoạt động">${Object.entries(categories).map(([key,title])=>
      `<button class="audit-filter" data-audit="${key}" aria-pressed="${auditTab===key}">${icon(categoryIcons[key])}<span>${title}</span>
        ${p.id==='all'?'':`<b>${entries.filter(r=>key==='all'||categoryOf(r)===key).length}</b>`}</button>`).join('')}</div>
    ${events?'<div class="pm-sequence-heading audit-sequence-heading">STT</div>'+events:'<p class="empty">Chưa có sự kiện phù hợp.</p>'}</section></div>
    <style>
      .audit-view{display:grid;gap:18px;--audit-space:19px}
      .audit-view .page-head{margin:0}
      .audit-context{display:flex;flex-wrap:wrap;gap:3px 12px}
      .audit-context>span+span{border-left:1px solid var(--line);padding-left:12px}
      .audit-view .section-head{padding:13px var(--audit-space);min-height:58px}
      .audit-view .section-head h2{font-size:17px}
      .audit-view .audit-filters{display:flex;flex-wrap:wrap;padding:11px var(--audit-space);gap:6px;border-bottom:1px solid var(--line)}
      .audit-view .audit-filter{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:5px 8px;border:1px solid var(--line);border-radius:8px;font-size:12px;color:var(--muted)}
      .audit-view .audit-filter:is(:hover,[aria-pressed=true]){background:var(--tint);color:var(--brand)}
      .audit-view .audit-filter[aria-pressed=true]{font-weight:700}
      .audit-view .audit-filter svg{width:14px;height:14px}
      .audit-view .audit-day{padding:11px var(--audit-space) 0}
      .audit-view .audit-day:last-child{padding-bottom:9px}
      .audit-view .audit-day+.audit-day{border-top:1px solid var(--line)}
      .audit-view .audit-day h3{display:flex;gap:8px;align-items:center;font-size:13px;line-height:1.6}
      .audit-view .audit-day h3 span{font-weight:570;color:var(--brand)}
      .audit-view .audit-day ol{position:relative;list-style:none;padding:0;margin:5px 0 0}
      .audit-view .audit-sequence-heading{padding:10px var(--audit-space) 0}
      .audit-view .audit-day li{display:grid;grid-template-columns:3.5ch minmax(0,1fr);gap:6px}
      .audit-view .audit-day li>.pm-stt{padding-top:10px}
      .audit-view .audit-entry{display:grid;grid-template-columns:43px 25px minmax(0,1fr) 16px;gap:9px;padding:8px 5px;align-items:start;min-height:59px;border-radius:9px;outline-offset:-2px}
      .audit-view .audit-entry>time{font-size:12px;padding-top:3px}
      .audit-view .audit-entry>svg{width:14px;align-self:center}
      .audit-view .audit-entry .mono{font-size:11px;color:var(--brand)}
      .audit-view .audit-entry .line{gap:3px 8px}
      .audit-view .audit-entry p{font-size:12px}
      .audit-view .audit-icon{width:25px;height:25px;display:grid;place-items:center;border-radius:8px;color:var(--brand);background:var(--tint);position:relative}
      .audit-view li:not(:last-child) .audit-icon:after{content:"";position:absolute;top:100%;left:50%;width:1px;height:28px;background:var(--line)}
      .audit-view .audit-icon svg{width:14px;height:14px}
      @container workspace (max-width:565px){
        .audit-view{--audit-space:12px;gap:14px}
        .audit-view .audit-entry{grid-template-columns:35px 22px minmax(0,1fr) 13px;gap:6px}
        .audit-view .audit-icon{width:22px;height:22px}
      }
      @media(max-width:767px){.audit-view :is(.audit-filter,.btn){min-height:44px}}
    </style>`;
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.audit){auditTab=b.dataset.audit;render();$(`[data-audit="${auditTab}"]`).focus({preventScroll:true})}
  if(b.hasAttribute('data-pick-crew'))requestProject({id:'new'});
});
function bindListSearch(rows,label,before){
  if(rows.length<5)return;
  const entries=Array.from(rows,row=>{
    const copy=row.cloneNode(true);
    copy.querySelectorAll('.pm-stt,.map-number').forEach(number=>number.remove());
    return {row,text:simplified(copy.textContent)};
  });
  const input=document.createElement('input');
  input.type='search';
  input.placeholder=label;
  input.setAttribute('aria-label',label);
  input.className='list-find';
  const emptyRow=document.createElement('p');
  emptyRow.className='empty';
  emptyRow.setAttribute('role','status');
  emptyRow.textContent='Không có kết quả phù hợp.';
  emptyRow.hidden=true;
  before.before(input,emptyRow);
  input.oninput=()=>{
    const query=simplified(input.value);
    let visible=0;
    for(const {row,text} of entries){
      row.hidden=!text.includes(query);
      if(row.hidden)continue;
      const number=row.querySelector('.pm-stt');
      if(number)number.outerHTML=pmStt(visible);
      visible++;
    }
    emptyRow.hidden=visible>0;
  };
}
window.addEventListener('pm-render',()=>{
  for(const list of main.querySelectorAll('[data-pm-search]')){
    const rows=list.querySelectorAll(list.dataset.pmRows);
    const before=list.querySelector('.office-column-label,.office-project-columns,.geo-points,.geo-routes')||rows[0];
    bindListSearch(rows,list.dataset.pmSearch,before);
  }
  const legacyList=$('.crew-rows')||$('.pin-list');
  if(legacyList)bindListSearch(legacyList.children,legacyList.matches('.crew-rows')?'Tìm mã việc, đội hoặc tuyến…':'Tìm mã hoặc loại lỗi…',legacyList);
});
