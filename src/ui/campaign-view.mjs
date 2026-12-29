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
  // 进度环只算主线；支线单独计数，不串主线进度。
  const main = list.filter(z => !z.optional);
  const side = list.filter(z => z.optional);
  const done = main.filter(z => bosses[z.id] > 0).length;
  return {
    act,
    zones: list,
    done,
    total: main.length,
    sideDone: side.filter(z => bosses[z.id] > 0).length,
    sideTotal: side.length,
    complete: main.length > 0 && done === main.length,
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

// 主线节点沿路均布；支线从前一主线节点分叉，偏移到路侧，不串主线。
export function zonePositions(list, act) {
  const main = list.filter(z => !z.optional);
  const mainPos = nodePositions(main.length, act);
  const pos = new Map();
  main.forEach((z, i) => pos.set(z.id, mainPos[i]));
  let lastMain = null, branch = 0;
  for (const z of list) {
    if (!z.optional) { lastMain = z; branch = 0; continue; }
    const anchor = lastMain ? pos.get(lastMain.id) : {x: 7, y: 50};
    branch++;
    const dir = (branch % 2 === 1) ? -1 : 1;
    const spacing = main.length > 1 ? 86 / (main.length - 1) : 10;
    pos.set(z.id, {
      x: Math.min(95, anchor.x + spacing * 0.5 * branch),
      y: Math.max(10, Math.min(90, anchor.y + dir * (26 + 8 * (branch - 1)))),
    });
  }
  return list.map(z => pos.get(z.id));
}

function chapterTip(summary, unlocked) {
  const lines = [
    `第${summary.act}章 · Lv.${summary.minLevel}–${summary.maxLevel}`,
    `章末首领：${summary.finalBoss}`,
    summary.complete ? '本章主线已通关' : `主线已通 ${summary.done}/${summary.total} 区`,
    ...(summary.sideTotal ? [`支线 ${summary.sideDone}/${summary.sideTotal}`] : []),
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
      data-tip="${esc(chapterTip(summary, unlocked))}"><span class="campaign-act-ring" aria-hidden="true"></span><b class="campaign-act-roman">${roman}</b>${summary.complete ? '<i class="campaign-act-check" aria-hidden="true">✓</i>' : ''}</button>`;
  }).join('');

  const summary = actSummary(zones, act, bosses);
  const list = summary.zones;
  const pos = zonePositions(list, act);
  const mainIdx = list.map((z, i) => z.optional ? -1 : i).filter(i => i >= 0);
  const frontierMain = mainIdx.reduce((last, i, k) =>
    (list[i].id <= highestZone ? k : last), -1);
  const pt = i => `${(pos[i].x * 10).toFixed(1)},${(pos[i].y * 4).toFixed(1)}`;
  const mainPts = mainIdx.map(pt);
  // 支线分叉线：从前一主线节点连到支线节点。
  const spurs = list.map((z, i) => {
    if (!z.optional) return '';
    const anchor = [...list.slice(0, i)].reverse().find(x => !x.optional);
    if (!anchor) return '';
    const ai = list.indexOf(anchor);
    return `<line x1="${pos[ai].x * 10}" y1="${pos[ai].y * 4}" x2="${pos[i].x * 10}" y2="${pos[i].y * 4}" stroke="var(--line)" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>`;
  }).join('');
  const road = `<svg class="campaign-road" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${mainPts.join(' ')}" fill="none" stroke="var(--line)" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>
    ${spurs}
    ${frontierMain > 0 ? `<polyline points="${mainPts.slice(0, frontierMain + 1).join(' ')}" fill="none" stroke="#c9a45c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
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
