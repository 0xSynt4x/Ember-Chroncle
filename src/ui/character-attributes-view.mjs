// 角色档案属性面板：数值全部取自 getStats 结算结果（与战斗同一份），不另算假数。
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

const n = v => Math.round(Number(v) || 0).toLocaleString('zh-CN');
const p1 = v => `${((Number(v) || 0) * 100).toFixed(1).replace(/\.0$/, '')}%`;
const p0 = v => `${Math.round((Number(v) || 0) * 100)}%`;
const dim = x => { const v = Number(x) || 0; return v / (1 + v / 2); }; // 与 loot-tuning diminishedBonus 同式

function cell(color, label, value, tip, attr = '') {
  // 零值弱化只降视觉权重，数值与悬浮说明照常（循环优化2 可读性）。
  const zero = /^0(?![\d.])/.test(String(value)) ? ' is-zero' : '';
  return `<div class="sheet-cell${zero}" tabindex="0" style="--cell-color:${color}" data-tip="${tip}"${attr}><i></i><span>${label}</span><strong>${value}</strong></div>`;
}
function group(title, cells) {
  return `<section class="sheet-group">${title?`<h3>${title}</h3>`:''}<div class="sheet-grid">${cells.join('')}</div></section>`;
}

export function renderCharacterSheet(stats, { charges } = {}) {
  const s = stats;
  const cap = charges?.enabled ? charges.cap : { frenzy: 3 + (s.maxFrenzyCharges||0), power: 3 + (s.maxPowerCharges||0), endurance: 3 + (s.maxEnduranceCharges||0) };
  const cur = k => charges?.stacks?.[k]?.length || 0;
  const res = (key, label, color, maxKey) => {
    const value = s[key] || 0;
    const limit = (key === 'chaosResistance' ? 0.75 : s.resistCap ?? 0.75) + (s[maxKey] || 0);
    const uncapped = s.uncappedResistances?.[key.replace('Resistance', '')];
    const over = uncapped != null && uncapped > limit + 1e-9;
    return cell(color, label, `${p0(value)}<small>/${p0(limit)}</small>`,
      `${label}抗性 ${p1(value)}，上限 ${p0(limit)}${uncapped != null ? `，未封顶 ${p1(uncapped)}` : ''}`,
      ` data-sheet-res="${key}"${over ? ' data-overcap="1"' : ''}`);
  };
  const parts = s.damageParts || {};
  return `<div class="character-sheet">` +
    group('', [
      cell('#e05252', '生命', n(s.maxHp), `生命上限 ${n(s.maxHp)}${s.fullLife > s.maxHp ? `（总量 ${n(s.fullLife)}，预留 ${n(s.fullLife - s.maxHp)}）` : ''}`),
      cell('#4a7fd4', '魔力', n(s.manaCap), `可用魔力 ${n(s.manaCap)}${s.maxMana > s.manaCap ? `（总量 ${n(s.maxMana)}，预留 ${n(s.maxMana - s.manaCap)}）` : ''}`),
      cell('#7fd4e0', '护盾', n(s.barrierMax), `能量护盾上限 ${n(s.barrierMax)}，充能 ${n(s.chargeRate)}/秒`),
      cell('#e05252', '生命回复', `${n(s.regen)}/秒`, `每秒再生生命 ${n(s.regen)}`),
      cell('#4a7fd4', '魔力回复', `${n(s.manaRegen)}/秒`, `每秒回复魔力 ${n(s.manaRegen)}`),
      cell('#b8c4cc', '结界', n(s.ward), `结界 ${n(s.ward)}，破碎后恢复`),
    ]) +
    `<section class="sheet-group"><h3>属性</h3>${renderCharacterAttributes(s, n)}</section>` +
    group('抗性', [
      res('fireResistance', '火', '#ff7a3c', 'maxFireResistance'),
      res('coldResistance', '冰', '#5cc8e6', 'maxColdResistance'),
      res('lightningResistance', '电', '#ffd21f', 'maxLightningResistance'),
      res('chaosResistance', '混沌', '#b06fd4', 'maxChaosResistance'),
    ]) +
    group('防御', [
      cell('#c8a86a', '护甲', n(s.armor), `护甲 ${n(s.armor)}，物理减伤 ${p1(s.reduction)}`),
      cell('#8fd48a', '闪避', p1(s.evasion), `闪避值 ${n(s.evasionRating)}，闪避率 ${p1(s.evasion)}（上限 50%）`),
      cell('#d4d4d4', '格挡', p0(s.block), `攻击格挡 ${p1(s.block)}，上限 ${p0(s.maxBlock)}`),
      cell('#a8c8e8', '法术格挡', p0(s.spellBlock), `法术格挡 ${p1(s.spellBlock)}，上限 ${p0(s.maxSpellBlock)}`),
      cell('#e8d48a', '压制', p0(s.suppression), `法术压制 ${p1(s.suppression)}，压制时法术伤害减半`),
      cell('#c88a8a', '少受伤害', p1(s.lessDamageTaken), `承受伤害降低 ${p1(s.lessDamageTaken)}`),
    ]) +
    group('进攻', [
      cell('#ffd21f', s.vaalSoulGate ? 'DPS·灵魂门控' : 'DPS', n(s.dps), `直击 DPS ${n(s.dps)}（对当前区域普通怪过护甲/抗性减伤，含暴击期望，不含持续伤害）${s.vaalSoulGate ? `；灵魂门控：此为瓦尔版数值，灵魂满（${s.vaalSoulGate.soulCost} 灵魂）时才打出，无灵魂时自动施放普通版${s.vaalSoulGate.baseName}` : ''}`),
      cell('#e8e8e8', '单次伤害', n(s.averageHit ?? s.damage), `对当前区域普通怪减伤后平均单次伤害 ${n(s.averageHit ?? s.damage)}，间隔 ${(s.interval || 0).toFixed(2)} 秒`),
      cell('#ff9a3c', '暴击', p1(s.effectiveCritChance ?? s.critChance), `有效暴击率 ${p1(s.effectiveCritChance ?? s.critChance)}（暴击率 ${p1(s.critChance)} × 命中率 ${p1(s.hitChance)}，攻击暴击过确认掷骰），暴击倍率 ${(s.critMulti || 1.5).toFixed(2)} 倍`),
      cell('#8fd4c8', '命中', p1(s.hitChance), `命中值 ${n(s.accuracy)}，对当前区域命中率 ${p1(s.hitChance)}`),
      cell('#d48a8a', '攻击速度', p1(s.attackSpeed), `攻击速度加成 ${p1(s.attackSpeed)}`),
      cell('#8a9ad4', '施法速度', p1(s.castSpeed), `施法速度加成 ${p1(s.castSpeed)}`),
      cell('#a8d48a', '移动速度', p1(s.effectiveMovementSpeed ?? s.movementSpeed), `移动速度加成 ${p1(s.effectiveMovementSpeed ?? s.movementSpeed)}；普通怪群首击抢先 ${(s.packLead||0).toFixed(2)} 秒（移速按一半计入，上限 0.5 秒/技能间隔一半，零头累计，首领不吃）`),
      cell('#c8b8e8', '范围', p1(s.areaPct), `效果范围加成 ${p1(s.areaPct)}，额外投射物 ${s.additionalProjectiles || 0}`),
    ]) +
    group('伤害构成', [
      cell('#d4d4d4', '物理', n(parts.physical), `单次物理伤害 ${n(parts.physical)}`),
      cell('#ff7a3c', '火焰', n(parts.fire), `单次火焰伤害 ${n(parts.fire)}，火焰穿透 ${p1((s.elementalPenetration || 0) + (s.firePenetration || 0))}`),
      cell('#5cc8e6', '冰霜', n(parts.cold), `单次冰霜伤害 ${n(parts.cold)}，冰霜穿透 ${p1((s.elementalPenetration || 0) + (s.coldPenetration || 0))}`),
      cell('#ffd21f', '闪电', n(parts.lightning), `单次闪电伤害 ${n(parts.lightning)}，闪电穿透 ${p1((s.elementalPenetration || 0) + (s.lightningPenetration || 0))}`),
      cell('#b06fd4', '混沌', n(parts.chaos), `单次混沌伤害 ${n(parts.chaos)}，混沌穿透 ${p1(s.chaosPenetration)}`),
    ]) +
    group('', [
      cell('#e05252', '生命偷取', p1(s.lifeLeech), `生命偷取 ${p1(s.lifeLeech)}，每秒上限 ${n(s.lifeLeechCap)}`),
      cell('#4a7fd4', '魔力偷取', p1(s.manaLeech), `魔力偷取 ${p1(s.manaLeech)}，每秒上限 ${n(s.manaLeechCap)}`),
      cell('#7fd4e0', '护盾偷取', p1(s.energyShieldLeech), `能量护盾偷取 ${p1(s.energyShieldLeech)}`),
      cell('#e88a8a', '击中回血', n(s.lifeOnHit), `击中回复生命 ${n(s.lifeOnHit)}`),
      cell('#e8b8b8', '击杀回血', n(s.lifeOnKill), `击杀回复生命 ${n(s.lifeOnKill)}`),
      cell('#8ab8e8', '击杀回魔', n(s.manaOnKill), `击杀回复魔力 ${n(s.manaOnKill)}`),
    ]) +
    group('', [
      cell('#4caf6d', '狂怒球', `${cur('frenzy')}<small>/${cap.frenzy}</small>`, `狂怒球 ${cur('frenzy')} / 上限 ${cap.frenzy}`),
      cell('#4a7fd4', '暴击球', `${cur('power')}<small>/${cap.power}</small>`, `暴击球 ${cur('power')} / 上限 ${cap.power}`),
      cell('#e05252', '耐力球', `${cur('endurance')}<small>/${cap.endurance}</small>`, `耐力球 ${cur('endurance')} / 上限 ${cap.endurance}`),
    ]) +
    group('', [
      cell('#ffd21f', '数量 IIQ', p1(s.itemQuantity), `物品数量 ${p1(s.itemQuantity)}，递减后有效 ${p1(dim(s.itemQuantity))}`),
      cell('#ff9a3c', '稀有 IIR', p1(s.itemRarity), `物品稀有度 ${p1(s.itemRarity)}，递减后有效 ${p1(dim(s.itemRarity))}`),
      cell('#a8d48a', '经验', p1(s.experiencePct), `经验加成 ${p1(s.experiencePct)}`),
    ]) +
    `</div>`;
}
