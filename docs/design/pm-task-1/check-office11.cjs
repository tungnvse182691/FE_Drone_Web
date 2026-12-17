// Run with Playwright on NODE_PATH and Chrome installed.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const entry=pathToFileURL(join(__dirname,'index.html')).href;
const east='kenh-dong';

async function verify(page){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(6000);
  await page.route(/^https?:/,route=>route.abort());

  const open=async(key,project='all',id='')=>{
    await page.goto(entry+'#'+key+'?project='+project+(id?'&id='+id:''));
    await page.waitForFunction(([key,project])=>renderedPage===key&&renderedProject===project,[key,project]);
    await page.locator('#main[data-page="'+key+'"] h1').waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' has horizontal overflow');
  };
  const sequence=async(selector,minimum=1)=>{
    const items=await page.locator(selector+' .pm-stt:visible').evaluateAll(nodes=>nodes.map(node=>{
      const grid=node.parentElement;
      const number=node.getBoundingClientRect();
      const next=node.nextElementSibling?.getBoundingClientRect();
      const isLeadingCell=grid.firstElementChild===node&&getComputedStyle(grid).display.includes('grid')&&
        (!next||number.right<=next.left+1);
      const office=node.closest('.pm-office');
      const heading=office&&node.closest('section').querySelector('.office-stt-heading');
      const aligned=!office||!!heading&&Math.abs(heading.getBoundingClientRect().left-number.left)<1;
      return [node.textContent,node.getAttribute('aria-label'),isLeadingCell,aligned];
    }));
    assert(items.length>=minimum,selector+' contains too few numbered rows');
    assert.deepEqual(items,items.map((_,i)=>[String(i+1).padStart(2,'0'),'Số thứ tự '+(i+1),true,true]),
      selector+' must keep each number in a separate leading grid cell');
    return items.length;
  };
  const localSearch=async(section,rows,query)=>{
    const list=page.locator(section);
    const search=list.getByRole('searchbox');
    assert(await search.isVisible(),section+' search is missing');
    const count=await sequence(rows,5);
    await search.fill(query);
    assert((await sequence(rows))<count,rows+' search did not narrow the results');
    await search.fill('zz-no-matching-record-zz');
    assert.equal(await page.locator(rows+' .pm-stt:visible').count(),0);
    assert(await list.getByText('Không có kết quả phù hợp.').isVisible());
    await search.fill('');
    assert.equal(await sequence(rows),count);
  };

  await open('overview');
  assert.equal(await sequence('.office-project-row',10),10);
  await localSearch('.office-projects','.office-project-row','hiep binh');
  assert.equal(await page.locator('#choices .pm-stt').count(),0);
  assert.match(await page.title(),/Hoàng Hải$/);
  await page.locator('#picker').click();
  await page.getByRole('searchbox',{name:'Tìm dự án'}).fill('kenh dong');
  assert.deepEqual(await page.locator('#choices [data-scope]:visible').evaluateAll(buttons=>buttons.map(b=>b.dataset.scope)),[east]);
  await page.keyboard.press('Escape');
  for(const project of ['unassigned-project','']){
    await page.goto(entry+'#personnel?project='+project);
    assert(await page.getByText('Dự án không thuộc phạm vi được giao.').isVisible());
    assert.equal(await page.locator('#staff-list').count(),0);
  }
  await open('overview',east);
  await sequence('.office-priorities .work-row');

  await open('projects');
  assert.equal(await sequence('.office-project-entry',10),10);
  assert.equal(await page.locator('#main .list-find').count(),0);
  await page.locator('[data-project-detail="da-110"]').click();
  assert(await page.getByRole('dialog').isVisible());
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog').count(),0);

  await open('personnel');
  const members=await sequence('.office-staff summary',10);
  assert.equal(await page.locator('.office-staff summary .office-membership').filter({hasText:'Đang tham gia'}).count(),members);
  const statusHeading=page.getByText('Trạng thái',{exact:true});
  assert(await statusHeading.isVisible());
  const statusX=(await statusHeading.boundingBox()).x;
  assert(await page.locator('.office-membership').evaluateAll((cells,x)=>
    cells.every(cell=>Math.abs(cell.getBoundingClientRect().left-x)<1),statusX));
  await page.locator('#theme').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert(await page.locator('.office-membership').first().isVisible());
  await page.locator('#theme').click();
  assert.equal(await page.locator('#main').getByRole('button',{name:/Thêm|Sửa thành viên/}).count(),0);
  assert.deepEqual(await page.locator('#staff-role option').evaluateAll(options=>options.map(option=>option.value)),['','Crew','Drone Operator']);
  const firstMember=page.locator('.office-staff details').first();
  await firstMember.getByRole('button',{name:'Liên hệ'}).click();
  assert(await page.getByRole('dialog',{name:'Liên hệ thành viên'}).isVisible());
  await page.keyboard.press('Escape');
  assert(await firstMember.getByRole('link',{name:'Xem nhiệm vụ'}).isVisible());
  const role=page.getByLabel('Vai trò',{exact:true});
  await role.selectOption('Drone Operator');
  const staff=page.getByRole('searchbox',{name:'Tìm thành viên'});
  if(page.viewportSize().width===390){
    const searchBox=await staff.boundingBox();
    const roleBox=await role.boundingBox();
    assert(roleBox.y>=searchBox.y+searchBox.height&&Math.abs(roleBox.width-searchBox.width)<1,
      'mobile name and role filters must have room to show their text');
  }
  await staff.fill('nguyen nhat quang');
  assert.equal(await sequence('.office-staff summary'),10);
  assert.equal(await page.locator('.office-staff summary .pill').filter({hasText:'Người điều khiển bay'}).count(),
    await page.locator('.office-staff summary').count());
  await staff.fill('zz-no-matching-record-zz');
  assert(await page.getByText('Không có thành viên phù hợp.').isVisible());

  await open('reports');
  await sequence('.office-project-row',10);
  await open('reports',east);
  await sequence('.office-remaining-row',2);
  const due=await page.locator('.office-remaining-row').evaluateAll(rows=>
    rows.map(row=>row.querySelector('time')?.dateTime||'9999'));
  assert.deepEqual(due,[...due].sort());

  await open('notifications');
  await localSearch('.office-notifications','.office-notifications .work-row','gs-024');
  await page.locator('[data-read-all]').click();
  assert.equal(await page.locator('.office-notifications .unread').count(),0);
  await sequence('.office-notifications .work-row',10);

  await open('profile');
  await localSearch('.office-profile-projects','.office-profile-projects .office-project-row','da-110');
  await open('research');
  await localSearch('.office-experiments','.office-experiments .office-experiment','val-020');
  for(const key of ['offline','retention']){
    await open(key);
    const code=await page.locator('.office-archive summary .mono').last().innerText();
    await localSearch('.office-archive','.office-archive summary',code);
  }

  await open('audit');
  const auditTotal=await sequence('.audit-day li',10);
  await page.locator('[data-audit="repairs"]').click();
  assert((await sequence('.audit-day li'))<auditTotal);
  await open('crew',east,'CV-031');
  await sequence('.crew-history .timeline');

  await open('defects');
  const galleryTotal=await sequence('.defect-card',10);
  const query=page.locator('#defect-filters [name=query]');
  const defectId=await page.locator('.defect-card-text .mono').last().innerText();
  await query.fill(defectId);
  assert.equal(await sequence('.defect-card'),1);
  await page.locator('#defect-filters [name=severity]').selectOption({index:1});
  await query.fill('');
  assert((await sequence('.defect-card'))<galleryTotal);
  await query.fill('zz-no-matching-record-zz');
  await page.getByRole('button',{name:'Xóa bộ lọc'}).click();
  await page.waitForFunction(total=>document.querySelectorAll('.defect-card').length===total,galleryTotal);
  assert.equal(await sequence('.defect-card'),galleryTotal);

  await open('map');
  await localSearch('.geo-side section:has(.geo-routes)','.geo-route','hiep binh');
  const card=page.locator('.geo-point').last();
  const marker=await card.locator('.map-number').innerText();
  await page.getByRole('searchbox',{name:'Tìm theo mã, loại lỗi hoặc tuyến'}).fill(defectId);
  assert.equal(await page.locator('.geo-point:visible').count(),1);
  assert.equal(await page.locator('.geo-point:visible .map-number').innerText(),marker);
  assert.equal(await page.locator('.geo-points .pm-stt').count(),0);
  await open('map',east);
  assert.equal(await page.locator('[data-width-section] .pm-stt').count(),0);
  assert.deepEqual(errors,[]);
}


