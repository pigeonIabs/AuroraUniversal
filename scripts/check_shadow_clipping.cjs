// Called by build_xpi.py. A valid transparent marker can still paint into a
// clipped ancestor. Check the actual Firefox pixels outside every native edge.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const [styles, renderer] = JSON.parse(fs.readFileSync(0, 'utf8'));
// Use a local install or the pinned dependency from the release studio.
let playwright;
try {
  playwright = require.resolve('playwright', { paths: [__dirname, path.resolve(__dirname, '../release/studio')] });
} catch { process.exit(77); }
const { firefox } = require(playwright);
if (!fs.existsSync(firefox.executablePath())) process.exit(77);

const fixture = `<!doctype html>
<html class="cgpt-ambient-on cgpt-glass-user-messages" data-aurora-site="chatgpt">
<style>
  body { margin: 0 }
  main { height: 360px; overflow: auto; background: white }
  #wrapper { margin: 112px auto 500px; width: 340px }
  #transcript, #turn { position: relative }
  #turn { display: grid; gap: 86px; content-visibility: auto }
  #turn > section { height: 64px; overflow: hidden; border-radius: 20px }
</style>
<main class="thread-scroll-container">
  <div id="wrapper">
    <div id="transcript" data-thread-user-message-navigation-content>
      <div id="turn" data-turn-key="1">
        <section data-user-message-bubble></section>
        <section data-aurora-glass="true"></section>
      </div>
    </div>
  </div>
</main>`;

async function samplePixels(page) {
  // Allow IntersectionObserver, the scheduled paint and compositing to finish.
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });
  return page.evaluate(async png => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    const red = (x, y) => ctx.getImageData(x, y, 1, 1).data[0];
    const edges = [...document.querySelectorAll('section')].map(node => {
      const { left, top, right, bottom, width, height } = node.getBoundingClientRect();
      const x = left + width / 2, y = top + height / 2;
      return {
        hit: document.elementFromPoint(x, y) === node,
        size: [width, height],
        ink: [red(x, top - 4), red(right + 3, y), red(x, bottom + 3), red(left - 4, y)]
          .map(value => red(10, y) - value),
      };
    });
    return { edges, home: red(280, 176), footer: red(280, 316) };
  }, (await page.screenshot()).toString('base64'));
}

async function checkEdges(page, label) {
  const { edges: pixels } = await samplePixels(page);
  assert.equal(pixels.length, 2);
  for (const [index, { hit, size, ink }] of pixels.entries()) {
    const owner = label + (index ? ' card' : ' bubble');
    assert.ok(hit, owner + ' hit area changed');
    assert.deepEqual(size, [340, 64], owner + ' geometry changed');
    assert.ok(ink.every(delta => delta > 4), owner + ' lost shadow (top,right,bottom,left): ' + ink);
  }
}

async function checkMoves(page) {
  await page.evaluate(() => {
    document.body.innerHTML = `<style>
      #composer { position: fixed; left: 110px; top: 120px; width: 340px; height: 52px }
      #composer > div { height: 100%; border-radius: 26px }
      #composer[data-composer-utility-bar-variant="home"] > div,
      #composer[data-composer-utility-bar-variant="thread"] { box-shadow: var(--composer-layout-surface-shadow) }
      #composer[data-composer-utility-bar-variant="thread"] { top: 260px; border-radius: 26px }
    </style><div id="composer" data-composer-surface-variant="default" data-composer-utility-bar-variant="home">
      <div data-composer-body></div></div>`;
  });
  const ink = async () => {
    const { home, footer } = await samplePixels(page);
    return [home < 245, footer < 245];
  };
  assert.deepEqual(await ink(), [true, false], 'home composer shadow');
  await page.locator('#composer').evaluate(node => node.dataset.composerUtilityBarVariant = 'thread');
  assert.deepEqual(await ink(), [false, true], 'first message must retire the home shadow');
  await page.locator('#composer').evaluate(node => node.style.transform = 'translateY(-140px)');
  assert.deepEqual(await ink(), [true, false], 'same-size movement must update detached ink');
  await page.evaluate(() => {
    const portal = document.createElement('div');
    portal.innerHTML = '<div role="dialog" aria-modal="true"></div>';
    document.body.append(portal);
  });
  assert.deepEqual(await ink(), [false, false], 'covered shadows must stay behind a portal');
  await page.locator('[role="dialog"]').evaluate(node => node.parentElement.remove());
  assert.deepEqual(await ink(), [true, false], 'closing the dialog must restore the current shadow');
}

