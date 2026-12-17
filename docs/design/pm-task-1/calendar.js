;(function pmCalendar(){
  const today='2026-12-16', weekdays=['Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy','Chủ nhật'];
  const weekdayShort=['T2','T3','T4','T5','T6','T7','CN'];
  const names={...crewPreview.types,NORMAL:'Sửa theo kế hoạch',DRONE:'Chuyến bay'};
  const short={SURVEY:'Khảo sát',MEASURE:'Đo',FIELD:'Xác minh',NORMAL:'Thi công',DRONE:'Bay'};
  const colors={SURVEY:'info',MEASURE:'good',FIELD:'bad',NORMAL:'warn',DRONE:'brand'};
  let selected=today, week=false, filter='';
  const iso=d=>d.toISOString().slice(0,10);
  const label=d=>iso(d).split('-').reverse().join('/');
  const dayIndex=d=>(d.getUTCDay()+6)%7;
  const shift=(d,n)=>new Date(+d+n*86400000);
  const monday=d=>shift(d,-dayIndex(d));
  function period(){
    const date=new Date(selected), y=date.getUTCFullYear(), m=date.getUTCMonth();
    const first=monday(week?date:new Date(Date.UTC(y,m,1)));
    const last=week?first:monday(new Date(Date.UTC(y,m+1,0)));
    const days=Array.from({length:7+(last-first)/86400000},(_,i)=>shift(first,i));
    const title=week?label(first).slice(0,5)+' – '+label(days.at(-1)):'Tháng '+(m+1)+', '+y;
    return {date,days,title};
  }
  function events(p){
    const {tasks,taskName,taskState,states,teams}=crewPreview;
    const list=tasks.map(t=>({
      id:t.id,project:t.project,kind:t.kind,name:taskName(t),due:t.package?.due||t.due,
      person:teams[t.crew],status:states[taskState(t)],page:'crew'
    }));
    for(const m of window.pmFlights)list.push({
      id:m.id,project:m.project,kind:'DRONE',name:names.DRONE,due:m.due,person:m.operator,
      status:m.ready?'AI sẵn sàng':'Chờ đủ độ phủ',page:'drone'
    });
    return list.filter(t=>belongs(p,t.project)&&t.due).sort((a,b)=>a.due.localeCompare(b.due));
  }
  const time=t=>t.due.slice(11,16);
  const projectName=t=>projects.find(pr=>pr.id===t.project).name;
  function dayButton(date,items){
    const key=iso(date), limit=week?4:2;
    const out=!week&&key.slice(0,7)!==selected.slice(0,7);
    const chips=items.slice(0,limit).map(t=>
      `<span class="cal-chip cal-${colors[t.kind]}"><time>${time(t)}</time> <span>${short[t.kind]}${week?` <b class="mono">${esc(t.id)}</b>`:''}</span></span>`
    ).join('');
    return `<button class="cal-day ${out?'cal-out':''} ${dayIndex(date)>4?'cal-weekend':''}" data-cal="${key}" tabindex="${selected===key?'0':'-1'}"
      aria-pressed="${selected===key}" ${today===key?'aria-current="date"':''}
      aria-label="${weekdays[dayIndex(date)]}, ${label(date)}, ${items.length} công việc">
      <span class="cal-date"><b>${date.getUTCDate()}</b>${items.length?`<small>${items.length}</small>`:''}</span>
      <span class="cal-chips" aria-hidden="true">${chips}${items.length>limit?`<span class="cal-more">+${items.length-limit} việc</span>`:''}</span>
    </button>`;
  }
  function agenda(date,items){
    const isToday=iso(date)===today;
    return `<aside class="panel cal-agenda" aria-label="Công việc trong ngày đã chọn">
      <div class="section-head"><div><span class="cal-agenda-kicker">${isToday?'Hôm nay':'Ngày đã chọn'}</span><h2>${weekdays[dayIndex(date)]}, ${label(date).slice(0,5)}</h2></div>
      <span class="pill">${items.length} việc</span></div>
      <div class="cal-agenda-events">${items.length?'<div class="cal-stt-head">STT</div>':''}${items.map((t,index)=>link(t.page,`
        ${pmStt(index)}<time class="cal-slot">${time(t)}</time>
        <span class="cal-event"><span class="line"><span class="mono">${esc(t.id)}</span>${icon('arrow-up-right')}</span>
          <strong>${esc(t.name)}</strong>
          <span class="muted">${esc(projectName(t))} <span>${esc(t.person)}</span></span>
          <span class="pill">${esc(t.status)}</span>
        </span>`,t.project,t.id,'cal-detail cal-'+colors[t.kind])).join('')||
      `<div class="cal-empty"><span class="ico-box">${icon('calendar-days')}</span><p>Không có công việc trong ngày này.</p></div>`}</div>
    </aside>`;
  }
  function calendar(page,p){
    const {date,days,title}=period();
    const all=events(p);
    const inView=all.filter(t=>week?t.due.slice(0,10)>=iso(days[0])&&t.due.slice(0,10)<=iso(days.at(-1)):t.due.slice(0,7)===selected.slice(0,7));
    const onDay=key=>all.filter(t=>(!filter||t.kind===filter)&&t.due.startsWith(key));
    const mode=week?'Tuần':'Tháng';
    const selectedItems=onDay(selected);
    return `<section class="pm-cal">${style}<div class="page-head"><div><h1>Lịch công việc</h1><p class="muted">${esc(p.name)}</p></div>
      <button class="btn" data-cal="today">${icon('calendar-days')} Hôm nay</button>
      </div>
      <div class="cal-columns">
        <section class="panel cal-board" aria-labelledby="cal-period">
          <div class="cal-toolbar"><div class="cal-navigation">
            <button class="bare" data-cal="prev" aria-describedby="cal-period" aria-label="${mode} trước">${icon('chevron-left')}</button>
            <h2 id="cal-period" aria-live="polite">${title}</h2>
            <button class="bare" data-cal="next" aria-describedby="cal-period" aria-label="${mode} sau">${icon('chevron-right')}</button>
          </div><div class="segment" role="group" aria-label="Khoảng hiển thị"><button data-cal="month" aria-pressed="${!week}">Tháng</button><button data-cal="week" aria-pressed="${week}">Tuần</button></div></div>
          <div class="cal-filters" role="group" aria-label="Loại công việc">
            ${Object.entries({'':'Tất cả',...names}).map(([kind,name])=>
              `<button data-cal="type-${kind}" aria-pressed="${filter===kind}">${kind?`<i class="cal-${colors[kind]}" aria-hidden="true"></i>`:''}${name}<b>${kind?inView.filter(t=>t.kind===kind).length:inView.length}</b></button>`).join('')}
          </div>
          <div class="cal-grid ${week?'cal-week':''}" role="group" aria-label="Chọn ngày, dùng phím mũi tên để đổi ngày" style="--weeks:${days.length/7}">
            ${weekdays.map((s,i)=>`<span class="cal-weekday"><span>${s}</span><span>${weekdayShort[i]}</span></span>`).join('')}
            ${days.map(d=>dayButton(d,onDay(iso(d)))).join('')}
          </div>
        </section>
        ${agenda(date,selectedItems)}
      </div>
    </section>`;
  }
  main.addEventListener('click',e=>{
    const button=e.target.closest('[data-cal]');
    if(!button)return;
    const key=button.dataset.cal;
    if(key==='next'||key==='prev'){
      const step=key==='next'?1:-1, d=new Date(selected);
      if(week)selected=iso(shift(d,7*step));
      else{
        const y=d.getUTCFullYear(), m=d.getUTCMonth()+step;
        const lastDate=new Date(Date.UTC(y,m+1,0)).getUTCDate();
        selected=iso(new Date(Date.UTC(y,m,Math.min(d.getUTCDate(),lastDate))));
      }
    }else if(key==='week'||key==='month')week=key==='week';
    else if(key.startsWith('type-'))filter=key.slice(5);
    else selected=key==='today'?today:key;
    renderCalendar(key);
  });
  main.addEventListener('keydown',e=>{
    if(!e.target.matches('.cal-day'))return;
    const shiftBy={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
    if(!shiftBy)return;
    e.preventDefault();
    selected=iso(shift(new Date(e.target.dataset.cal),shiftBy));
    renderCalendar(selected,true);
  });
  function renderCalendar(focusedKey,scroll=false){
    main.innerHTML=calendar('calendar',view().project);
    main.querySelector(`[data-cal="${focusedKey}"]`)?.focus({preventScroll:!scroll});
  }
  const style=`<style>
    .pm-cal{display:grid;gap:18px}
    .pm-cal .page-head{margin:0}
    .pm-cal .cal-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(265px,29%);gap:18px;align-items:start}
    .pm-cal .cal-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px}
    .pm-cal .cal-navigation{display:flex;align-items:center;gap:7px}
    .pm-cal .cal-navigation h2{min-width:125px;text-align:center;font-size:16px}
    .pm-cal .cal-navigation .bare{width:32px;height:32px;border:1px solid var(--line);border-radius:8px}
    .pm-cal .cal-filters{display:flex;gap:5px;flex-wrap:wrap;padding:0 14px 12px}
    .pm-cal .cal-filters button{display:flex;gap:6px;align-items:center;background:var(--surface);padding:5px 7px;border:1px solid var(--line);border-radius:7px;font-size:12px;font-weight:580;min-height:32px}
    .pm-cal .cal-filters b{color:var(--muted)}
    .pm-cal .cal-filters button:is(:hover,[aria-pressed=true]){background:var(--tint);color:var(--brand)}
    .pm-cal .cal-info{--tone:var(--info)}.pm-cal .cal-good{--tone:var(--good)}.pm-cal .cal-bad{--tone:var(--bad)}
    .pm-cal .cal-warn{--tone:var(--warn)}.pm-cal .cal-brand{--tone:var(--brand)}
    .pm-cal .cal-filters i{width:7px;height:7px;border-radius:50%;background:var(--tone);flex:none}
    .pm-cal .cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-template-rows:34px repeat(var(--weeks),minmax(65px,1fr));gap:1px;border-top:1px solid var(--line);background:var(--line);border-radius:0 0 15px 15px;overflow:clip}
    .pm-cal .cal-week{grid-template-rows:34px minmax(140px,auto)}
    .pm-cal .cal-weekday{display:grid;place-items:center;color:var(--muted);font-weight:650;font-size:12px;background:var(--soft);text-align:center}
    .pm-cal .cal-weekday>span+span{display:none}
    .pm-cal .cal-day{display:flex;flex-direction:column;align-items:stretch;gap:3px;min-width:0;background:var(--surface);padding:5px;outline-offset:-3px}
    .pm-cal .cal-day:is(:hover,.cal-weekend,.cal-out){background:color-mix(in srgb,var(--soft) 75%,var(--surface))}
    .pm-cal .cal-day.cal-out{color:var(--muted)}
    .pm-cal .cal-day[aria-pressed=true]{background:var(--tint);color:var(--brand)}
    .pm-cal .cal-date{display:flex;align-items:center;justify-content:space-between;gap:2px}
    .pm-cal .cal-date b{width:24px;line-height:24px;text-align:center;border-radius:7px;font-size:13px;font-weight:640}
    .pm-cal .cal-date small{min-width:17px;line-height:17px;border-radius:5px;background:var(--soft);text-align:center;font-size:10px}
    .pm-cal .cal-day[aria-current=date] b{background:var(--brand);color:var(--surface)}
    .pm-cal .cal-chips{display:grid;gap:2px}
    .pm-cal .cal-chip{min-width:0;display:flex;align-items:baseline;gap:3px;font-size:10px;line-height:18px;border-radius:4px;background:color-mix(in srgb,var(--tone) 10%,var(--surface));color:var(--tone);padding-inline:3px;white-space:nowrap;font-weight:620}
    .pm-cal .cal-chip>span{overflow:hidden;text-overflow:ellipsis}
    .pm-cal .cal-chip time{flex:none}
    .pm-cal .cal-more{padding:0 3px;font-size:10px;color:var(--muted);font-weight:620}
    .pm-cal .cal-week .cal-chip{display:grid;gap:0;line-height:1.5;padding:4px 5px;font-size:11px}
    .pm-cal .cal-week .mono{display:block;font-size:10px}
    .pm-cal .cal-agenda .section-head{padding:13px 16px}
    .pm-cal .cal-agenda-kicker{font-size:11px;color:var(--brand);font-weight:700}
    .pm-cal .cal-agenda h2{font-size:17px}
    .pm-cal .cal-detail{display:grid;grid-template-columns:28px 43px minmax(0,1fr);gap:7px;padding:11px 15px;outline-offset:-3px}
    .pm-cal .cal-stt-head{padding:5px 15px;background:var(--soft);color:var(--muted);font-size:12px;font-weight:650}
    .pm-cal .cal-detail+.cal-detail{border-top:1px solid var(--line)}
    .pm-cal .cal-detail:last-child{border-radius:0 0 16px 16px}
    .pm-cal .cal-detail:hover{background:var(--soft)}
    .pm-cal .cal-slot{padding-top:1px;font-size:12px;color:var(--tone);font-weight:700}
    .pm-cal .cal-event{display:grid;gap:3px;border-inline-start:1px solid var(--line);padding-inline-start:8px}
    .pm-cal .cal-event .line{justify-content:space-between;color:var(--tone);gap:4px}
    .pm-cal .cal-event .line svg{width:14px;height:14px}
    .pm-cal .cal-event .mono,.pm-cal .cal-event .muted{font-size:11px}
    .pm-cal .cal-event .muted span{display:block}
    .pm-cal .cal-event>.pill{justify-self:start;font-size:11px;margin-top:2px}
    .pm-cal .cal-empty{display:grid;justify-items:start;gap:8px;padding:15px 16px;color:var(--muted);font-size:13px}
    .pm-cal .cal-empty .ico-box{width:32px;height:32px;border-radius:9px}
    @container workspace (max-width:810px){.pm-cal .cal-columns{grid-template-columns:minmax(0,1fr);gap:14px}}
    @container workspace (max-width:595px){
      .pm-cal{gap:14px}
      .pm-cal .cal-toolbar,.pm-cal .cal-filters{padding-inline:9px}
      .pm-cal .cal-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
      .pm-cal .cal-filters button{font-size:11px;line-height:1.2;gap:4px}
      .pm-cal .cal-filters button b{margin-left:auto}
      .pm-cal .cal-weekday>span:first-child{display:none}
      .pm-cal .cal-weekday>span+span{display:inline}
      .pm-cal .cal-grid{grid-template-rows:30px repeat(var(--weeks),47px)}
      .pm-cal .cal-week{grid-template-rows:30px 48px}
      .pm-cal .cal-day{align-items:center;justify-content:center;padding:2px}
      .pm-cal .cal-date{justify-content:center}
      .pm-cal .cal-date small{min-width:13px;line-height:15px;font-size:9px;background:transparent;color:var(--brand);font-weight:700}
      .pm-cal .cal-chips{grid-auto-flow:column;align-self:center;gap:3px}
      .pm-cal .cal-chips .cal-chip{display:block;width:4px;height:4px;border:0;padding:0;background:var(--tone);border-radius:50%;font-size:0}
      .pm-cal .cal-chip time,.pm-cal .cal-chip>span,.pm-cal .cal-more,.pm-cal .cal-chip .mono{display:none}
      .pm-cal .cal-navigation{gap:2px}
      .pm-cal .cal-navigation h2{min-width:0;font-size:14px}
    }
    @media(max-width:767px){
      .pm-cal .page-head [data-cal=today]{grid-area:auto;justify-self:end}
      .pm-cal .cal-navigation .bare{width:44px;height:44px}
      .pm-cal :is(.page-head .btn,.cal-toolbar .segment button,.cal-filters button){min-height:44px}
      .pm-cal .cal-toolbar .segment{padding:2px}
    }
  </style>`;
  registerPM(['calendar'],calendar);
})();
