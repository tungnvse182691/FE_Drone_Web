const assert = require('node:assert/strict');
const {mkdir} = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const screenshots = process.argv[2];
const index = pathToFileURL(path.join(__dirname, 'index.html')).href;
const flight = (project = 'kenh-dong', query = '') => index + '#drone?project=' + project + query;

async function screenshot(page, name) {
  if (screenshots) await page.screenshot({path: path.join(screenshots, name + '.png')});
}

async function checkLayout(page) {
  assert.deepEqual(await page.locator('.flight-work').evaluate(root => {
    const bounds = root.getBoundingClientRect();
    return [...root.querySelectorAll('a, button:not(.maplibregl-marker), select, .flight-track')].filter(control => {
      const {left, right, width} = control.getBoundingClientRect();
      return width > 0 && (left < bounds.left - 1 || right > bounds.right + 1);
    }).map(control => [control.outerHTML.slice(0, 140), control.getBoundingClientRect().x]);
  }), [], 'Visible controls fit the flight workspace');
}

async function checkProgress(cards, width) {
  const layouts = await cards.locator('.flight-progress').evaluateAll(lists => lists.map(list => ({
    columns: getComputedStyle(list).gridTemplateColumns.split(' ').length,
    legs: [...list.querySelectorAll('a')].map(link => {
      const label = link.querySelector('small');
      const text = document.createRange();
      text.selectNodeContents(label);
      return {
        font: parseFloat(getComputedStyle(label).fontSize),
        height: link.offsetHeight,
        lines: text.getClientRects().length,
        fits: label.scrollWidth <= label.clientWidth
      };
    })
  })));
  assert.deepEqual(layouts.map(list => list.columns), [width === 390 ? 2 : 4, 3]);
  for (const {legs} of layouts) {
    for (const leg of legs) {
      assert.ok(leg.font >= 12);
      assert.ok(leg.height >= 44);
      assert.equal(leg.lines, 1, 'Show the complete leg status on one line');
      assert.ok(leg.fits);
    }
  }
}

