// Set NODE_PATH to the runtime's node_modules, then run node check-geo09.cjs.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const entry=pathToFileURL(join(__dirname,'index.html')).href;
const alignment='#alignment?project=kenh-dong&id=KD-MAIN';
const coordinates=[[106.6900,10.7669],[106.6950,10.7715],[106.7001,10.7740]];
const line={type:'LineString',coordinates};
const feature={type:'Feature',geometry:line,properties:null};
const withPoints=coordinates=>({...line,coordinates});
const withProperties=properties=>({...feature,properties});
const collection=(...features)=>({type:'FeatureCollection',features});
const crs=name=>({type:'name',properties:{name}});
const crossing=[[106.7,10.76],[106.71,10.77],[106.7,10.77],[106.71,10.76]];
const longPoints=Array.from({length:100000},(_,i)=>[106.5+i*.00001,10.77]);

async function check(page){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{
    if(message.type()==='error'&&/layers\.|sources\.|Invalid LngLat/.test(message.text()))errors.push(message.text());
  });
  const waitMap=()=>page.waitForFunction(()=>activeMaps[0]?.map.getLayer('centerline'));
  const action=key=>page.locator(`[data-align=${key}]`);
  const input=page.getByLabel('Nội dung GeoJSON');
  const preview=page.locator('[data-align-import=preview]');
  const apply=page.locator('[data-align-import=apply]');
  const pasted=page.locator('#align-import-map');
  const draftPoints=()=>page.evaluate(()=>activeMaps[0].map.getStyle().sources.draft.data.geometry.coordinates);
  const paste=async value=>{
    await input.fill(JSON.stringify(value));
    await preview.click();
    await page.waitForFunction(()=>!document.querySelector('[data-align-import=apply]').disabled);
  };
  const waitDraft=number=>page.waitForFunction(n=>document.querySelectorAll('.align-point').length===n,number);
  await page.goto(entry+alignment);
  await waitMap();
  const original=await page.evaluate(()=>lines['KD-MAIN']);
  assert.deepEqual(await page.evaluate(()=>{
    const road=roadGeometry(routeById('KD-MAIN'));
    const items=road.edge.geometry.coordinates;
    const map=activeMaps[0].map;
    const style=map.getStyle();
    const edgeIds=style.layers.filter(layer=>layer.source==='edges').map(layer=>layer.id);
    return {
      widths:road.rows.map(row=>row.width),
      measured:road.rows.map(row=>Math.round(maplibregl.LngLat.convert(row.across[0]).distanceTo(maplibregl.LngLat.convert(row.across[1]))*10)/10),
      edgeCount:style.sources.edges.data.features.length,
      closed:JSON.stringify(items[0])===JSON.stringify(items.at(-1)),
      rounded:items.length>60,edgeIds,
      routeFill:style.layers.some(layer=>layer.type==='fill'),
      dashed:map.getPaintProperty('centerline','line-dasharray')
    };
  }),{widths:[3,4,5],measured:[3,4,5],edgeCount:1,closed:true,rounded:true,edgeIds:['road-border'],routeFill:false,dashed:[4,3]});
  const transition=await page.evaluate(()=>{
    // On a straight line, the first half of the outline follows one side in chainage order.
    const r={id:'test-geo09'};
    lines[r.id]=[[106.7,10.77],[106.71,10.77]];
    try{
      const length=lengthOf(r),m=length/2;
      const road=roadGeometry(r,[{from:0,to:m,width:3},{from:m,to:length,width:5}]);
      return road.edge.geometry.coordinates.filter(([x,y])=>Math.abs(x-106.705)<.00012&&y>10.77)
        .map(([,y])=>+((y-10.77)*110574).toFixed(3));
    }finally{delete lines[r.id]}
  });
  assert.equal(transition.length,13);
  assert.equal(transition[0],1.5);
  assert.equal(transition[6],2);
  assert.equal(transition.at(-1),2.5);
  assert(transition.every((v,i)=>i===0||v>transition[i-1]));
  assert(transition[1]-transition[0]<transition[6]-transition[5]);
  await page.locator('[data-width-section="1"]').click();
  assert.match(await page.locator('.width-label').innerText(),/Đoạn 2\s+–\s+4 m/);
  assert.equal(await page.evaluate(()=>activeMaps[0].map.getZoom()),19.5);
  assert.equal(await page.locator('.maplibregl-ctrl-scale').count(),1);
  await page.locator('[data-map=base]').click();
  assert.equal(await page.evaluate(()=>activeMaps[0].map.getLayoutProperty('sat-bg','visibility')),'visible');
  await page.locator('[data-map=fit]').click();
  assert((await page.evaluate(()=>activeMaps[0].map.getZoom()))<=16);

  await action('paste').click();
  assert(await input.evaluate(el=>el===document.activeElement));
  for(const [text,error] of [
    ['',/Hãy dán/],['{',/sai cú pháp/],['{"type":"Polygon"}',/LineString/],
    [JSON.stringify({...line,crs:crs('EPSG:32648')}),/WGS 84/],
    [JSON.stringify({...collection(feature),crs:crs('EPSG:32648')}),/WGS 84/],
    [JSON.stringify(collection({...feature,crs:null})),/WGS 84/],
    [JSON.stringify(collection({...feature,geometry:{...line,crs:crs('EPSG:32649')}})),/WGS 84/],
    [JSON.stringify({...line,coordinates:[[10,106],[10,107]]}),/Điểm 1/],
    [JSON.stringify({...line,coordinates:[coordinates[0],coordinates[0]]}),/trùng nhau/],
    [JSON.stringify({...line,coordinates:[coordinates[0]]}),/2 đến 100/],
    [JSON.stringify(withPoints(crossing)),/tự cắt hoặc chồng lùi/],
    [JSON.stringify(withPoints([[106.7,10.77],[106.71,10.77],[106.705,10.77]])),/chồng lùi/],
    [JSON.stringify(withPoints([[106.7,10.77],[106.7,10.78],[106.71,10.78],[106.7,10.775]])),/tự cắt/],
    [JSON.stringify(withPoints([[106.7,10.77],[106.7,10.78],[106.71,10.78],[106.71,10.775],[106.7,10.775],[106.7,10.773]])),/chồng lùi/],
    [JSON.stringify(withPoints([...coordinates,coordinates[1]])),/nhiều lần/],
    [JSON.stringify(withProperties({type:'RoadEdge'})),/mép đường/],
    [JSON.stringify(collection(withProperties({type:'RoadSurface'}))),/mặt đường/],
    [JSON.stringify(collection(withProperties({type:'Centerline',layer:'MEP_TRAI'}))),/mép đường/],
    [JSON.stringify(collection(withProperties({type:'RoadEdge',layer:'TIM_TUYEN_CHINH'}))),/mép đường/],
    [JSON.stringify(collection(feature,feature)),/nhiều tim tuyến/],
    [JSON.stringify(collection(withProperties({type:'Centerline'}),withProperties({layer:'TIM_TUYEN_CHINH'}))),/nhiều tim tuyến/]
  ]){
    await input.fill(text);await preview.click();
    assert.match(await page.locator('#align-import-error').innerText(),error);
    assert(await apply.isDisabled());
    assert.equal(await input.getAttribute('aria-invalid'),'true');
  }
  await paste(withPoints([...coordinates,coordinates[0]]));
  await paste(collection(withProperties({type:'RoadEdge'}),feature));
  await paste(line);
  assert(await pasted.locator('canvas').isVisible());
  assert(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const stats=page.locator('#align-import [role=status]');
  assert.deepEqual(await stats.locator('dt').allTextContents(),['Số điểm','Chiều dài ước tính']);
  assert.equal(await stats.locator('dd').first().innerText(),'3');
  assert((await stats.innerText()).includes(' m'));
  assert(!(await stats.innerText()).includes('·'));
  await input.fill(JSON.stringify(feature));
  assert(await pasted.isHidden());
  assert(await apply.isDisabled());
  await paste({
    ...collection(feature,{...withProperties({type:'Centerline'}),crs:crs('EPSG:4326')},withProperties({layer:'MEP_PHAI'})),
    crs:crs('OGC:CRS84')
  });
  await apply.click();
  await waitDraft(3);
  assert.equal(await page.locator('#point-count').innerText(),'3');
  assert.deepEqual(await page.evaluate(()=>activeMaps[0].map.getStyle().sources.draft.data.geometry.coordinates),coordinates);
  assert.deepEqual(await page.evaluate(()=>lines['KD-MAIN']),original);

  await page.locator('[data-geo]').scrollIntoViewIfNeeded();
  const pin=await page.locator('.align-point').nth(1).boundingBox();
  await page.mouse.move(pin.x+pin.width/2,pin.y+pin.height/2);
  await page.mouse.down();await page.mouse.move(pin.x+pin.width/2+26,pin.y+pin.height/2+13,{steps:5});await page.mouse.up();
  const changed=await page.evaluate(()=>activeMaps[0].map.getStyle().sources.draft.data.geometry.coordinates);
  assert.notDeepEqual(changed,coordinates);
  const map=page.locator('[data-geo] canvas');
  await map.click({position:{x:85,y:85}});
  await waitDraft(4);
  await action('undo').click();
  await waitDraft(3);
  await action('paste').click();await input.fill(JSON.stringify(line));await preview.click();
  await page.waitForFunction(()=>!document.querySelector('[data-align-import=apply]').disabled);
  await page.keyboard.press('Escape');
  await page.locator('#dialog').waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>activeMaps[0].map.getStyle().sources.draft.data.geometry.coordinates),changed);
  assert(await action('paste').evaluate(el=>el===document.activeElement));
  await action('save').click();await action('check').click();
  assert.equal(await page.locator('#align-state').innerText(),'Đã kiểm tra');
  await action('paste').click();
  await input.fill(JSON.stringify(withPoints(crossing)));await preview.click();
  assert.match(await page.locator('#align-import-error').innerText(),/tự cắt/);
  assert(await apply.isDisabled());
  await page.locator('[data-align-import=cancel]').click();
  assert.equal(await page.locator('#align-state').innerText(),'Đã kiểm tra');
  assert.deepEqual(await draftPoints(),changed);

  const end=crossing[3],validFour=[...crossing.slice(0,3),[106.702,10.772]];
  const mapPixel=xy=>page.evaluate(point=>{
    const {x,y}=activeMaps[0].map.project(point);
    return [x,y];
  },xy);
  await action('paste').click();await paste(withPoints(validFour));await apply.click();await waitDraft(4);
  await action('save').click();await action('check').click();
  assert.equal(await page.locator('#align-state').innerText(),'Đã kiểm tra');
  await page.locator('[data-geo]').scrollIntoViewIfNeeded();
  const lastHandle=page.locator('.align-point').nth(3);
  await lastHandle.hover();
  const startPin=await lastHandle.boundingBox(),canvas=await map.boundingBox();
  const [x,y]=await mapPixel(end);
  await page.mouse.move(startPin.x+startPin.width/2,startPin.y+startPin.height/2);
  await page.mouse.down();await page.mouse.move(canvas.x+x,canvas.y+y,{steps:8});await page.mouse.up();
  await page.waitForFunction(()=>document.querySelector('[data-align=submit]').disabled,undefined,{timeout:3000});
  await action('save').click();await action('check').click();
  assert.match(await page.locator('#align-note').innerText(),/tự cắt/);
  assert(await action('submit').isDisabled());
  await action('undo').click();
  await waitDraft(3);
  const [drawX,drawY]=await mapPixel(end);
  await map.click({position:{x:drawX,y:drawY}});await waitDraft(4);
  await action('save').click();await action('check').click();
  assert.match(await page.locator('#align-note').innerText(),/tự cắt/);
  assert(await action('submit').isDisabled());
  await action('undo').click();await action('save').click();await action('check').click();
  assert.equal(await page.locator('#align-state').innerText(),'Đã kiểm tra');

  await action('paste').click();
  const longCross=[...longPoints.slice(0,-3),[107.49,10.78],[106.51,10.76]];
  await input.fill(JSON.stringify(withPoints(longCross)));await preview.click();
  assert.match(await page.locator('#align-import-error').innerText(),/tự cắt/);
  await paste(withPoints(longPoints));await apply.click();
  await page.waitForFunction(()=>document.querySelector('#point-count').textContent==='100000'&&document.querySelector('.align-point'));
  assert.deepEqual(await draftPoints(),longPoints);
  assert(await page.locator('#align-zoom-hint').isVisible());
  const handles=await page.locator('.align-point').allTextContents();
  assert(handles.length<=160);
  await page.evaluate(point=>activeMaps[0].map.jumpTo({center:point,zoom:19}),longPoints[50000]);
  const zoomedHandles=await page.locator('.align-point').allTextContents();
  assert(zoomedHandles.length>0&&zoomedHandles.length<=160);
  assert(zoomedHandles.every(i=>Math.abs(Number(i)-50000)<200));
  assert(zoomedHandles.some(i=>!handles.includes(i)));
  await action('save').click();await action('check').click();
  assert.equal(await page.locator('#align-state').innerText(),'Đã kiểm tra');
  await action('paste').click();await paste(line);
  await apply.click();await waitDraft(3);
  assert.equal(await page.locator('#align-state').innerText(),'Đang chỉnh sửa');
  assert(await action('submit').isDisabled());
  assert.deepEqual(await page.evaluate(()=>activeMaps[0].map.getStyle().sources.draft.data.geometry.coordinates),coordinates);
  await action('save').click();await action('check').click();
  await action('submit').click();await action('confirm').click();
  await waitDraft(3);
  assert.equal(await page.locator('#align-state').innerText(),'Chờ Giám sát');
  assert.equal(await action('paste').count(),0);
  await map.click({position:{x:85,y:85}});
  assert.equal(await page.locator('#point-count').innerText(),'3');
  assert.deepEqual(await page.evaluate(()=>lines['KD-MAIN']),original);

  await page.goto(entry+'#map?project=kenh-dong');await waitMap();
  assert((await page.evaluate(()=>activeMaps[0].map.getStyle().sources.edges.data.features.length))>1);
  await page.goto(entry+'#drone?project=kenh-dong&id=BAY-020');await waitMap();
  await page.locator('[data-flight-click=leg]').nth(1).click();
  await page.waitForFunction(()=>activeMaps[0].map.getStyle().sources.roads.data.features.some(f=>f.properties.selectedLeg));
  assert(await page.evaluate(()=>{
    const map=activeMaps[0].map,style=map.getStyle();
    const chosen=style.sources.roads.data.features.filter(f=>f.properties.selectedLeg);
    return chosen.length===1&&style.layers.filter(layer=>layer.source==='roads').length===1&&
      !style.layers.some(layer=>layer.type==='fill')&&map.getZoom()<=16;
  }));
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
      const page=await browser.newPage({viewport,reducedMotion:'reduce'});
      try{
        await check(page);
        console.log(`${viewport.width}×${viewport.height}  Mép tuyến, vệ tinh, chặng, GeoJSON, kéo/vẽ/hủy và khóa nháp đạt.`);
      }finally{await page.close()}
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
