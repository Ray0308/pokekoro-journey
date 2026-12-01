'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { spawn } = require('node:child_process');
const server = spawn('python', ['-m', 'http.server', '8898', '--bind', '127.0.0.1'], {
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
      { width: 393, height: 852 },
      { width: 390, height: 664 },
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      const p = await browser.newPage({
        viewport,
        hasTouch: true,
        reducedMotion: 'reduce',
        ignoreHTTPSErrors: true,
      });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      let artRequests = 0;
      await p.route('**/assets/pokemon/official-artwork/609.svg*', async (route) => {
        artRequests++;
        if (artRequests <= 2) await route.abort();
        else await route.continue();
      });
      await p.goto(process.env.PUBLIC_URL || 'http://127.0.0.1:8898');
      await p.waitForFunction(() => $('#boot-screen').hidden);
      await p.evaluate(() => {
        state.opening.stage = 'complete';
        state.owned = [7, 80, 196, 160, 97, 126];
        state.party = [...state.owned];
        document.dispatchEvent(new CustomEvent('title:start'));
        $('#puzzle-mode').value = 'thoughtful';
        $('#puzzle-mode').dispatchEvent(new Event('change'));
        state.mapId = 'indigo-lorelei';
        openBattle(true, false);
        $('#encounter').close();
        $('#battle').showModal();
        battle.roundStarted = true;
        battle.m = POKEDEX[608];
        $('#enemyimg').src = pokemonPortrait(609);
        $('#enemyname').textContent = battle.m.label;
        updateHP();
        PokekoroTurns.prepare();
        fitBattle();
      });
      await p.waitForFunction(
        () =>
          $('#enemyimg').complete &&
          $('#enemyimg').naturalWidth > 0 &&
          $('#enemyimg').getAttribute('src').includes('609.svg?pokemon-retry=2'),
      );
      assert.equal(
        artRequests,
        3,
        'two failed requests recover actual 609 art, rather than permanent number',
      );
      const ids = await p.evaluate(() => {
        window.visualGoals = new Map();
        for (let i = 0; i < 100; i++) {
          const plan = ThoughtfulPuzzleRules.create({
            trainer: true,
            boss: true,
            pool: battle.puzzleTypes,
            rng: () => i / 100,
          });
          window.visualGoals.set(plan.goal.id, plan);
        }
        return [...window.visualGoals.keys()];
      });
      assert.equal(ids.length, 10);
      for (const id of ids) {
        await p.evaluate((id) => {
          battle.thoughtful = window.visualGoals.get(id);
          PokekoroThoughtful.render();
          fitBattle();
        }, id);
        await p.waitForTimeout(40);
        const layout = await p.evaluate(() => {
          const a = $('#thoughtful-panel').getBoundingClientRect(),
            b = $('#board').getBoundingClientRect(),
            g = $('#thoughtful-goal');
          return {
            overlap:
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
            overflow: g.scrollWidth > g.clientWidth + 1,
            plain: g.querySelector('.goal-words').textContent,
            boardBottom: b.bottom,
            boardWidth: b.width,
          };
        });
        assert.equal(layout.overlap, false, id + ' panel/board overlap');
        assert.equal(layout.overflow, false, id + ' goal overflow');
        assert(/[0-9]/.test(layout.plain), id + ' must show the required number');
        assert(/[ぁ-ゖ]/.test(layout.plain), id + ' must explain in hiragana');
        assert(!/[一-龯]/.test(layout.plain), id + ' must not require kanji');
        assert(layout.boardWidth >= 170, id + ' board too small for a child');
        assert(layout.boardBottom <= viewport.height + 1, id + ' board remains visible');
        const snapshot = await p.evaluate(() => JSON.stringify(battle.thoughtful));
        await p.locator('#thoughtful-demo').tap();
        assert.equal(
          await p.evaluate(() => JSON.stringify(battle.thoughtful)),
          snapshot,
          'demo spends no moves/gauge or reward',
        );
      }
      await p.waitForFunction(() => !$('#thoughtful-panel').classList.contains('show-goal-demo'));
      await p.evaluate(() => {
        const plan = window.visualGoals.get('types2');
        battle.thoughtful = plan;
        ThoughtfulPuzzleRules.record(plan, 4, plan.pool[0]);
        ThoughtfulPuzzleRules.record(plan, 4, plan.pool[1]);
        PokekoroThoughtful.render();
        fitBattle();
      });
      assert.match(await p.locator('.goal-words').innerText(), /ちがうマーク ×2/);
      assert.match(await p.locator('.goal-progress').innerText(), /できた/);
      assert.match(await p.locator('#thoughtful-choices').innerText(), /こうげき ×1.5/);
      assert.match(await p.locator('#clock').innerText(), /あと1かい/);
      await p.screenshot({ path: `/tmp/thoughtful-visual-${viewport.width}.png` });
      // A permanent failure terminates after a bounded number of retries, with no request loop.
      await p.route('**/assets/pokemon/official-artwork/608.svg*', (route) => route.abort());
      await p.evaluate(() => {
        $('#enemyimg').src = pokemonPortrait(608);
      });
      await p.waitForFunction(() =>
        $('#enemyimg').getAttribute('src').startsWith('data:image/svg+xml,'),
      );
      assert.deepEqual(errors, []);
      console.log(
        'PASS ten clear goals, actual board symbols, hiragana and numeric goals, demo atomicity, 609 retry recovery and bounded permanent failure',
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
