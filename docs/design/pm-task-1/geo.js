'use strict';
const east='kenh-dong',west='ben-vam';
const lines={
  'KD-MAIN':[[106.6689,10.7558],[106.6778,10.7591],[106.6846,10.7635],[106.6917,10.7664],[106.7000,10.7700],[106.7042,10.7722],[106.7109,10.7757],[106.7180,10.7783],[106.7255,10.7807],[106.7337,10.7836],[106.743,10.7884]],
  'KD-NE':[[106.7000,10.7700],[106.7021,10.7741],[106.7064,10.7785]],
  'KD-1':[[106.7042,10.7722],[106.7039,10.7735],[106.7026,10.7750]],
  'KD-2':[[106.7042,10.7722],[106.7047,10.7742],[106.7063,10.7761]],
  'KD-3':[[106.7255,10.7807],[106.7261,10.7787],[106.7275,10.7771]],
  'BV-MAIN':[[106.6812,10.7956],[106.687,10.7987],[106.6933,10.8012],[106.7003,10.8033]]
};
const defects=[
  {projectId:east,routeId:'KD-MAIN',id:'DF-015',title:'Nứt dọc',source:'R17 – Hiện trường',coords:lines['KD-MAIN'][4],severity:'Trung bình',photo:1},
  {projectId:east,routeId:'KD-MAIN',id:'DF-023',title:'Ổ gà',source:'R21 – Hiện trường',coords:lines['KD-MAIN'][5],severity:'Nặng',photo:0},
  {projectId:east,routeId:'KD-3',id:'DF-032',title:'Nứt ngang',source:'Đội – KQ-032',coords:lines['KD-3'][0],severity:'Nhẹ',photo:2},
  {projectId:west,routeId:'BV-MAIN',id:'DF-046',title:'Nứt xiên',source:'Đội – KQ-046',coords:lines['BV-MAIN'][2],severity:'Trung bình',photo:1}
];
extraProjects.forEach((p,i)=>{
  const routeId=routesFor(p.id)[0].id;
  const offset=[-.064,-.046,-.028,-.012,.012,.026,.042,.059][i];
  lines[routeId]=lines['KD-MAIN'].map(([x,y],j)=>[+(x+(i%3-1)*.02).toFixed(6),+(y+offset+.002*Math.sin(i+j)).toFixed(6)]);
  for(let k=0;k<2;k++){
    const n=i*2+k;
    defects.push({projectId:p.id,routeId,id:'DF-'+(101+n),title:['Nứt ngang','Ổ gà','Nứt dọc','Nứt xiên'][n%4],
      coords:lines[routeId][2+5*k+i%3],severity:['Nhẹ','Trung bình','Nặng'][n%3],source:'Đội – Kiểm tra hiện trường',photo:n%3});
  }
});
window.addEventListener('pm-defect',({detail:d})=>{
  const routeId=d.routeId||routesFor(d.projectId)[0].id;
  if(!defects.some(x=>x.id===d.id&&x.projectId===d.projectId))defects.push({confirmed:'2026-12-16',...d,routeId,coords:d.coords||lines[routeId][1],severity:d.severity||'Đã phân loại',photo:d.photo??1});
});
window.addEventListener('pm-defect-link',({detail:d})=>{
  const def=defects.find(x=>x.id===d.id&&x.projectId===d.projectId);
  if(def)def.source+=' – '+d.source;
});
const sets=new Map();
 const meters=coords=>Math.round(coords.slice(1).reduce((total,[x,y],i)=>{
   const [a,b]=coords[i];return total+Math.hypot((x-a)*111320*Math.cos((y+b)*Math.PI/360),(y-b)*110574)
 },0));
 const lengthOf=r=>r.id==='BV-MAIN'?2300:lines[r.id].length>3?9000:meters(lines[r.id]);
 function segmentRows(r){
   const length=lengthOf(r);
   if(sets.has(r.id))return sets.get(r.id).rows;
   if(r.id==='KD-MAIN')return [{from:0,to:2600,width:3},{from:2600,to:3400,width:4},{from:3400,to:9000,width:5}];
   return [0,Math.round(length*.32),Math.round(length*.68)].map((from,i)=>({from,to:[Math.round(length*.32),Math.round(length*.68),length][i],width:[6,7.5,5][i]}));
 }

