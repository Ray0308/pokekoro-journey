'use strict';
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const c = vm.createContext({ assert });
vm.runInContext(fs.readFileSync('thoughtful-puzzle-rules.js', 'utf8'), c);
vm.runInContext(
  `
const r=ThoughtfulPuzzleRules;
const goals=new Map();
for(const trainer of [false,true]) for(let n=0;n<100;n++) {
 const p=r.create({trainer,boss:trainer,pool:[0,1,2],rng:()=>n/100});
 goals.set(p.goal.id,p.goal);
 assert.equal(r.settle(p),null);
 for(const bad of [2,0,31,3.5,NaN])assert.equal(r.record(p,bad,0),false);
 const fresh=r.create({trainer,boss:trainer,pool:[0,1,2],recent:[p.goal.id],rng:()=>n/100});
 assert.notEqual(fresh.goal.id,p.goal.id);
}
assert.equal(goals.size,10);
for (const [id,goal] of goals) {
 const t=goal.type??0;
 const moves={long5:[[5,0],[3,1],[3,2]],long6:[[6,0],[3,1],[3,2]],total12:[[4,0],[4,1],[4,2]],twice4:[[4,0],[4,1],[3,2]],target4:[[4,t],[3,1],[3,2]],repeat2:[[3,t],[3,t],[3,t]],grow:[[3,0],[4,1],[5,2]],types2:[[3,0],[3,1],[3,1]],types3:[[3,0],[3,1],[3,2]],alternate:[[3,0],[3,1],[3,0]]}[id];
 for(const choice of ['power','gauge']) {
  const p=r.create({boss:true,pool:[0,1,2]});p.goal=goal;
  assert(r.choose(p,choice));
  for(const [count,type] of moves)assert(r.record(p,count,type));
  assert.equal(r.achieved(p),true,id);
  assert.equal(r.choose(p,'power'),false);
  const result=r.settle(p);assert.equal(result.success,true);
  assert.equal(result.multiplier,choice==='power'?1.5:1);
  assert.equal(result.gauge,choice==='gauge'?4:0);
  assert.equal(r.settle(p),null);assert.equal(r.record(p,10,0),false);
 }
}
for (const kind of ['grow','alternate']) {
 const p=r.create({pool:[0,1]});p.goal={kind,target:3};
 for(const count of [3,3,3])r.record(p,count,0);
 assert.equal(r.settle(p).success,false);
}
for(let n=0;n<100;n++) assert(!['types','alternate'].includes(r.create({pool:[1],rng:()=>n/100}).goal.kind));
const miss=r.create({pool:[0],rng:()=>0});for(let i=0;i<3;i++)r.record(miss,3,0);
assert.deepEqual(r.settle(miss),{success:false,multiplier:1,gauge:0});
`,
  c,
);
console.log(
  'PASS ten visual goals, distinct conditions/order/type/count, three moves, optional failure, reward once, boss choices, recent exclusion and eligible pools',
);
