// Import the PoE 3.19 map-modifier pool into src/data/map-mod-data.mjs.
//
// Truth source: RePoE game-data export at the 3.19 spec commit
// 8023a1d696dbddc836c05ac3fcedd072da1767d2 (2022-09-06; previous commit
// 4cc64c0 is "update for 3.19"). Path of Building v2.21.1 (last 3.19 PoB)
// has no ModMap.lua at all (that file only appeared in PoB in 2023), and
// its ModItem.lua carries no ordinary map-mod pool, so the game-data
// export is the 3.19 source. Text parsing only; nothing is executed.
//
// Usage:
//   curl -O https://raw.githubusercontent.com/brather1ng/RePoE/8023a1d696dbddc836c05ac3fcedd072da1767d2/RePoE/data/mods.json
//   curl -O https://raw.githubusercontent.com/brather1ng/RePoE/8023a1d696dbddc836c05ac3fcedd072da1767d2/RePoE/data/stat_translations.json
//   node tools/import-map-mods-319.mjs mods.json stat_translations.json [--check]
//
// Pool rule: domain=area, generation_type=prefix/suffix, and the first
// spawn_weight whose tag is on an ordinary map item ({default,
// low_tier_map, mid_tier_map, top_tier_map}) is > 0 for at least one
// tier band. Weights are recorded per band [low T1-5, mid T6-10,
// top T11-16]. Every stat line is kept verbatim (id/min/max), including
// quantity/rarity/pack-size and hidden lines; Chinese display lines are
// templated per stat id below and coverage is asserted.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';

const [modsPath, translationsPath] = process.argv.slice(2).filter(a => !a.startsWith('--'));
assert.ok(modsPath && translationsPath,
  'Usage: node tools/import-map-mods-319.mjs <mods.json> <stat_translations.json> [--check]');
const [modsText, translationsText] = await Promise.all([
  readFile(modsPath, 'utf8'), readFile(translationsPath, 'utf8')]);
const mods = JSON.parse(modsText);
const translations = JSON.parse(translationsText);
const english = new Map();
for (const entry of translations)
  for (const id of entry.ids)
    if (!english.has(id)) english.set(id, entry.English.map(v => v.string));

const BAND_TAGS = ['low_tier_map', 'mid_tier_map', 'top_tier_map'];
const bandWeight = (mod, band) => {
  for (const w of mod.spawn_weights)
    if (w.tag === band || w.tag === 'default') return w.weight;
  return 0;
};

// Chinese affix names (display only; internal id stays the game id).
const ZH_NAME = {
  'Otherworldly': '异界的', 'of Bloodlines': '血统', 'Enthralled': '被附身的',
  'of Flames': '火焰', 'of Ice': '冰霜', 'of Consecration': '奉献',
  "Overlord's": '霸主的', 'of Desecration': '亵渎', 'Hexproof': '咒术免疫的',
  "Titan's": '泰坦的', 'of Giants': '巨人的', 'Unwavering': '不屈的',
  'Chaining': '连锁的', 'Freezing': '冰冻的', 'of Deadliness': '致命',
  'Savage': '野蛮的', 'Mirrored': '镜像的', 'Fleet': '疾行的',
  'Burning': '燃烧的', 'Fecund': '丰饶的', 'of Congealment': '凝固',
  'Shocking': '感电的', 'Splitting': '分裂的', 'Abhorrent': '可憎的',
  'Feral': '野性的', 'Demonic': '恶魔的', 'Haunting': '萦绕的',
  'Capricious': '反复无常的', 'Bipedal': '双足的', 'Feasting': '盛宴的',
  'Lunar': '月亮的', 'Emanant': '散发的', 'Skeletal': '骷髅的',
  'Solar': '太阳的', 'Slithering': '滑行的', 'Undead': '不死的',
  'Punishing': '惩罚的', 'Armoured': '装甲的', 'of Insulation': '绝缘',
  'Resistant': '抗性的', 'Impervious': '不可渗透的', 'of Toughness': '坚韧',
  'of Blinding': '致盲', 'Unstoppable': '不可阻挡的', 'Empowered': '赋能的',
  'Oppressive': '压迫的', 'Hexwarded': '咒术守卫的', 'of Endurance': '耐力',
  'of Frenzy': '狂怒', 'of Impedance': '阻碍', 'Impaling': '穿刺的',
  'of Carnage': '屠杀', 'Buffered': '缓冲的', 'of Power': '力量',
  'of Enervation': '衰弱', 'Multifarious': '多样的', 'Anarchic': '无政府的',
  "Antagonist's": '对抗者的', 'of Elemental Weakness': '元素要害',
  'of Enfeeblement': '虚弱', 'of Temporal Chains': '时空锁链',
  'of Vulnerability': '脆弱', 'of Balance': '平衡', 'of Exposure': '曝露',
  'of Stasis': '停滞', 'of Smothering': '窒息', 'of Imprecision': '不精确',
  'of Rust': '锈蚀', 'of Transience': '短暂', 'of Miring': '泥沼',
  'of Drought': '枯竭', 'of Impotence': '无力', 'of Fatigue': '疲劳',
  'of Doubt': '怀疑', 'of Venom': '毒液', 'of Lightning': '闪电',
  'Ceremonial': '仪式的', 'Twinned': '双生的', 'Conflagrating': '燃烧殆尽的',
};

