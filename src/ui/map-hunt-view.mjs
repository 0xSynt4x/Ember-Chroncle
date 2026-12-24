import {HUNTS,huntFor} from '../game/hunts.mjs';
import {ATLAS_PASSIVES} from '../core/data.mjs';

const relic=ATLAS_PASSIVES.find(p=>p.id==='relic');

export function mapHuntView(s){
  const target=huntFor(s.mapHunt),bonus=Math.min(relic.max,s.atlas?.relic??0);
  const blocked=!s.bosses?.[11]?'先击败永夜之王，解锁地图仪。':
    !bonus?`先在地图天赋「${relic.name}」投入至少 1 点。`:
    s.activeMap?'地图中无法更换或取消目标，请先结束当前地图。':'';
  const rows=HUNTS.map(h=>{
    const selected=h===target,seals=s.hunt?.seals?.[h.id]??0;
    const action=selected?'取消追猎':'选择目标';
    const progress=seals>=40?'可兑换':bonus?`还需击败 ${Math.ceil((40-seals)/bonus)} 次地图首领`:`还差 ${40-seals} 枚`;
    return `<button type="button" class="campaign-zone" style="--zone-color:var(--gold);white-space:normal;${selected?'border-color:var(--gold)':''}" data-action="map-hunt" data-id="${selected?'':h.id}" aria-pressed="${selected}"${blocked?' disabled':''}>
      <strong>${h.name}</strong><span>${h.boss}</span>
      <span>专属印记 ${seals} / 40</span><small>${progress}</small>
      <b>${selected?'已选 · ':''}${action}</b>
    </button>`;
  }).join('');
  return `<details id="map-hunt" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere">
    <summary>地图追猎 · ${target?`${target.name} · 每个地图首领 +${bonus} 枚印记`:'未选目标'}</summary>
    <p>选定目标后，每击败一个地图首领，额外获得对应专属印记。「${relic.name}」每级 1 枚，最多 ${relic.max} 枚，当前 +${bonus} 枚。集齐 40 枚可在传奇图鉴兑换对应传奇。</p>
    ${blocked?`<p><strong class="gold">${blocked}</strong></p>`:''}
    <div class="campaign-grid">${rows}</div>
  </details>`;
}