async function run() {
  const browser = await firefox.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 560, height: 360 } });
    await page.setContent(fixture);
    for (const content of styles) await page.addStyleTag({ content });
    await page.addScriptTag({ content: renderer });
    await page.evaluate(() => {
      document.querySelector('main').scrollTop = 32;
      window.shadows = AuroraExt.createGlassShadows({
        selectors: AuroraExt.shadowSelectors['chatgpt.com'], scrollContentShadows: true,
      });
      shadows.start();
    });
    await checkEdges(page, 'virtualized turn');
    assert.ok(await page.locator('#transcript > [data-aurora-shadow-plane]').count(),
      'Keep the native scrolling plane when the transcript is unclipped');
    await page.evaluate(() => {
      shadows.stop();
      document.querySelector('#wrapper').style.contain = 'paint';
      shadows.start();
    });
    await checkEdges(page, 'paint containment above transcript');
    await page.evaluate(() => {
      document.querySelector('main').scrollTop = 64;
    });
    await checkEdges(page, 'after scrolling');
    await page.evaluate(() => {
      document.querySelector('#wrapper').style.cssText = 'position: relative; overflow-x: hidden';
      document.querySelector('#transcript').removeAttribute('data-thread-user-message-navigation-content');
      shadows.refresh();
    });
    await checkEdges(page, 'non-scrolling overflow wrapper');
    await page.evaluate(() => {
      document.querySelector('main').style.position = 'relative';
      document.querySelector('#wrapper').style.contain = 'paint';
      document.querySelector('#transcript').setAttribute('data-thread-user-message-navigation-content', '');
      shadows.refresh();
    });
    await checkEdges(page, 'already scrolled host');
    assert.equal(await page.locator('main > [data-aurora-shadow-plane]').count(), 1,
      'A clipped transcript must not displace a safe outer scroll plane');
    const geometry = await page.evaluate(() => {
      shadows.stop();
      const main = document.querySelector('main');
      main.style.cssText = 'display:flex; flex-direction:column-reverse';
      document.querySelector('#wrapper').style.flex = 'none';
      main.scrollTop = -370;
      const initial = [main.scrollHeight, main.scrollTop];
      shadows.start();
      return initial;
    });
    await checkEdges(page, 'static reverse flex scroller');
    assert.equal(await page.locator('main > [data-aurora-shadow-plane]').count(), 1);
    assert.deepEqual(await page.locator('main').evaluate(el => [el.scrollHeight, el.scrollTop]), geometry);
    const reads = await page.locator('main').evaluate(async el => {
      // Scrolling alone should not require the renderer to chase each bubble.
      const bubble = el.querySelector('[data-user-message-bubble]');
      let count = 0;
      bubble.getBoundingClientRect = () => {
        count++;
        return Element.prototype.getBoundingClientRect.call(bubble);
      };
      for (let i = 0; i < 6; i++) {
        el.scrollTop -= 4;
        await new Promise(requestAnimationFrame);
      }
      delete bubble.getBoundingClientRect;
      return count;
    });
    assert.equal(reads, 0, 'reverse scrolling should use the native scroll plane');
    await checkEdges(page, 'reverse scrolling');
    // Firefox can ignore a content script's adopted sheets on a page-owned
    // shadow root. The second shadow must not flow below the first one.
    await page.evaluate(() => {
      shadows.stop();
      Object.defineProperty(ShadowRoot.prototype, 'adoptedStyleSheets', {
        configurable: true, get: () => [], set() {},
      });
      window.shadows = AuroraExt.createGlassShadows({
        selectors: AuroraExt.shadowSelectors['chatgpt.com'], scrollContentShadows: true,
      });
      shadows.start();
    });
    await checkEdges(page, 'extension without adopted shadow styles');
    await checkMoves(page);
    console.log('Firefox shadow clipping checks passed');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
