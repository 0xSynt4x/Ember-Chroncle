# 余烬纪元 · 蚀日

中文单机放置 RPG，使用原生 JavaScript ES Modules、HTML 和 CSS。应用在浏览器本地运行，进度存于浏览器；源码版由本地静态服务器提供，也可构建为离线单文件 HTML。

项目尚未发布。数据与计算以 **PoE 3.19 / Path of Building Community v2.21.1** 为对齐基准，已拍板的抽象与例外以[边界总账](docs/边界.md)为准。不兼容旧存档，不提供旧格式迁移。

## 启动

需要 Node.js，建议使用当前 LTS 版本。常规启动与测试使用 Node 内置模块，无需先安装 npm 依赖。

```sh
npm start
```

打开 [http://localhost:5173](http://localhost:5173)，服务运行期间保留终端。Windows 也可使用[启动游戏.cmd](启动游戏.cmd)。

指定其他端口：

```sh
node scripts/server.mjs 5174
```

源码入口为 `src/index.html`，需通过 HTTP 服务加载 ES Modules。

## 检查与测试

```sh
# 仅检查源码、脚本、工具和测试的模块语法
node tools/check.mjs --syntax-only

# 语法与已接入生成快照的一致性检查
npm run check

# 全项目测试
npm test

# 定向回归示例
node --test tests/gem-acquisition-319.test.mjs tests/berserk-319.test.mjs
```

完整数据检查需要下文所列的外部源快照；运行应用及普通运行时测试使用仓库内的生成数据。定向回归通过不代表全项目测试通过，验收范围与结果见[规则复用收口记录](plan/单会话规则复用收口计划.md)。

模拟与平衡脚本为开发工具：

```sh
npm run balance
npm run balance:journey -- --hours=1 --seed=42 --modes=auto
```

## 单文件构建

```sh
npm run build:single
```

构建输出 `dist/Ember-Chroncle.html`。仓库不包含现成构建产物；`dist/` 已加入忽略规则。文档更新和源码推送不自动生成安装包或 HTML 产物。

默认使用仓库附带的 Windows x64 esbuild；其他环境可通过 `--esbuild <路径>` 或环境变量 `ESBUILD` 指定打包器：

```sh
node scripts/build-single.mjs --esbuild <esbuild路径>
```

HTTP 地址与单文件入口的浏览器存储互相隔离。验证构建产物时使用独立测试角色，覆盖新建、保存、读取、导出导入以及断网重开；当前格式不承诺兼容旧版数据。

## 代码结构

| 目录 | 用途 |
| --- | --- |
| `src/core/` | 游戏状态、主循环、存储、离线结算与共享规则 |
| `src/combat/` | 伤害、防御、资源、异常及行动者结算 |
| `src/skills/` | 宝石实例、连组、等级、运行时与触发规则 |
| `src/items/`、`src/game/` | 装备、制作、掉落、天赋与系统逻辑 |
| `src/ui/`、`src/app.mjs` | 共用界面组件与应用交互 |
| `src/data/` | 运行时数据、生成快照及版本边界 |
| `tools/` | 数据导入、生成、一致性检查与审计 |
| `scripts/`、`tests/` | 本地服务、构建、模拟与自动化测试 |
| `docs/`、`plan/` | 项目边界、说明与分批实施记录 |

## 数据来源与重建

生成数据已随源码提交。导入不等于开放获取，也不等于每条机制都已实现；版本排除集中在 `src/data/version-exclusions.mjs`，宝石原版目录与获取审计分别见 `src/data/gem-319-catalog.mjs`、`tools/gem-319-audit.mjs`。

- **宝石目录与数值**：固定 PoB `v2.21.1`。默认读取 `output/PathOfBuilding-2.21.1`，也可设置 `POB_319_ROOT` 或追加 `--pob-319=<源码目录>`。导入器校验 12 个实际消费源文件的固定哈希与技能文件集合，拒绝混用版本。
- **主树与装备等数据**：相关工具读取工作区 `PathOfBuilding-dev/` 配套快照；主树明确使用 `src/TreeData/3_19/tree.lua`。装备词缀、传奇等另有已核准的 3.19 覆盖，不能用最新版源直接覆盖。
- **地图词缀**：使用 RePoE 的 3.19 导出（commit `8023a1d`）；来源和哈希记录在 `src/data/map-mod-data.mjs`，导入入口为 `tools/import-map-mods-319.mjs`。
- **外部目录**：`PathOfBuilding-dev/` 与 `output/` 不随仓库提交。重新生成或执行完整数据检查前，应准备对应配套源文件；不要用改生成结果的方法绕过来源校验。

常用导入命令如下；支持的 `--check` 用于比对当前快照，不写回文件。

```sh
node tools/import-pob-tree.mjs --check
node tools/import-pob-bases.mjs --check
node tools/import-pob-mods.mjs --check
node tools/import-pob-uniques.mjs --check
node tools/import-gem-catalog-319.mjs --check
node tools/import-gem-levels.mjs --check
```

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [边界总账](docs/边界.md) | 当前规则约束、历次拍板与已知例外；同主题以后续明确取代的定版为准 |
| [通货与制作说明](CURRENCIES.md) | 当前通货目录、制作入口、费用与未接入范围 |
| [构筑系统说明与验证](plan/构筑系统路线图.md) | 构筑相关模块、沙盒、方案格式与验证限制 |
| [规则复用收口记录](plan/单会话规则复用收口计划.md) | 本批修复内容、验证范围与日志记录 |

`plan/` 中其他按批次命名的文件保留为实施历史，不应直接当作当前操作说明或全量完成证明。

## 来源与许可

数据和部分计算逻辑参考 [Path of Building Community](https://github.com/PathOfBuildingCommunity/PathOfBuilding)。PoB 软件采用 MIT 许可，Copyright (c) 2016 David Gowor；参见[上游 v2.21.1 许可](https://github.com/PathOfBuildingCommunity/PathOfBuilding/blob/v2.21.1/LICENSE.md)。物品数据、名称与原版图像归 Grinding Gear Games 所有。

内置过滤器来源于 NeverSink's Filter v8.8.3（PoE 3.19），其 MIT 许可见 [LICENSE-neversink-filter.txt](LICENSE-neversink-filter.txt)。随附 esbuild 的许可见 [tools/esbuild/LICENSE.md](tools/esbuild/LICENSE.md)。
