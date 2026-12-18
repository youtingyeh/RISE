import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// Exercise the built-in guest UI without a live account, external scripts or network.
const root = new URL('../../', import.meta.url);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/rpc/rise_site_features')) {
      return route.fulfill({status:404,json:{code:'PGRST202'}});
    }
    if (url.origin !== 'https://rise.test' || !/^\/[\w-]+\.(html|css|js)$/.test(url.pathname)) {
      return route.abort();
    }
    if (url.pathname === '/auth-config.js') {
      return route.fulfill({contentType:'application/javascript', body:'window.RISE_AUTH_CONFIG={};'});
    }
    return route.fulfill({path:fileURLToPath(new URL(url.pathname.slice(1),root))});
  });
  page.setDefaultTimeout(5000);
  await page.goto('https://rise.test/index.html');
  await page.locator('.rise-concept-link.math').waitFor();
  assert.equal(await page.locator('.rise-concept-link').count(),3);
  assert.equal(await page.locator('#question-demo + .rise-concept-band').count(),1);
  const menu = page.locator('.menu-button');
  const nav = page.locator('#main-nav');
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:850});
    const overflows = await page.locator('.site-header, .rise-hero, .rise-concept-band, .rise-prompt-card, .rise-welcome, .rise-model').evaluateAll(
      nodes => nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className)
    );
    assert.deepEqual(overflows,[], 'Horizontal overflow at '+width+': '+overflows);
    assert.equal(await menu.isVisible(),width<=900);
    assert.equal(await nav.isVisible(),width>900);
    if (width<=900) {
      await menu.click();
      assert(await nav.isVisible());
      await page.keyboard.press('Escape');
      assert(!await nav.isVisible());
    }
    console.log('PASS home layout '+width+'px');
  }
  const knot = page.locator('#rise-knot');
  const image = () => knot.evaluate(canvas => canvas.toDataURL());
  await knot.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const c=document.querySelector('#rise-knot');
    return c.width===c.clientWidth && c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x>0);
  });
  const before = await image();
  await knot.press('ArrowRight');
  await page.waitForFunction(previous => document.querySelector('#rise-knot').toDataURL()!==previous,before);
  await page.locator('.knot-reset').click();
  await page.waitForFunction(previous => document.querySelector('#rise-knot').toDataURL()===previous,before);
  const next = page.getByRole('button',{name:'下一個模型'});
  const previous = page.getByRole('button',{name:'上一個模型'});
  const title = page.locator('.model-title');
  const play = page.locator('.model-play');
  const waitForChange = old => page.waitForFunction(value =>
    document.querySelector('#rise-knot').toDataURL()!==value,old);
  async function checkRotation() {
    const initial=await image();
    await knot.press('ArrowLeft');
    await waitForChange(initial);
    await page.locator('.knot-reset').click();
    await page.waitForFunction(value=>document.querySelector('#rise-knot').toDataURL()===value,initial);
  }
  assert.equal(await title.textContent(),'數學三葉結');
  assert(!await play.isVisible());
  await next.click();
  assert.equal(await title.textContent(),'物理黑洞吸積盤');
  await waitForChange(before);
  await checkRotation();
  const angle=page.getByRole('slider',{name:'觀察傾角'});
  const spin=page.getByRole('slider',{name:'黑洞無因次自旋'});
  assert.equal(await angle.inputValue(),'80');
  assert.equal(await spin.inputValue(),'0.6');
  for(const deg of [0,45,90,80]){
    const old=await image();
    await page.locator('[data-tilt="'+deg+'"]').click();
    await waitForChange(old);
    assert.equal(await angle.inputValue(),String(deg));
  }
  const reading=page.locator('.disk-reading');
  const zoom=page.locator('.disk-zoom');
  const {width:w,height:h}=await knot.boundingBox();
  for(const [sign,label] of [[-1,'藍移'],[1,'紅移']]){
    await knot.hover({position:{x:w*(.5+sign*.16),y:h*.5-sign*w*.05}});
    assert.match(await reading.textContent(),new RegExp(label+'.*g = .*\\n盤面 .* K → 觀測 .* K'));
  }
  const close=await image();
  await zoom.click();
  await waitForChange(close);
  assert.equal(await page.locator('[data-field]').textContent(),'320');
  const wide=await image();
  await zoom.click();
  await waitForChange(wide);
  assert.equal(await image(),close);
  const spinning=await image();
  await spin.press('Home');
  await waitForChange(spinning);
  assert.equal(await spin.inputValue(),'0');
  await spin.press('End');
  assert.equal(await spin.inputValue(),'0.95');
  await page.locator('.knot-reset').click();
  assert.equal(await spin.inputValue(),'0.95','view reset preserves spin');
  const still=await image();
  await play.click();
  await waitForChange(still);
  await play.click();
  assert.equal(await play.textContent(),'播放流動');
  const disk=await image();
  await next.click();
  assert.equal(await title.textContent(),'化學富勒烯 C₆₀');
  assert.equal(await play.textContent(),'標示六角形');
  await waitForChange(disk);
  assert(!await angle.isVisible());
  assert(!await reading.isVisible());
  assert(!await zoom.isVisible());
  const pentagons=await image();
  await play.click();
  await waitForChange(pentagons);
  assert.equal(await play.textContent(),'標示五角形');
  await play.click();
  await page.waitForFunction(value=>document.querySelector('#rise-knot').toDataURL()===value,pentagons);
  await checkRotation();
  await next.click();
  assert.equal(await title.textContent(),'數學三葉結');
  await previous.click();
  assert.equal(await title.textContent(),'化學富勒烯 C₆₀');
  await previous.press('ArrowRight');
  assert.equal(await title.textContent(),'數學三葉結');
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:850});
    for (const subject of ['physics','chemistry','math']) {
      await next.click();
      assert.equal(await page.locator('.rise-model').getAttribute('data-model'),subject);
      assert(await page.locator('.rise-model, .model-picker, .model-tools, .kerr-panel, .kerr-sliders, .kerr-views, .disk-readout, .disk-notes, #model-description').evaluateAll(
        nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1)),subject+' model overflow at '+width);
    }
  }
  console.log('PASS Kerr frequency shifts, zoom, viewing angles and spin, three subject models, playback, rotation, reset, keyboard and responsive controls');
  await page.locator('.rise-jump').click();
  await page.locator('[data-note="analysis"]').click();
  assert.equal(await page.locator('[data-note="analysis"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-series-step]').click();
  assert.equal(await page.locator('[data-series-count]').textContent(),'2');
  const sum = page.locator('[data-series-sum="geometric"]');
  assert.equal(await sum.textContent(),'1.5');
  const advance = n => page.locator('[data-series-step]').evaluate((button, steps) => {
    for (let i = 0; i < steps; i++) button.click();
  }, n);
  await advance(14);
  assert.equal(await sum.textContent(),'1.999969482421875');
  await advance(48);
  assert.equal(await sum.textContent(),'1.999999999999999999891579782751449556599254719913005828857421875');
  assert(await page.locator('[data-series-step]').isDisabled());
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:850});
    assert(await page.locator('.rise-series, .rise-series-row, [data-series-sum]').evaluateAll(
      nodes => nodes.every(el => el.scrollWidth <= el.clientWidth + 1)
    ), 'Partial sum overflow at '+width);
  }
  await page.locator('[data-series-reset]').click();
  assert.equal(await sum.textContent(),'1');
  console.log('PASS inquiry before sciences, exact 16- and 64-term sums, responsive wrapping');
  assert.equal(await page.locator('[data-series-count]').textContent(),'1');
  assert.deepEqual(errors,[]);
  console.log('PASS knot rotation, reset, feedback and partial sums');
} finally {
  await browser.close();
}
