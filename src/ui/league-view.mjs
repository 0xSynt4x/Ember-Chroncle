// League panels / encounters / eldritch altar, rendered as choice chips.
// Pure string builders over plain state; no engine, save or DOM access.
// Descriptions live in data-tip hover text only — visible text is names,
// counts and costs. Every interactive element carries data-action
// "league-*" plus data-id, for the caller to wire to leagueAction /
// resolveEncounter / toggleInfluence / chooseAltar.
//
// State (all optional):
//   league fields as in createLeagueState() (essences/oils/catalysts/
//     lifeforce/beasts/imprints/metamorphParts/metamorph/
//     expeditionArtifacts/expeditionCoins/currency/...), either flat on
//     `state` or nested under state.league
//   panel / activePanel        selected LEAGUE_PANELS id (default first)
//   selectedItem               {name} chip shown above the panel body
//   selectedEssence / selectedRecipe / selectedCraft / selectedTag /
//   selectedQualityType / selectedBeastCraft / selectedMerchant /
//   selectedCatalyst           current chip picks (ids)
//   corruptConfirmed           double-corruption confirm toggle
//   level / isMap              encounter eligibility context
//   disabledEncounters         [encounter id] toggled off
//   encounter                  active rollEncounter() instance or null
//   eldritch / atlas           eldritch-atlas state (influence/progress/...)
//   altar                      rollAltar() result awaiting a choice
//   altarRun                   createAltarRun() run with taken choices

