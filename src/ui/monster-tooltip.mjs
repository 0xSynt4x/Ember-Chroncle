import {MONSTER_RARITY, monsterModifierDetails} from '../combat/monster-mods.mjs';
import {escHtml as esc} from '../core/util.mjs';

const cards = new WeakMap();
// Read the same 3.19 modifier definitions used by combat. Unsupported
// mechanics stay visible as such instead of being presented as bonuses.
export function monsterTooltipHtml(enemy) {
  if (!enemy) return '';
  const key = monsterTooltipKey(enemy), cached = cards.get(enemy);
  if (cached?.key === key) return cached.html;
  const rarity = MONSTER_RARITY[enemy.rarity] || MONSTER_RARITY.normal;
  const mods = monsterModifierDetails(enemy);
  const html = `<div class="monster-card"><header><strong style="color:${rarity.color}">${esc(enemy.name)}</strong><span>${esc(rarity.name)}${enemy.isBoss ? ' · 首领' : ''}</span></header>${mods.length
    ? mods.map(mod => `<section class="monster-card-mod"><b>${esc(mod.name)}</b>${mod.lines.map(line => `<div${line.status === 'unimplemented' ? ' class="monster-mod-unimplemented"' : ''}>${esc(line.text)}${line.status === 'unimplemented' ? '<small>未实现</small>' : ''}</div>`).join('')}</section>`).join('')
    : '<p class="muted">无额外怪物词缀</p>'}</div>`;
  cards.set(enemy, {key, html});
  return html;
}

export const monsterTooltipKey = enemy => enemy
  ? JSON.stringify([enemy.name, enemy.rarity, !!enemy.isBoss, enemy.startedAt, enemy.monsterMods || []])
  : '';
