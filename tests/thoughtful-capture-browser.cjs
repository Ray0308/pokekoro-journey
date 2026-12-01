'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { spawn } = require('node:child_process');
const server = spawn('python', ['-m', 'http.server', '8899', '--bind', '127.0.0.1'], {
  cwd: require('node:path').resolve(__dirname, '..'),
  stdio: 'ignore',
});
(async () => {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 664 },
      reducedMotion: 'reduce',
      ignoreHTTPSErrors: true,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(process.env.PUBLIC_URL || 'http://127.0.0.1:8899');
    await page.waitForFunction(() => $('#boot-screen').hidden);
    await page.evaluate(() => {
      state.opening.stage = 'complete';
      document.dispatchEvent(new CustomEvent('title:start'));
    });
    for (const [mode, ballId, roll, expected, percent, clears] of [
      ['timed', 'normal', 0.6, false, 40, 0],
      ['thoughtful', 'normal', 0.6, true, 65, 0],
      ['thoughtful', 'normal', 0.7, false, 65, 0],
      ['thoughtful', 'super', 0.84, true, 85, 0],
      ['thoughtful', 'super', 0.86, false, 85, 0],
      ['thoughtful', 'hyper', 0.98, true, 99, 0],
      ['thoughtful', 'master', 0.999, true, 100, 0],
      ['thoughtful', 'type-0', 0.6, true, 65, 0],
      ['thoughtful', 'type-6', 0.98, true, 99, 0],
      ['thoughtful', 'normal', 0.68, true, 70, 5],
    ]) {
      await page.evaluate(
        ({ mode, clears }) => {
          for (const d of document.querySelectorAll('dialog[open]')) d.close();
          busy = false;
          capturePending = false;
          $('#puzzle-mode').value = mode;
          $('#puzzle-mode').dispatchEvent(new Event('change'));
          state.opening.stage = 'complete';
          state.mapId = 'viridian';
          state.tour = 2;
          state.clearedMaps = ['pewter-gym'];
          state.trainerWins = {};
          state.party = [1, 4, 7];
          state.owned = [...state.party];
          state.balls = 5;
          state.super = 5;
          state.hyper = 5;
          state.master = 5;
          state.typeBalls = Array(18).fill(5);
          state.hallOfFame.count = clears;
          openBattle(false, false);
          $('#encounter').close();
          battle.m = POKEDEX[24];
          battle.hp = 0;
          battle.damage = battle.total;
          battle.victory = true;
          maxCombo = 0;
          endBattle(true);
          // Capture is tied to the completed battle, not to later preferences.
          $('#puzzle-mode').value = mode === 'thoughtful' ? 'timed' : 'thoughtful';
          $('#puzzle-mode').dispatchEvent(new Event('change'));
        },
        { mode, clears },
      );
      const base = await page.evaluate(() => battle.captureBase);
      assert.equal(base, mode === 'thoughtful' ? 0.65 : 0.4);
      const preview = await page.evaluate(
        (ballId) =>
          Math.round(
            ballCatchChance(
              [...BALLS, ...TYPE_BALLS].find((b) => b.id === ballId),
              battle.captureBase,
              battle.m,
              state,
            ) * 100,
          ),
        ballId,
      );
      assert.equal(preview, percent);
      assert.match(
        await page.locator('#normal small').innerText(),
        new RegExp(mode === 'timed' ? '40%' : clears ? '70%' : '65%'),
      );
      await page.evaluate(
        ({ ballId, roll }) => {
          Math.random = () => roll;
          void catchMon(ballId, 0);
        },
        { ballId, roll },
      );
      await page.locator('.swipe-ball').press('Enter');
      await page.waitForFunction(
        () => !capturePending && !document.querySelector('#capture-gesture'),
      );
      assert.equal(
        await page.evaluate(() => state.owned.includes(25)),
        expected,
        `${mode} ${ballId} roll ${roll}`,
      );
      assert.equal(
        await page.evaluate(() => battle.captureBase),
        base,
        'no double assist after selection/throw',
      );
      assert.equal(
        await page.evaluate(
          (ballId) =>
            captureBallStock(
              [...BALLS, ...TYPE_BALLS].find((b) => b.id === ballId),
              state,
            ),
          ballId,
        ),
        4,
        'one ball spent',
      );
      console.log('PASS displayed and thrown capture', mode, ballId, percent, roll, expected);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  server.kill();
  process.exitCode = 1;
});
