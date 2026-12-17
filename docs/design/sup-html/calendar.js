// Keep day cells, agenda markup, keyboard navigation and CSS in the PM source.
SUP.calendar=(ctx)=>{
  const {root:main,params,project,projects,esc,icon}=ctx
  const today='2026-12-17'
  const names={field:'Đo hiện trường',repair:'Sửa chữa'}
  const short={field:'Đo',repair:'Sửa'}
  const colors={field:'good',repair:'warn'}
  const date=params.get('date')||today
  let selected=/^20\d\d-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date)?date:today
  let week=params.get('mode')==='week',filter=Object.hasOwn(names,params.get('kind'))?params.get('kind'):''
  const link=(page,body,scope,id,cls)=>`<a class="${cls}" href="#${page}/${encodeURIComponent(id)}?projectId=${encodeURIComponent(scope)}">${body}</a>`
  const events=()=>SUP.schedule().map(row=>({...row,name:row.name.replace(/\bKm (?=\d)/g,'Km\u00a0')})).filter(e=>!project||e.project===project.id).sort((a,b)=>a.due.localeCompare(b.due)||a.id.localeCompare(b.id))
  function renderCalendar(key,scroll=false){
    ctx.patch({date:selected,mode:week?'week':'month',kind:filter||null})
    document.querySelector('#main [data-cal="'+CSS.escape(key)+'"]')?.focus({preventScroll:!scroll})
  }
  /* PM_CALENDAR */
  main.innerHTML=calendar('calendar',project||{name:'Tất cả dự án'})
}