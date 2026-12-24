import { pobModText } from '../items/pob-mods.mjs';
import { isRingSlot } from '../core/engine.mjs';
import { fusionOffer } from '../items/fusion.mjs';

export function fusionView(s, item, esc) {
  if (!item) return '';
  const groups = [];
  const reasons = new Set();
  for (const donor of s.inventory) {
    if (donor.id === item.id || donor.rarity !== 'rare') continue;
    if (donor.slot !== item.slot && !(isRingSlot(item.slot) && isRingSlot(donor.slot))) continue;
    const { reason, fee, cost, choices } = fusionOffer(s, item, donor);
    if (!choices?.length) {
      if (reason) reasons.add(reason);
      continue;
    }
    const label = `${donor.name} · 物等 ${donor.level} · ${donor.id}`;
    const buttons = choices.map(mod => {
      const side = donor.prefixes.some(a => a.id === mod.id) ? '前缀' : '后缀';
      return `<button type="button" class="btn small" style="flex:1 1 12rem;min-inline-size:0;min-block-size:44px;white-space:normal;overflow-wrap:anywhere;line-height:1.7" data-action="fuse" data-id="${esc(item.id)}" data-donor="${esc(donor.id)}" data-mod="${esc(mod.id)}"${reason ? ' disabled' : ''}>
        <span>继承${side} · ${esc(mod.name)} T${esc(String(mod.tier))}<br><strong class="gold">${esc(pobModText(mod))}</strong></span>
      </button>`;
    }).join('');
    groups.push(`<p style="overflow-wrap:anywhere">消耗 <strong class="gold">${esc(label)}</strong><br>${esc(`${fee} 金币 · ${cost} 混沌石`)}${reason ? ` · ${esc(reason)}` : ''}</p>
      <div class="bench-actions" role="group" aria-label="${esc(label)}">${buttons}</div>`);
  }
  return `<details id="fusion-panel" class="panel bench-panel">
    <summary>装备合成 · ${groups.length ? `${groups.length} 件候选材料` : '暂无可继承词缀'}</summary>
    <p>确认后消耗整件材料，继承一条适用于目标基底和物等的普通词缀，填入同侧空位。保留全部数值，阶级按目标基底显示。</p>
    ${groups.join('') || `<p>${reasons.size ? esc([...reasons].join(' ')) : '请在背包中准备另一件同部位的稀有装备（左右戒指通用）。两件都不能有镜像、保险或腐化，材料还须未受保护且没有分裂词缀。'}</p>`}
  </details>`;
}
