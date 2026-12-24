// Runtime coverage audit for PoB persistent gems. This registry documents runtime state;
// catalog and level rows are evidence only and never imply an implemented mechanic.
import { POB_ACTIVE_GEMS } from '../data/pob-active-gem-catalog.mjs';
import { GEM_LEVEL_DATA } from '../data/gem-level-data.mjs';
import { MINION_GEM_DATA } from '../data/minion-gem-data.mjs';
import { POB_PERSISTENT_EFFECT_GEMS } from './pob-persistent-effect-rules.mjs';

const POB_PERSISTENT_RUNTIME_STATUS_BASE = Object.freeze([
  {
    "id": "pob-tempest-shield",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Tempest Shield（TempestShield）已按 PoB 等级接入法术格挡、装备盾牌门槛、魔力保留与宝石实例运行态。格挡触发的闪电连锁和感电免疫仍列为未支持机制。",
    "runtime": {"projectSkillId":"pob-tempest-shield","levelDataId":"pob-tempest-shield","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 法术格挡","装备盾牌门槛","魔力保留与预算暂停恢复","宝石实例运行态与存档"],"evidence":[{"relativePath":"src/skills/pob-persistent-effect-rules.mjs","lineStart":145,"lineEnd":156,"fields":"source-backed spell block rule, shield requirement and excluded counterattack mechanics"},{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent source, reservation and stat application"},{"relativePath":"tests/pob-persistent-effect-adapters-runtime.test.mjs","lineStart":122,"lineEnd":171,"fields":"equipped instance effects and shield requirement"}]}
  },
  {
    "id": "pob-mana-infused-staff",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Mana-Infused Staff（ManaInfusedStaff）已按 PoB 等级接入格挡、基于最大魔力的附加闪电伤害、长杖门槛和不可修改的魔力保留。逐技能费用修改与格挡后奥术波仍列为未支持机制。",
    "runtime": {"projectSkillId":"pob-mana-infused-staff","levelDataId":"pob-mana-infused-staff","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级格挡与最大魔力附加闪电伤害","长杖装备门槛","不可修改的魔力保留","宝石实例运行态与存档"],"evidence":[{"relativePath":"src/skills/pob-persistent-effect-rules.mjs","lineStart":158,"lineEnd":180,"fields":"source-backed block, added lightning, reservation and unsupported trigger rules"},{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent source, reservation and stat application"},{"relativePath":"tests/pob-persistent-effect-adapters-runtime.test.mjs","lineStart":122,"lineEnd":180,"fields":"equipped instance effects, staff requirement and unmodifiable reservation"}]}
  },
  {
    "id": "pob-haste",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Haste（Haste）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-haste","levelDataId":"pob-haste","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-purity-of-elements",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Purity of Elements（PurityOfElements）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-purity-of-elements","levelDataId":"pob-purity-of-elements","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-vitality",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Vitality（Vitality）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-vitality","levelDataId":"pob-vitality","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-discipline",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Discipline（Discipline）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-discipline","levelDataId":"pob-discipline","runtimeTrigger":"persistent-toggle","implementedMechanisms":["PoB 等级对应的能量护盾基础值","PoB 能量护盾充能提高进入战斗充能速率","装备实例启停与魔力保留","摘除后移除加成"],"evidence":[{"relativePath":"src/skills/pob-persistent-effect-rules.mjs","lineStart":29,"lineEnd":29,"fields":"PoB base maximum energy shield and recharge rate rules"},{"relativePath":"src/skills/auras.mjs","lineStart":134,"lineEnd":180,"fields":"equipped persistent instance effect application and reservation"},{"relativePath":"src/core/engine.mjs","lineStart":951,"lineEnd":979,"fields":"energy shield scaling and barrier maximum consumer"},{"relativePath":"src/core/engine.mjs","lineStart":1115,"lineEnd":1118,"fields":"energy shield recharge rate consumer"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":163,"lineEnd":199,"fields":"equipped Discipline source scaling, combat tick recharge and unsocket removal behavior"}]}
  },
  {
    "id": "pob-grace",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Grace（Grace）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-grace","levelDataId":"pob-grace","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-determination",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Determination（Determination）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-determination","levelDataId":"pob-determination","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-anger",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Anger（Anger）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-anger","levelDataId":"pob-anger","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-hatred",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Hatred（Hatred）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-hatred","levelDataId":"pob-hatred","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-wrath",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Wrath（Wrath）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-wrath","levelDataId":"pob-wrath","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-clarity",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Clarity（Clarity）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-clarity","levelDataId":"pob-clarity","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-icicle-mine",
    "status": "missing-mechanics",
    "classification": "active_reserve_mine_hybrid",
    "reason": "Icicle Mine（IcicleMine）：没有此 effectId 的项目技能运行时映射。项目尚无 PoE 地雷实体、逐枚保留预算、投掷/部署/引爆链、地雷时长或地雷专属敌方光环结算；导入目录/等级数据不代表效果已实现。 PoB 等级机制字段：spell_minimum_base_cold_damage、spell_maximum_base_cold_damage、base_skill_is_mined、base_skill_show_average_damage_instead_of_dps、is_remote_mine、base_is_projectile、projectiles_nova、display_additional_projectile_per_2_mines_in_detonation_sequence、quality_display_base_number_of_projectiles_is_gem。",
    "runtime": null
  },
  {
    "id": "pob-icicle-mine-alt-x",
    "status": "missing-mechanics",
    "classification": "active_reserve_mine_hybrid",
    "reason": "Icicle Mine of Fanning（IcicleMineAltX）：没有此 effectId 的项目技能运行时映射。项目尚无 PoE 地雷实体、逐枚保留预算、投掷/部署/引爆链、地雷时长或地雷专属敌方光环结算；导入目录/等级数据不代表效果已实现。 PoB 等级机制字段：spell_minimum_base_cold_damage、spell_maximum_base_cold_damage、base_skill_is_mined、base_skill_show_average_damage_instead_of_dps、is_remote_mine、base_is_projectile、display_additional_projectile_per_2_mines_in_detonation_sequence、quality_display_base_number_of_projectiles_is_gem。",
    "runtime": null
  },
  {
    "id": "pob-icicle-mine-alt-y",
    "status": "missing-mechanics",
    "classification": "active_reserve_mine_hybrid",
    "reason": "Icicle Mine of Sabotage（IcicleMineAltY）：没有此 effectId 的项目技能运行时映射。项目尚无 PoE 地雷实体、逐枚保留预算、投掷/部署/引爆链、地雷时长或地雷专属敌方光环结算；导入目录/等级数据不代表效果已实现。 PoB 等级机制字段：spell_minimum_base_cold_damage、spell_maximum_base_cold_damage、base_skill_is_mined、base_skill_show_average_damage_instead_of_dps、is_remote_mine、base_is_projectile、projectiles_nova、display_additional_projectile_per_2_mines_in_detonation_sequence、quality_display_base_number_of_projectiles_is_gem。",
    "runtime": null
  },
  {
    "id": "pob-arctic-armour",
    "status": "missing-mechanics",
    "classification": "true_continuous_reservation",
    "reason": "Arctic Armour（ArcticArmour）：没有此 effectId 的项目技能运行时映射。现有 7 个 AURAS 是独立项目自定义 ID 与固定效果，未按此 PoB 宝石 ID、源等级统计、开关、保留池、武器门槛及辅助连接接线；此条核心效果与等级缩放未由现有规则实现。 PoB 等级机制字段：new_arctic_armour_physical_damage_taken_when_hit_+%_final、new_arctic_armour_fire_damage_taken_when_hit_+%_final、base_skill_effect_duration、base_immune_to_freeze。",
    "runtime": null
  },
  {
    "id": "pob-smoke-mine",
    "status": "implemented",
    "classification": "active_reserve_mine_hybrid",
    "reason": "烟雾地雷按 PoB 等级与品质计算引爆移速，烟雾对当前敌人施加致盲。移动速度参与下一场遭遇的接敌时间计算。",
    "runtime": {"projectSkillId":"pob-smoke-mine","levelDataId":"pob-smoke-mine","runtimeTrigger":"persistent-toggle","implementedMechanisms":["装备实例保留固定魔力","部署后自动引爆，按 PoB 等级与有效品质赋予限时移动速度","烟雾使当前敌人致盲，闪现共用冷却"],"evidence":[{"relativePath":"src/skills/pob-persistent-effect-rules.mjs","lineStart":116,"lineEnd":122,"fields":"base_movement_velocity_+%, base_mine_duration, base_skill_effect_duration, base_secondary_skill_effect_duration"},{"relativePath":"src/core/engine.mjs","lineStart":635,"lineEnd":673,"fields":"detonation, temporary movement speed and smoke blind"},{"relativePath":"src/core/engine.mjs","lineStart":1158,"lineEnd":1161,"fields":"movementSpeed and packLead"},{"relativePath":"tests/active-deployment-runtime.test.mjs","lineStart":34,"lineEnd":95,"fields":"cost, cooldown, duration, blind, quality, save restoration and expiry"}]}
  },
  {
    "id": "pob-purity-of-fire",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Purity of Fire（PurityOfFire）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-purity-of-fire","levelDataId":"pob-purity-of-fire","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-purity-of-ice",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Purity of Ice（PurityOfIce）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-purity-of-ice","levelDataId":"pob-purity-of-ice","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-purity-of-lightning",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Purity of Lightning（PurityOfLightning）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-purity-of-lightning","levelDataId":"pob-purity-of-lightning","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-pyroclast-mine",
    "status": "missing-mechanics",
    "classification": "active_reserve_mine_hybrid",
    "reason": "Pyroclast Mine（PyroclastMine）：没有此 effectId 的项目技能运行时映射。项目尚无 PoE 地雷实体、逐枚保留预算、投掷/部署/引爆链、地雷时长或地雷专属敌方光环结算；导入目录/等级数据不代表效果已实现。 PoB 等级机制字段：spell_minimum_base_fire_damage、spell_maximum_base_fire_damage、base_skill_is_mined、base_skill_show_average_damage_instead_of_dps、is_remote_mine、is_area_damage、base_is_projectile、display_additional_projectile_per_3_mines_in_detonation_sequence、projectile_behaviour_only_explode、quality_display_base_number_of_projectiles_is_gem、exposure_uses_aura_effect_+%_instead_of_effect_+%。",
    "runtime": null
  },
  {
    "id": "pob-pyroclast-mine-alt-x",
    "status": "missing-mechanics",
    "classification": "active_reserve_mine_hybrid",
    "reason": "Pyroclast Mine of Sabotage（PyroclastMineAltX）：没有此 effectId 的项目技能运行时映射。项目尚无 PoE 地雷实体、逐枚保留预算、投掷/部署/引爆链、地雷时长或地雷专属敌方光环结算；导入目录/等级数据不代表效果已实现。 PoB 等级机制字段：spell_minimum_base_fire_damage、spell_maximum_base_fire_damage、spell_minimum_base_fire_damage、spell_maximum_base_fire_damage、base_skill_is_mined、base_skill_show_average_damage_instead_of_dps、is_remote_mine、is_area_damage、base_is_projectile、display_additional_projectile_per_3_mines_in_detonation_sequence、projectile_behaviour_only_explode、quality_display_base_number_of_projectiles_is_gem、exposure_uses_aura_effect_+%_instead_of_effect_+%。",
    "runtime": null
  },
  {
    "id": "pob-herald-of-ash",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Herald of Ash（HeraldOfAsh）已按 PoB 等级接入物理伤害额外获得火焰伤害，并进入持续保留和实例状态。过量伤害燃烧与后续敌人效果仍列为未支持机制。",
    "runtime": {"projectSkillId":"pob-herald-of-ash","levelDataId":"pob-herald-of-ash","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级物理伤害额外获得火焰伤害","魔力保留与预算暂停恢复","宝石实例运行态与存档"],"evidence":[{"relativePath":"src/skills/pob-persistent-effect-rules.mjs","lineStart":57,"lineEnd":66,"fields":"source-backed Herald of Ash damage rule and unsupported overkill effect"},{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent source, reservation and stat application"},{"relativePath":"tests/pob-persistent-effect-adapters-runtime.test.mjs","lineStart":122,"lineEnd":152,"fields":"equipped instance source damage effect"}]}
  },
  {
    "id": "pob-herald-of-ice",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Herald of Ice（HeraldOfIce）已按 PoB 等级将攻击与法术附加冰霜伤害接入持续保留和实例状态。击碎后的爆炸与次级命中仍列为未支持机制。",
    "runtime": {"projectSkillId":"pob-herald-of-ice","levelDataId":"pob-herald-of-ice","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级攻击与法术附加冰霜伤害","魔力保留与预算暂停恢复","宝石实例运行态与存档"],"evidence":[{"relativePath":"src/skills/pob-persistent-effect-rules.mjs","lineStart":67,"lineEnd":82,"fields":"source-backed Herald of Ice added cold rules and unsupported secondary hit"},{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent source, reservation and stat application"},{"relativePath":"tests/pob-persistent-effect-adapters-runtime.test.mjs","lineStart":122,"lineEnd":152,"fields":"equipped instance source damage effect"}]}
  },
  {
    "id": "pob-herald-of-thunder",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Herald of Thunder（HeraldOfThunder）已按 PoB 等级将攻击与法术附加闪电伤害接入持续保留和实例状态。击杀触发风暴打击仍列为未支持机制。",
    "runtime": {"projectSkillId":"pob-herald-of-thunder","levelDataId":"pob-herald-of-thunder","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级攻击与法术附加闪电伤害","魔力保留与预算暂停恢复","宝石实例运行态与存档"],"evidence":[{"relativePath":"src/skills/pob-persistent-effect-rules.mjs","lineStart":83,"lineEnd":100,"fields":"source-backed Herald of Thunder added lightning rules and unsupported kill trigger"},{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent source, reservation and stat application"},{"relativePath":"tests/pob-persistent-effect-adapters-runtime.test.mjs","lineStart":122,"lineEnd":152,"fields":"equipped instance source damage effect"}]}
  },
  {
    "id": "herald-of-agony",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Herald of Agony（HeraldOfAgony）：已映射项目技能、逐级等级数据和爬行者。运行时按中毒事件积累/衰减毒性，并在保留与毒性有效时维持爬行者；单体遭遇和项目 actor 战斗代理简化真实 PoE 多目标命中、毒性节奏及爬行者 AI。 PoB 等级机制字段：scorpion_minion_minimum_added_physical_damage、scorpion_minion_maximum_added_physical_damage、scorpion_minion_physical_damage_+%、scorpion_minion_attack_speed_+%、herald_of_agony_add_stack_on_poison、minions_cannot_taunt_enemies、infinite_minion_duration、quality_display_herald_of_agony_is_gem。",
    "runtime": {
      "projectSkillId": "herald-of-agony",
      "projectSkillName": "苦痛之捷",
      "levelDataId": "herald-of-agony",
      "minionGemDataId": "herald-of-agony",
      "minionSourceFamily": "herald-of-agony",
      "runtimeTrigger": "reservation-and-virulence",
      "implementedMechanisms": [
        "保留状态",
        "按中毒事件累积毒性",
        "毒性层数衰减",
        "条件维持爬行者"
      ],
      "evidence": [
        {
          "relativePath": "src/data/minion-gem-data.mjs",
          "lineStart": 21684,
          "lineEnd": 21684,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "src/data/gem-level-data.mjs",
          "lineStart": 25,
          "lineEnd": 25,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "src/combat/allies.mjs",
          "lineStart": 75,
          "lineEnd": 75,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "tests/minion-gem-catalog-integration.test.mjs",
          "lineStart": 300,
          "lineEnd": 301,
          "fields": "integration regression coverage"
        }
      ]
    }
  },
  {
    "id": "herald-of-purity",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Herald of Purity（HeraldOfPurity）：已映射项目技能、逐级等级数据和哨兵。运行时按保留和本作遭遇的合格击杀召唤/刷新哨兵；空间、多目标和击杀目标选择适配为单体遭遇，不代表完整 PoE 规则。 PoB 等级机制字段：herald_of_purity_physical_damage_+%_final、active_skill_minion_physical_damage_+%_final、active_skill_minion_life_+%_final、base_display_minion_actor_level、herald_of_light_summon_champion_on_kill。",
    "runtime": {
      "projectSkillId": "herald-of-purity",
      "projectSkillName": "纯净之捷",
      "levelDataId": "herald-of-purity",
      "minionGemDataId": "herald-of-purity",
      "minionSourceFamily": "herald-of-purity",
      "runtimeTrigger": "reservation-and-eligible-kill",
      "implementedMechanisms": [
        "保留状态",
        "合格击杀召唤/刷新哨兵"
      ],
      "evidence": [
        {
          "relativePath": "src/data/minion-gem-data.mjs",
          "lineStart": 22880,
          "lineEnd": 22880,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "src/data/gem-level-data.mjs",
          "lineStart": 26,
          "lineEnd": 26,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "src/combat/allies.mjs",
          "lineStart": 75,
          "lineEnd": 75,
          "fields": "project ID / data mapping"
        }
      ]
    }
  },
  {
    "id": "pob-war-banner",
    "status": "excluded",
    "classification": "not_passive_under_plan",
    "reason": "War Banner（WarBanner）：没有此 effectId 的项目技能运行时映射。按计划归类为非被动宝石；其主动放置/资源或时空回溯行为未实现，不能由目录或等级字段推断为已实现。 PoB 等级机制字段：war_banner_physical_damage_+%_final_with_melee_skills、accuracy_rating_+%、banner_area_of_effect_+%_final_per_resource、banner_buff_effect_+%_final_per_resource、base_can_gain_banner_resource。",
    "runtime": null
  },
  {
    "id": "pob-dread-banner",
    "status": "excluded",
    "classification": "not_passive_under_plan",
    "reason": "Dread Banner（DreadBanner）：没有此 effectId 的项目技能运行时映射。按计划归类为非被动宝石；其主动放置/资源或时空回溯行为未实现，不能由目录或等级字段推断为已实现。 PoB 等级机制字段：additional_block_%、recover_X_life_on_block、banner_area_of_effect_+%_final_per_resource、banner_buff_effect_+%_final_per_resource、base_can_gain_banner_resource。",
    "runtime": null
  },
  {
    "id": "pob-zealotry",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Zealotry（Zealotry）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-zealotry","levelDataId":"pob-zealotry","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-malevolence",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Malevolence（Malevolence）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-malevolence","levelDataId":"pob-malevolence","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-blood-and-sand",
    "status": "missing-mechanics",
    "classification": "true_continuous_reservation",
    "reason": "Blood and Sand（BloodAndSand）：没有此 effectId 的项目技能运行时映射。现有 7 个 AURAS 是独立项目自定义 ID 与固定效果，未按此 PoB 宝石 ID、源等级统计、开关、保留池、武器门槛及辅助连接接线；此条核心效果与等级缩放未由现有规则实现。 PoB 等级机制字段：base_cooldown_speed_+%、blood_sand_stance_melee_skills_area_damage_+%_final_in_blood_stance、blood_sand_stance_melee_skills_area_of_effect_+%_final_in_sand_stance、base_deal_no_damage、console_skill_dont_chase。",
    "runtime": null
  },
  {
    "id": "pob-precision",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Precision（Precision）现已接入独立持续技能石开关、PoB等级/品质适配效果、属性需求、魔力保留预算、预算暂停恢复与存档。范围与特殊标记等未建模机制仍由效果规则逐项列明。",
    "runtime": {"projectSkillId":"pob-precision","levelDataId":"pob-precision","runtimeTrigger":"persistent-toggle","implementedMechanisms":["逐级 PoB 效果","属性门槛","魔力保留与预算恢复","经验与存档"],"evidence":[{"relativePath":"src/skills/auras.mjs","lineStart":23,"lineEnd":130,"fields":"persistent skill state, reservation and stat application"},{"relativePath":"src/core/engine.mjs","lineStart":307,"lineEnd":2177,"fields":"new-game state, player action, combat and save validation"},{"relativePath":"tests/pob-persistent-aura-runtime.test.mjs","lineStart":1,"lineEnd":240,"fields":"source, lifecycle and combat integration tests"}]}
  },
  {
    "id": "pob-flesh-and-stone",
    "status": "missing-mechanics",
    "classification": "true_continuous_reservation",
    "reason": "Flesh and Stone（FleshAndStone）：没有此 effectId 的项目技能运行时映射。现有 7 个 AURAS 是独立项目自定义 ID 与固定效果，未按此 PoB 宝石 ID、源等级统计、开关、保留池、武器门槛及辅助连接接线；此条核心效果与等级缩放未由现有规则实现。 PoB 等级机制字段：base_cooldown_speed_+%、flesh_stone_sand_stance_damage_taken_+%_final_from_distance_from_enemy_hits、flesh_stone_blood_stance_enemies_physical_damage_taken_when_hit_+%_final_from_player_distance。",
    "runtime": null
  },
  {
    "id": "pob-pride",
    "status": "missing-mechanics",
    "classification": "true_continuous_reservation",
    "reason": "Pride（Pride）：没有此 effectId 的项目技能运行时映射。现有 7 个 AURAS 是独立项目自定义 ID 与固定效果，未按此 PoB 宝石 ID、源等级统计、开关、保留池、武器门槛及辅助连接接线；此条核心效果与等级缩放未由现有规则实现。 PoB 等级机制字段：physical_damage_aura_nearby_enemies_physical_damage_taken_+%、physical_damage_aura_nearby_enemies_physical_damage_taken_+%_max、active_skill_base_radius_+、base_deal_no_damage。",
    "runtime": null
  },
  {
    "id": "pob-stormblast-mine",
    "status": "missing-mechanics",
    "classification": "active_reserve_mine_hybrid",
    "reason": "Stormblast Mine（StormblastMine）：没有此 effectId 的项目技能运行时映射。项目尚无 PoE 地雷实体、逐枚保留预算、投掷/部署/引爆链、地雷时长或地雷专属敌方光环结算；导入目录/等级数据不代表效果已实现。 PoB 等级机制字段：spell_minimum_base_lightning_damage、spell_maximum_base_lightning_damage、active_skill_base_radius_+、base_skill_is_mined、base_skill_show_average_damage_instead_of_dps、is_remote_mine、is_area_damage、quality_display_stormblast_mine_is_gem。",
    "runtime": null
  },
  {
    "id": "summon-skitterbots",
    "status": "implemented",
    "classification": "true_continuous_reservation",
    "reason": "Summon Skitterbots（SummonSkitterbots）：已映射项目技能、逐级等级数据和两只机兽。运行时按保留维持机兽并适配冰缓/感电；机兽触发陷阱/地雷的空间交互由单体战斗模型简化。 PoB 等级机制字段：shock_effect_+%、chill_effect_+%、minion_movement_speed_+%、display_skitterbot_shocking_aura、display_skitterbot_chilling_aura、infinite_minion_duration。",
    "runtime": {
      "projectSkillId": "summon-skitterbots",
      "projectSkillName": "召唤探测机兽",
      "levelDataId": "summon-skitterbots",
      "minionGemDataId": "summon-skitterbots",
      "minionSourceFamily": "summon-skitterbots",
      "runtimeTrigger": "reservation",
      "implementedMechanisms": [
        "保留状态",
        "自动维持冰霜/闪电机兽",
        "冰缓与感电适配"
      ],
      "evidence": [
        {
          "relativePath": "src/skills/skill-data.mjs",
          "lineStart": 144,
          "lineEnd": 144,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "src/data/minion-gem-data.mjs",
          "lineStart": 50059,
          "lineEnd": 50059,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "src/data/gem-level-data.mjs",
          "lineStart": 52,
          "lineEnd": 52,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "src/combat/allies.mjs",
          "lineStart": 77,
          "lineEnd": 77,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "src/skills/minion-family-rules.mjs",
          "lineStart": 432,
          "lineEnd": 432,
          "fields": "project ID / data mapping"
        },
        {
          "relativePath": "tests/minion-gem-catalog-integration.test.mjs",
          "lineStart": 309,
          "lineEnd": 310,
          "fields": "integration regression coverage"
        }
      ]
    }
  },
  {
    "id": "pob-spellslinger",
    "status": "missing-mechanics",
    "classification": "automation",
    "reason": "Spellslinger（Spellslinger）：没有此 effectId 的项目技能运行时映射。项目没有相应支持资格过滤、linked-gem 保留/费用联动、wand attack/瞬发法术/战吼自动触发调度及 PoB 冷却语义。 PoB 等级机制字段：spellslinger_mana_reservation。",
    "runtime": null
  },
  {
    "id": "pob-petrified-blood",
    "status": "missing-mechanics",
    "classification": "true_continuous_reservation",
    "reason": "Petrified Blood（PetrifiedBlood）：没有此 effectId 的项目技能运行时映射。现有 7 个 AURAS 是独立项目自定义 ID 与固定效果，未按此 PoB 宝石 ID、源等级统计、开关、保留池、武器门槛及辅助连接接线；此条核心效果与等级缩放未由现有规则实现。 PoB 等级机制字段：petrified_blood_%_prevented_life_loss_to_lose_over_time、cannot_recover_above_low_life_except_flasks。",
    "runtime": null
  },
  {
    "id": "pob-defiance-banner",
    "status": "excluded",
    "classification": "not_passive_under_plan",
    "reason": "Defiance Banner（DefianceBanner）：没有此 effectId 的项目技能运行时映射。按计划归类为非被动宝石；其主动放置/资源或时空回溯行为未实现，不能由目录或等级字段推断为已实现。 PoB 等级机制字段：base_movement_velocity_+%、base_spell_suppression_chance_%、damage_taken_+_from_suppressed_hits、banner_area_of_effect_+%_final_per_resource、banner_buff_effect_+%_final_per_resource、base_can_gain_banner_resource。",
    "runtime": null
  },
  {
    "id": "pob-temporal-rift",
    "status": "excluded",
    "classification": "not_passive_under_plan",
    "reason": "Temporal Rift（TemporalRift）：没有此 effectId 的项目技能运行时映射。按计划归类为非被动宝石；其主动放置/资源或时空回溯行为未实现，不能由目录或等级字段推断为已实现。 PoB 等级机制字段：base_cooldown_speed_+%、base_deal_no_damage、console_skill_dont_chase、spell_cast_time_cannot_be_modified、unaffected_by_temporal_chains。",
    "runtime": null
  },
  {
    "id": "pob-automation",
    "status": "missing-mechanics",
    "classification": "automation",
    "reason": "Automation（Automation）：没有此 effectId 的项目技能运行时映射。项目没有相应支持资格过滤、linked-gem 保留/费用联动、wand attack/瞬发法术/战吼自动触发调度及 PoB 冷却语义。 PoB 等级机制字段：automation_behaviour。",
    "runtime": null
  },
  {
    "id": "pob-autoexertion",
    "status": "missing-mechanics",
    "classification": "automation",
    "reason": "Autoexertion（Autoexertion）：没有此 effectId 的项目技能运行时映射。项目没有相应支持资格过滤、linked-gem 保留/费用联动、wand attack/瞬发法术/战吼自动触发调度及 PoB 冷却语义。 PoB 等级机制字段：call_to_arms_behaviour。",
    "runtime": null
  }
].map(row => Object.freeze(row)));

const RULE_BACKED_PERSISTENT_IDS = new Set([
  'pob-icicle-mine', 'pob-icicle-mine-alt-x', 'pob-icicle-mine-alt-y',
  'pob-arctic-armour', 'pob-pyroclast-mine',
  'pob-pyroclast-mine-alt-x',
  'pob-blood-and-sand', 'pob-flesh-and-stone', 'pob-pride',
  'pob-stormblast-mine', 'pob-spellslinger', 'pob-petrified-blood',
  'pob-automation', 'pob-autoexertion',
]);

export const POB_PERSISTENT_RUNTIME_STATUS = Object.freeze(
  POB_PERSISTENT_RUNTIME_STATUS_BASE.map(row => {
    if (!RULE_BACKED_PERSISTENT_IDS.has(row.id)) return row;
    const gem = POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === row.id);
    if (gem?.mine) {
      return Object.freeze({
        ...row,
        status:'implemented',
        reason:gem.description,
        runtime:{
          projectSkillId:row.id, levelDataId:row.id, runtimeTrigger:'persistent-toggle',
          implementedMechanisms:['逐级 PoB 地雷伤害与品质', '按已部署数量保留资源', '投掷后按源时序引爆', gem.description],
          evidence:[
            {relativePath:'src/skills/auras.mjs', fields:'armed mine reservation and enemy aura'},
            {relativePath:'src/core/engine.mjs', fields:'placement, detonation sequence, separate hits and source validation'},
            {relativePath:'tests/pob-mine-runtime.test.mjs', fields:'level 1 and 20, quality, enemy effects, offline and save'},
          ],
        },
      });
    }
    return Object.freeze({
      ...row,
      status: 'implemented',
      reason: row.id + ' 已通过源等级持续规则接入统一宝石实例、保留预算和启停运行时；当前单遭遇模型无法表达的源机制继续由效果规则逐条列明。',
      runtime: {
        projectSkillId: row.id,
        levelDataId: row.id,
        runtimeTrigger: 'persistent-toggle',
        implementedMechanisms: ['PoB 源等级效果规则', '宝石实例启停与保留预算', '属性与装备门槛'],
        evidence: [
          {relativePath: 'src/skills/pob-persistent-effect-rules.mjs', fields: 'source-backed persistent effect rules'},
          {relativePath: 'src/skills/auras.mjs', fields: 'persistent source, reservation, toggle and stat application'},
          {relativePath: 'tests/pob-persistent-effect-adapters-runtime.test.mjs', fields: 'persistent adapter source and lifecycle assertions'},
        ],
      },
    });
  }),
);
const statusById = new Map(POB_PERSISTENT_RUNTIME_STATUS.map(row => [row.id, row]));
const minionGemById = new Map(MINION_GEM_DATA.map(gem => [gem.id, gem]));

export const POB_PERSISTENT_ADAPTERS = Object.freeze(POB_ACTIVE_GEMS
  .filter(gem => gem.category === 'persistent')
  .map(gem => {
    const status = statusById.get(gem.id);
    const levelData = GEM_LEVEL_DATA[gem.id] ?? null;
    const minionGem = minionGemById.get(gem.id) ?? null;
    return Object.freeze({
      id: gem.id,
      name: gem.name,
      effectId: gem.effectId,
      metadataId: gem.metadataId,
      source: gem.source,
      category: gem.category,
      classification: status?.classification ?? null,
      status: status?.status ?? 'unclassified',
      reason: status?.reason ?? '审计注册表缺少此目录 ID 的逐条运行判定。',
      levelDataId: levelData ? gem.id : null,
      levelData,
      reservationByLevel: levelData?.levelRows?.map(level => Object.freeze({
        level: level.level,
        manaPercent: level.manaReservationPercent,
        lifePercent: level.lifeReservationPercent,
      manaFlat: level.manaReservationFlat ?? null,
      lifeFlat: level.lifeReservationFlat ?? null,
      })) ?? [],
      runtime: status?.runtime ?? null,
      minionGemId: minionGem?.id ?? null,
      minionSourceFamily: minionGem?.sourceFamily ?? null,
    });
  }));

export const POB_PERSISTENT_ADAPTER_BY_ID = Object.freeze(
  Object.fromEntries(POB_PERSISTENT_ADAPTERS.map(adapter => [adapter.id, adapter])),
);
