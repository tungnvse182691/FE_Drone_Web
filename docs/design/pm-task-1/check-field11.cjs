// Run with node check-field11.cjs and Playwright on NODE_PATH.
const assert = require('node:assert/strict');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const entry = pathToFileURL(join(__dirname, 'index.html')).href;

async function checkSequence(numbers, minimum=1) {
  await numbers.first().waitFor({state:'visible',timeout:3000});
  const actual = await numbers.evaluateAll(nodes => nodes.map(node => ({
    text: node.textContent.trim(),
    label: node.getAttribute('aria-label'),
    visible: node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible',
    dedicated: (() => {
      const cell = node.parentElement.matches('td') ? node.parentElement : node;
      const sibling = cell.nextElementSibling;
      const content = sibling && getComputedStyle(sibling).display === 'contents'
        ? sibling.firstElementChild
        : sibling;
      return (cell.matches('td') || getComputedStyle(cell.parentElement).display === 'grid') &&
        cell === cell.parentElement.firstElementChild && content &&
        cell.getBoundingClientRect().right <= content.getBoundingClientRect().left;
    })(),
  })));
  assert(actual.length >= minimum, `Expected at least ${minimum} numbered records, found ${actual.length}`);
  actual.forEach(({text,label,visible,dedicated:hasColumn}, index) => {
    assert.equal(text, String(index+1).padStart(2, '0'));
    assert.equal(label, `Số thứ tự ${index+1}`);
    assert(visible, `STT ${text} is visible`);
    assert(hasColumn, `STT ${text} has a dedicated first column`);
  });
  return actual.length;
}