// Chinese display line per stat id; {0} is the rolled value. Stats in
// HIDDEN have no display line (header fields / hidden mechanics), but
// their values are still imported and settled.
const ZH_LINE = {
  'map_additional_number_of_packs_to_choose': '区域内怪物种类增加',
  'map_additional_player_maximum_resistances_%': '玩家最大抗性 {0}%',
  'map_base_ground_desecration_damage_to_deal_per_minute': '区域内有亵渎地面',
  'map_base_ground_fire_damage_to_deal_per_10_seconds': '区域内有燃烧地面',
  'map_beyond_rules': '近距离击杀敌人可吸引异界怪物',
  'map_boss_area_of_effect_+%': '首领范围效果提高 {0}%',
  'map_boss_attack_and_cast_speed_+%': '首领攻击与施法速度提高 {0}%',
  'map_boss_damage_+%': '首领造成的伤害提高 {0}%',
  'map_boss_is_possessed': '首领被附身',
  'map_boss_maximum_life_+%': '首领生命提高 {0}%',
  'map_ground_consecrated_life_regeneration_rate_per_minute_%': '区域内有奉献地面',
  'map_ground_ice_base_magnitude': '区域内有冰缓地面',
  'map_ground_lightning_base_magnitude': '区域内有感电地面，受到的伤害提高 {0}%',
  'map_monster_skills_chain_X_additional_times': '怪物的技能额外连锁 {0} 次',
  'map_monsters_%_chance_to_inflict_status_ailments': '怪物击中时有 {0}% 几率造成元素异常状态',
  'map_monsters_%_physical_damage_to_add_as_cold': '怪物造成相当于物理伤害 {0}% 的额外冰霜伤害',
  'map_monsters_%_physical_damage_to_add_as_fire': '怪物造成相当于物理伤害 {0}% 的额外火焰伤害',
  'map_monsters_%_physical_damage_to_add_as_lightning': '怪物造成相当于物理伤害 {0}% 的额外闪电伤害',
  'map_monsters_accuracy_rating_+%': '怪物命中值提高 {0}%',
  'map_monsters_add_endurance_charge_on_hit_%': '怪物击中时获得一颗耐力球',
  'map_monsters_add_frenzy_charge_on_hit_%': '怪物击中时获得一颗狂怒球',
  'map_monsters_add_power_charge_on_hit_%': '怪物击中时获得一颗暴击球',
  'map_monsters_additional_chaos_resistance': '怪物混沌抗性 +{0}%',
  'map_monsters_additional_elemental_resistance': '怪物元素抗性 +{0}%',
  'map_monsters_additional_number_of_projecitles': '怪物额外发射 {0} 个投射物',
  'map_monsters_additional_physical_damage_reduction': '怪物物理伤害减免 +{0}%',
  'map_monsters_always_ignite': '怪物的所有击中伤害必定点燃',
  'map_monsters_are_hexproof': '怪物免疫诅咒',
  'map_monsters_area_of_effect_+%': '怪物范围效果提高 {0}%',
  'map_monsters_attack_speed_+%': '怪物攻击速度提高 {0}%',
  'map_monsters_avoid_elemental_ailments_%': '怪物有 {0}% 几率避免元素异常状态',
  'map_monsters_avoid_poison_bleed_impale_%': '怪物有 {0}% 几率避免中毒、穿刺和流血',
  'map_monsters_base_self_critical_strike_multiplier_-%': '怪物受到的暴击额外伤害降低 {0}%',
  'map_monsters_cannot_be_leeched_from': '无法从怪物身上偷取',
  'map_monsters_cannot_be_stunned': '怪物无法被眩晕',
  'map_monsters_cannot_be_taunted': '怪物无法被嘲讽',
  'map_monsters_cast_speed_+%': '怪物施法速度提高 {0}%',
  'map_monsters_chance_to_blind_on_hit_%': '怪物击中时致盲',
  'map_monsters_chance_to_impale_%': '怪物攻击有 {0}% 几率穿刺',
  'map_monsters_critical_strike_chance_+%': '怪物暴击几率提高 {0}%',
  'map_monsters_critical_strike_multiplier_+': '怪物暴击倍率 +{0}%',
  'map_monsters_curse_effect_on_self_+%_final': '怪物身上的诅咒效果额外 {0}%',
  'map_monsters_damage_+%': '怪物伤害提高 {0}%',
  'map_monsters_life_+%': '怪物生命总增 {0}%',
  'map_monsters_maim_on_hit_%_chance': '怪物攻击击中时致残',
  'map_monsters_maximum_life_%_to_add_to_maximum_energy_shield': '怪物获得相当于最大生命 {0}% 的额外最大能量护盾',
  'map_monsters_movement_speed_+%': '怪物移动速度提高 {0}%',
  'map_monsters_movement_speed_cannot_be_reduced_below_base': '怪物的行动速度无法被降到基础值以下',
  'map_monsters_poison_on_hit': '怪物击中时使目标中毒',
  'map_monsters_reflect_%_elemental_damage': '怪物反射 {0}% 元素伤害',
  'map_monsters_reflect_%_physical_damage': '怪物反射 {0}% 物理伤害',
  'map_monsters_spell_suppression_chance_%': '怪物有 {0}% 几率压制法术伤害',
  'map_monsters_spells_chance_to_hinder_on_hit_%_chance': '怪物法术击中时阻碍',
  'map_monsters_steal_charges': '怪物击中时偷取暴击、狂怒和耐力球',
  'map_number_of_magic_packs_+%': '魔法怪物总增 {0}%',
  'map_number_of_rare_packs_+%': '稀有怪物数量提高 {0}%',
  'map_packs_are_abomination_monsters': '区域内栖息着畸形怪物',
  'map_packs_are_animals': '区域内栖息着野兽',
  'map_packs_are_demons': '区域内栖息着恶魔',
  'map_packs_are_ghosts': '区域内栖息着幽魂',
  'map_packs_are_goatmen': '区域内栖息着羊人',
  'map_packs_are_humanoids': '区域内栖息着人形怪物',
  'map_packs_are_kitava': '区域内栖息着奇塔弗信徒',
  'map_packs_are_lunaris': '区域内栖息着月影狂热者',
  'map_packs_are_sea_witches_and_spawn': '区域内栖息着海妖及其子嗣',
  'map_packs_are_skeletons': '区域内栖息着骷髅',
  'map_packs_are_solaris': '区域内栖息着日曜狂热者',
  'map_packs_are_totems': '区域内有许多图腾',
  'map_packs_are_undead_and_necromancers': '区域内栖息着亡灵',
  'map_packs_fire_projectiles': '区域内栖息着远程怪物',
  'map_player_accuracy_rating_+%_final': '玩家命中值额外 {0}%',
  'map_player_buff_time_passed_+%_only_buff_category': '玩家身上的增益消退速度加快 {0}%',
  'map_player_cannot_expose': '玩家无法施加曝露',
  'map_player_charges_gained_+%': '玩家获得的药剂充能 {0}%',
  'map_player_cooldown_speed_+%_final': '玩家冷却回复速率额外 {0}%',
  'map_player_has_level_X_elemental_weakness': '玩家被元素要害诅咒',
  'map_player_has_level_X_enfeeble': '玩家被衰弱诅咒',
  'map_player_has_level_X_temporal_chains': '玩家被时空锁链诅咒',
  'map_player_has_level_X_vulnerability': '玩家被脆弱诅咒',
  'map_player_life_and_es_recovery_speed_+%_final': '玩家生命与能量护盾回复速率额外 {0}%',
  'map_player_non_curse_aura_effect_+%': '玩家非诅咒光环效果 {0}%',
  'map_players_armour_+%_final': '玩家护甲额外 {0}%',
  'map_players_block_chance_+%': '玩家格挡几率 {0}%',
  'map_players_no_regeneration_including_es': '玩家无法回复生命、魔力和能量护盾',
  'map_players_skill_area_of_effect_+%_final': '玩家范围效果额外 {0}%',
  'map_players_spell_damage_%_suppressed': '玩家被压制的法术伤害防止量 {0}%',
  'map_spawn_extra_exiles': '区域内栖息着 {0} 名额外流亡者',
  'map_spawn_two_bosses': '区域内有两个首领',
  // No English stat-translation line in the export; display text from
  // the in-game modifier description.
  'map_magic_pack_mod_rules': '魔法怪物群带有血统词缀',
  'map_rare_monsters_have_nemesis_mod': '稀有怪物带有宿敌词缀',
};
const HIDDEN = new Set([
  'dummy_stat_display_nothing', 'map_extra_content_weighting',
  'map_ground_effect_patches_per_100_tiles', 'map_ground_effect_radius',
  'map_ignore_rogue_exile_rarity_bias',
  'map_item_drop_quantity_+%','map_item_drop_rarity_+%','map_pack_size_+%']);

