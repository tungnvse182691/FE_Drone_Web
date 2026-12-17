// Every map owns its own snapshot. Never borrow a different route's widths.
SUP.widthModel=(routes,ctx)=>{
 const view=()=>({page:'map'})
 const routeById=id=>routes.find(r=>r.id===id)
 const lines=Object.fromEntries(routes.map(r=>[r.id,r.points]))
 const lengthOf=r=>r.segments.at(-1).to
 const segmentRows=r=>r.segments
 /* PM_WIDTHS */
 const valid=r=>r.segments?.length&&r.segments.every(({from,to,width},i)=>
   [from,to,width].every(Number.isFinite)&&from===(i?r.segments[i-1].to:0)&&to>from&&width>0)
 const complete=routes.filter(valid)
 const roads=Object.fromEntries(complete.map(r=>[r.id,roadGeometry(r)]))
 const source=features=>({type:'geojson',tolerance:0,maxzoom:22,data:geoFeatures(features)})
 const sources={
  roads:source(complete.map(r=>({...mapData(r.points),properties:{routeId:r.id}}))),
  edges:source(Object.values(roads).map(r=>r.edge)),
  'cross-section':source([]),
  unmeasured:source(routes.filter(r=>!valid(r)).map(r=>mapData(r.points)))
 }
 const layers=[...pmWidthLayers,{id:'no-width',type:'line',source:'unmeasured',paint:{...geoDash,'line-color':'#d8520e'}}]
 function bind(map,canvas,holder){
   if(!complete.length){
    holder.textContent='Chưa có bề rộng theo đoạn cho phiên bản này.'
    return
   }
   holder.innerHTML='<div class="between"><h3>Bề rộng mặt đường</h3><span class="muted" data-width-route></span></div>'+
   '<div class="road-parts"></div><div class="line muted"><i class="road-key"></i>Tim tuyến <i class="edge-key"></i>Mép đường <span class="scale-tip">Cùng tỷ lệ, chọn đoạn để xem gần</span></div>'
   const switchRoute=bindWidths(map,canvas,roads,complete[0])
   if(complete.length>1){
    const choose=document.createElement('select')
    choose.setAttribute('aria-label','Tuyến xem bề rộng')
    for(const r of complete)choose.add(new Option(r.name,r.id))
    const name=holder.querySelector('[data-width-route]')
    name.hidden=true
    name.after(choose)
    choose.onchange=()=>{
     const route=routeById(choose.value)
     switchRoute(route)
     const bounds=new maplibregl.LngLatBounds()
     route.points.forEach(p=>bounds.extend(p))
     map.fitBounds(bounds,{padding:{top:80,bottom:38,left:32,right:56},duration:0,maxZoom:17})
    }
    map.on('click',()=>{choose.value=complete.find(r=>r.name===name.textContent)?.id||choose.value})
   }
   if(complete.length!==routes.length)holder.insertAdjacentHTML('beforeend','<small>Một số tuyến chưa có bề rộng theo đoạn.</small>')
   return (id,station)=>{
    if(!roads[id])return
    const choose=holder.querySelector('select')
    if(choose)choose.value=id
    switchRoute(routeById(id))
    const i=roads[id].rows.findIndex(row=>row.to>=station)
    if(i>=0)holder.querySelectorAll('[data-width-section]')[i].click()
   }
 }
 return {sources,layers,bind}
}