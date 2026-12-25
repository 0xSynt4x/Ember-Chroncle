import {HUNTS,huntFor} from '../game/hunts.mjs';

export function mapHuntView(s){
  const target=huntFor(s.mapHunt),bonus=1;
  const blocked=!s.bosses?.[11]?'先击败永夜之王，解锁地图仪。':
    s.activeMap?'地图中无法更换或取消目标，请先结束当前地图。':'';
  const rows=HUNTS.map(h=>{
    const selected=h===target,seals=s.hunt?.seals?.[h.id]??0;
    const action=selected?'取消追猎':'选择目标';
    const progress=seals>=40?'可兑换':`还需击败 ${40-seals} 次地图首领`;
    return `<button type="button" class="campaign-zone" style="--zone-color:var(--gold);white-space:normal;${selected?'border-color:var(--gold)':''}" data-action="map-hunt" data-id="${selected?'':h.id}" aria-pressed="${selected}"${blocked?' disabled':''}>
      <strong>${h.name}</strong><span>${h.boss}</span>
      <span>专属印记 ${seals} / 40</span><small>${progress}</small>
      <b>${selected?'已选 · ':''}${action}</b>
    </button>`;
  }).join('');
  return `<details id="map-hunt" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere">
    <summary>地图追猎 · ${target?`${target.name} · 每个地图首领 +${bonus} 枚印记`:'未选目标'}</summary>
    <p>选定目标后，每击败一个地图首领，额外获得 1 枚对应专属印记。集齐 40 枚可在传奇图鉴兑换对应传奇。</p>
    ${blocked?`<p><strong class="gold">${blocked}</strong></p>`:''}
    <div class="campaign-grid">${rows}</div>
  </details>`;
}
