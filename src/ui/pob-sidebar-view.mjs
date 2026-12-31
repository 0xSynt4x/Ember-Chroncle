// PoB 式状态栏（2026-12-30 用户拍板）：行囊页最左侧常驻，紧凑窄栏
// 分组排版（进攻/属性/生命/承伤防御），数值全部取 getStats +
// survivalReport 同一份结算（与战斗/战斗推演一致），不另算假数。
// 纯渲染组件：入参 stats/survival/skill，换装加点重渲染即实时更新。
const n = v => Math.round(Number(v) || 0).toLocaleString('zh-CN');
const n1 = v => (Number(v) || 0).toLocaleString('zh-CN', { maximumFractionDigits: 1 });
const p1 = v => `${((Number(v) || 0) * 100).toFixed(1).replace(/\.0$/, '')}%`;
const p0 = v => `${Math.round((Number(v) || 0) * 100)}%`;

function row(label, value, tip, cls = '') {
  const zero = /^0(?![\d.])/.test(String(value)) ? ' is-zero' : '';
  return `<div class="pob-row${zero} ${cls}" tabindex="0" data-tip="${tip}"><span>${label}</span><strong>${value}</strong></div>`;
}
function group(title, rows) {
  return `<section class="pob-group"><h3>${title}</h3>${rows.join('')}</section>`;
}

