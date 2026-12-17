#!/usr/bin/env node
'use strict';

const { access, mkdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const clock = '2026-12-16T08:00:00+07:00';
const viewports = [{ width: 1280, height: 800 }, { width: 768, height: 1024 }, { width: 390, height: 844 }];
const themes = ['light', 'dark'];
const scopes = {
  all: { picker: 'Tất cả dự án', section: 'Dự án đã bàn giao' },
  'kenh-dong': { picker: 'Kênh Đông', section: 'Việc cần xử lý' },
};
const geometryTolerance = 0; // CSS pixels
const pixelTolerance = 1; // One 8-bit channel step for Chrome raster rounding
const anchors = {
  header: 'header',
  sidebar: '#sidebar',
  picker: '#picker',
  main: 'main',
  headings: 'main h1, main h2',
  panels: 'main section',
  map: 'main [data-geo]',
  footer: 'footer',
};

async function makeTile(page) {
  return Buffer.from(await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e7e4d9';
    ctx.fillRect(0, 0, 256, 256);
    for (let offset = 0; offset < 256; offset += 32) {
      ctx.fillStyle = '#d4d1c4';
      ctx.fillRect(offset, 0, 1, 256);
      ctx.fillRect(0, offset, 256, 1);
    }
    return canvas.toDataURL().split(',')[1];
  }), 'base64');
}

async function capture(browser, tile, input, viewport, theme, scope, outputPath) {
  const context = await browser.newContext({
    viewport, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: 'reduce',
    locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', serviceWorkers: 'block',
  });
  const errors = new Set();
  let tileRequests = 0;
  try {
    await context.route(/^https?:/, async route => {
      const url = new URL(route.request().url());
      if (/^mt[0-3]\.google\.com$/.test(url.hostname) && (url.pathname === '/vt' || url.pathname.startsWith('/vt/'))) {
        tileRequests++;
        await route.fulfill({
          contentType: 'image/png', body: tile, headers: { 'access-control-allow-origin': '*' },
        });
      } else {
        errors.add('Blocked external resource: ' + url.origin + url.pathname);
        await route.abort();
      }
    });
    await context.routeWebSocket(/.*/, socket => {
      errors.add('Blocked WebSocket: ' + new URL(socket.url()).origin);
      return socket.close();
    });

    const page = await context.newPage();
    page.on('pageerror', error => errors.add(error.message));
    page.on('requestfailed', request => {
      if (request.url().startsWith('file:') && request.failure()?.errorText !== 'net::ERR_ABORTED') {
        errors.add('Failed local resource: ' + request.url());
      }
    });
    await page.clock.setFixedTime(new Date(clock));
    const url = pathToFileURL(input);
    url.hash = 'overview?project=' + scope;
    await page.goto(url.href, { waitUntil: 'load', timeout: 15000 });
    await page.addStyleTag({ content: [
      '*, *::before, *::after { animation: none !important; transition: none !important;',
      'scroll-behavior: auto !important; caret-color: transparent !important; }',
    ].join(' ') });

    const root = page.locator('html');
    const initialTheme = await root.getAttribute('data-theme');
    if (initialTheme !== theme && ['light', 'dark'].includes(initialTheme)) {
      await page.getByRole('button', { name: 'Đổi giao diện' }).click({ timeout: 3000 });
      await page.mouse.move(0, 0);
    }

    const map = page.locator('main [data-geo]');
    try {
      await map.locator('canvas').waitFor({ state: 'attached', timeout: 5000 });
      await page.waitForFunction(() => !document.querySelector('main [data-geo][data-loading]'),
        undefined, { timeout: 10000 });
    } catch (error) {
      if (error.name !== 'TimeoutError') throw error;
      errors.add('Overview map did not finish rendering');
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
      const images = [...document.images].filter(img => img.getClientRects().length);
      await Promise.allSettled(images.map(img => img.decode()));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });

    const snapshot = await page.evaluate(selectors => {
      const normalize = text => text?.replace(/\s+/g, ' ').trim() ?? '';
      const text = selector => normalize(document.querySelector(selector)?.innerText);
      const box = element => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + scrollX, y: y + scrollY, width, height };
      };
      const visible = element => element.checkVisibility({ visibilityProperty: true });
      const html = document.documentElement;
      const main = document.querySelector('main');
      const mapError = document.querySelector('main .map-error');
      return {
        title: document.title,
        theme: html.dataset.theme,
        picker: text('#picker'),
        heading: text('main h1'),
        text: { header: text('header'), main: text('main'), footer: text('footer') },
        geometry: Object.fromEntries(Object.entries(selectors).map(([key, selector]) =>
          [key, [...document.querySelectorAll(selector)].filter(visible).map(box)])),
        overflow: {
          page: Math.max(html.scrollWidth, document.body.scrollWidth) - html.clientWidth,
          main: main ? main.scrollWidth - main.clientWidth : null,
        },
        mapError: mapError ? visible(mapError) : false,
        brokenImages: [...document.images].filter(img => visible(img) && !img.naturalWidth)
          .map(img => img.getAttribute('alt') || img.getAttribute('src')?.slice(0, 120)),
      };
    }, anchors);
    await page.screenshot({ path: outputPath, fullPage: true, animations: 'disabled', timeout: 15000 });

    if (snapshot.theme !== theme) errors.add('Expected ' + theme + ' theme');
    if (!snapshot.heading || !snapshot.picker.includes(scopes[scope].picker) ||
        !snapshot.text.main.includes(scopes[scope].section)) {
      errors.add('Expected overview content for ' + scope);
    }
    if (snapshot.overflow.page > 0 || snapshot.overflow.main > 0) {
      errors.add('Horizontal overflow');
    }
    if (!tileRequests || snapshot.mapError) errors.add('Overview map did not render with the tile fixture');
    if (snapshot.brokenImages.length) errors.add('Visible images failed to load');
    return { ...snapshot, tileRequests, errors: [...errors] };
  } finally {
    await context.close();
  }
}

