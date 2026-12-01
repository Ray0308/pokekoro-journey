'use strict';
// モードは戦闘開始時に固定し、途中の切替・リフレッシュで手数を戻さない。
(() => {
  const rules = ThoughtfulPuzzleRules;
  const key = 'pokekoro-puzzle-mode-v1';
  const select = $('#puzzle-mode');
  let mode = 'timed';
  const recent = [];
  let demoTimer = 0;
  let speech = null;
  try {
    if (localStorage.getItem(key) === 'thoughtful') mode = 'thoughtful';
  } catch {
    /* 保存不可でもメモリ上で遊べる。 */
  }
  select.value = mode;
  select.onchange = () => {
    mode = select.value === 'thoughtful' ? 'thoughtful' : 'timed';
    try {
      localStorage.setItem(key, mode);
    } catch {
      /* 設定保存は任意。 */
    }
  };
  const panel = document.createElement('section');
  panel.id = 'thoughtful-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'えで みる おだい');
  panel.innerHTML =
    '<div class="thoughtful-heading"><div id="thoughtful-moves" aria-label="のこりの て"></div><button id="thoughtful-demo" type="button" aria-label="おだいの おてほん">👆<small>おてほん</small></button><button id="thoughtful-hint" type="button">💡<small>ヒント</small></button></div><div id="thoughtful-goal" role="status" aria-live="polite"></div><div id="thoughtful-choices" aria-label="ごほうび"></div>';
  $('.puzzle-stage').before(panel);
  const active = () => !!battle?.thoughtfulMode;
  function init(current) {
    current.thoughtfulMode = mode === 'thoughtful' && !!current.combat;
    $('#battle').classList.toggle('thoughtful-battle', current.thoughtfulMode);
    stopDemo();
    current.thoughtful = null;
    prepare();
  }
  function prepare() {
    if (!active()) {
      render();
      return;
    }
    const round = battle.combat.turn + 1;
    if (!battle.thoughtful || battle.thoughtful.round !== round) {
      stopDemo();
      battle.thoughtful = rules.create({
        trainer: battle.trainer,
        boss: battle.boss,
        pool: battle.puzzleTypes.filter(
          (type) =>
            partyTypePower(PokekoroTurns.aliveParty(), type, battle.m) > 0 &&
            battleTypeMultiplier(type, battle) > 0,
        ),
        recent,
        round,
      });
    }
    if (battle.thoughtful && recent.at(-1) !== battle.thoughtful.goal.id) {
      recent.push(battle.thoughtful.goal.id);
      if (recent.length > 3) recent.shift();
    }
    render();
  }
  function gem(type, done = false) {
    const cell = TYPE_SYMBOL_CELLS[type] ?? 0;
    return `<span class="goal-gem ${done ? 'goal-done' : ''}" style="--gem:${colors[type]};--sx:${(cell % 6) * 20}%;--sy:${Math.floor(cell / 6) * 50}%"><i></i></span>`;
  }
  function goalPicture(plan) {
    const goal = plan.goal,
      h = plan.history,
      sample = h.at(-1)?.type ?? plan.pool[0] ?? 0;
    const chain = (n, type, done) =>
      `<span class="goal-chain ${done ? 'goal-complete' : ''}">${Array.from({ length: n }, () => gem(type, done)).join('')}<b>${done ? '✓' : ''}</b></span>`;
    let picture;
    switch (goal.kind) {
      case 'total':
        picture = `<span class="goal-stars">${Array.from({ length: goal.target }, (_, i) => `<i class="${i < plan.total ? 'filled' : ''}">★</i>`).join('')}</span>`;
        break;
      case 'longTwice':
        picture = [0, 1]
          .map((i) => chain(4, sample, i < plan.longCount))
          .join('<span class="goal-separator">＋</span>');
        break;
      case 'repeat':
        picture = [0, 1]
          .map((i) => chain(3, goal.type, i < rules.progress(plan)))
          .join('<span class="goal-separator">＋</span>');
        break;
      case 'target':
        picture = chain(goal.target, goal.type, rules.achieved(plan));
        break;
      case 'types':
        picture = `<span class="goal-different">${Array.from({ length: goal.target }, (_, i) => gem(plan.types[i] ?? plan.pool.filter((t) => !plan.types.includes(t))[i - plan.types.length] ?? sample, i < plan.types.length)).join('<b>≠</b>')}</span>`;
        break;
      case 'grow':
        picture = [3, 4, 5]
          .map((n, i) => chain(n, h[i]?.type ?? sample, !!h[i] && h[i].count >= n))
          .join('<span class="goal-separator">➜</span>');
        break;
      case 'alternate':
        picture = `<span class="goal-alternate">${[0, 1, 2].map((i) => gem(h[i]?.type ?? plan.pool[i % 2], i < rules.progress(plan))).join('<b>➜</b>')}</span>`;
        break;
      default:
        picture = chain(goal.target, sample, rules.achieved(plan));
    }
    return `<span class="goal-picture" data-goal-kind="${goal.kind}" aria-hidden="true">${picture}</span><span class="goal-award" aria-hidden="true">${rules.achieved(plan) ? '🌟' : '☆'}</span>`;
  }
  const hiragana = (text) =>
    text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  function goalWords(plan) {
    const g = plan.goal,
      type = hiragana(types[g.type] || 'マーク');
    switch (g.kind) {
      case 'target':
        return {
          recipe: `${gem(g.type)}<b>×${g.target}</b>`,
          detail: `${type}を ${g.target}こ つなごう`,
          unit: 'こ',
        };
      case 'repeat':
        return {
          recipe: `${gem(g.type)}<b>×3 を 2かい</b>`,
          detail: `${type}を 2かい つなごう`,
          unit: 'かい',
        };
      case 'longTwice':
        return {
          recipe: '<b>4こつなぐ ×2かい</b>',
          detail: '4こいじょうを 2かい',
          unit: 'かい',
        };
      case 'total':
        return {
          recipe: `<b>ぜんぶで ${g.target}こ</b>`,
          detail: `3かいで ${g.target}こ けそう`,
          unit: 'こ',
        };
      case 'types':
        return {
          recipe: `<b>ちがうマーク ×${g.target}</b>`,
          detail: `${g.target}しゅるい つなごう`,
          unit: 'しゅるい',
        };
      case 'grow':
        return {
          recipe: '<b>3こ → 4こ → 5こ</b>',
          detail: plan.used < 3 ? `つぎは ${plan.used + 3}こ つなごう` : 'この じゅんに つなごう',
          unit: 'かい',
        };
      case 'alternate':
        return {
          recipe: '<b>べつのマークで 3かい</b>',
          detail: 'まいかい べつのマーク',
          unit: 'かい',
        };
      default:
        return {
          recipe: `<b>すきなマーク ×${g.target}</b>`,
          detail: `おなじ マークを ${g.target}こ つなごう`,
          unit: 'こ',
        };
    }
  }
  function stopDemo() {
    clearTimeout(demoTimer);
    panel.classList.remove('show-goal-demo');
    if (speech) {
      window.speechSynthesis?.cancel();
      speech = null;
    }
  }
  $('#thoughtful-demo').onclick = () => {
    if (!active() || drag) return;
    stopDemo();
    panel.classList.add('show-goal-demo');
    demoTimer = setTimeout(() => panel.classList.remove('show-goal-demo'), 2500);
    if (
      window.SpeechSynthesisUtterance &&
      window.speechSynthesis &&
      $('#sound-toggle').getAttribute('aria-pressed') !== 'false' &&
      (window.PokekoroAudioMix?.get('se') ?? 1) > 0
    ) {
      speech = new SpeechSynthesisUtterance(goalWords(battle.thoughtful).detail);
      speech.lang = 'ja-JP';
      speech.rate = 0.8;
      speech.volume = window.PokekoroAudioMix?.get('se') ?? 1;
      window.speechSynthesis.speak(speech);
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopDemo();
  });
  document.addEventListener('battle:prepare', stopDemo);
  $('#battle').addEventListener('close', stopDemo);
  function render() {
    panel.hidden = !active() || battle.phase === 'skills' || battle.phase === 'finished';
    if (!active()) {
      $('#clock').removeAttribute('aria-label');
      $('#puzzle-refresh').textContent = '↻ リフレッシュ';
      $('#puzzle-refresh').title = '時間は止めずに盤面を並べ直す';
      return;
    }
    const plan = battle.thoughtful;
    if (!plan) return;
    const count = rules.config.moves - plan.used;
    $('#clock').textContent = `あと${count}かい`;
    $('#clock').setAttribute('aria-label', `あと${count}かい`);
    $('#timebar').style.width = `${(count / rules.config.moves) * 100}%`;
    $('#thoughtful-moves').innerHTML =
      Array.from(
        { length: 3 },
        (_, i) =>
          `<span class="thoughtful-hand ${i < plan.used ? 'hand-used' : ''}" aria-hidden="true">${i < plan.used ? '✓' : '●'}</span>`,
      ).join('') + '<span class="thoughtful-attack" aria-hidden="true">➜ ⚔</span>';
    $('#thoughtful-moves').setAttribute('aria-label', `あと ${count}かい つなぐと こうげき`);
    const goal = $('#thoughtful-goal');
    const words = goalWords(plan),
      progress = Math.min(plan.goal.target, rules.progress(plan));
    goal.innerHTML = `<div class="goal-words"><div class="goal-recipe">${words.recipe}</div><p>${words.detail}</p><span class="goal-progress">${rules.achieved(plan) ? '✓ できた！' : `いま ${progress}/${plan.goal.target}${words.unit}`}</span></div><div class="goal-demo-picture"><small>おてほん</small>${goalPicture(plan)}</div>`;
    goal.setAttribute('aria-label', words.detail + (rules.achieved(plan) ? '。できた！' : ''));
    goal.classList.toggle('is-achieved', rules.achieved(plan));
    const choices = $('#thoughtful-choices');
    choices.replaceChildren();
    for (const choice of plan.boss ? ['power', 'gauge'] : ['power']) {
      const button = document.createElement(plan.boss ? 'button' : 'span');
      if (plan.boss) button.type = 'button';
      button.innerHTML =
        choice === 'power'
          ? '<small>ごほうび</small><strong>こうげき ×1.5</strong>'
          : '<small>ごほうび</small><strong>みんなの わざ ＋4</strong>';
      button.setAttribute(
        'aria-label',
        choice === 'power' ? 'ごほうび：こうげきが つよくなる' : 'ごほうび：なかまの わざが たまる',
      );
      button.dataset.thoughtfulChoice = choice;
      if (plan.boss) {
        button.setAttribute('aria-pressed', String(plan.choice === choice));
        button.disabled = battle.phase !== 'ready' || plan.used > 0;
        button.onclick = () => {
          if (battle.phase === 'ready' && rules.choose(plan, choice)) render();
        };
      }
      choices.append(button);
    }
    requestAnimationFrame(fitBattle);
    $('#thoughtful-hint').disabled = !running || preparing;
    $('#puzzle-refresh').textContent = '↻ ならべなおす';
    $('#puzzle-refresh').title = '手数を使わず盤面を並べ直す（お題と達成状況はそのまま）';
  }
  function ready() {
    render();
    if (!active()) return;
    $('#ready-overlay').innerHTML =
      '<strong>3かい つないで<br>こうげき！</strong><span>ゆっくり かんがえてね</span>';
    $('#puzzle-tip').textContent = 'ゆっくり つないでね';
    $('#start').textContent = '▶ はじめる';
  }
  function commit(count, type) {
    if (!active()) return;
    const plan = battle.thoughtful;
    const wasAchieved = rules.achieved(plan);
    if (!rules.record(plan, count, type)) return;
    if (!wasAchieved && rules.achieved(plan)) sfx('success');
    const result = rules.settle(plan);
    if (result) {
      if (result.multiplier > 1) {
        let total = 0;
        for (const type of Object.keys(battle.typeCharge)) {
          battle.typeCharge[type] = Math.round(battle.typeCharge[type] * result.multiplier);
          total += battle.typeCharge[type];
        }
        battle.damage = total;
      }
      if (result.gauge) {
        for (const member of battle.combat.members) {
          if (member.fainted) continue;
          member.gauge = Math.min(PokemonSkillRules.cost(member.id), member.gauge + result.gauge);
          if (member.gauge === PokemonSkillRules.cost(member.id)) member.gaugeProgress = 0;
        }
      }
      updateCharge();
      render();
      void resolveAttack();
    } else render();
  }
  $('#thoughtful-hint').onclick = () => {
    if (!active() || !running || preparing || drag) return;
    const preferred = battle.puzzleTypes.filter(
      (type) =>
        partyTypePower(PokekoroTurns.aliveParty(), type, battle.m) > 0 &&
        battleTypeMultiplier(type, battle) > 0,
    );
    puzzleAssist.update(grid, preferred, performance.now() + 1501, false);
    draw();
  };
  window.PokekoroThoughtful = { active, init, prepare, render, ready, commit };
})();
