# PoB 持续技能石运行时审计

> 历史审计，记录新版源目录早期的 43 条持续记录。旗帜、地雷与触发此后
> 已继续实装，自动化/自动威吓与其他 3.20+ 内容已封获取；下文 19/43、
> 缺少机制和按计划排除数量不是当前状态。现行决策见
> [边界总账](../docs/边界.md)，下文 `work/` JSON 为当时本地生成证据。

本审计核对当前目录中的全部 43 条 persistent 记录，并逐条对照本地 PoB Gems.lua 与 Skills/*.lua 的技能类型、等级行、保留/消耗、冷却、持续时间和核心统计。逐项机器可读数据、来源行号及项目运行时证据见 [完整审计 JSON](../work/pob-persistent-gem-runtime-audit.json)。

| 源行为分类 | 数量 | 判定 |
| --- | ---: | --- |
| 持续/保留效果 | 29 | 持续增益、光环、捷、姿态或保留型 buff；Tempest Shield 与 Mana-Infused Staff 的格挡触发属于持续 buff 的次级效果 |
| 主动保留地雷混合 | 7 | Icicle Mine（含两种异变）、Smoke Mine、Pyroclast Mine（含异变）及 Stormblast Mine；主动投掷/引爆与每枚地雷的平坦保留并存 |
| 自动化 | 3 | Spellslinger、Automation、Autoexertion；需要支持技能与触发条件 |
| 按计划不算被动 | 4 | War Banner、Dread Banner、Defiance Banner 是放置/资源驱动的主动旗帜；Temporal Rift 虽保留魔力，但核心回溯需要再次主动施放 |

19/43 条具有可追踪的项目技能运行时映射：Herald of Agony、Herald of Purity、Summon Skitterbots，以及迅捷、元素净化、活力、纪律、优雅、坚定、愤怒、憎恨、雷霆、清晰、三种元素净化、精准、恶意和热情。16 颗新增光环/持续宝石使用独立启停状态、PoB 等级和品质、属性要求、魔力保留、预算暂停恢复、经验和存档；已接入效果进入角色属性和实际战斗。

剩余 24 条由 **20 条缺少必要运行机制**与**4 条按计划排除**组成，状态分布与运行注册表一致。16 颗已接入宝石仍把免疫、伤害转换以外的模型缺口、效果持续时间、法术限定元素伤害、条件奉献地面、光环范围和范围型品质效果逐项列出；另外的保留、支持触发、地雷部署/引爆、旗帜资源/持续区域及回溯缺口也在 JSON 逐项说明。固定魔力保留、百分比保留分别按 PoB 行读取；源数据未声明的字段继续标记为缺失，不推断为零。

审计包含 43 条唯一 catalog ID、effectId 与 metadataId 的计数校验、本地 PoB 来源哈希和逐项行号引用；`node tools/refresh-pob-persistent-runtime-audit.mjs --check` 可核对运行注册表和旧审计字段是否同步并检查项目文件哈希。运行状态与规则测试见 `pob-persistent-adapters.test.mjs`、`pob-persistent-effect-rules.test.mjs` 和 `pob-persistent-aura-runtime.test.mjs`。
