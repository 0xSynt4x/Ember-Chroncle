import {SLOTS} from '../core/data.mjs';
import {validateSocketLayout} from '../items/socket-layout.mjs';
import {GEM_DEFINITIONS, gemInstance, gemInventory} from '../skills/gem-instances.mjs';
import {equippedGemGroups, equipmentSlotOrder, supportedActiveGems} from '../skills/gem-loadout.mjs';
import {canSupport} from '../skills/skill-data.mjs';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[character]));

const slotNames = new Map(SLOTS.map(slot => [slot.id, slot.name]));
const colorNames = new Set(['白', '红', '绿', '蓝']);

function socketLayout(item) {
  if (!item?.sockets) return null;
  const layout = item.sockets;
  if (!Array.isArray(layout.colors)) {
    throw new TypeError('装备插槽布局必须使用 colors、gemIds 和 linkGroups。');
  }
  validateSocketLayout(layout, layout.colors.length);
  return layout;
}

function gemRoles(definition) {
  const declared = new Set(Array.isArray(definition?.roles) ? definition.roles : []);
  const roles = [];
  if (declared.has('active') || definition?.category === 'active') roles.push('主动');
  if (declared.has('persistent') || definition?.category === 'persistent') roles.push('持续');
  if (declared.has('support') || definition?.category === 'support' || definition?.category === 'support-hybrid') {
    roles.push('辅助');
  }
  return roles;
}

function renderRoleBadges(definition) {
  const roles = gemRoles(definition);
  if (!roles.length) return '<span class="muted">角色信息缺失</span>';
  return roles.map(role => `<span class="gem-role gem-role-${role}">${role}</span>`).join(' ');
}

function displayName(instance, definition) {
  return definition?.name ?? `未知宝石定义（${instance.definitionId}）`;
}

function supportTargets(group, supportInstanceId) {
  return supportedActiveGems(group, canSupport)
    .filter(link => link.supportInstanceId === supportInstanceId && link.valid)
    .map(link => GEM_DEFINITIONS[link.activeDefinitionId]?.name ?? link.activeDefinitionId ?? '未知技能');
}

function renderGemDetails(instance, definition, group, qualityBonus = 0) {
  const name = displayName(instance, definition);
  const targets = group && gemRoles(definition).includes('辅助')
    ? supportTargets(group, instance.id)
    : [];
  const supportCopy = gemRoles(definition).includes('辅助')
    ? `<div class="muted gem-support-targets">同组兼容技能：${targets.length ? targets.map(escapeHtml).join('、') : '无'}</div>`
    : '';

  return `<div class="gem-details" data-instance-id="${escapeHtml(instance.id)}">
    <strong>${escapeHtml(name)}</strong>
    <span>Lv.${instance.level} · 品质 ${instance.quality}%${qualityBonus ? ` · 孔色 +${qualityBonus}%` : ''}</span>
    <span class="gem-roles" aria-label="宝石角色">${renderRoleBadges(definition)}</span>
    ${supportCopy}
  </div>`;
}

function renderSocketActions(slot, index, inventory) {
  if (!inventory.length) return '<span class="muted">仓库暂无可装入宝石</span>';
  return inventory.map(instance => {
    const name = displayName(instance, GEM_DEFINITIONS[instance.definitionId]);
    return `<button type="button" class="btn small" data-action="gem-socket" data-slot="${escapeHtml(slot)}" data-index="${index}" data-id="${escapeHtml(instance.id)}" aria-label="将 ${escapeHtml(name)} 装入第 ${index + 1} 孔">装入 ${escapeHtml(name)}</button>`;
  }).join('');
}

