import {HUNTS,huntFor} from '../game/hunts.mjs';
import {FINAL_ZONE} from '../core/data.mjs';

export function mapHuntView(s){
  const target=huntFor(s.mapHunt),bonus=1;
  const blocked=!s.bosses?.[FINAL_ZONE]?'击败奇塔弗解锁':s.activeMap?'先结束当前地图':'';
  const rows=HUNTS.map(h=>{
    const selected=h===target,seals=s.hunt?.seals?.[h.id]??0;
    const action=selected?'取消追猎':'选择目标';
    const progress=seals>=40?'可兑换':'';
    return `<button type="button" class="campaign-zone" style="--zone-color:var(--gold);white-space:normal;${selected?'border-color:var(--gold)':''}" data-action="map-hunt" data-id="${selected?'':h.id}" aria-pressed="${selected}"${blocked?' disabled':''}>
      <strong>${h.name}</strong><span>${h.boss}</span>
      <span>印记 ${seals}/40</span>${progress?`<small>${progress}</small>`:''}
      <b>${action}</b>
    </button>`;
  }).join('');
  return `<details id="map-hunt" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere">
    <summary>地图追猎 · ${target?`${target.name} · 首领 +${bonus} 印记`:'未选'}</summary>
    ${blocked?`<p><strong class="gold">${blocked}</strong></p>`:''}
    <div class="campaign-grid">${rows}</div>
  </details>`;
}
