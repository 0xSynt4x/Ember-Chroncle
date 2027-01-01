// Local instrumentation only: count real panel work without shipping counters.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {performance} from 'node:perf_hooks';

const counts = {};
globalThis.__equipmentProfile = name => counts[name] = (counts[name] || 0) + 1;
const hook = registerHooks({
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (url.endsWith('/src/core/engine.mjs') ||
        url.endsWith('/src/items/equipment-requirements.mjs')) {
      let source = String(result.source);
      for (const name of ['getStats', 'calculateStats', 'withGemContext',
        'resolveEquipment', 'syncSkillProjection', 'reconcileMechanics']) {
        const pattern = new RegExp('((?:export )?function ' + name + '\\([^)]*\\)\\s*\\{)');
        source = source.replace(pattern,
          '$1globalThis.__equipmentProfile(' + JSON.stringify(name) + ');');
      }
      source=source.replace('const trialStateFor = worn => {',
        'const trialStateFor = worn => {globalThis.__equipmentProfile("equipmentTrialState");');
      return {...result, source};
    }
    return result;
  },
});
const {createGame, generateItem, getStats, perform, previewEquipment, previewSwap,
  wearRequirementStats} =
  await import('../src/core/engine.mjs');
const {equipGemAttributes} = await import('../tests/gem-attribute-fixtures.mjs');
const {settleItem} = await import('../src/items/grid-layout.mjs');

function fixture() {
  const state = createGame('witch', 602);
  state.level = 100;
  equipGemAttributes(state);
  for (const slot of ['body', 'helmet']) {
    state.equipment[slot] = generateItem(state, 1, 'normal', slot);
  }
  for (let index = 0; index < 120; index++) {
    const item = generateItem(state, 1, 'normal', 'boots');
    state.inventory.push(item);
    settleItem(state, 'bag', item);
    state.stash.push(generateItem(state, 1, 'normal', 'gloves'));
  }
  getStats(state);
  return state;
}
const base = fixture();
const cases = {
  previewSwap: s => previewSwap(s, s.inventory[0]),
  previewEquipment: s => previewEquipment(s, s.inventory[0]),
  equip: s => perform(s, 'equip', {id:s.inventory[0].id}),
  unequip: s => perform(s, 'unequip', {id:s.equipment.helmet.id}),
  stashPut: s => perform(s, 'stash-put', {id:s.inventory[0].id}),
  stashTake: s => perform(s, 'stash-take', {id:s.stash[0].id}),
  gridMove: s => perform(s, 'grid-move', {
    id:s.inventory[0].id, container:'stash', page:3, x:0, y:0,
  }),
};
const rows = [];
const countKeys=['getStats','withGemContext','resolveEquipment','calculateStats',
  'syncSkillProjection','reconcileMechanics','equipmentTrialState'];
for (const cache of ['cold','panel','panel+requirements']) {
  for (const [action, run] of Object.entries(cases)) {
    const timings=[];
    let expectedCounts;
    for(let sample=0;sample<5;sample++){
      const s = structuredClone(base);
      if(cache!=='cold')getStats(s);
      if(cache==='panel+requirements')wearRequirementStats(s,'boots');
      const before = action.startsWith('preview')?structuredClone(s):null;
      for (const key of countKeys) counts[key]=0;
      const start = performance.now();
      const result = run(s);
      timings.push(performance.now() - start);
      assert.ok(result.ok ?? result.maxHp, action + ': ' + result.message);
      if (before) assert.deepEqual(s, before);
      if(expectedCounts)assert.deepEqual(counts,expectedCounts);
      else expectedCounts={...counts};
    }
    timings.sort((left,right)=>left-right);
    rows.push({cache,action,...expectedCounts,
      medianMs:+timings[2].toFixed(2)});
  }
}
console.table(rows);
hook.deregister();
delete globalThis.__equipmentProfile;
