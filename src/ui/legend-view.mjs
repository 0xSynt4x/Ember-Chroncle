import {SLOTS} from '../core/data.mjs';
import {CLASS_RULES, WEAPON_TYPES} from '../core/class-rules.mjs';
import {legendOffer} from '../items/legends.mjs';
import {gearArt} from './gear-art.mjs';
import {huntView, legendDetails} from './hunt-view.mjs';
import {POB_UNIQUES, uniqueInDropPool, uniqueDisplayName} from '../items/pob-uniques.mjs';
import {uniqueTier} from '../items/unique-tiers.mjs';
import {baseDefinition} from '../items/item-bases.mjs';

const option = (id, label, value) => `<option value="${id}" ${String(value) === String(id) ? 'selected' : ''}>${label}</option>`;
const escapeText = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const TIER_COLORS = ['#ffd76a','#ff9d5c','#e8b4f0','#9abfff','#a8c8a0','#8a97a5'];

function ownedUniqueIds(s) {
  const ids = new Set();
  const collect = item => { if (item?.uniqueId) ids.add(item.uniqueId); };
  Object.values(s.equipment || {}).forEach(collect);
  (s.inventory || []).forEach(collect);
  (s.stash || []).forEach(collect);
  return ids;
}

function legendCard(def, selected, owned, eligible) {
  const tier = uniqueTier(def);
  const search = `${def.name} ${def.english} ${uniqueDisplayName(def)} ${baseDefinition(def).name}`.toLowerCase();
  return `<button class="legend-card${owned ? ' owned' : ' unowned'}${eligible ? '' : ' ineligible'}"
    data-action="legend-pick" data-id="${escapeText(def.id)}" aria-pressed="${selected === def}"
    data-search="${escapeText(search)}" aria-label="${escapeText(uniqueDisplayName(def))}，T${tier}${owned ? '，已获得' : '，未获得'}">
    <span class="legend-tier" style="--tier-color:${TIER_COLORS[tier]}">T${tier}</span>
    <span class="relic">${gearArt({slot: def.slot, weaponType: def.weaponType, baseId: def.baseId, uniqueId: def.id})}</span>
    <span class="legend-name">${escapeText(uniqueDisplayName(def))}</span>
    <span class="legend-base">${escapeText(baseDefinition(def).name)} · ${def.dropLevel}</span>
    <span class="legend-tip" role="tooltip">${legendDetails(def)}</span>
  </button>`;
}

// 传奇图鉴：池内传奇网格，悬停看完整属性；点击选中走王座兑换。
export function legendView(s, part, weapon, uniqueId, filters = {}) {
  const slot = part === 'all' ? 'all' : (SLOTS.find(p => p.id === part) || SLOTS[0]).id;
  const rule = CLASS_RULES[s.classId];
  const type = [weapon, s.equipment.weapon?.weaponType, rule.weapon].find(t => WEAPON_TYPES[t]);
  const offer = legendOffer(s);
  const owned = ownedUniqueIds(s);
  const pool = POB_UNIQUES.filter(uniqueInDropPool);
  let catalogue = pool.filter(def =>
    slot === 'all' || (def.slot === (slot.startsWith('ring') ? 'ring' : slot) &&
      (slot !== 'weapon' || def.weaponType === type)));
  if (filters.tier !== undefined && filters.tier !== '' && filters.tier !== 'all')
    catalogue = catalogue.filter(def => uniqueTier(def) === Number(filters.tier));
  if (filters.ownedOnly) catalogue = catalogue.filter(def => owned.has(def.id));
  catalogue.sort((a, b) => uniqueTier(a) - uniqueTier(b) || a.dropLevel - b.dropLevel);
  const selected = catalogue.find(def => def.id === uniqueId);
  const eligible = def => def.dropLevel <= offer.itemLevel;
  const controls = `<div class="legend-controls">
    <input id="legend-search" type="search" placeholder="搜名称" aria-label="搜索传奇">
    <select class="select" id="legend-part" aria-label="部位">
      ${option('all', '全部', slot)}${SLOTS.map(p => option(p.id, p.name, slot)).join('')}
    </select>
    ${slot === 'weapon' ? `<select class="select" id="legend-type" aria-label="武器类别">${Object.keys(WEAPON_TYPES).map(t => option(t, WEAPON_TYPES[t].name, type)).join('')}</select>` : ''}
    <select class="select" id="legend-tier" aria-label="档位">
      ${option('all', '全部', filters.tier ?? 'all')}${[0,1,2,3,4,5].map(t => option(t, `T${t}`, filters.tier ?? 'all')).join('')}
    </select>
    <label class="legend-owned-toggle"><input type="checkbox" id="legend-owned" ${filters.ownedOnly ? 'checked' : ''}>已获得</label>
    <span class="legend-count">${owned.size} / ${pool.length}</span>
  </div>`;
  const body = `<div class="legend-book">
    ${controls}
    <div class="legend-price"><span>印记 ${offer.marks}/${offer.markCost}</span><span>远古石 ${offer.ancient}/${offer.ancientCost}</span><span>物等 ${offer.itemLevel}</span></div>
    ${selected ? `<div class="legend-selected">${legendDetails(selected)}</div>` : ''}
    <div class="legend-grid">${catalogue.map(def =>
      legendCard(def, selected, owned.has(def.id), eligible(def))).join('') ||
      '<p class="muted legend-none">无匹配传奇</p>'}</div>
  </div>`;
  const canClaim = selected && eligible(selected) && offer.canClaim;
  const actions = `<button class="btn" data-action="bounties">首领悬赏</button>
    <button class="btn primary" data-action="legend-confirm" data-id="${escapeText(selected?.id ?? '')}" ${canClaim ? '' : 'disabled'}>${selected ? `兑换「${escapeText(uniqueDisplayName(selected))}」` : '选一件传奇'}</button>`;
  return {title:'传奇图鉴', subtitle:'', body:huntView(s) + body, actions};
}
