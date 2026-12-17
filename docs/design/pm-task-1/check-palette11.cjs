// Run with installed Chrome and Playwright available to Node.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const css = fs.readFileSync(path.join(__dirname, 'preview.css'));
const html = fs.readFileSync(path.join(__dirname, 'index.html'));
const start = html.indexOf(css);
assert(start > 0 && html.indexOf(css, start + 1) === -1, 'Expected one byte-identical inline copy of preview.css');
assert.match(html.subarray(start + css.length, start + css.length + 12).toString(), /^\s*<\/style>/);
const entry = pathToFileURL(path.join(__dirname, 'index.html')).href;
const navGradient = /^linear-gradient\((?:180deg, )?rgb\(24, 20, 17\) 0%, rgb\(32, 24, 20\) 100%\)$/;

function luminance(rgb) {
  const [r, g, b] = rgb.map(value => {
    const s = value / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

async function inspect(browser, width, height, theme) {
  const page = await browser.newPage({viewport: {width, height}, reducedMotion: 'reduce'});
  page.setDefaultTimeout(10000);
  const errors = [];
  const readings = [];
  page.on('pageerror', error => errors.push(error.message));

  async function contrast(label, foreground, background, minimum = 4.5) {
    const colors = await page.evaluate(pairs => {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', {willReadFrequently: true});
      return pairs.map(([selector, property]) => {
        const element = document.querySelector(selector);
        if (!element) throw new Error('Missing ' + selector);
        const style = getComputedStyle(element);
        const stops = property === 'backgroundColor' && element.matches('#sidebar,#flyout')
          ? style.backgroundImage.match(/rgb\([^)]+\)/g)
          : null;
        return (stops || [style[property]]).map(value => {
          context.clearRect(0, 0, 1, 1);
          context.filter = style.filter;
          context.fillStyle = value;
          context.fillRect(0, 0, 1, 1);
          return [...context.getImageData(0, 0, 1, 1).data];
        });
      });
    }, [foreground, background]);
    const [[ink], surfaces] = colors;
    for (const color of [ink, ...surfaces]) assert.equal(color[3], 255, label + ' requires opaque colors');
    const ratio = Math.min(...surfaces.map(surface => {
      const [low, high] = [ink, surface].map(luminance).sort((a, b) => a - b);
      return (high + .05) / (low + .05);
    }));
    assert(ratio >= minimum, `${label} ${ratio.toFixed(2)}:1, expected ${minimum}:1`);
    readings.push({label, ratio, minimum});
  }

  const text = (label, selector, surface = selector) =>
    contrast(label, [selector, 'color'], [surface, 'backgroundColor']);
  async function focus(label, selector, surface = selector) {
    assert(await page.locator(selector).evaluate(el => el.matches(':focus-visible')
      && getComputedStyle(el).outlineStyle === 'solid' && parseFloat(getComputedStyle(el).outlineWidth) >= 2));
    await contrast(label, [selector, 'outlineColor'], [surface, 'backgroundColor'], 3);
  }

  async function neutralEdges(locator) {
    const styles = await locator.evaluate(el => {
      const style = getComputedStyle(el);
      return {shadow: style.boxShadow, edges: ['Top', 'Right', 'Bottom', 'Left']
        .filter(side => parseFloat(style['border' + side + 'Width']) > 0)
        .map(side => [style['border' + side + 'Color'], style['border' + side + 'Width']]),
        line: style.getPropertyValue('--line').trim()};
    });
    assert.doesNotMatch(styles.shadow, /\binset\b/);
    for (const [color, width] of styles.edges) {
      assert.equal(width, '1px');
      const rgb = styles.line.slice(1).match(/../g).map(channel => parseInt(channel, 16));
      assert.equal(color, 'rgb(' + rgb.join(', ') + ')');
    }
  }

  try {
    await page.goto(entry + '#overview?project=kenh-dong');
    if (theme === 'dark') await page.locator('#theme').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
    assert(await page.locator('html').evaluate(el => el.scrollWidth <= innerWidth));
    await text('workspace title', '#main h1', 'body');
    await text('header context', '#picker');
    await text('dashboard metadata', '.office-metrics a > span:last-child', '.office-metrics');
    await text('dashboard totals', '.office-metrics strong', '.office-metrics');

    if (width < 768) await page.locator('#toggle').press('Enter');
    const navigationStyle = (selector, property) => page.locator(selector)
      .evaluate((el, key) => getComputedStyle(el)[key], property);
    async function navigationInk(selector) {
      const colors = await page.locator(selector).evaluateAll(elements =>
        [...new Set(elements.map(el => getComputedStyle(el).color))]);
      assert.deepEqual(colors, ['rgb(189, 179, 168)'], selector);
    }
    const sidebarInk = '#sidebar :is(#brand small, #nav *, .identity, .identity *)';
    assert.match(await navigationStyle('#sidebar', 'backgroundImage'), navGradient);
    await navigationInk(sidebarInk);
    assert.equal(await navigationStyle('#brand > span', 'color'), 'rgb(245, 241, 235)');
    assert.equal(await page.locator('#brand > span').evaluate(el => el.firstChild.textContent), 'Hoàng Hải');
    assert.equal(await page.locator('#brand small').innerText(), 'Hệ thống bảo trì bảo hành');
    assert.match(await page.title(), /Hoàng Hải/);
    assert.match(await page.locator('footer').innerText(), /Hoàng Hải/);
    assert.match(await page.locator('footer').innerText(), /Hệ thống bảo trì bảo hành/);
    assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor),
      theme === 'dark' ? 'rgb(14, 12, 13)' : 'rgb(239, 236, 230)');
    const group = '#sidebar .group-toggle:not(.selected)';
    await page.locator(group).first().hover();
    await text('navigation hover', group + ':hover');
    await text('sidebar brand name', '#brand > span', '#sidebar');
    await text('sidebar metadata', '#sidebar #brand small', '#sidebar');
    assert(await page.locator('#brand > span').evaluate(el => el.scrollWidth <= el.clientWidth));
    const identity = '#sidebar .identity';
    await page.locator(identity).hover();
    await text('sidebar identity hover', identity);
    await text('sidebar identity metadata hover', identity + ' small', identity);
    const current = '#sidebar a[aria-current=page]';
    const currentLink = page.locator(current);
    const active = await navigationStyle(current, 'backgroundColor');
    await neutralEdges(currentLink);
    await text('current navigation', current);
    await currentLink.hover();
    assert.notEqual(await navigationStyle(current, 'backgroundColor'), active);
    await text('current navigation hover', current);
    await navigationInk(sidebarInk);
    assert.equal(await navigationStyle(current, 'fontWeight'), '700');
    await neutralEdges(currentLink);
    await page.keyboard.press('Tab');
    await currentLink.focus();
    await focus('current navigation focus', current);
    assert.equal(await currentLink.evaluate(el => getComputedStyle(el).outlineColor), 'rgb(221, 221, 221)');
    if (width < 768) {
      await page.keyboard.press('Escape');
      assert(await page.locator('#sidebar').isHidden());
      assert(await page.locator('#toggle').evaluate(el => el === document.activeElement));
    }

    await page.locator('#picker').press('Enter');
    await focus('project search focus', '#project-query', '#choices');
    await contrast('project search boundary', ['#project-query', 'borderTopColor'], ['#choices', 'backgroundColor'], 3);
    await text('selected project', '#choices .chosen');
    await page.keyboard.press('Escape');

    const action = '#main .office-overview-head .btn.primary';
    await text('primary action', action);
    await page.locator(action).hover();
    await text('primary action hover', action);
    await page.mouse.down();
    await text('primary action pressed', action);
    await page.mouse.move(0, height - 1);
    await page.mouse.up();

    await page.goto(entry + '#notifications?project=kenh-dong');
    const row = page.locator('.office-notifications .work-row.unread').first();
    await neutralEdges(row);
    await row.hover();
    await neutralEdges(row);
    await page.mouse.down();
    await neutralEdges(row);
    await page.mouse.move(0, height - 1);
    await page.mouse.up();

    // Exercise shared variants together in their native CSS context.
    await page.locator('#main').evaluate(el => {
      const sample = document.createElement('section');
      sample.id = 'palette-sample';
      sample.className = 'panel pad';
      sample.innerHTML = '<div class="line"><span class="pill good">Completed</span><span class="pill warn">Attention</span>'
        + '<span class="pill bad">Rejected</span><span class="pill info">In progress</span>'
        + '<span class="pin">1</span><span class="pin active">2</span>'
        + '<span><span class="pm-stt">01</span>Example</span></div>'
        + '<table><thead><tr><th class="pm-stt-col">STT</th><th>Record</th></tr></thead>'
        + '<tbody><tr><td class="pm-stt-col">01</td><td>Example</td></tr></tbody></table>';
      el.prepend(sample);
    });
    for (const status of ['good', 'warn', 'bad', 'info']) await text(status + ' status', '#palette-sample .' + status);
    await text('map pin', '#palette-sample .pin');
    await text('selected map pin', '#palette-sample .pin.active');
    const serial = '#palette-sample .pm-stt';
    await text('sequence number', serial, '#palette-sample');
    await text('sequence column heading', '#palette-sample th.pm-stt-col');
    await text('sequence column value', '#palette-sample td.pm-stt-col', '#palette-sample');
    assert.deepEqual(await page.locator(serial).evaluate(el => {
      const s = getComputedStyle(el);
      return [s.display, s.fontVariantNumeric, s.whiteSpace, s.marginInlineEnd, s.borderTopWidth];
    }), ['inline-block', 'tabular-nums', 'nowrap', '0px', '0px']);

    if (width >= 768) {
      await page.goto(entry + '#projects?project=kenh-dong');
      await page.locator('#toggle').press('Enter');
      await page.locator('#nav [data-group="0"]').press('Enter');
      assert.match(await navigationStyle('#sidebar', 'backgroundImage'), navGradient);
      assert.match(await navigationStyle('#flyout', 'backgroundImage'), navGradient);
      await navigationInk(sidebarInk);
      await navigationInk('#flyout *');
      await text('flyout label', '#flyout h3', '#flyout');
      await text('flyout link', '#flyout a:first-of-type', '#flyout');
      await focus('flyout focus', '#flyout a:first-of-type', '#flyout');
      await neutralEdges(page.locator('#flyout a[aria-current=page]'));
      await neutralEdges(page.locator('#nav .group-toggle.selected'));
      await page.locator('#flyout a:first-of-type').hover();
      await text('flyout link hover', '#flyout a:first-of-type');
      await navigationInk('#flyout *');
      await page.keyboard.press('Escape');
      assert(await page.locator('#flyout').isHidden());
    }
    async function verifyColumn(rows, heading) {
      const label = page.locator(heading).first();
      assert.equal(await label.innerText(), 'STT');
      const headerX = await label.evaluate(el => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft));
      const entries = await page.locator(rows).evaluateAll(items => items.map(row => {
        const number = row.firstElementChild;
        const box = number.getBoundingClientRect();
        const content = number.nextElementSibling.getBoundingClientRect();
        return {x: box.left, right: box.right, content: content.left, value: number.textContent.trim(),
          serial: number.classList.contains('pm-stt'), whiteSpace: getComputedStyle(number).whiteSpace};
      }));
      assert(entries.length > 0, rows);
      for (const [index, item] of entries.entries()) {
        assert(item.serial && item.whiteSpace === 'nowrap', rows);
        assert(item.right <= item.content && Math.abs(item.x - headerX) < 1, JSON.stringify({rows, headerX, item}));
        assert.equal(item.value, String(index + 1).padStart(2, '0'));
      }
      assert(await page.locator('html').evaluate(el => el.scrollWidth <= innerWidth));
    }

    await page.goto(entry + '#defects?project=all');
    await verifyColumn('.defect-card', '.defect-sequence-heading');
    const defect = page.locator('.defect-card').first();
    await neutralEdges(defect);
    await defect.hover();
    await neutralEdges(defect);
    await page.keyboard.press('Tab');
    const defectLink = defect.locator('.defect-card-footer a');
    await defectLink.focus();
    await neutralEdges(defect);
    assert(await defectLink.evaluate((el, color) => {
      const ring = getComputedStyle(el, '::after');
      return el.matches(':focus-visible') && ring.outlineColor === color
        && ring.outlineStyle === 'solid' && parseFloat(ring.outlineWidth) >= 2;
    }, theme === 'dark' ? 'rgb(204, 204, 204)' : 'rgb(85, 85, 85)'));
    const defectId = await page.locator('.defect-card-text .mono').last().innerText();
    await page.locator('#defect-filters input').fill(defectId);
    assert.equal(await page.locator('.defect-card').count(), 1);
    await verifyColumn('.defect-card', '.defect-sequence-heading');

    await page.goto(entry + '#audit?project=all');
    await verifyColumn('.audit-day li', '.audit-sequence-heading');
    const auditFilter = page.locator('[data-audit="repairs"]');
    await auditFilter.click();
    assert.equal(await auditFilter.getAttribute('aria-pressed'), 'true');
    await neutralEdges(auditFilter);
    await verifyColumn('.audit-day li', '.audit-sequence-heading');

    await page.goto(entry + '#crew?project=kenh-dong&id=CV-031');
    await verifyColumn('.crew-history .timeline-row', '.timeline-sequence-heading');

    await page.goto(entry + '#map?project=all');
    await verifyColumn('.geo-route:visible', '.geo-route-sequence-heading');
    const mark = await page.locator('.geo-point .map-number').last().innerText();
    await page.getByRole('searchbox', {name: 'Tìm theo mã, loại lỗi hoặc tuyến'}).fill(defectId);
    assert.equal(await page.locator('.geo-point:visible .map-number').innerText(), mark);
    await page.getByRole('searchbox', {name: 'Tìm theo tên tuyến hoặc mã công việc'}).fill('hiep binh');
    await verifyColumn('.geo-route:visible', '.geo-route-sequence-heading');
    assert.deepEqual(errors, []);
    const minimumText = Math.min(...readings.filter(item => item.minimum === 4.5).map(item => item.ratio));
    const minimumControl = Math.min(...readings.filter(item => item.minimum === 3).map(item => item.ratio));
    console.log(`${width}x${height} ${theme}: lowest text ${minimumText.toFixed(2)}:1, controls/focus ${minimumControl.toFixed(2)}:1`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']});
  try {
    for (const [width, height] of [[1280, 800], [390, 844]]) {
      for (const theme of ['light', 'dark']) await inspect(browser, width, height, theme);
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
