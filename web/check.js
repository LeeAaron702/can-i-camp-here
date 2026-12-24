#!/usr/bin/env node
/* One-off visual check with Playwright. Usage: node web/check.js [port] [outDir]
   Serve web/dist first: (cd web/dist && python3 -m http.server 8765) */
'use strict';
var path = require('path');
var { chromium } = require('playwright');
var port = process.argv[2] || '8765';
var out = process.argv[3] || path.join(__dirname, 'shots');
require('fs').mkdirSync(out, { recursive: true });
(async function () {
  var browser = await chromium.launch();
  var problems = [];
  var sizes = [{ n: 'phone', width: 390, height: 844, touch: true }, { n: 'laptop', width: 1440, height: 900 }];
  for (var s of sizes) for (var scheme of ['light', 'dark']) {
    var tag = s.n + '-' + scheme;
    var ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, colorScheme: scheme, deviceScaleFactor: s.touch ? 3 : 1, hasTouch: !!s.touch });
    var page = await ctx.newPage();
    page.on('console', function (m) { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) problems.push(tag + ' console: ' + m.text()); });
    page.on('pageerror', function (e) { problems.push(tag + ' pageerror: ' + e.message); });
    var t0 = Date.now();
    await page.goto('http://127.0.0.1:' + port + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(function () { return document.getElementById('loading').hidden; }, null, { timeout: 60000 });
    console.log(tag, 'loaded in', Date.now() - t0, 'ms');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, tag + '-1-start.png') });
    var word = function () { return page.$eval('#verdict .v-word', function (n) { return n.textContent; }); };
    var box = await page.locator('#map').boundingBox();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.45);
    await page.waitForTimeout(300);
    console.log(tag, 'map click ->', await word(), '|', await page.inputValue('#lat'), await page.inputValue('#lon'));
    await page.screenshot({ path: path.join(out, tag + '-2-click.png') });
    await page.fill('#lat', '37.5'); await page.fill('#lon', '-116.2'); await page.press('#lon', 'Enter');
    await page.waitForTimeout(700);
    console.log(tag, 'typed 37.5,-116.2 ->', await word());
    await page.fill('#lat', '44'); await page.fill('#lon', '-110'); await page.click('#check');
    await page.waitForTimeout(700);
    console.log(tag, 'outside ->', await word(), '|', await page.$eval('#verdict .notice', function (n) { return n.textContent; }).catch(function () { return 'NO NOTICE'; }));
    await page.fill('#lat', 'abc'); await page.click('#check');
    console.log(tag, 'bad input ->', await page.textContent('#coorderr'));
    var buttons = await page.locator('#examples button').all();
    for (var i = 0; i < buttons.length; i++) {
      await buttons[i].click();
      await page.waitForTimeout(700);
      console.log(tag, 'example', await buttons[i].textContent(), '->', await word(), '|', await page.$eval('#verdict .facts dd', function (n) { return n.textContent; }));
      if (i === 3) {
        await page.screenshot({ path: path.join(out, tag + '-3-lovell-map.png') });
        if (await page.locator('#staystart').count()) await page.click('#staystart');
        await page.waitForTimeout(200);
        console.log(tag, 'stay ->', await page.$eval('#verdict .clock .day', function (n) { return n.textContent; }).catch(function () { return 'NO CLOCK'; }));
        await page.locator('#verdict').scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(out, tag + '-4-lovell-card.png'), fullPage: true });
      }
    }
    await page.focus('#map');
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('+'); await page.keyboard.press('-'); await page.keyboard.press('-'); await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    console.log(tag, 'keyboard pin ->', await word());
    await page.click('#zfit'); await page.waitForTimeout(700);
    await page.evaluate(function () { window.scrollTo(0, 0); });
    await page.screenshot({ path: path.join(out, tag + '-5-fit.png') });
    var overflow = await page.evaluate(function () { return document.documentElement.scrollWidth - document.documentElement.clientWidth; });
    if (overflow > 0) problems.push(tag + ' sideways scroll: ' + overflow + 'px');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(function () { return document.getElementById('loading').hidden; });
    console.log(tag, 'after reload ->', await word(), '|', await page.inputValue('#lat'), '|', await page.$eval('#verdict .clock .day', function (n) { return n.textContent; }).catch(function () { return 'no clock'; }));
    await ctx.close();
  }
  await browser.close();
  console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'no script errors, no sideways scroll');
})().catch(function (e) { console.error(e); process.exit(1); });
