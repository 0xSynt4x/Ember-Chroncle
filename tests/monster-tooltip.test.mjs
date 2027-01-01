import test from 'node:test';
import assert from 'node:assert/strict';
import {monsterTooltipHtml, monsterTooltipKey} from '../src/ui/monster-tooltip.mjs';

test('怪物卡显示该怪物3.19词缀逐条数值，未实现机制不冒充加成', () => {
  const enemy={name:'砂砾猎手',rarity:'rare',startedAt:1,monsterMods:['steel-infused','rejuvenating']};
  const html=monsterTooltipHtml(enemy);
  assert.match(html,/砂砾猎手/);
  assert.match(html,/钢铁灌注/);
  assert.match(html,/物理.*40%|40%.*物理/);
  assert.match(html,/回春/);
  assert.match(html,/治疗新星[^<]*<small>未实现<\/small>/);
  assert.doesNotMatch(html,/锐眼|刺客/);
  const before=monsterTooltipKey(enemy);
  enemy.monsterMods=[];
  assert.notEqual(monsterTooltipKey(enemy),before);
  assert.match(monsterTooltipHtml(enemy),/无额外怪物词缀/);
  assert.doesNotMatch(monsterTooltipHtml(enemy),/钢铁灌注/);
});

test('休整无怪物卡，首领无额外词缀且怪物名称按文本转义', () => {
  assert.equal(monsterTooltipHtml(null),'');
  const html=monsterTooltipHtml({name:'<img src=x onerror=alert(1)>',rarity:'unique',isBoss:true});
  assert.match(html,/首领/);
  assert.match(html,/无额外怪物词缀/);
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('<img'));
});
