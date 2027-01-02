# 当前交付与验证（2027-01-02）

## 代码复用整理（本轮）

本轮按「不动功能」做内部重构，保留工作区原有的战斗动画与手持卸石修复；
没有调整玩法、数值、随机数顺序、存读格式或界面交互。
用户追加授权提交、推送和打包，现已生成并验收 `dist/Ember-Chroncle.html`；
源码、说明及新增测试统一交付，构建产物按仓库规范留在本地 `dist/`，不入库。

- 把装备词缀、隐匿、普通/星团/传奇珠宝中行为相同的加权抽取收敛到
  `core/util.mjs` 的 `weightedPick`，元组入口保留 `item-common.mjs` 包装。
  保留一次 RNG、先抽随机数再求权重和、严格小于零命中与末项兜底；
  地图的求值顺序、腐化的兜底行为不同，保留各自实现。
- 九处 PoB 伤害效能公式共用 `skills/gem-source.mjs`，各入口继续负责
  原有的等级选择、默认值、钳制与取整；不改变浮点计算结合顺序。
- 主动技能来源、战斗、时钟和伤害模块共用一份 `damageGemById` 索引，
  删去三处重复建表；召唤物规则复用已有 `deepFreeze`，删去本地副本。
- 持续技能通过 `persistentGemDefinition` 查询规则源的私有索引，
  删除两处重复建表，其中一处原先在每次运行时重建；35 个冻结定义保持原引用。
- 镜像、野兽分裂、商人配方复制装备共用 `clearItemSocketReferences`，
  只清副本对实物宝石/深渊珠宝的引用，保留原有编号分配与清位置时点。
- 两处腐化转盘共用展示模块；工艺台复用通货名称查询，
  宝石仓库与孔板共用标题生成，无新增界面样式或控件。
- 悬停定位、召唤进度、剧情节点边界复用 `clamp`；宝石文字和药剂充能
  复用 `round3`，保留负零显示处理、原有精度与结算顺序。

本轮最终验证如下，组别可能重叠，不相加作为全项目测试数。

| 范围 | 结果 |
| --- | --- |
| 装备生成、词缀、珠宝、隐匿、地图及三种复制入口 | 709 组真实路径与改前逐字一致，含 RNG 次数、种子与实体序号 |
| 腐化、工艺台、技能仓库与孔板输出 | 1218 次字符串对照一致 |
| 物品关联 14 文件 | 改前/改后均 162 项：157 通过、5 失败、0 跳过 |
| 技能关联 15 文件 | 改前/改后均 733 项：709 通过、24 失败、0 跳过；失败名称及断言完全一致 |
| 界面关联 7 文件 | 改前/改后均 60 项：58 通过、2 失败、0 跳过 |
| 第二轮持续技能、界面、药剂与当前存读 24 文件 | 改前/改后均 165 项：153 通过、12 失败、0 跳过；失败名称及断言完全一致 |
| 第二轮界面定位、召唤、剧情和宝石显示 | 22,080 组改前/改后直接对照一致 |
| 当前存读、手持宝石、战斗动作与舞台动画 4 文件 | 41/41 通过，无跳过 |
| `npm run check` | 778 模块语法及全部登记数据检查通过 |
| 独立代码复审、`git diff --check` | 无阻断项，差异格式检查通过 |
| `npm run build:single` | 单文件生成成功，73,563,740 字节（约 70.2 MiB） |
| 打包产物离线浏览器验收 | 隔离新角色创建、9 个主导航页面、存档导出导入、刷新及关闭后重开读档通过；角色/技能石/装备一致，无页面异常、保存错误或外部请求 |

技能基线使用 Node `registerHooks` 仅加载本次 14 个相关模块的 HEAD 源码，
其他工作区修复照常保留；没有替换生产文件或修改测试断言。
可复跑的本地证据在 `output/refactor-items-before/compare-paths.mjs`、
`output/refactor-skills-before/run.mjs` 及同目录前后日志；它们是本地验证产物，不入库。
第二轮先保存第一轮完成后的 8 个模块源码到 `output/refactor-round2/sources.json`，
再用同样的加载钩子作前后对照，不回退第一轮或工作区已有修复。
复跑入口为 `output/refactor-round2/run.mjs` 与 `compare-ui.mjs`，
断言对照见同目录 `comparison.json`，工程检查见 `check.log`。

本轮没有扩大到旧失败清账，以下均已在改前复现，不能据此认定都是真实规则 bug：

| 测试文件 | 既有未通过项 |
| --- | --- |
| `affixes.test.mjs`（4） | 属性后缀未达到 DPS 提升断言；工艺后词缀被校验拒绝；非法后缀未按断言抛错；在线/离线敌人多出 `corpseCount:0` 导致深比较差异 |
| `currency.test.mjs`（1） | 宝石品质实际 0、预期 20 |
| `gem-card-display.test.mjs`（1） | 将军战吼卡片仍含英文词 |
| `pob-corruption.test.mjs`（1） | 已结算计数实际 343、预期 341 |
| `gem-display-audit.test.mjs`（2） | 技能总数实际 429、旧断言 526；弹幕辅助额外投射物实际 3、预期 4 |
| `minion-family-rules.test.mjs`（1） | 魔像品质增益实际 1、预期 1.2 |
| `pob-gem-runtime-profile.test.mjs`（1） | 运行时目录实际 530、预期 528 |
| `pob-gem-source-runtime.test.mjs`（2） | 辅助目录实际 221、预期 210；召唤伤害辅助对瓦尔赦罪的资格判断与断言不同 |
| `pob-persistent-effect-rules.test.mjs`（1） | 品质未分类字段包含 `tempestShockChance`，断言预期为空 |
| `aura-stance-herald-a.test.mjs`（1） | 永恒祝福召唤/捷用例未取得预期的运行状态，读取 `pauseReason` 失败 |
| `pob-persistent-lifecycle.test.mjs`（1） | 用例尝试装备已封存的 3.20+ 辅助，操作被当前规则拒绝 |
| `pob-persistent-effect-adapters-runtime.test.mjs`（6） | 光环目录实际 18、预期 19；映射效果 0.15/0.2 差异；已封存技能的伤害断言；血沙姿态缺少 `castCount`；血姿态断言预期为 NaN；石化之血在线/离线敌人 `corpseCount` 字段差异 |
| `unique-approved-batch-20261227.test.mjs`（2） | 血肉工匠与围城两例均未取得用例需要的僵尸 |
| `pob-active-damage.test.mjs`（15） | 元素打击基础值；正义之火来源字段；烈焰之墙来源字段；武器附加转化；武器时序；连锁倍率；多段数量；充能伤害；引导释放；脉冲时序；持续伤害层数；灼热射线/灾厄/收割倍率；瓦尔分段事件；条件触发次数；等级品质切换效果 |

没有运行全量 `npm test`，不宣称全项目测试全通过；本轮未发现新增行为差异。

## 战斗动画与白袍卸石修复

- 伤害结算不再冒充角色出手：玩家与怪物发布真实动作事件，舞台按事件去重。
  DoT、多段延迟、烙印和召唤独立伤害保留飘字；miss/格挡等零伤害真实动作仍播放。
  召唤物另用 `lastAttackAt`，不再用也会在受击时更新的 `lastHitAt` 或计时器猜动作。
- 动画随舞台管理，暂停与恢复保留进度，切页取消旧动画；投射物几何测量集中读取，
  空召唤队伍免布局读取。保留飘字三模式、颜色、1.66 秒及既有数量上限。
- 白袍＋秘术增强＋瓦尔枯萎的手持卸石曾直接清孔、绕过引擎事务，遗留主动阶段与 DoT 来源。
  提交前恢复源孔，统一走完整装卸与孔间交换，失败可撤回；存档校验保持严格，无旧档兼容。
- 已完成定向回归 56/56（包含召唤舞台出手/受击分离与去重）；
  `npm run check` 的 777 模块语法与全部登记数据检查通过，`git diff --check` 通过。
- Edge 实际点击验证：卸回仓库、重新镶嵌、主动辅助互换、运行中持石后卸回仓库、保存重载均正常；
  暂停时活动动画为 0，隐藏数字时仍有真实出手，未出现 pageerror/未保存警告。
  真实浏览器舞台 60 次纯 DoT：60 个飘字，角色/挥击/轨迹/contact 动画均为 0。
  技能客户端已运行并检查文本与截图，另补完整战斗页截图检查（客户端默认仅截背景 canvas）。
- 关联 `ally-combat` 与 `minion*` 共 248 项，HEAD 与当前均为 207 通过、38 失败、3 跳过，
  失败列表完全一致；`arcane-surge-cpu` 首项 1.14 与实得 1.21 的差异也已在 HEAD 复现。
  本轮不据这些旧失败修改伤害算法，不宣称全项目全绿。
- 本节修复与上面的代码复用整理合并交付；单文件产物已重新生成并完成离线验收，见上节。

## 上轮交付记录（2027-01-01）

当前规则以 [边界总账](docs/边界.md) 为准，项目与开发入口见 [README](README.md)。
以下是本次源码交付的最终记录；后文按日期保留的过程、旧计数和旧计划属于历史，
不能作为现版本规则或仍待执行的交接指令。README 不写玩法。

## 本次收口

- 修复 Edge 单文件多主动技能的持续高 CPU：构建目标 ES2020 保留原生对象展开；
  宝石上下文只覆盖实际消费键并在 finally 恢复；只有实际消费者依赖的条件变化才使属性缓存失效。
- 当前版本存读采用解析、共享库存注入、单次恢复，共用主动动作、计时器、持续效果和来源校验。
  修复瓦尔无魂普通版、有效等级品质快照、碎骨创伤、火葬延迟段及复制角色的持续伤害来源编号。
  保存前拒绝非法状态，失败保留原记录；不保留旧天赋退款、旧战吼或跨角色宝石猜测迁移。
- 装备需求上下文按穿戴集合复用，轻量悬停预检不再执行完整换装；数值预览隔离真实战斗状态。
  纯仓库存取和格内移动不重算属性。陷阱击杀分支误用地雷局部变量的异常已修复。
- 拾取、换装与仓库存取定向修补 DOM，保留未变化节点和悬停；三处纸娃娃共用孔板，
  按装备格宽高等比缩放，小屏缩更多。生存报告和木桩测试移入角色页。
- 怪物名称卡显示词缀与加成；现有 **14 核心词缀、16 变体** 按 3.19 核对，
  不是完整 Archnemesis 池。缺证与未结算项逐条标注，见[审计](plan/怪物词缀319审计.md)。
- 瓦尔闪电打击球体首发恢复命中领队，其余投射物清群；缺省伤害端点按 PoB
  `level[index] or 1` 解析，包含插值分支，不修改原始等级数据。

## 最终验证及限制

以下组别有重叠，不相加作为全项目通过总数。

| 范围 | 结果 |
| --- | --- |
| 当前存读、共享库存与瓦尔来源等定向回归 | 86/86 |
| 树版本、过滤器、战吼与主动效果扩展组 | 66/66 |
| 装备预览、需求与隔离定向组 | 37/37 |
| 怪物、界面与多主动集成组 | 52/52 |
| 瓦尔命中端点及关联组 | 60/60 |
| `pob-timed-effects.test.mjs` | 8/8；只修两处过期断言 |
| 帮助文案、角色面板及树版本定向组 | 11/11 |
| `npm run check` | 774 模块语法及登记的数据检查全部通过 |
| 地图与怪物词缀显式导入检查 | 157 条地图词缀、14 核心/16 变体一致；检查允许 Git 的 CRLF 换行 |
| 已修改说明文档的本地链接、`git diff --check` | 25 份文档的 102 个链接有效，差异格式检查通过 |
| 主动技能真实施放后保存读取 | 累计 192/192；完整轮 190 项通过，另两项盾技修正合法武器夹具后补测，未完整重跑 |
| Edge 单文件新角色及多主动自动保存、重载选角 | 通过，无 pageerror 或存档错误 |
| Edge 1440/390 界面 | 孔圆形且不越格，宝石拿放、怪物悬停与局部刷新通过；无横向溢出 |

192 项主动冒烟不是全部 429 颗可获取宝石的验收。先前广测为 390/406，
当时 16 项为已复现的既存失败，未在最后小修后重跑全组；
`journey.test.mjs` 另有 7 项既存失败，本轮未扩清。
不据定向回归声称全项目测试全绿。

独立 Edge、相同多主动场景的约 16 秒采样：脚本耗时从 10.99 秒降为 0.957 秒，
最终总任务耗时 3.132 秒、帧间隔 p95 为 16.8 毫秒（基线 199.9 毫秒）。
去掉 CDP Profiler 的 15.004 秒复验共 868 帧，p95 为 16.8 毫秒、最长 133.3 毫秒，
仍有 5 个 119–144 毫秒长任务；遭遇与条件冷重算仍可继续优化。
这些是本机采样，不是所有设备的性能保证；规则同时有修正，不用击杀数比较平衡。

装备计数工具 `node tools/profile-equipment-actions.mjs` 的冷态、面板暖态、需求全暖态采样：
轻量 `previewSwap` 属性计算次数为 7/7/0，换装 22/15/8、卸下 13/6/6；
纯仓库存取和格内移动均为 0。完整数值 `previewEquipment` 保留 30 次计算以保证换装收尾语义。

## 工作夹与文档整理

用户已授权清理后提交推送。保留 `dist/` 现有正式产物、依赖、数据导入输入与决策历史；
本轮验证 HTML 不覆盖正式产物。已核出 2862 个可清理文件，合计约 1989.89 MiB，
主要为实验包、剖析、测试日志、截图和旧比较快照。批量删除与缩小到明确单个
`.playwright-mcp/` 临时目录的删除均被自动审批以 `blocked by policy` 拒绝，
没有实际删除，不换工具绕过。该清理项仍未完成，文件原位保留。
本页已保留验证结论，历史记录中的 `output/`、`work/` 路径不作为现行维护入口。

必须保留的本地输入包括 `PathOfBuilding-dev/`、`output/PathOfBuilding-2.21.1/`、
RePoE 3.19 的 mods/translations 原始 JSON，以及 `work/` 的宝石基线、覆盖矩阵、
主动/持续审计和锁定来源副本。这些不属于可直接整删的临时日志。
README、通货说明、现行计划和历史文档索引已校准；重复历史口径明确标记为历史，
拍板记录不删除。源码帮助已删除旧保底稀有、固定技能成长、满包自动卖等失效说明。
树版本指纹模块改名为 `src/core/tree-version.mjs`，不再沿用已删除的迁移模块名。

## 历史流水

Original prompt: 固定开局职业与升华；按传统职业划分武器；重做共享天赋树，各职业起点不同，最多102点，加入独特玩法；增加5主技能和15辅助并绑定武器；新角色仅一把最低级武器和一瓶红药。

## Confirmed rules
- 7 existing classes and 21 ascendancies; both choices permanent.
- Approved weapon permissions: warrior axe/mace/sword; ranger bow/dagger/claw; witch wand/staff/dagger; duelist sword/axe/bow; templar sceptre/mace/staff; shadow dagger/claw/wand; scion all.
- Shared connected tree, separate class roots, 3 initial points + 99 level points. One regret per point; no disconnected refunds. Whole-tree reset pays the full cost. No ascendancy refund.
- 19 main skills and 21 supports in total; level-based unlocks remain; retain two support slots and independent XP. Weapon changes fall back to a compatible level-1 skill, incompatible supports detach without losing XP.
- One normal level-1 class weapon, one life flask (existing 30-charge system), empty inventory/other slots, zero gold/currency. Keep enemy/XP/drop parameters unchanged.
- New save format only; no migration compatibility.

## Implementation plan / bounded replacement plan
1. Protect existing unaffected behavior with baseline tests (63/63 passed).
2. Replace class/weapon, skill, and tree definitions with focused data modules; remove obsolete tree generation and save migrations.
3. Integrate immutable identity, sparse equipment, compatible skills/supports, paid refunds, and actual combat mechanics in the existing engine.
4. Add pre-game selection and confirmations; show weapon requirements, tree mechanisms, and exact refund costs using existing UI patterns.
5. Replace obsolete starter/migration fixtures with explicit test fixtures; add requirement and mechanism regression coverage.
6. Run syntax/static checks and all tests, then real browser flows/screenshots at desktop/mobile widths. Leave no dependencies.

## Baseline and environment
- npm test: 63 passed before edits.
- Native subagent attempts are blocked by provider task authentication/model routing errors. Leader will execute and verify all four lanes directly.
- CodeGraph is not initialized; use focused local reads. This directory has no Git metadata.
- Modern Web Guidance retrieved dialog/accessibility; use native dialog and meaningful keyboard controls.
- Official PoE overview https://www.pathofexile.com/game confirms seven shared-tree start positions and keystones that alter mechanics. This game's approved class weapon restrictions are custom rules.

## Status
Implementation in progress. Browser and new mechanics checks pending.

## Integration checks
- 87 rule tests and syntax passed on resumption. Native subagent retry remains blocked by provider task authentication.
- Fixing equipment preview to use a cloned real equip action, including skill fallback/support detach. Mobile selection now scrolls to class details.
- Old browser/balance records describe schema 4 and are historical, not evidence for schema 5.

- Fixed inherited integration omission: missing currencyLedger/craftOptions UI functions caused workshop render errors; restored catalog/search, grouped craft actions and direct flask/account actions. Added browser coverage for real orb/fee deductions.
- Benchmark fixtures now respect weapon/class/skill requirements. Fixed CLI direct-entry detection for Windows workspace paths containing spaces. Legal class/skill gates, map loop and XP comparison gates pass.