function renderSocket(state, item, slot, index, color, group, inventory) {
  const instanceId = item.sockets.gemIds[index];
  const instance = instanceId === null ? null : gemInstance(state, instanceId);
  const definition = instance ? GEM_DEFINITIONS[instance.definitionId] : null;
  const qualityBonus = group?.members.find(member => member.socketIndex === index)?.qualityBonus ?? 0;
  const colorLabel = colorNames.has(color) ? color + '孔' : '未知孔色';
  const equipped = instance ? renderGemDetails(instance, definition, group, qualityBonus) : '<span class="muted">空孔</span>';
  const unsocket = instance
    ? `<button type="button" class="btn small" data-action="gem-unsocket" data-slot="${escapeHtml(slot)}" data-index="${index}" data-id="${escapeHtml(instance.id)}">卸下</button>`
    : '';

  return `<div class="gem-socket gem-socket-${escapeHtml(color)}" data-slot="${escapeHtml(slot)}" data-index="${index}" data-color="${escapeHtml(color)}">
    <div class="gem-socket-heading">第 ${index + 1} 孔 · ${escapeHtml(colorLabel)}</div>
    ${equipped}
    <div class="gem-socket-actions" role="group" aria-label="${escapeHtml(slotNames.get(slot) ?? slot)}第 ${index + 1} 孔操作">
      ${unsocket}${renderSocketActions(slot, index, inventory)}
    </div>
  </div>`;
}

function groupFor(groups, slot, itemId, start) {
  return groups.find(group => group.equipmentSlot === slot && group.itemId === itemId &&
    (group.start ?? group.indexes?.[0]) === start) ?? null;
}

function renderEquipmentSlot(state, slot, inventory, equippedGroups) {
  const name = slotNames.get(slot) ?? slot;
  const item = state.equipment?.[slot] ?? null;
  const layout = socketLayout(item);
  const equipmentName = item ? (item.name ?? '已装备物品') : '未装备';
  const groups = layout
    ? [...layout.linkGroups].sort((left, right) => left[0] - right[0]).map(indexes => {
      const start = indexes[0];
      const group = groupFor(equippedGroups, slot, item.id, start);
      const sockets = indexes.map(index => renderSocket(state, item, slot, index, layout.colors[index], group, inventory)).join('');
      return `<div class="gem-link-group" data-start="${start}" data-link-group="${escapeHtml(item.id + ':' + start)}" aria-label="${escapeHtml(name)}第 ${start + 1} 连组">
        <div class="gem-link-group-label">第 ${start + 1} 连组 · ${indexes.length} 孔</div>
        <div class="gem-link-group-sockets">${sockets}</div>
      </div>`;
    }).join('')
    : '<p class="muted">该部位没有装备插槽。</p>';

  return `<article class="gem-equipment-slot" data-equipment-slot="${escapeHtml(slot)}">
    <header><strong>${escapeHtml(name)}</strong><span>${escapeHtml(equipmentName)}</span></header>
    ${groups || '<p class="muted">该装备没有插槽。</p>'}
  </article>`;
}

function renderInventoryGem(instance) {
  const definition = GEM_DEFINITIONS[instance.definitionId];
  return `<article class="gem-inventory-instance" data-instance-id="${escapeHtml(instance.id)}">
    ${renderGemDetails(instance, definition, null)}
  </article>`;
}

export function gemLoadoutView(state) {
  const equipment = state?.equipment ?? {};
  for (const slot of equipmentSlotOrder) socketLayout(equipment[slot]);

  const equippedGroups = equippedGemGroups(state);
  const inventory = gemInventory(state);
  const equipmentHtml = equipmentSlotOrder.map(slot => renderEquipmentSlot(state, slot, inventory, equippedGroups)).join('');
  const inventoryHtml = inventory.length
    ? inventory.map(renderInventoryGem).join('')
    : '<p class="muted">仓库为空。</p>';

  return `<section class="guide gem-loadout-view" id="gem-loadout-panel" aria-label="技能石仓库与装备插槽">
    <h2>技能石仓库与装备插槽</h2>
    <div class="gem-equipment-slots">${equipmentHtml}</div>
    <section class="gem-inventory" aria-label="未装配技能石仓库">
      <h3>技能石仓库 · ${inventory.length} 颗</h3>
      <div class="gem-inventory-list">${inventoryHtml}</div>
    </section>
  </section>`;
}
