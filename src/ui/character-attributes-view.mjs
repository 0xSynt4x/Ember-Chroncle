const ATTRIBUTE_ROWS = [
  ['strength', '力', '#e05252'],
  ['dexterity', '敏', '#4caf6d'],
  ['intelligence', '智', '#4a7fd4'],
];

export function renderCharacterAttributes(stats, formatValue) {
  const rows = ATTRIBUTE_ROWS.map(([attribute, label, color]) => `
      <div class="attribute-orb" style="--attr-color:${color}" data-tip="${label}">
        <strong data-character-attribute="${attribute}">${formatValue(stats[attribute])}</strong>
        <small>${label}</small>
      </div>`).join('');
  return `<section class="character-attributes"><div class="attribute-grid">${rows}</div></section>`;
}