async function checkDensity(page, width) {
  const list = page.locator('.flight-list-dense');
  const rows = list.locator('.flight-card');
  const queue = list.locator('.flight-priority');
  assert.equal(await rows.count(), 20);
  assert.equal(await rows.locator('.flight-card-top small').count(), 20);
  assert.ok((await rows.locator('.flight-card-top small').allTextContents()).every(name => name.startsWith('Dự án ')));
  assert.equal(await list.locator('.flight-card-compact').count(), 19);
  assert.match(await rows.filter({hasNot: page.locator('.flight-compact-detail')}).innerText(), /BAY-021/);
  assert.equal(await list.locator('.flight-progress a').count(), 61);
  assert.match(await queue.locator('h3').first().innerText(), /BAY-021 Kênh Đông/);
  await checkLayout(page);

  if (width === 1280) {
    await page.evaluate(() => window.scrollTo(0, 600));
    const {top, bottom, headerBottom, scrollable} = await queue.evaluate(panel => {
      const {top, bottom} = panel.getBoundingClientRect();
      return {top, bottom, headerBottom: document.querySelector('#header').getBoundingClientRect().bottom,
        scrollable: panel.scrollHeight > panel.clientHeight};
    });
    assert.equal(top, headerBottom + 14);
    assert.ok(bottom < 800);
    assert.equal(scrollable, false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.setViewportSize({width, height: 360});
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.flight-priority')).position === 'static');
    await page.setViewportSize({width, height: 800});
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.flight-priority')).position === 'sticky');
  } else {
    assert.equal(await queue.evaluate(panel => getComputedStyle(panel).position), 'static');
  }
}

async function run() {
  if (screenshots) await mkdir(screenshots, {recursive: true});
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    for (const [width, height] of [[1280, 800], [390, 844]]) {
      const page = await browser.newPage({viewport: {width, height}, hasTouch: width === 390, reducedMotion: 'reduce'});
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(flight());
      const cards = page.locator('.flight-card');
      const pending = cards.filter({hasText: 'BAY-021'});
      assert.equal(await cards.count(), 2);
      assert.match(await pending.innerText(), /Nguyễn Nhật Quang/);
      assert.match(await pending.innerText(), /Hạn 15:00 ngày 16\/12\/2026/);
      assert.match(await pending.innerText(), /Đã nhận 3\/4 đoạn quay/);
      assert.equal(await pending.locator('.flight-progress .good').count(), 0);
      assert.deepEqual(await pending.locator('.flight-progress small').allTextContents(),
        ['Chờ xác nhận dải', 'Thiếu 280 m', 'Thiếu GPS nhúng', 'Chưa nộp']);
      assert.equal(await page.locator('.flight-card-compact').count(), 0);
      assert.doesNotMatch(await page.locator('.flight-work').innerText(), /[·•�]|\b[A-Z]+_[A-Z_]+\b/);
      await checkLayout(page);
      await checkProgress(cards, width);
      await page.locator('.flight-card').first().waitFor({state: 'visible'});
      await screenshot(page, width + '-drone');
      await page.locator('#theme').click();
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
      await checkLayout(page);
      await checkProgress(cards, width);
      await page.locator('#theme').click();

      const work = page.locator('.flight-priority');
      const tasks = [
        ['A2', 'Bay bù 5.720 – 6.000 m'],
        ['A3', 'Thay MP4 có GPS nhúng'],
        ['B1', 'Nộp đoạn quay đầu tiên'],
        ['A1', 'Xác nhận bề rộng dải']
      ];
      for (const [leg, task] of tasks) {
        const taskLink = work.getByRole('link', {name: 'BAY-021, chặng ' + leg + ': ' + task});
        await taskLink.focus();
        await page.keyboard.press('Enter');
        await page.waitForURL(flight('kenh-dong', '&id=BAY-021&leg=' + leg));
        const media = page.locator('[data-flight-media]');
        assert.equal(await media.locator('h2').innerText(), 'Chặng ' + leg);
        if (leg !== 'A1') assert.equal(await media.locator('.flight-gap strong').innerText(), task);
        await checkLayout(page);
        if (leg === 'A2') {
          const track = page.locator('.flight-track');
          const edges = await track.locator(':scope > path:not([stroke-dasharray])').evaluateAll(
            paths => paths.map(p => p.getAttribute('d')));
          assert.equal(edges.length, 2);
          for (const edge of edges) assert.equal(edge.match(/ C /g)?.length, 2);
          assert.deepEqual(await track.locator('g path').evaluateAll(paths => paths.map(p => p.getAttribute('d'))), edges);
          assert.equal(await track.locator('path[stroke-dasharray]').getAttribute('stroke-width'), '1');
          assert.equal(await track.locator('path:not([fill="none"])').count(), 0);
          assert.equal(await track.locator('clipPath rect').getAttribute('x'), '300');
          assert.equal(await track.locator('clipPath rect').getAttribute('width'), '300');
          await screenshot(page, width + '-drone-BAY-021');
          if (width === 390 && screenshots) {
            await page.locator('[data-flight-track]').scrollIntoViewIfNeeded();
            await screenshot(page, '390-drone-track');
          }
          await page.locator('[data-flight-click=supplement]').click();
          assert.equal(await page.locator('input[name=legIds]:checked').inputValue(), 'A2');
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('dialog[open]').count(), 0);
          await page.locator('[data-flight-index="2"]').click();
          await page.waitForURL(flight('kenh-dong', '&id=BAY-021&leg=A3'));
          assert.equal(await media.locator('h2').innerText(), 'Chặng A3');
        }
        await page.goBack();
        await work.getByRole('heading').first().waitFor();
      }

      const filter = page.locator('[data-flight-filter]');
      await filter.selectOption('done');
      assert.equal(await cards.count(), 1);
      assert.equal(await work.count(), 0);
      await cards.getByRole('link', {name: 'Chi tiết BAY-020'}).click();
      await page.getByRole('link', {name: 'Xem ứng viên AI'}).click();
      await page.locator('.ai-stage').waitFor();
      await page.getByRole('button', {name: 'Ảnh', exact: true}).click();
      assert.equal(await page.locator('.ai-stage img').count(), 1);

      await page.goto(flight('all'));
      assert.equal(await page.evaluate(() => projects.length), 10);
      await checkDensity(page, width);
      await screenshot(page, width + '-drone-all');
      await page.locator('#theme').click();
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
      await checkDensity(page, width);
      await screenshot(page, width + '-drone-all-dark');
      await page.locator('#theme').click();
      const readyLeg = cards.getByRole('link', {name: 'BAY-101, chặng A3: Đã đạt'});
      await readyLeg.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL(flight('da-103', '&id=BAY-101&leg=A3'));
      assert.equal(await page.locator('[data-flight-media] h2').innerText(), 'Chặng A3');
      await page.goBack();
      await filter.selectOption('open');
      assert.equal(await cards.count(), 9);
      assert.equal(await page.locator('.flight-card-compact').count(), 8);
      const missingLeg = cards.getByRole('link', {name: 'BAY-111, chặng A2: Chưa nộp'});
      if (width === 390) await missingLeg.tap();
      else await missingLeg.click();
      await page.waitForURL(flight('da-105', '&id=BAY-111&leg=A2'));
      assert.equal(await page.locator('[data-flight-media] h2').innerText(), 'Chặng A2');
      await page.goBack();
      assert.equal(await filter.inputValue(), 'open');
      assert.equal(await cards.count(), 9);
      await page.getByRole('button', {name: 'Tạo chuyến bay'}).click();
      await page.locator('#choices:not([hidden])').waitFor();
      await page.keyboard.press('Escape');
      await page.goto(flight('ben-vam'));
      assert.equal(await cards.count(), 0);
      assert.match(await page.locator('.flight-list .empty').innerText(), /Không có chuyến bay phù hợp/);
      await page.goto(flight('kenh-dong', '&id=new'));
      await page.locator('[data-flight-form=create] select').selectOption('0');
      await page.locator('[data-flight-form=create] button[type=submit]').click();
      await page.waitForURL(flight('kenh-dong', '&id=BAY-022'));
      await page.getByRole('heading', {name: 'BAY-022'}).waitFor();
      assert.match(await page.locator('.flight-planning').innerText(), /Chờ nộp đoạn quay/);
      await page.goto(flight('kenh-dong', '&id=BAY-021&leg=A2'));
      await page.locator('[data-flight-click=supplement]').click();
      await page.locator('input[name=legIds][value=A3]').check();
      await page.locator('dialog textarea').fill('Kiểm tra yêu cầu bổ sung trong bản mẫu.');
      await page.getByRole('button', {name: 'Gửi yêu cầu'}).click();
      assert.match(await page.locator('[data-flight-media]').innerText(), /Đã yêu cầu bổ sung/);
      await page.getByRole('button', {name: /Chặng A1/}).click();
      await page.getByRole('button', {name: 'Xác nhận dải quay'}).click();
      await page.locator('input[name=reviewIds]').check();
      await page.getByRole('button', {name: 'Xác nhận dải', exact: true}).click();
      await page.getByRole('link', {name: 'Danh sách chuyến'}).click();
      await work.locator('a b').first().waitFor();
      assert.deepEqual(await work.locator('a b').allTextContents(), ['B1']);
      assert.match(await pending.locator('.flight-progress a').first().innerText(), /Đã đạt/);
      assert.deepEqual(errors, []);
      console.log('Chrome ' + width + ' × ' + height + ': light/dark, progress, list density, queue, deep links, track, filters, creation, supplement, inspection and AI passed');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
