// Chạy từ thư mục này với Playwright và Chrome có sẵn trên máy.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});page.setDefaultTimeout(4500);
await page.goto(pathToFileURL(process.argv[2]?path.resolve(process.argv[2]):path.join(__dirname,'index.html')).href+'#overview?project=all');
const go=async(k,p='all',id='')=>{await page.evaluate(([k,p,id])=>{location.hash=url(k,p,id)},[k,p,id]);await page.waitForTimeout(120)};
const click=async sel=>page.locator(sel).first().click();
const kd='kenh-dong';
const guard=await page.evaluate(()=>{
 const w46={id:'C7',etag:'"case-v1"',reportIds:['R17','R18'],defectIds:['A','B']};
 const w10={caseId:'C7',version:'verification-v1',ready:true,reports:['R17','R18'].map(reportId=>({
   reportId,ready:true,points:[{pointId:reportId+'p',ready:true,defectIds:['A','A']}]
 }))};
 const propose=(first,source,last)=>publicationScope(first,source,last,'R17');
 return [propose(w46,w10,w46),propose(w46,w10,{...w46,etag:'"case-v2"'}),
   propose(w46,{...w10,reports:w10.reports.slice(0,1)},w46),
   propose(w46,{...w10,reports:[{...w10.reports[0],points:[]},w10.reports[1]]},w46)];
});
assert.deepEqual(guard,[{defectIds:['A'],etag:'"case-v1"',verification:'verification-v1'},null,null,null]);
// Chỉ khởi tạo bản đồ cho màn cuối khi nhiều lần đổi trang nối tiếp nhau.
const mounts=await page.evaluate(async()=>{
 let count=0;
 const track=()=>count++;
 window.addEventListener('pm-maps-mounted',track);
 for(const key of ['map','overview','alignment','policy']){
   history.replaceState(null,'',url(key,'kenh-dong'));render();
 }
 await Promise.resolve();
 window.removeEventListener('pm-maps-mounted',track);
 return count;
});
assert.equal(mounts,0);
for(const width of [390,1280]){
 await page.setViewportSize({width,height:width===390?844:800});
 const out=async()=>{await page.mouse.click(5,7);await page.waitForSelector('dialog',{state:'hidden'})};
 const cleanText=async()=>assert.doesNotMatch(await page.locator('body').innerText(),/[·•�]|[a-zA-Z]\?[a-zA-Z]|\?\?|\b(?:[A-Z]+_)+(?:[A-Z]+)\b|DEMO-(?:PATCH|CRACK)|\b(?:POTHOLE|NORMAL|Crew)\b/,page.url());
 for(const [project,id] of [[kd,''],[kd,'edit'],[kd,'v1'],['ben-vam','']]){
   await go('policy',project,id);await cleanText();
   for(const label of ['Nứt da cá','Nứt dọc','Nứt xiên','Ổ gà','Miếng vá','Nứt ngang'])assert((await page.innerText('main')).includes(label));
 }
 await go('overview');
 await click('#toggle');
 if(width===390){
   assert(await page.isVisible('#sidebar'));
   await click('#nav [data-group="3"]');
   assert(await page.isVisible('#nav a[href^="#acceptance?"]'));
   await page.keyboard.press('Escape');
   const sidebar=page.locator('#sidebar');
   assert(await sidebar.evaluate(el=>el.inert&&getComputedStyle(el).pointerEvents==='none'));
   await sidebar.waitFor({state:'hidden'});
 }else{
   await click('#nav [data-group="3"]');
   assert(await page.isVisible('#flyout a[href^="#acceptance?"]'));
   await page.keyboard.press('Escape');
   assert(await page.isHidden('#flyout'));
   await click('#toggle');
 }
 await click('#picker');
 await page.fill('#project-query','da-101');
 await page.keyboard.press('ArrowDown');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>view().project.id==='kenh-dong');
 assert.equal(await page.innerText('#picker small'),'DA-101');
 await go('overview');
 assert.equal(await page.locator('[data-project-overview]').count(),10);
 assert.equal(await page.locator('.kpis').count(),0);
 await page.keyboard.press('Control+k');
 for(const [code,destination] of [['gs022','packages'],['ai012','ai']]){
   await page.fill('#command-search',code);
   assert(await page.locator('#command-rows a[href^="#'+destination+'?"]').count()>0,code);
 }
 await page.fill('#command-search','cv031');
 assert.equal(await page.locator('#command-rows a').count(),1);
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>view().project.id==='kenh-dong'&&view().id==='CV-031');
 await go('crew','ben-vam');
 await click('#find');await page.fill('#command-search','CV-031');
 assert.equal(await page.locator('#command-rows a').count(),0);
 await page.keyboard.press('Escape');
 assert(await page.isHidden('#dialog'));
 await page.keyboard.press('Control+k');
 await page.keyboard.press('Escape');
 // Khóa tuyến hai chiều và lượt chuyển duy nhất cho đội chưa nhận.
 await go('crew',kd);
 assert.match(await page.locator('main a[href*="id=CV-"]').first().getAttribute('href'),/CV-031/);
 for(const id of ['CV-031','CV-032','CV-033']){
   await go('crew',kd,id);
   if(id==='CV-033'){
     assert.equal(await page.locator('[data-crew-do=transfer]').count(),0);
     continue;
   }
   await click('[data-crew-do=transfer]');
   assert.match(await page.innerText('dialog'),/1\/1/);
   await click('[data-crew-form=transfer] button[type=submit]');
   assert.equal(await page.locator('[data-crew-do=transfer]').count(),0);
   assert.equal(await page.evaluate(id=>crewPreview.tasks.find(t=>t.id===id).transfers,id),1);
 }
 await go('packages',kd,'GS-023');
 assert.equal(await page.locator('[data-repair-cmd=dispatch]').count(),0);
 assert.match(await page.innerText('main'),/CV-032/);
 await page.reload();
 await click('[data-repair-cmd=dispatch]');
 await page.selectOption('[data-repair-form=dispatch] select[name=crew]',{index:1});
 await click('[data-repair-form=dispatch] button[type=submit]');
 await go('crew',kd,'new');
 await page.selectOption('select[name=routeId]','KD-2');
 assert(await page.isDisabled('[data-crew-form=create] button[type=submit]'));
 assert.match(await page.innerText('main'),/CV-GS-023/);
 await page.reload();
 await go('case',kd,'HS-021');
 await click('[data-picture]');
 await page.keyboard.press('ArrowRight');
 assert(await page.isVisible('[data-photo-step=retry]'));
 await click('[data-photo-step=retry]');
 await page.keyboard.press('ArrowRight');
 assert(await page.isDisabled('[data-photo-step="1"]'));
 await page.keyboard.press('Escape');
 await go('publication',kd,'R19');
 assert.match(await page.innerText('main'),/Chờ nghiệm thu/);
 assert.equal(await page.locator('[data-repair-cmd=publish]').count(),0);
 await page.evaluate(()=>{
   window.sampleCommands=[];
   window.addEventListener('pm-publication-sample',e=>window.sampleCommands.push(e.detail));
 });
 await go('publication',kd,'R17');
 await click('[data-repair-cmd=publish]');
 await page.evaluate(()=>{
   window.originalScope=window.publicationScope;
   window.publicationScope=(...args)=>({...window.originalScope(...args),verification:'verification-v2'});
 });
 await click('[data-repair-form=publish] button[type=submit]');
 await page.evaluate(()=>window.publicationScope=window.originalScope);
 assert.equal(await page.locator('[data-repair-cmd=publish]').count(),1);
 assert.equal(await page.evaluate(()=>sampleCommands.length),0);
 for(const ref of ['R17','R18']){
   await go('publication',kd,ref);
   await click('[data-repair-cmd=publish]');
   await click('[data-repair-form=publish] button[type=submit]');
   assert.match(await page.innerText('main'),/Đã công bố/);
   assert.equal(await page.locator('[data-repair-cmd=publish]').count(),0);
 }
 await go('publication',kd,'R19');
 await click('[data-repair-cmd=sample-final]');
 assert.equal(await page.evaluate(()=>sampleCommands.length),2);
 await click('[data-repair-cmd=publish]');
 await click('[data-repair-form=publish] button[type=submit]');
 const commands=await page.evaluate(()=>sampleCommands);
 assert.equal(new Set(commands.map(c=>c.idempotencyKey)).size,3);
 assert.deepEqual(commands.map(c=>[c.body.reportIds,c.body.defectIds,c.body.evidenceIds,c.body.repairProgressStatus,c.ifMatch]),
   ['R17','R18','R19'].map((id,i)=>[[id],[i===2?'B':'A'],[],'ACCEPTED','"case-'+(i+1)+'"']));
 await go('publication',kd,'R18');
 assert.equal(await page.locator('[data-repair-cmd=publish]').count(),0);
 await go('publication',kd,'R17');
 assert.equal(await page.locator('[data-repair-cmd=publish]').count(),0);
 await go('publication',kd,'PA-043');
 assert.equal(await page.locator('[data-repair-cmd=publish]').count(),0);
 await go('ai','da-103','AI-104');
 assert.equal(await page.locator('.ai-verdict form,.ai-stage video,.ai-box:visible').count(),0);
 assert(await page.locator('[data-ai-map]').isDisabled());
 await go('case',kd,'HS-024');
 assert.equal(await page.locator('[data-source=R24]').count(),0);
 assert.equal(await page.inputValue('#verify-route'),'');
 await page.selectOption('#verify-route','KD-NE');
 await click('[data-verify-crew]');
 await page.waitForSelector('[data-crew-form=create]');
 assert.equal(await page.inputValue('select[name=routeId]'),'KD-NE');
 await click('[data-crew-form=create] button[type=submit]');
 await page.waitForFunction(()=>view().id.startsWith('CV-N'));
 assert.deepEqual(await page.evaluate(()=>crewPreview.tasks[0].verificationTargets),[{caseId:'HS-024',reportId:'R24',pointId:'P-096'}]);
 await click('[data-crew-do=assign]');
 await click('[data-crew-form=assign] button[type=submit]');
 await go('case',kd,'HS-024');
 await click('[data-verify-result]');
 await click('[data-source=R24]');
 assert.equal(await page.inputValue('#source-type'),'create');
 await page.reload();
 await go('case',kd,'HS-024');
 await page.selectOption('#verify-route','KD-MAIN');
 await click('[data-verify-drone]');
 await page.selectOption('select[name=operator]','0');
 await click('[data-flight-form=create] button[type=submit]');
 await page.waitForFunction(()=>view().id==='BAY-022');
 assert.equal(await page.evaluate(()=>pmFlights[0].verificationTargets[0].reportId),'R24');
 await go('case',kd,'HS-024');
 assert.equal(await page.locator('[data-source=R24]').count(),0);
 await click('[data-verify-result]');
 await click('[data-source="R24"]');
 const target=page.locator('#target-group select');
 assert.deepEqual(await target.locator('option').evaluateAll(os=>os.map(o=>o.value)),['','DF-015','DF-023']);
 assert.equal(await target.evaluate(el=>el.validity.valueMissing),true);
 await page.selectOption('#source-type','create');
 assert(await target.isDisabled());
 await page.selectOption('#source-type','link');
 assert(await target.isEnabled());
 await page.keyboard.press('Escape');
 // STT chiếm một cột thực, kể cả khi bảng được xếp lại trên điện thoại.
 for(const screen of ['crew','packages','acceptance','publication']){
   await go(screen);
   const table=page.locator('main table.crew-task-table,main table.repair-table');
   assert.equal((await table.locator('thead tr > th:first-child').textContent()).trim(),'STT',screen);
   const aligned=await table.evaluate(el=>{
     const center=node=>{const r=node.getBoundingClientRect();return r.x+r.width/2};
     const heading=el.tHead.rows[0].cells[0],row=el.tBodies[0].rows[0];
     const bounds=el.getBoundingClientRect();
     return heading.offsetWidth>0 && heading.offsetWidth<=64 &&
       Math.abs(center(heading)-center(row.querySelector('.pm-stt')))<=2 &&
       [...row.cells].every(cell=>cell.getBoundingClientRect().right<=bounds.right+1);
   });
   assert(aligned,screen+' cần căn đúng cột STT và giữ các ô trong bảng');
   const rows=await table.locator('tbody tr').evaluateAll(list=>list.map(row=>{
     const [serial,record]=row.cells;
     return [serial.textContent.trim(),serial.getBoundingClientRect().width>0,
       !!record?.textContent.trim(),!!serial.querySelector('a,button')];
   }));
   assert(rows.length>1,screen);
   rows.forEach((row,i)=>assert.deepEqual(row,[String(i+1).padStart(2,'0'),true,true,false],screen));
 }
 for(const scope of ['all',kd]){
   await go('personnel',scope);
   assert.equal(await page.locator('[data-member-add],#member-form').count(),0);
   assert.equal(await page.locator('#staff-role option').count(),3);
   assert.doesNotMatch(await page.innerText('#staff-list'),/PM-01|Quản lý dự án|Giám sát/);
   assert.match(await page.textContent('#staff-list'),/Trạng thái/);
   const staff=page.locator('#staff-list summary');
   assert(await staff.count()>1);
   assert.equal(await staff.locator(':is(strong,b,.mono) .pm-stt').count(),0);
   assert.equal(await staff.locator('.pm-stt:visible').count(),await staff.count());
 }
 const binh=page.locator('details:has-text("Trần Bình")');
 if(!await binh.evaluate(el=>el.open))await binh.locator('summary').click();
 assert.match(await page.innerText('details:has-text("Trần Bình")'),/Trang 1/);
 await cleanText();
 await click('details:has-text("Trần Bình") a[href*="CV-GS-022"]');
 await page.waitForFunction(()=>view().id==='CV-GS-022');
 await go('fasttrack',kd);
 assert.equal(await page.locator('#nav .group-toggle[aria-expanded=true]').count(),1);
 assert.match(await page.getAttribute('#nav [aria-current=page]','href'),/^#results/);
 await click('main a[href*="KQ-041"]');
 await page.waitForFunction(()=>view().id==='KQ-041');
 await click('main a[href^="#fasttrack"]');await page.waitForFunction(()=>view().page==='fasttrack'&&!view().id);
 await click('main a[href^="#results"]');await page.waitForFunction(()=>view().page==='results');
 await cleanText();
 await go('crew');
 const offset=await page.evaluate(()=>{scrollTo(0,120);return scrollY});
 const pickerBox=await page.locator('#picker').boundingBox();
 await page.mouse.click(pickerBox.x+pickerBox.width/2,pickerBox.y+pickerBox.height/2);
 await page.waitForSelector('#project-query');
 await page.mouse.move(width-15,740);
 await page.mouse.wheel(0,480);
 await page.waitForTimeout(200);
 assert.equal(await page.evaluate(()=>scrollY),offset,'Trang nền phải đứng yên khi chọn dự án');
 const top=await page.locator('#project-query').evaluate(el=>el.getBoundingClientRect().top);
 await page.keyboard.press('ArrowUp');
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.scope),'da-110');
 assert(Math.abs(await page.locator('#project-query').evaluate(el=>el.getBoundingClientRect().top)-top)<1);
 await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>scrollY),offset);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'picker');
 await page.mouse.wheel(0,480);
 await page.waitForTimeout(200);
 assert(await page.evaluate(()=>scrollY)>offset,'Đóng bộ chọn phải cuộn lại được');
 for(const screen of ['crew','projects','map','audit','calendar','overview']){
   await go(screen);
   const inner=await page.locator('main *').evaluateAll(nodes=>nodes.filter(el=>el.clientHeight&&el.scrollHeight>el.clientHeight+1&&['auto','scroll'].includes(getComputedStyle(el).overflowY)).map(el=>el.className));
   assert.deepEqual(inner,[],screen+' có danh sách cuộn lồng');
 }
 await go('projects');assert.equal(await page.locator('main .list-find').count(),0);
 await click('#find');await click('#command-search');assert(await page.isVisible('dialog'));await out();
 assert.equal(await page.evaluate(()=>document.activeElement.id),'find');
 await click('#find');await page.keyboard.press('Escape');assert(!await page.isVisible('dialog'));
 await go('crew');await click('[data-pick-crew]');await page.keyboard.press('Escape');await click('#picker');assert(await page.isVisible('[data-scope=all]'));await click('[data-scope=kenh-dong]');await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>view().id),'');
 for(const [screen,selector,after] of [['crew','[data-pick-crew]'],['drone','[data-flight-click=choose]'],['overview','[data-quick]','.quick-actions']]){
   await go(screen);await click(selector);assert(await page.isVisible('#project-query'),screen);
   assert.equal(await page.locator('[data-scope]').count(),10);assert(!await page.isVisible('dialog'));
   await page.fill('#project-query','kenh dong');await page.keyboard.press('Enter');
   await page.waitForFunction(()=>view().project.id==='kenh-dong');
   if(after){await page.waitForSelector(after);await out()}
   else assert.equal(await page.evaluate(()=>view().id),'new');
 }
 await go('ai');await page.keyboard.press('ArrowRight');await page.waitForTimeout(250);
 assert.match(page.url(),/AI-013/);assert(await page.evaluate(()=>Array.from(document.querySelectorAll('[data-move]')).every(b=>b.scrollWidth<=b.clientWidth+1&&b.offsetHeight<=44)));
 await page.keyboard.press('ArrowLeft');assert.match(page.url(),/AI-012/);
 await go('alignment',kd,'KD-MAIN');await click('[data-align=segments]');await out();assert.equal(await page.locator('.width-track').count(),3);
 const sizes=await page.locator('.width-track i').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().width));assert(Math.abs(sizes[1]/sizes[0]-4/3)<.01);
 await click('[data-align=draft]');await click('[data-align=save]');await click('[data-align=check]');await click('[data-align=submit]');await out();
 assert.equal(await page.innerText('#align-state'),'Đã kiểm tra');
 assert(await page.evaluate(()=>new Set([...document.querySelectorAll('.draft-actions button')].map(b=>b.offsetTop)).size===1));
 console.log(width,'ok',sizes);await page.reload();
}
assert.deepEqual(errors,[]);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
