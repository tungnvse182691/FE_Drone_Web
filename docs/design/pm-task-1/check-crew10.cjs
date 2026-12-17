// Run with node check-crew10.cjs [screenshot-directory] and Playwright on NODE_PATH.
const assert = require('node:assert/strict');
const {mkdir, mkdtemp} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join, resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const entry = pathToFileURL(join(__dirname, 'index.html')).href;
const route = (area, id) => `#${area}?project=kenh-dong${id ? '&id='+id : ''}`;
const transfer = card => card.getByRole('button', {name:'Đổi đội', exact:true});
const extend = card => card.getByRole('button', {name:'Gia hạn', exact:true});
const open = async (page, area, id) => {
  await page.goto(entry+route(area, id));
  await page.waitForFunction(hash => location.hash===hash && document.querySelector('main h1'), route(area, id));
};

async function checkLayout(page, card, width) {
  const [change, renewal] = await Promise.all([transfer(card).boundingBox(), extend(card).boundingBox()]);
  assert(change && renewal, 'Both controls are visible');
  assert(Math.abs(change.width-renewal.width)<1, 'Đổi đội and Gia hạn have equal widths');
  assert.equal(change.y, renewal.y, 'Both controls share a row');
  assert(change.x+change.width<renewal.x, 'Actions have a visible gap');
  for(const [button, icon] of [[transfer(card),'users'], [extend(card),'clock3']]){
    const glyph = button.locator(`svg.lucide-${icon}[aria-hidden="true"]`);
    assert.equal(await glyph.count(), 1);
    assert((await glyph.boundingBox())?.width<=16, `Expected a compact ${icon} glyph`);
  }
  const policy = card.getByRole('link', {name:'Chính sách hiện hành'});
  assert.equal(await policy.getAttribute('href'), route('policy'));
  assert.equal(await policy.locator('svg.lucide-arrow-right[aria-hidden="true"]').count(), 1);
  assert.equal(await policy.evaluate(el => getComputedStyle(el).borderInlineStartWidth), '0px');
  assert.equal(await policy.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  assert((await policy.boundingBox()).y>=renewal.y+renewal.height, 'Policy is under the action row');
  if(width===390){
    assert(change.height>=44 && renewal.height>=44 && (await policy.boundingBox()).height>=44);
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth), 'No page overflow');
  assert(await card.evaluate(el => el.scrollWidth<=el.clientWidth), 'No card overflow');
  await transfer(card).focus();
  await page.keyboard.press('Tab');
  assert(await extend(card).evaluate(el => document.activeElement===el));
  await page.keyboard.press('Tab');
  assert(await policy.evaluate(el => document.activeElement===el));
  await policy.blur();
}

