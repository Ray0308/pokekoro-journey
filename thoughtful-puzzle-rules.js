'use strict';
// 絵で示せる単一のお題。読解や制限時間ではなく、長さ・色・順番を考える。
const ThoughtfulPuzzleRules = (() => {
  const config = Object.freeze({ moves: 3, powerScale: 3, gaugeScale: 2 });
  function create({
    trainer = false,
    boss = false,
    pool = [],
    round = 1,
    recent = [],
    rng = Math.random,
  } = {}) {
    const unique = [...new Set(pool)];
    const targetType = unique[Math.min(unique.length - 1, Math.floor(rng() * unique.length))] ?? 0;
    const goals = [
      { id: 'long5', kind: 'long', target: 5, label: '5こ つなごう' },
      { id: 'total12', kind: 'total', target: 12, label: 'ぜんぶで 12こ つなごう' },
      { id: 'twice4', kind: 'longTwice', target: 2, label: '4こ つなぐのを 2かい' },
      {
        id: 'target4',
        kind: 'target',
        target: 4,
        type: targetType,
        label: 'この マークを 4こ つなごう',
      },
      {
        id: 'repeat2',
        kind: 'repeat',
        target: 2,
        type: targetType,
        label: 'この マークを 2かい つなごう',
      },
      { id: 'grow', kind: 'grow', target: 3, label: '3こ、4こ、5この じゅんに つなごう' },
    ];
    if (unique.length >= 2)
      goals.push(
        { id: 'types2', kind: 'types', target: 2, label: 'ちがう マークを 2つ つかおう' },
        { id: 'alternate', kind: 'alternate', target: 3, label: 'まえと ちがう マークを つかおう' },
      );
    if (trainer || boss) {
      goals.push({ id: 'long6', kind: 'long', target: 6, label: '6こ つなごう' });
      if (unique.length >= 3)
        goals.push({
          id: 'types3',
          kind: 'types',
          target: 3,
          label: 'ちがう マークを 3つ つかおう',
        });
    }
    const fresh = goals.filter((goal) => !recent.includes(goal.id));
    const candidates = fresh.length ? fresh : goals;
    const goal =
      candidates[
        Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)))
      ];
    return {
      round,
      trainer,
      boss,
      goal,
      pool: unique,
      choice: 'power',
      used: 0,
      total: 0,
      longest: 0,
      longCount: 0,
      types: [],
      history: [],
      settled: false,
    };
  }
  function choose(plan, choice) {
    if (!plan.boss || plan.used || plan.settled || !['power', 'gauge'].includes(choice))
      return false;
    plan.choice = choice;
    return true;
  }
  function record(plan, count, type) {
    if (
      plan.settled ||
      plan.used >= config.moves ||
      !Number.isInteger(count) ||
      count < 3 ||
      count > 30
    )
      return false;
    plan.used++;
    plan.total += count;
    if (count >= 4) plan.longCount++;
    plan.longest = Math.max(plan.longest, count);
    if (!plan.types.includes(type)) plan.types.push(type);
    plan.history.push({ count, type });
    return true;
  }
  function progress(plan) {
    const h = plan.history;
    switch (plan.goal.kind) {
      case 'longTwice':
        return plan.longCount;
      case 'long':
        return plan.longest;
      case 'types':
        return plan.types.length;
      case 'target':
        return Math.max(
          0,
          ...h.filter((move) => move.type === plan.goal.type).map((move) => move.count),
        );
      case 'repeat':
        return h.filter((move) => move.type === plan.goal.type).length;
      case 'grow': {
        let n = 0;
        while (n < h.length && h[n].count >= n + 3) n++;
        return n;
      }
      case 'alternate': {
        let n = h.length ? 1 : 0;
        while (n < h.length && h[n].type !== h[n - 1].type) n++;
        return n;
      }
      default:
        return plan.total;
    }
  }
  const achieved = (plan) => progress(plan) >= plan.goal.target;
  function settle(plan) {
    if (plan.settled || plan.used !== config.moves) return null;
    plan.settled = true;
    const success = achieved(plan);
    return {
      success,
      multiplier: success && plan.choice === 'power' ? 1.5 : 1,
      gauge: success && plan.choice === 'gauge' ? 4 : 0,
    };
  }
  return Object.freeze({ config, create, choose, record, progress, achieved, settle });
})();
