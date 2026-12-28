// Read-only socket board for equipment hover/detail cards: socket
// colours, gold link bars and socketed gems drawn graphically (same
// classes as the skill page paper doll), no socket-count text.
import {GEM_DEFINITIONS, gemInstance} from '../skills/gem-instances.mjs';
import {pobGemDisplayName} from '../skills/skill-data.mjs';
import {gemDisplayText} from './gem-display.mjs';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const colorClass = {'红': 'red', '绿': 'green', '蓝': 'blue', '白': 'white'};
// Classic PoE socket positions: two columns, snake order.
const positions = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 2], [1, 2]];

function gemColorName(definition) {
  const colors = definition?.attributeColors ?? [];
  if (colors.includes('red')) return '红';
  if (colors.includes('green')) return '绿';
  if (colors.includes('blue')) return '蓝';
  return '白';
}

function gemName(instance, definition) {
  if (!definition) return `未知宝石（${instance.definitionId}）`;
  const support = definition.category === 'support'
    || (definition.roles ?? []).includes('support');
  return pobGemDisplayName(instance.definitionId, support ? 'support' : 'active')
    .replace(/^PoB [^·]+· /, '');
}

export function socketBoardHtml(state, item) {
  const layout = item?.sockets;
  if (!layout?.colors?.length) return '';
  const bars = [];
  for (const group of layout.linkGroups ?? []) {
    for (let i = 0; i + 1 < group.length; i++) {
      const [x1, y1] = positions[group[i]] ?? [0, 0];
      const [x2, y2] = positions[group[i + 1]] ?? [0, 0];
      bars.push(`<span class="gem-link-bar ${y1 === y2 ? 'gem-link-h' : 'gem-link-v'}" style="--x:${Math.min(x1, x2)};--y:${Math.min(y1, y2)}" aria-hidden="true"></span>`);
    }
  }
  const sockets = layout.colors.map((color, index) => {
    const instanceId = layout.gemIds?.[index];
    const instance = instanceId ? gemInstance(state, instanceId) : null;
    const definition = instance ? GEM_DEFINITIONS[instance.definitionId] : null;
    const [x, y] = positions[index] ?? [index % 2, Math.floor(index / 2)];
    const cls = `gem-socket gem-socket-${colorClass[color] ?? 'white'} ${instance ? 'filled' : 'empty'}`;
    const disc = instance
      ? `<span class="gem-disc gem-disc-${colorClass[gemColorName(definition)]}${definition?.category === 'support' ? ' gem-disc-support' : ''}" aria-hidden="true"><span class="gem-disc-face">${escapeHtml(gemName(instance, definition).slice(0, 1))}</span><span class="gem-disc-level">${instance.level}</span></span>`
      : '';
    const title = instance
      ? gemDisplayText(instance.definitionId, {level: instance.level, quality: instance.quality,
          name: gemName(instance, definition), description: definition?.description, tags: definition?.tags})
        || `${gemName(instance, definition)} 等级${instance.level}`
      : `${color}孔`;
    return `<span class="${cls}" style="--x:${x};--y:${y}" data-color="${escapeHtml(color)}" title="${escapeHtml(title)}">${disc}</span>`;
  }).join('');
  const rows = Math.max(...layout.colors.map((_, index) => positions[index]?.[1] ?? 0)) + 1;
  const cols = Math.max(...layout.colors.map((_, index) => positions[index]?.[0] ?? 0)) + 1;
  return `<div class="gem-board socket-board-hover" style="--rows:${rows};--cols:${cols}" role="img" aria-label="插槽">${bars.join('')}${sockets}</div>`;
}