const defs = [];
for (const [id, mod] of Object.entries(mods)) {
  if (mod.domain !== 'area') continue;
  if (!['prefix', 'suffix'].includes(mod.generation_type)) continue;
  const weights = BAND_TAGS.map(band => bandWeight(mod, band));
  if (!weights.some(w => w > 0)) continue;
  assert.ok(ZH_NAME[mod.name], `missing Chinese name for ${mod.name} (${id})`);
  assert.equal(mod.groups.length, 1, `${id} groups`);
  const header = statId => mod.stats.find(s => s.id === statId);
  const quantity = header('map_item_drop_quantity_+%');
  const rarity = header('map_item_drop_rarity_+%');
  const packSize = header('map_pack_size_+%');
  assert.ok(quantity && rarity && packSize, `${id} header stats`);
  assert.equal(quantity.min, quantity.max, id);
  assert.equal(rarity.min, rarity.max, id);
  assert.equal(packSize.min, packSize.max, id);
  const lines = [];
  for (const stat of mod.stats) {
    if (HIDDEN.has(stat.id)) continue;
    assert.ok(ZH_LINE[stat.id], `missing Chinese line for ${stat.id} (${id})`);
    lines.push(ZH_LINE[stat.id]);
  }
  defs.push({
    id, name: ZH_NAME[mod.name], en: mod.name, type: mod.generation_type,
    group: mod.groups[0], level: mod.required_level, weights,
    quantity: quantity.min, rarity: rarity.min, packSize: packSize.min,
    stats: mod.stats.map(s => [s.id, s.min, s.max]), lines,
  });
}
defs.sort((a, b) => a.type.localeCompare(b.type) || a.en.localeCompare(b.en) || a.id.localeCompare(b.id));
assert.equal(defs.length, 157, 'pool size');
assert.equal(defs.filter(d => d.type === 'prefix').length, 81, 'prefixes');
assert.equal(defs.filter(d => d.type === 'suffix').length, 76, 'suffixes');