export function pobSidebarView({ stats: s, survival, skill, skillLevel, esc }) {
  const parts = s.damageParts || {};
  const partText = [['物理', parts.physical], ['火焰', parts.fire], ['冰霜', parts.cold],
    ['闪电', parts.lightning], ['混沌', parts.chaos]]
    .filter(([, v]) => v > 0).map(([k, v]) => `${k} ${n(v)}`).join(' · ') || '无';
  const speed = s.interval > 0 ? 1 / s.interval : 0;
  const res = (key, label, cls, maxKey) => {
    const limit = (key === 'chaosResistance' ? 0.75 : s.resistCap ?? 0.75) + (s[maxKey] || 0);
    const uncapped = s.uncappedResistances?.[key.replace('Resistance', '')];
    return row(label, `${p0(s[key])}<small>/${p0(limit)}</small>`,
      `${label} ${p1(s[key])}，上限 ${p0(limit)}${uncapped != null ? `，未封顶 ${p1(uncapped)}` : ''}`, cls);
  };
  const lim = survival?.limits || {};
  const maxHit = (label, key, cls) => row(label, n(lim[key]),
    `单次${label.replace('最大承伤', '')}击中最多承受 ${n(lim[key])}（生命+护盾+魔力缓冲池按减伤折算，护甲按当前区域怪物击中量 ${n(survival?.typicalHit)} 算）`, cls);
  const deployNote = (s.deploymentCount && Math.abs(s.deploymentCount - 1) > .01)
    ? `，含部署数量 ×${(s.deploymentCount).toFixed(2).replace(/\.?0+$/, '')}` : '';
  const gate = s.vaalSoulGate;
  const gateLabel = gate ? '·灵魂门控' : '';
  const gateTip = gate
    ? `；灵魂门控：此为瓦尔版数值，灵魂满（${gate.soulCost} 灵魂）时才打出，无灵魂时自动施放普通版${esc(gate.baseName)}`
    : '';
  const assumptionTip = s.panelAssumptions?.length
    ? `；面板假设（照原版 PoB 条件口径）：${s.panelAssumptions.join('、')}` : '';
  const cooldownNote = (s.panelInterval && s.interval && s.panelInterval > s.interval + .01)
    ? `，冷却储存封顶持续速率（每 ${s.panelInterval.toFixed(2)} 秒一投）` : '';
  return `<aside class="pob-sidebar" aria-label="角色状态栏">
  <div class="pob-skill" data-tip="${skill?.id ? `主技能 ${esc(skill.name)}，自动释放${gateTip}` : '镶嵌主动技能石后自动释放'}">
    <span>主技能</span><strong>${skill?.id ? `${esc(skill.name)}${skillLevel ? ` <small>Lv.${skillLevel}</small>` : ''}` : '无技能'}</strong>
  </div>` +
    group('进攻', [
      row('平均单次伤害', n1(s.averageHit ?? s.damage), `对当前区域普通怪减伤后的平均单次伤害（含暴击期望）；减伤前构成：${partText}`, 'pob-avg'),
      row('攻击/施法速度', `${speed.toFixed(2)}/秒`, `间隔 ${(s.interval || 0).toFixed(2)} 秒 · 攻击速度加成 ${p1(s.attackSpeed)} · 施法速度加成 ${p1(s.castSpeed)}`),
      row('暴击率', p1(s.effectiveCritChance ?? s.critChance), `有效暴击率 ${p1(s.effectiveCritChance ?? s.critChance)} = 暴击率 ${p1(s.critChance)} × 命中率 ${p1(s.hitChance)}（攻击暴击要过确认掷骰，3.19 无封顶）`),
      row('暴击倍率', `${Math.round((s.critMulti || 1.5) * 100)}%`, `暴击倍率 ${(s.critMulti || 1.5).toFixed(2)} 倍`),
      row('命中率', p1(s.hitChance), `命中值 ${n(s.accuracy)}，对当前区域命中率 ${p1(s.hitChance)}`),
      row('直击 DPS' + gateLabel, n(s.dps), `直击 DPS ${n(s.dps)}（对当前区域普通怪过护甲/抗性减伤，含暴击期望${deployNote}${cooldownNote}）${gateTip}${assumptionTip}`),
      // 照 PoB 条件显示：持续 DPS 有才显示、没有不显示
      ...(s.dotDps > 0 ? [row('持续 DPS' + gateLabel, n(s.dotDps), `持续伤害 DPS ${n(s.dotDps)}：${[['中毒', s.dotDpsParts?.poison], ['流血', s.dotDpsParts?.bleed], ['点燃', s.dotDpsParts?.ignite], ['技能持续', s.dotDpsParts?.native], ['衰败', s.dotDpsParts?.decay]].filter(([, v]) => v > 0).map(([k, v]) => `${k} ${n(v)}`).join(' · ')}（对当前区域普通怪过抗性减伤，按几率、持续与攻速的稳态期望，照 PoB Total DoT DPS 口径）${gateTip}${assumptionTip}`, 'pob-dot')] : []),
      ...(s.triggerDps > 0 ? [row('触发 DPS', n(s.triggerDps), `暴风之盾格挡触发期望 ${n(s.triggerDps)} = 单次闪电 ${n(s.tempestShieldHit)} × 每秒格挡 ${(s.tempestShieldBlocksPerSecond || 0).toFixed(2)} 次（对当前区域普通怪减伤后，连锁清怪不计入单体面板）`, 'pob-trigger')] : []),
      row('总 DPS' + gateLabel, n(s.combinedDps ?? s.dps), `总 DPS ${n(s.combinedDps ?? s.dps)} = 直击 ${n(s.dps)} + 持续 ${n(s.dotDps)}${s.triggerDps > 0 ? ` + 触发 ${n(s.triggerDps)}` : ''}（对当前区域普通怪减伤后，照 PoB Combined DPS 口径）${gateTip}${assumptionTip}`, 'pob-dps'),
      row('魔力消耗', n(s.manaCost), `每次释放消耗魔力 ${n(s.manaCost)}`),
    ]) +
    group('属性', [
      row('力量', n(s.strength), `力量 ${n(s.strength)}`, 'pob-str'),
      row('敏捷', n(s.dexterity), `敏捷 ${n(s.dexterity)}`, 'pob-dex'),
      row('智慧', n(s.intelligence), `智慧 ${n(s.intelligence)}`, 'pob-int'),
    ]) +
    group('生命', [
      row('最大生命', n(s.maxHp), `生命上限 ${n(s.maxHp)}${s.fullLife > s.maxHp ? `（总量 ${n(s.fullLife)}，预留 ${n(s.fullLife - s.maxHp)}）` : ''}`, 'pob-life'),
      row('生命回复', `${n1(s.regen)}/秒`, `每秒再生生命 ${n1(s.regen)}`),
      row('最大魔力', n(s.manaCap), `可用魔力 ${n(s.manaCap)}${s.maxMana > s.manaCap ? `（总量 ${n(s.maxMana)}，预留 ${n(s.maxMana - s.manaCap)}）` : ''}`, 'pob-mana'),
      row('魔力回复', `${n1(s.manaRegen)}/秒`, `每秒回复魔力 ${n1(s.manaRegen)}`),
      row('能量护盾', n(s.barrierMax), `能量护盾上限 ${n(s.barrierMax)}，充能 ${n(s.chargeRate)}/秒`, 'pob-es'),
      ...(s.ward > 0 ? [row('结界', n(s.ward), `结界 ${n(s.ward)}，破碎后恢复`)] : []),
    ]) +
    group('承伤', [
      row('有效生命池', n(survival?.ehp), `平均有效生命 ${n(survival?.ehp)}（按当前区域期望承伤折算，与战斗推演同一口径）`, 'pob-ehp'),
      maxHit('物理最大承伤', 'physical'),
      maxHit('火焰最大承伤', 'fire', 'pob-fire'),
      maxHit('冰霜最大承伤', 'cold', 'pob-cold'),
      maxHit('闪电最大承伤', 'lightning', 'pob-lightning'),
      maxHit('混沌最大承伤', 'chaos', 'pob-chaos'),
    ]) +
    group('防御', [
      row('护甲', n(s.armor), `护甲 ${n(s.armor)}，物理减伤 ${p1(s.reduction)}（原版公式 Armour/(Armour+5×击中)）`),
      row('闪避', `${n(s.evasionRating)} · ${p1(s.evasion)}`, `闪避值 ${n(s.evasionRating)}，闪避率 ${p1(s.evasion)}`),
      row('格挡', p0(s.block), `攻击格挡 ${p1(s.block)}，上限 ${p0(s.maxBlock)}`),
      row('法术格挡', p0(s.spellBlock), `法术格挡 ${p1(s.spellBlock)}，上限 ${p0(s.maxSpellBlock)}`),
      row('法术压制', p0(s.suppression), `法术压制 ${p1(s.suppression)}，压制时法术伤害减半`),
      res('fireResistance', '火焰抗性', 'pob-fire', 'maxFireResistance'),
      res('coldResistance', '冰霜抗性', 'pob-cold', 'maxColdResistance'),
      res('lightningResistance', '闪电抗性', 'pob-lightning', 'maxLightningResistance'),
      res('chaosResistance', '混沌抗性', 'pob-chaos', 'maxChaosResistance'),
      row('移动速度', p1(s.effectiveMovementSpeed ?? s.movementSpeed), `移动速度加成 ${p1(s.effectiveMovementSpeed ?? s.movementSpeed)}；普通怪群首击抢先 ${(s.packLead||0).toFixed(2)} 秒（移速按一半计入，上限 0.5 秒/技能间隔一半，零头累计，首领不吃）`),
    ]) +
    `</aside>`;
}
