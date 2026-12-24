# 交接说明 · 技能石全量接入

更新于 2026-12-25（精选口径，见 plan/技能石全量接入续作计划.md）。项目尚未发布，按当前需求直接调整实现和数据结构，不写旧存档迁移或兼容分支。

## 项目概况

- 中文单机放置 RPG「余烬纪元 · 蚀日」，纯前端，`src/` 为 ESM 源码，`scripts/build-single.mjs` 用仓库内 `tools/esbuild/esbuild.exe` 打包成单文件 `dist/余烬纪元.html`，双击即可离线游玩。
- 依赖极轻：`package.json` 无运行时依赖，`node_modules/` 目前为空壳，构建只需 Node 与仓库自带的 esbuild。
- 常用命令：`npm test`（全量，273 个测试文件，约 2,000 条用例，耗时很长）、`npm run check`、`npm run build:single`、`npm start`。增量验证请用 `node --test --test-concurrency=1 tests/<文件>.test.mjs`，只跑受影响文件，不要跑全量，避免 CPU 满载。
- 根目录的 `AIWorkSpaceember-idlesrccoreengine.mjs` 是误生成的空文件，可删除。`PathOfBuilding-dev/` 是外部只读源码（约 800MB），已忽略，不上传。

## 当前任务与进度

目标文件是 `plan/技能石全量接入续作计划.md`。2026-12-25 用户改精选口径：822 条全量登记，完成分母 503 条；异形 213 条 deferred（此前被生成器误标 base 计入分母）、位移类 34 条 discarded、触发/部署/保留辅助与 Link/Pact/Portal deferred。Vaal 先做，后期多敌人预留空间坐标，尸体默认地图常驻当前地图普通怪生命值的虚拟尸体。当前**未完成**。

- 覆盖基线：822 条记录，completion in-scope 503（主动 273、持续 35、辅助 176、混合 19），deferred 281，user-deferred 4，discarded 34（全部 Movement 标签）。分类真相源 `src/skills/gem-scope.mjs`，phaseStatus 管可用性、completionStatus 管分母。
- 运行证据现状（2026-12-25 重算矩阵，schema 3）：已解决 85/503，未解决 418；Vaal 已解决 6/51。伤害 registry 369 条（分母内 196）尚未被矩阵消费，真实进度被低估。
- `node tools/check-gem-coverage.mjs --check` 当前**失败**，按设计 fail closed，报告缺少运行 profile、行为测试、单遭遇适配及 support 字段证据。
- 最近一次全量测试通过是 1,981/1,981（2026-12-22），之后只跑增量。2026-12-25 精选改动后受影响测试已跑：目录/矩阵/召唤/部署/持续/主动运行时等合计通过（gem-definitions 有 1 条因本地无 PathOfBuilding-dev 源失败，属环境缺失非代码问题）。`npm run check`、全量 `npm test`、单文件构建未在最新代码上重跑。
- 详细的逐日进展见 `progress.md`，覆盖基线说明见 `plan/技能石覆盖基线.md`。

## 正在做的事（中断点）

`src/skills/pob-active-damage.mjs` 导出结构化的 `POB_ACTIVE_DAMAGE_REGISTRY`（369 条主动伤害来源，位移抛弃后），每条含 `sourceIdentity`、`sourceFieldConsumers`、`behaviorTests`、`singleEncounterAdaptation`），`src/core/engine.mjs` 已消费该 registry，`tests/pob-active-damage.test.mjs` 为每条来源生成具名测试。

但矩阵生成器 `tools/build-gem-coverage-matrix.mjs` 的 `resolveRuntimeProfile` 还没有消费这份 registry，导致大量已接入的主动伤害来源仍被标为 missing。下一步是让矩阵仅在来源身份、引擎消费者、测试 `caseId`、断言和适配证据都与该行匹配时才认领 profile，然后重建矩阵、确认 unresolved 真实下降，并只跑受影响测试。不要仅凭字符串或静态命中就认定完成。

## 后续工作顺序

1. 按上面的中断点修矩阵生成器，让已有证据被如实认领，重建 `work/skill-gem-coverage-matrix.json`。
2. 用矩阵找出剩余缺口，继续补实现、行为测试和单遭遇适配。矩阵在 `work/` 下，属忽略目录，需要本地重建。
3. Vaal 先补齐（51 条，已解决 6），再数值辅助批量、混合 19 条证据、多敌人预留字段与尸体 corpseLife 接线。最后按计划验收：专项测试、`node tools/import-gem-levels.mjs --check`、`node tools/check-gem-coverage.mjs --check`、`npm run check`、`npm test`、`npm run build:single`，以及桌面和 390px 窄屏的 DOM 交互验收（不读截图）。
4. 每完成一个增量就更新 `progress.md` 和矩阵，如实记录计数，不要用部分通过宣称完成。

## 约束

- 全程不要读取、打开、展示或发送图片。可以读代码、文本、JSON、DOM 和日志。
- PoB 源码只读，任何 agent 不得修改。
- 不兼容旧存档、旧数据格式、旧天赋连接或旧行为，不写迁移、回退或历史兼容逻辑。
- 最多 3 个子 agent，且不能并行编辑共享技能定义、存档结构或 `engine`/`systems`/`app`。
- 覆盖范围固定为 822 条登记、503 条完成分母，deferred 281、user-deferred 4、discarded 34；改范围只改 `src/skills/gem-scope.mjs` 并经用户拍板，不得自行增加排除项。

## 关键文件

- `plan/技能石全量接入续作计划.md`：任务目标与验收标准。
- `plan/技能石覆盖基线.md`、`work/skill-gem-coverage-baseline.json`：822 条基线与锁定源哈希。
- `tools/build-gem-coverage-matrix.mjs`、`tools/check-gem-coverage.mjs`：矩阵生成与 fail-closed 守卫。
- `src/data/pob-active-gem-catalog.mjs`、`src/data/pob-support-gem-catalog.mjs`、`src/data/gem-level-data.mjs`：结构化目录与等级数据。
- `src/skills/pob-active-damage.mjs`：主动伤害 registry，当前中断点。
- `tests/pob-active-damage.test.mjs`、`tests/pob-active-runtime.test.mjs`：主动技能行为测试。
- `progress.md`：逐日进展日志。
