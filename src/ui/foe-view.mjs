import {foeProfile} from '../combat/foes.mjs';

const elements = {physical:'物理', fire:'火焰', cold:'冰霜', lightning:'闪电', chaos:'混沌'};
const traits = {
  armor: ['重甲', '物理减伤提高 25 个百分点', '用「碎甲」削弱物理减伤，或改用元素伤害'],
  resist: ['抗性', '元素与混沌抗性提高 20 个百分点', '直击选「透锋」，持续伤害选「揭弱」'],
  shield: ['护盾', '初始护盾为最大生命的 12%', '先破盾，再趁弱点吻合时集中输出'],
  regen: ['再生', '每秒回复最大生命的 1%，累计上限 10%', '每秒伤害压过回复，或撑到回复耗尽'],
  block: ['格挡', '每第 3 次直击伤害减半', '用流血等持续伤害绕开格挡'],
  crit: ['坚韧', '暴击的额外倍率减半', '优先提高基础伤害，不只堆暴击倍率'],
  drain: ['枯竭', '你的偷取效果减半', '靠再生和药剂补足回复']
};

function current(enemy) {
  const profile = enemy && foeProfile(enemy);
  if (!profile) return enemy ? '当前敌人没有终局特性。' : '暂无目标，遭遇敌人后显示当前弱点。';
  const {phase, kind, weak, shield, heal} = profile;
  const remaining = kind === 'shield' ? `剩余护盾 ${Math.ceil(shield)}` :
    kind === 'regen' ? `还能回复 ${Math.ceil(heal)} 生命` : '';
  const [name, effect, tip] = traits[kind];
  const stage = phase ? `首领第 ${phase} 阶段` : '普通敌人';
  const next = ['', '生命降至 2/3 时更换特性', '生命降至 1/3 时更换特性', '最终阶段'][phase];
  return `<strong class="gold">弱点：${elements[weak]}伤害 ×1.35</strong>
    <div>${stage} · <strong>${name}</strong>：${effect}</div>
    ${remaining ? `<div>${remaining}</div>` : ''}
    <div>应对：${tip}。</div>
    ${next ? `<div class="muted">${next}</div>` : ''}`;
}

export function foeView(s) {
  return `<details id="foe-panel" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere">
    <summary style="min-block-size:44px">敌人特性 · 弱点与应对</summary>
    <div style="padding:0 14px 14px;line-height:1.7">
      <div id="foe-live">${current(s.enemy)}</div>
      <p class="muted">裂隙第 10 层起或 T8 地图起，每 4 秒切换弱点，对应伤害 ×1.35。普通敌人有一种特性；首领生命降至 2/3、1/3 时各更换一次。</p>
      <details>
        <summary style="min-block-size:44px;cursor:pointer">查看全部特性与应对</summary>
        ${Object.values(traits).map(([name, effect, tip]) => `<div style="border-top:1px solid var(--line);padding:6px 0">
          <strong>${name}</strong> · ${effect}<div class="muted">${tip}。</div>
        </div>`).join('')}
      </details>
    </div>
  </details>`;
}
