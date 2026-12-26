import {SLOTS} from '../core/data.mjs';
import {CLASS_RULES, WEAPON_TYPES} from '../core/class-rules.mjs';
import {legendOffer} from '../items/legends.mjs';
import {gearArt} from './gear-art.mjs';
import {huntView, legendDetails} from './hunt-view.mjs';
import {POB_UNIQUES, uniqueInDropPool, uniqueExclusionReason} from '../items/pob-uniques.mjs';
import {baseDefinition} from '../items/item-bases.mjs';

const option = (id, label, value) => `<option value="${id}" ${value === id ? 'selected' : ''}>${label}</option>`;
const escapeText = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

function legendCard(def, slot, selected) {
  const labels = def.lines.filter(line => line.mapped).map(line => line.label);
  const info = `${baseDefinition(def).name} · 物等 ${def.dropLevel}`;
  return `<button class="legend-choice" data-action="legend-pick" data-id="${escapeText(def.id)}" aria-pressed="${selected === def}">
    <span class="relic">${gearArt({slot, weaponType:def.weaponType})}</span>
    <span><b>${escapeText(def.name)} · ${info}</b><span class="muted">${[...new Set(labels)].slice(0, 3).join(' · ')}</span></span>
  </button>`;
}

// Read the catalogue directly. Opening a card must not advance the character's random sequence.
export function legendView(s, part, weapon, uniqueId) {
  const {id:slot} = SLOTS.find(p => p.id === part) || SLOTS[0];
  const rule = CLASS_RULES[s.classId];
  const type = [weapon, s.equipment.weapon?.weaponType, rule.weapon].find(t => rule.weapons.includes(t));
  const offer = legendOffer(s);
  const catalogue = POB_UNIQUES.filter(def => def.slot === (slot.startsWith('ring') ? 'ring' : slot) &&
    (slot !== 'weapon' || def.weaponType === type)).sort((a,b) => a.dropLevel - b.dropLevel);
  const choices = catalogue.filter(def => uniqueInDropPool(def) && def.dropLevel <= offer.itemLevel);
  const others = catalogue.filter(def => !uniqueInDropPool(def) || def.dropLevel > offer.itemLevel);
  const selected = choices.find(def => def.id === uniqueId);
  const controls = `<div class="legend-picks">
    <label>部位<select class="select" id="legend-part">${SLOTS.map(p => option(p.id, p.name, slot)).join('')}</select></label>
    ${slot === 'weapon' ? `<label>类别<select class="select" id="legend-type">${rule.weapons.map(t => option(t, WEAPON_TYPES[t].name, type)).join('')}</select></label>` : ''}
  </div>`;
  const price = `永夜王座印记 ${offer.marks} / ${offer.markCost}　远古石 ${offer.ancient} / ${offer.ancientCost}`;
  const archive = others.map(def => `<details><summary>${escapeText(def.name)} · ${uniqueInDropPool(def) ? `需物等 ${def.dropLevel}` : uniqueExclusionReason(def)}</summary>${legendDetails(def)}</details>`).join('');
  const body = `<div class="legend-book" style="overflow-wrap:anywhere">${controls}
    <p class="gold">${price}</p>
    <p class="muted">兑换物等 ${offer.itemLevel} · ${choices.length} 件可选　${offer.reason || '固定基底与词条，随机掷值。'}</p>
    ${selected ? legendDetails(selected) : ''}
    ${choices.map(def => legendCard(def, slot, selected)).join('')}
    ${archive ? `<details class="affix-guide"><summary>其他传奇（物等不足或不掉落） · ${others.length} 件</summary>${archive}</details>` : ''}
  </div>`;
  const actions = `<button class="btn" data-action="bounties">首领悬赏</button>
    <button class="btn primary" data-action="legend-confirm" data-id="${escapeText(selected?.id ?? '')}" ${selected && offer.canClaim ? '' : 'disabled'}>${selected ? `兑换「${escapeText(selected.name)}」` : '请先选择传奇'}</button>`;
  return {title:'传奇图鉴', subtitle:'王座印记与远古石可兑换传奇。追猎奖励使用专属印记。', body:huntView(s) + body, actions};
}
