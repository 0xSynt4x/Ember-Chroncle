import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,getStats} from '../src/core/engine.mjs';
import {renderCharacterAttributes,renderCharacterSheet} from '../src/ui/character-attributes-view.mjs';

test('renders final Strength, Dexterity, and Intelligence in stat rows',()=>{
  const html=renderCharacterAttributes({strength:42,dexterity:37,intelligence:51},String);

  assert.match(html,/<section class="character-attributes">/);
  for(const [attribute,label,value] of [['strength','力',42],['dexterity','敏',37],['intelligence','智',51]]){
    assert.match(html,new RegExp('<div class="attribute-orb"[^>]*data-tip="'+label+'">\\s*<strong data-character-attribute="'+attribute+'">'+value+'<\\/strong>'));
  }
});

test('formats each final attribute value through the provided callback',()=>{
  const values=[];
  const html=renderCharacterAttributes(
    {strength:120,dexterity:95,intelligence:140},
    value=>{values.push(value);return `${value} 点`;},
  );

  assert.deepEqual(values,[120,95,140]);
  assert.match(html,/<strong data-character-attribute="strength">120 点<\/strong>/);
  assert.match(html,/<strong data-character-attribute="dexterity">95 点<\/strong>/);
  assert.match(html,/<strong data-character-attribute="intelligence">140 点<\/strong>/);
});

test('character panel appends the current final attributes without changing panel order',()=>{
  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  const characterMarkup=app.slice(app.indexOf('function characterMarkup(){'),app.indexOf('function renderCharacterPage(){'));
  const renderCreation=app.slice(app.indexOf('function renderCreation(){'),app.indexOf('function shell(){'));
  const showHelp=app.slice(app.indexOf('function showHelp(){'),app.indexOf('function act('));
  const talentView=readFileSync(new URL('../src/ui/talent-view.mjs',import.meta.url),'utf8');
  // 样板 char-top：左档案栏（标题/立绘/资源条/升华/技能/战斗推演）+ 右属性格
  const panelOrder=[
    'class="character-title"',
    'class="character-profile"',
    'class="character-bars"',
    '$'+'{ascendancyEntry()}',
    'class="character-skill"',
    'class="entry-row character-balance"',
    'class="character-sheet-wrap"',
    'renderCharacterSheet(stats,{charges:state.charges})',
  ];
  assert.ok(app.includes("import {renderCharacterAttributes,renderCharacterSheet} from './ui/character-attributes-view.mjs';"));
  assert.ok(characterMarkup.includes('renderCharacterSheet(stats,{charges:state.charges})'));
  assert.ok(!characterMarkup.includes('equipment-mini'));
  const panelPositions=panelOrder.map(marker=>characterMarkup.indexOf(marker));
  assert.ok(panelPositions.every(position=>position>=0));
  assert.deepEqual(panelPositions,[...panelPositions].sort((a,b)=>a-b));

  const pointBudget='最多可获 123 点天赋点（升级 99 点 + 剧情任务 23 点 + 默认击杀全部盗贼 1 点）。';
  const noTriadPoints='力量、敏捷、智慧没有可分配属性点。';
  assert.ok(renderCreation.includes('共享天赋星图 · 1 级 0 点 · 共 123 点'));
  assert.ok(showHelp.includes('每位角色'+pointBudget+noTriadPoints));
  assert.doesNotMatch(renderCreation,/最多\s*99\s*点/);
  assert.ok(talentView.includes('星团 ${clusterSpent(s)}'));

  const stats=getStats(createGame('warrior',64218));
  const values=[stats.strength,stats.dexterity,stats.intelligence];
  const html=renderCharacterAttributes(stats,String);
  assert.deepEqual(
    [...html.matchAll(/data-character-attribute="(?:strength|dexterity|intelligence)">([0-9]+)<\/strong>/g)].map(match=>Number(match[1])),
    values,
  );
});

test('character sheet groups full stats incl resistances with caps',()=>{
  const s=createGame('warrior',64218);const stats=getStats(s);
  const html=renderCharacterSheet(stats,{charges:s.charges});
  for(const g of ['属性','抗性','防御','进攻','伤害构成'])
    assert.ok(html.includes(g),g);
  for(const k of ['fireResistance','coldResistance','lightningResistance','chaosResistance'])
    assert.ok(html.includes(`data-sheet-res="${k}"`),k);
  assert.match(html,/火<\/span><strong>\d+%<small>\/75%<\/small>/);
  assert.ok(!html.includes('title='));
});
