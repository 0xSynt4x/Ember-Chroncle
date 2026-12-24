const ATTRIBUTE_ROWS = [
  ['strength', '力量'],
  ['dexterity', '敏捷'],
  ['intelligence', '智慧'],
];

export function renderCharacterAttributes(stats, formatValue) {
  const rows = ATTRIBUTE_ROWS.map(([attribute, label]) => `
      <div class="attribute-row">
        <span>${label}</span>
        <strong data-character-attribute="${attribute}">${formatValue(stats[attribute])}</strong>
      </div>`).join('');

  return `
    <section class="character-attributes" aria-labelledby="character-attributes-title">
      <p class="section-mini-title" id="character-attributes-title">基础属性</p>
      <div class="attribute-grid">${rows}
      </div>
    </section>`;
}
