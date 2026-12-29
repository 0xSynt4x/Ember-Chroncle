// Campaign route, drawn like the original waypoint/world screen:
// act tabs on top, one act map at a time, areas as nodes on a road,
// chapter/area descriptions only in the hover tooltip. No text cards.
const esc = value => String(value ?? '').replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
// Vertical wander of the road, rotated per act so each map differs.
const WAVE = [52, 30, 58, 38, 68, 44, 24, 54, 72, 42, 62, 32, 56, 40, 66, 48, 28, 60, 36];

export function actZones(zones, act) {
  return zones.filter(z => z.act === act);
}

export function actSummary(zones, act, bosses = []) {
  const list = actZones(zones, act);
  const done = list.filter(z => bosses[z.id] > 0).length;
  return {
    act,
    zones: list,
    done,
    total: list.length,
    complete: list.length > 0 && done === list.length,
    minLevel: list.length?Math.min(...list.map(z=>z.level)):0,
    maxLevel: list.length?Math.max(...list.map(z=>z.level)):0,
    finalBoss: list[list.length - 1]?.boss ?? '',
    color: list[0]?.color ?? '#9a7a42',
  };
}

export function nodePositions(count, act) {
  if (count <= 1) return [{ x: 50, y: 50 }];
  return Array.from({ length: count }, (_, i) => ({
    x: 7 + (86 * i) / (count - 1),
    y: WAVE[(i + act * 3) % WAVE.length],
  }));
}

function chapterTip(summary, unlocked) {
  const lines = [
    `第${summary.act}章 · Lv.${summary.minLevel}–${summary.maxLevel}`,
    `章末首领：${summary.finalBoss}`,
    summary.complete ? '本章已通关' : `已通 ${summary.done}/${summary.total} 区`,
  ];
  if (!unlocked) lines.push('尚未解锁');
  return lines.join('\n');
}

function nodeTip(zone, status) {
  const lines = [
    `${zone.name} · Lv.${zone.level}`,
    ...(zone.boss ? [`首领：${zone.boss}`] : []),
    (zone.optional?'支线 · 可选\n':'')+(status === 'current' ? '当前所在'
      : status === 'done' ? '已通关 · 点击前往'
        : status === 'locked' ? '未解锁 · 先击败前一区域首领'
          : '已解锁 · 点击前往'),
  ];
  return lines.join('\n');
}

function terrainSvg(act, color) {
  // Decorative contour rings / ridges, deterministic per act.
  const rings = [0, 1, 2].map(k => {
    const cx = 140 + ((act * 173 + k * 311) % 720);
    const cy = 70 + ((act * 97 + k * 131) % 260);
    return [46, 84, 124].map(r =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${r * 1.5}" ry="${r * 0.62}" fill="none" stroke="${color}" stroke-opacity="${0.16 - r / 1400}" stroke-width="1.4"/>`).join('');
  }).join('');
  const ridge = Array.from({ length: 9 }, (_, i) => {
    const x = 60 + i * 110 + ((act * 41 + i * 67) % 40);
    const y = 330 - ((act * 29 + i * 53) % 90);
    return `<path d="M${x - 34} ${y + 26} L${x} ${y - 22} L${x + 34} ${y + 26}" fill="none" stroke="${color}" stroke-opacity="0.13" stroke-width="1.6"/>`;
  }).join('');
  return `<svg class="campaign-terrain" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">${rings}${ridge}</svg>`;
}

export function campaignMapHtml({ zones, currentZone = null, highestZone = 0, bosses = [], viewAct = null, busy = false }) {
  const currentAct = zones[currentZone]?.act ?? zones[Math.min(highestZone, zones.length - 1)]?.act ?? 1;
  const act = viewAct >= 1 && viewAct <= 10 ? viewAct : currentAct;
  const tabs = ROMAN.map((roman, i) => {
    const summary = actSummary(zones, i + 1, bosses);
    const unlocked = summary.zones[0] && summary.zones[0].id <= highestZone;
    const pct = summary.total ? Math.round((summary.done / summary.total) * 100) : 0;
    return `<button type="button" role="tab" class="campaign-act-tab${act === i + 1 ? ' active' : ''}${summary.complete ? ' complete' : ''}${unlocked ? '' : ' locked'}"
      style="--zone-color:${summary.color};--p:${pct}" data-action="campaign-act" data-id="${i + 1}"
      aria-selected="${act === i + 1}" aria-label="第${i + 1}章，已通 ${summary.done}/${summary.total} 区${unlocked ? '' : '，未解锁'}"
      data-tip="${esc(chapterTip(summary, unlocked))}"><span class="campaign-act-ring"><b>${roman}</b></span>${summary.complete ? '<i class="campaign-act-check" aria-hidden="true">✓</i>' : ''}</button>`;
  }).join('');

  const summary = actSummary(zones, act, bosses);
  const list = summary.zones;
  const pos = nodePositions(list.length, act);
  const frontier = list.reduce((last, z, i) => (!z.optional&&z.id <= highestZone ? i : last), -1);
  const pts = pos.map(p => `${(p.x * 10).toFixed(1)},${(p.y * 4).toFixed(1)}`);
  const road = `<svg class="campaign-road" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${pts.join(' ')}" fill="none" stroke="var(--line)" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>
    ${frontier > 0 ? `<polyline points="${pts.slice(0, frontier + 1).join(' ')}" fill="none" stroke="#c9a45c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
  </svg>`;

  const nodes = list.map((zone, i) => {
    const isFinal = i === list.length - 1;
    const status = zone.id === currentZone ? 'current'
      : bosses[zone.id] > 0 ? 'done'
        : (zone.optional?[...zones].reverse().find(z=>z.id<zone.id&&!z.optional)?.id>highestZone:zone.id>highestZone) ? 'locked' : 'open';
    const label = status === 'current' || isFinal
      ? `<span class="campaign-node-name">${esc(zone.name)}</span>` : '';
    const glyph = status === 'done' ? '✓' : status === 'locked' ? '' : zone.level;
    return `<button type="button" class="campaign-node ${status}${isFinal ? ' final' : ''}${zone.optional?' optional':''}"
      style="left:${pos[i].x}%;top:${pos[i].y}%;--zone-color:${zone.color}"
      data-action="zone" data-id="${zone.id}" ${status === 'locked' || busy ? 'aria-disabled="true"' : ''}
      aria-label="${esc(zone.name)}，等级 ${zone.level}${zone.boss ? `，首领 ${esc(zone.boss)}` : '，无具名首领'}，${(zone.optional?'支线 · 可选\n':'')+(status === 'current' ? '当前所在' : status === 'done' ? '已通关' : status === 'locked' ? '未解锁' : '已解锁')}"
      data-tip="${esc(nodeTip(zone, status))}">${status === 'current' ? '<i class="campaign-node-pin" aria-hidden="true"></i>' : ''}<span class="campaign-node-dot"><b>${glyph}</b></span>${label}</button>`;
  }).join('');

  return `<div class="campaign-map">
    <div class="campaign-acts" role="tablist" aria-label="章节">${tabs}</div>
    <div class="campaign-map-scroll"><div class="campaign-canvas" style="--zone-color:${summary.color}" role="group" aria-label="第${act}章地图">
      ${terrainSvg(act, summary.color)}${road}${nodes}
      <span class="campaign-canvas-act" aria-hidden="true">${ROMAN[act - 1]}</span>
    </div></div>
  </div>`;
}
