import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ZONES } from '../src/core/data.mjs';
import { campaignMapHtml, actSummary, nodePositions, zoneRewardLines } from '../src/ui/campaign-view.mjs';
import { CAMPAIGN_QUEST_PASSIVE_REWARDS } from '../src/game/campaign-rewards.mjs';
import { CAMPAIGN_AREAS } from '../src/data/campaign-data.mjs';
import { MAP_CATALOG } from '../src/data/map-data.mjs';

const bosses = Array(ZONES.length).fill(0);
bosses[0] = 1; bosses[1] = 1;

test('campaign map: act tabs + one act of nodes, descriptions hover-only', () => {
  const html = campaignMapHtml({ zones: ZONES, currentZone: 2, highestZone: 2, bosses });
  assert.equal((html.match(/role="tab"/g) || []).length, 10);
  const act1 = ZONES.filter(z => z.act === 1).length;
  assert.equal((html.match(/data-action="zone"/g) || []).length, act1);
  // No native title, no old text-card markup.
  assert.doesNotMatch(html, /title=/);
  assert.doesNotMatch(html, /campaign-track|campaign-link|campaign-act-head/);
  // Chapter + area descriptions live in data-tip hover text.
  assert.match(html, /data-tip="第1章 · Lv\.1–13\n章末首领：海妖莫薇儿/);
  assert.match(html, /data-tip="[^"]*首领：/);
  // Only current area and act-final boss names are always visible.
  assert.equal((html.match(/campaign-node-name/g) || []).length, 2);
  assert.match(html, /campaign-node current/);
  assert.match(html, /campaign-node locked[^>]*aria-disabled="true"/);
  assert.match(html, /campaign-node done/);
});

test('campaign map: switching act renders that act only', () => {
  const html = campaignMapHtml({ zones: ZONES, currentZone: 2, highestZone: 2, bosses, viewAct: 5 });
  const act5 = ZONES.filter(z => z.act === 5);
  assert.equal((html.match(/data-action="zone"/g) || []).length, act5.length);
  assert.match(html, /aria-label="第5章地图"/);
  assert.match(html, /campaign-act-tab active[^>]*data-id="5"|data-id="5"[^>]*aria-selected="true"/);
  // Locked act preview: all nodes locked, tab marked locked.
  assert.equal((html.match(/campaign-node locked/g) || []).length, act5.length);
});

test('campaign map: completed act tab shows check and full ring', () => {
  const all = Array(ZONES.length).fill(1);
  const html = campaignMapHtml({ zones: ZONES, currentZone: 0, highestZone: ZONES.length - 1, bosses: all, viewAct: 10 });
  assert.equal((html.match(/campaign-act-check/g) || []).length, 10);
  assert.match(html, /--p:100/);
  const summary = actSummary(ZONES, 10, all);
  assert.equal(summary.complete, true);
  assert.equal(summary.finalBoss, ZONES[ZONES.length - 1].boss);
});

test('node positions stay inside the canvas and spread out', () => {
  for (const count of [10, 14, 19]) {
    const pos = nodePositions(count, 2);
    assert.equal(pos.length, count);
    for (const p of pos) {
      assert.ok(p.x >= 5 && p.x <= 95 && p.y >= 15 && p.y <= 85, JSON.stringify(p));
    }
    assert.ok(pos[1].x - pos[0].x >= 4);
  }
});

test('app wires the graphical map and drops the old text route', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /campaignMapHtml\(\{zones:ZONES/);
  assert.match(app, /case 'campaign-act'/);
  assert.doesNotMatch(app, /campaign-route|campaign-track|campaign-act-head/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.campaign-canvas\{/);
  assert.doesNotMatch(css, /\.campaign-route\{|\.campaign-track\{|\.campaign-link\{/);
});

test('boss display names are Chinese; 22 campaign areas have no named boss', () => {
  const zh = /[\u4e00-\u9fff]/;
  assert.equal(CAMPAIGN_AREAS.length, 138);
  assert.equal(CAMPAIGN_AREAS.filter(a => !a.boss).length, 22);
  for (const area of CAMPAIGN_AREAS) assert.ok(!area.boss || zh.test(area.boss), `${area.name} ${area.boss}`);
  for (const map of MAP_CATALOG) assert.ok(zh.test(map.boss), `${map.name} ${map.boss}`);
  const html = campaignMapHtml({ zones: ZONES, currentZone: 0, highestZone: ZONES.length - 1, bosses: Array(ZONES.length).fill(1), viewAct: 3 });
  assert.doesNotMatch(html, /Undying Blockage|Warden/);
  assert.match(html, /下水道，等级 26，无具名首领/);
});

test('side-zone tooltip states rewards truthfully; act-final and pantheon zones too', () => {
  const byEn = en => ZONES.find(z => z.en === en);
  // 天赋点通任务节点当时结算：水声之渊 +1，章末怨愤之窟深处无点。
  // 无单独奖励支线不专门写一句，「首领掉落照常」也是废话一并删
  // （2026-12-30 用户拍板）：无奖励支线奖励行全空。
  assert.deepEqual(zoneRewardLines(byEn('The Tidal Island'), ZONES), []);
  for (const zone of ZONES)
    assert.doesNotMatch(zoneRewardLines(zone, ZONES).join('\n'), /无单独剧情奖励|首领掉落照常/, zone.name);
  assert.match(zoneRewardLines(ZONES.find(z=>z.act===1&&z.en==='The Flooded Depths'), ZONES).join('\n'),
    /奖励：\+1 天赋点（深渊异客，首通当时结算）/);
  assert.doesNotMatch(zoneRewardLines(byEn('The Cavern of Anger'), ZONES).join('\n'), /天赋点/);
  assert.match(zoneRewardLines(byEn('The Ancient Pyramid'), ZONES).join('\n'), /盗贼抉择开启/);
  const bridge = zoneRewardLines(byEn('The Harbour Bridge'), ZONES).join('\n');
  assert.match(bridge, /解锁万神殿「月影女神之魂」/);
  assert.match(bridge, /解锁万神殿「日耀女神之魂」/);
  // 同名支线不串万神殿解锁（第二章惊魂树洞 vs 第七章格鲁斯库尔）。
  assert.doesNotMatch(zoneRewardLines(byEn('The Dread Thicket'), ZONES).join('\n'), /万神殿/);
  // 有奖励支线带奖励说明、无奖励支线不留奖励行；天赋点表共 23 点单一真相源。
  for (const zone of ZONES.filter(z => z.optional))
    for (const line of zoneRewardLines(zone, ZONES))
      assert.match(line, /^奖励：/, `${zone.name} ${line}`);
  assert.equal(CAMPAIGN_QUEST_PASSIVE_REWARDS.reduce((a, b) => a + b, 0), 23);
  const html = campaignMapHtml({ zones: ZONES, currentZone: 2, highestZone: 2, bosses });
  assert.match(html, /奖励：\+1 天赋点（深渊异客，首通当时结算）/);
  assert.match(html, /campaign-node-badge/);
  assert.match(html, /campaign-node-ring/);
});