async function verifyHandoffSubset(page){
  const app=readFileSync(join(__dirname,'app.js'),'utf8');
  await page.route(/^https?:/,route=>route.abort());
  await page.route('**/app.js',route=>route.fulfill({
    contentType:'application/javascript',
    body:app.replace("'kenh-dong','ben-vam'","'ben-vam'").replace(",'da-110'","")
  }));
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(entry+'#overview?project=all');
  assert.equal(await page.locator('.office-project-row').count(),8);
  await page.locator('#picker').click();
  assert.equal(await page.locator('#choices [data-scope]:visible').count(),9);
  await page.getByRole('searchbox',{name:'Tìm dự án'}).fill('DA-110');
  assert(await page.getByText('Không tìm thấy dự án',{exact:true}).isVisible());
  await page.keyboard.press('Escape');
  await page.locator('#find').click();
  const search=page.getByRole('combobox',{name:'Tìm nhanh'});
  await search.fill('DA-110');
  assert.equal(await page.getByRole('option').count(),0);
  await search.fill('DA-102');
  assert.equal(await page.getByRole('option',{name:/DA-102/}).count(),1);
  await page.keyboard.press('Escape');
  for(const key of ['projects','personnel','research','map']){
    await page.goto(entry+'#'+key+'?project=all');
    assert(await page.locator('#main h1').isVisible(),key);
    assert.equal(await page.locator('#main').getByText('Hiệp Bình',{exact:true}).count(),0);
    assert.equal(await page.locator('#main').getByText('Kênh Đông',{exact:true}).count(),0);
  }
  await page.goto(entry+'#alignment?project=all&id=DA-110-MAIN');
  assert(await page.getByText('Tuyến không thuộc phạm vi đã chọn.').isVisible());
  for(const pid of ['da-110',east]){
    await page.goto(entry+'#personnel?project='+pid);
    assert(await page.getByText('Dự án không thuộc phạm vi được giao.').isVisible());
  }
  await page.unroute('**/app.js');
  await page.route('**/app.js',route=>route.fulfill({
    contentType:'application/javascript',
    body:app.replace(/const supervisorHandoffs=new Set\(\[[^\]]*\]\);/,'const supervisorHandoffs=new Set();')
  }));
  await page.reload();
  await page.getByText('Dự án không thuộc phạm vi được giao.').waitFor();
  await page.getByRole('link',{name:'Về tổng quan'}).click();
  await page.getByText('Chưa có dự án được Giám sát bàn giao.').waitFor();
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    for(const [width,height] of [[1280,800],[390,844]]){
      const page=await browser.newPage({viewport:{width,height}});
      await verify(page);
      await page.close();
      const subset=await browser.newPage({viewport:{width,height}});
      await verifyHandoffSubset(subset);
      await subset.close();
      console.log(`Office STT and filters passed at ${width}×${height}`);
    }
  }finally{
    await browser.close();
  }
})().catch(error=>{
  console.error(error);
  process.exitCode=1;
});
