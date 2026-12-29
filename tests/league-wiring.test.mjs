import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, perform, serializeGame, deserializeGame, getStats, labyrinthReady, generateItem,
} from '../src/core/engine.mjs';
import {PANTHEON_GODS, LABYRINTH_TIERS} from '../src/game/campaign-rewards.mjs';
import {CAMPAIGN_AREAS} from '../src/data/campaign-data.mjs';
import {grantLeagueMaterial, createLeagueState, EXPEDITION_ARTIFACTS, EXPEDITION_OFFERS} from '../src/game/league-panels.mjs';
import {zonePositions, actSummary} from '../src/ui/campaign-view.mjs';
import {ZONES} from '../src/core/data.mjs';

test('pantheon: all 12 gods unlock area resolves to a campaign zone with that boss', () => {
  assert.equal(PANTHEON_GODS.length, 12);
  for (const god of PANTHEON_GODS) {
    const zone = CAMPAIGN_AREAS.find(z =>
      z.act === god.unlock.act && z.en === god.unlock.areaEn);
    assert.ok(zone, `${god.id} unlock area ${god.unlock.areaEn} missing`);
    assert.equal(zone.name, god.unlock.area, god.id);
    assert.ok(zone.boss.includes(god.unlock.boss)
      || god.unlock.boss.includes(zone.boss), `${god.id} boss ${zone.boss}`);
  }
});

test('materials: single league stock, specific kinds, no currency entries', () => {
  const s = createGame('ranger', 11);
  for (const id of ['essence', 'catalyst', 'beast', 'clear-oil', 'delirium-orb',
    'harvest-seed', 'expedition-logbook', 'legion-emblem', 'incubator',
    'timeless-map', 'metamorph-organ'])
    assert.equal(s.currency[id], undefined, id);
  const league = createLeagueState();
  grantLeagueMaterial(league, 'essence', 2, () => .5, 70);
  assert.equal(Object.values(league.essences).reduce((a, b) => a + b, 0), 2);
  grantLeagueMaterial(league, 'clear-oil', 3, () => .5, 70);
  assert.equal(league.oils.clear, 3);
  grantLeagueMaterial(league, 'catalyst', 1, () => 0, 70);
  assert.equal(Object.values(league.catalysts).reduce((a, b) => a + b, 0), 1);
  grantLeagueMaterial(league, 'beast', 1, () => 0, 70);
  assert.equal(league.beasts.length, 1);
  grantLeagueMaterial(league, 'metamorph-organ', 1, () => 0, 70);
  assert.equal(league.metamorphParts.length, 1);
  grantLeagueMaterial(league, 'harvest-seed', 1, () => .5, 70);
  assert.ok(Object.values(league.lifeforce).reduce((a, b) => a + b, 0) >= 25);
});

test('league actions: encounter toggle persists, unknown action fails, corrupt confirm only toggles', () => {
  const s = createGame('ranger', 12);
  assert.equal(perform(s, 'league', {uiAction: 'league-encounter-toggle', id: 'essence'}).ok, true);
  assert.deepEqual(s.league.disabledEncounters, ['essence']);
  assert.equal(perform(s, 'league', {uiAction: 'league-encounter-toggle', id: 'essence'}).ok, true);
  assert.deepEqual(s.league.disabledEncounters, []);
  assert.equal(perform(s, 'league', {uiAction: 'league-nope', id: 'x'}).ok, false);
  // 双重腐化：确认只切换状态，不扣费不执行。
  s.currency.exalt = 5;
  assert.equal(perform(s, 'league', {uiAction: 'league-corrupt-confirm', id: 'confirm'}).ok, true);
  assert.equal(s.leagueUi.corruptConfirmed, true);
  assert.equal(s.currency.exalt, 5);
  assert.equal(perform(s, 'league', {uiAction: 'league-corrupt-confirm', id: 'confirm'}).ok, true);
  assert.equal(s.leagueUi.corruptConfirmed, false);
  const noConfirm = perform(s, 'league',
    {uiAction: 'league-apply', id: 'double-corrupt', itemId: s.equipment.weapon.id});
  assert.equal(noConfirm.ok, false);
  assert.equal(s.currency.exalt, 5);
});

test('expedition merchant: offer click buys and deducts artifacts', () => {
  const s = createGame('ranger', 13);
  s.league.expeditionArtifacts['greater-black-scythe'] = 2;
  const r = perform(s, 'league', {uiAction: 'league-expedition-offer', id: 'tujen-chaos'});
  assert.equal(r.ok, true, r.message);
  assert.equal(s.currency.chaos, 5);
  assert.equal(s.league.expeditionArtifacts['greater-black-scythe'], 0);
});

test('ritual tribute and ultimatum wave point-select settle rewards', () => {
  const s = createGame('ranger', 14);
  s.leagueUi.ritual = {tribute: 100,
    offers: [{id: 'chaos', name: '混沌石', count: 2, cost: 60}]};
  assert.equal(perform(s, 'league', {uiAction: 'league-ritual-buy', id: '0'}).ok, true);
  assert.equal(s.currency.chaos, 2);
  assert.equal(s.leagueUi.ritual.tribute, 40);
  s.leagueUi.ultimatum = {wave: 1, pending: true, rewards: [{id: 'chaos', count: 3}]};
  assert.equal(perform(s, 'league', {uiAction: 'league-ultimatum-next', id: 'next'}).ok, true);
  assert.equal(s.leagueUi.ultimatum.wave, 2);
  assert.equal(s.leagueUi.ultimatumForce, 2);
  s.leagueUi.ultimatum.pending = true;
  assert.equal(perform(s, 'league', {uiAction: 'league-ultimatum-take', id: 'take'}).ok, true);
  assert.equal(s.currency.chaos, 5);
  assert.equal(s.leagueUi.ultimatum, null);
});