async function checkViewport(browser, width, height, theme) {
  const page = await browser.newPage({viewport:{width,height}});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const open = async (area, project='all', id='') => {
    const hash = `#${area}?project=${project}${id?'&id='+id:''}`;
    await page.goto(entry+hash);
    await page.waitForFunction(expected => location.hash===expected && document.querySelector('main h1'), hash);
    if (theme==='dark' && await page.locator('html').getAttribute('data-theme')!=='dark') await page.locator('#theme').click();
  };
  const sequence = (selector, minimum) => checkSequence(page.locator(selector), minimum);
  const fits = async label => assert(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth), label);
  const tableColumns = async (selector, numberSelector, expectedHeadings) => {
    const table = page.locator(selector);
    const actual = await table.evaluate((el, number) => {
      const bounds = el.getBoundingClientRect();
      const headings = [...el.querySelectorAll('thead th')].filter(th => getComputedStyle(th).clipPath === 'none');
      const first = headings[0].getBoundingClientRect();
      const serial = el.querySelector(number).getBoundingClientRect();
      const center = box => box.left + box.width / 2;
      return {
        titles: headings.map(th => th.textContent.trim()),
        firstWidth: first.width,
        offset: Math.abs(center(first) - center(serial)),
        withinTable: headings.every(th => {
          const box = th.getBoundingClientRect();
          return box.width > 0 && box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
        }),
      };
    }, numberSelector);
    assert.deepEqual(actual.titles, expectedHeadings);
    assert(actual.firstWidth <= 58, `${selector} reserves a narrow STT column`);
    assert(actual.offset <= 1, `${selector} STT heading and number are centered on the same column`);
    assert(actual.withinTable, `${selector} headers fit inside the table`);
  };
  const gridHeading = async (heading, number) => {
    const header = page.locator(heading);
    assert.equal(await header.count(), 1);
    assert(await header.isVisible());
    assert.equal((await header.innerText()).trim(), 'STT');
    const left = await header.evaluate(el => {
      const text = document.createRange();
      text.selectNodeContents(el);
      return text.getBoundingClientRect().left;
    });
    assert(Math.abs(left - (await page.locator(number).first().boundingBox()).x) <= 5,
      `${heading} is aligned with its number column`);
  };

  try {
    await open('crew');
    const crewStt = '.crew-task-table tbody tr .pm-stt';
    const allTasks = await sequence(crewStt, 10);
    await tableColumns('.crew-task-table', 'tbody .pm-stt', width === 390
      ? ['STT', 'Công việc', 'Trạng thái']
      : ['STT', 'Công việc', 'Tuyến và đội', 'Hạn hoàn thành', 'Trạng thái', 'Chi tiết']);
    const tasksBefore = await page.locator('.crew-task-table .crew-id').allTextContents();
    await page.getByLabel('Loại nhiệm vụ').selectOption('MEASURE');
    assert(await sequence(crewStt, 10) < allTasks);
    const tasksAfter = await page.locator('.crew-task-table .crew-id').allTextContents();
    assert.deepEqual(tasksBefore.filter(id=>tasksAfter.includes(id)), tasksAfter);
    const searchTasks = page.getByRole('searchbox', {name:'Tìm mã công việc, đội hoặc tuyến'});
    await searchTasks.fill('doi 01');
    assert(await sequence(crewStt) < tasksAfter.length);
    await searchTasks.fill('CV-031');
    assert.equal(await sequence(crewStt), 1);
    await searchTasks.fill('không tồn tại');
    assert.equal(await page.locator(crewStt).count(), 0);
    await page.getByRole('button', {name:'Xóa bộ lọc',exact:true}).click();
    assert.equal(await sequence(crewStt, 10), allTasks);
    assert(await searchTasks.evaluate(el=>el===document.activeElement));
    await searchTasks.fill('CV-031');
    await page.getByRole('link', {name:'Mở CV-031',exact:true}).click();
    await sequence('.crew-history .pm-stt');
    await open('results', 'kenh-dong');
    await sequence('.crew-result-card .pm-stt', 2);
    await gridHeading('.crew-result-head', '.crew-result-card .pm-stt');
    await page.getByRole('link', {name:'Sửa nhanh',exact:true}).click();
    await page.getByRole('heading', {name:'Kết quả sửa nhanh',exact:true}).waitFor();
    await sequence('.crew-result-card .pm-stt');
    await sequence('.crew-layout aside .pm-stt');
    await open('policy');
    await sequence('.policy-grid .pm-stt', 10);
    await fits('Crew and policy fit the viewport');

    await open('drone');
    const flights = '.flight-rows > li .pm-stt';
    assert.equal(await sequence(flights, 10), 20);
    await gridHeading('.flight-list-main > .flight-stt-head', flights);
    assert.equal(await page.locator('.flight-priority-groups > li > h3 .pm-stt').count(), 0);
    await sequence('.flight-priority-list .pm-stt', 4);
    assert.equal(await page.locator('.flight-progress .pm-stt').count(), 0);
    await page.locator('[data-flight-filter]').selectOption('done');
    assert.equal(await sequence(flights, 10), 11);
    assert.equal(await page.locator('.flight-priority-list .pm-stt').count(), 0);
    await page.getByRole('link', {name:'Chi tiết BAY-020',exact:true}).click();
    await sequence('.flight-data .pm-stt');
    await fits('Drone fits the viewport');

    await open('ai', 'all', 'AI-012');
    assert.equal(await page.locator('.film .pm-stt').count(), 0);
    const openQueue = page.getByRole('button', {name:'Hàng chờ',exact:true});
    await openQueue.click();
    const dialog = page.getByRole('dialog', {name:'Hàng chờ thẩm định'});
    assert.equal(await checkSequence(dialog.locator('.queue-card .pm-stt'), 10), 20);
    const status = dialog.getByLabel('Trạng thái ứng viên');
    await status.selectOption('missing');
    assert.equal(await checkSequence(dialog.locator('.queue-card .pm-stt'), 10), 17);
    await status.selectOption('reviewed');
    assert(await dialog.getByText('Không có ứng viên phù hợp.').isVisible());
    assert.equal(await dialog.locator('.queue-card').count(), 0);
    await status.selectOption('pending');
    assert.equal(await checkSequence(dialog.locator('.queue-card .pm-stt'), 3), 3);
    await page.keyboard.press('Escape');
    assert(await openQueue.evaluate(el=>el===document.activeElement));
    await openQueue.click();
    await dialog.getByRole('button', {name:/AI-013/}).click();
    await page.waitForFunction(() => location.hash.endsWith('id=AI-013'));
    await fits('AI desk fits the viewport');

    await open('calendar');
    const calendarStt = '.cal-agenda-events .pm-stt';
    const dayTotal = await sequence(calendarStt, 2);
    await gridHeading('.cal-stt-head', calendarStt);
    await page.locator('[data-cal="type-DRONE"]').click();
    assert(await sequence(calendarStt) < dayTotal);
    assert.equal(await page.locator('.cal-grid .pm-stt, .cal-filters .pm-stt').count(),0);
    await fits('Calendar fits the viewport');

    for (const area of ['packages', 'acceptance', 'publication']) {
      await open(area);
      const repairStt = '.repair-table tbody tr .pm-stt';
      const all = await sequence(repairStt, area==='publication'?6:10);
      const record = area === 'publication' ? 'Phản ánh' : 'Gói sửa chữa';
      const subject = {packages:'Phiên bản', acceptance:'Vòng nghiệm thu', publication:'Lỗi liên kết'}[area];
      await tableColumns('.repair-table', 'tbody .pm-stt', width === 390
        ? ['STT', record, 'Trạng thái']
        : ['STT', record, subject, 'Trạng thái', ...(area === 'publication' ? [] : ['Hạn hoàn thành']), 'Mở']);
      await sequence('.repair-next .pm-stt');
      await page.getByLabel('Lọc trạng thái').selectOption(
        area==='packages'?'RETURNED':area==='acceptance'?'REVIEW':'UNVERIFIED'
      );
      assert(await sequence(repairStt) < all);
      await fits(`${area} fits the viewport`);
    }
    await open('packages', 'kenh-dong', 'edit-GS-024');
    await sequence('[data-repair-line] .pm-stt', 2);
    await open('packages', 'kenh-dong', 'GS-024');
    await sequence('.repair-technical .pm-stt', 2);
    await open('acceptance', 'kenh-dong', 'GS-022');
    await sequence('.section-head .rg-grid .pm-stt', 3);
    await open('publication', 'kenh-dong', 'R17');
    await sequence('.repair-linked .pm-stt', 3);

    await open('queue', 'kenh-dong');
    const cases = '#rows .inbox-row .pm-stt';
    await sequence(cases, 4);
    await gridHeading('.inbox-table-head > span:first-child', cases);
    await sequence('.inbox-priority .pm-stt', 2);
    await page.getByRole('searchbox', {name:'Tìm hồ sơ'}).fill('R18');
    assert.equal(await sequence(cases),1);
    await page.getByRole('link', {name:'Xem HS-017',exact:true}).click();
    await sequence('.case-workspace summary .pm-stt', 2);
    await fits('Verification fits the viewport');
    assert.deepEqual(errors, []);
    console.log(`Field STT passed at ${width} × ${height}, ${theme}`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    for (const [width,height] of [[1280,800],[390,844]]) {
      for (const theme of ['light','dark']) await checkViewport(browser,width,height,theme);
    }
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