const prettyWidth=n=>n.toLocaleString('vi-VN',{maximumFractionDigits:2})+' m';
// W39 gives the full width. Build both edges in local metres with joined bends.
// Normalise measured chainage to the declared length of each demo route.
function roadGeometry(r,rows=segmentRows(r)){
 const coords=lines[r.id],origin=coords[0],sx=111320*Math.cos(origin[1]*Math.PI/180),sy=110574;
 const pts=coords.map(([x,y])=>[(x-origin[0])*sx,(y-origin[1])*sy]);
 const lnglat=([x,y])=>[origin[0]+x/sx,origin[1]+y/sy];
 const distances=[0],normals=[],length=lengthOf(r);
 for(let i=1;i<pts.length;i++){
   const dx=pts[i][0]-pts[i-1][0],dy=pts[i][1]-pts[i-1][1],len=Math.hypot(dx,dy);
   distances.push(distances[i-1]+len);normals.push([-dy/len,dx/len]);
 }
 const stations=distances.map(m=>m*length/distances.at(-1));
 function at(m,offset=0){
   let i=0;while(i<stations.length-2&&stations[i+1]<m)i++;
   const t=(m-stations[i])/(stations[i+1]-stations[i]);
   let n=normals[i];
   if(t===1&&normals[i+1]){
     const b=normals[i+1],scale=1+Math.max(-.75,n[0]*b[0]+n[1]*b[1]);
     n=n.map((v,k)=>(v+b[k])/scale);
   }
   return lnglat(pts[i].map((v,k)=>v+(pts[i+1][k]-v)*t+offset*n[k]));
 }
 // Ease each width change within 12 metres on either side in the local projection.
 // Short sections limit the transition so neighbouring transitions do not overlap.
 const transitions=rows.slice(1).flatMap((row,i)=>{
   const prev=rows[i];
   if(prev.width===row.width)return [];
   const span=Math.min(12*length/distances.at(-1),(prev.to-prev.from)/3,(row.to-row.from)/3);
   return [{from:row.from-span,to:row.from+span,before:prev.width,after:row.width}];
 });
 const cuts=[...new Set([...stations,...transitions.flatMap(({from,to})=>
   Array.from({length:13},(_,i)=>from+(to-from)*i/12))])].sort((a,b)=>a-b);
 let part=0,change=0;
 const widths=cuts.map(m=>{
   while(part<rows.length-1&&m>rows[part].to)part++;
   while(change<transitions.length&&m>transitions[change].to)change++;
   const t=transitions[change];
   if(!t||m<t.from)return rows[part].width/2;
   const f=(m-t.from)/(t.to-t.from);
   return (t.before+(t.after-t.before)*f*f*(3-2*f))/2;
 });
 const left=cuts.map((m,i)=>at(m,widths[i])),right=cuts.map((m,i)=>at(m,-widths[i]));
 function cap(atEnd){
   const [nx,ny]=atEnd?normals.at(-1):normals[0],p=atEnd?pts.at(-1):pts[0];
   const radius=atEnd?widths.at(-1):widths[0],angleFrom=atEnd?0:Math.PI;
   return Array.from({length:11},(_,j)=>{
     const angle=angleFrom+Math.PI*(j+1)/12;
     return lnglat([p[0]+radius*(nx*Math.cos(angle)+ny*Math.sin(angle)),
                    p[1]+radius*(ny*Math.cos(angle)-nx*Math.sin(angle))]);
   });
 }
 const edge=mapData([...left,...cap(true),...right.reverse(),...cap(false),left[0]]);
 edge.properties={routeId:r.id};
 return {edge,stations,rows:rows.map(({from,to,width})=>{
   const mid=(from+to)/2;
   return {from,to,width,mid:at(mid),across:[at(mid,-width/2),at(mid,width/2)]};
 })};
}
function bindWidths(map,el,roads,initial,selected){
 const holder=el.closest('.map-shell').nextElementSibling;
 if(!holder?.matches('.road-widths'))return;
 let route=initial,part=0;
 const label=document.createElement('button');label.className='width-label';
 const marker=new maplibregl.Marker({element:label,anchor:'bottom',offset:[0,-34]});
 const readout=holder.querySelector('.road-parts'),routeName=holder.querySelector('[data-width-route]');
 function selectPart(i,zoom=false){
   part=i;
   const row=roads[route.id].rows[i];
   readout.querySelectorAll('button').forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)));
   label.textContent='Đoạn '+(i+1)+'  –  '+prettyWidth(row.width);
   label.title='Phóng đến mặt cắt';
   marker.setLngLat(row.mid).addTo(map);
   const draw=()=>map.getSource('cross-section')?.setData(mapData(row.across));
   if(map.getSource('cross-section'))draw();else map.once('style.load',draw);
   if(zoom)map.jumpTo({center:row.mid,zoom:19.5});
 }
 function switchRoute(r,zoom=false){
   route=r;
   if(routeName)routeName.textContent=r.name;
   const rows=roads[r.id].rows,maxWidth=Math.max(...rows.map(row=>row.width));
   readout.innerHTML=rows.map((row,i)=>`<button data-width-section="${i}" title="Xem gần đoạn ${i+1}"><span>Đoạn ${i+1}</span><b>${prettyWidth(row.width)}</b><span aria-hidden="true" class="width-track"><i style="width:${100*row.width/maxWidth}%"></i></span><small>${row.from} – ${row.to} m</small></button>`).join('');
   let index=0;
   if(selected&&selected.routeId===r.id){
     const line=lines[r.id],near=line.reduce((a,b)=>meters([a,selected.coords])<=meters([b,selected.coords])?a:b);
     const m=meters(line.slice(0,line.indexOf(near)+1))/meters(line)*lengthOf(r);
     index=rows.findIndex(v=>v.to>=m);
   }
   selectPart(Math.max(0,index),zoom);
 }

 readout.onclick=e=>{const b=e.target.closest('[data-width-section]');if(b)selectPart(+b.dataset.widthSection,true)};
 label.onclick=()=>selectPart(part,true);
 switchRoute(route);
 map.on('click',e=>{
   if(view().page==='alignment'||!map.getLayer('road-border'))return;
   const {x,y}=e.point;
   const hit=map.queryRenderedFeatures([[x-8,y-8],[x+8,y+8]],{layers:['road-border','centerline']})[0];
   if(!hit)return;
   const r=routeById(hit.properties.routeId),road=roads[r.id],line=lines[r.id].map(c=>map.project(c));
   let nearest=Infinity,station=0;
   for(let i=1;i<line.length;i++){
     const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y;
     const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
     const distance=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
     if(distance<nearest){nearest=distance;station=road.stations[i-1]+t*(road.stations[i]-road.stations[i-1])}
   }
   switchRoute(r);selectPart(Math.max(0,road.rows.findIndex(row=>row.to>=station)),true);
 });
 return switchRoute;
}
let activeMaps=[];
document.head.insertAdjacentHTML('beforeend',`<style>
  .map-shell > .map-box{transition:height .18s ease}
  :is(#main,#dialog) .map-shell[data-map-expanded] > .map-box{height:clamp(460px,69vh,690px)}
  #dialog #align-import-map[data-map-expanded] > .map-box{height:clamp(300px,53vh,510px)}
  @container workspace (width > 720px){
    .pm-geo :is(.geo-layout,.alignment-editor):has(.map-shell[data-map-expanded]:not([hidden])),
    .flight-work .flight-board:has(.map-shell[data-map-expanded]:not([hidden])),
    .case-workspace:has(details[open] .map-shell[data-map-expanded]:not([hidden])){
      grid-template-columns:minmax(0,7fr) minmax(250px,3fr);
    }
    .flight-work .ai-grid:has(#ai-map:not([hidden]) .map-shell[data-map-expanded]){
      /* Keep the percentage-based tracks compatible with the compact grid.
         The 16px gap is excluded from the 70/30 split. */
      grid-template-columns:minmax(0,1fr) minmax(250px,calc(30% - 4.8px));
    }
    .ai-grid:has(#ai-map:not([hidden]) .map-shell[data-map-expanded]) > .ai-verdict[data-map-sticky]{
      position:sticky;top:var(--ai-verdict-top);
    }
    @media(prefers-reduced-motion:no-preference){
      .pm-geo :is(.geo-layout,.alignment-editor),
      .flight-work :is(.flight-board,.ai-grid),
      .case-workspace{transition:grid-template-columns .18s ease}
      .case-workspace details > .stack{transition:padding-left .18s ease}
    }
  }
  @container workspace (width > 860px){
    .pm-office .office-layout:has(.map-shell[data-map-expanded]:not([hidden])){
      grid-template-columns:minmax(250px,3fr) minmax(0,7fr);
    }
    @media(prefers-reduced-motion:no-preference){
      .pm-office .office-layout{transition:grid-template-columns .18s ease}
    }
  }
  .case-workspace details[open] > .stack:has([data-map-expanded]){padding-left:0}
  @media(max-width:767px){
    #main .map-shell[data-map-expanded] > .map-box{height:clamp(440px,62vh,560px)}
    #main .map-shell .map-buttons{max-width:calc(100% - 55px)}
  }
  @media(prefers-reduced-motion:reduce){
    .map-shell > .map-box{transition:none}
  }
</style>`);
function removeGeoMap(map){
  // Let GeoJSON actors initialize before removing the MapLibre dispatcher.
  const ready=map.style?.dispatcher?.waitForInitComplete?.();
  if(ready)ready.then(()=>map.remove(),()=>map.remove());
  else map.remove();
}
function disposeMaps(){
  for(const {map,unbind} of activeMaps){unbind();removeGeoMap(map)}
  activeMaps=[];
}
function mapViewButtons(){
  return `<button type="button" class="btn" data-map="expand" aria-pressed="false">Mở rộng bản đồ</button>
    <button type="button" class="btn" data-map="fit" aria-label="Xem toàn tuyến" title="Xem toàn tuyến">${icon('scan')}</button>`;
}
function bindMapView(map,fit,changeLayer){
  const el=map.getContainer(),shell=el.closest('.map-shell');
  const toolbar=shell.querySelector('.map-buttons');
  const verdict=el.closest('#ai-map')?.closest('.ai-grid').querySelector('.ai-verdict');
  const header=verdict&&$('#header');
  function updateVerdictPosition(){
    const top=header.offsetHeight+14;
    verdict.style.setProperty('--ai-verdict-top',top+'px');
    verdict.toggleAttribute('data-map-sticky',top+verdict.offsetHeight+12<=document.documentElement.clientHeight);
  }
  const observer=new ResizeObserver(entries=>{
    for(const {target,contentRect:{width,height}} of entries){
      if(target===el&&el.isConnected&&width&&height)map.resize();
    }
    if(verdict?.isConnected&&entries.some(({target})=>target!==el))updateVerdictPosition();
  });
  observer.observe(el);
  if(verdict){
    observer.observe(verdict,{box:'border-box'});
    observer.observe(header,{box:'border-box'});
    window.addEventListener('resize',updateVerdictPosition);
  }
  function handleClick(e){
    const button=e.target.closest('[data-map]');if(!button)return;
    const mode=button.dataset.map;
    if(mode==='fit'){fit();return}
    const enabled=button.getAttribute('aria-pressed')!=='true';
    if(mode==='expand'){
      shell.toggleAttribute('data-map-expanded',enabled);
      button.setAttribute('aria-pressed',String(enabled));
      button.textContent=enabled?'Thu gọn bản đồ':'Mở rộng bản đồ';
    }else changeLayer?.(button,enabled);
  }
  toolbar.addEventListener('click',handleClick);
  return ()=>{
    observer.disconnect();
    if(verdict)window.removeEventListener('resize',updateVerdictPosition);
    toolbar.removeEventListener('click',handleClick);
  };
}
function mapBlock(projectId,selected='',showWidths=true,flightId=''){
  return `<div class="map-shell"><div class="map-box" data-geo="${esc(projectId)}" data-flight="${esc(flightId)}" data-selected="${esc(selected)}" aria-label="Bản đồ tuyến và lỗi"></div>
    <div class="map-buttons">${mapViewButtons()}<button type="button" class="btn" data-map="base" aria-pressed="false">${icon('layers')} Vệ tinh</button>
    ${view().page==='map'?'<button type="button" class="btn" data-map="density" aria-pressed="false">Mật độ lỗi</button>':''}</div>
    <div class="map-error" hidden role="status">Chưa tải được nền bản đồ. Có thể xem điểm theo danh sách.</div></div>${showWidths&&['map','alignment'].includes(view().page)?`<div class="road-widths">
    <div class="between"><h3>Bề rộng mặt đường</h3>${view().page==='alignment'?'':'<span class="muted" data-width-route></span>'}</div>
    <div class="road-parts"></div><div class="line muted"><i class="road-key"></i>Tim tuyến <i class="edge-key"></i>Mép đường <span class="scale-tip">Cùng tỷ lệ, chọn đoạn để xem gần</span></div></div>`:''}`;
}
function mapData(coords){return {type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coords}}}
const geoFeatures=features=>({type:'FeatureCollection',features});
const geoRaster=lyrs=>({type:'raster',tiles:[0,1,2,3].map(n=>`https://mt${n}.google.com/vt/lyrs=${lyrs}&x={x}&y={y}&z={z}`),tileSize:256,maxzoom:lyrs==='s'?18:19,attribution:'© Google Maps'});
const geoDash={'line-width':1.35,'line-dasharray':[4,3]};
const geoLocale={
  'Map.Title':'Bản đồ tuyến','Map.Description':'Dùng phím mũi tên để di chuyển bản đồ.',
  'NavigationControl.ZoomIn':'Phóng to','NavigationControl.ZoomOut':'Thu nhỏ',
  'NavigationControl.ResetBearing':'Xoay về hướng Bắc','AttributionControl.ToggleAttribution':'Nguồn bản đồ'
};
function fitGeo(map,coords,padding){
  const bounds=new maplibregl.LngLatBounds();coords.forEach(c=>bounds.extend(c));
  map.fitBounds(bounds,{padding,maxZoom:16,duration:0});
}
function mountMaps(){
  document.querySelectorAll('[data-geo]').forEach(el=>{
    if(activeMaps.some(({map})=>map.getContainer()===el))return;
    const p=scopes.find(s=>s.id===el.dataset.geo);
    if(!p)return;
    const records=['alignment','case'].includes(view().page)?[]:defects.filter(d=>belongs(p,d.projectId));
    const points=records.map(d=>({type:'Feature',properties:{id:d.id},geometry:{type:'Point',coordinates:d.coords}}));
    const selected=records.find(d=>d.id===el.dataset.selected);
    const densityRange=main.querySelector('#density-range');
    if(densityRange){
      densityRange.oninput=()=>{
        const [from,to]=[densityRange.elements.from.value,densityRange.elements.to.value];
        const ok=from&&to&&from<to;
        const filtered=points.filter((point,i)=>{
          const confirmed=records[i].confirmed||'2026-12-'+String(1+(defects.indexOf(records[i])*7)%16).padStart(2,'0');
          return ok&&confirmed>=from&&confirmed<to;
        });
        densityRange.querySelector('output').textContent=ok?filtered.length+' lỗi':'Ngày kết thúc phải sau ngày bắt đầu';
        map.getSource('points')?.setData({type:'FeatureCollection',features:filtered});
      };
      densityRange.onsubmit=e=>e.preventDefault();
    }
    const routes=routesFor(p.id).filter(r=>!['alignment','case'].includes(view().page)||!el.dataset.selected||r.id===el.dataset.selected);
    const snapshot=window.pmFlights?.find(m=>m.id===el.dataset.flight&&m.project===p.id)?.geometry;
    const roads=Object.fromEntries(routes.map(r=>[r.id,roadGeometry(r,snapshot?.routeId===r.id?snapshot.rows:undefined)]));
    const segment=routes.map(r=>({...mapData(lines[r.id]),properties:{routeId:r.id}}));
    const reportError=()=>{delete el.dataset.loading;el.parentElement.querySelector('.map-error').hidden=false};
    const style={version:8,sources:{streets:geoRaster('m'),satellite:geoRaster('s'),
      roads:{type:'geojson',data:geoFeatures(segment)},
      points:{type:'geojson',data:{type:'FeatureCollection',features:points}},
      edges:{type:'geojson',tolerance:0,maxzoom:22,data:geoFeatures(Object.values(roads).map(v=>v.edge))},
      'cross-section':{type:'geojson',data:geoFeatures([])},
      draft:{type:'geojson',data:geoFeatures([])}},
      layers:[
        {id:'roads-bg',type:'raster',source:'streets'},
        {id:'sat-bg',type:'raster',source:'satellite',layout:{visibility:'none'}},
        {id:'road-border',type:'line',source:'edges',layout:{'line-join':'round','line-cap':'round'},paint:{
          'line-color':'#075985','line-width':['interpolate',['linear'],['zoom'],16,.65,19,1.25],
          'line-opacity':['interpolate',['linear'],['zoom'],16,0,17,.8,18,1]}},
        {id:'centerline',type:'line',source:'roads',layout:{'line-join':'round'},paint:{
          ...geoDash,'line-color':['case',['==',['get','selectedLeg'],true],'#0079ba','#d8520e']}},
        {id:'draft-line',type:'line',source:'draft',layout:{'line-join':'round'},paint:{...geoDash,'line-color':'#0079ba'}},
        {id:'ruler',type:'line',source:'cross-section',minzoom:18,paint:{'line-color':'#004c74','line-width':1,'line-dasharray':[2,2]}},
        {id:'density',type:'heatmap',source:'points',layout:{visibility:'none'},paint:{'heatmap-weight':1,'heatmap-radius':43,'heatmap-opacity':.82,'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,'rgba(0,0,0,0)',.18,'#fff070',.48,'#ff9b29',.9,'#b41538']}}
      ]};
    let map;
    el.dataset.loading='';
    try{map=new maplibregl.Map({container:el,style,locale:geoLocale,center:[106.704,10.775],zoom:12,
      attributionControl:{compact:true},scrollZoom:true,trackResize:false,renderWorldCopies:false,fadeDuration:0})}
    catch{reportError();return}
    if(view().page==='case'){
      const {point}=verificationPoint();
      if(point?.gps){
        const pin=document.createElement('span');
        pin.className='pin';pin.textContent=point.id;pin.title='Điểm phản ánh '+point.point;
        new maplibregl.Marker({element:pin}).setLngLat(point.gps.split(',').map(Number).reverse()).addTo(map);
      }
    }
    map.once('idle',()=>{delete el.dataset.loading});
    const fit=coords=>fitGeo(map,coords,{left:38,right:50,top:60,bottom:36});
    let draftCoords;
    const showRoute=()=>fit(draftCoords||routes.flatMap(r=>lines[r.id]));
    const markers=records.map((d,index)=>{
      const button=document.createElement('button');
      button.className='pin'+(d===selected?' active':'');button.textContent=index+1;
      button.title=`${d.id} – ${d.title}`;button.setAttribute('aria-label',button.title);
      button.onclick=()=>goTo('defects',d.projectId,d.id);
      return new maplibregl.Marker({element:button}).setLngLat(d.coords).addTo(map);
    });
    const drawLeg=({fromM,toM})=>{
      const source=map.getSource('roads');
      if(!source||p.id==='all'||p.id===west||view().page==='alignment')return;
      const line=lines[routes[0].id];
      const total=meters(line);
      const stations=line.map((_,j)=>meters(line.slice(0,j+1))*lengthOf(routes[0])/total);
      const at=m=>{
        const end=stations.findIndex(v=>v>=m);
        if(end<0)return line.at(-1);
        if(end===0)return line[0];
        const f=(m-stations[end-1])/(stations[end]-stations[end-1]);
        return line[end-1].map((v,k)=>v+(line[end][k]-v)*f);
      };
      const cut=(from,to,selectedLeg=false)=>({
        ...mapData([at(from),...line.filter((_,i)=>stations[i]>from&&stations[i]<to),at(to)]),
        properties:{routeId:routes[0].id,selectedLeg}
      });
      const chosen=cut(fromM,toM,true),features=[chosen,...segment.slice(1)];
      if(fromM>0)features.push(cut(0,fromM));
      if(toM<stations.at(-1))features.push(cut(toM,stations.at(-1)));
      source.setData(geoFeatures(features));fit(chosen.geometry.coordinates);
    };
    const switchWidth=bindWidths(map,el,roads,selected?routeById(selected.routeId):routes[0],selected);
    for(const button of main.querySelectorAll('[data-route-fit]')){
      button.onclick=()=>{switchWidth?.(routeById(button.dataset.routeFit));fit(lines[button.dataset.routeFit])};
    }
    map.addControl(new maplibregl.NavigationControl({showCompass:true}),'top-right');
    map.addControl(new maplibregl.ScaleControl({unit:'metric',maxWidth:92}),'bottom-left');
    map.on('error',e=>{if(e.sourceId==='streets'||e.sourceId==='satellite')reportError()});
    map.on('style.load',()=>{
      const leg=document.querySelector('[data-from][aria-pressed=true]');
      if(leg)drawLeg({fromM:+leg.dataset.from,toM:+leg.dataset.to});
    });
    if(selected)map.jumpTo({center:selected.coords,zoom:15});else showRoute();
    if(view().page==='alignment')requestAnimationFrame(()=>{if(el.isConnected&&map.getZoom()<17){map.resize();showRoute()}});
    const unbind=bindMapView(map,showRoute,(button,enabled)=>{
      if(!map.getLayer('roads-bg'))return;
      button.setAttribute('aria-pressed',String(enabled));
      if(button.dataset.map==='base'){
        map.setLayoutProperty('sat-bg','visibility',enabled?'visible':'none');
        map.setLayoutProperty('roads-bg','visibility',enabled?'none':'visible');
        el.parentElement.querySelector('.map-error').hidden=true;
      }else{
        map.setLayoutProperty('density','visibility',enabled?'visible':'none');
        markers.forEach(m=>m.getElement().hidden=enabled);
        if(densityRange){densityRange.hidden=!enabled;if(enabled)densityRange.oninput()}
        $('#legend').textContent=enabled?'Mật độ lỗi đã xác nhận – Vàng ít, đỏ nhiều – Mỗi lỗi tính một lần':'Số thứ tự trên bản đồ tương ứng với danh sách lỗi.';
      }
    });
    activeMaps.push({map,unbind,drawLeg,fitDraft:coords=>{draftCoords=coords;showRoute()}});
  });
}
window.addEventListener('pm-segment',e=>activeMaps.forEach(m=>m.drawLeg(e.detail)));
const geoPreviewStyle=`<style>
.pm-geo .geo-subtitle{margin-top:5px;color:var(--muted)}
.pm-geo .geo-layout{display:grid;grid-template-columns:minmax(0,2.15fr) minmax(260px,1fr);gap:16px;align-items:start}
.pm-geo .geo-map .map-box{height:clamp(340px,53vh,570px)}
.pm-geo .geo-map .map-reading{display:grid;gap:14px}
.pm-geo #legend{color:var(--muted);font-size:12px;line-height:1.5}
.pm-geo .geo-side h2{font-size:16px}
.pm-geo .geo-routes{display:grid;gap:4px}
.pm-geo .geo-route{display:grid;grid-template-columns:3.5ch minmax(0,1fr) auto;align-items:center;gap:4px 8px;padding:3px 0}
.pm-geo .geo-route+.geo-route{border-top:1px solid var(--line)}
.pm-geo .geo-route [data-route-fit]{justify-content:flex-start;text-align:left;padding-inline:0;white-space:normal}
.pm-geo .geo-route [data-route-fit] svg{flex:none;color:var(--muted)}
.pm-geo .geo-points{list-style:none;margin:0;padding:0}
.pm-geo .geo-point{display:grid;grid-template-columns:29px minmax(0,1fr) auto;gap:9px;align-items:center;padding:11px 15px;border-top:1px solid var(--line)}
.pm-geo .geo-point:hover,.pm-geo .geo-point[aria-current=true]{background:var(--soft)}
.pm-geo .geo-point .map-number{display:grid;place-items:center;width:26px;aspect-ratio:1;border-radius:50%;background:var(--tint);color:var(--brand);font-weight:700}
.pm-geo .geo-point small{display:block;color:var(--muted)}
.pm-geo .geo-point svg{width:15px;color:var(--muted)}
.pm-geo .defect-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(180px,220px) auto;gap:12px;align-items:end}
.pm-geo .defect-tools output{padding:0 0 12px;color:var(--muted);font-variant-numeric:tabular-nums}
.pm-geo .defect-gallery{display:grid;gap:10px}
.pm-geo .defect-sequence-heading{padding-inline:13px}
.pm-geo .defect-card{position:relative;display:grid;grid-template-columns:3.5ch minmax(130px,25%) minmax(0,1fr);min-width:0;overflow:hidden;padding-inline-start:12px}
.pm-geo .defect-card>.pm-stt{grid-row:1/3;align-self:start;padding-top:14px}
.pm-geo .defect-card>.defect-cover{grid-row:1/3;min-height:120px}
.pm-geo .defect-card>.defect-cover img{height:100%;aspect-ratio:auto}
.pm-geo .defect-card:hover,.pm-geo .defect-card:focus-within{background:var(--soft)}
.pm-geo .defect-cover{position:relative;display:block;overflow:hidden;background:var(--soft)}
.pm-geo .defect-cover img{display:block;width:100%;aspect-ratio:1.85;object-fit:cover}
.pm-geo .defect-cover .pill{position:absolute;top:10px;right:10px;background:var(--surface)}
.pm-geo .defect-card-text{display:grid;gap:7px;padding:14px 16px 12px;align-content:start}
.pm-geo .defect-card-text h2{font-size:17px;line-height:1.3}
.pm-geo .defect-card-text .mono{font-size:12px;color:var(--brand)}
.pm-geo .defect-card-text small{display:flex;align-items:flex-start;gap:6px;color:var(--muted);line-height:1.4}
.pm-geo .defect-card-text svg{width:14px;height:14px;flex:none}
.pm-geo .defect-card-footer{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid var(--line);padding:6px 12px 6px 16px}
.pm-geo .defect-card-footer a{color:var(--brand)}
.pm-geo .defect-card-footer a:hover{border-color:transparent;background:var(--tint)}
.pm-geo .defect-card-footer a::after{content:"";position:absolute;inset:0;border-radius:inherit}
.pm-geo .defect-card-footer a:focus-visible{outline:none}
.pm-geo .defect-card-footer a:focus-visible::after{outline:3px solid var(--focus);outline-offset:-3px}
.pm-geo .defect-card-footer small{color:var(--muted);overflow-wrap:anywhere}
.pm-geo .defect-photo{overflow:hidden}
.pm-geo .defect-photo .thumbs{display:block}
.pm-geo .defect-photo .photo{display:block;width:100%;max-width:none;border-radius:0}
.pm-geo .defect-photo img{display:block;width:100%;aspect-ratio:1.6;object-fit:cover;border-radius:0}
.pm-geo .defect-facts{display:grid;gap:0;margin:0}
.pm-geo .defect-facts div{padding:10px 0;border-bottom:1px solid var(--line)}
.pm-geo .defect-facts dt{color:var(--muted);font-size:12px;margin-bottom:3px}
.pm-geo .defect-facts dd{margin:0;overflow-wrap:anywhere}
.pm-geo .defect-gallery .empty{grid-column:1/-1}
.pm-geo .alignment-editor{display:grid;gap:16px;grid-template-columns:minmax(0,1.85fr) minmax(275px,1fr);align-items:start}
.pm-geo .alignment-editor .map-box{height:clamp(330px,48vh,510px)}
.pm-geo .alignment-overview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;border-block:1px solid var(--line)}
.pm-geo .alignment-overview div{display:grid;gap:3px;padding:12px}
.pm-geo .alignment-overview div+div{border-left:1px solid var(--line)}
.pm-geo .alignment-overview dt{color:var(--muted);font-size:12px}
.pm-geo .alignment-overview dd{margin:0;font-size:21px;font-variant-numeric:tabular-nums;font-weight:700}
.pm-geo .alignment-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.pm-geo .alignment-table :is(th,td){padding:9px 13px;text-align:left;border-bottom:1px solid var(--line)}
.pm-geo .alignment-table thead th{font-size:12px;color:var(--muted);background:var(--soft)}
.pm-geo .alignment-table :is(th,td):last-child{text-align:right}
.pm-geo .alignment-side [data-align=segments]{width:100%}
.pm-geo .alignment-side .draft-actions .btn{padding-inline:4px}
#align-import-map>.map-box{height:clamp(180px,30vh,245px)}
#align-import [role=status]{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0}
#align-import [role=status] dt{color:var(--muted);font-size:12px}
#align-import [role=status] dd{margin:3px 0 0;font-weight:700;font-variant-numeric:tabular-nums}
#align-import [role=alert]:empty,#align-import [role=status]:empty{display:none}
@container workspace (max-width:700px){
  .pm-geo .geo-layout,.pm-geo .alignment-editor{grid-template-columns:minmax(0,1fr)}
}
@container workspace (max-width:530px){
  .pm-geo .geo-map .map-box{height:310px}
  .pm-geo .defect-tools{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
  .pm-geo .defect-tools>label:first-child{grid-column:1/-1}
  .pm-geo .defect-tools output{text-align:right}
  .pm-geo .defect-card{grid-template-columns:3.5ch minmax(0,1fr)}
  .pm-geo .defect-card>.pm-stt{grid-row:1/4}
  .pm-geo .defect-card>.defect-cover{grid-row:auto;min-height:0}
  .pm-geo .defect-card>.defect-cover img{height:auto;aspect-ratio:1.85}
  .pm-geo .btn,.pm-geo .geo-point,.pm-geo select{min-height:44px}
  .pm-geo .alignment-editor .map-box{height:290px}
  .pm-geo #align-route{width:100%;max-width:none}
}
</style>`;
const geoSeverity=d=>`<span class="pill ${['Nặng','Nghiêm trọng'].includes(d.severity)?'bad':d.severity==='Nhẹ'?'info':'warn'}">${esc(d.severity)}</span>`;
function geoTask(r,label){
  const holder=crewPreview.holder(r.projectId,r.id);
  return holder?link('crew',holder.id,r.projectId,holder.id):
    `<a class="btn" href="${url('crew',r.projectId,'new')}&routeId=${r.id}">${label}</a>`;
}
function defectCards(records,all){
  if(!records.length)return '<div class="panel empty"><p>Không tìm thấy lỗi phù hợp.</p><button class="btn" type="reset" form="defect-filters">Xóa bộ lọc</button></div>';
  return '<span class="pm-sequence-heading defect-sequence-heading">STT</span>'+records.map((d,i)=>{
    const route=routeById(d.routeId);
    const project=projects.find(x=>x.id===d.projectId);
    return `<article class="panel defect-card">${pmStt(i)}<div class="defect-cover">
      <img src="${images[d.photo]}" loading="lazy" alt="">${geoSeverity(d)}</div><div class="defect-card-text">
      <div class="mono">${esc(d.id)}</div><h2>${esc(d.title)}</h2>
      <small>${icon('route')}${esc(route.name)}${all&&project.route!==route.name?' / '+esc(project.name):''}</small></div>
      <div class="defect-card-footer"><small>${esc(d.source)}</small><a class="btn ghost" href="${url('defects',d.projectId,d.id)}" aria-label="Chi tiết ${esc(d.id)} ${esc(d.title)}">Chi tiết ${icon('arrow-up-right')}</a></div></article>`;
  }).join('');
}
registerPM(['defects'],(page,p,id)=>{
  const records=defects.filter(d=>belongs(p,d.projectId));
  if(id){
    const d=records.find(d=>d.id===id);
    if(!d)return empty('Không tìm thấy lỗi trong dự án.',link(page,'Về kho lỗi',p.id));
    const r=routeById(d.routeId);
    return `${geoPreviewStyle}<div class="pm-geo stack"><div class="page-head"><div><a class="btn ghost" href="${url('defects',p.id)}">${icon('arrow-left')} Về kho lỗi</a>
      <h1>${esc(d.title)}</h1><div class="geo-subtitle line"><span class="mono">${esc(d.id)}</span>${geoSeverity(d)}</div></div>
      ${link('map',icon('map-pin')+' Xem vị trí trên bản đồ',d.projectId,d.id)}</div>
      <div class="geo-layout"><section class="panel defect-photo"><div class="section-head"><h2>Ảnh hiện trường</h2><span class="mono">${esc(d.id)}</span></div>
      <div class="thumbs">${evidence(d.photo,'Ảnh hiện trường – '+d.id)}</div></section>
      <div class="stack geo-side"><section class="panel pad stack"><h2>Thông tin hư hỏng</h2>
      <dl class="defect-facts"><div><dt>Tuyến</dt><dd>${esc(r.name)}</dd></div><div><dt>Nguồn xác nhận</dt><dd>${esc(d.source)}</dd></div>
      <div><dt>Tọa độ</dt><dd class="mono">${d.coords.slice().reverse().join(', ')}</dd></div></dl>
      ${link('alignment',icon('route')+' Xem tim tuyến',r.projectId,r.id,'btn ghost')}</section>
      <section class="panel pad stack"><h2>Công việc trên tuyến</h2><div class="line">${geoTask(r,'Mở phân công tuyến')}${link('packages','Xem gói sửa chữa',r.projectId)}</div></section></div></div></div>`;
  }
  const severities=[...new Set(records.map(d=>d.severity))];
  return `${geoPreviewStyle}<div class="pm-geo stack"><div class="page-head"><div><h1>Kho lỗi</h1>
    <p class="geo-subtitle">Ảnh và hồ sơ hư hỏng đã xác nhận</p></div>${link('map',icon('map')+' Bản đồ & mật độ',p.id)}</div>
    <form class="panel pad defect-tools" id="defect-filters"><label class="field">Tìm hồ sơ lỗi
      <input type="search" name="query" placeholder="Mã lỗi, loại hư hỏng hoặc tuyến…"></label>
    <label class="field">Mức độ<select name="severity"><option value="">Tất cả</option>${severities.map(v=>`<option>${esc(v)}</option>`).join('')}</select></label>
    <output aria-live="polite">${records.length} lỗi</output></form><div class="defect-gallery">${defectCards(records,p.id==='all')}</div></div>`;
});
function filterDefectCards(form){
  const p=view().project;
  const query=simplified(form.elements.query.value.trim()),severity=form.elements.severity.value;
  const items=defects.filter(d=>belongs(p,d.projectId)&&(!severity||d.severity===severity)&&simplified(
    [d.id,d.title,d.source,routeById(d.routeId).name,projects.find(x=>x.id===d.projectId).name].join(' ')).includes(query));
  form.querySelector('output').textContent=items.length+' lỗi';
  form.nextElementSibling.innerHTML=defectCards(items,p.id==='all');
}
document.addEventListener('input',e=>{
  if(e.target.form?.id==='defect-filters')filterDefectCards(e.target.form);
});
document.addEventListener('reset',e=>{
  if(e.target.id==='defect-filters')requestAnimationFrame(()=>{if(e.target.isConnected){filterDefectCards(e.target);e.target.elements.query.focus()}});
});
document.addEventListener('submit',e=>{if(e.target.id==='defect-filters')e.preventDefault()});
registerPM(['map'],(page,p,id)=>{
  const records=defects.filter(d=>belongs(p,d.projectId)),selected=records.find(d=>d.id===id);
  if(id&&!selected)return empty('Không tìm thấy lỗi trong dự án.',link('map','Về bản đồ',p.id));
  const routeList=routesFor(p.id).map((r,i)=>`<div class="geo-route">${pmStt(i)}<button class="btn ghost" data-route-fit="${r.id}" title="Định vị tuyến trên bản đồ">${icon('route')}${esc(r.name)}</button>${geoTask(r,'Còn trống')}</div>`).join('');
  const pointList=records.map((d,i)=>`<li><a class="geo-point" ${d===selected?'aria-current="true"':''} href="${url('defects',d.projectId,d.id)}">
    <span class="map-number">${i+1}</span><span><b>${esc(d.title)}</b><small>${esc(d.id)} / ${esc(routeById(d.routeId).name)}</small></span>
    ${icon('chevron-right')}</a></li>`).join('');
  return `${geoPreviewStyle}<div class="pm-geo stack"><div class="page-head"><div><h1>Bản đồ tuyến</h1><p class="geo-subtitle">${selected?'Đang định vị '+esc(selected.id)+' / '+esc(selected.title):esc(p.name)}</p></div>
    <div class="line">${link('alignment',icon('route')+' Tim tuyến',p.id,selected?.routeId||'')}${link('defects','Mở kho lỗi',p.id)}</div></div>
    <div class="geo-layout"><section class="panel pad stack geo-map"><div class="between"><h2>Vị trí theo tuyến</h2><span class="muted">${records.length} lỗi đã xác nhận</span></div>
      <div class="map-reading">${mapBlock(p.id,id)}
      <form hidden id="density-range" class="line"><label class="field">Từ ngày<input name="from" type="date" value="2026-12-01"></label><label class="field">Đến trước ngày<input name="to" type="date" value="2026-12-17"></label><output class="pill" aria-live="polite"></output></form>
      <p id="legend">Số thứ tự trên bản đồ tương ứng với danh sách lỗi.</p></div></section>
    <div class="stack geo-side"><section class="panel" data-pm-search="Tìm theo mã, loại lỗi hoặc tuyến" data-pm-rows=".geo-points > li"><div class="section-head"><h2>Điểm đã xác nhận</h2><span class="pill">${records.length}</span></div>
      ${records.length?`<ol class="geo-points">${pointList}</ol>`:'<div class="pad muted">Chưa có lỗi đã xác nhận.</div>'}</section>
      <section class="panel pad stack" data-pm-search="Tìm theo tên tuyến hoặc mã công việc" data-pm-rows=".geo-route"><div class="between"><h2>Tuyến bảo hành</h2><span class="muted">${routesFor(p.id).length} tuyến</span></div><div class="geo-routes"><span class="pm-sequence-heading geo-route-sequence-heading">STT</span>${routeList}</div></section></div></div></div>`;
});


// A draft has its own points. The active geometry stays immutable during review.
;(()=>{
 const drafts=new Map();
 const button=(key,label,primary=false,disabled=false)=>`<button class="btn ${primary?'primary':''}" data-align="${key}" ${disabled?'disabled':''}>${label}</button>`;
 const nameOf=id=>projects.find(pr=>pr.id===id).name;
 const chosen=()=>routesFor(view().project.id).find(r=>r.id===view().id)||routesFor(view().project.id)[0];
 const pointOrder=(a,b)=>a[0]-b[0]||a[1]-b[1];
 const bits=new DataView(new ArrayBuffer(8));
 function exactAxis(a,b,c){
   // Scale the three binary doubles by a common power of two for exact subtraction.
   const parts=[a,b,c].map(value=>{
     bits.setFloat64(0,value);
     const word=bits.getBigUint64(0),exponent=Number(word>>52n&2047n);
     const units=(word&0xfffffffffffffn)+(exponent?1n<<52n:0n);
     return [value<0?-units:units,Math.max(1,exponent)];
   });
   const exponent=Math.min(...parts.map(part=>part[1]));
   return parts.map(([units,power])=>units<<BigInt(power-exponent));
 }
 function turn(a,b,c){
   const left=(b[0]-a[0])*(c[1]-a[1]),right=(b[1]-a[1])*(c[0]-a[0]);
   const det=left-right;
   if(Math.abs(det)>4*Number.EPSILON*(Math.abs(left)+Math.abs(right)))return Math.sign(det);
   if((a[0]===b[0]&&b[0]===c[0])||(a[1]===b[1]&&b[1]===c[1]))return 0;
   const [ax,bx,cx]=exactAxis(a[0],b[0],c[0]),[ay,by,cy]=exactAxis(a[1],b[1],c[1]);
   const exact=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
   return exact>0n?1:exact<0n?-1:0;
 }
 function simpleLine(points){
   const last=points.length-1,closed=!pointOrder(points[0],points[last]);
   const events=[];
   for(let i=0;i<last;i++){
     const a=points[i],b=points[i+1],forward=pointOrder(a,b)<0;
     const c=points[i+2]||(closed?points[1]:null);
     if(c&&!turn(a,b,c)&&(pointOrder(a,b)<0)!==(pointOrder(b,c)<0))return false;
     const segment={i,a:forward?a:b,b:forward?b:a,priority:Math.random()};
     events.push({point:segment.a,start:true,segment},{point:segment.b,start:false,segment});
   }
   events.sort((a,b)=>pointOrder(a.point,b.point)||Number(a.start)-Number(b.start));
   const crosses=(s,t)=>{
     if(!s||!t)return false;
     const gap=Math.abs(s.i-t.i);
     if(gap===1||(closed&&gap===last-1))return false;
     return pointOrder(s.a,t.b)<=0&&pointOrder(t.a,s.b)<=0&&
       turn(s.a,s.b,t.a)*turn(s.a,s.b,t.b)<=0&&turn(t.a,t.b,s.a)*turn(t.a,t.b,s.b)<=0;
   };
   // Lexicographic order acts as an infinitesimally tilted sweep, including for vertical segments.
   // Active segments keep their order until the first intersection, so only new neighbors need checking.
   let root;
   function replace(node,next){
     const parent=node.parent;
     if(!parent)root=next;
     else if(parent.left===node)parent.left=next;
     else parent.right=next;
     if(next)next.parent=parent;
   }
   function rotate(child){
     const parent=child.parent;
     replace(parent,child);
     if(child===parent.left){
       parent.left=child.right;
       if(parent.left)parent.left.parent=parent;
       child.right=parent;
     }else{
       parent.right=child.left;
       if(parent.right)parent.right.parent=parent;
       child.left=parent;
     }
     parent.parent=child;
   }
   for(const {start,segment:s} of events){
     if(start){
       let node=root,parent,side;
       while(node){
         parent=node;
         const above=turn(node.a,node.b,s.a)||turn(node.a,node.b,s.b);
         side=above>0?'right':'left';
         if(side==='right')s.prev=node;
         else s.next=node;
         node=node[side];
       }
       if(crosses(s.prev,s)||crosses(s,s.next))return false;
       if(s.prev)s.prev.next=s;
       if(s.next)s.next.prev=s;
       if(parent){parent[side]=s;s.parent=parent}
       else root=s;
       while(s.parent&&s.priority<s.parent.priority)rotate(s);
     }else{
       if(crosses(s.prev,s.next))return false;
       if(s.prev)s.prev.next=s.next;
       if(s.next)s.next.prev=s.prev;
       while(s.left&&s.right)rotate(s.left.priority<s.right.priority?s.left:s.right);
       replace(s,s.left||s.right);
     }
   }
   return true;
 }
 function validateDraft(points){
   const seen=new Set();
   for(const [i,p] of points.entries()){
     if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>90)
       throw new Error(`Điểm ${i+1} phải là cặp số [kinh độ, vĩ độ] trong giới hạn WGS 84.`);
     if(i&&!pointOrder(p,points[i-1]))throw new Error(`Điểm ${i} và ${i+1} trùng nhau. Hãy bỏ một điểm.`);
     if(i&&meters([points[i-1],p])<1)throw new Error('Hai điểm liền kề quá gần. Hãy tách hai điểm.');
     const key=p.join(',');
     if(seen.has(key)&&!(i===points.length-1&&!pointOrder(p,points[0])))
       throw new Error(`Tim tuyến đi qua điểm ${i+1} nhiều lần. Hãy sửa chỗ giao nhau.`);
     seen.add(key);
   }
   if(!simpleLine(points))throw new Error('Tim tuyến tự cắt hoặc chồng lùi. Hãy sửa các đoạn giao nhau hoặc chồng lên nhau.');
 }
 function geoJsonPoints(text){
   if(!text.trim())throw new Error('Hãy dán nội dung GeoJSON.');
   let value;
   try{value=JSON.parse(text)}catch{throw new Error('GeoJSON sai cú pháp JSON.')}
   const collection=value?.type==='FeatureCollection';
   if(collection&&!Array.isArray(value.features))throw new Error('FeatureCollection phải có danh sách features.');
   const features=collection?value.features:value?.type==='Feature'?[value]:[];
   if(features.some(f=>f?.type!=='Feature'||f.properties!=null&&
      (typeof f.properties!=='object'||Array.isArray(f.properties))))
     throw new Error('Feature không hợp lệ. Thuộc tính properties phải là đối tượng hoặc null.');
   const isRoadBoundary=p=>['RoadEdge','RoadSurface'].includes(p?.type)||/^MEP_/.test(p?.layer||'');
   const boundary=f=>isRoadBoundary(f.properties)||isRoadBoundary(f.geometry?.properties);
   const centerlines=features.filter(f=>!boundary(f)&&
     (f.properties?.type==='Centerline'||f.properties?.layer==='TIM_TUYEN_CHINH'));
   const candidates=centerlines.length?centerlines:features.filter(f=>!boundary(f)&&f.geometry?.type==='LineString');
   if(candidates.length>1)throw new Error('Có nhiều tim tuyến phù hợp. Hãy chỉ định đúng một Centerline.');
   const feature=candidates[0],shape=feature?.geometry||(value?.type==='LineString'?value:null);
   if(isRoadBoundary(value?.properties)||(!shape&&features.some(boundary)))
     throw new Error('Không dùng mép đường hoặc mặt đường làm tim tuyến.');
   if(shape?.type!=='LineString')throw new Error('Cần một tim tuyến LineString trong GeoJSON.');
   const wgs84=['EPSG:4326','urn:ogc:def:crs:EPSG::4326','OGC:CRS84','urn:ogc:def:crs:OGC:1.3:CRS84'];
   for(const item of [value,feature,shape]){
     if(item&&Object.hasOwn(item,'crs')&&(item.crs?.type!=='name'||!wgs84.includes(item.crs.properties?.name)))
       throw new Error('Chỉ hỗ trợ WGS 84 (EPSG:4326), theo thứ tự kinh độ, vĩ độ.');
   }
   const points=shape.coordinates;
   if(!Array.isArray(points)||points.length<2||points.length>100000)
     throw new Error('Tim tuyến cần từ 2 đến 100.000 điểm.');
   validateDraft(points);
   return points;
 }
 function pasteGeometry(r,trigger){
   openDialog('Dán GeoJSON',`<form id="align-import" class="stack">
     <label for="align-geojson">Nội dung GeoJSON</label>
     <textarea id="align-geojson" rows="4" spellcheck="false" aria-describedby="align-import-format align-import-error"></textarea>
     <small id="align-import-format" class="muted">Một tim tuyến LineString, có thể nằm trong Feature hoặc FeatureCollection. Tọa độ WGS 84 [kinh độ, vĩ độ].</small>
     <p id="align-import-error" class="bad" role="alert"></p>
     <div id="align-import-map" class="map-shell" hidden>
       <div class="map-buttons">${mapViewButtons()}</div>
     </div>
     <dl role="status"></dl>
     <div class="actions"><button type="button" class="btn" data-align-import="cancel">Hủy</button>
     <button type="submit" class="btn" data-align-import="preview">Xem trước</button>
     <button type="button" class="btn primary" data-align-import="apply" disabled>Dùng cho bản nháp</button></div>
   </form>`,trigger);
   const form=$('#align-import'),input=$('#align-geojson'),host=$('#align-import-map'),alert=$('#align-import-error');
   const status=form.querySelector('[role=status]'),apply=form.querySelector('[data-align-import=apply]');
   let previewMap,previewPoints,unbindPreview;
   function clearPreview(){
     unbindPreview?.();
     if(previewMap)removeGeoMap(previewMap);
     previewMap=previewPoints=unbindPreview=undefined;
     host.querySelector('.map-box')?.remove();
     host.removeAttribute('data-map-expanded');
     const expand=host.querySelector('[data-map=expand]');
     expand.setAttribute('aria-pressed','false');
     expand.textContent='Mở rộng bản đồ';
     host.hidden=true;apply.disabled=true;status.textContent='';
   }
   modal.addEventListener('close',clearPreview,{once:true});
   form.oninput=()=>{clearPreview();alert.textContent='';input.removeAttribute('aria-invalid')};
   form.onsubmit=e=>{
     e.preventDefault();
     if(previewMap)return;
     let points;
     try{points=geoJsonPoints(input.value)}catch(error){
       alert.textContent=error.message;input.setAttribute('aria-invalid','true');input.focus();return;
     }
     host.hidden=false;
     const container=document.createElement('div');
     container.className='map-box';
     container.setAttribute('aria-label','Bản đồ xem trước tim tuyến');
     host.prepend(container);
     try{
       previewMap=new maplibregl.Map({container,locale:geoLocale,center:points[0],style:{version:8,sources:{
         streets:geoRaster('m'),preview:{type:'geojson',data:mapData(points)},
         endpoints:{type:'geojson',data:geoFeatures([points[0],points.at(-1)].map((coordinates,i)=>({
           type:'Feature',properties:{start:i===0},geometry:{type:'Point',coordinates}
         })))}},
         layers:[{id:'preview-base',type:'raster',source:'streets'},
           {id:'preview-halo',type:'line',source:'preview',layout:{'line-join':'round'},paint:{'line-width':4,'line-color':'#fff','line-opacity':.85}},
           {id:'preview-line',type:'line',source:'preview',layout:{'line-join':'round'},paint:{...geoDash,'line-width':2.2,'line-color':'#075985'}},
           {id:'preview-endpoints',type:'circle',source:'endpoints',paint:{
             'circle-radius':['case',['get','start'],6,4],'circle-color':['case',['get','start'],'#075985','#b54312'],
             'circle-stroke-width':1.5,'circle-stroke-color':'#fff'}}]},
         attributionControl:{compact:true},scrollZoom:true,trackResize:false,renderWorldCopies:false,fadeDuration:0});
       previewMap.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
       previewMap.addControl(new maplibregl.ScaleControl({unit:'metric',maxWidth:92}),'bottom-left');
       const fit=()=>fitGeo(previewMap,points,{left:24,right:40,top:54,bottom:30});
       fit();
       unbindPreview=bindMapView(previewMap,fit);
     }catch{
       clearPreview();alert.textContent='Không mở được bản đồ xem trước. Hãy thử lại.';return;
     }
     const map=previewMap;
     map.once('style.load',()=>{
       if(previewMap!==map)return;
       previewPoints=points;apply.disabled=false;
       status.innerHTML=`<div><dt>Số điểm</dt><dd>${points.length.toLocaleString('vi-VN')}</dd></div>
         <div><dt>Chiều dài ước tính</dt><dd>${meters(points).toLocaleString('vi-VN')} m</dd></div>`;
     });
   };
   form.querySelector('[data-align-import=cancel]').onclick=closeDialog;
   apply.onclick=()=>{
     if(!previewPoints||view().page!=='alignment'||chosen().id!==r.id||drafts.get(r.id)?.stage==='submitted')return;
     drafts.set(r.id,{stage:'editing',points:previewPoints});
     clearPreview();closeDialog();render();
     $('[data-align=save]')?.focus({preventScroll:true});
   };
 }
 function segmentPanel(r){
   const data=sets.get(r.id);
   return `<section class="panel"><div class="section-head"><h2>Phân đoạn đã duyệt</h2><span class="pill good">V${data?.version||1}</span></div>
     <table class="alignment-table" aria-label="Phân đoạn đã duyệt"><thead><tr><th scope="col">Đoạn</th><th scope="col">Lý trình (m)</th><th scope="col">Bề rộng</th></tr></thead><tbody>
     ${segmentRows(r).map((v,i)=>`<tr><th scope="row">${i+1}</th><td>${v.from.toLocaleString('vi-VN')} – ${v.to.toLocaleString('vi-VN')}</td><td><b>${prettyWidth(v.width)}</b></td></tr>`).join('')}</tbody></table>
     <div class="pad">${button('segments','Lập bộ phân đoạn')}</div></section>`;
 }
 registerPM(['alignment'],(page,p,id)=>{
   const r=chosen(),d=drafts.get(r.id),points=d?.points||lines[r.id],locked=d?.stage==='submitted';
   const state=locked?'Chờ Giám sát':d?.stage==='checked'?'Đã kiểm tra':d?.stage==='saved'?'Đã lưu nháp':d?'Đang chỉnh sửa':'Đã xác nhận';
   const select=routesFor(p.id).length===1?`<b>${esc(r.name)}</b>`:`<select aria-label="Tuyến cần xem" id="align-route">${routesFor(p.id).map(x=>`<option value="${x.id}" ${x===r?'selected':''}>${p.id!=='all'&&x.id==='KD-MAIN'?'Tuyến chính':x.name}</option>`).join('')}</select>`;
   return `${geoPreviewStyle}<div class="pm-geo stack"><div class="page-head"><div><h1>Tim tuyến & phân đoạn</h1><div class="geo-subtitle">${esc(r.name)}</div></div>${link('map',icon('map')+' Bản đồ',r.projectId)}</div>
   <div class="alignment-editor"><div class="panel pad stack"><div class="between"><h2>Hình học tuyến</h2>${select}</div>
   ${mapBlock(r.projectId,r.id,!d)}
   ${d?`<div class="between"><span class="line"><i class="road-key draft"></i>Bản nháp</span><span class="muted">WGS 84 / GPS</span></div>`:''}
   ${d&&!locked?`<div class="between"><small>Kéo điểm để chỉnh hoặc chạm bản đồ để nối thêm điểm. <span id="align-zoom-hint" ${points.length<=100?'hidden':''}>Phóng to để thấy thêm điểm.</span></small>${button('undo','Bỏ điểm cuối',false,points.length<=2)}</div>`:''}
   </div><aside class="stack geo-side alignment-side"><section class="panel pad stack"><div class="between"><h2>Hồ sơ tim tuyến</h2><span class="pill ${d?'info':'good'}" id="align-state">${state}</span></div>
   <dl class="alignment-overview"><div><dt>Số điểm</dt><dd id="point-count">${points.length}</dd></div>
   <div><dt>${d?'Dài ước tính':'Chiều dài'}</dt><dd id="line-length">${(d?meters(points):lengthOf(r)).toLocaleString('vi-VN')} m</dd></div></dl>
   ${locked?'<p class="muted">Đã trình Giám sát. Tuyến hiện hành tiếp tục được sử dụng trong lúc chờ xác nhận.</p>':`${d?`<div class="draft-actions">${button('save','Lưu nháp',d.stage==='editing')}${button('check','Kiểm tra',d.stage==='saved',d.stage==='editing')}${button('submit','Trình duyệt',d.stage==='checked',d.stage!=='checked')}</div><small id="align-note" role="status">${d.stage==='checked'?'Hình học tim tuyến hợp lệ. Giám sát quyết định xác nhận tuyến.':'Bản nháp chưa thay đổi tuyến đã duyệt.'}</small>`:button('draft',icon('pencil')+' Lập nháp tim tuyến',true)}${button('paste','Dán GeoJSON')}`}
   </section>${segmentPanel(r)}</aside></div></div>`
 });
 function redraw(){
   const r=chosen(),d=drafts.get(r.id),entry=activeMaps[0];
   if(!d||!entry)return;
   const {map,fitDraft}=entry;
   fitDraft(d.points);
   const show=()=>{
     if(activeMaps[0]?.map!==map)return;
     map.getSource('draft')?.setData(mapData(d.points));
     const markers=new Map();
     const changed=()=>{
       d.stage='editing';
       map.getSource('draft').setData(mapData(d.points));
       $('#line-length').textContent=meters(d.points).toLocaleString('vi-VN')+' m';
       $('#point-count').textContent=d.points.length;
       $('#align-state').textContent='Đang chỉnh sửa';
       $('#align-note').textContent='Lưu bản nháp để kiểm tra lại.';
       for(const action of document.querySelectorAll('.draft-actions button'))action.classList.toggle('primary',action.dataset.align==='save');
       $('[data-align=check]').disabled=$('[data-align=submit]').disabled=true;
       $('[data-align=undo]').disabled=d.points.length<=2;
       $('#align-zoom-hint').hidden=d.points.length<=100;
       syncMarkers();
     };
     const put=i=>{
       const el=document.createElement('span');el.className='align-point';el.textContent=i+1;
       const marker=new maplibregl.Marker({element:el,draggable:d.stage!=='submitted'}).setLngLat(d.points[i]).addTo(map);
       marker.on('dragend',()=>{d.points[i]=marker.getLngLat().toArray();changed()});
       markers.set(i,marker);
     };
     function syncMarkers(){
       const visible=new Set(),points=d.points;
       if(points.length<=100)points.forEach((_,i)=>visible.add(i));
       else{
         const {clientWidth:width,clientHeight:height}=map.getContainer();
         const bounds=map.getBounds(),cells=new Set();
         const size=Math.max(24,Math.ceil(width/16),Math.ceil(height/10));
         const west=bounds.getWest(),east=bounds.getEast(),south=bounds.getSouth(),north=bounds.getNorth();
         const add=i=>{
           const xy=points[i];
           if(xy[0]<west||xy[0]>east||xy[1]<south||xy[1]>north)return;
           const {x,y}=map.project(xy);
           if(x<0||x>=width||y<0||y>=height)return;
           const cell=Math.floor(x/size)+16*Math.floor(y/size);
           if(!cells.has(cell)){cells.add(cell);visible.add(i)}
         };
         // Reserve the endpoints' cells before choosing one handle per visible cell.
         add(0);add(points.length-1);
         for(let i=1;i<points.length-1;i++)add(i);
       }
       for(const [i,marker] of markers){
         if(!visible.has(i)){marker.remove();markers.delete(i)}
       }
       for(const i of visible)if(!markers.has(i))put(i);
     }
     syncMarkers();
     map.on('moveend',syncMarkers);
     if(d.stage!=='submitted')map.on('click',e=>{
       if(!e.originalEvent.target.closest('canvas')||activeMaps[0]?.map!==map)return;
       d.points.push(e.lngLat.toArray());changed();
     });
   };
   if(map.getSource('draft'))show();else map.once('style.load',show);
 }
 window.addEventListener('pm-maps-mounted',()=>{if(view().page==='alignment')redraw()});
 document.addEventListener('change',e=>{
   if(e.target.id==='align-route'){const r=routeById(e.target.value);goTo('alignment',view().project.id,r.id)}
 });
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-align]');if(!b||view().page!=='alignment')return;
   const r=chosen(),d=drafts.get(r.id),key=b.dataset.align;
   if(key==='segments'){
     const rows=segmentRows(r),length=lengthOf(r);
     openDialog('Bộ phân đoạn mới',`<form id="align-segments" class="stack"><div><b>${r.name}</b><p class="muted">Tuyến đã duyệt từ 0 đến ${length} m. Bấm dấu cộng để chia một đoạn.</p></div>
       <div class="segment-input muted"><b>Đoạn</b><b>Đến mốc (m)</b><b>Rộng (m)</b></div>
       <div class="segments-body"></div><p class="bad" role="alert"></p><div class="actions"><button type="submit" class="btn primary">Kiểm tra bộ phân đoạn</button></div></form>`,b);
     const form=$('#align-segments'),body=form.querySelector('.segments-body');
     function paint(list){
       body.innerHTML=list.map((v,i)=>`<div class="segment-input"><b>${i+1}</b>
       <input aria-label="Mốc cuối đoạn ${i+1}" name="end" type="number" required min="1" max="${length}" value="${v.to}" ${i===list.length-1?'readonly':''}>
       <input aria-label="Bề rộng đoạn ${i+1}" name="width" type="number" min="0.01" step="0.01" required value="${v.width}">
       <button type="button" class="bare" data-split-section="${i}" aria-label="Chia đoạn ${i+1}" title="Chia đoạn">${icon('plus')}</button>
       <button type="button" class="bare" data-merge-section="${i}" aria-label="Gộp đoạn ${i+1} với đoạn sau" title="Gộp với đoạn sau" ${i===list.length-1?'disabled':''}>${icon('minus')}</button></div>`).join('');
     }
     paint(rows);
     body.onclick=evt=>{
       const ctrl=evt.target.closest('button');if(!ctrl||!form.reportValidity())return;
       const current=[...body.children].map(row=>({to:+row.querySelector('[name=end]').value,width:+row.querySelector('[name=width]').value}));
       const split=ctrl.hasAttribute('data-split-section'),i=Number(ctrl.dataset.splitSection??ctrl.dataset.mergeSection);
       const start=current[i-1]?.to||0,end=current[i].to;
       const alert=form.querySelector('[role=alert]');
       if(current.some((x,n)=>x.to<=(current[n-1]?.to||0)))return alert.textContent='Mốc cuối phải tăng dần và phủ hết tuyến.';
       if(split&&end-start<2)return alert.textContent='Không đủ chiều dài để chia tại mốc mét nguyên.';
       if(split)current.splice(i,0,{to:Math.floor((start+end)/2),width:current[i].width});
       else current.splice(i,1);
       alert.textContent='';paint(current);form.dispatchEvent(new Event('input'));
       body.children[i].querySelector('input').focus();
     };
     form.oninput=()=>{delete form.dataset.checked;form.querySelector('[type=submit]').textContent='Kiểm tra bộ phân đoạn'};
     return;
   }
   if(d?.stage==='submitted')return;
   if(key==='paste')return pasteGeometry(r,b);
   if(key==='draft')drafts.set(r.id,{stage:'editing',points:lines[r.id].map(x=>x.slice())});
   if(key==='undo'&&d.points.length>2){d.points.pop();d.stage='editing'}
   if(key==='save')d.stage='saved';
   if(key==='check'&&d.stage==='saved'){
     try{validateDraft(d.points)}catch(error){
       $('#align-note').textContent=error.message;
       return;
     }
     d.stage='checked';
   }
   if(key==='submit'&&d.stage==='checked')return openDialog('Trình Giám sát',`<div class="stack"><p>${r.name} có ${d.points.length} điểm. Sau khi trình, bản nháp chờ Giám sát xác nhận hoặc trả lại.</p><div class="actions">${button('confirm','Xác nhận trình',true)}</div></div>`,b);
   if(key==='confirm'&&d.stage==='checked'){closeDialog();d.stage='submitted';logPM(r.projectId,r.id,'Trình bản nháp tim tuyến','alignment',r.id,r.name)}
   render()
 });
 document.addEventListener('submit',e=>{
   if(e.target.id!=='align-segments')return;
   e.preventDefault();
   const form=e.target,r=chosen(),data=new FormData(form),ends=data.getAll('end').map(Number);
   const rows=ends.map((to,i)=>({from:ends[i-1]||0,to,width:Number(data.getAll('width')[i])}));
   if(rows.some(x=>x.from>=x.to)||ends.at(-1)!==lengthOf(r)){
     form.querySelector('[role=alert]').textContent='Mốc cuối phải tăng dần và phủ hết tuyến.';return;
   }
   const copy=JSON.stringify(rows);
   if(form.dataset.checked!==copy){
     form.dataset.checked=copy;form.querySelector('[role=alert]').textContent='';
     form.querySelector('[type=submit]').textContent='Công bố cho tuyến đã duyệt';

     return;
   }
   sets.set(r.id,{rows,version:(sets.get(r.id)?.version||1)+1});
   logPM(r.projectId,r.id,'Công bố bộ phân đoạn','alignment',r.id,r.name);
   closeDialog();render();toast('Đã công bố bộ phân đoạn mẫu');
 });
})();