function compareLayout(baseline, candidate) {
  const textDifferences = ['title', 'picker', 'heading'].filter(key => baseline[key] !== candidate[key]);
  for (const key of Object.keys(baseline.text)) {
    if (baseline.text[key] !== candidate.text[key]) textDifferences.push(key);
  }
  const geometryDifferences = [];
  for (const key of Object.keys(anchors)) {
    const left = baseline.geometry[key];
    const right = candidate.geometry[key];
    if (left.length !== right.length) {
      geometryDifferences.push({ anchor: key, baselineCount: left.length, candidateCount: right.length });
      continue;
    }
    for (const [index, box] of left.entries()) {
      const deltas = Object.fromEntries(Object.keys(box).map(edge => [edge, right[index][edge] - box[edge]]));
      if (Object.values(deltas).some(delta => Math.abs(delta) > geometryTolerance)) {
        geometryDifferences.push({ anchor: key, index, deltas });
      }
    }
  }
  return { textDifferences, geometryDifferences };
}

async function compareImages(page, baselinePath, candidatePath, diffPath) {
  const buffers = await Promise.all([readFile(baselinePath), readFile(candidatePath)]);
  const result = await page.evaluate(async ({ sources, tolerance }) => {
    const images = await Promise.all(sources.map(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    }));
    const dimensions = images.map(image => ({ width: image.naturalWidth, height: image.naturalHeight }));
    const width = Math.max(...dimensions.map(size => size.width));
    const height = Math.max(...dimensions.map(size => size.height));
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const [a, b] = images.map(image => {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, width, height).data;
    });
    const diff = ctx.createImageData(width, height);
    let changedPixels = 0;
    let significantPixels = 0;
    let maxChannelDifference = 0;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let offset = 0; offset < a.length; offset += 4) {
      const delta = Math.max(
        Math.abs(a[offset] - b[offset]),
        Math.abs(a[offset + 1] - b[offset + 1]),
        Math.abs(a[offset + 2] - b[offset + 2]),
        Math.abs(a[offset + 3] - b[offset + 3]),
      );
      if (delta) {
        changedPixels++;
        maxChannelDifference = Math.max(maxChannelDifference, delta);
        const pixel = offset / 4;
        const x = pixel % width;
        const y = Math.floor(pixel / width);
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        if (delta > tolerance) significantPixels++;
        diff.data.set(delta > tolerance ? [255, 0, 100, 255] : [255, 185, 0, 255], offset);
      } else {
        const gray = 140 + Math.round((a[offset] + a[offset + 1] + a[offset + 2]) / 9);
        diff.data.set([gray, gray, gray, 255], offset);
      }
    }
    ctx.putImageData(diff, 0, 0);
    return {
      dimensions, comparedPixels: width * height, changedPixels, significantPixels,
      changedPercent: 100 * changedPixels / (width * height), maxChannelDifference,
      bounds: changedPixels ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
      png: canvas.toDataURL().split(',')[1],
    };
  }, {
    sources: buffers.map(buffer => 'data:image/png;base64,' + buffer.toString('base64')),
    tolerance: pixelTolerance,
  });
  const { png, ...metrics } = result;
  await writeFile(diffPath, Buffer.from(png, 'base64'));
  return metrics;
}