import {
  LEAGUE_PANELS, ESSENCES, OILS, ANOINT_RECIPES, CATALYSTS, LIFEFORCE_TYPES,
  HARVEST_CRAFTS, HARVEST_TAGS, BEAST_CRAFTS, METAMORPH_PARTS,
  EXPEDITION_MERCHANTS, EXPEDITION_ARTIFACTS, EXPEDITION_OFFERS,
  DOUBLE_CORRUPT_COST, expeditionOfferPrice, expeditionStockOf,
} from '../game/league-panels.mjs';
import {LEAGUE_ENCOUNTERS} from '../game/league-encounters.mjs';
import {
  ELDRITCH_INFLUENCES, ELDRITCH_INVITATIONS, ELDRITCH_BOSSES,
  ELDRITCH_THRESHOLDS, influenceProgress, normalizeEldritchAtlas,
} from '../game/eldritch-atlas.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const count = (map, key) => {
  const n = map?.[key];
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
};
const ROW = 'display:flex;flex-wrap:wrap;gap:6px';
const chip = ({action, id, label, sub = '', pressed = null, disabled = false, tip = '', cls = ''}) =>
  `<button type="button" class="choice-chip league-chip${cls ? ` ${cls}` : ''}" style="min-height:44px" data-action="${action}" data-id="${esc(id)}"${
    pressed === null ? '' : ` aria-pressed="${pressed}"`}${disabled ? ' disabled' : ''}${
    tip ? ` data-tip="${esc(tip)}"` : ''}><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
const row = (label, chips) =>
  `<div class="league-row" role="group" aria-label="${esc(label)}" style="${ROW}">${chips}</div>`;
const emptyChip = label =>
  `<button type="button" class="choice-chip league-chip" style="min-height:44px" disabled><b>${esc(label)}</b></button>`;

const TAG_ZH = {fire: '火焰', cold: '冰霜', lightning: '闪电', chaos: '混沌',
  physical: '物理', life: '生命', defence: '防御', speed: '速度',
  critical: '暴击', attack: '攻击', caster: '施法', resistance: '抗性'};
const CURRENCY_ZH = {exalt: '崇高石', divine: '神圣石', chaos: '混沌石',
  regal: '富豪石', vaal: '瓦尔宝珠', alchemy: '点金石'};
const oilShort = id => (OILS.find(o => o.id === id)?.name ?? id).replace(/圣油$/, '');
const costText = (cost, nameOf) => Object.entries(cost)
  .map(([key, n]) => `${nameOf(key)}×${n}`).join(' ');
const canAfford = (map, cost) =>
  Object.entries(cost).every(([key, n]) => count(map, key) >= n);

// ------------------------------------------------------------------ panels

function essenceBody(s) {
  const owned = ESSENCES.filter(e => count(s.essences, e.key) + count(s.essences, e.id) > 0);
  if (!owned.length) return row('精华', emptyChip('无精华'));
  return row('精华', owned.map(e => {
    const n = count(s.essences, e.key) + count(s.essences, e.id);
    return chip({action: 'league-essence', id: e.key, label: e.nameZh, sub: `×${n}`,
      pressed: s.selectedEssence === e.key || s.selectedEssence === e.id});
  }).join(''));
}

function anointBody(s) {
  const oils = row('圣油', OILS.filter(o => count(s.oils, o.id) > 0)
    .map(o => chip({action: 'league-oil', id: o.id, label: o.name,
      sub: `×${count(s.oils, o.id)}`, disabled: true})).join('') || emptyChip('无圣油'));
  const recipes = row('涂油配方', ANOINT_RECIPES.map(r => {
    const cost = {};
    for (const oil of r.oils) cost[oil] = (cost[oil] || 0) + 1;
    const afford = canAfford(s.oils, cost);
    return chip({action: 'league-anoint-recipe', id: r.id, label: r.notable,
      sub: costText(cost, oilShort), pressed: s.selectedRecipe === r.id,
      cls: afford ? '' : 'lack', tip: afford ? '' : '圣油不足'});
  }).join(''));
  return oils + recipes;
}

function harvestBody(s) {
  const lifeforce = row('生命力', LIFEFORCE_TYPES.map(t =>
    chip({action: 'league-lifeforce', id: t.id, label: t.name,
      sub: `${count(s.lifeforce, t.id)}`, disabled: true})).join(''));
  const crafts = row('庄园工艺', HARVEST_CRAFTS.map(c => {
    const afford = canAfford(s.lifeforce, c.cost);
    return chip({action: 'league-harvest-craft', id: c.id,
      label: c.name.split('（')[0],
      sub: costText(c.cost, id => LIFEFORCE_TYPES.find(t => t.id === id)?.name ?? id),
      pressed: s.selectedCraft === c.id, cls: afford ? '' : 'lack', tip: c.name});
  }).join(''));
  const tags = row('标签', HARVEST_TAGS.map(tag =>
    chip({action: 'league-harvest-tag', id: tag, label: TAG_ZH[tag] ?? tag,
      pressed: s.selectedTag === tag})).join(''));
  const quality = row('品质附魔', [['attack', '攻击'], ['defence', '防御'], ['speed', '速度']]
    .map(([id, label]) => chip({action: 'league-harvest-quality', id, label,
      pressed: s.selectedQualityType === id})).join(''));
  return lifeforce + crafts + tags + quality;
}

function beastBody(s) {
  const crafts = row('野兽工艺', BEAST_CRAFTS.map(c => {
    const n = (s.beasts || []).filter(b => b.kind === c.beastKind).length;
    return chip({action: 'league-beast-craft', id: c.id, label: c.name,
      sub: `${c.beastName} ×${n}`, pressed: s.selectedBeastCraft === c.id,
      cls: n ? '' : 'lack', tip: n ? '' : `缺少${c.beastName}`});
  }).join(''));
  const imprints = (s.imprints || []).length
    ? row('印记', s.imprints.map(i => chip({action: 'league-restore-imprint',
        id: i.id, label: '恢复印记', sub: i.item?.name ?? i.itemId ?? ''})).join(''))
    : '';
  return crafts + imprints;
}

function metamorphBody(s) {
  if (s.metamorph) {
    const mods = (s.metamorph.mods || []).map(m =>
      chip({action: 'league-metamorph-mod', id: m, label: m, disabled: true})).join('');
    return row('异形', chip({action: 'league-apply', id: 'metamorph-claim',
      label: '领取奖励', sub: `Lv.${s.metamorph.level ?? '?'}`}) + mods);
  }
  const parts = METAMORPH_PARTS.map(part => {
    const owned = (s.metamorphParts || []).filter(p => p.part === part.id);
    const best = owned.reduce((a, p) => Math.max(a, p.level || 0), 0);
    return chip({action: 'league-metamorph-part', id: part.id, label: part.name,
      sub: owned.length ? `×${owned.length} · 最高 Lv.${best}` : '缺',
      disabled: !owned.length, cls: owned.length ? '' : 'lack'});
  }).join('');
  const ready = METAMORPH_PARTS.every(part =>
    (s.metamorphParts || []).some(p => p.part === part.id));
  return row('异形部件', parts) + row('执行', chip({action: 'league-apply',
    id: 'metamorph-assemble', label: '异形组装', sub: '执行',
    disabled: !ready, cls: 'primary'}));
}

function expeditionBody(s) {
  const merchantId = EXPEDITION_MERCHANTS.some(m => m.id === s.selectedMerchant)
    ? s.selectedMerchant : EXPEDITION_MERCHANTS[0].id;
  const merchant = EXPEDITION_MERCHANTS.find(m => m.id === merchantId);
  const merchants = row('探险商人', EXPEDITION_MERCHANTS.map(m =>
    chip({action: 'league-merchant', id: m.id, label: m.name,
      sub: `${m.coinName} ×${count(s.expeditionCoins, m.coin)}`,
      pressed: m.id === merchantId})).join(''));
  const artifactShort = id => {
    const a = EXPEDITION_ARTIFACTS.find(x => x.id === id);
    return a ? a.name.replace(merchant.name, '') : id;
  };
  const offers = row('货物', EXPEDITION_OFFERS.filter(o => o.merchant === merchantId)
    .map(o => {
      const price = expeditionOfferPrice(s, o);
      const stock = expeditionStockOf(s, o.id);
      const afford = canAfford(s.expeditionArtifacts, price);
      return chip({action: 'league-expedition-offer', id: o.id, label: o.name,
        sub: stock < 1 ? '已售罄' : costText(price, artifactShort),
        disabled: stock < 1, cls: afford && stock >= 1 ? '' : 'lack',
        tip: stock < 1 ? '刷新商人后再来' : afford ? '' : '文物不足'});
    }).join(''));
  const reroll = row('刷新', chip({action: 'league-apply', id: 'expedition-reroll',
    label: '刷新货物', sub: `${merchant.coinName} ×${count(s.expeditionCoins, merchant.coin)}`,
    disabled: count(s.expeditionCoins, merchant.coin) < 1}));
  return merchants + offers + reroll;
}

function catalystBody(s) {
  return row('催化剂', CATALYSTS.map(c => {
    const n = count(s.catalysts, c.id);
    return chip({action: 'league-catalyst', id: c.id, label: c.name,
      sub: `${c.label} · ×${n}`, pressed: s.selectedCatalyst === c.id,
      cls: n ? '' : 'lack'});
  }).join(''));
}

function doubleCorruptionBody(s) {
  const cost = costText(DOUBLE_CORRUPT_COST, id => CURRENCY_ZH[id] ?? id);
  const afford = canAfford(s.currency, DOUBLE_CORRUPT_COST);
  return row('双重腐化',
    chip({action: 'league-corrupt-cost', id: 'cost', label: '开启费用',
      sub: `${cost}（持有 ×${count(s.currency, 'exalt')}）`, disabled: true,
      cls: afford ? '' : 'lack'})
    + chip({action: 'league-corrupt-confirm', id: 'confirm', label: '确认损毁风险',
      sub: '销毁 / 双隐式 / 全白孔 / 重铸', pressed: s.corruptConfirmed === true}));
}

const PANEL_BODIES = {
  essence: essenceBody, anoint: anointBody, harvest: harvestBody,
  beast: beastBody, metamorph: metamorphBody, expedition: expeditionBody,
  catalyst: catalystBody, 'double-corruption': doubleCorruptionBody,
};
// Panels whose apply step is already a chip inside the body.
const SELF_APPLYING = new Set(['metamorph', 'expedition']);

export function leaguePanelsHtml(state = {}) {
  const s = {...(state.league ?? state), ...pickUi(state)};
  const active = LEAGUE_PANELS.some(p => p.id === (s.panel ?? s.activePanel))
    ? (s.panel ?? s.activePanel) : LEAGUE_PANELS[0].id;
  const panel = LEAGUE_PANELS.find(p => p.id === active);
  const tabs = row('赛季面板', LEAGUE_PANELS.map(p =>
    chip({action: 'league-panel', id: p.id, label: p.name,
      pressed: p.id === active})).join(''));
  const item = s.selectedItem
    ? row('目标装备', chip({action: 'league-item', id: s.selectedItem.id ?? '',
        label: s.selectedItem.name ?? '已选装备', disabled: true}))
    : '';
  const applyDisabled = active === 'double-corruption' && s.corruptConfirmed !== true;
  const apply = SELF_APPLYING.has(active) ? ''
    : row('执行', chip({action: 'league-apply', id: panel.action,
        label: panel.name, sub: '执行', disabled: applyDisabled, cls: 'primary'}));
  return `<section class="league-panels" aria-label="赛季面板">${tabs}${item}${
    PANEL_BODIES[active](s)}${apply}</section>`;
}

function pickUi(state) {
  const ui = {};
  for (const key of ['panel', 'activePanel', 'selectedItem', 'selectedEssence',
    'selectedRecipe', 'selectedCraft', 'selectedTag', 'selectedQualityType',
    'selectedBeastCraft', 'selectedMerchant', 'selectedCatalyst',
    'corruptConfirmed'])
    if (state[key] !== undefined) ui[key] = state[key];
  return ui;
}

// -------------------------------------------------------------- encounters

const pct = value => `${Math.round(value * 1000) / 10}%`;

export function leagueEncountersHtml(state = {}) {
  const disabled = new Set(state.disabledEncounters ?? state.exclude ?? []);
  const level = state.level ?? state.areaLevel ?? null;
  const chips = LEAGUE_ENCOUNTERS.map(e => {
    const locked = (level !== null && level < e.minLevel)
      || (e.mapOnly && state.isMap === false);
    const sub = [pct(e.chance), e.mapOnly ? '地图' : '', `Lv.${e.minLevel}+`]
      .filter(Boolean).join(' · ');
    return chip({action: 'league-encounter-toggle', id: e.id, label: e.name,
      sub, pressed: !disabled.has(e.id), cls: locked ? 'lack' : '',
      tip: locked ? `${e.description}\n尚未解锁` : e.description});
  }).join('');
  let active = '';
  const encounter = state.encounter;
  if (encounter) {
    const m = encounter.modifiers ?? {};
    const mods = [
      m.enemyHpMultiplier > 1 ? `敌生命 ×${m.enemyHpMultiplier}` : '',
      m.enemyDamageMultiplier > 1 ? `敌伤害 ×${m.enemyDamageMultiplier}` : '',
      m.quantityBonus ? `数量 +${pct(m.quantityBonus)}` : '',
      m.rarityBonus ? `稀有 +${pct(m.rarityBonus)}` : '',
      m.extraPacks ? `怪群 +${m.extraPacks}` : '',
    ].filter(Boolean).map(label =>
      chip({action: 'league-encounter-mod', id: label, label, disabled: true})).join('');
    const rewards = (encounter.rewards || []).map(r =>
      chip({action: 'league-encounter-reward', id: r.id,
        label: r.label ?? CURRENCY_ZH[r.id] ?? r.id, sub: `×${r.count}`,
        disabled: true})).join('');
    active = row('进行中遭遇',
      chip({action: 'league-encounter-resolve', id: encounter.encounterId ?? encounter.id ?? '',
        label: encounter.name ?? '赛季遭遇', sub: '结算', cls: 'primary'})
      + mods + rewards);
  }
  return `<section class="league-encounters" aria-label="赛季遭遇">${
    row('赛季遭遇', chips)}${active}</section>`;
}

// ----------------------------------------------------------- eldritch altar

const CATEGORY_ZH = {player: '玩家', minions: '异能爪牙', boss: '地图首领'};

export function eldritchAltarHtml(state = {}) {
  const atlas = normalizeEldritchAtlas(state.eldritch ?? state.atlas ?? {});
  const influences = row('异能影响', Object.values(ELDRITCH_INFLUENCES).map(inf => {
    const progress = influenceProgress(atlas, inf.id);
    const invitation = ELDRITCH_INVITATIONS[progress.nextInvitationId];
    return chip({action: 'league-influence', id: inf.id,
      label: `${inf.nameZh} · ${inf.forceZh}`,
      sub: `${progress.current}/${ELDRITCH_THRESHOLDS.pinnacleAt} · 还差 ${progress.remaining} 张得${invitation.nameZh}`,
      pressed: atlas.influence === inf.id, cls: inf.color});
  }).join(''));
  const bosses = row('异能首领', Object.values(ELDRITCH_BOSSES).map(boss => {
    const invitations = count(atlas.invitations, boss.invitationId);
    return chip({action: 'league-boss', id: boss.id,
      label: `${boss.nameZh}${atlas.defeated[boss.id] ? ' ✓' : ''}`,
      sub: `${ELDRITCH_INVITATIONS[boss.invitationId].nameZh} ×${invitations} · Lv.${boss.level}`,
      disabled: invitations < 1, cls: invitations ? '' : 'lack',
      tip: boss.arenaZh});
  }).join(''));

  let altar = '';
  const pending = state.altar;
  if (pending?.choices?.length) {
    const inf = ELDRITCH_INFLUENCES[pending.influence];
    altar = `<div class="league-altar" role="group" aria-label="异能祭坛" style="${ROW}">${
      pending.choices.map((choice, i) => {
        const index = choice.index ?? i;
        return `<button type="button" class="choice-chip league-altar-choice ${inf?.color ?? ''}" style="min-height:44px" data-action="league-altar-choice" data-id="${esc(index)}" aria-label="选择${esc(CATEGORY_ZH[choice.category] ?? choice.category)}：${esc(choice.upside?.text ?? '')}；${esc(choice.downside?.text ?? '')}"><b>${esc(CATEGORY_ZH[choice.category] ?? choice.category)}</b><small class="league-altar-up">＋${esc(choice.upside?.text ?? '')}</small><small class="league-altar-down">－${esc(choice.downside?.text ?? '')}</small></button>`;
      }).join('')}</div>`;
  }
  const taken = state.altarRun?.choices ?? [];
  const takenRow = taken.length
    ? row('已选祭坛', taken.map(choice =>
        chip({action: 'league-altar-taken', id: choice.downside?.id ?? '',
          label: CATEGORY_ZH[choice.category] ?? choice.category,
          sub: choice.upside?.text ?? '', disabled: true,
          tip: `－${choice.downside?.text ?? ''}`})).join(''))
    : '';
  return `<section class="league-eldritch" aria-label="异能祭坛">${influences}${bosses}${altar}${takenRow}</section>`;
}

// ------------------------------------------------------------------- whole

export function leagueViewHtml(state = {}) {
  return `<div class="league-view">${leaguePanelsHtml(state)}${
    leagueEncountersHtml(state)}${eldritchAltarHtml(state)}</div>`;
}