const source = {
  repo: 'brather1ng/RePoE',
  commit: '8023a1d696dbddc836c05ac3fcedd072da1767d2',
  files: {
    'RePoE/data/mods.json': createHash('sha256').update(modsText).digest('hex'),
    'RePoE/data/stat_translations.json': createHash('sha256').update(translationsText).digest('hex'),
  },
};
const body = `// PoE 3.19 map-modifier pool, generated by tools/import-map-mods-319.mjs.
// Do not edit by hand; rerun the importer against the recorded source.
// weights are [low T1-5, mid T6-10, top T11-16] spawn weights;
// quantity/rarity/packSize are the original header percentages;
// stats keep every original line as [statId, min, max].
export const MAP_MOD_SOURCE = ${JSON.stringify(source, null, 1)};
export const MAP_MOD_DEFS = [
${defs.map(d => JSON.stringify(d)).join(',\n')},
];
`;
const output = new URL('../src/data/map-mod-data.mjs', import.meta.url);
if (process.argv.includes('--check')) {
  assert.equal((await readFile(output, 'utf8')).replace(/\r\n/g, '\n'), body, 'map-mod-data.mjs is stale');
  console.log('map-mod-data.mjs up to date:', defs.length, 'mods');
} else {
  await writeFile(output, body);
  console.log('wrote src/data/map-mod-data.mjs:', defs.length, 'mods',
    defs.filter(d => d.type === 'prefix').length, 'prefixes',
    defs.filter(d => d.type === 'suffix').length, 'suffixes');
}
