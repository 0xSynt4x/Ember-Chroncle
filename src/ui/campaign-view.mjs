// Campaign route, drawn like the original waypoint/world screen:
// act seal tabs on top, one act map at a time, areas as waypoint
// nodes on a smooth road, chapter/area descriptions and rewards
// only in the hover tooltip. No text cards.
import { CAMPAIGN_PASSIVE_QUESTS, CAMPAIGN_QUEST_PASSIVE_REWARDS, PANTHEON_MAJOR, PANTHEON_MINOR }
  from '../game/campaign-rewards.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
// Vertical wander of the road, rotated per act so each map differs.
// Kept inside 26–74 so nodes never hug the frame.
const WAVE = [48, 38, 56, 44, 60, 48, 36, 54, 62, 46, 58, 40, 52, 44, 60, 50, 38, 56, 42];
// Labyrinth tier opened by clearing that act's final boss (app口径).
const LAB_OPEN = { 3: '普通迷宫', 7: '残酷迷宫', 10: '无情迷宫与永恒迷宫' };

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
    minLevel: list.length ? Math.min(...list.map(z => z.level)) : 0,
    maxLevel: list.length ? Math.max(...list.map(z => z.level)) : 0,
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
    const anchor = lastMain ? pos.get(lastMain.id) : { x: 7, y: 50 };
    branch++;
    const dir = (branch % 2 === 1) ? -1 : 1;
    const spacing = main.length > 1 ? 86 / (main.length - 1) : 10;
    pos.set(z.id, {
      x: Math.min(95, anchor.x + spacing * 0.5 * branch),
      y: Math.max(12, Math.min(88, anchor.y + dir * (24 + 7 * (branch - 1)))),
    });
  }
  return list.map(z => pos.get(z.id));
}

// 该区打通给什么，如实说清：天赋点通任务节点当时结算（原版逐任务
// 对位），无任务点的支线只有首领掉落。禁止编奖励。
export function zoneRewardLines(zone, zones) {
  const lines = [];
  const gods = [...PANTHEON_MAJOR, ...PANTHEON_MINOR]
    .filter(g => g.unlock.act === zone.act && g.unlock.areaEn === zone.en);
  for (const god of gods) lines.push(`奖励：解锁万神殿「${god.name}」`);
  const quest = CAMPAIGN_PASSIVE_QUESTS.find(q => q.act === zone.act && q.areaEn === zone.en);
  if (quest) lines.push(`奖励：+${quest.points} 天赋点（${quest.quest}，首通当时结算）`);
  const list = actZones(zones, zone.act);
  const isFinal = list[list.length - 1]?.id === zone.id;
  if (isFinal) {
    if (zone.act === 2) lines.push('奖励：盗贼抉择开启（帮一位或全杀）');
    if (LAB_OPEN[zone.act]) lines.push(`奖励：${LAB_OPEN[zone.act]}开启（+2 升华点）`);
    if (zone.act === 5) lines.push('代价：全部抗性 -30%（奇塔弗诅咒，含混沌）');
    if (zone.act === 10) lines.push('代价：全部抗性再 -30%（累计 -60%，含混沌）');
  } else if (zone.optional && !quest) {
    if (!gods.length) lines.push('支线奖励：无单独剧情奖励');
    lines.push('首领掉落照常（装备/通货）');
  }
  return lines;
}

function chapterTip(summary, unlocked) {
  const lines = [
    `第${summary.act}章 · Lv.${summary.minLevel}–${summary.maxLevel}`,
    `章末首领：${summary.finalBoss}`,
    `本章天赋点：+${CAMPAIGN_QUEST_PASSIVE_REWARDS[summary.act - 1] ?? 0}（任务节点首通当时结算）`,
    summary.complete ? '本章主线已通关' : `主线已通 ${summary.done}/${summary.total} 区`,
    ...(summary.sideTotal ? [`支线 ${summary.sideDone}/${summary.sideTotal}（可选）`] : []),
  ];
  if (!unlocked) lines.push('尚未解锁');
  return lines.join('\n');
}

