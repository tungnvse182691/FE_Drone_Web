(()=>{
 const collator=new Intl.Collator('vi',{numeric:true,sensitivity:'base'})
 const code=r=>r.item?.code||r.code||r.id
 const name=r=>r.staff?.name||r.name||r.title||r.model
 const time=r=>r.due||r.received||r.accepted||r.created||r.date||r.item?.queuedAt||r.day
 const byCode=[['code','Mã tăng dần',code],['-code','Mã giảm dần',code]]
 const byName=[['name','Tên A – Z',name],['-name','Tên Z – A',name]]
 const byTime=[['-time','Mới nhất',time],['time','Cũ nhất',time]]
 const settings={
  projects:[...byName,['end','Sắp hết bảo hành',r=>r.end]],alignment:byName,members:byName,
  tasks:[['time','Hạn gần trước',time],['-time','Hạn xa trước',time],...byCode],
  defects:[...byCode,['severity','Mức độ cao trước',r=>({high:0,medium:1,low:2})[r.severity]],['station','Theo lý trình',r=>r.station]],
  fast:[...byTime,...byCode],offline:[...byTime,...byCode],
  routing:[...byCode,...byTime],history:[...byCode,['-count','Nhiều phản ánh',r=>r.reports.length]],
  proposals:byCode,acceptance:byCode,closed:byCode,personnel:byName,drones:[...byCode,...byName],
  catalog:[...byName,...byCode],retention:byCode,reports:[...byTime,...byCode],exports:[...byTime,...byCode],
  runs:[...byTime,...byCode],pairs:byCode,reportPicker:byCode,
  notifications:[['-date','Mới nhất',j=>j[4]+j[5]],['date','Cũ nhất',j=>j[4]+j[5]]]
 }
 settings.map=settings.defects
 function config(ctx,group=ctx.page){
  const options=settings[group]
  const key=group===ctx.page?'order':group+'Order'
  const current=options.find(row=>row[0]===ctx.params.get(key))||options[0]
  return {options,key,current}
 }
 SUP.sorted=(ctx,rows,group)=>{
  const {current:[key,,get]}=config(ctx,group)
  const dir=key.startsWith('-')?-1:1
  return [...rows].sort((a,b)=>dir*collator.compare(get(a),get(b))||collator.compare(code(a),code(b)))
 }
 SUP.sortControl=(ctx,group=ctx.page)=>{
  const {options,key,current}=config(ctx,group)
  const label=({runs:'lần kiểm định',pairs:'cặp đối chiếu',reportPicker:'phản ánh'})[group]||''
  return `<label class="field ux-sort">Sắp xếp<select data-order="${key}" aria-label="Sắp xếp${label?' '+label:''}">${options.map(([id,title])=>`<option value="${id}" ${current[0]===id?'selected':''}>${title}</option>`).join('')}</select></label>`
 }
 SUP.bindOrder=ctx=>ctx.root.addEventListener('change',e=>{
   const key=e.target.dataset.order
   if(!key)return
   const pageKey=({runsOrder:'runOffset',pairsOrder:'pairOffset',reportPickerOrder:'p'})[key]||(['routing','history'].includes(ctx.page)?'p':'offset')
   const changes={[key]:e.target.value,[pageKey]:null}
   // Submit visible criteria together with ordering, leaving closed dialogs untouched.
   const bar=e.target.closest('.ux-bar, #notice-form')
   for(const input of bar?.querySelectorAll('input[name],select[name]')||[]){
    if(!input.disabled)changes[input.name]=input.value.trim()||null
   }
   ctx.patch(changes)
   document.querySelector('#main [data-order="'+key+'"]')?.focus({preventScroll:true})
 })
})()