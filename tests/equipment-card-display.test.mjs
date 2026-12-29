import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createGame,generateItem} from '../src/core/engine.mjs';
import {itemDetail,gridCell} from '../src/items/wardrobe.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';

function candidate(s,english){
  const base=ITEM_BASES.find(b=>b.english===english);
  const slot=base.slot==='ring'?'ring1':base.slot;
  const item=generateItem(s,base.requirements.level,'normal',slot,base.weaponType);
  applyBase(item,base);
  s.inventory.push(item);
  return item;
}

test('equipment card shows full requirement line, unmet entries red (PoE style)',()=>{
  const s=createGame('witch',7);
  s.level=100;
  const easy=candidate(s,'Iron Ring');
  const met=itemDetail(s,easy,null,String).html;
  assert.doesNotMatch(met,/PoB|游戏穿戴|req-unmet/);
  assert.match(met,/plate-requirements">需求：<span class="">等级 \d+<\/span>/);
  assert.doesNotMatch(met,/gem-chip/);
  assert.match(met,/物品等级：\d+/);
  s.level=1;
  const hard=candidate(s,'Quartz Wand');
  const unmet=itemDetail(s,hard,null,String).html;
  assert.doesNotMatch(unmet,/PoB|游戏穿戴/);
  assert.match(unmet,/plate-requirements">需求：<span class="req-unmet">等级 18<\/span>/);
  assert.match(unmet,/<span class="req-unmet">智慧 65<\/span>/);
  assert.match(gridCell(s,hard,String),/grid-item normal unusable[\s\S]*req-mark/);
  // Requirement entries render on one line in hover cards, not stacked.
  const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  assert.match(css,/\.plate-requirements span[^{]*\{display:inline\}/);
  assert.match(css,/\.plate-requirements\{[^}]*white-space:nowrap\}/);
});

test('base implicits merge into one original-style line (added damage pair, hybrid stats)',()=>{
  const s=createGame('ranger',7);
  s.level=100;
  // Serrated Arrow Quiver: Adds 1 to 4 Physical Damage to Bow Attacks is
  // ONE implicit line in the original, not separate min/max rows.
  const quiver=candidate(s,'Serrated Arrow Quiver');
  const quiverHtml=itemDetail(s,quiver,null,String).html;
  assert.match(quiverHtml,/<span>攻击附加 1–4 物理伤害<\/span>/);
  assert.doesNotMatch(quiverHtml,/下限|上限/);
  assert.doesNotMatch(quiverHtml,/<b>隐式<\/b>/);
  // Only Alt advanced shows implicit ranges; click detail stays official.
  assert.doesNotMatch(itemDetail(s,quiver,null,String,{detail:true}).html,/范围/);
  assert.match(itemDetail(s,quiver,null,String,{advanced:true}).html,/范围 下限 1–1 · 上限 4–4/);
  // Wand added-damage implicit merges the same way.
  const wand=candidate(s,'Quartz Wand');
  const wandHtml=itemDetail(s,wand,null,String).html;
  assert.match(wandHtml,/攻击与法术附加 \d+–\d+ 冰霜伤害/);
  assert.doesNotMatch(wandHtml,/下限|上限/);
  // Hybrid attribute and two-stone resistance implicits share one value
  // and merge into a single line with a combined name.
  const amulet=candidate(s,'Turquoise Amulet');
  assert.match(itemDetail(s,amulet,null,String).html,/<span>敏捷与智慧 \+\d+<\/span>/);
  const ring=candidate(s,'Two-Stone Ring (Fire/Cold)');
  assert.match(itemDetail(s,ring,null,String).html,/<span>火焰与冰霜抗性 \+\d+%<\/span>/);
  // Hybrid implicit (added damage + penetration, same mod id) stays two
  // original lines: the pair merges, penetration keeps its own row.
  const crown=candidate(s,'Gale Crown');
  const crownHtml=itemDetail(s,crown,null,String).html;
  assert.equal((crownHtml.match(/class="roll roll-plain"/g)||[]).length,2);
  assert.match(crownHtml,/攻击与法术附加 \d+–\d+ 冰霜伤害/);
  assert.doesNotMatch(crownHtml,/下限|上限/);
});

test('official tooltip: name/base lines, final blue values, tier only on Alt',()=>{
  const s=createGame('ranger',7);s.level=100;
  const bow=candidate(s,'Crude Bow');
  bow.rarity='rare';bow.level=7;bow.name='裂风之握 · 粗制弓';
  bow.prefixes=['LocalIncreasedPhysicalDamagePercent1','LocalAddedFireDamageTwoHand1']
    .map(id=>makePobMod(bow,id,()=>0));
  bow.suffixes=['StunDuration1','LightningResist1','LocalIncreasedAttackSpeed1']
    .map(id=>makePobMod(bow,id,()=>0));
  bow.prefixes[0].tier=1;
  const html=itemDetail(s,bow,null,String).html;
  assert.match(html,/<h3>裂风之握<\/h3><div class="plate-base">粗制弓<\/div>/);
  assert.doesNotMatch(html,/gem-chip|>稀有<|局部|前 T|后 T/);
  // Final physical damage includes +40% local physical: 5–13 -> 7–18, blue.
  assert.match(html,/物理伤害：<span class="prop-value prop-modified">7–18<\/span>/);
  assert.match(html,/元素伤害：<span class="prop-value prop-modified prop-fire">3–6<\/span>/);
  assert.match(html,/暴击率：<span class="prop-value">5\.00%<\/span>/);
  assert.match(html,/每秒攻击次数：<span class="prop-value prop-modified">1\.47<\/span>/);
  assert.match(html,/武器范围：<span class="prop-value">12 米<\/span>/);
  assert.match(html,/需求：<span class="">等级 1<\/span> · <span class="">敏捷 14<\/span>/);
  assert.match(html,/物理伤害提高 40%/);
  assert.match(html,/攻击附加 3–6 火焰伤害/);
  assert.match(html,/敌人晕眩持续时间提高 11%/);
  assert.match(html,/闪电抗性 \+6%/);
  assert.match(html,/攻击速度提高 5%/);
  assert.ok(html.indexOf('物品等级：7')>html.indexOf('攻击速度提高'));
  const advanced=itemDetail(s,bow,null,String,{advanced:true}).html;
  assert.match(advanced,/前缀 T1/);
  assert.match(advanced,/范围 物理伤害提高 40–49%/);
  // Attribute colours are a boundary: tier/category classes stay.
  assert.match(html,/roll-tier-|roll-cat-/);
});

test('no visible PoB wording remains in UI sources',()=>{
  const files=[...readdirSync(new URL('../src/ui',import.meta.url)).map(name=>'src/ui/'+name),
    'src/items/wardrobe.mjs','src/app.mjs'];
  for(const file of files){
    const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    for(const line of source.split('\n')){
      if(/^\s*\/\//.test(line))continue;
      // Internal identifiers and label-stripping regexes are not display text.
      const visible=line.replace(/pob[A-Z]\w*/g,'').replace(/pob-[\w-]+/g,'')
        .replace(/startsWith\('PoB '\)/g,'').replace(/replace\(\/\^PoB [^)]+\)/g,'');
      assert.doesNotMatch(visible,/PoB/,`${file}: ${line.trim().slice(0,120)}`);
    }
  }
});
