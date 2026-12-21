# PoB 持续技能石运行时审计

本审计核对当前目录中的全部 43 条 persistent 记录，并逐条对照本地 PoB Gems.lua 与 Skills/*.lua 的技能类型、等级行、保留/消耗、冷却、持续时间和核心统计。逐项机器可读数据、来源行号及项目运行时证据见 [完整审计 JSON](../work/pob-persistent-gem-runtime-audit.json)。

| 源行为分类 | 数量 | 判定 |
| --- | ---: | --- |
| 持续/保留效果 | 29 | 持续增益、光环、捷、姿态或保留型 buff；Tempest Shield 与 Mana-Infused Staff 的格挡触发属于持续 buff 的次级效果 |
| 主动保留地雷混合 | 7 | Icicle Mine（含两种异变）、Smoke Mine、Pyroclast Mine（含异变）及 Stormblast Mine；主动投掷/引爆与每枚地雷的平坦保留并存 |
| 自动化 | 3 | Spellslinger、Automation、Autoexertion；需要支持技能与触发条件 |
| 按计划不算被动 | 4 | War Banner、Dread Banner、Defiance Banner 是放置/资源驱动的主动旗帜；Temporal Rift 虽保留魔力，但核心回溯需要再次主动施放 |

只有 3/43 条具有可追踪的项目技能运行时映射：Herald of Agony、Herald of Purity 和 Summon Skitterbots。苦痛之捷的项目运行时以毒性事件、层数衰减和保留状态维持爬行者；纯净之捷按项目遭遇中的合格击杀触发哨兵；探测机兽按保留维持两只机兽并适配冰缓/感电。它们使用本作单体战斗与召唤物模型，JSON 对事件时序、目标/空间差异等适配边界另有记录。

其余 40 条没有对应的项目技能运行时映射。现有 7 个自定义光环使用独立项目 ID 和固定规则，不构成 PoB 宝石映射；导入目录、等级行或统计字段也不代表战斗效果已经实现。缺少的保留、支持触发、地雷部署/引爆、旗帜资源/持续区域及回溯机制均在 JSON 逐项说明。源数据未给出的费用/保留/持续字段按缺失记录，不推断为零。

审计包含 43 条唯一 catalog ID、effectId 与 metadataId 的计数校验，以及本地 PoB 来源哈希和逐项行号引用。本次仅新增审计 JSON 与本摘要，未改运行时代码。
