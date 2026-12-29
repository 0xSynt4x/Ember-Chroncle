import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createGame,generateItem} from '../src/core/engine.mjs';
import {itemDetail,gridCell} from '../src/items/wardrobe.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';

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
  assert.match(met,/gem-chips/);
  assert.match(met,/gem-chip/);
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
  assert.match(quiverHtml,/<b>隐式<\/b><span>攻击附加物理伤害 1–4<\/span>/);
  assert.doesNotMatch(quiverHtml,/下限|上限/);
  assert.equal((quiverHtml.match(/<b>隐式<\/b>/g)||[]).length,1);
  // Detail view keeps the roll ranges for both bounds.
  const detail=itemDetail(s,quiver,null,String,{detail:true}).html;
  assert.match(detail,/范围 下限 1–1 · 上限 4–4/);
  // Wand added-damage implicit merges the same way.
  const wand=candidate(s,'Quartz Wand');
  const wandHtml=itemDetail(s,wand,null,String).html;
  assert.match(wandHtml,/攻击与法术附加冰霜伤害 \d+–\d+/);
  assert.doesNotMatch(wandHtml,/下限|上限/);
  // Hybrid attribute and two-stone resistance implicits share one value
  // and merge into a single line with a combined name.
  const amulet=candidate(s,'Turquoise Amulet');
  assert.match(itemDetail(s,amulet,null,String).html,/<b>隐式<\/b><span>敏捷与智慧 \+\d+<\/span>/);
  const ring=candidate(s,'Two-Stone Ring (Fire/Cold)');
  assert.match(itemDetail(s,ring,null,String).html,/<b>隐式<\/b><span>火焰与冰霜抗性 \+\d+%<\/span>/);
  // Hybrid implicit (added damage + penetration, same mod id) stays two
  // original lines: the pair merges, penetration keeps its own row.
  const crown=candidate(s,'Gale Crown');
  const crownHtml=itemDetail(s,crown,null,String).html;
  assert.equal((crownHtml.match(/<b>隐式<\/b>/g)||[]).length,2);
  assert.match(crownHtml,/攻击与法术附加冰霜伤害 \d+–\d+/);
  assert.doesNotMatch(crownHtml,/下限|上限/);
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
