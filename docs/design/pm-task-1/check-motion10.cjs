// Run with Chrome and Playwright available to Node. Optional screenshots go to MOTION_SCREENSHOTS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const css = fs.readFileSync(path.join(__dirname, 'preview.css'));
const html = fs.readFileSync(path.join(__dirname, 'index.html'));
const cssStart = html.indexOf(css);
assert(cssStart > 0 && html.indexOf(css, cssStart + 1) === -1, 'Preview CSS must match the inline stylesheet byte for byte');
const entry = pathToFileURL(path.join(__dirname, 'index.html')).href;
const shots = process.env.MOTION_SCREENSHOTS;
if (shots) fs.mkdirSync(shots, {recursive: true});

async function inspect(browser, width, height, theme, reducedMotion) {
  const page = await browser.newPage({viewport: {width, height}, reducedMotion});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.motionEvents = [];
    window.railFrames = [];
    document.addEventListener('transitionrun', event => {
      if (event.target !== document.body || event.propertyName !== '--sidebar-open') return;
      const sidebar = document.querySelector('#sidebar');
      const workspace = document.querySelector('#workspace');
      const sample = () => {
        railFrames.push([sidebar.getBoundingClientRect().right, workspace.getBoundingClientRect().left]);
        if (document.body.getAnimations().some(item => item.transitionProperty === event.propertyName)) {
          requestAnimationFrame(sample);
        }
      };
      sample();
    });
    document.addEventListener('animationstart', event => {
      if (event.animationName !== 'labelIn') return;
      const title = event.target.getAnimations().find(item => item.animationName === 'labelIn');
      // A subsequent navigation can retire the title before Chrome delivers animationstart.
      if (title) window.titleFrames = title.effect.getKeyframes();
    });
    for (const type of ['animationstart', 'transitionrun']) {
      document.addEventListener(type, event => {
        motionEvents.push([event.target.id || event.target.localName, event.animationName || event.propertyName]);
      });
    }
  });
  const click = selector => page.locator(selector).click();
  const focus = selector => page.waitForFunction(selector => document.activeElement.matches(selector), selector);
  const state = selector => page.waitForSelector(selector, {state: 'attached'});
  const clearEvents = () => page.evaluate(() => { motionEvents.length = 0; });
  const events = () => page.evaluate(() => motionEvents);
  const animation = (target, name) => page.waitForFunction(([target, name]) =>
    motionEvents.some(([id, property]) => id === target && property === name), [target, name]);
  const activeMotion = selector => page.locator(selector).evaluate(el =>
    el.getAnimations({subtree: true}).map(item => item.animationName || item.transitionProperty));
  const waitForRail = expected => page.waitForFunction(expected => {
    const sidebar = document.querySelector('#sidebar');
    const workspace = document.querySelector('#workspace');
    return sidebar.getBoundingClientRect().right === expected
      && workspace.getBoundingClientRect().left === expected
      && !document.body.getAnimations().some(item => item.transitionProperty === '--sidebar-open');
  }, expected);
  const checkRail = async (expanded, toggle) => {
    await page.evaluate(() => { railFrames.length = 0; });
    await toggle();
    const expected = expanded ? 244 : 68;
    assert.equal(await page.locator('#toggle').getAttribute('aria-expanded'), String(expanded));
    if (reducedMotion === 'reduce') {
      assert.deepEqual(await page.evaluate(() => [
        document.querySelector('#sidebar').offsetWidth,
        document.querySelector('#workspace').offsetLeft,
      ]), [expected, expected]);
      assert.deepEqual(await page.evaluate(() => railFrames), []);
      return;
    }
    await waitForRail(expected);
    const frames = await page.evaluate(() => railFrames);
    assert(frames.every(([edge, left]) => Math.abs(edge - left) < 1), 'Sidebar and workspace must move together');
    const intermediate = frames.map(([edge]) => edge).filter(edge => edge > 69 && edge < 243);
    assert(new Set(intermediate).size >= 2, 'Expected distinct intermediate widths, got ' + JSON.stringify(frames));
    const direction = expanded ? 1 : -1;
    assert(frames.every(([edge], i) => i === 0 || direction * (edge - frames[i - 1][0]) >= 0),
      'Sidebar must keep moving toward its target');
  };
  const go = async (route, project = 'kenh-dong', id = '') => {
    await page.evaluate(([route, project, id]) => goTo(route, project, id), [route, project, id]);
    await page.waitForURL(new RegExp('#' + route + '\\?'));
    await state('#main[data-page="' + route + '"]');
  };
  const shot = async label => {
    if (shots && reducedMotion === 'no-preference') {
      await page.screenshot({path: path.join(shots, width + '-' + theme + '-' + label + '.png'), animations: 'disabled'});
    }
  };

  try {
    await page.goto(entry + '#overview?project=all');
    if (theme === 'dark') await click('#theme');
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
    await clearEvents();
    // Exercise the pseudo-element directly so the map loading timing cannot hide bad text.
    const mapLoadingLabel = await page.evaluate(() => {
      const loading = document.createElement('div');
      loading.className = 'map-box';
      loading.dataset.loading = '';
      document.body.append(loading);
      const label = getComputedStyle(loading, '::after').content;
      loading.remove();
      return label;
    });
    assert.equal(mapLoadingLabel, '"\u0110ang t\u1ea3i b\u1ea3n \u0111\u1ed3"');

    if (width < 768) {
      await click('#toggle');
      await focus('#brand');
      assert(await page.locator('#workspace').evaluate(el => el.inert));
      if (reducedMotion === 'no-preference') await animation('sidebar', 'translate');
      await shot('menu');
      await page.keyboard.press('Escape');
      await focus('#toggle');
      assert(await page.locator('#sidebar').evaluate(el => el.inert && getComputedStyle(el).pointerEvents === 'none'));
      assert(!await page.locator('#workspace').evaluate(el => el.inert));
      await page.locator('#sidebar').waitFor({state: 'hidden'});
      await click('#toggle');
      await focus('#brand');
      await page.locator('#scrim').click({position: {x: width - 12, y: 20}});
      await focus('#toggle');
      await page.locator('#sidebar').waitFor({state: 'hidden'});
    } else {
      await checkRail(false, () => click('#toggle'));
      await page.locator('#nav [data-group="2"]').press('Enter');
      await focus('#flyout a:first-of-type');
      assert.equal((await page.locator('#flyout').boundingBox()).x, 72);
      await shot('menu');
      await page.keyboard.press('Escape');
      await focus('#nav [data-group="2"]');

      for (const [resizedWidth, resizedHeight] of [[1440, 900], [1024, 768], [768, height]]) {
        await page.setViewportSize({width: resizedWidth, height: resizedHeight});
        await waitForRail(68);
      }
      await page.setViewportSize({width: 767, height});
      await page.locator('#sidebar').waitFor({state: 'hidden'});
      assert(await page.locator('#sidebar').evaluate(el => el.inert));
      assert.equal((await page.locator('#workspace').boundingBox()).x, 0);
      await click('#toggle');
      await focus('#brand');
      await page.setViewportSize({width, height});
      await waitForRail(68);
      assert(!await page.locator('#sidebar').evaluate(el => el.inert));
      assert(!await page.locator('#workspace').evaluate(el => el.inert));
      await focus('#toggle');
      await checkRail(true, () => page.keyboard.press('Control+b'));

      if (reducedMotion === 'no-preference') {
        await page.keyboard.press('Control+b');
        await page.waitForFunction(() => {
          const edge = document.querySelector('#sidebar').getBoundingClientRect().right;
          return edge > 68 && edge < 244;
        });
        await page.keyboard.press('Control+b');
        await waitForRail(244);
        await focus('#toggle');
      }
    }

    await click('#picker');
    await focus('#project-query');
    if (reducedMotion === 'no-preference') await animation('choices', 'surfaceIn');
    await shot('project');
    const query = page.locator('#project-query');
    await query.pressSequentially('kenh');
    await focus('#project-query');
    assert.equal(await page.locator('#choices [data-scope]:visible').count(), 1);
    await page.evaluate(() => { window.titleFrames = null; motionEvents.length = 0; });
    await query.press('Enter');
    await page.waitForURL('**#overview?project=kenh-dong');
    await state('h1.route-enter');
    if (reducedMotion === 'no-preference') {
      await animation('h1', 'labelIn');
      await page.waitForFunction(() => window.titleFrames?.length > 0);
      const [start] = await page.evaluate(() => titleFrames);
      assert(parseFloat(start.translate) <= -8 && +start.opacity < .9, 'Route title needs visible motion');
    }
    assert.deepEqual(await page.locator('#main').evaluate(el => [getComputedStyle(el).opacity, getComputedStyle(el).translate]), ['1', 'none']);

    await click('#find');
    await focus('#command-search');
    if (reducedMotion === 'no-preference') await animation('dialog', 'surfaceIn');
    await shot('search');
    if (reducedMotion === 'reduce') assert.deepEqual(await events(), []);
    await clearEvents();
    const search = page.locator('#command-search');
    await search.pressSequentially('lich');
    await search.press('ArrowDown');
    assert(await search.getAttribute('aria-activedescendant'));
    await focus('#command-search');
    assert.deepEqual((await events()).filter(([, name]) => /surfaceIn|backdropIn|labelIn|opacity/.test(name)), []);
    await search.press('Escape');
    await focus('#find');

    await go('overview', 'all');
    const card = page.locator('[data-project-overview="ben-vam"]');
    await card.hover();
    const cardBefore = await card.boundingBox();
    await page.mouse.down();
    assert.equal(await card.evaluate(el => getComputedStyle(el).translate), 'none');
    assert.equal(await card.evaluate(el => getComputedStyle(el).boxShadow), 'none');
    assert(await card.evaluate(el => {
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'var(--tint)';
      el.append(probe);
      const expected = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return getComputedStyle(el).backgroundColor === expected;
    }), 'Pressed row must show the active background even under the mouse');
    assert.deepEqual(await card.boundingBox(), cardBefore);
    await page.mouse.up();
    await page.waitForURL(/#overview\?project=ben-vam$/);
    await state('h1.route-enter');
    await page.evaluate(() => render());
    assert.equal(await page.locator('h1.route-enter').count(), 0);

    await go('audit');
    await page.evaluate(() => scrollTo(0, 500));
    await page.waitForFunction(() => scrollY > 0);
    assert.equal((await page.locator('#header').boundingBox()).y, 0);
    assert.equal(await page.locator('html').evaluate(el => el.scrollWidth <= innerWidth), true);

    await go('map');
    const map = page.locator('[data-geo]');
    await map.locator('canvas').waitFor({state: 'visible'});
    assert.deepEqual(await activeMotion('[data-geo]'), []);
    const zoomIn = map.locator('.maplibregl-ctrl-zoom-in');
    const zoom = await page.evaluate(() => activeMaps[0].map.getZoom());
    await zoomIn.click();
    await page.waitForFunction(zoom => activeMaps[0].map.getZoom() > zoom, zoom);
    if (width >= 768) {
      await page.waitForFunction(() => !activeMaps[0].map.isMoving());
      const mapCanvas = await map.locator('canvas').elementHandle();
      const zoom = await page.evaluate(() => activeMaps[0].map.getZoom());
      await checkRail(false, () => page.keyboard.press('Control+b'));
      await checkRail(true, () => click('#toggle'));
      assert(await mapCanvas.evaluate(canvas => canvas.isConnected && activeMaps[0].map.getCanvas() === canvas));
      assert.equal(await page.evaluate(() => activeMaps[0].map.getZoom()), zoom);
      await mapCanvas.dispose();
    }
    assert(!await page.locator('body.rail,body.drawer').count());

    await go('ai', 'kenh-dong', 'AI-012');
    const video = page.locator('.ai-stage video');
    await video.waitFor({state: 'visible'});
    await page.waitForFunction(() => document.querySelector('.ai-stage video')?.readyState >= 1);
    assert.deepEqual(await activeMotion('.ai-stage'), []);
    await page.locator('[data-play]').click();
    await page.waitForFunction(() => !document.querySelector('.ai-stage video')?.paused);
    await page.locator('[data-play]').click();
    await page.waitForFunction(() => document.querySelector('.ai-stage video')?.paused);

    if (reducedMotion === 'reduce') assert.deepEqual(await events(), []);
    assert.deepEqual(errors, []);
    console.log(width + 'x' + height, theme, reducedMotion, 'OK');
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']});
  try {
    for (const [width, height] of [[1280, 800], [390, 844]]) {
      for (const theme of ['light', 'dark']) {
        for (const motion of ['no-preference', 'reduce']) await inspect(browser, width, height, theme, motion);
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