async function run(baselineFile, candidateFile, outputDir) {
  await Promise.all([access(baselineFile), access(candidateFile)]);
  const { chromium } = require('playwright');
  await mkdir(outputDir, { recursive: true });
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--disable-background-networking', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const report = {
    baselineFile, candidateFile, browser: browser.version(), clock, geometryTolerance, pixelTolerance,
    mapFixture: 'Offline 256px grid for Google raster tiles',
    cases: [],
  };
  try {
    const canvas = await browser.newPage();
    const tile = await makeTile(canvas);
    for (const viewport of viewports) {
      for (const theme of themes) {
        for (const scope of Object.keys(scopes)) {
          const name = [viewport.width + 'x' + viewport.height, theme, scope].join('-');
          const files = Object.fromEntries(['baseline', 'candidate', 'diff'].map(key => [key, name + '-' + key + '.png']));
          const [baselinePath, candidatePath, diffPath] = Object.values(files).map(file => path.join(outputDir, file));
          try {
            const baseline = await capture(browser, tile, baselineFile, viewport, theme, scope, baselinePath);
            const candidate = await capture(browser, tile, candidateFile, viewport, theme, scope, candidatePath);
            const pixels = await compareImages(canvas, baselinePath, candidatePath, diffPath);
            const layout = compareLayout(baseline, candidate);
            const passed = !baseline.errors.length && !candidate.errors.length && !pixels.significantPixels &&
              !layout.textDifferences.length && !layout.geometryDifferences.length;
            report.cases.push({ name, passed, files, baseline, candidate, pixels, ...layout });
            console.log(name, passed ? 'PASS' : 'FAIL', pixels.significantPixels + ' changed px above tolerance',
              [...new Set([...baseline.errors, ...candidate.errors])].join(', '));
          } catch (error) {
            report.cases.push({ name, passed: false, error: error.message });
            console.error(name, 'ERROR', error.message);
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
  report.passed = report.cases.every(result => result.passed);
  const reportPath = path.join(outputDir, 'parity.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(reportPath);
  process.exitCode = report.passed ? 0 : 1;
}

const args = process.argv.slice(2);
if (args.length !== 3) {
  console.error('Usage: node check-parity.cjs <B-Unslop.html> <new.html> <outputDir> (requires Playwright and Google Chrome)');
  process.exitCode = 2;
} else {
  run(...args.map(argument => path.resolve(argument))).catch(error => {
    console.error(error.message);
    process.exitCode = 2;
  });
}