async function checkStates(page, card, width, theme, output) {
  const check = async (label, routeStatus, visits) => {
    for(const value of [label, routeStatus, visits].filter(Boolean)){
      assert(await card.getByText(value, {exact:true}).isVisible(), value);
    }
    assert(await page.getByRole('heading', {name:'Lịch sử công việc'}).isVisible());
  };
  const capture = name => page.screenshot({
    path:join(output,`${width}-${theme}-${name}.png`),
    style:'#toast { visibility:hidden }',
  });

  await check('Chờ nhận', 'Đang giữ tuyến – CV-031', '0/1');
  assert(await page.getByText('Trễ hạn', {exact:true}).isVisible());
  assert.equal(await page.getByRole('link', {name:'Chính sách V1'}).getAttribute('href'), route('policy', 'v1'));
  await extend(card).click();
  assert(await page.getByRole('dialog').getByText('Gia hạn công việc', {exact:true}).isVisible());
  await page.keyboard.press('Escape');
  assert(await extend(card).evaluate(el => document.activeElement===el));
  await transfer(card).click();
  await page.getByLabel('Đội đủ điều kiện').selectOption('1');
  await page.getByRole('button', {name:'Xác nhận đã liên hệ và chuyển'}).click();
  await check('Chờ nhận', 'Đang giữ tuyến – CV-031', '1/1');
  assert.equal(await transfer(card).count(), 0);
  assert((await extend(card).boundingBox()).width<(await card.boundingBox()).width*.6);
  assert(await page.getByText(/Quản lý đã liên hệ và chuyển/).isVisible());
  if(width===1280 && theme==='light') await capture('CV-031-da-doi-doi');
  await extend(card).click();
  await page.getByLabel('Lý do').fill('Điều chỉnh lịch hiện trường');
  await page.getByRole('button', {name:'Lưu hạn mới'}).click();
  assert.equal(await extend(card).count(), 0);
  assert.equal(await page.getByText('Trễ hạn', {exact:true}).count(), 0);
  assert(await page.getByText(/Điều chỉnh lịch hiện trường/).isVisible());

  await open(page, 'crew', 'CV-032');
  await check('Đã từ chối', 'Tuyến còn trống', '0/1');
  assert(await transfer(card).isVisible());
  assert.equal(await extend(card).count(), 0);
  if(width===1280 && theme==='light') await capture('CV-032-tu-choi');
  await open(page, 'crew', 'CV-033');
  await check('Đã nhận', 'Đang giữ tuyến – CV-033', '0/1');
  assert.equal(await card.getByRole('button').count(), 0);
  if(width===1280 && theme==='light') await capture('CV-033-da-nhan');
  await open(page, 'crew', 'CV-GS-022');
  await check('Đã nộp', 'Đang giữ tuyến – CV-GS-022', '0/1');
  assert(await page.getByText('Đã nộp trễ', {exact:true}).isVisible());
  assert.equal(await page.getByRole('link', {name:'GS-022', exact:true}).getAttribute('href'), route('acceptance', 'GS-022'));
  if(width===1280 && theme==='light') await capture('CV-GS-022-da-nop');
  await open(page, 'crew', 'CV-GS-021');
  await check('Đã hoàn tất', 'Tuyến do CV-031 giữ', '0/1');
  await open(page, 'case', 'HS-024');
  await page.getByLabel('Tuyến cần xác minh').selectOption('KD-NE');
  await page.getByRole('link', {name:'Giao đội xác minh'}).click();
  await page.getByRole('button', {name:'Tạo bản nháp'}).click();
  await page.waitForFunction(() => location.hash.includes('id=CV-N'));
  await card.getByText('Chưa giao', {exact:true}).waitFor();
  await check('Chưa giao', 'Tuyến còn trống');
  const verification = card.getByRole('link', {name:'Xem hồ sơ xác minh'});
  assert.equal(await verification.getAttribute('href'), route('case', 'HS-024'));
  await card.getByRole('button', {name:'Giao việc', exact:true}).click();
  await page.getByRole('button', {name:'Xác nhận giao'}).click();
  assert(await card.getByText('Chờ nhận', {exact:true}).isVisible());
  assert(await verification.isVisible());
  if(width===1280 && theme==='light') await capture('xac-minh-da-giao');
  await card.getByRole('link', {name:'Chính sách hiện hành'}).click();
  await page.waitForURL(url => url.hash===route('policy'));
  await page.getByRole('heading', {name:'Chính sách sửa nhanh', exact:true}).waitFor();
}

async function main() {
  const output = process.argv[2] ? resolve(process.argv[2]) : await mkdtemp(join(tmpdir(), 'roadguard-crew10-'));
  await mkdir(output, {recursive:true});
  const browser = await chromium.launch({channel:'chrome', headless:true, args:['--enable-unsafe-swiftshader']});
  try{
    for(const [width, height] of [[1280,800],[390,844]]){
      for(const theme of ['light','dark']){
        const page = await browser.newPage({viewport:{width,height}, timezoneId:'Asia/Ho_Chi_Minh'});
        page.setDefaultTimeout(5000);
        try{
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          await page.clock.setFixedTime(new Date('2026-12-16T09:00:00+07:00'));
          await open(page, 'crew', 'CV-031');
          if(theme==='dark') await page.locator('#theme').click();
          const card = page.locator('aside').filter({has:page.getByRole('heading', {name:'Điều phối công việc'})});
          await checkLayout(page, card, width);
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({path:join(output, `${width}-${theme}-CV-031.png`)});
          if(width===390) await card.screenshot({path:join(output, `${width}-${theme}-CV-031-card.png`)});
          await checkStates(page, card, width, theme, output);
          assert.deepEqual(errors, []);
          console.log(`PASS ${width}x${height} ${theme}`);
        }finally{
          await page.close();
        }
      }
    }
    console.log(`Screenshots: ${output}`);
  }finally{
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode=1;
});
