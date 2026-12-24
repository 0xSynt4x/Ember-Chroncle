import {SLOTS} from '../core/data.mjs';
import {socketColorQuality, socketGroups} from '../items/socket-layout.mjs';
import {GEM_DEFINITIONS, gemDefinition, gemInstance} from './gem-instances.mjs';

const equipmentOrder = SLOTS.map(({id}) => id);
const socketColorNames = {red: '红', green: '绿', blue: '蓝'};
const definitionColors = definition => (definition?.attributeColors ?? [])
  .map(color => socketColorNames[color]).filter(Boolean);

export {gemDefinition};
export const equipmentSlotOrder = Object.freeze([...equipmentOrder]);
export const gemCatalog = Object.freeze(Object.values(GEM_DEFINITIONS));

function itemGroups(item) {
  if (!item?.sockets) return [];
  return socketGroups(item);
}

function groupGemIds(item, indexes) {
  return indexes.map(index => item.sockets.gemIds[index]);
}

function isSupport(definition) {
  return Boolean(definition?.roles?.includes('support')) ||
    definition?.category === 'support' || definition?.category === 'support-hybrid';
}

function isPersistent(definition) {
  return Boolean(definition?.roles?.includes('persistent')) || definition?.category === 'persistent';
}

function isActive(definition) {
  return Boolean(definition) && (definition.roles?.includes('active') || definition.category === 'active');
}

function sourceRecord({slot, item, group, socketIndex, instance, definition, role, supportedInstanceId = null, reason = ''}) {
  return {
    id: item.id + ':' + socketIndex + ':' + (instance?.id ?? 'empty') + ':' + role,
    kind: 'gem-instance',
    equipmentSlot: slot,
    itemId: item.id,
    socketIndex,
    linkGroupId: item.id + ':' + group.start,
    gemInstanceId: instance?.id ?? null,
    definitionId: definition?.id ?? instance?.definitionId ?? null,
    supportedInstanceId,
    mechanismId: definition?.mechanic?.id ?? definition?.effectId ?? definition?.id ?? null,
    role,
    activation: isPersistent(definition) || definition?.mechanic?.type === 'aura'
      ? 'persistent'
      : definition?.mechanic?.type === 'trigger' ? 'trigger'
        : role === 'support' ? 'passive' : 'scheduled',
    order: [equipmentOrder.indexOf(slot), socketIndex, group.start],
    valid: !reason,
    reason,
  };
}

export function equippedGemGroups(state) {
  const groups = [];
  for (const slot of equipmentOrder) {
    const item = state?.equipment?.[slot];
    if (!item?.id || !item.sockets) continue;
    for (const group of itemGroups(item).sort((a, b) => a.start - b.start)) {
      const ids = groupGemIds(item, group.indexes);
      const members = group.indexes.map((socketIndex, offset) => {
        const instanceId = ids[offset];
        const instance = instanceId ? gemInstance(state, instanceId) : null;
        const definition = instance ? gemDefinition(instance.definitionId) : null;
        const reason = instanceId && !instance ? '宝石实例不存在' : instance && !definition ? '宝石定义不存在' : '';
        const qualityBonus = definition ? socketColorQuality(
          item.sockets.colors, socketIndex, definitionColors(definition),
        ) : 0;
        return {socketIndex, instance, definition, qualityBonus, reason,
          equipmentSlot: slot, itemId: item.id, groupStart: group.start};
      });
      const active = members.filter(member => isActive(member.definition));
      const supports = members.filter(member => isSupport(member.definition));
      const persistent = members.filter(member => isPersistent(member.definition));
      groups.push({
        id: item.id + ':' + group.start,
        equipmentSlot: slot,
        itemId: item.id,
        indexes: [...group.indexes],
        start: group.start,
        members,
        active,
        persistent,
        supports,
        sources: members.flatMap(member => {
          if (!member.instance || !member.definition) return [];
          const roles = [];
          if (isActive(member.definition)) roles.push('active');
          if (isPersistent(member.definition)) roles.push('persistent');
          if (isSupport(member.definition)) roles.push('support');
          return roles.map(role => sourceRecord({
            slot, item, group, socketIndex: member.socketIndex, instance: member.instance,
            definition: member.definition, role, reason: member.reason,
          }));
        }),
      });
    }
  }
  return groups;
}

export function activeGemGroups(state) {
  return equippedGemGroups(state).filter(group => group.active.length > 0);
}

export function supportedActiveGems(group, canSupportGem) {
  return group.active.flatMap(active => group.supports.map(support => {
    const reason = canSupportGem && !canSupportGem(support.definition, active.definition) ?
      '不支持当前主动技能' : support.reason;
    return {
      activeInstanceId: active.instance?.id ?? null,
      supportInstanceId: support.instance?.id ?? null,
      activeDefinitionId: active.definition?.id ?? null,
      supportDefinitionId: support.definition?.id ?? null,
      source: sourceRecord({
        slot: group.equipmentSlot,
        item: {id: group.itemId},
        group,
        socketIndex: support.socketIndex,
        instance: support.instance,
        definition: support.definition,
        role: 'support',
        supportedInstanceId: active.instance?.id ?? null,
        reason,
      }),
      valid: !reason,
      reason,
    };
  }));
}

export function activeGemOrder(state) {
  return activeGemGroups(state).flatMap(group => group.active.map(active => ({
    ...active,
    groupId: group.id,
    equipmentSlot: group.equipmentSlot,
    groupStart: group.start,
    order: [equipmentOrder.indexOf(group.equipmentSlot), active.socketIndex, group.start],
    supports: group.supports,
  })));
}

export function validateGemLoadout(state) {
  const seen = new Map();
  for (const group of equippedGemGroups(state)) {
    for (const member of group.members) {
      if (!member.instance) {
        if (member.reason) throw Error(member.reason);
        continue;
      }
      const previous = seen.get(member.instance.id);
      if (previous) throw Error('宝石实例重复引用：' + member.instance.id);
      seen.set(member.instance.id, group.itemId + ':' + member.socketIndex);
      if (!member.definition) throw Error('宝石定义不存在：' + member.instance.definitionId);
    }
  }
  return true;
}