## Completed
- 88/88 rule tests pass; npm run check covers all runtime/new data modules and balance scripts.
- Isolated Chrome browser script work/build-ui.mjs passes 9 grouped checks, all seven creation flows and 40 viewport/view combinations, zero console/runtime errors.
- Legal class/skill benchmark gates, 18 map runs, three 72-hour map chains and 192 XP comparisons all pass. Seven 10-minute untouched starts and seven 60-minute managed starts have no deaths and valid saves.
- develop-web-game client run with bundled Playwright/installed Chrome; actual shadow poison combat state/screenshot inspected. Creation/tree/skills/classes/workshop/combat screenshots inspected. Visual verdict 95/100.
- README/CURRENCIES/BALANCE and machine reports updated for schema 5. Previous verification/browser reports retained in work/schema4-*.json as historical. No remaining implementation TODO; non-exhaustive long-term balance is documented. No commit/deployment requested; directory has no Git metadata.

## Equipment / roster follow-up
- Requested: right-ring equip + unequip; wearable drops /5; startup existing/new character selection; affix-only hover.
- Implemented ring target slots without mutating ring bases, atomic full-bag protection, weaponless pause/save support, independent roster storage importing the current schema5 snapshot, hover/focus previews with native popover and no-dependency fallback.
- Initial browser screenshot inspected, visual verdict94. 96/97 tests initially passed; adjusted the historical XP test whose single-boss loot assertion relied on guaranteed drops. Browser interaction coverage pending.

## Equipment / roster follow-up completed
- 97/97 Node tests pass; all runtime modules pass npm run check. Exact 1/5 probability / cap checks plus 8,000 actual normal/boss kills verify drops; XP rounding test updated for probabilistic boss gear.
- Browser: 9 existing grouped checks plus 11 new grouped checks pass, zero console/runtime errors; widths320/390/772/1024/1440. Includes both ring targets and comparison, all unequip controls, full-bag rejection, empty-hand skill/save/combat, current single-save import, two independent characters, reload selection, per-character offline settlement, import/reset isolation and affix hover on all surfaces.
- Native interest/popover and manual fallback verified; mouse can enter preview, focus opens it, Escape closes it, no preview actions/full item details. Actual develop-web-game combat client rerun and screenshot/state inspected. Visual verdict95.
- Legal class/skill balance gates rerun and pass. README/BALANCE and root verification/browser records updated. Older class-build records retained in work/class-build-*.json; long-term map/XP/30/90-day simulations are explicitly historical for the previous equipment frequency.
- Key implementation choices: preserve canonical ring bases and choose physical target slot separately; pause on weapon unequip; independent roster snapshots preserve schema5 legacy save; shared affix rendering without dependencies. No remaining implementation TODO.

## Equipment detail follow-up
- User requested equipment names for icon-only hover previews and complete equipment comparisons.
- Icon triggers (equipped mini-slots and recent loot) now render escaped, rarity-colored names above affixes; item cards with visible names retain compact affix previews.
- Replaced fixed 3-row comparison with 16 effective combat stats, before/after/delta columns, explicit percentage-point differences and benefit colors that invert for shorter skill intervals. Shared formatting preserves up to3 decimals; real cloned equip action remains the source of truth.
- Dedicated browser checks pass for exact before/after/delta of every row, both ring slots and weapon skill/support fallback, actual equipped stats, icon names, mouse/focus/Escape and 320/390/772/1024/1440px layouts.97 rule tests and full syntax check pass; screenshots inspected with visual score95. No new dependencies.
- Final reruns: existing9-group browser suite and equipment/roster11-group suite both pass without console/runtime errors; detailed3-group suite also passes. Verification/browser JSON refreshed for this UI change.

## Eight-minute offline loot follow-up
- Confirmed localhost:5173 serves exactly this workspace's index.html, app.mjs and engine.mjs by SHA-256; no other project was used for edits.
- Reproduced near-full bags with a legal fast-farming cyclone/haste duelist:20 seeds,8min,empty bag,no auto salvage; previous mean70.05 items (47–80). Offline and online frame-by-frame states are identical; there is no separate offline multiplier.
- Reduced shared wearable drop frequency by another factor5: ordinary1.36%,boss4%,ordinary quantity cap3.2%. Reused the existing drop function; no added subsystem or dependency. Existing loot and saves are retained.
- New regression first failed on73 items in8min, then passed. All99 Node tests, syntax checks and legal class/skill benchmark gates pass.8000-kill statistical checks updated for the new rates.
-160 audited8min simulations:20 seeds per fresh class plus20 legal fast farmers; every offline result equals1920 online quarter-second frames and survives save validation. Fast-farming mean12.85 items (5–23); fresh-class means1.8–2.85,all zero deaths. Evidence:work/offline-loot-before.json,work/offline-loot-after.json.
- Isolated headless Chrome on http://localhost:5173 verified actual8min entry settlement (929kills,15items), re-entry/reload without double claims, then8min simulated hidden interval (924kills,17items) and duplicate visibility events without extra loot.0 browser errors; settlement and official adapted gameplay-client screenshots/state inspected. Player tab/storage untouched by these tests.
- Limits: cannot reconstruct the user's prior77items without that save/history; lower shared rates also slow early gearing.30/90day simulations not rerun. No remaining task TODO.

## Comparison / salvage / PoE1 base follow-up completed
- User requested: hide unchanged comparison rows; select off/white/blue-or-below/gold-or-below for automatic salvage; copy PoE1 base properties. Scope clarified as aligning the52existing base equivalents, not importing the entire PoE1 catalogue or combat game.
- Added item-base-data.mjs snapshot (RePoE maintained fork,2026-12-04,commit3d442ae1fad8abb1b4b2315387fb3274ff867427) and focused item-bases.mjs generation/validation. Exact original raw defence/weapon properties and integer implicit ranges are retained; implicit arrays replace the fixed one-per-slot formula. No-implicit bases are allowed. Confirmed current Moonstone cast-speed7–10% against current PathOfBuilding source.
- Actual attributes, accuracy, evasion rating, ES recharge, attack/spell block, life-on-hit, spell/elemental damage and stun modifiers feed the existing combat engine. Base movement penalties and maximum mana are informational because this game has no movement/mana-cost resource system. Existing explicit/crafting budgets stay custom. Current schema5 gear converts once without losing ID, explicit affixes or crafting metadata; legacy schema1–4 remains unsupported.
- Shared salvage mode catalogue/control serves inventory/settings; mode persists per character and applies only to future drops, excluding uniques from quality thresholds. Existing bag and equipped gear are never processed when changing the setting. Prior full-bag overflow rules still apply separately. Comparison keeps every changed effective stat, omits unchanged rows, and shows a compact no-change message for identical items. Empty affix hover shows clear text; icon names and multi-implicit hover retained.
-105/105Node tests, complete syntax checks and4legal class/skill balance gates pass.16001real drop-roll comparisons cover all quality thresholds and unique exclusion; four modes have online/offline/save roundtrip checks.160eight-minute scenarios match1920online frames exactly with valid saves: fresh-class means1.5–3.55items,fast-farmer mean16.55(range10–25),zero deaths. Shared drop probabilities remain1.36%normal/4%boss/3.2%normal cap.
- Browser29grouped checks pass: existing9build+11equipment/roster+3detail+3newbase/options+3offline entry checks.320/390/772/1024/1440px layouts, option keyboard and reload, all changed comparison cells, identical-item empty state, actual base ranges/no-implicit/multi-implicit cases, negative movement formatting and affix hover pass. Zero console/runtime errors. Adapted official develop-web-game client rerun; screenshot and4kill shadow combat state inspected. Screenshots show native select fits the toolbar and compact comparisons match the requested style; visual verdict95/pass.
- Data regeneration reads the reviewed local snapshot rather than silently fetching an unpinned patch; regenerated module SHA256 is unchanged. No new dependencies. Provider rejected native subagent attempts; direct implementation/review/verification completed without changing provider settings.
- Root verification/browser reports refreshed; previous drop-task reports archived under work/pre-base-options-*.json. README and BALANCE updated. Long-term map/XP/30/90day simulations remain historical and were not rerun for real-base combat changes. No remaining task TODO; tests never touched the player's actual tab/storage.

## Equipment socket removal / five-support plan
- User: remove equipment sockets, socket currencies and crafting completely; connect the active main skill to at most five supports on Skills only; search/report any remaining socket references. No save compatibility required.
- Solo execution; prior native subagent provider failures are already known. Use shared SUPPORT_LIMIT=5 for action/UI/save validation, preserve tag/conflict/XP rules. Remove seven socket-only currencies, socket group/functions, equipment fields/bonuses and white-socket corruption outcome.
- Schema6 and character roster2 use a new storage key; no import/migration of prior snapshots. Remove now-unneeded legacy base/boolean migration. Old browser storage is left untouched.
- Baseline existing tests first, then meaningful rejection/5-support/combat/XP/save regressions. Update old tests tied to deleted features. Remove active UI/help/docs/rate catalogue references, retain clearly historical evidence and unrelated talent graph connections.
- Verify syntax, full rule suite, legal class/skill gates, five-support online/offline combat and isolated browser workflows/screenshots at five widths. Report global residual occurrences by runtime/documentation/test-history category.

## Equipment socket removal / five-support completion
- Removed all equipment socket fields/bonuses, seven currencies and every related craft/corruption branch; current catalogue is56currencies in9groups. Five supports share action/UI/save limit; a sixth is rejected, unlink/relink works and all five receive effects/XP.
- New schema6 snapshots and schema2 character roster use a new key. No prior save import/migration; prior local storage remains untouched. Removed legacy base/boolean conversion.
-108/108rules, syntax and4class/skill gates pass.32grouped browser checks pass at320/390/772/1024/1440px with0errors; actual five-support XP/reload/weapon fallback and deleted UI/catalogue checked. Empty detail metadata frame removed; visual95/pass. Adapted gameplay client records4kills/level2 with real combat.
-160eight-minute scenarios exactly match online frames and valid saves: fresh-class means1.1–3.95items; fast fixture mean13.7(range8–26),0deaths. Separate five-support combat regression also matches online/offline. Shared drop constants unchanged. Long-term/all-five-support-combination balance remains untested.
- Global audit work/socket-audit.json:0runtime socket matches. Current docs/rates synchronized. Retained talent graph paths, skill support connections and equipment positions are intentional. Removal notes, negative regression tests and archived reports/logs/state/screenshots retain old words/data as evidence. No active gameplay remnants.
- Prior root reports archived to work/pre-five-support-*.json. Current source and localhost served bytes verified equal. No dependencies, commit or deployment.

## Zero starting passive points
- User correction: level1must have0spendable points. Removed the extra3from the formula; levels2–100each grant1, for99total. Class root remains free. Save validation and current UI/docs agree. Balance scripts reuse passivePoints instead of duplicating level+2 budgets.
- Regression tests first failed for initial points, level1allocation rejection and99point cap; added actual-combat level2, spend/refund/save and over-budget rejection checks for all7classes.
- Completed:109/109rules, complete syntax,4class/skill gates,9existing build browser groups plus2targeted point-budget groups pass. All7new-character UI flows assert0points. Actual combat level2shows1point; spending/reload/refund and excess-allocation rejection verified. Five widths fit,0browser errors, screenshots inspected and visual95/pass. Current docs no longer promise3initial or102total points; historical102point reports preserved. No dependency or storage-key changes; over-budget snapshots are rejected rather than migrated.

## Move class hall to startup plan
- User: the class hall should replace opening class selection and must not remain an in-game page. Keep existing permanent class and level20ascendancy rules.
- Move class bonuses, weapon/starter details and read-only ascendancy previews into the startup hall. Remove classes navigation/view/handler/styles; retain later ascendancy via the shared character control and native dialog on desktop/mobile. Reuse ascendancy card data/rendering, preserve new-character confirmation and0starting talent points.
- Regression: startup choice/keyboard/preview for7classes, absent in-game hall/route, level19/20gates, cancellation/permanence/reload and five widths. Run existing build flows, rules, syntax and actual gameplay screenshot loop.

## Move class hall to startup completed
- New-character creation is now the class hall, with seven native radio choices, class bonuses, allowed weapons, starter weapon/skill/flask, free root and three read-only ascendancy previews. Permanent class confirmation and the existing character roster remain intact.
- Removed the in-game class page, route, action and navigation accents; six main navigation entries remain. Shared desktop/mobile character controls open a native ascendancy dialog, locked below20 and permanent after confirmation. Live leveling updates the mobile entry on every view and unlocks an already-open preview at20.
- Startup regression failed before implementation, and a live mobile level20 regression reproduced the stale label before its fix. Test fixture injection now runs after page load initialization to avoid pagehide save overwrites. Mobile scroll was correct within0.04px; the historical test now allows1px rounding tolerance.
-109/109Node rules, complete syntax and14browser groups pass:9existing build flows,3class-entry groups,2zero-passive groups. Seven class choices/keyboard/confirm/cancel/reload, absent obsolete page,19/20gating, live unlock, permanent ascendancy and five widths verified with0console/runtime errors. Isolated Chrome only; actual player tab and storage untouched.
- Adapted develop-web-game client rerun; screenshot/state show real shadow combat,4kills,level2and1talent point. Creation/selected detail/ascendancy/combat screenshots inspected; visual95/pass. Disabled ascendancy cards retain readable descriptions.
- Updated README/BALANCE and verification reports. This is UI-only: engine, numerical rules, schema6and roster2remain unchanged; no new dependencies or migrations. Prior numeric and30/90day simulation records remain historical; no pending implementation work. No commit or deployment requested.

## Build UX / PoE1 gem fidelity implementation plan
- Preserve tested equipment/class/drop/5-support rules; baseline109tests already passed. No save migration, no dependencies, no deploy.
- Pin and parse PoB/Grinding Gear Games support data; replace percentage stand-ins with typed flat elemental damage / physical-as-extra-fire, exact support level tables and truthful quality/more/increased rules. Keep custom skills explicitly described. Regression tests precede engine refactors.
- Share crafting preflight with execution. Add protection/batch salvage, loot counters and rolling effective combat telemetry; maintain online/offline determinism.
- Add compact icon skill grids/current link row, inventory tools, target-path/search talent planning, actual combat/status and growth feedback, naming, responsive creation compression. Reuse native controls/dialog and SVG icons.
- Verify rule suite/syntax/current balance, isolated Chrome interactions at320/390/772/1024/1440, screenshots and visual verdict before further visual edits. Archive prior reports before refreshing.
- User corrected child model routing. Both inherited current model and explicit xingchi/gpt-6.1-sol failed with backend sealed-task incompatibility. No child executed or edited files; direct completion continues.

## Skill and combat UX polish completed
- Completed the planned 19-main-skill / 21-support refinements: typed damage channels, local support-level/effectiveness tables, quality and restrictions, repeat/ailment mechanics, and explicit handling of unsupported combinations. Local PoB-derived sample values are documented with provenance unverified; no commit/revision claim is made.
- Added/verified safe item protection and frozen-ID bulk salvage, crafting preflight reasons before spending, offline loot event categories, preview-only talent routes, capped combat telemetry based on actual health loss, progression/ascendancy hints, and validated character naming. Typing a name now survives class switching.
- Fixed the talent renderer's route-variable initialization order and removed a duplicate experience-status strip. Added a mobile journal entry so all nine views remain reachable on narrow screens.
- Final read-only audit found physical quality double-counting, physical modifiers incorrectly scaling unrelated flat fire, and repeated shared MORE factors in derived ailments. Three end-to-end regressions failed before the minimal fixes and pass afterwards. Multistrike copy now matches the 35–44% speed table. The existing hit-derived ailment simplification is explicit rather than presented as full PoE rules.
- Final regression: 140/140 Node tests passed; complete `npm run check` and browser-verifier syntax passed. Isolated headless Chrome passed 9/9 groups and 45 view/viewport combinations (320/390/772/1024/1440px), with zero console/page/network errors. All 10 checked entry/style/rule responses from the existing localhost:5173 service match disk bytes exactly; no player tab/profile/storage was accessed. Current UI validation is DOM/interaction-based, with screenshots disabled and no new visual score claimed.
- Online/offline quarter-second determinism and save round trips remain covered by the rules suite. The current class/skill/rift benchmark was rerun and all four gates passed, including its four-hour growth sample. No 30/90-day or map-efficiency rerun, and no claim of all-build balance. Version 1.3.1, save schema 6, roster schema 2, storage key and five-support cap were preserved. No dependencies, commit, push, server replacement or deployment.
- Current evidence: [browser acceptance](./work/polish-ui-current-results.json), [rule tests](./work/polish-release-tests.log), [syntax](./work/polish-release-syntax.log), [current balance](./work/polish-current-balance.log), [before-fix regressions](./work/polish-damage-before.log). The previous root report is byte-identically archived as [pre-polish verification](./work/pre-polish-verification-results.json). This directory is not a Git checkout, so final source changes were reviewed directly rather than via a Git diff.

