import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {pobActiveEncounter, pobActiveSkillEffects} from '../src/skills/pob-active-damage.mjs';

const byId = new Map(SKILLS.map(gem => [gem.id, gem]));
const tagsOf = id => byId.get(id)?.tags ?? [];

test('主动攻击/法术类别标签对 PoB 3.19 补全（结算折入不漏类）', () => {
  // Rain skills: PoB types are ProjectileNumber/Speed, segments are
  // projectiles; without 投射物 the panel missed projectile increased
  // that combat segment adjustment added back.
  for (const id of ['pob-rain-of-arrows', 'pob-vaal-rain-of-arrows', 'pob-blast-rain',
    'pob-toxic-rain', 'pob-storm-rain', 'pob-artillery-ballista']) {
    assert.ok(tagsOf(id).includes('投射物'), id + ' 投射物');
    assert.ok(tagsOf(id).includes('弓'), id + ' 弓');
  }
  assert.ok(tagsOf('lightning').includes('连锁'), '电弧 连锁');
  for (const id of ['pob-ground-slam', 'pob-earthquake', 'pob-sunder',
    'pob-tectonic-slam', 'pob-ice-crash', 'pob-earthshatter', 'pob-perforate']) {
    assert.ok(tagsOf(id).includes('猛击'), id + ' 猛击');
  }
  for (const id of ['pob-dual-strike', 'pob-elemental-hit', 'pob-glacial-hammer',
    'pob-lightning-strike', 'pob-molten-strike', 'pob-frost-blades',
    'pob-wild-strike', 'pob-pestilent-strike', 'pob-boneshatter']) {
    assert.ok(tagsOf(id).includes('打击'), id + ' 打击');
  }
  for (const id of ['pob-frenzy', 'pob-explosive-arrow', 'pob-lightning-arrow',
    'pob-burning-arrow', 'pob-barrage', 'pob-galvanic-arrow', 'pob-scourge-arrow']) {
    assert.ok(tagsOf(id).includes('弓'), id + ' 弓');
  }
  // Native totem gems: totem damage/area/spell folds key on 图腾.
  for (const id of ['pob-shockwave-totem', 'pob-holy-flame-totem', 'pob-decoy-totem',
    'pob-rejuvenation-totem', 'pob-searing-bond', 'pob-siege-ballista',
    'pob-shrapnel-ballista', 'pob-artillery-ballista']) {
    assert.ok(tagsOf(id).includes('图腾'), id + ' 图腾');
  }
  assert.ok(tagsOf('pob-immortal-call').includes('守卫'));
  assert.ok(tagsOf('pob-molten-shell').includes('守卫'));
  assert.ok(tagsOf('pob-quick-guard').includes('守卫'));
  assert.ok(tagsOf('pob-arcane-cloak').includes('守卫'));
  assert.ok(tagsOf('pob-arcane-cloak').includes('奥术'));
  assert.ok(tagsOf('pob-stormbind').includes('奥术'));
  assert.ok(tagsOf('pob-soul-link').includes('连接'));
  assert.ok(tagsOf('pob-destructive-link').includes('连接'));
  assert.ok(tagsOf('pob-assassins-mark').includes('印记'));
  assert.ok(tagsOf('pob-alchemists-mark').includes('印记'));
  assert.ok(tagsOf('pob-brand-recall').includes('烙印'));
  assert.ok(tagsOf('pob-righteous-fire').includes('持续'));
  assert.ok(tagsOf('pob-searing-bond').includes('持续'));
  assert.ok(tagsOf('pob-ice-spear').includes('暴击'));
  assert.ok(tagsOf('summon-chaos-golem').includes('魔像'));
  assert.ok(tagsOf('flesh-offering').includes('祭献'));
});

test('忏悔烙印面板期望按 20 次激活一次爆炸摊分，与实战一致', () => {
  const fx = pobActiveSkillEffects('pob-penance-brand', {level: 20});
  const explosion = pobActiveEncounter('pob-penance-brand',
    {level: 20, state: {energy: 19}, attached: true});
  assert.equal(explosion.segments.length, 1);
  const expected = explosion.segments[0].hitMore / 20;
  // Full-energy explosion is 29.5x base hit; per activation 1.475x.
  assert.ok(fx.panelRepeat > 1 && fx.panelRepeat < explosion.segments[0].hitMore,
    'panelRepeat ' + fx.panelRepeat);
  assert.ok(Math.abs(fx.panelRepeat - expected) < 1e-9,
    fx.panelRepeat + ' vs ' + expected);
  // Activations before full energy deal no hit in combat.
  assert.equal(pobActiveEncounter('pob-penance-brand',
    {level: 20, state: {energy: 0}, attached: true}).segments.length, 0);
});

test('横扫/破空斩/霜爆/飞刃风暴中文名与原版一致', () => {
  assert.equal(byId.get('pob-sweep').name, '横扫');
  assert.equal(byId.get('cleave').name, '劈砍');
  assert.equal(byId.get('pob-vaal-reave').name, '瓦尔·破空斩');
  assert.equal(byId.get('pob-cold-snap').name, '霜爆');
  assert.equal(byId.get('pob-vaal-blade-vortex').name, '瓦尔·飞刃风暴');
});
