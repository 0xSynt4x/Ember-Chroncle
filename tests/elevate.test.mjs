import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {POB_BASE_TAG_IDS,POB_BASE_TAGS,POB_MOD_ROWS} from '../src/data/pob-mod-data.mjs';
import {
  makePobMod,pobElevationFor,pobMod,pobModText,pobModStats,pobModsForItem,
  rerollPobMod,stepPobMod,transferPobRoll,validatePobMod,
} from '../src/items/pob-mods.mjs';
import {usedAffixGroups} from '../src/items/source-mods.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {random} from '../src/core/systems.mjs';
import {advanceGame,claimOffline,craftingFee,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {elevateOffer} from '../src/items/elevate.mjs';
import {elevateView} from '../src/ui/elevate-view.mjs';

const low = () => 0;
const high = () => 1 - Number.EPSILON;
const reload = s => deserializeGame(serializeGame(s));
const fire = 'ConvertPhysicalToFireInfluence2';
const fireMaven = 'ConvertPhysicalToFireInfluenceMaven';
const block = 'BlockPercentInfluence2';
const blockMaven = 'BlockPercentInfluenceMaven';

function gear(s, english, influences, ids) {
  const base = ITEM_BASES.find(b => b.english === english);
  const item = generateItem(s, 100, 'normal', base.slot, base.weaponType);
  applyBase(item, base, low);
  item.rarity = 'rare';
  item.drop = false;
  item.influences = influences;
  for (const id of ids) {
    const affix = makePobMod(item, id, high);
    assert.ok(affix, id);
    item[pobMod(id).side].push(affix);
  }
  return item;
}

function fixture(tier = 1) {
  const s = createGame('scion', 64319);
  s.level = 100;
  s.gold = 1e8;
  s.currency.dominance = 3;
  const item = gear(s, 'Iron Gauntlets', ['crusader','warlord'], [
    'IncreasedLife7', tier === 1 ? fire : 'ConvertPhysicalToFireInfluence1', block,
  ]);
  s.inventory = [item];
  return {s,item,p:{id:item.id,mod:block}};
}

function reject(s, p, label) {
  const before = structuredClone(s);
  assert.equal(perform(s, 'elevate', p).ok, false, label);
  assert.deepEqual(s, before, label);
}

test('双势力升华展示真实阶级、物等与区间，选中前缀或后缀只扣费一次并保留其他词缀', () => {
  for (const [side,id] of [['prefixes',fireMaven],['suffixes',blockMaven]]) {
    const {s,item,p} = fixture();
    const before = structuredClone(s);
    const {choices,reason,fee} = elevateOffer(s,item);
    assert.deepEqual(choices, [item.prefixes[1],item.suffixes[0]]);
    assert.equal(reason, '');
    assert.equal(fee, 5000);
    const view = elevateView(s,item,String);
    for (const a of choices) {
      const upgrade = pobElevationFor(item, a.id);
      assert.ok(view.includes(pobModText(a)));
      assert.ok(view.includes(`${upgrade.name}（物等 ${upgrade.level}）`));
      for (const rng of [low,high]) assert.ok(view.includes(pobModText(makePobMod(item,upgrade.id,rng))));
    }
    assert.doesNotMatch(view, /提升 25%|提高 25%|NaN|undefined/);
    assert.deepEqual(s, before);
    const expected = makePobMod(item, id, () => random(before));
    p.mod = item[side].at(-1).id;
    s.gold = fee;
    const result = perform(s,'elevate',p);
    assert.ok(result.ok, result.message);
    assert.equal(s.gold, 0);
    assert.deepEqual(s.currency, {...before.currency,dominance:2});
    before.inventory[0][side].splice(-1, 1, expected);
    assert.deepEqual(s.inventory, before.inventory);
    assert.equal(s.seed, before.seed);
    assert.deepEqual(reload(s).inventory, s.inventory);
    const stats = gearStats(item).global;
    const [first,second] = expected.values;
    if (side === 'prefixes') {
      assert.deepEqual([stats.extraPhysFire,stats.physToFire], [first / 100,second / 100]);
    } else {
      assert.deepEqual([stats.block,stats.maxBlock], [first / 100,.01]);
    }
    s.gold = 1e8;
    assert.ok(elevateOffer(s,item).reason);
    for (const a of choices) reject(s, {id:item.id,mod:a.id}, a.id);
  }
});

test('直接使用支配之玉与工坊共用选择范围、费用、种子和阶级，两条候选均可被选中', () => {
  const chosen = new Set();
  for (const seed of [1,0x12345678]) {
    const {s,item} = fixture();
    s.seed = seed;
    const {fee,choices} = elevateOffer(s,item);
    assert.equal(craftingFee(item,'dominance'),fee);
    s.gold = fee;
    s.currency.dominance = 1;
    const manual = structuredClone(s);
    const choice = choices[Math.floor(random(manual) * choices.length)];
    chosen.add(choice.id);
    assert.ok(perform(manual,'elevate',{id:item.id,mod:choice.id}).ok);
    const result = perform(s,'craft',{id:item.id,currency:'dominance'});
    assert.ok(result.ok,result.message);
    assert.deepEqual([s.seed,s.gold,s.currency.dominance],[manual.seed,0,0]);
    assert.deepEqual(item.prefixes,manual.inventory[0].prefixes);
    assert.deepEqual(item.suffixes,manual.inventory[0].suffixes);
    assert.deepEqual(reload(s).inventory,s.inventory);
  }
  assert.deepEqual(chosen,new Set([fire,block]));
  for (const change of [
    ({s}) => s.gold = 4999,
    ({s}) => s.currency.dominance = 0,
    ({item}) => item.insured = true,
    ({item}) => item.level = 80,
    ({item}) => item.suffixes[0] = makePobMod(item,blockMaven,low),
  ]) {
    const f = fixture();
    change(f);
    const before = structuredClone(f.s);
    assert.equal(perform(f.s,'craft',{id:f.item.id,currency:'dominance'}).ok,false);
    assert.deepEqual(f.s,before);
  }
});

test('升华复合数值独立重骰，神圣石保留真实升华身份和原组排斥', () => {
  const {s,item,p} = fixture();
  assert.ok(perform(s,'elevate',{...p,mod:fire}).ok);
  const previous = item.prefixes[1];
  assert.equal(previous.id, fireMaven);
  const used = usedAffixGroups([previous]);
  assert.deepEqual(used, new Set(['ConvertPhysicalToFireMaven','ConvertPhysicalToFire']));
  assert.ok(!pobModsForItem(item,'prefixes',used).some(d => d.group === 'ConvertPhysicalToFire'));
  assert.ok(pobModsForItem(item,'prefixes',used).some(d => d.group === 'ConvertPhysicalToCold'));
  for (const [rolls,values] of [[[0,.999],[3,25]],[[.999,0],[5,22]]]) {
    assert.deepEqual(rerollPobMod(item, previous, () => rolls.shift()).values, values);
  }
  s.currency.divine = 1;
  const expected = structuredClone(s);
  for (const affix of [...expected.inventory[0].prefixes, ...expected.inventory[0].suffixes]) {
    Object.assign(affix, makePobMod(item, affix.id, () => random(expected)));
  }
  assert.ok(perform(s,'craft',{id:item.id,currency:'divine'}).ok);
  assert.deepEqual(item.prefixes, expected.inventory[0].prefixes);
  assert.deepEqual(item.suffixes, expected.inventory[0].suffixes);
  assert.equal(item.prefixes[1].elevated, true);
  assert.deepEqual(reload(s).inventory, [item]);
});

test('穿戴后升华的离线进度一致，污染泪珠先退回原 T1，再退至 T2', () => {
  const {s,item,p} = fixture();
  item.prefixes = [];
  assert.ok(perform(s,'equip',{id:item.id}).ok);
  assert.ok(perform(s,'elevate',p).ok);
  s.running = true;
  const a = reload(s), b = reload(s);
  advanceGame(a,3600);
  claimOffline(b,3600);
  assert.ok(a.kills > 0);
  for (const key of ['seed','kills','inventory','equipment','gold','playerHp']) assert.deepEqual(a[key],b[key],key);
  item.corrupted = true;
  s.currency['tainted-teardrop'] = 2;
  for (const [id,tier] of [[block,1],['BlockPercentInfluence1_',2]]) {
    // Control the sole mutable affix's direction using the actual game RNG.
    for (s.seed = 1; random({seed:s.seed}) < .5; s.seed++) {}
    assert.ok(perform(s,'craft',{id:item.id,currency:'tainted-teardrop'}).ok);
    assert.deepEqual([item.suffixes[0].id,item.suffixes[0].tier,item.suffixes[0].elevated], [id,tier,undefined]);
    assert.deepEqual(reload(s).equipment, s.equipment);
  }
});

test('保护、过期选择、伪造阶级、物等不足与费用不足均原样拒绝', () => {
  for (const patch of [{rarity:'magic'},{corrupted:true},{mirrored:true},{insured:true}]) {
    const {s,item,p} = fixture();
    Object.assign(item,patch);
    assert.ok(elevateOffer(s,item).reason);
    reject(s,p,JSON.stringify(patch));
  }
  for (const [label,change] of Object.entries({
    gold:({s,item}) => s.gold = elevateOffer(s,item).fee - 1,
    currency:({s}) => s.currency.dominance = 0,
    missing:({p}) => p.id = 'missing', unknown:({p}) => p.mod = 'unknown',
    ordinary:({item,p}) => p.mod = item.prefixes[0].id, lower:({item,p}) => p.mod = item.prefixes[1].id,
    fractured:({item}) => item.suffixes[0].fractured = true,
    forgedTier:({item,p}) => { item.prefixes[1].tier = 1; p.mod = item.prefixes[1].id; },
    wrongInfluence:({item}) => item.suffixes[0].influence = 'crusader',
    missingInfluence:({item}) => item.influences = ['crusader'],
    lowLevel:({item}) => item.level = pobMod(blockMaven).level - 1,
  })) {
    const f = fixture(2);
    assert.deepEqual(elevateOffer(f.s,f.item).choices,[f.item.suffixes[0]]);
    change(f);
    reject(f.s,f.p,label);
  }
});

test('仅有文本的真实升华与缺少对应升华的武器 T1 不消耗支配之玉', () => {
  const {s} = fixture();
  for (const [base,influence,id] of [
    ['Iron Gauntlets','hunter','ChanceToIntimidateOnHitInfluence1'],
    ['Rusted Hatchet','warlord','LocalAddedFireDamageAndPenetrationInfluence5'],
  ]) {
    const item = gear(s,base,[influence],[id]);
    s.inventory = [item];
    const affix = item[pobMod(id).side][0];
    assert.equal(affix.tier, 1);
    const upgrade = pobElevationFor(item,id);
    if (base === 'Iron Gauntlets') assert.equal(upgrade.stat,'pobText');
    else {
      assert.equal(upgrade, undefined);
      assert.deepEqual(affix.values, pobMod(id).ranges.map(r => r.max));
      assert.equal(gearStats(item).weapon.attackFirePenetration, affix.values[2] / 100);
    }
    assert.deepEqual(elevateOffer(s,item).choices, []);
    reject(s, {id:item.id,mod:id}, id);
  }
});

test('六势力升华只匹配对应天然 T1，零掉落权重、物等门槛、跨基底转移与降阶均遵循源表', t => {
  const rows = POB_MOD_ROWS.filter(row => row[2].includes('Elevated'));
  assert.equal(rows.length, 247);
  const pairs = new Map(), seen = new Set(), available = new Set();
  const counts = {full:0,partial:0,text:0};
  for (const [index,base] of ITEM_BASES.entries()) {
    const tagId = POB_BASE_TAG_IDS[index];
    if (seen.has(tagId)) continue;
    seen.add(tagId);
    const {tags,influenceTags} = POB_BASE_TAGS[tagId];
    for (const [influence,tag] of Object.entries(influenceTags)) {
      const item = {baseId:base.id,level:100,influences:[influence]};
      const pool = pobModsForItem(item);
      assert.ok(pool.every(d => !d.elevated));
      for (const d of pool.filter(d => d.influence)) {
        const upgrade = pobElevationFor(item,d.id);
        if (!upgrade) continue;
        assert.equal(d.tier,1);
        assert.equal(upgrade.side,d.side);
        assert.equal(upgrade.influence,influence);
        assert.equal(upgrade.group.replace(/Maven$/,''), d.group);
        const matches = ([key]) => key === tag || tags.includes(key);
        assert.deepEqual(upgrade.weights.find(matches), [tag,0]);
        assert.equal(upgrade.weight, 1000 * (upgrade.multipliers.find(matches)?.[1] ?? 100) / 100);
        if (pairs.has(d.id)) {
          assert.equal(pairs.get(d.id),upgrade.id);
          continue;
        }
        pairs.set(d.id,upgrade.id);
        counts[upgrade.mapped ? 'full' : upgrade.partial ? 'partial' : 'text']++;
        if (d.stat !== 'pobText' && upgrade.stat !== 'pobText') available.add(upgrade.id);
        const under = {...item,level:upgrade.level - 1};
        assert.equal(pobElevationFor(under,d.id), undefined);
        assert.equal(makePobMod(under,upgrade.id,low), null);
        const exact = {...item,level:upgrade.level};
        const lowest = makePobMod(exact,upgrade.id,low);
        assert.equal(lowest.elevated,true);
        assert.deepEqual(lowest.values,upgrade.ranges.map(r => r.min));
        const highest = rerollPobMod(exact,lowest,high);
        assert.deepEqual(highest.values,upgrade.ranges.map(r => r.max));
        assert.ok(validatePobMod(exact,d.side,JSON.parse(JSON.stringify(highest))));
        assert.equal(pobModText(highest).includes('未结算'),!upgrade.mapped);
        assert.deepEqual(transferPobRoll(item,upgrade.id,highest), highest);
        assert.equal(transferPobRoll({...item,influences:[]},upgrade.id,highest), null);
        const original = makePobMod(item,d.id,low);
        assert.deepEqual(stepPobMod(item,highest,1,low),original);
        assert.deepEqual(stepPobMod(item,original,-1,low),original);
      }
    }
  }
  assert.equal(pairs.size,209);
  assert.equal(new Set(pairs.values()).size,209);
  assert.ok(available.size >= 152);
  t.diagnostic(`升华配对 ${pairs.size}，完整 ${counts.full}，部分 ${counts.partial}，仅文本 ${counts.text}，两端可结算 ${available.size}`);
});

test('真实升华可新增或替换属性，保留顺风取整、近期斩杀、力量换算与新抗性阶级', () => {
  const {s} = fixture();
  const helmet = gear(s,'Iron Hat',['warlord','crusader'],['GainAccuracyEqualToStrengthInfluenceMaven','MaximumLightningResistanceInfluenceMavenNew']);
  s.equipment.helmet = helmet;
  s.equipment.gloves = gear(s,'Iron Gauntlets',['warlord'],['CullingStrikeInfluenceMaven__']);
  s.equipment.boots = gear(s,'Iron Greaves',['hunter'],['TailwindOnCriticalStrikeInfluenceMaven_']);
  const before = getStats(s);
  assert.equal(before.actionSpeedPct,0);
  assert.equal(before.cullingStrike,.1);
  assert.equal(pobElevationFor(helmet,'MaximumLightningResistanceInfluence2New_').id,'MaximumLightningResistanceInfluenceMavenNew');
  assert.equal(makePobMod(helmet,'MaximumLightningResistanceInfluenceMaven',low),null);
  assert.equal(gearStats(helmet).global.maxLightningResistance,.03);
  s.elapsed = 5;
  s.deployments.elapsed = s.elapsed;
  s.recent = {cull:2,crit:2};
  const active = getStats(reload(s));
  assert.equal(active.actionSpeedPct,.1);
  assert.equal(active.areaOfEffectPct - before.areaOfEffectPct,.25);
  s.equipment.boots.suffixes[0] = makePobMod(s.equipment.boots,'TailwindOnCriticalStrikeInfluenceMaven_',() => .5);
  assert.equal(getStats(s).actionSpeedPct,.09);
  s.elapsed = 6;
  s.deployments.elapsed = s.elapsed;
  assert.equal(getStats(s).actionSpeedPct,0);
  assert.equal(getStats(s).areaOfEffectPct,before.areaOfEffectPct);
  helmet.suffixes[0] = makePobMod(helmet,'GainAccuracyEqualToStrengthInfluence1',high);
  const plain = getStats(s);
  assert.equal(before.accuracy,plain.accuracy);
  assert.ok(Math.abs(before.critChancePct - plain.critChancePct - Math.floor(before.strength / 10) / 100) < 1e-8);
  const ignite = gear(s,'Iron Hat',['redeemer'],['IgniteChanceAndDamageInfluence2_']);
  const upgraded = makePobMod(ignite,pobElevationFor(ignite,ignite.suffixes[0].id).id,high);
  assert.deepEqual(pobModStats(upgraded).global,{igniteChance:.15,igniteFaster:.15});
});

test('读档拒绝伪造标记、重复势力、错组、错阶与非源表数字，允许觉醒合成的两种势力各一条升华', () => {
  for (const [label,forge] of Object.entries({
    ordinary:item => item.prefixes[0].elevated = true,
    lower:item => item.prefixes[1].elevated = true,
    nonBoolean:item => item.suffixes[0].elevated = 1,
    missing:item => delete item.suffixes[0].elevated,
    forgedT1:item => item.prefixes[1].elevated = true,
    duplicate:item => item.suffixes.push(makePobMod(item,'CullingStrikeInfluenceMaven__',low)),
    conflict:item => item.suffixes.push(makePobMod(item,block,low)),
    group:item => item.suffixes[0].modifierGroups = [],
    range:item => item.suffixes[0].values[1] = 2,
    tier:item => item.suffixes[0].tier = 2,
    level:item => item.level = 89,
  })) {
    const {s,item,p} = fixture(label === 'lower' ? 2 : 1);
    assert.ok(perform(s,'elevate',p).ok);
    assert.deepEqual(reload(s).inventory,[item]);
    forge(item);
    assert.throws(() => reload(s),label);
  }
  const {s,item} = fixture();
  item.prefixes[1] = makePobMod(item,fireMaven,low);
  item.suffixes[0] = makePobMod(item,blockMaven,high);
  assert.deepEqual(reload(s).inventory,[item]);
});
