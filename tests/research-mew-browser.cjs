'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { spawn } = require('node:child_process');
const server = spawn('python', ['-m', 'http.server', '8900', '--bind', '127.0.0.1'], {
  cwd: require('node:path').resolve(__dirname, '..'),
  stdio: 'ignore',
});
(async () => {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  try {
    for (const viewport of [
      { width: 390, height: 664 },
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      const p = await browser.newPage({
        viewport,
        hasTouch: true,
        reducedMotion: viewport.width === 390 ? 'no-preference' : 'reduce',
        ignoreHTTPSErrors: true,
      });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(process.env.PUBLIC_URL || 'http://127.0.0.1:8900');
      await p.waitForFunction(() => $('#boot-screen').hidden);
      await p.waitForFunction(() => !!window.PokekoroDebug);
      await p.evaluate(() => {
        state.opening.stage = 'complete';
        state.party = [1, 4, 7];
        state.owned = [1, 4, 7];
        state.clearedMaps = ['pewter-gym'];
        state.hallOfFame.researchIntroduced = true;
        state.mapId = 'pewter-gym';
        state.pos = 3;
        state.pendingMapId = null;
        state.mapReturn = null;
        state.research = ResearchRules.normalize({
          active: { id: 44, mapId: 'pewter-gym', pos: 4, pokemonId: 150, left: 1, phase: 'active' },
        });
        document.dispatchEvent(new CustomEvent('title:start'));
        window.PokekoroDebug = { ...PokekoroDebug, diceValue: () => 6 };
        render();
        save();
      });
      await p.waitForFunction(() => !mapArtLoading);
      await p.locator('#roll').tap();
      await p.waitForSelector('.research-mew-help');
      assert.equal(await p.locator('.research-mew-help img').getAttribute('alt'), 'ミュウ');
      assert.equal(await p.locator('.mew-die').first().getAttribute('data-value'), '6');
      assert.equal(await p.locator('.mew-die').last().getAttribute('data-value'), '1');
      const pending = await p.evaluate(() => JSON.stringify(state.research.active.pending));
      assert.equal(await p.evaluate(() => state.research.active.left), 0);
      const rect = await p.locator('.mew-help-card').boundingBox();
      assert(rect.y >= 0 && rect.y + rect.height <= viewport.height);
      await p.screenshot({ path: `/tmp/research-mew-${viewport.width}.png` });
      // Mid-effect reload restores the committed 6->1 roll, with no extra deadline cost.
      await p.reload();
      await p.waitForFunction(() => $('#boot-screen').hidden);
      await p.waitForFunction(() => !!window.PokekoroDebug);
      await p.evaluate(() => document.dispatchEvent(new CustomEvent('title:start')));
      assert.equal(await p.evaluate(() => JSON.stringify(state.research.active.pending)), pending);
      await p.locator('#research-resume').tap();
      await p.waitForFunction(() => battle?.researchMissionId === 44 && $('#encounter').open);
      assert.equal(await p.evaluate(() => state.pos), 4);
      assert.equal(await p.evaluate(() => state.research.active.left), 0);
      assert.equal(await p.evaluate(() => state.research.active.phase), 'encounter');
      assert.equal(await p.locator('#dice').getAttribute('data-value'), '1');
      assert.equal(await p.locator('.research-mew-help').count(), 0);
      assert.equal(await p.evaluate(() => state.research.completed), 0);
      assert.deepEqual(errors, []);
      console.log(
        'PASS Mew raw6->1 effect, visible card, reload-stable saved correction, last-roll arrival, single deadline cost',
        viewport,
      );
      await p.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  server.kill();
  process.exitCode = 1;
});