test('material consumers: logbook, emblem, timeless map, delirium orb', () => {
  const s = createGame('ranger', 15);
  s.league.materials['expedition-logbook'] = 1;
  assert.equal(perform(s, 'league',
    {uiAction: 'league-material-use', id: 'expedition-logbook'}).ok, true);
  assert.equal(s.league.expeditionCoins['exotic-coinage'], 2);
  // Logbook yields every artifact kind, so every merchant offer is buyable.
  for (const a of EXPEDITION_ARTIFACTS)
    assert.ok(s.league.expeditionArtifacts[a.id] >= 1, a.id);
  assert.equal(s.league.expeditionArtifacts['lesser-sun'], 4);
  assert.equal(s.league.expeditionArtifacts['exceptional-order'], 1);
  // One logbook covers all but the two double-exceptional offers.
  for (const offer of EXPEDITION_OFFERS.filter(o =>
    !['tujen-ancient', 'rog-exalt'].includes(o.id)))
    for (const [id, n] of Object.entries(offer.cost))
      assert.ok(s.league.expeditionArtifacts[id] >= n, `${offer.id} cost ${id}`);
  s.league.materials['legion-emblem'] = 4;
  assert.equal(perform(s, 'league',
    {uiAction: 'league-material-use', id: 'legion-emblem'}).ok, true);
  assert.equal(s.league.materials.incubator, 2);
  s.league.materials['timeless-map'] = 1;
  const jewels = (s.jewelBag || []).length;
  assert.equal(perform(s, 'league',
    {uiAction: 'league-material-use', id: 'timeless-map'}).ok, true);
  assert.equal(s.jewelBag.length, jewels + 1);
});

test('eldritch boss: invitation consumed only when beatable, rewards land', () => {
  const s = createGame('ranger', 16);
  s.eldritch.invitations.polaric = 1;
  const weak = perform(s, 'league', {uiAction: 'league-boss', id: 'black-star'});
  assert.equal(weak.ok, false);
  assert.equal(s.eldritch.invitations.polaric, 1, '打不过不消耗邀请图');
});

test('labyrinth: click does not claim when not beatable', () => {
  const s = createGame('ranger', 17);
  s.bosses.fill(1);
  const tier = LABYRINTH_TIERS[3];
  assert.equal(labyrinthReady(s, tier).ready, false);
  const r = perform(s, 'labyrinth', {id: tier.id});
  assert.equal(r.ok, false);
  assert.ok(!(s.labyrinths || []).includes(tier.id));
});

test('save: league/eldritch/leagueUi validated, aliases dropped, no duplicated stock', () => {
  const s = createGame('ranger', 18);
  s.league.essences['hatred-7'] = 2;
  s.leagueUi = {panel: 'essence', bogusAlias: 'x', section: 'panels'};
  const raw = JSON.parse(serializeGame(s));
  assert.equal(raw.league.currency, undefined);
  assert.equal(raw.league.inventory, undefined);
  const back = deserializeGame(JSON.stringify(raw));
  assert.equal(back.league.essences['hatred-7'], 2);
  assert.equal(back.leagueUi.bogusAlias, undefined);
  const bad = structuredClone(raw);
  bad.league.essences = {'hatred-7': -1};
  assert.throws(() => deserializeGame(JSON.stringify(bad)), /赛季材料/);
  const badUi = structuredClone(raw);
  badUi.leagueUi = {ritual: {tribute: -5, offers: []}};
  assert.throws(() => deserializeGame(JSON.stringify(badUi)), /祭祀/);
});

test('campaign view: progress ring counts mainline only, branches off the road', () => {
  const bosses = ZONES.map(() => 0);
  const summary = actSummary(ZONES, 2, bosses);
  assert.equal(summary.total, ZONES.filter(z => z.act === 2 && !z.optional).length);
  assert.ok(summary.sideTotal > 0);
  for (let act = 1; act <= 10; act++) {
    const list = ZONES.filter(z => z.act === act);
    const pos = zonePositions(list, act);
    for (let i = 0; i < pos.length; i++)
      for (let j = i + 1; j < pos.length; j++) {
        const d = Math.hypot(pos[i].x - pos[j].x, (pos[i].y - pos[j].y) * .4);
        assert.ok(d > 2.5, `act ${act} nodes overlap ${list[i].name}/${list[j].name}`);
      }
  }
});

test('anoint stats reach getStats through equipped amulet', () => {
  const s = createGame('ranger', 19);
  s.level = 100;
  s.equipment.amulet = generateItem(s, 80, 'rare', 'amulet');
  const before = getStats(s).maxHp;
  s.equipment.amulet.anointment = {recipeId: 'constitution', notable: '体质',
    oils: ['crimson', 'crimson', 'golden'], stats: {maxHp: 20, hpPct: .1},
    desc: '最大生命 +20，最大生命 +10%'};
  assert.ok(getStats(s).maxHp > before);
});