## Runtime source correction · 2026-12-09
- Resolved the reported six-support / two-link / class-hall regression as the wrong project copy running on port 5173, not a rollback of this project's source. The old service was launched from G:/AI/WorkSpace/ember-idle; its served application and data hashes matched that copy and differed from this project. Both copies display v1.3.1, so the version label alone cannot identify the runtime sources.
- The user explicitly approved switching the existing URL to this project's newer service. The old listener had already exited before the guarded stop operation; no unrelated process was killed. The replacement service now runs this project's absolute server path on the original port. No game source, old project files or player browser storage were changed; no migration was attempted.
- Re-ran the existing isolated browser acceptance after the service switch: 9/9 groups passed, including 19 main skills, 21 support choices, five linked supports and all 45 responsive view/width samples. All ten checked HTTP resources byte-match this project; console/page/network errors are zero. Evidence: [runtime restoration acceptance](./work/runtime-service-restored-20261209-results.json).
- Use this project's [game launcher](./启动游戏.cmd) for future starts rather than the old copy's launcher. The test browser has closed and the acceptance process has exited; only the user-requested game service is intentionally retained.

## Support gems matched to the originals · 2026-12-10
- User: the hover still showed ranges ("8–12%"); many supports differed from the original; check every one and add the missing ones. Names are deliberate and must not change; only mechanics are borrowed. "启迪" stays as-is with no "custom" label. No save compatibility required (user's call).
- Source of truth: the local Path of Building checkout (`G:/AI/WorkSpace/standalone_proj/Poe2026/PathOfBuilding-dev`, `src/Data/Skills/sup_{str,dex,int}.lua`, 268 support entries). Every per-level row below was copied from it; the raw extract is kept in `work/pob-support-snapshot.json` and `work/pob-selected-supports.json`.
- Audit of the old 21: 14 originals already matched PoB row for row. Seven were inventions with made-up numbers (强击/迅捷/精准/坚守/汲取/启迪/投射增幅), and every description was a fixed "a–b%" string that never followed the gem's level — the cause of the reported bug.
- The seven stand-ins keep their ids and Chinese names but now carry their original counterparts' mechanics, rows and unlock levels: 强击=Ruthless (melee only, every 3rd hit More 70→98), 迅捷=Faster Attacks (attack speed 20→44), 精准=Increased Critical Strikes (increased crit 60→117, +1%/quality), 坚守=Life Gain on Hit (6→44 flat), 汲取=Damage on Full Life (More 20→34, attack only), 投射增幅=Faster Projectiles (projectile damage 20→29, unlock 31). 启迪 keeps this game's gem-XP mechanic.
- Added 14 originals: 物理转闪电, 冰霜转火焰, 虚空操纵, 附加混沌伤害, 燃烧(Combustion), 燃烧伤害, 低体温, 致命异常, 束缚异常, 恶毒毒素, 暴击伤害, 快速施放, 延长持续(More Duration), 缩短持续. Catalogue is now 35. Not added on purpose: traps, mines, totems, auras, curses, triggers, brands, minion gems, penetration, area, knockback, impale, maim — the engine has no mechanic for them, so they would be empty shells.
- Engine work so they really work: attack/cast speed now feed the real swing interval; Ruthless and Full-Life are applied per hit; Life Gain on Hit adds to each landed hit; conversions move damage between typed parts before increases; ailment MORE/Duration/poison stacks/ignite chance feed real ailments; Hypothermia applies against chilled enemies; Increased Critical Strikes goes through the increased-crit multiplier instead of flat points.
- Five "looked right but did nothing" bugs were caught only by real-combat tests, never by the bonus table: attack/cast speed never reached the interval, crit chance was added as flat points (5%→60% cap), Hypothermia was never applied, Combustion's fire MORE sat in an unused field, and Fortify's ailment MORE counted twice. `tests/support-catalog.test.mjs` (28 tests, 14 of them actual swings) now pins all of it. One pre-existing pair of tests contradicted each other about Fortify's `ailmentMore`; behaviour won and the field assertion was updated.
- Hover no longer shows ranges: descriptions describe the mechanic, and a "当前效果" line is computed from the engine's own bonus table (`support-effects.mjs`) at the gem's real level and quality, so text cannot drift from combat.
- Regression: 175/175 Node tests, `npm run check`. Browser: five-support, equipment-roster, class-entry, and the skills half of build-ui pass with 0 errors; offline single file re-built (435 KB) and verified. Old tests that used 强击 as a restriction-less gem or the old unlock levels were re-pointed at equivalent gems; what they assert is unchanged.
- Not mine / not touched: the talent tree was being reworked concurrently in another session (`talent-view.mjs`). `zero-passive-ui` and the tree half of `build-ui` currently fail on its new selection panel; that is the tree rework's to update.
- Saves: no migration. A pre-existing save that links one of the reworked gems validates against the new rules; per the user this is accepted.

## Big talent tree + skill tiles + copy cleanup · 2026-12-09
- User: the talent tree was a few short spokes per class and nothing like PoE1's huge tree; the skill page was walls of text with ragged cells and should be icon tiles with details on hover only; "PoE1" labels in the skill UI were unacceptable.
- Tree rebuilt in `talent-tree.mjs` as a polar grid: 7 wedges × (3 legacy rays of 11 + 5 ring bands filling the gaps + 2 outer skirts) = 504 nodes (343 small / 119 notable / 21 keystones / 7 starts / 14 travel). Legacy ids `<branch>-<route>-<step>` and `travel-*` keep their kinds, order and keystone effects, so existing saves, the 21 engine effects and all node-id tests are untouched. Node count went 259 → 504. Verified: unique ids, symmetric links, every node reachable from every start (max 23 hops), zero overlaps, zero out-of-viewBox. New `TREE_BOUNDS` export drives the SVG viewBox and class labels; the page opens at 1.5× centred on the class start (was 1× and too small to click).
- Skill page rewritten as `skill-tiles.mjs`: one equal-size tile per gem (icon, name, level, one live effect line, xp bar). Description/tags/weapons/unlock/lock reason moved into a hover tip. The tip reuses `equipmentHover`, which now takes `extraSelector`/`extraContent` and a `refresh()` so tips follow level-ups. Support effect lines are derived by diffing the engine's own `supportBonuses` with and without the gem — no formula duplicated in the UI.
- Locked gems use `aria-disabled` + a `.locked` look, not the `disabled` attribute: disabled buttons swallow hover/focus, and a locked gem is exactly what needs explaining. Clicks still go to the engine, which rejects with the reason (verified: "当前武器不能使用该技能" / "该辅助不支持当前主技能", state unchanged).
- Two real bugs found by the existing suites and fixed in code, not in the assertions: (1) the currently equipped skill showed as usable after its weapon was removed; (2) tiles lacked `aria-pressed`.
- Player-facing "PoE1 …"/"自定义辅助" prefixes removed from all 21 support descriptions, the gear affix label, the help guide and the combat page. Internal code identifiers (`poe1Ids`, `source`) remain; they are never rendered.
- Process mistake, recorded so it is not repeated: a slice-replace of `renderSkills()` ran to the next `function` and silently deleted six helpers between them (`formatStats`, `ascendancyCards`, `ascendancyEntry`, `showAscendancy`, `currencyLedger`, `craftOptions`), which broke the whole game on load ("ascendancyEntry is not defined"). They were restored verbatim from the single-file build made earlier the same day from unchanged sources. Lesson: before slicing between functions, diff the function list against the last known-good build.
- Regression: 140/140 Node tests; `npm run check` (now includes `skill-tiles.mjs`). Browser suites all green with 0 console/page/network errors: build-ui 9/9 (45 view×width samples), five-support, zero-passive, equipment-roster, polish-ui 9/9, class-entry. Six assertions in those suites were aligned to the new lock/pressed markers and the toolbar counter; the behaviour they assert is unchanged. One of them (`class-entry-ui`, nav count 6 vs 7) was already stale before this session because of the mobile journal nav entry. Single-file build re-made (393 KB) and verified over `file://`: zero external requests, tree/tiles/hover/link all work, save round-trips.
- New probes kept: `work/verify-single.mjs` (single-file acceptance), `work/probe-tree-skills.mjs`, `work/probe-gem-tip.mjs`, `work/probe-locked-click.mjs`. One-shot patch scripts deleted.
- Not done / not claimed: no numeric rebalance of the new notables (they reuse existing stat keys only); long-balance 30/90-day sims were not re-run; no commit or deployment (directory has no Git metadata).

## Single-file build · 2026-12-09

- `build-single.mjs` (`npm run build:single`) → `dist/余烬纪元.html`, 381 KB: all 13 browser modules bundled as one classic IIFE script plus inlined CSS and favicon. No game source changed. The bundler now ships with the project at `tools/esbuild/esbuild.exe` (esbuild 0.28.2, Windows x64, MIT license alongside); it was initially borrowed from another project's dependency tree, which was replaced the same day because this is a standalone project. With the borrowed copy temporarily renamed away, the build still succeeds and the artifact is byte-identical, so the build has no dependency on that other project.
- Two build bugs found by real-browser verification, both fixed in the build script only: (1) an extensionless `bin` script cannot be spawned directly on Windows → it is run through `node`; (2) the inlined script must sit before `</body>`. `defer` has no effect on inline scripts (measured: inline+defer ran with `body=null`), so leaving it in `<head>` crashed at `#modal` and the page stayed on the loading text.
- Acceptance: [single-file verification](./work/single-file-verification.json) (12/12) opens the artifact via `file://` in isolated headless Chrome: zero external requests, styles applied, character creation, save written, combat advanced after fast-forward, 8 views, reload restores the roster, no overflow at 390px, zero console/page/network errors.
- Behavioral equivalence with the web build is proven with a pinned seed, not by range matching. A character's RNG seed is `Date.now()` at creation, so unpinned runs legitimately differ (web build alone gave 62/66/64 kills). Freezing the page clock before confirming creation makes both sides use seed 1045329714 and fast-forwarding 180 s gives identical results (Lv5, 66 kills, 348 gold, 280 HP). An earlier "must be equal" check without pinning was an invalid criterion, and a "within the web build's variance" check was replaced by the pinned one.
- Saves are isolated per origin: the single file's roster is separate from `localhost:5173`, and moving/renaming the file starts another one. The in-game export/import is the way to move characters between them. The 140 rule tests still pass. README's former "cannot be opened by double-click" note now points at the single-file build.

## PoB-style talent planner follow-up · 2026-12-09
- 用户要求天赋学习 Path of Building 的操作方式、显示方式和节点设置。采纳 PoB 的可验证交互：拖动平移、滚轮/Shift 加速缩放、围绕指针缩放、悬停最短路径、Shift 连续描线、搜索多词匹配、节点类型分级与依赖返还提示；不照搬其免费试配，保留本作后悔石收费。
- 新增 `talent-view.mjs` / `talent-view.css`：独立规划器视图，桌面点击未点节点一次提交完整最短路线，点数不足整次拒绝；移动端触摸只选中，必须按明确分配按钮；方向键、Enter、Home、Ctrl+F、Esc、展开视图均有行为；搜索、悬停和属性变化预览不写存档。
- `talent-tree.mjs` 保持504节点、原有ID、连线、职业起点和机制效果，增加42个天赋簇、节点图标与用途命名、主干大天赋专精收益、全属性通路、依赖影响和类型搜索；保留旧存档按ID连通。`engine.mjs` 新增原子化 `allocate-path`，显式描线路径逐段校验。
- `app.mjs` 只替换已核对的旧天赋视图/处理器，未删无关辅助或装备函数；`build-single.mjs` 增加规划器 CSS 离线内联。`README.md` 已同步使用方式、PoB参考和限制。
- 验证：天赋规则7/7通过；网页版及 `dist/余烬纪元.html` 离线版实际浏览器脚本均通过，13项交互检查，包括拖拽不误点、锚定缩放、最短/描线、属性差值、搜索、依赖返还、触屏、五种宽度、存档重载，零页面/控制台/网络错误；`npm run check`通过；单文件构建通过。最近全量测试为152/161通过，9项失败来自并行修改的辅助宝石/经验测试，不属于本轮天赋改动，未覆盖或回滚。
- 证据：`work/pob-talent-rules.log`、`work/pob-talent-ui-results.json`、`work/pob-talent-single-results.json`、`work/pob-talent-preview.png`、`work/pob-talent-source-review.json`、`work/pob-talent-all-tests.log`。

## Page heading and duplicate status cleanup · 2026-12-10
- User requested removing the English eyebrow on every page, the duplicated exploration experience strip, and the entire exploration growth-hint row.
- Updated the actual localhost service source at `G:/AI/WorkSpace/ember-idle/app.mjs` (the earlier `G:/AI/EMBER CHRONICLE` path is not present on this machine; port 5173 was verified to serve this workspace). Page headings now contain only their Chinese title and existing accessible info button. Exploration no longer renders `#experience-status` or `#growth-hints`; map view retains its own contextual experience details.
- `npm run check` passed. Isolated Chrome at 772×869 created a fresh character, confirmed `荒野探索` / `装备行囊`, zero page-heading English labels, no duplicate experience strip or growth row, and zero console/page errors. Served `app.mjs` SHA-256 matched the edited source.
- Modern Web Guidance HTML guidance was consulted; the single h1 and existing semantic heading/tooltip structure remain intact.

## Equipment affix attribute suffix follow-up · 2026-12-10
- User reported that equipment suffixes which add character attributes were not appearing. Audit found the cause: the explicit suffix pool had attack speed, crit, crit multiplier, resistance, evasion and regeneration, but no Strength / Dexterity / Intelligence / All Attributes entries. Combat calculation, comparison rows and tooltip formatting already supported these stat keys; the missing definitions prevented them from ever rolling.
- Added four independent custom suffix groups: 巨力 `+力量`, 灵巧 `+敏捷`, 睿智 `+智慧`, 全能 `+全属性`. They are integer flat values, available through the same explicit prefix/suffix generation and crafting paths without claiming to reproduce the full original game's catalogue. Integer range rounding is centralized in `affixBounds`, so low-level narrow ranges cannot produce inverted bounds; Divine, Dominance, Tainted Teardrop and Unique rerolls use the same integer roll helper.
- Fixed two adjacent affix defects found during the audit: a fractured one-affix magic item could be altered into 1 prefix + 2 suffixes and then become unreadable on reload; the shared add path now respects the magic/rare side caps. Magic item names no longer invent the suffix “流光” when no suffix exists. Fixed Tainted Mythic destruction for a cross-slot ring to replace the actual occupied equipment slot rather than the item's canonical ring slot.
- Added `tests/affixes.test.mjs`: 11 focused tests cover bounds at every unlocked tier, actual generation across all slots, real stat and preview/save effects, Divine/Dominance/Tainted rerolls, all crafting paths, fractured preservation, magic naming, save rejection, online/offline determinism and cross-slot destruction.
- Verification: 193/193 Node tests pass; `npm run check` passes; single-file build succeeds at 435 KB. The live service on port 5173 serves the edited `data.mjs` with the new suffix definitions. Browser MCP startup timed out twice, so no new browser screenshot claim is made; existing generic tooltip/comparison paths were covered by the focused engine and save tests.

## 2026-12-13 · 海岸重绘与实战改造
- 基线：work/renew-baseline.log 193/193。仅修改 5173 对应的 ember-idle，隔离浏览器测试。
- 清理计划：去掉旧场景模板、重复信息及失效选择器；保留角色、装备、天赋、技能规则。先补战术/存档测试，随后接入可选战术、首领预警、实时场景与战报，复用已有游戏时钟和操作入口。
- 统一角色入口和各页的视觉层级、移动交互，按截图迭代。核验起步、首领、跨区、离线与单文件版。

## 2026-12-13 · 蚀日 2.0 · 玩法阶段
- 原版七职业（种子 42、仅开自动战斗和推进、1 小时）停在第 19 或 29 杀，死亡 125–170 次。改为手动立即解锁、自动按经验带推进，失利退守并延后重试。同条件复测 605–841 杀，死亡 1–5 次。无自动换装或代点天赋。
- 首领两次轻击后重击；提前一秒内施放护幕可开破绽。首通定向装备、区域印记循环兑换；第 20 杀首掉兜底。分离主线、异界、远征计数；T1 按入场时角色等级 +3 与 68 取小，T2–16 不变。星烬远征到站暂停，封存与撤回分开。修正多击预估、腐蚀地面、强化护体存读档和跨标签页冲突。
- 种子 931、按真实战斗规则定期管理装备等的七职业样本：首通 35.25–75.25 分钟，12 小时 67–73 级，均零死亡；仅为自动化策略样本，非日常用户必达速度。分支测试 231 项通过，Chrome 已实玩新建、两种战术、悬赏与穿戴。

## 2026-12-13 · 蚀日 2.0 · 美术与交付验收
- 已采纳：十二处独立地貌、七职业立绘、45 种普通敌人与 15 名首领；命中、受创、重击预警、护幕与破绽随战斗更新。桌面悬停对照，手机点按预览换技和卸下辅助的代价，取消不改构筑。行囊和工坊能接收挂机中新入袋的装备。
- 已采纳：整条天赋路线与逐点投入一样保留生命比例；放弃地图只针对打开确认框时的那张。裂隙可直接选层，重选同层不重置遭遇；同一遭遇两次失败后原层暂停，避免剧情区击杀混入高层统计。自动推进、远征营地和旧第六版档案均已复测。
- 最终检查：237/237 项规则、4/4 项基础平衡检查通过。隔离 Chrome 在网页版及断网单文件版分别验证 13 种宽度 × 11 个界面、触屏、减少动态效果和旧档导入；同种子结果均为 9 级、369 杀、1980 金币。双版本终局各 8 组验收通过，含两站独立模拟离线 8 小时、撤回只领一次、损坏存档拒绝、双标签页阻止过期覆盖、320px 裂隙 30 → 5 → 0 层。未用旧版长期数据推断本版所有流派的平衡。

## 2026-12-14 · PoE1 风格天赋盘重排完成
- 用户反馈节点太少、布局不规整，中型天赋贴近机制大点或主路，并要求处理此前遗留的 3 项天赋几何断言。两张附件作为视觉参照使用。
- 天赋树改为 7 个等角职业扇区、固定半径主路、等距环带和外围支路。总数从 511 增至 938，包含 119 个大天赋与 28 个机制核心，保留职业起点、职业主路节点、插槽与专精所引用的节点 ID。
- 每个大天赋均由主路引出两颗小天赋，机制核心也由两颗小天赋接入。用显示框半径验证节点留白、无关路径间距、大天赋与主路/核心间距、连线不相交和七职业全盘可达；主路引出的大天赋不再落在线上。
- 为降低连线辨识干扰，天赋图移除中心罗盘、簇背景环和节点附加小图标，保留路线、节点图标、职业色与层级外框。更新专精回归用例以针对支路中间节点断点，终端节点按新拓扑可单独返还。
- 验收：天赋相关规则 37/37 通过，包括所有 3 项历史几何断言；`npm run check` 通过；`npm run build:single` 成功生成 `dist/余烬纪元.html`。浏览器与断网单文件各验证搜索定位、试配、整路分配、存读档、返还、平移缩放和 320/390px 响应式布局，零页面/控制台/请求错误，两个版本均显示 938 个节点。
- 最新全量测试报告为 599/643 通过。44 项失败分布在词缀、战斗、工艺、升级、战术等非天赋几何测试；旧布局加载器也能复现抽查的多项机制夹具失败。另观察到共享工作区中的游戏规则和测试仍有并行改动，因此未将这些失败归因于本次树布局。
- 截图和浏览器结果：`work/talent-layout-results.json`、`work/talent-layout-single-results.json`、`work/talent-layout-start-detail.png`、`work/talent-layout-notable.png`、`work/talent-layout-core.png`。

## 2026-12-14 · DoT 按 PoE1 规则修正
- 根因：异常伤害从已套用直击倍率的伤害反推，导致武器/法术/投射物分类、添加伤害、命中专属 less 与异常倍率相互串线；Soulrend 与腐蚀箭的原生持续伤害也没有独立基础。
- 转为从转化后的原始伤害包计算中毒、流血、点燃，并分别套用来源类型、DoT/异常/元素倍率、辅助适用范围、暴击基准倍率及持续时间。PoE1 比例采用中毒 30% 物理+混沌/秒（2 秒）、流血 70% 物理/秒（5 秒，移动目标承受 3 倍）、点燃 90% 火焰/秒（4 秒）；正常流血/点燃只结算最强实例，中毒独立叠加。Soulrend 与腐蚀箭各自使用等级缩放的原生 DoT 基础，并按 PoB 标记决定法术或投射物伤害是否适用。
- 分离 Deadly Ailments 的击中 80% less 与异常 44% more、Unbound/Swift 的异常持续时间、More/Less Duration 的技能效果持续时间、Vile Toxins 的逐层击中倍率与中毒伤害；修正多重打击逐段倍率、满血支持的命中前快照，以及曝露对 DoT 抗性的作用。补齐对应技能/辅助说明和 Crimson Dance 的 8 层、每层 50% 流血倍率。
- 按附件五连重放：Soulrend Lv.11、虚空操纵 Lv.9、致命异常 Lv.9、未缚异常 Lv.11、极速苦痛 Lv.8、缩短持续 Lv.1。普通木桩 30 秒冷起手，总伤害 14,945.48（平均 DPS 498.18），直击 1,710、持续伤害 13,235.48，DoT 占 88.56%；界面结果与战斗模拟一致，浏览器控制台错误为 0。
- 规则核对与实现：`work/poe-dot-reference.md`；主要改动位于 `conversion.mjs`、`systems.mjs`、`engine.mjs`、`skill-data.mjs`、`support-effects.mjs`、`talent-tree.mjs`。新增/更新 DoT 转化、堆叠和支持范围测试，并修正曝露/碎甲测试缺少机制辅助来源的夹具。
- 验收：DoT、支持、转化、诅咒、抗性与防御渠道专项 83/83 通过；`npm run check`、`node --check conversion.mjs`、`npm run build:single` 通过；网页版木桩与官方游戏交互冒烟流程通过。当前全量测试 605/650 通过，45 项失败在装备/工艺、战术与揭示等其他机制测试中，失败列表无 DoT 规则用例；工作区没有可用 Git 基线，无法比较这些其他失败是否为既存问题。
- 验证产物：`work/dot-full-tests.log`、`work/dot-ui-smoke.json`、`work/dot-ui-smoke.png`、`work/dot-official-client/state-0.json`、`work/dot-official-client/shot-0.png`。

## 2026-12-15 · PoB 3.29 主树、装备与自动战斗

- 以本地 PoB 源表生成 2,006 个主树节点和 728 种装备基底。支持七职业路线、21 个珠宝插槽、条件属性、换装比较和沙盒试配。删除四份被替代的扇区数据。
- 覆盖统计复核：2,006 个节点含 7 个职业起点、21 个珠宝孔、1,930 个普通天赋和 48 个机制核心。普通天赋节点中 1,606 个全部映射、130 个部分映射、194 个没有受支持属性行；注意这三个值统计节点。源属性行另计 2,666/3,072 已映射、406 条未映射。531 个条件节点使用 233 种属性键；核心机制 20 个按源文本映射、28 个按本作规则适配、0 个未映射。以 `node tools/audit-pob-passives.mjs` 复核。
- 装备检查统计 728 种普通基底、65 种仅供传奇使用的基底；47 条含未支持隐式效果的记录排除。传奇 1,075/1,075 匹配基底、523 种普通掉落；6,447 条有效传奇词缀中 4,248 条已映射。这是源数据和效果映射覆盖，不代表完整 PoB 计算器模拟。
- 已单项核实：传奇充能词条不再产生 NaN；Thrillsteel 常驻 Onslaught 已映射；Widowhail 的 150–250% 箭袋加成在夹具中将 2–7 提高为 7–24.5。其他 Onslaught 条件仍在实现中。
- 护幕、燃烬、药剂与推进由角色自动执行。七职业初始主手均为两白孔两连。换装后辅助可以暂停，界面显示暂停原因和恢复方法，开孔后伤害和经验恢复。
- 之前验收记录的规则、浏览器和挂机结果属于当时的集成快照，本轮全量和浏览器复验待集成负责人汇总后报告。[验收报告](<plan/PoB-3.29-验收报告.md>) · [离线游戏](<dist/余烬纪元.html>)

## 2026-12-16 · 战吼品质与挂机等级适配

- 三种战吼的品质各自保存为 0–20%，通过技能页的真实棱石按钮逐点提升，每点按 PoB 源表提高 2% 冷却恢复速度。切换、重置战斗、存取档和构筑分享均保留独立品质，未知字段、缺失品质和越界值拒绝加载。
- 基础等级在角色已解锁的 1–20 级 PoB 档位中自动选择最终属性满足的最高一档。装备加级从该基础等级提高效果，属性门槛仍由基础档位决定。升级、换装或返还属性天赋后自动调整，一级门槛也未满足时才暂停。界面显示当前等级和下一档角色等级与力量需求。
- 定向规则 66/66 通过，包括战吼、实战、宝石加级、构筑分享，以及三项原先缺少力量夹具的战吼交互。三种 20% 品质战吼分别验证施放中存档后的 15 分钟离线与逐帧在线完整状态一致。PoB 战吼源表校验和两个运行模块语法检查通过。
- 使用 webapp-testing 技能在独立 Chrome 存储中验证选择战吼、实际扣除棱石、品质独立、属性降档和下一档提示、自动施放、保存后重载共 6 类交互。1366、390、320px 的页面与战吼面板均无横向溢出，页面及控制台错误为 0。
- 同时运行三个相邻测试文件得到 66/67；剩余 `tests/pob-uniques.test.mjs:307` 的雾墙法术命中夹具在本轮新增主手武器门槛下暂停，原因是直接装备 Cybil's Paw 爪类后仍使用只接受法杖等武器的火球。该问题交由武器规则集成继续处理。

## 2026-12-16 · 普通法术武器限制修正

- 逐个核对本地 PoB 的 Fireball、FreezingPulse、Arc、SummonSkeletons、Firestorm、DivineIre、ScorchingRay、Soulrend。八个已接入法术均没有武器类型、指定盾牌或指定长杖限制，已将早期四类施法武器白名单替换为全部九种游戏武器。
- 职业装备权限仍由正常穿戴动作校验。共用技能检查按各技能自己的武器列表同时检查主副手，普通法术接受爪与匕首双持，明确指定武器的特殊法术继续受到限制。
- 新增 `tests/spell-weapons.test.mjs` 覆盖八个法术的九类主手、正常选技与换装、双持、自动挂机、存取档、职业装备权限和 Cybil's Paw 经影刺者正常穿戴后的火球命中回复。特殊限制夹具核对 PoB EnergyBlade 的剑类要求。双持专项同步改为爪主手与匕首副手，存档错误夹具改为持弓游侠无法使用的重击。
- 八个法术源表核对、宝石等级源表、战吼源表和模块语法检查通过。角色流血导出就绪后，`spell-weapons`、`dual-wield-skill`、`pob-uniques`、`builds` 四文件 88/88 通过。Cybil's Paw 的 15 点生产回复保持原值，精确回复夹具关闭自动生命药剂以排除额外治疗。
- 独立审查正常换装入口时复现装备属性需求问题。秘术师 207 智慧合法穿上需要 194 智慧的瓦尔法袍，卸下属性戒指后降至 152 智慧，20 级火球正确暂停，法袍仍提供 222.984 能量护盾。`wearRequirements` 提示缺少 42 智慧，存取档后法袍效果仍生效。生产修复涉及装备生效集合及其属性、插槽来源计算，待与对应结算 owner 协调。

## 2026-12-16 · 当前模型并发集成

- 六个当前模型子代理分别处理底材、词缀、传奇异常、条件天赋、宝石费用和自动战吼。root 汇总引擎状态刷新、字段中文标签和跨模块回归。
- 满血攻击速度／法术压制、满能盾法术压制／伤害、低血生命再生改为在最终生命和能盾上限结算后计算。条件缓存随受伤、恢复、生命保留与能盾耗损即时失效。资源条件、既有敌人条件、承受异常效果与持续时间、中文单位共 20 项回归通过，日志 work/pob-resource-runtime-tests.log。
- 基底目录现有 745 种普通基底、65 种传奇专属基底，30 种缺少隐式运行时机制的基底保留明确排除原因。武器隐式攻速、暴击、命中与爪击回按对应武器局部结算。词缀标签目录已随基底重生成。
- 传奇已映射 4280/6445 条效果行，1075/1075 匹配基底、524 件普通掉落。新增冻结／元素异常承受时长、闪电异常时长，物理攻击偷取按攻击标签判定。Tabula Rasa、Skin of the Loyal、The Apostate 依照 PoB Item.lua 移除基础能盾和基础智慧需求，正常装备与保存读取回归通过。
- 当前主树审计为 2710/3072 源行映射，362 条未接入。普通节点 1636 完整、120 部分、174 仅供连接，541 个条件节点、254 种属性。新增敌方异常条件的伤害／抗性 hooks 正在独立集成。
- 当前整体验证仍在进行。首次 1210 项全套检查中 9 项失败，已定位到旧固定基底计数、战吼力量夹具与新 PoB 宝石费用预期。基底／需求／腐化相关 25 项已复验通过，生产费用和战吼入口继续由各 owner 接续。最后需要重新跑全套、check、单文件构建与浏览器，不能沿用历史通过数。


## 2026-12-16 · 召唤物战斗画面验收与收尾
- 检查 actors.mjs、stage.mjs、field.mjs、ally-view.mjs、app.mjs、ember.css 及参考图 work/minion-zombie-active.png。修改 actors.mjs 统一召唤家族、单位类别和宝石变体的强调色，增粗猛击、坠落、瓦尔、棱彩等现有 SVG 标志；修改 stage.mjs 使用同一强调色渲染单位光效，并在小队队形中加大相邻单位间距；修改 ember.css 增强单位轮廓光并略微放大不同类别的单位，普通、大型、小型及图腾仍有分别的尺寸。
- 使用隔离浏览器在 http://127.0.0.1:5173/ 新建秘术师，选择“召唤僵尸之猛击”，进入战斗并暂停。战斗画面显示三只僵尸、敌人和战斗状态；手机端角色信息、战斗控制、区域进度及底部导航均保持在视口内。1366、390、320px 下 document.documentElement.scrollWidth 与 window.innerWidth 相等，浏览器页面错误为 0。没有修改 allies.mjs 或 engine.mjs。
- 浏览器截图：work/minion-zombie-slam-active-1366.png、work/minion-zombie-slam-active-390.png、work/minion-zombie-slam-active-320.png。
- 另行发现基础“召唤僵尸”在当前存档校验中会提示“随从或图腾记录无效”，页面出现未保存提示；变体“猛击”验收角色无此提示。此数据校验问题未在召唤物画面范围内改动。

## 2026-12-16 · PoB 幽魂怪物选择
- 增加 tools/import-pob-spectres.mjs，按 PoB Export/Minions/Spectres.txt 的稳定列表导入 244 个怪物档案，并从 Spectres.lua 保留生命、能盾、护甲、四系抗性、伤害、攻击间隔、范围、命中及技能列表。Skills/spectre.lua 提供 352 个可解析动作，原生多伤害类型按其首行伤害比例导入。npm run check 已包含源表一致性检查。
- 召唤幽魂与无常变体在技能页的召唤物面板提供 244 项怪物选择，选择存入 allies.selectedSpectreId。换选后清除旧幽魂，由原有自动战斗入口补召。挂机时按所选 PoB 怪物档案生成单位，原有“把当前敌人当成幽魂”的来源已替换。
- tests/spectre-selection.test.mjs 覆盖档案、自动召唤、换选与存取档、实际 UI 选择器。与 55 技能冒烟和目录集成合跑 127/127，通过。node tools/import-pob-spectres.mjs --check 与 npm run check 通过。
- 隔离 Chrome 检查 244 个选项、从 Blackguard Mage 切换 Solar Guard、重载保持选择和对应 actor，1440/390 像素无横向溢出，页面/控制台错误 0。截图 work/spectre-selection-panel.png、work/spectre-selection-panel-390.png，结果 work/spectre-selection-browser-results.json。
- 幽魂专属动作仍使用当前挂机动作执行器。目录中仅有 352 个动作可从本地 spectre.lua 解析，未有完整动作来源的怪物沿用所选 PoB actor 基础伤害代理，部分复杂怪物机制仍需按后续引擎能力继续接入。

## 2026-12-16 · 召唤集成后的旧夹具回归复验
- 最新 1585 项全套中的 20 个失败，10 个属于装备/宝石属性需求使旧夹具失效及固定主技能数量断言过期。只修改 tests/engine.test.mjs、tests/dummy.test.mjs、tests/five-support.test.mjs、tests/hunt.test.mjs、tests/journey.test.mjs、tests/trigger-combat.test.mjs。
- 高等级装备与宝石夹具使用合法首饰属性，38 级冰霜夹具使用可在当前等级生效的 Strength4/Dexterity4/Intelligence4。增加主技能与五辅助真正启用的断言。天赋连接用例保留，并验证全部 55 个召唤宝石的主技能入口。
- 受影响 6 文件 70/70 通过，日志 work/minion-core-regression-recheck.log。未修改生产引擎。装备词缀、猛攻、Poet's Pen 等余下 10 个失败待其测试 owner 继续处理。
- 独立浏览器复跑 work/spectre-selection-browser-check.mjs 与 work/summon-visual-browser-check.mjs 均通过。244 幽魂选择、切换与存档恢复正确。正常角色入口、僵尸切换猛击、稳定单位 ID、保存重载、暂停及减少动态效果、1440/390/320 布局、55 种召唤物 SVG 图形目录全部通过，页面/控制台/网络错误为 0。查看了 390 战场与幽魂面板截图。
- work/summon-visual-browser-check.mjs 删除了与应用持续重绘竞争的手动伪状态生命周期场景，保留真实 UI 流程。召唤/死亡/离场动画在本次独立复验中未专门断言。官方 web_game_playwright_client.js 尝试运行但因其目录缺 playwright 包失败，项目现有绝对导入 Playwright 的验收脚本可用。

## 2026-12-16 · 战吼自动施放状态与范围说明
- 审阅本地 PoB 3.29 战吼等级表 `pob-warcry-data.mjs`、`warcries.mjs` 与 `engine.mjs` 自动战斗时钟。威吓、坚决、先祖三种已配置战吼会在战斗有效目标出现后自动按冷却施放，魔力不足时等待，属性不足时暂停。施放占用玩家主技能动作时钟，召唤物照常自动战斗。
- 单体挂机战斗没有敌我坐标或多目标集合，因此当前敌人按位于战吼范围内处理。依据本地 PoB `PathOfBuilding-dev/src/Modules/ConfigOptions.lua:743`，威力随当前敌人稀有度按普通 1、魔法 2、稀有 10、首领/唯一 20 结算；缺失稀有度按普通敌人处理。战吼界面已显示范围假设和四档威力。
- 修正无敌人时界面仍显示“已就绪”的状态误导，改为“等待目标”。`node --test tests/warcry-combat.test.mjs tests/pob-warcry.test.mjs` 共 16/16 通过，包含四档稀有度下三种战吼增益、冷却循环、魔力、施放打断、首领效果、抗性、嘲讽、竭尽、存档及离线一致性。

## 2026-12-16 · PoB 召唤装备与覆盖计划

- 用户要求维持先前 PoB 天赋、装备、自动战吼和完整召唤配套目标，并使用尽可能多的当前模型子代理。计划写入 `work/current-goals-plan.md`，当前按六个子任务加根任务并行推进。计划记录覆盖边界和交付验收，代理交付后继续分派明确缺口。
- 幻化武器、幻化守卫、弓分身与神圣打击保存召唤时装备快照，使用实际装备伤害、攻速、暴击、命中和守卫防御，换装后已存在单位保留原快照。幻化守卫在只继承防具时按 PoB AnimatedArmour 的 2–6 物理伤害徒手攻击。状态面板显示装备名称。装备与相关显示专项 24/24 通过。
- PoB 全部 CreatesMinion/CreatesSentinelMinion 主动技能经审计共 55 个，新增导入完整性守卫。召唤动作审计导入 55 个动作和 30 份 actor 修正表，缺失源动作按 utility 或明确代理分类。目录和主召唤流程专项 75/75，动作来源与家族规则 9/9。
- 召唤支持效果接入动作伤害类型、转换、速度、暴击与重复动作。巨大狂灵使用 PoB 78% 暴击倍率。召唤物中毒、流血、点燃、冰缓、冻结、感电按动作和辅助来源结算，Elemental Focus 禁止元素异常，夺魂镰流血与骷髅法师的元素异常来源已接入。异常专项 4/4，相关异常、支持、轮转和 DoT 合计由 owner 报告 47/47。
- 底材目录恢复先前排除的 27 个底材，共 775 个普通、65 个传奇专属基底。可由既有运行时结算的隐式已接入，21 个底材上的 24 条未支持效果保留来源和原因。词缀标签表已同步重生成，底材 23/23、词缀 32/32、单位显示 3/3 通过。额外物理伤害减免按百分比显示。
- 普通词缀的组、权重、首匹配乘数、阶级、物等、区间、精度与存档复验均完成，装备 owner 报告相关测试 90/90。每侧最多三条和稀有总计四至六条由本作生成规则控制，本地 PoB 不定义自然掉落数量分配概率。restrictTag/restrictDamageType 的制作上下文仍需后续专项。
- 传奇映射当前为 4,336/6,445，1,075/1,075 匹配基底。新增召唤物持续时间、敏捷缩放速度、格挡和家族限定效果。传奇相关专项 66/66。天赋审计当前为 2,751/3,072，剩余 321 行在 `work/passive-unmapped-live.txt` 按机制、事件、属性与空间分类，继续扩展运行时。
- 真实浏览器复跑 `work/summon-visual-browser-check.mjs`，覆盖正常角色读取、选召唤变体、自动命中、存档恢复、暂停、减少动态、55 种家族变体图、死亡离场及补召入场。脚本使用 Animation.finish 触发离场完成回调，避免后台动画时钟影响断言。1440、390、320 像素布局与三类错误检查全部通过，已查看 1440/390 战场截图。全套测试、check 与单文件构建待当前并行改动停止后重跑。

## 2026-12-16 · PoB 召唤配套、幽魂持续伤害与覆盖收敛
- 将 Flesh Offering、Bone Offering、Spirit Offering、Dark Bargain 和 Bodyswap of Sacrifice 接入普通主技能挂机时钟，按 PoB 技能等级读取费用、属性门槛和等级数值。Offering 会消耗当前可用尸体并按每具尸体增加 1 秒持续时间，速度、格挡、格挡后回复和暴击效果均接入召唤物战斗属性。召唤单位配置在切换这些自动技能时继续保留。
- Dark Bargain 仅识别真实骷髅，牺牲生命转为混沌伤害，附近没有骷髅时改为消耗玩家生命。Bodyswap of Sacrifice 牺牲可伤害的召唤物并计算生命相关爆炸。挂机战场没有空间/多目标系统，因此 Offering 将当前尸体计数视作可触及，Dark Bargain 连锁与 Bodyswap 的两处爆炸都折算为对当前单体敌人结算。技能状态面板显示 Offering 余时及牺牲技能最近的目标。
- Holy Relic 攻击命中时按 PoB 概率和冷却触发 Nova，玩家和召唤物回复只在 Nova 的 4 秒条件窗口内生效，存档保留剩余触发时间。未命中不触发。
- 修正图腾受击误读召唤物专属格挡与读档计时的问题。幻灵给召唤法术附加的物理伤害按具体 PoB 动作伤害效能核算。
- 普通词缀实际可生成池从 2,601 行提升到 2,111 行完整映射、490 行含未支持效果，其中 96 行部分映射。新增猛攻、附近敌人元素承伤、忽视敌人物理减伤三类精准属性。传奇有效词缀从上一轮 4,360 行增至 4,372/6,445。天赋属性行从 2,764 增至 2,767/3,072，新增攻击命中生命回复与诅咒技能魔力消耗效率。幽魂酸箭导入 PoB 的混沌每分钟伤害和 2.25 秒持续时间，在挂机战斗及读档后结算。
- 修正本轮全量回归的过期或错误测试夹具，包括主技能目录数量、Offering 自动动作所需的合法尸体/召唤物状态、统计页固定属性单位、图腾格挡规则和幻灵伤害效能断言。全量 `npm test` 为 **1,683/1,683**，`npm run check` 通过，`npm run build:single` 生成 11,127 KB 的 `dist/余烬纪元.html`。浏览器脚本检查 55 技能/变体展示、六类 Divine Sentinel 彩色光环、召唤死亡与补召、存档恢复以及 1440/390/320 像素布局，通过且页面/控制台/网络错误均为 0。
- 记录文件为 `work/current-goals-plan.md`、`work/current-integration-tests-final.log`、`work/summon-visual-browser-results.json` 和 `work/divine-sentinel-auras-stage.png`。PoB 其余未映射效果仍按源行追踪。当前 305 条天赋行、2,073 条传奇有效词缀行、490 条普通生成池词缀行和 24 条底材隐式需要继续按引擎消费者与具体规则逐项补齐，详见计划中的边界说明。

## 2026-12-17 · PoB 范围收缩与天赋事件效果

- 按用户确认后的挂机玩法边界，调整 PoB 接入计划：天赋、装备、技能和召唤物继续围绕当前自动战斗规则实现；空间路径、多目标弹道、缺少本地数值的幽魂动作、缺少技能或状态消费者的效果移出当前阻塞项。PoB 原文及未支持原因仍保存在导入数据中。README 的 PoB 链接和普通基底数量同步至当前数据，并生成传奇 2,071 条未映射词缀的逐行原文清单 `work/pob-unique-unmapped-live.txt`。
- 接入天赋 57651、12215 的攻击暴击加剧流血效果。两节点各增加 25% 几率，暴击攻击只对仍生效的流血掷一次合计概率，加剧后的流血按移动目标规则造成三倍伤害。
- 接入天赋 29381 的召唤物击杀猛攻。击杀归属到具体召唤单位后按 30% 概率给予该单位 4 秒猛攻，使其攻击、施法和移动速度提高 20%。玩家击杀不触发召唤物猛攻，计时通过存档读取继续。
- 三种手套的魔力费用返还效果已接入实际技能支付循环，不再进入未支持基底隐式统计。当前底材审计为 21 条未支持效果、分布于 18 个基底。传奇映射为 4,374/6,445，未映射 2,071 行、1,882 种不同文本。实时天赋审计为 2,771/3,072，未映射 301 行。刷新文件 `work/passive-unmapped-live.txt`。
- 验收：流血、召唤物猛攻、天赋映射、Onslaught 和三种手套魔力返还专项测试共 79/79 通过；`node tools/import-pob-tree.mjs --check`、`node tools/audit-pob-passives.mjs --unsupported` 和 `npm run check` 通过。`npm run build:single` 生成 11,174 KB 的离线版 `dist/余烬纪元.html`。
- 本次收尾复核：新增召唤物猛攻专项 6/6、天赋与速度显示等相关专项通过，PoB 树导入器 `--check` 及 `npm run check` 通过。完整 `npm test` 为 1,732/1,733；唯一失败是 `tests/pob-unique-importer-coverage.test.mjs` 断言当前传奇映射数量应为 4,372，生成数据实际为 4,374，属于既有传奇数据覆盖计数，与本次天赋无关。隔离浏览器完成新角色创建和游戏页面检查，控制台错误为 0；猛攻剩余时间面板文本由专项测试验证。

## 2026-12-17 · 三件传奇的条件球体效果

- 接入 Death's Hand 实际眩晕后的 30% 暴击球、Oro's Sacrifice 攻击实际点燃后的狂怒球、Replica Oro's Sacrifice 攻击实际冻结后的耐力球。异常效果只在有效施加分支结算；既有点燃 DoT tick 不重复触发。玩家反击造成的眩晕和点燃也走同一条件球结算。
- 三条词缀已在唯一导入器精确映射并重生成 `pob-unique-data.mjs`；覆盖成功/失败、30% 概率边界、未触发边界、既有异常、球体开关和上限、换装、存档读取及确定性 RNG。
- 验收：条件球专项 8/8；球体、异常和传奇相关专项合计 58/58；`node tools/import-pob-uniques.mjs --check` 通过；`npm run check` 通过。并行共享的 `randomChargeOnKillChance` 充能逻辑予以保留，未改变其他传奇词缀。无剩余实现 TODO。

## 2026-12-18 · PoB 并行任务合并与继续接入

- 三个独立会话已完成 #544 图腾易伤、四条格挡冰缓候选和三条插槽技能费用/耗魔获球词缀。格挡冰缓专项源审计发现 PoB 没有提供词缀强度，故撤回未经证实的 20% 冰缓运行时实现，保留四条原始词缀数据与未映射状态。
- 接入 Brain Rattler 5% 双倍伤害、The Halcyon 30% 冻结持续时间、Southbound 100% 冻结持续时间，新增实际装备和战斗测试。
- 新增单手武器 +2%、双手武器 +4% 的技能光环伤害词缀。只在相关光环启用时生效，按光环效果缩放，玩家获得完整值，友军按已有覆盖率结算。相关词缀、玩家光环、召唤物和图腾测试全部通过，普通词缀导入检查通过。
- 全量测试 1,887/1,887、npm run check（370 个模块）和普通词缀、传奇、天赋、幽魂导入器 --check 均通过。隔离浏览器新建女巫并挂机 60 秒，击杀增长，页面与控制台无错误；创建页和挂机战斗截图已查看。
- 正在处理流血敌人武器专属斩杀词缀，先将每次攻击与实际武器对应，保持双持条件和流血门槛准确。候选审计还确认护体词缀原文只有概率，未确认单次获得护体层数；当前引擎只支持辅助宝石的固定护体，故暂不把装备词缀近似接入该计时器。

## 2026-12-19 · 当前版本生存模式流程验收
- 生存模式专项、报告专项与构筑分享专项合计 49 项通过；覆盖新角色默认 `normal`、`normal/blood/mind/ward/void/siphon` 目录、模式资格、暂停与复苏规则、属性结算、战斗与离线一致性、读档校验和构筑导入导出。
- `npm run check` 通过，`npm run build:single` 成功生成 `dist/余烬纪元.html`（脚本 11184 KB，样式 148 KB，合计 11335 KB）。
- 全量 `npm test` 运行 1926 项，1924 通过；已将三处仍按旧自动生效规则编写的 PoB 防御/回复、天赋预览和战吼支付断言改为显式选择当前生存模式。剩余两项失败来自本任务范围外的追猎奖励一致性与插槽战斗数值夹具。
- 使用 `webapp-testing` 的本地服务与 Python Playwright 检查 `work/survival-browser-check.py`：新建女巫的 `normal` 默认值、技能页六模式卡片、有效血祭天赋解锁与界面切换、资源保持、构筑导出 `survival` 字段、战斗入口及战斗中禁切换均通过；桌面/390px 页面无横向溢出，控制台、页面和网络错误均为 0。截图和报告在 `work/survival-browser-*.png`、`work/survival-browser-check.json`。

## 2026-12-19 · 被动点预算与角色三围
- 按本地 PoB 3.29 对齐等级和剧情被动点预算。等级 2–100 累计 99 点，Act 1–10 首通累计 23 点，默认全杀盗贼奖励 1 点，完整预算为 123 点。剧情首领首次击杀、重复击杀、在线与离线结算、主树与星团共享预算及超支存档校验均有专项覆盖。
- 角色档案在当前迁移后的 characterMarkup/renderCharacterPage 架构中局部接入独立“基础属性”区块，显示最终生效的力量、敏捷、智慧。保留迁移会话的 section.character-attributes / attribute-grid 结构，并同步测试断言。桌面三列与 390px 手机视图无横向溢出，控制台错误为 0。
- 相关专项 43/43 通过，npm run check 通过，单文件构建包含版本 11、三围结构和 123 点文案。全量 npm test 为 1919/1925。剩余 6 项属于现有追猎满包补偿、PoB 生存模式测试夹具、PoB 属性接入后的决斗者伤害断言和天赋预览夹具，与本次被动点和三围改动无关。

## 2026-12-20 · 荒野资源显示与 EB 结算
- Original prompt: 要在荒野探索页面，实时显示玩家的生命、魔力、护盾，模仿poe1的显示方式。魔力保留要正确显示。还有，护盾的消耗要正确，比如天赋点了eb等
- 已在荒野战斗台接入生命、魔力与护盾的实时资源球。预留区按 fullLife/maxHp 与 maxMana/manaCap 计算，标明保留数值。
- 已给女巫「借星之债」保留现有 Borrow Light 本地效果并追加 EB。EB 技能费用按护盾后魔力拆分，受击时仅心灵升华分给魔力的部分能被护盾吸收，充能速度减半。
- 新增 EB 费用、承伤、充能及生存报告专项测试。核心专项已通过，survival-report 旧夹具已改为按 EB 的真实承伤池断言。全量测试和浏览器验收待完成。

## 2026-12-21 · 荒野资源显示与 EB 结算收尾

- 修正当前天赋树新增 EB 基石后仍按旧 48 个核心编写的四处测试夹具：当前基石核心为 49 个，EB 节点通过 passiveEffects 参加通用审计，“大天赋”搜索结果为 453。受影响的天赋、构筑和深度专项 44/44 通过。
- 全量 npm test 为 1922/1922，npm run check 通过（380 个模块），npm run build:single 成功生成 dist/余烬纪元.html（脚本 11185 KB，样式 151 KB，合计 11339 KB）。
- 真实 Chrome 浏览器专项 work/resource-hud-browser-check.mjs 通过：桌面和 390px 手机视图显示生命、魔力、护盾三颗资源球；魔力 420/420、最大魔力 701、保留 281；EB 实际施法后护盾 40→35、魔力保持 420；刷新后 EB、保留数值和资源状态均保留；页面、控制台和网络错误均为 0。截图为 work/resource-hud-desktop.png 与 work/resource-hud-mobile.png，报告为 work/resource-hud-browser-check.json。
- 已人工查看桌面、手机和官方 develop-web-game 客户端截图。官方客户端运行成功，输出 output/web-game/shot-0.png 与 output/web-game/state-0.json。本任务范围无剩余实现 TODO。

## 资源球与角色档案 UI follow-up completed
- 荒野探索资源 HUD 改为场景内左右两颗无文字资源球：生命与魔力。保留数字通过 aria 属性提供给辅助技术，球面不再渲染可见说明文字。
- 普通能量护盾显示在生命球；分配 EB 后显示在魔力球，并保持保留魔力只限制可用魔力、不被护盾支付借用。
- 角色档案页增加生命、魔力、护盾三条实时进度槽和数字，保留魔力用斜纹段显示；等级经验仍在三条资源槽之后。
- 专项浏览器验收通过：EB/普通护盾位置、施法消耗护盾且魔力不变、保存读取、桌面/390px 手机布局、无资源球文字、角色档案三槽，零控制台错误。截图保存在 work/resource-hud-desktop.png、work/resource-hud-mobile.png、work/resource-hud-character-desktop.png、work/resource-hud-character-mobile.png、work/resource-hud-normal-desktop.png。
- npm run check 通过（380 个模块）；npm test 通过 1922/1922；npm run build:single 成功生成 dist/余烬纪元.html。
- 本轮没有新增依赖；本地服务使用 5181 端口，仅用于验收。

## Resource orb vertical alignment follow-up
- 用户反馈资源球遮挡荒野场景底部进度文字；将 HUD 整体上移约 30px，桌面使用 `clamp(58px,13%,82px)` 底部间距，540px 以下使用 56px。
- 桌面与 390px 手机截图复查通过，区域遭遇和距首领文字均完整可见；资源球逻辑、EB/普通护盾位置和无横向溢出专项验收再次通过，零浏览器错误。

## 2026-12-21 · 主动与持续技能石补全执行
- 用户要求执行“主动与被动技能石补全计划”。按 [AGENTS.md](AGENTS.md) 仅做当前格式，不添加旧存档兼容。已读取 `develop-web-game` 技能，后续 UI/游戏交互验收需跑指定 Playwright 客户端并查看截图和状态。
- 基线 `npm test` 1925/1925 通过，`npm run check` 检查 380 个模块通过。
- 本地 PoB 源目录无可解析 Git HEAD；扫描 `Gems.lua` 和 `Skills/*.lua` 共 11 个源文件，并按 SHA-256 固定。`Gems.lua` 有 822 条宝石记录、578 条授予主动效果；559 条为主动/持续候选（516 离散动作 + 43 持续/保留），19 条为辅助与主动效果混合项。项目现有映射为 82/578，持续/保留候选为 3/43。
- 完整初始逐条矩阵：`work/skill-gem-coverage-baseline.json`；审阅摘要：`plan/技能石覆盖基线.md`。项目当前 78 个 `SKILLS`、55 个召唤技能定义、82 个 `SUPPORTS`、128 个等级表；`node tools/import-gem-levels.mjs --check` 通过但只覆盖显式配置目录。
- 步骤 0 两个只读子 agent 已完成；步骤 1 已固定源清单、类别边界和 559 个目标候选。继续实现时按步骤 2 的数据契约分线；PoB源中多目标/地形/尸体/召唤物目标按本作适配规则逐项判定，不能静默跳过。
- 步骤 2 已启动 3 个独立子 agent：全量主动宝石目录生成器、召唤技能源覆盖审计、578 个主动效果等级数据导入。主会话独占 `engine.mjs`、`systems.mjs` 和 `app.mjs`；下一步统一目录 contract 并接入运行时。
- 召唤目录子 agent 已交付并复核：当前 55 个 CreatesMinion/CreatesSentinelMinion 主动宝石均有运行时映射；另外 6 个带 minion 标签但不创建单位的主动技能均有排除理由。`tools/import-minion-gems.mjs` 现按 metadata ID 守护全量覆盖，召唤目录专项 73/73 通过。
- 主动目录子 agent 交付并整合：`src/data/pob-active-gem-catalog.mjs` 记录 578 个 PoB source effects，明确分为 516 active、43 persistent、19 support-hybrid；204 条带源声明的 weaponTypes，另保留 11 个源 Lua 文件的 SHA-256。`node tools/import-pob-active-gem-catalog.mjs --check` 与 `tests/pob-active-gem-catalog.test.mjs` 6/6 通过。等级导入 agent 仍在工作。
- 复核发现五个自动主动技能（血肉/骨制/灵体祭献、黑暗交易、祭献之尸术）已有 `src/combat/allies.mjs` 完整调度与等级/费用/存档路径，且 `minion-aux-runtime`、`minion-automatic-actions`、`non-summoning-minion-skills` 15 项端到端用例全过；删除技能定义里失效的 `runtime-pending` 标记。主动目录与召唤目录生成检查通过。
- 等级导入隔离子任务已恢复，要求改用主工作区正式 catalog ID 与 metadataId 判重后复验；当前主工作区等级表仍是 128 项，不能据此宣称全量等级覆盖。两条只读审计并行生成 516 主动候选与 43 持续候选的逐条运行适配报告；独立主动直击候选适配模块也在实现中。

## 2026-12-21 · 技能石补全持续进展
- 等级导入器已按稳定的 PoB 目录 ID 重生，578/578 条目录记录都有等级来源或逐条解释的 8 项 PoB 缺表；level tables 570/578，persistent 43/43，support-hybrid 19/19。导入器检查与目录生成检查通过。
- 普通直击技能适配目录现有 6 条可运行项（冰霜新星、以太之刃、放血术、灵魂吸取、冰霜弹、熔岩之球）。修正等级导入器让所有正式直击适配按目录自动包含附加伤害效用，避免熔岩之球首次进入引擎时缺字段。新增 `tests/pob-active-runtime.test.mjs`，验证选中、训练成长、费用、附加伤害效用与实际击杀，1/1 通过。
- 持续技能覆盖注册表覆盖 43/43：3 个现有保留技能已实装、36 个仍缺具体运行机制、4 个按计划不算被动。新增生命周期测试覆盖 3 个已实装技能的逐级保留、属性不足/恢复、预算不足/恢复、状态效果与保存读取，6/6 通过。
- 全量 npm test 的首轮结果为 1940/1942。两项失败是新增 5 个直击适配和全量等级数据后仍固定断言旧数量；现已改成动态覆盖集，`pob-gem-cost` 专项与技能目录专项已通过。最终全量测试、静态检查、单文件构建和浏览器验收仍待执行。
- 当前重点：评估可纳入单体模型的普通被动光环效果；不支持距离、场地、地雷部署、触发链的内容保留源边界和具体缺项，不能以等级数据存在算作实装。

## 2026-12-21 · 主动与持续技能石补全验收
- 持续运行效果本轮补齐 16 颗 PoB 宝石并接入人物属性、战斗、预留预算、暂停/恢复、经验品质与当前存档状态；此前 3 颗召唤/Herald 持续效果保留各自生命周期。覆盖注册表总计 19/43 条有运行时，剩余 24 条逐项说明缺少机制或排除边界，不能视为全量游戏效果已经实装。
- 修复热情的法术暴击加成未进入最终暴击率，以及憎恨额外冰霜伤害按转换处理的问题；接入四种元素净化的可映射抗性品质效果。固定保留的活力、清晰、精准使用导入的 PoB 固定魔力数据。主动技能目录 578/578；等级数据 570/578，另 8 条缺失源表均有逐项说明。6 颗直接主动技能可成长并进入真实战斗；召唤技能覆盖另由 55/55 创建单位的宝石映射守卫核验。
- 最终验证：`npm test` 1,974/1,974；`npm run check` 检查 395 个模块通过；`node tools/import-gem-levels.mjs --check`、主动目录 `--check` 及主动/持续审计同步工具的 `--check` 均通过；主动适配和持续规则修复期间的专项回归通过，武器与存档集成 68/68；`npm run build:single` 成功生成 `dist/余烬纪元.html`（脚本 25,536 KB，样式 152 KB）。
- 隔离浏览器查看技能典籍：桌面卡片展示等级、保留、属性需求、当前效果和未适配机制；390px 页面无横向溢出（文档宽 375px），启用活力后显示角色等级/当前等级暂停原因，停用后状态复位。浏览器控制台错误 0。截图为 `work/persistent-ui-review/skills-desktop-viewport.png`、`skills-mobile-before.png`、`skills-mobile-enabled.png`。
- 目录审查 agent 交叉核对了 578 条目录、570 条真实等级表、8 个缺口、主动 81 有技能映射/435 无执行映射、持续 19/43 及 20 个缺机制加 4 个分类排除，计数一致。修复其发现的持续审计 JSON 旧字段将 16 个新增效果记作无映射、以及项目哈希过期问题，并新增 `tools/refresh-pob-persistent-runtime-audit.mjs` 保持运行注册表、旧字段与哈希同步。另新增 `tools/refresh-pob-active-runtime-audit.mjs` 更新主动适配状态和统计。运行规则 agent 发现的直击/DoT 消费问题、PoB 来源法术伤害加成、原生伤害类型和放血三层上限已修复；持续品质存档与魔力保留效率也加了组合专项。两项只读交叉审查均已完成，结论已处理。

## 2026-12-22 · 技能石覆盖证据复核
- 辅助目录生成器改为解析锁定哈希下的 PoB Gems.lua 与 Skills/sup_*.lua，保留 263 条 source identity、reqStr/reqDex/reqInt、等级行、支持资格、品质字段、费用与倍率字段。源等级表为 263/263，项目等级表当前映射为 47/263，其中 178 条当前辅助仍无项目映射，38 条按计划 deferred。
- 覆盖矩阵移除了通过项目源文件和测试文件字符串命中推断运行态的逻辑。矩阵使用结构化目录、显式 profile、消费者路径和具名行为断言。822 条源记录的阶段数为 780/38/4，当前有 128 条运行 profile，652 条 in-scope 记录仍有缺项。fail-closed 检查如实失败。
- 增加辅助源 catalog 和 47 条映射 profile 的专项行为断言。当前专项运行 55/55 通过，包含映射辅助、符文陷阱/地雷和覆盖矩阵证据检查。
- 全量技能石接入仍未完成。新矩阵指出 652 条当前技能记录缺少运行 profile、行为测试或单遭遇适配，其中 161 条还缺项目等级表。未运行或宣称通过最终 npm check、全量 npm test、单文件构建及完整 UI 验收。

## 2026-12-22 · 技能石源目录与覆盖守卫回归
- `npm test` 全量通过 1,981/1,981。`npm run build:single` 成功生成 dist/余烬纪元.html。`node tools/import-gem-levels.mjs --check` 与辅助目录 `--check` 均通过。
- `npm run check` 通过 401 个模块语法及此前数据导入检查，随后由 fail-closed 覆盖矩阵检查停止。直接运行 `node tools/check-gem-coverage.mjs --check` 也返回失败，报告 652/780 条 in-scope 记录缺少完整证据。缺口包括 652 条运行 profile、行为测试和适配证据，以及 161 条项目等级数据。
- 桌面与窄屏技能典籍交互验收尚未重跑。当前工作未完成原计划全量验收。

## 2026-12-22 · 技能石等级导入续作
- 扩展 tools/import-gem-levels.mjs 从已锁定的 PoB Skills/other.lua 读取技能等级表，并纳入 263 条辅助目录。现有源数据检查显示 578/578 条主动/持续记录都有等级表，删除了原来由遗漏文件扫描造成的 8 条错误缺表例外。
- 为召唤骷髅保留运行时 ID summon，并新增正式目录 ID summon-skeletons 的同源等级索引。全量辅助源等级均可由项目等级表查到。
- tests/pob-gem-level-coverage.test.mjs 现在核验 other.lua 和 578/578 主动等级源行。消耗覆盖测试同时列入全部辅助目录和召唤骷髅正式 ID。
- 辅助目录 --check、等级导入 --check 通过。召唤、等级、消耗和辅助专项 107/107 通过，单文件构建通过。
- 一次完整测试为 1,980/1,981，唯一失败是测试仍按旧的仅 47 个辅助映射推断等级表总数。测试现已改用完整目录与正式 ID 集合，针对性回归通过，完整测试需重跑。
- 当前覆盖矩阵为 822 条源记录、780 条当前记录，已无等级数据缺项。652 条仍缺实际 runtime profile、行为专项和单遭遇适配证据，覆盖守卫保持失败。阶段未完成。

## 2026-12-22 · 技能石基线刷新续作
- 修复基线刷新器的 Windows 路径处理，改用平台路径构造并将源路径统一为正斜线。刷新时对全部 11 个锁定 PoB 源文件校验 SHA-256，逐条核对 822 条源等级表与项目导入行数。
- 重生成辅助目录，现 263/263 条辅助均明确记录项目等级数据已导入。旧目录中“仅 47 条辅助等级已导入”的字段已修正。等级导入器和辅助目录 `--check` 均通过。
- 覆盖矩阵分别记录 `sourceHasLevelTable`、`sourceLevelCount` 与项目导入状态，并加入 822 条源表和项目表行数一致的专项断言。矩阵专项、PoB 等级专项和消耗专项合计 17/17 通过。
- 更新计划基线中的过时等级覆盖计数。当前为 822/822 源表与项目导入行匹配，运行证据缺口仍为 652/780。完整测试、`npm run check`、单文件构建及技能典籍 UI 交互仍待本轮最终复验。

## 2026-12-24 · PoB 主动技能增量接入
- 扩展武器伤害专项断言，验证普通 Leap Slam 与 Leap Slam of Groundbreaking 在宝石等级 1/20 的 PoB 武器倍率，并观察各实例进入自动战斗。`node --test tests/pob-active-runtime.test.mjs` 通过 14/14。
- 接入 Arc of Surging 的 PoB 闪电等级命中与 0.6 秒施法间隔。单目标适配每次施放结算初始命中一次，后续分裂和多目标空间路径列为差异。
- 主动运行专项通过 15/15，覆盖 Arc of Surging 的等级 1/20 来源命中、消耗数据及实际战斗推进。覆盖矩阵重建为 822 条总记录、780 条当前记录，未解决证据由 671 降至 670。
- 覆盖守卫仍失败，670/780 当前记录仍有未解决证据。此增量未完成技能石计划的最终验收，未运行全量测试。

## 2026-12-24 · 主动技能延迟结算与存档续跑
- 将主动技能待结算队列接入固定 0.25 秒战斗时钟。延迟段按来源施放快照继续结算，实例摘除时清理关联队列，延迟结算不会重复支付或增加施放次数。
- 增加主动事件消费和持续计时器处理，并为带计时器的存档数据校验实例、技能、期限、间隔、次数、资源池及来源快照。当前自动计时器行为专项覆盖 Orb of Storms。
- 新增 Vaal 火球延迟段存档恢复用例，和 Orb of Storms 计时器的在线续跑、读档一致性及损坏间隔拒绝用例。
- 增量验证：主动运行时 18/18、主动适配器 5/5、主动部署回归 4/4 通过；主动伤害来源专项 406/406 通过。测试均以 `--test-concurrency=1` 串行执行，未启动全量测试。
- 技能石覆盖矩阵及 `progress.md` 最终计数尚未刷新。822 条中 780 条当前接入的完整验收仍有大量缺口，技能石续作计划未完成，覆盖守卫未通过。

## 2026-12-25 · 技能石范围精选与 alt 分类修复
- 发现目录生成器把 213 条异形（Transfigured，effectId 带 AltX/AltY）误标为 base 计入 780 分母；用户拍板：Vaal 先做、异形先不做、位移类（Movement 标签 32 条）全部抛弃、触发/部署/保留辅助整类 deferred、Link/Pact/Portal deferred，后期多敌人预留空间坐标，尸体默认地图常驻当前地图普通怪生命值的虚拟尸体。
- 新增 `src/skills/gem-scope.mjs` 为唯一分类真相源，拆分 phaseStatus（可用性）与 completionStatus（完成分母）；生成器、矩阵、检查器、目录数据、测试计数全部改到新口径。异形保留可用不进分母，位移运行时入口移除（Leap Slam/Smoke Mine/Blink/Mirror Arrow 等测试与矩阵证据入口已删，Smoke Mine 移出持续效果目录）。
- 新口径：822 登记，completion in-scope 505、deferred 281、user-deferred 4、discarded 32。矩阵重算：已解决 85/505、未解决 420，守卫 fail closed。分母内 Vaal 53 条已解决 6 条；伤害 registry 371 条（分母内 198）仍未被矩阵消费，为下一步认领项。
- `work/` 基线不在仓库内，本次从已提交目录数据重建后重算矩阵；vendor PoB v2.67.2 与锁定快照不是同一源，不要混用重生成。引擎内 smokeMineBuff/blinkReadyAt 与位移不耗魔词缀成死代码，待单独清理。

## 2026-12-25 · 基线推送、Vaal 位移抛弃与死代码清理
- 精选口径改动已推送 GitHub main（远程 e5fe667，含辅助目录紧凑格式 5.6MB→3.0MB，生成器同步）。
- Vaal Cyclone、Vaal Lightning Warp 一并抛弃（skillTypes 无 Movement 标记，显式列入 gem-scope 抛弃名单）：分母 505→503，discarded 34，矩阵已解决 85/503、未解决 418，Vaal 分母内 51 条。
- 清理死代码：引擎 smokeMineBuff/blinkReadyAt/smokeMineSpeed、闪现共享冷却、位移触发冰缓地面、存档校验对应字段；位移不耗魔词缀取消映射；Arctic Armour 按常驻静止结算。

## 2026-12-25 · 矩阵认领伤害 registry
- 矩阵生成器消费 `POB_ACTIVE_DAMAGE_REGISTRY`：来源身份、字段消费者、具名行为测试（caseId 匹配）、单遭遇适配四项全对才认领。未解决 418→238，已解决 265/503（主动 221/273、持续 32/35、辅助 12/176、混合 0/19），Vaal 38/51。
- 伤害证据测试清理位移引用后 391/391 通过。剩余 Vaal 13 颗为光环类 8、Immortal Call、Breach、Rejuvenation Totem、Sacrifice/Temptation，待临时增益子系统。

## 2026-12-25 · Vaal 临时增益子系统，Vaal 全清
- 用户拍板：Vaal Breach 与 Sacrifice/Temptation 辅助先 defer（分母 503→500），其余按原机制，回复图腾伤害转移做。
- 新增 `src/skills/vaal-buffs.mjs`：Haste/Grace/Discipline/Clarity/Arctic Armour/Impurity×3/Immortal Call 限时增益，源数值、灵魂支付、到期、存档、免伤/吸收/无视抗性/ES 充能不中断全部接线；回复图腾（普通+Vaal）源回复与 40% 伤害转移。
- 矩阵认领后已解决 276/500、未解决 224，Vaal 48/48 全清。剩余：主动 40、辅助 162、混合 19、持续 3（Spellslinger/Automation/Autoexertion）。

## 2026-12-25 · 主动效果子系统，主动类清完
- 用户拍板：Detonate Mines/Conversion Trap/Devouring Totem/Convocation/Frozen Legion/General's Cry/Energy Blade/Wall of Force/Automation/Autoexertion defer；只做 Decoy Totem、烙印两颗、守卫增益原机制；持续类只做 Spellslinger。
- 新增 `src/skills/active-effects.mjs`：诅咒/印记/战吼/守卫/血怒/狂暴/寒霜之盾/力量符印/诱饵图腾/烙印召回/秘术烙印 32 颗限时效果，源数值、到期、存档、守卫吸收、强化攻击、敌人抗性/行动速度消费接线。自定义诅咒辅助 id 改名 curse-support-* 解除与 PoB 诅咒宝石撞 id。
- 矩阵已解决 308/490、未解决 182（辅助 162、混合 19、Spellslinger 1）。

## 2026-12-25 · 精选接入完成 490/490
- 辅助矩阵认领改走 consumer profile 全字段（mapped + notApplicable 逐条登记），混合 19 颗以授予技能事件测试为 distinct 行为证据。
- Spellslinger 实现：攻击触发连接法术、独立冷却。Automation/Autoexertion 按用户拍板 defer。
- `check-gem-coverage` 通过：822 登记、490 完成分母、0 未解决。`npm run check` 通过，单文件构建成功（53MB，Linux 需 ESBUILD 指向 linux 版 esbuild）。
- 已知既有失败（今天改动前已存在）：curse-combat「player death clears…」敌人恢复后为 null；gem-catalog 本地 PoB 源哈希 ENOENT。
- 剩余可选：多敌人预留字段、尸体默认 corpseLife 接线、全量 npm test。

## 2026-12-25 · 修既有失败
- curse-combat 死亡恢复：恢复结束 tick 不再 continue，同 tick 刷怪结算。
- gem-catalog：discarded 计数 32→34；本地 PoB 源缺失时导入器明确报错、哈希测试 skip。

## 2026-12-25 · 技能镶嵌界面按 PoE1 重做
- 旧版每孔列全部仓库宝石文字按钮。改为插槽图：彩色孔环、双列蛇形布局、金色连接线、宝石盘（辅助异形、等级角标）；点空孔选孔→点仓库宝石装入，点已装宝石卸下，文字只留详情条与 tooltip。

## 2026-12-25 · 全量测试修复（206 条失败）
- 三组并行修：缺本地 PoB 源改 skip、deferred/抛弃口径同步、旧投影测试改真实镶嵌、真 bug 数处（光环词缀、Pride NaN、活电重复触发、诅咒等级别名、装备授予辅助投影超限等）。
- 剩 preview-swap 回退语义等机制问题留用户拍板，见 work-notes 报告。

## 2026-12-25 · 用户拍板落地
- 换不兼容武器技能停用手动重镶，不自动回退；自定义旋风斩保留；Bodyswap of Sacrifice、Voidstorm、符阵（Trap/Blastchain Mine）defer，分母 490→487，覆盖 487/487。
- 面板攻击伤害去掉等级基础伤害，按 PoB 武器+附加口径。Combustion 对召唤保持合法；挂机节奏保持后期统一调。

## 2026-12-26 至 27 日凌晨 · 原版化收紧、传奇全接入、界面定版
- 口径再收紧：自创只留单机挂机玩法本身，装备/物品全原版不留占位；敌人特性、基石叠层、旧酊剂/反击、金币制作经济等自创机制删除。反击技能石整类删除（只留眩晕施放），技能分母 491/491。
- 传奇全接入：1047/1075 件进掉落池（28 件陷阱/地雷/位移/旗帜相关整件不掉），词条生效 6075/6445，未生效 248 条如实标注；守望之眼、传奇珠宝、传奇药剂 38、酊剂 4、基础通货 70 种进池。需单独机制的通货类别先不做、后期补。
- 经济改原版商人配方换通货碎片；商店弹窗卖技能石（四档定价待用户拍板）、装备锁定、点击拿起移动、行囊 4 页 12×8、仓库 12×20、铸造工坊按 PoE1 重做。
- 技能页定版：砖面只留图标+小数字，2×3 悬浮小仓库只有 6 个格子（无标题说明关闭钮），同技能仓库上限 6 颗，点选与拖拽均可装卸。
- 多批已按用户要求推送 GitHub 并打包，最新 build 链接 2026-12-29 05:03 过期，用户实机反馈未回。此前精选口径作废。待用户定夺：灌注/点燃/淬炼/裁剪维持删除否、Mightblood Ire 进池否、传奇珠宝中文名补否、追猎 3 件不独占口径、商店技能石价格、多敌人方案；女巫平衡金丝雀先不处理，平衡后面一起调。

## 2026-12-27 · 怪群抽象与掉落同步方案定版
- 用户反馈传奇掉率太低（约 5.6 万杀一件、首领约 2 万个一件、玩家 IIQ 为死数值、传奇全等概率）。拍板走怪群抽象：遭遇=一群怪、成员独立掉落、清群速度决定掉落流速；IIQ/IIR 分组叠加（玩家递减后与怪物固有/地图乘算）；传奇按社区档位表逐件加权、权重压缩。细化 plan 见 `plan/怪群抽象与掉落同步计划.md`，后续实施照此分阶段推进（阶段 0 档位数据与模拟基线起）。尚未动代码、未打包未推送。
- 同日追加定版：档位份额完全照社区权重（T5 54.3%…T0 0.005%），总掉率调到刷图 T5 约 10 分钟一件（传奇约 5.4 分钟一件、T3 约 50 分钟、T2 约 11 小时、T1 约 251 小时、T0 约 1810 小时，长尾接受）；新增档位自动出售与 PoE 过滤器导入（Hide=拾取后自动卖、Show=保留，T2 以上默认保护）。plan 已同步修订。
- 铸造界面核查：仍是旧布局（装备在上、70 种通货堆网格在下），PoE 式「装备居中、通货环绕」未做；逻辑层（可用判定/工艺台/揭露/腐化）齐全。已写 `plan/铸造界面PoE化计划.md` 待用户确认，未实施。

## 2026-12-27 · 怪群/掉落与铸造界面两 plan 实施完成（本地，未打包未推送）
- 掉落：社区档位表导入（600 件，池内对上 557/1047，未对上默认 T3，法血/猎首 T0、白袍 T3）；IIQ 词缀接线与 IIQ/IIR 分组叠加；首领固有数量 +400%/稀有 +300%；传奇份额基数 2.8%、档位份额照社区权重；怪群抽象（先打主怪、范围额外伤害清随从、封顶 2.5、首领不吃、经验/击杀触发按场）；每成员装备/通货掉落；档位自动出售（默认 T4 及以下）与 .filter 导入（Hide 拾取后卖、Show 留、Continue、不支持报告不误卖、T2 以上默认保护）；日志汇总、战斗存活点、设置与面板口径、BALANCE.md 更新。模拟刷图 T5 约 10 分钟、首领传奇 2.30%，远古石约 4.8 小时自然节奏只报告。
- 铸造界面：装备居中、70 种通货四边固定方位分组（覆盖测试断言无遗漏无重复）、单击使用、贵重确认、Shift 连用整组确认一次、词缀变化高亮、工艺台/揭露/腐化页签、地图加工复用简化舞台、移动端横向滚动与无障碍标签。
- 截图验收：本机无头 Chrome 被 Hatch WebGL 域策略拦截（`Hatch WebGL domain policy is required for browser startup`），桌面/移动截图未能在本环境生成；需实机或可启动浏览器环境复核铸造舞台与移动布局。
- 遗留：剧情解析模拟 T5 约 28 分钟略慢于计划带；过滤器只支持条件子集（HasExplicitMod 等不支持块不命中）；传奇珠宝/药剂/酊剂未纳入社区档位表；个别最新列档位与尘值口径冲突（如 Varunastra T0）按最新列记录，待用户决定是否改口径。
- 全量测试（2026-12-27 本地）：3316 项，3090 通过、160 失败、66 跳过。抽查失败多为实施前已存在（在 c54ad81 基线复现：active-effects、click-move、cluster、combat-desk、corruption、custom-economy、deployment、donor、dot、experience、five-support、gem 覆盖等）；本轮新引入并已修复：怪群存活数上限、掉落规则/品质出售/离线快刷/远古石档位/地图势力掉落测试口径。`npm run check` 563 个模块语法通过，后因本地缺 `PathOfBuilding-dev/src/TreeData/3_29/tree.lua` 在导入器检查处 ENOENT（既有环境缺口）。
- 2026-12-27 定版批（本地未打包未推送）：过滤器 Show 保留不再被稀有度自动出售覆盖（自动出售统一一条判定）；首领节奏剧情每 20 场/地图每 40 场（远征/裂隙保持 10），非首领金怪 12%/魔法 30%/普通 58%，模拟剧情传奇约 8/9/15 分钟（1/34/68 级）、刷图传奇约 5 分钟 T5 约 9 分钟、MF 传奇约 2 分钟 T5 约 3 分钟，只报告不回调；掉落只到 3.19（3.20+ 传奇装备 145 件、传奇珠宝/药剂、酊剂整类、技能石 95 颗剔除获取入口，名单 src/data/version-exclusions.mjs，Wiki 时间线核版本；装备池 902 件、池内 T0 14 件；已有存档不强制删除、酊剂系统保留）；AGENTS.md 新增 3.19 口径与池内词条全生效硬规则。
- 2026-12-27 全量分组实跑（331 文件，engine.test.mjs 600 秒超时未完）：3221 项，2966 通过、190 失败、64 跳过（修前 progress 记 3316/160/66，含 engine）。本轮已修 b 类过期断言约 25 项（掉率/首领节奏/地图40场/3.19池/酊剂封入口/界面文案/怪群稀有度夹具）并复跑受影响组 78/78 通过；剩余失败绝大多数为既有 pob-*/召唤/宝石运行时数值不一致（抽查 pob-defensive-cores、mana、experience、strategy、dummy 在改前 HEAD 同样失败），登记待后续逐组修，未改断言掩盖。engine.test.mjs 单文件超过 10 分钟，建议拆分或提速。

## 2026-12-27 · 传奇词条用户拍板批实施（本地，未打包未推送）
- 完成 40 条真实现，未生效池内 142→102（注册表全量生效 6118→6158、未生效 205→165）：体积大小 4（数值+渲染缩放）、插槽宝石作用域 6、宝石等级/品质 3、授予/触发 12、球类 5、左右戒指/对戒复制 5、召唤物特殊 5；奉献地面增益按用户拍板常驻（妥协注明，3 条原本已标注生效只改行为）。
- 顺带真实现此前标注生效但实为估算/死键：Storm Secret 频率与自伤、Herald of Thunder 风暴本体、召唤物 ES 充能、Dialla 绿孔品质审计误判修正；删除 Chains/Profane/Storm 三处估算顶替规则。
- 机制问题暂留 3 条待用户拍板（不假装生效）：Surgebinders/The Highwayman 击中偷球（敌人无球系统，需先定敌人得球规则）、Shackles of the Wretched 死亡给盟友狂怒球（死亡盟友解散+复苏 8 秒>球 4 秒，给球必过期）。
- 选定口径待确认：Hateforge 怒气消耗向上取整且不耗储存次数、Siegebreaker 地面持续 4 秒、石化雕像施法时间未单独建模且叠层随石像消失、Ashes 品质含辅助宝石、Kalandra 左右位条件按所在槽求值、骷髅持武器快照召唤时冻结、Shavronne 左位 Zealot's Oath 转 ES 未挡。
- 专项测试 tests/unique-approved-batch-20261227.test.mjs 28 项全过；相关回归组 151 项 148 过（B9 珠宝为既有失败、计数断言同步 205→165/6118→6158），ally/equipment/pob-uniques 组 84 项 77 过、7 失败与改前 HEAD 逐项相同（既有）。

## 2026-12-27 · Shackles of the Wretched 整件实施（本地，未打包未推送）
- 七条全生效（注册表生效 6158→6159、未生效 165→164）：诅咒反射修到原版口径（只认手套插槽、亵渎光环不反射、触发/Hextouch/Bane 联动、增效生效而 less 修正与首领减半不作用于反射、等级行数值、完整时长）；异常免疫窗口核实为被施加后 3 秒起算（既有实现正确）；死亡给盟友狂怒球双向通：玩家穿死亡记录待发、复苏后盟友重召发放（计时从发放起算，无盟友作废），活化守护穿（快照含手套全局词条）死亡给玩家+其他盟友。盟友狂怒球通道新建（上限 3、4 秒共享计时、每球 4% more 伤害与 4% 攻速/施法）。
- 专项测试 tests/shackles-of-the-wretched.test.mjs 6 项全过。

## 2026-12-27 · 传奇词条空间/敌人细分/药剂奉献聚焦/零散批实施（本地 lane-spatial，未打包未推送）
- 完成 43 条真实现：空间/位置 29（击退 4 条用户拍板不做、保持标注整件不移池）、敌人类型细分 6、药剂/奉献/聚焦 3、其他零散 5（钓鱼 1 条不做）。池内未生效 102→59；注册表全量生效 6159→6203、未生效 164→120（审计两命令已重跑，work/ 产物未提交）。
- 抽象口径（用户拍板，逐条映射写进 plan/传奇词条未生效清单.md）：箭矢轨迹/溅射/扩散走怪群范围倍率通道 packExtraMultiplier（穿透/连锁/分叉/分裂每目标 +0.2、全额溅射 +0.5、50% less +0.25，封顶 2.5，首领不吃，返回走 25% 几率期望）；逃跑=行动暂停+距离拉远+伤害减半（首领免疫）；光照按 ES 比例；近身按 enemy.distance（≤10 单体投射物不命中，首领战逼近后投射物失效为抽象真实后果）；敌人来源分类（幽灵/动物/构造/人形+投射物份额）进承伤结算。
- 新系统：聚焦（自动施放、buff 4 秒、冷却 8 秒不恢复于 buff 期、CDR 专用键）、敌人来源标签（src/combat/enemy-source.mjs）、奉献按类型分槽、召唤喝药扣充能、盟友奥术涌动/低语状态。
- 顺带真实现此前标注生效但无真通道：Mark/Chains 溅射主行、Lioneye's Vision 穿透、Mother's Embrace 药剂持续、Sire of Shards 圆圈投射；删除 Reach 返回/连锁、Fury Valve 分裂、Hyperboreus 聚焦 CDR 通用冷却等估算顶替；Iron Mass 三倍加近期主手击中门控（此前无条件）。
- 专项测试 tests/unique-spatial-batch.test.mjs 24 项全过；相关回归（registry/b8/approved/flasks/warcry/ally/loot/pack/defense 等）失败均与改前 HEAD 逐项相同（既有：B9 珠宝、Dark Pact、Ravenous Horde、猛攻掷骰、战吼存档），计数与旧断言已同步新真相。
## 2026-12-27 · 传奇特殊规则批实施（本地 lane-special，未打包未推送）
- 完成 38/46 条真实现（48 条中钓鱼 2 条按拍板不做）：注册表生效 6159→6197、未生效 164→126，池内未生效约 101→63。关键石类按原版：Everlasting Sacrifice 满盾跃变牺牲、Shared Suffering 施加并移除自身异常、Supreme Decadence 药剂生命回复 30% less 且同量回盾、Eternal Struggle 双异能阶位/支配/15% 斩杀。
- 新建通道：盟友元素异常（敌人命中盟友施加、Sign 重定向玩家、Garb 行动速度下限）、Cane 揭露词缀生成、Greatwolf 魔符附魔池 35 条、Eternal 异能阶位生成（旧存档三件缺字段读档时按物品身份确定性迁移补齐）、Rigwald 爪天赋徒手过滤、Varunastra 技能/天赋类型、Dawnbreaker 近期火焰承伤、Ryslatha 物理范围重塑、Extractor 给敌人增益（下一波模型）。
- 剩余 10 条保持标注：钓鱼 2（拍板不做）；缺系统 8（玩家被阻碍无来源 2、敌人吸魔无魔力池 2、移动流血无移动状态 2、盟友魔力回复无魔力池 1、知识卷轴无鉴定系统 1），逐条缺什么见 plan 清单。
- 口径待确认：Cane 自动揭露无三选一界面且 Catarina 专属池缺数据；Greatwolf 附魔版为 3.29 改版与 3.19 口径冲突（按仓库数据实现）；Eternal 项链异能隐式数值池缺数据只存阶位；Perquil 盟友幸运按 0.9-1.1 掷值模型；Extractor 混沌之力时长按玩家版 10 秒；Garb 下限对冰冻也生效。相邻假生效登记：Plume 非暴击 -80% 映射估算、Xoph 燃烧全穿透映射多给投射物。
- 专项测试 tests/unique-special-batch.test.mjs 26 项全过；注册表测试计数同步更新。相关回归：unique/auras/ally/ground/flask/gem/warcry/passive 组失败均为改前 HEAD 既有（warcry 计时、Widowhail、pob-uniques 数项逐项对照相同），本批引入的 3 项（注册表计数、冰缓效果旧夹具、特殊件显示行数/阶位掷值上限）已修。

## 2026-12-27 · The Infinite Pursuit 流血三条接线 + 全池按装备审计（本地，未打包未推送）
- 流血时不能被中毒/不能被眩晕/移速+20% 真生效：条件通道此前已产出 poisonImmune/stunImmune/movementSpeed，但眩晕结算只认 cannotBeStunned、自中毒通道（Apep/Golden Rule）不查 poisonImmune，属假生效；本批眩晕判定加 stunImmune、自中毒两通道加 poisonImmune 守卫，移速进面板与 packLead 清图通道，词条中文说明补齐。
- 「移动时流血消退慢 75%」用户定版不做：条件通道真零冒充已接线已拆除，改回未生效标注。池内未生效 20→21 条、涉及 17 件；注册表全量生效 6241→6240、未生效 82→83。
- plan/传奇词条未生效清单.md 新增「按装备清单」：17 件逐件中文名/英文名、未生效/总条数、中文说明、类别，与注册表对账；漏报原因已登记（审计按条件通道产键判已接线，未核下游消费）。
- 专项测试 tests/infinite-pursuit.test.mjs 4 项全过。

## 2026-12-27 · 陷阱/地雷/旗帜三大系统实施（本地，未打包未推送）
- 技能分母 491→524（恢复 33：主动 19 + 辅助 14，含 Swift Assembly；alt 变体 18 进 deferred completion，discarded 93→42）。≤3.19 陷阱/地雷/旗帜主动与辅助进商店/掉落池；Smoke Mine 位移继续排除，Bloodsoaked/Locus/Invention 靠 version-exclusions 挡获取，alt 不进池。
- 陷阱：投掷 1 秒时钟、上限 15+stats/辅助、超限移除最旧、0.25 秒触发对群范围伤害吃范围倍率清随从；Trap/Multiple/Cluster/Advanced/Charged/Trap and Mine Damage/Swift Assembly 接线；Bear（减速+陷阱地雷承伤）、Conversion（倒戈，首领免疫）、Siphoning（回复+持续伤害）按源行实现；触发/投掷钩子 stats 键驱动得球回血回盾相位。
- 地雷：阈值设置 s.mineDetonateThreshold（默认 5），可选上限=当前上限（15+stats.mineLimit+辅助），单次多颗时档位为单次颗数倍数封顶上限，上限变化自动压档；设置页档位下拉。连锁按放置顺序，Blastchain 每颗 prior +5% more（源行），High-Impact 双倍几率、Charged 得球、Minefield、Detonate Mines 主动引爆。
- 旗帜：三旗插旗消耗全部英勇（上限 50），光环数值读源行并按每点英勇放大效果/范围，持续到消失；英勇按场结算（普通每成员 1/魔法 2/稀有主怪 5+随从/首领 20），插旗期间默认不涨，Perfidy 两词条（placedBannerGainValour/valourGainPct）接线；Mutewind 号召改真 Call to Arms；Assailum 狙击阶段（0.8 秒/阶段、6+2 阶段、每阶段触发技能 +128% more、0.05 秒冷却）。
- stats 契约键全部真消费（trap/mine 伤害/投掷/上限/持续/冷却回复/额外颗数、valourGainPct、bannerEffectPct、bannerDurationPct）。
- 与原版不一致/抽象口径：陷阱触发延迟固定 0.25 秒；英勇按场结算非逐杀；旗帜只做插旗光环未做携带光环，范围放大走怪群范围倍率；Conversion 被转化敌人仍可被玩家伤害（单血池）；冷却陷阱充能次数未建模（仍单冷却）；辅助地雷无每颗保留魔力（原生地雷保留不变）；Snipe 自动蓄满释放。
- 专项测试 tests/trap-mine-banner.test.mjs 8 项全过；旧陷阱/地雷 skip 测试恢复（active-deployment、pob-mine-runtime）；覆盖矩阵重跑 524/255/1/42 零未决。全量套件 1500 秒超时未跑完（1463 过/63 失败，抽查失败与改前 HEAD 相同为既有）。

## 2026-12-27 · 传奇装备恢复批：陷阱/地雷/旗帜 13 件恢复进池（本地，未打包未推送）
- 候选 13 件全部真接线恢复，无一落选：Fencoil、Mirebough、Tremor Rod、Kongming's Stratagem、Jaws of Agony、Curtain Call、Perfidy、Tinkerskin、Architect's Hand、Slavedriver's Hand、Machina Mitts、Deerstalker、Sunblast。池 902→915 件（1075 − 13 位移 − 149 件 3.20+ + 2 重叠）；注册表生效 6240→6285/6445、未生效 83→79、不做系统 63→22（只剩位移）；池内未生效 21→18 条、17→15 件（击退 4、钓鱼 3、击中偷球 2、缺系统 8、移动消退 1）。已砍系统 3 条（Mutewind 号召、Assailum 狙击两条）标完成。Hand of the Lords（3.27）/The Arkhon's Tools（3.26）继续版本排除，位移 13 件继续排除。
- 接线：插槽辅助授予走通用注入（Cluster Trap 单数别名补齐）；unique-effects 新增陷阱/地雷契约键规则并防条件通道顶替；Jaws 授予 25 级熊陷阱自动施放（冷却/伤害读源行、减益同主技能陷阱通道）；Kongming 陷阱触发 Fog of War 致盲 4 秒；Curtain 属性门槛 final 阶段求值并反映每投颗数/阈值；Architect 5% 几率均匀额外 1–4 个；Sunblast +2 陷阱、不能被敌人触发改到期触发、随机落点怪群抽象不改数值；Slavedriver 生命代替魔力+范围+随机球；Machina 地雷偷取进真偷取管线、未引爆每秒掉暴击球；Tinkerskin 触发回血 100/回盾 50/相位/狂怒球；Deerstalker 投掷移速窗；Tremor Rod 引爆两次（第二轮立即、blastchain 计数重置）；Assailum 狙击阶段上限读装备词条。
- 顺带修两个真问题：陷阱/地雷得球键未注册为球来源导致球系统对陷阱地雷构筑不启用（Charged Traps/Mines 辅助得球一并折叠进契约键、旧存档补默认值）；Sunblast 到期触发被部署过期抢先永不触发（部署寿命加一个触发延迟宽限）。Perfidy 探针异常查清为力量需求未达被卸装，非接线问题。
- 档位：照社区权重确认 10 件（Fencoil/Jaws/Deerstalker T5、Kongming/Curtain T4、Tremor/Perfidy/Tinkerskin T3、Machina/Sunblast T2），Mirebough/Architect/Slavedriver 未对上社区表默认 T3 已注明。
- 专项测试 tests/unique-trap-mine-banner-restore.test.mjs 9 项；相关组（trap-mine-banner/unique-line-registry/unique-era-pool/version-exclusions/专项）32 项全过（改前基线 23 项 1 失败为注册表计数过期，本批消除）。

## 2026-12-28 · 先祖图腾恢复 + Far Shot 弹幕无散射（本地，未打包未推送）
- 先祖卫士/先祖保护者按 3.19 端点加回：目录/等级表（中间级线性插值）/运行时/商店掉落全通，技能分母 524→526（覆盖矩阵 824 行零未决）。卫士范围重击 110–166% 武器伤害、90% 基础攻速、增益 (8–18)% more 近战；保护者打击 90–180%、增益 (10–20)% more 攻速；持续 12 秒、放置速度 +50%、增益存活生效不叠加（取最强）。
- 酋长 Tukohama 接线：先祖增益效果 +100%（卫士 18→36%、保护者 20→40%）、图腾伤害 2% 偷取生命给玩家（按图腾自身伤害结算，拆除旧的玩家生命偷取折算）；激活范围 +100% 怪群抽象无距离模型，如实保留未生效标注（升华标注 7→5 条）。
- 死眼 Far Shot「Projectile Barrages have no spread」按额外命中实现：弹幕技能/弹幕辅助时额外投射物不再摊怪群（packMultiplier 剔除该份额），份额转为领队额外命中；首领单体本就全命中。
- 专项 tests/ancestral-totems.test.mjs 8 项全过；相关回归除 trigger-totem-supports 弩炮 1 项为改前 HEAD 既有失败外全过。剩余标注：Tukohama 激活范围、两图腾品质效果（任务未给数值，未编造）。
- 追加 UI（用户截图）：装备悬停卡孔数文字（「2孔 绿—红」）全删，改为图形孔位（孔色+金色连接线+已镶宝石盘，复用技能页样式），所有装备悬停/详情统一，行囊列表与格子 title 同步去孔数文字；传奇悬停卡去掉重复英文名行与「掉落物等·常规掉落」整张卡，图鉴悬停（legendDetails）同步去英文名与掉落物等。专项 tests/equipment-hover-sockets.test.mjs 2 项全过。
- 追加投射物辅助审计（用户截图多重投射物）：源数据逐颗核对无误（低阶多重 +2/-6%/魔力130%、多重 +4/-26%/150%、齐射 +2/-3%/130%、高阶齐射 +4/-21%/150%、箭矢新星 +4/-16%/150%、弹幕辅助 +4/-44%/200%、散射 +9%/130%、连锁 -11%/140%，20级）；真 bug 是结算：额外投射物被当完整重复命中领队（segment + repeats 两处），多重领队伤害约 6 倍还摊怪群。修后领队只吃一发带惩罚的命中，额外投射物按每颗 0.25 份额摊怪群（与死眼无散射口径一致，拓扑转化技能除外）；弹幕辅助攻速惩罚（每投射物攻速时间+10%）此前未生效，现接 interval（5 发 +50%）。高阶散射/高阶连锁为 3.28 版本排除、觉醒版不进池。专项 tests/projectile-supports.test.mjs 3 项全过，旧 segment 断言同步新口径。
- 追加平衡定版：剧情隐藏 IIR 去掉（loot-tuning 参数/函数、引擎叠加、模拟脚本同步删），怪物经验降到 1/5（monsterXpFactor=.2 进 experienceRewards，在线/离线/技能经验一致）。模拟重跑：剧情传奇间隔约 2→4 分钟、T5 约 4→7 分钟。BALANCE.md/AGENTS.md 总账同步，pack-loot 测试更新。
- 追加通货审计（用户实机：25 级只有 2 棱镜 11 后悔、卖装备所得不进铸造页）：每成员通货期望本身不低（20 级区域每 1000 成员改造约 17、蜕变约 12.5、混沌约 2.8、后悔约 1.8、棱镜约 0.6；在线 10 分钟实测通货 200+），出售/自动出售/批量出售与铸造页同读 s.currency 一份账（碎片 20 合一）。真根因：离线结算 estimateOffline 只发装备不发通货，挂机离线时间越长铸造库存越空。已修：离线按成员数×数量倍率结算通货掉落并在离线报告显示，装备期望同步成员模型。专项 tests/currency-income.test.mjs 3 项。

## 2027-01-01 · 装备孔与镶嵌技能石尺寸（进行中）
- 用户要求：孔与连线整体放大，镶嵌技能石不被缩小。已先记入 docs/边界.md。
- 核实 873 张真实技能石图均为 48×48；当前孔板图仅 7–23px，缩放来自 styles.css 各模式 --sock 上限与 gem-disc 的减 11px 公式。
- 后续用户已拍板允许整体缩放且不得越格、小屏缩放更多，并反馈原尺寸过大；最终采用共用孔板按装备格宽高等比适配，孔圈/宝石显示比例收小，未改变装备占格。此处早期待拍板状态已结束。

## 2027-01-01 · 多主动技能 CPU 与动画卡顿修复
- Edge 单文件多主动场景复现：15.26 秒采样内脚本执行 10.99 秒，帧间隔 p95 199.9ms、最长 750ms；主要热点为 ES2017 对象展开辅助函数与无消费条件变化触发的整套装备面板重算。
- 单文件构建目标改 ES2020 保留原生对象展开；withGemContext 只暂存/覆盖实际主动与辅助键并 finally 还原，避免每次复制整个技能目录；无辅助/无条件词缀的面板不再因未消费的满血、距离、燃烧等条件变化失效。真实条件辅助和装备词缀仍刷新，战斗频率与数值未调整。
- 最终同 Edge、同一多主动角色 15.21 秒采样：脚本执行 1.11 秒、主线程任务 3.12 秒、帧间隔 p95 16.8ms、最长 183ms；仍有 6 个 137–176ms 长任务，均来自 advanceGame 遭遇/状态变化后的重算，未测到超过 30ms 的 save/updateLive。前后采样分别来自修改前快照和当前工作区，怪物规则正在并行修订，击杀数不作性能或平衡对照。
- 新增 tests/multi-active-performance.test.mjs 5 项：重复实例等级/品质独立、上下文还原、裸主动缓存、条件辅助/装备词缀失效、缓存开关真实战斗全状态一致；与 socket-combat、projectile-supports、support-engine319、target-ailment-offense、vaal-soul-gating 合计 39 项唯一用例全部通过。语法与 diff 检查通过。
- develop-web-game 客户端按现有脚本运行两轮并检查文本状态，未生成错误记录；另检查 Edge 完整战斗截图，动画与战斗持续推进。性能报告/原始 CPU profile/截图均在 output/perf-stall/，未改 dist、未推送。

## 2027-01-01 · 当前版本存读链路收口
- 名册读取改为 JSON 解析 → 注入共享库存 → 单次完整恢复；移除注入后 serialize/deserialize 往返、第二次全实体编号扫描和跨角色快照深层宝石救援。联合保存校验仅检查一次宝石表，独立共享校验仍完整；过滤器解析原本已有文本缓存，继续复用。
- 主动快照补齐当前 encounterOptions 与竭尽字段，保存与读取共用动作校验；保留 enemy.pack.lastHp 的待结算差量。复制角色的 activeQueue/activeTimers/activeEvents/triggeredSkills 和秘能波动累计随实例重新编号，不清队列。损坏 JSON 根值先报存档错误，失败不改写名册。
- 新 tests/current-save-load.test.mjs 7 项：真实多主动直接存读与名册存读及后续结算一致、复制角色保留队列/计时器/来源、空装备仓库下的非法共享通货/赛季/宝石拒绝、保存前坏快照拦截、损坏根值拒绝。旧救援测试按当前口径改为不猜回实例，孤儿孔保留且可手动清理；共享库存零值按既有稀疏结构断言，重复同定义宝石按准确实例断言。
- 当前读档/共享/全局 ID/存档瘦身/相关复用测试 31/31 通过，四个代码文件语法检查及 git diff --check 通过。扩展 gem-save/共享过滤器/主动运行回归除 root 正修的武器旧断言外均通过；没有打包、提交或推送。engine 读档段已释放，后续装备性能整理可继续。

## 2027-01-01 · 怪物 3.19 续接收口
- 范围仍为现有 14 核心词缀（16 变体），固定 RePoE 3.19 源未改，导入 --check 通过；不是原版完整 Archnemesis 池。
- 补敌方耐力球每球 15% 物减/元素抗、混沌编织者枯萎时长 -60%；按 3.19 历史 Wiki 真接狂战失血伤害/速度/减伤/免终结、元素强化每 4 秒五属性循环及对应增伤承伤，删虚构 +30% 全抗和整场随机元素。
- 编织者异常减效走原版加法池后封顶；冻结与眩晕分离，部分冻结按行动速度结算，预警同步；感电传播保留原始参数按新目标重算。当前存读校验覆盖 freezeActionLess / shockOrigin / flaskShockSpread。
- 只按影响面板的怪物命中/闪避/暴击额外承伤/灼热减效生成 monsterPanelSignature，补同稀有度换词缀的缓存失效，不因敌方 HP 每拍变动失效；multi-active cache on/off 全状态一致回归通过。
- 最新怪物/防御/幻化守卫/终结/悬停/战术定向 50/50 通过；异常入口扩展九文件 41/41 与 journey 可见预警单项 1/1 通过；上述用例有重叠，不累加当唯一总数。语法、diff 检查通过。
- HEAD 隔离复现并修旧 fixture：守卫防御测试显式用火编织混合命中；战术护幕比较 lastWound 避免混入恢复，死亡断言按现有营火复苏暂停；部分召唤/冻结测试补真实尸体/技能并分开冻结和眩晕。临时 HEAD 工作树已清理。
- 仍缺证/未实现：3.19 编织者曝露幅度；回春新星恢复抑制时长和非传奇盟友治疗量/空间；分裂奖励遇势力装备的冲突规则/词缀选择权重；怪物体型/范围/移速空间表现。逐条悬停标注，未近似。证据及来源见 plan/怪物词缀319审计.md。
- 完整 journey.test.mjs 仍有 7 项既存失败（旧关卡数/门槛、护幕时机、远征fixture、自动续图、旧DPS断言），本批不扩展清账；不称全项目测试通过。未打包 dist、未提交推送。

## 2027-01-01 · 装备重复计算与只读预览收口
- 悬停预检与真实换装共用一条规则，轻量 previewSwap 不再执行完整 perform；完整数值预览继续保留换装收尾，确保面板语义不变。需求上下文按同一穿戴集合复用，缓存仍用内容指纹验证失效。
- 6 件穿戴、120 件行囊、120 件仓库采样：属性重算次数（旧→面板暖→面板和需求全暖）悬停 22→7→0，换装 22→15→8，卸下 13→6→6；纯仓库存取、格内移动均 7→0。换装技能投影 2→1，需求上下文复制冷态 114→47、全暖 44→17。计数工具 tools/profile-equipment-actions.mjs。
- 修复预览/属性试算共享对象导致真实战斗队列、部署、球、怒火、药剂、偷取、尸体池、光环 gemRuntime 与 uniqueSystems 状态被改写；需求自举和双手/副手拒绝顺序保持。实现与只读复核两路独立验证通过。
- 装备相关 66 项、性能缓存另 4 项通过；新增 Vaal/有效等级存读回归由存读线统一收口，不将并行中间态失败记为通过。未覆盖 dist、未提交推送。
- 根会话另修陷阱击杀分支误用地雷局部变量 totalMines 的 ReferenceError；主动运行组 56/56、宝石多主动与尸体存读组 14/14 通过。旧夹具按实际回魔、3.19 技能等级行、尸体边界和 pack.lastHp 契约纠正，未为断言调整战斗规则。
