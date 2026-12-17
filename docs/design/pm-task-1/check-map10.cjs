// Make playwright available via NODE_PATH, then run node check-map10.cjs.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const entry=pathToFileURL(join(__dirname,'index.html')).href;
const tile=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==','base64');
const routes=[
  ['map','', '.geo-layout','.geo-map','.geo-side'],
  ['alignment','KD-MAIN','.alignment-editor','.alignment-editor > .panel','.alignment-side'],
  ['overview','','.office-layout','.office-layout > .stack','.office-priorities'],
  ['overview','', '.office-layout','.office-map','.office-layout > :first-child','all'],
  ['projects','', '.office-layout','.office-map','.office-layout > .stack'],
  ['drone','BAY-021','.flight-board','.flight-mapping','[data-flight-inspect]'],
  ['ai','AI-012','.ai-grid','.ai-media','.ai-verdict'],
  ['case','HS-024','.case-workspace','.case-workspace > section','.case-decision']
];
const hash=(screen,id='',project='kenh-dong')=>`#${screen}?project=${project}${id?'&id='+id:''}`;

async function check(page,width){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const tileRequests=url=>/^https:\/\/mt[0-3]\.google\.com\/vt[/?]/.test(url.href);
  await page.route(tileRequests,route=>route.fulfill({contentType:'image/png',body:tile}));
  await page.goto(entry+hash('map'),{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{
    // Capture the GeoJSON dialog map through the same public method both map constructors call.
    const original=maplibregl.Map.prototype.addControl;
    window.map10=new WeakMap();
    maplibregl.Map.prototype.addControl=function(...args){
      window.map10.set(this.getContainer(),this);
      return original.apply(this,args);
    };
    if(activeMaps[0]){
      const map=activeMaps[0].map;
      window.map10.set(map.getContainer(),map);
    }
  });
  const open=async (screen,id='',project='kenh-dong')=>{
    const target=hash(screen,id,project);
    await page.evaluate(target=>{location.hash=target},target);
    await page.waitForFunction(target=>location.hash===target&&document.querySelector('#main').dataset.page===target.slice(1).split('?')[0],target);
  };
  const ready=async (selector,layer='centerline')=>{
    const box=page.locator(selector);
    await box.locator('canvas').waitFor();
    await page.waitForFunction(({selector,layer})=>window.map10.get(document.querySelector(selector))?.getLayer(layer),{selector,layer});
    return box;
  };
  const state=box=>box.evaluate(el=>{
    const map=window.map10.get(el);
    return {center:map.getCenter().toArray(),zoom:map.getZoom(),
      satellite:map.getLayer('sat-bg')&&map.getLayoutProperty('sat-bg','visibility'),
      density:map.getLayer('density')&&map.getLayoutProperty('density','visibility')};
  });
  const toolbar=box=>box.locator('..').locator('.map-buttons');
  const boxSize=box=>box.evaluate(el=>[el.clientWidth,el.clientHeight]);
  const noOverflow=async ()=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),page.url());
  };
  const tracks=grid=>page.locator(grid).evaluate(el=>getComputedStyle(el).gridTemplateColumns);
  const settle=(box,grid)=>box.evaluate(async (el,grid)=>{
    await new Promise(requestAnimationFrame);
    const animations=[...el.getAnimations(),...(el.closest(grid)?.getAnimations()||[])];
    await Promise.allSettled(animations.map(animation=>animation.finished));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const canvas=el.querySelector('canvas');
    return [Math.round(parseFloat(canvas.style.width)),Math.round(parseFloat(canvas.style.height))];
  },grid||'.map-shell');
  const zoomWheel=async (box,mapSelector,delta,scrollSelector='')=>{
    await box.scrollIntoViewIfNeeded();
    const rect=await box.boundingBox();
    const x=rect.x+rect.width*.55,y=rect.y+rect.height*.5;
    const readScroll=()=>page.evaluate(selector=>(selector?document.querySelector(selector):document.scrollingElement).scrollTop,scrollSelector);
    const scroll=await readScroll();
    const before=(await state(box)).zoom;
    await page.mouse.move(x,y);
    await page.mouse.wheel(0,delta);
    await page.waitForFunction(({mapSelector,before,delta})=>{
      const map=window.map10.get(document.querySelector(mapSelector));
      return map&&!map.isMoving()&&(map.getZoom()-before)*Math.sign(-delta)>.05;
    },{mapSelector,before,delta});
    assert.equal(await readScroll(),scroll,'wheel over the map also scrolled');
  };
  const toggle=async (box,expanded,grid)=>{
    const button=toolbar(box).locator('[data-map=expand]');
    assert.equal(await button.textContent(),expanded?'Mở rộng bản đồ':'Thu gọn bản đồ');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),String(expanded));
    assert.equal(await button.textContent(),expanded?'Thu gọn bản đồ':'Mở rộng bản đồ');
    assert.deepEqual(await settle(box,grid),await boxSize(box),'canvas resized to its container');
    await noOverflow();
  };
  for(const [screen,id,grid,mapPanel,otherPanel,project] of routes){
    await open(screen,id,project);
    const aiToggle=page.locator('[data-ai-map]');
    const aiCompactTracks=screen==='ai'?await tracks(grid):null;
    if(screen==='ai')await aiToggle.click();
    if(screen==='case')await page.selectOption('#verify-route','KD-MAIN');
    const selector='#main [data-geo]',box=await ready(selector);
    const compact=await boxSize(box);
    const sibling=page.locator(otherPanel);
    assert(await sibling.isVisible());
    await sibling.evaluate(el=>{window.map10Neighbor=el});
    const sidebar=await page.locator('#sidebar').evaluate(el=>el.clientWidth);
    if(screen==='map'){
      await toolbar(box).locator('[data-map=base]').click();
      await toolbar(box).locator('[data-map=density]').click();
      await page.locator('#density-range [name=from]').fill('2026-12-04');
      const {satellite,density}=await state(box);
      assert.equal(satellite,'visible');
      assert.equal(density,'visible');
      assert.equal(await box.evaluate(el=>getComputedStyle(el).transitionDuration),width===390?'0s':'0.18s');
    }
    const routeChoice=screen==='case'?await page.inputValue('#verify-route'):null;
    await zoomWheel(box,selector,-360);
    const zoomed=await state(box);
    await toggle(box,true,grid);
    const expanded=await boxSize(box);
    assert(expanded[1]>compact[1],`${page.url()} did not grow vertically`);
    assert.deepEqual(await state(box),zoomed,'expansion changed the camera or layers');
    assert(await sibling.evaluate(el=>el===window.map10Neighbor),'neighboring panel was replaced');
    assert(await sibling.isVisible());
    if(width===1280){
      const panel=await page.locator(mapPanel).boundingBox(),neighbor=await sibling.boundingBox();
      const fraction=panel.width/(panel.width+neighbor.width);
      assert(fraction>=.67&&fraction<=.72,`${page.url()} allocated ${fraction} to the map panel`);
      assert.equal(await page.locator('#sidebar').evaluate(el=>el.clientWidth),sidebar);
    }else{
      assert.equal(expanded[0],compact[0],`${page.url()} changed the mobile map width`);
      assert.equal(await page.locator(grid).evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
    }
    if(screen==='map'){
      assert.equal(await page.inputValue('#density-range [name=from]'),'2026-12-04');
      if(width===1280){
        await page.setViewportSize({width:390,height:844});
        assert.deepEqual(await settle(box),await boxSize(box));
        await noOverflow();
        assert.deepEqual(await state(box),zoomed);
        assert.equal(await toolbar(box).locator('[data-map=expand]').getAttribute('aria-pressed'),'true');
        await page.setViewportSize({width,height:800});
        assert.deepEqual(await settle(box),await boxSize(box));
        assert.deepEqual(await state(box),zoomed);
      }
    }
    if(routeChoice)assert.equal(await page.inputValue('#verify-route'),routeChoice);
    await zoomWheel(box,selector,360);
    const zoomedOut=await state(box);
    await toggle(box,false,grid);
    assert.deepEqual(await boxSize(box),compact);
    assert.deepEqual(await state(box),zoomedOut,'collapse changed the camera or layers');
    if(screen==='map'){
      await zoomWheel(box,selector,-640);
      const near=(await state(box)).zoom;
      await toolbar(box).locator('[data-map=fit]').click();
      const fit=(await state(box)).zoom;
      assert(fit<near&&fit<=16);
      await page.evaluate(()=>window.scrollTo(0,0));
      const head=await page.locator('#main h1').boundingBox();
      await page.mouse.move(head.x+10,head.y+10);
      await page.mouse.wheel(0,500);
      await page.waitForFunction(()=>document.scrollingElement.scrollTop>0);
      assert.equal((await state(box)).zoom,fit,'scrolling outside the map also zoomed');
      await box.evaluate(el=>{
        window.map10Removed=false;
        window.map10.get(el).once('remove',()=>{window.map10Removed=true});
      });
      await open('defects');
      await page.waitForFunction(()=>window.map10Removed&&activeMaps.length===0);
    }
    if((screen==='overview'||screen==='ai')&&width===1280){
      const intermediate=await box.evaluate(async (el,grid)=>{
        const layout=el.closest(grid),button=el.parentElement.querySelector('[data-map=expand]');
        const before=el.clientWidth;
        button.click();
        getComputedStyle(layout).gridTemplateColumns;
        const motion=layout.getAnimations().find(animation=>animation.transitionProperty==='grid-template-columns');
        if(!motion)return {before};
        motion.pause();
        motion.currentTime=motion.effect.getTiming().duration/2;
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const middle=el.clientWidth,canvas=Math.round(parseFloat(el.querySelector('canvas').style.width));
        const fits=document.documentElement.scrollWidth<=innerWidth;
        motion.play();
        return {before,middle,canvas,fits};
      },grid);
      assert(intermediate.middle>intermediate.before&&intermediate.middle<expanded[0],
        `map width must interpolate through a middle value: ${JSON.stringify(intermediate)}`);
      assert.equal(intermediate.canvas,intermediate.middle,'observer resized the canvas mid-transition');
      assert(intermediate.fits,'grid overflowed during expansion');
      assert.deepEqual(await settle(box,grid),expanded);
      await page.emulateMedia({reducedMotion:'reduce'});
      await toggle(box,false,grid);
      assert.equal(await page.locator(grid).evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
      assert.deepEqual(await boxSize(box),compact);
      await page.emulateMedia({reducedMotion:'no-preference'});
    }
    if(screen==='ai'){
      await toggle(box,true,grid);
      const expandButton=toolbar(box).locator('[data-map=expand]');
      if(width===1280){
        await page.locator('#ai-map').evaluate(el=>window.scrollTo(0,el.getBoundingClientRect().top+scrollY-120));
        const position=await sibling.evaluate(el=>({
          mode:getComputedStyle(el).position,top:el.getBoundingClientRect().top,
          bottom:el.getBoundingClientRect().bottom,header:document.querySelector('#header').getBoundingClientRect().bottom,
          viewport:innerHeight
        }));
        assert.equal(position.mode,'sticky');
        assert.equal(position.top,position.header+14,'AI decision card sat below the header after scrolling');
        assert(position.bottom<=position.viewport,'AI decision card fit in the viewport');
        await page.setViewportSize({width,height:420});
        await page.waitForFunction(()=>getComputedStyle(document.querySelector('.ai-verdict')).position!=='sticky');
        await page.setViewportSize({width,height:800});
        assert.deepEqual(await settle(box,grid),expanded);
      }
      const expandedTracks=await tracks(grid);
      await aiToggle.click();
      await page.locator('#ai-map').waitFor({state:'hidden'});
      await page.waitForFunction(({grid,aiCompactTracks})=>
        getComputedStyle(document.querySelector(grid)).gridTemplateColumns===aiCompactTracks,{grid,aiCompactTracks});
      assert.equal(await sibling.evaluate(el=>getComputedStyle(el).position),'static');
      await noOverflow();
      await aiToggle.click();
      assert.equal(await expandButton.getAttribute('aria-pressed'),'true');
      assert.deepEqual(await settle(box,grid),expanded,'reopening the map restored its expanded canvas');
      assert.equal(await tracks(grid),expandedTracks);
      await expandButton.evaluate(async button=>{
        for(let i=0;i<4;i++){
          button.click();
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          if(document.documentElement.scrollWidth>innerWidth)throw new Error('AI grid overflowed during fast toggling');
        }
      });
      assert.equal(await expandButton.getAttribute('aria-pressed'),'true');
      assert.deepEqual(await settle(box,grid),expanded,'rapid toggles settled at the expanded size');
      assert.equal(await tracks(grid),expandedTracks);
      await toggle(box,false,grid);
      assert.deepEqual(await boxSize(box),compact);
      assert.equal(await tracks(grid),aiCompactTracks);
    }
    console.log(`${width} ${screen}/${project||'kenh-dong'} ${compact.join('×')} → ${expanded.join('×')}`);
  }

  await open('alignment','KD-MAIN');
  await ready('#main [data-geo]');
  await page.locator('[data-align=paste]').click();
  const json=JSON.stringify({type:'LineString',coordinates:[[106.69,10.7669],[106.70,10.774]]});
  await page.locator('#align-geojson').fill(json);
  await page.locator('[data-align-import=preview]').click();
  const previewSelector='#align-import-map .map-box';
  const preview=await ready(previewSelector,'preview-line');
  const compact=await boxSize(preview);
  await zoomWheel(preview,previewSelector,-360,'#dialog');
  const zoomed=await state(preview);
  await toggle(preview,true);
  const expanded=await boxSize(preview);
  assert(expanded[1]>compact[1]);
  assert.deepEqual(await state(preview),zoomed);
  assert.equal(await page.inputValue('#align-geojson'),json);
  assert(await page.locator('[data-align-import=apply]').isEnabled());
  assert(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await zoomWheel(preview,previewSelector,360,'#dialog');
  await toggle(preview,false);
  assert.deepEqual(await boxSize(preview),compact);
  await preview.evaluate(el=>{
    window.map10ImportRemoved=false;
    window.map10.get(el).once('remove',()=>{window.map10ImportRemoved=true});
  });
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.map10ImportRemoved&&!document.querySelector('#dialog').open);
  assert.equal(await page.locator('[data-align=paste]').evaluate(el=>document.activeElement===el),true);
  assert.deepEqual(errors,[]);
  console.log(`${width} GeoJSON ${compact.join('×')} → ${expanded.join('×')}`);
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    for(const [width,height] of [[1280,800],[390,844]]){
      const page=await browser.newPage({viewport:{width,height},reducedMotion:width===390?'reduce':'no-preference'});
      page.setDefaultTimeout(12000);
      try{await check(page,width)}finally{await page.close()}
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