function nodeTip(zone, zones, status) {
  const lines = [
    `${zone.name} · Lv.${zone.level}${zone.optional ? ' · 支线' : ''}`,
    ...(zone.boss ? [`首领：${zone.boss}`] : []),
    ...zoneRewardLines(zone, zones),
    status === 'current' ? '当前所在'
      : status === 'done' ? '已通关 · 点击前往'
        : status === 'locked' ? '未解锁 · 先击败前一区域首领'
          : '已解锁 · 点击前往',
  ];
  return lines.join('\n');
}

// Smooth road through points (Catmull-Rom as cubic beziers), in the
// 1000x400 canvas space. A road, not a zigzag polyline.
function smoothPath(pts) {
  if (pts.length < 2) return '';
  if (pts.length === 2) return `M${pts[0][0]} ${pts[0][1]} L${pts[1][0]} ${pts[1][1]}`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function terrainSvg(act, color) {
  // Layered map dressing, deterministic per act: soft landmass washes,
  // faint contours, ridge clusters along the bottom, a compass rose.
  const blob = (cx, cy, r, seed) => {
    const pts = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      const rr = r * (0.72 + ((seed * (i + 3) * 37) % 40) / 100);
      return [cx + Math.cos(a) * rr * 1.6, cy + Math.sin(a) * rr * 0.62];
    });
    return `<path d="${smoothPath([...pts, pts[0]])} Z" fill="${color}" fill-opacity="0.035" stroke="${color}" stroke-opacity="0.07" stroke-width="1.2"/>`;
  };
  const land = [0, 1, 2].map(k => blob(
    170 + ((act * 211 + k * 337) % 660),
    96 + ((act * 83 + k * 127) % 210),
    64 + ((act * 31 + k * 47) % 44), act + k * 7)).join('');
  const contours = [0, 1].map(k => {
    const cx = 220 + ((act * 173 + k * 431) % 560);
    const cy = 110 + ((act * 97 + k * 149) % 190);
    return [52, 92].map(r =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${r * 1.55}" ry="${r * 0.6}" fill="none" stroke="${color}" stroke-opacity="0.05" stroke-width="1.2"/>`).join('');
  }).join('');
  const ridges = Array.from({ length: 7 }, (_, i) => {
    const x = 80 + i * 140 + ((act * 41 + i * 67) % 44);
    const y = 356 - ((act * 29 + i * 53) % 34);
    const h = 20 + ((act * 13 + i * 29) % 16);
    return `<path d="M${x - 30} ${y} L${x - 8} ${y - h} L${x + 4} ${y - h * 0.55} L${x + 16} ${y - h * 0.9} L${x + 32} ${y}" fill="none" stroke="${color}" stroke-opacity="0.16" stroke-width="1.5" stroke-linejoin="round"/>`;
  }).join('');
  const compass = `<g transform="translate(946 52)" stroke="${color}" fill="none" opacity="0.5">
    <circle r="21" stroke-opacity="0.35"/>
    <path d="M0 -26 L5 0 L0 26 L-5 0 Z" fill="${color}" fill-opacity="0.35" stroke="none"/>
    <path d="M-26 0 L0 5 L26 0 L0 -5 Z" fill="${color}" fill-opacity="0.18" stroke="none"/>
    <circle r="3" fill="${color}" fill-opacity="0.6" stroke="none"/></g>`;
  return `<svg class="campaign-terrain" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">${land}${contours}${ridges}${compass}</svg>`;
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
      data-tip="${esc(chapterTip(summary, unlocked))}"><span class="campaign-act-ring" aria-hidden="true"></span><span class="campaign-act-disc" aria-hidden="true"></span><b class="campaign-act-roman">${roman}</b>${summary.complete ? '<i class="campaign-act-check" aria-hidden="true">✓</i>' : ''}</button>`;
  }).join('');

  const summary = actSummary(zones, act, bosses);
  const list = summary.zones;
  const pos = zonePositions(list, act);
  const mainIdx = list.map((z, i) => z.optional ? -1 : i).filter(i => i >= 0);
  const frontierMain = mainIdx.reduce((last, i, k) =>
    (list[i].id <= highestZone ? k : last), -1);
  const pt = i => [pos[i].x * 10, pos[i].y * 4];
  const mainPts = mainIdx.map(pt);
  // 支线分叉曲线：从前一主线节点弯向支线节点。
  const spurs = list.map((z, i) => {
    if (!z.optional) return '';
    const anchor = [...list.slice(0, i)].reverse().find(x => !x.optional);
    if (!anchor) return '';
    const [ax, ay] = pt(list.indexOf(anchor)), [bx, by] = pt(i);
    const mx = (ax + bx) / 2, my = ay + (by - ay) * 0.15;
    const walked = bosses[z.id] > 0;
    return `<path d="M${ax} ${ay} Q${mx} ${my} ${bx} ${by}" fill="none" stroke="${walked ? '#c9a45c' : 'var(--line)'}" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity="${walked ? 0.85 : 0.7}"/>`;
  }).join('');
  const road = `<svg class="campaign-road" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
    <path d="${smoothPath(mainPts)}" fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="6" stroke-linecap="round"/>
    <path d="${smoothPath(mainPts)}" fill="none" stroke="var(--line)" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>
    ${spurs}
    ${frontierMain > 0 ? `<path d="${smoothPath(mainPts.slice(0, frontierMain + 1))}" fill="none" stroke="#c9a45c" stroke-opacity="0.22" stroke-width="8" stroke-linecap="round"/>
    <path d="${smoothPath(mainPts.slice(0, frontierMain + 1))}" fill="none" stroke="#c9a45c" stroke-width="3.2" stroke-linecap="round"/>` : ''}
  </svg>`;

  const nodes = list.map((zone, i) => {
    const isFinal = i === list.length - 1;
    const status = zone.id === currentZone ? 'current'
      : bosses[zone.id] > 0 ? 'done'
        : (zone.optional ? [...zones].reverse().find(z => z.id < zone.id && !z.optional)?.id > highestZone : zone.id > highestZone) ? 'locked' : 'open';
    const label = status === 'current' || isFinal
      ? `<span class="campaign-node-name">${esc(zone.name)}</span>` : '';
    const glyph = status === 'done' ? '✓' : status === 'locked' ? '' : zone.level;
    const rewards = zoneRewardLines(zone, zones);
    const badge = rewards.some(line => line.startsWith('奖励：'))
      ? '<i class="campaign-node-badge" aria-hidden="true"></i>' : '';
    return `<button type="button" class="campaign-node ${status}${isFinal ? ' final' : ''}${zone.optional ? ' optional' : ''}"
      style="left:${pos[i].x}%;top:${pos[i].y}%;--zone-color:${zone.color}"
      data-action="zone" data-id="${zone.id}" ${status === 'locked' || busy ? 'aria-disabled="true"' : ''}
      aria-label="${esc(zone.name)}，等级 ${zone.level}${zone.boss ? `，首领 ${esc(zone.boss)}` : '，无具名首领'}${zone.optional ? '，支线可选' : ''}${rewards.length ? `，${esc(rewards.join('；'))}` : ''}，${status === 'current' ? '当前所在' : status === 'done' ? '已通关' : status === 'locked' ? '未解锁' : '已解锁'}"
      data-tip="${esc(nodeTip(zone, zones, status))}">${status === 'current' ? '<i class="campaign-node-pin" aria-hidden="true"></i>' : ''}${isFinal ? '<i class="campaign-node-crown" aria-hidden="true"></i>' : ''}<span class="campaign-node-ring" aria-hidden="true"></span><span class="campaign-node-dot"><b>${glyph}</b></span>${badge}${label}</button>`;
  }).join('');

  return `<div class="campaign-map">
    <div class="campaign-acts" role="tablist" aria-label="章节">${tabs}</div>
    <div class="campaign-map-scroll"><div class="campaign-canvas" style="--zone-color:${summary.color}" role="group" aria-label="第${act}章地图">
      ${terrainSvg(act, summary.color)}${road}${nodes}
      <span class="campaign-canvas-act" aria-hidden="true">${ROMAN[act - 1]}</span>
    </div></div>
  </div>`;
}
