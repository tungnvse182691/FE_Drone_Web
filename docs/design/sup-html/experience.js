(()=>{
 const cleanup=[]
 SUP.dispose=()=>cleanup.splice(0).forEach(fn=>fn())
 SUP.map=data=>'<div class="ux-map map-shell" data-geo="'+encodeURIComponent(JSON.stringify(data))+'"></div><div class="road-widths"></div>'
 function mountMap(host,ctx){
  const {routes=[],pins=[],density=false}=JSON.parse(decodeURIComponent(host.dataset.geo))
  const holder=host.nextElementSibling
  const lines=routes.map(r=>r.points)
  const model=SUP.widthModel(routes,ctx)
  const padding={top:host.clientWidth<360?112:82,left:34,right:65,bottom:36}
  let map
  const bounds=new maplibregl.LngLatBounds()
  for(const pt of [...lines.flat(),...pins.map(p=>p[0])])bounds.extend(pt)
  const layers=[{id:'roads-bg',type:'raster',source:'streets'},{id:'sat-bg',type:'raster',source:'satellite',layout:{visibility:'none'}}]
  const sources={streets:geoRaster('m'),satellite:geoRaster('s')}
  Object.assign(sources,model.sources)
  layers.push(...model.layers)
  if(density){
   sources.points={type:'geojson',data:geoFeatures([])}
   layers.push(pmDensity)
  }
  const canvas=document.createElement('div')
  canvas.className='ux-canvas map-box'
  host.append(canvas)
  function fallback(){
   host.classList.remove('ready')
   host.hidden=true
   holder.textContent='Không mở được MapLibre. Vui lòng kiểm tra WebGL.'
   if(host.releaseMap)host.releaseMap();else {map?.remove();map=null}
  }
  try{
   map=new maplibregl.Map({container:canvas,locale:geoLocale,style:{version:8,sources,layers},bounds,fitBoundsOptions:{padding,maxZoom:17},maxZoom:21,scrollZoom:false,dragRotate:false,attributionControl:{compact:true}})
   const icon=ctx.icon
   const toolbar=make('div','map-buttons')
   toolbar.innerHTML=mapViewButtons()+'<button type="button" class="btn" data-map="base" aria-pressed="false">'+icon('layers')+' Vệ tinh</button>'
   if(density)toolbar.insertAdjacentHTML('beforeend','<button type="button" class="btn" data-map="density" aria-pressed="false">Mật độ lỗi</button>')
   host.append(toolbar)
   const range=ctx.root.querySelector('#density-range')
   if(density){
    range.onsubmit=e=>e.preventDefault()
    range.oninput=()=>{
     const {from,to}=range.elements
     const valid=from.value&&to.value&&from.value<to.value
     const filtered=pins.filter(p=>valid&&p[5]>=from.value&&p[5]<to.value)
     range.querySelector('output').textContent=valid?filtered.length+' lỗi':'Ngày kết thúc phải sau ngày bắt đầu'
     map.getSource('points')?.setData(geoFeatures(filtered.map(([coordinates])=>({type:'Feature',geometry:{type:'Point',coordinates},properties:{}}))))
    }
   }
   const note=make('small','ux-note')
   note.hidden=true
   host.append(note)
   const unbind=bindMapView(map,()=>map.fitBounds(bounds,{padding,maxZoom:17}),(button,on)=>{
    const apply=()=>{
     if(!map)return
     if(button.dataset.map==='density'){
      range.hidden=!on
      map.setLayoutProperty('density','visibility',on?'visible':'none')
      markers.forEach(({el})=>el.hidden=on)
      if(on)range.oninput()
      return
     }
     map.setLayoutProperty('sat-bg','visibility',on?'visible':'none')
     map.setLayoutProperty('roads-bg','visibility',on?'none':'visible')
     note.hidden=true
    }
    button.setAttribute('aria-pressed',String(on))
    if(map.getLayer('sat-bg'))apply()
    else map.once('style.load',apply)
   })
   // GeoJSON workers can still be starting when a user follows a dashboard link.
   const release=()=>{
    unbind()
    const old=map
    map=null
    if(!old)return
    removeGeoMap(old)
   }
   host.releaseMap=release
   cleanup.push(release)
   map.addControl(new maplibregl.NavigationControl({showCompass:true}),'top-right')
   map.addControl(new maplibregl.ScaleControl({unit:'metric',maxWidth:92}),'bottom-left')
   const selectStation=model.bind(map,canvas,holder)
   map.on('error',e=>{
    if(['streets','satellite'].includes(e.sourceId)){note.hidden=false;note.textContent='Chưa tải được nền bản đồ'}
    else if(map)fallback()
   })
   const markers=[]
   for(const [coord,name,i,routeId,station] of pins){
    const el=document.createElement(i==null?'span':'button')
    if(i!=null)el.type='button';el.title=name;el.setAttribute('aria-label',name);el.textContent=i==null?name:String(i+1);el.className='ux-pin'+(i==null&&name.length>1?' ux-code':'')
    if(i!=null)el.onclick=event=>{
     event.stopPropagation()
     if(density&&!range.hidden)toolbar.querySelector('[data-map=density]').click()
     ctx.root.querySelectorAll('[data-focus-pin]').forEach(b=>b.closest('.geo-point').setAttribute('aria-current',String(+b.dataset.focusPin===i)))
     const target=ctx.root.querySelectorAll(['overview','projects'].includes(ctx.page)?'[data-line]':'[data-field-action="pin"]')[i]
     host.querySelectorAll('.ux-pin').forEach(p=>p.classList.toggle('chosen',p===el))
     if(routeId){
      selectStation?.(routeId,station)
      map.jumpTo({center:coord,zoom:18})
     }
     target?.click()
    }
    const marker=new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat(coord).addTo(map)
    markers.push({marker,coord,el})
   }
   // Spread coincident starts and nearby defects while retaining their actual anchor.
   function spread(){
    if(!map)return
    const placed=[]
    for(const {marker,coord,el} of markers){
     const {x,y}=map.project(coord)
     let offset=0
     while(placed.some(p=>Math.abs(p.x-x-offset)<33&&Math.abs(p.y-y)<32))offset+=34
     placed.push({x:x+offset,y})
     marker.setOffset([offset,0])
     el.style.setProperty('--pin-shift',offset+'px')
    }
   }
   map.on('moveend',spread);spread()
   if(ctx.page==='map'&&ctx.params.has('pin')){
    const pos=[...ctx.root.querySelectorAll('[data-field-action="pin"]')].findIndex(el=>el.dataset.value===ctx.params.get('pin'))
    markers[pos]?.el.click()
   }
   for(const b of ctx.root.querySelectorAll('[data-route-fit]'))b.onclick=()=>{
    const select=holder.querySelector('select')
    if(select){select.value=b.dataset.routeFit;select.onchange()}
    else toolbar.querySelector('[data-map=fit]').click()
    host.scrollIntoView({block:'center'})
   }
   host.classList.add('ready')
  }catch(error){console.error(error);fallback()}
 }
 const make=(tag,cls,text)=>{const el=document.createElement(tag);el.className=cls;el.textContent=text||'';if(tag==='button')el.type='button';return el}
 function toolbar(form,ctx){
  const q=form.querySelector('input[type=search]')
  const fields=[...form.querySelectorAll('select:not([name=sort]),input:not([type=search]):not([type=hidden])')]
  const sort=form.querySelector('select[name=sort]')
  const inline=fields.length<=2
  const oldClear=form.querySelector('button[type=button]')
  const help=form.querySelector('.sup-admin-filter-note')
  const error=form.querySelector('[data-reports-error]')||make('p','ux-error')
  const scope=form.hasAttribute('data-reports-scope')
  const dialog=make('dialog','ux-filter')
  dialog.setAttribute('aria-label','Bộ lọc')
  const top=make('div','ux-between')
  const title=make('h2','','Bộ lọc')
  const cancel=make('button','btn','Hủy')
  const grid=make('div','ux-grid')
  const bar=make('div','ux-bar')
  const chips=make('div','ux-chips')
  const trigger=make('button','btn')
  const original=fields.map(x=>x.value)
  const clear=make('button','btn','Đặt lại')
  const apply=make('button','btn primary','Áp dụng')
  apply.type='submit'
  top.append(title,cancel)
  const footer=make('div','ux-between')
  footer.append(clear,apply)
  dialog.append(top,grid,footer)
  if(!inline)fields.forEach((x,i)=>{
   const label=x.closest('label')||x
   grid.append(label)
   const defaultChoice=(x.name==='aggregate'&&x.value.startsWith('Project/'))||(x.name==='sort'&&x.value==='newest')
   if(defaultChoice||!x.value||x.value==='all'||(x.type==='date'&&form.hasAttribute('data-audit-filter')))return
   const name=label.firstChild?.textContent.trim()||x.name
   const value=x.selectedOptions?.[0]?.textContent||x.value.split('-').reverse().join('/')
   const removable=!x.required
   const tag=make(removable?'button':'span','ux-chip',name+' · '+value+(removable?' ×':''))
   if(removable)tag.onclick=()=>{x.value=x.options?.[0]?.value||'';form.requestSubmit()}
   chips.append(tag)
  })
  if(q){
   const search=make('div','ux-search')
   const label=q.closest('label')
   q.setAttribute('aria-label',label?.textContent.trim()||'Tìm kiếm')
   if(!q.placeholder)q.placeholder=q.getAttribute('aria-label')
   const submit=make('button','')
   submit.type='submit';submit.innerHTML=ctx.icon('search');submit.setAttribute('aria-label','Tìm kiếm')
   search.append(q,submit);bar.append(search)
  }
  trigger.innerHTML=ctx.icon('sliders-horizontal')+(form.hasAttribute('data-reports-scope')?'Chọn kỳ và phạm vi':'Bộ lọc')+(chips.childElementCount&&q?' ('+chips.childElementCount+')':'')
  if(inline){
   for(const field of fields)bar.append(field.closest('label')||field)
  }else bar.append(trigger)
  if(sort){
   const label=sort.closest('label')
   label.classList.add('ux-sort')
   bar.append(label)
   sort.onchange=()=>form.requestSubmit()
  }else if(!scope&&!form.hasAttribute('data-audit-filter')){
   bar.insertAdjacentHTML('beforeend',SUP.sortControl(ctx,q?.name==='reportSearch'?'reportPicker':ctx.page))
  }
  if(inline&&fields.length)bar.append(apply)
  if(oldClear&&(chips.childElementCount||q?.value||fields.some(x=>x.value&&x.value!=='all')||ctx.params.has('revision')))bar.append(oldClear)
  error.setAttribute('role','alert')
  footer.before(error)
  if(inline)form.replaceChildren(bar,error)
  else form.replaceChildren(bar,chips,dialog)
  form.classList.add('ux-toolbar')
  if(help)form.append(help)
  if(inline)return
  trigger.onclick=()=>{dialog.showModal();dialog.scrollTop=0;fields[0].focus({preventScroll:true})}
  cancel.onclick=()=>dialog.close()
  dialog.onclose=()=>{fields.forEach((x,i)=>x.value=original[i]);error.hidden=true;trigger.focus()}
  clear.onclick=()=>{fields.forEach(x=>x.value=x.options?.[0]?.value||(x.required?x.defaultValue:''));error.hidden=true}
  form.addEventListener('submit',ev=>{
   const {from,to}=form.elements
   if(from?.value&&to?.value&&from.value>to.value){
    ev.preventDefault();ev.stopImmediatePropagation()
    error.hidden=false;error.textContent='Ngày kết thúc phải từ ngày bắt đầu trở đi.';to.focus()
   }
  },true)
 }
 SUP.workPhoto=code=>SUP.taskPhoto(code)||SUP.packagePhoto(code)
 SUP.enhance=ctx=>{
  const {root}=ctx,activeMaps=new Set()
  SUP.bindOrder(ctx)
  // Sidebar already exposes these destinations. Keep report shortcuts carrying the selected period.
  root.querySelectorAll('.sup-tabs:not(.ux-report-tabs)').forEach(el=>el.remove())
  if(!ctx.id && ctx.project && !root.querySelector('.pm-cal')){
   const subtitle=root.querySelector('.page-head p.muted')
   if(subtitle?.textContent.trim()===ctx.project.name)subtitle.remove()
  }
  const scan=()=>{
   for(const host of activeMaps)if(!host.isConnected){
    host.releaseMap?.()
    activeMaps.delete(host)
    const i=cleanup.indexOf(host.releaseMap)
    if(i>=0)cleanup.splice(i,1)
   }
   root.querySelectorAll('.sup-field-filter,.repairs-filter,[data-admin-filter],[data-pr-filters],[data-case-filter],[data-reports-search],[data-reports-scope],[data-audit-filter]').forEach(form=>{
    if(!form.classList.contains('ux-toolbar'))toolbar(form,ctx)
   })
   root.querySelectorAll('table:not([data-office])').forEach(table=>{
    const headers=Array.from(table.querySelectorAll('thead th'),th=>th.textContent.trim())
    if(!headers.length)return
    table.dataset.office=''
    table.parentElement.classList.add('office-table')
    for(const cell of table.querySelectorAll('tbody td'))cell.dataset.label=headers[cell.cellIndex]||''
   })
   root.querySelectorAll('.ux-map:not([data-init])').forEach(el=>{el.dataset.init='';activeMaps.add(el);mountMap(el,ctx)})
  }
  scan()
  const observer=new MutationObserver(changes=>{if(changes.some(c=>[...c.addedNodes].some(n=>n.nodeType===1&&n.matches?.('section,div,form,main')&&!n.closest('.ux-map'))))scan()})
  observer.observe(root,{childList:true,subtree:true})
  cleanup.push(()=>observer.disconnect())
  root.addEventListener('click',e=>{
   const photo=e.target.closest('[data-ux-image]')
   if(!photo)return
   const img=photo.querySelector('img')
   ctx.modal(img.alt,'<img class="ux-large" alt="'+ctx.esc(img.alt)+'" src="'+img.src+'"><p class="small muted">Ảnh minh họa hiện trường</p>')
  })
 }
})()