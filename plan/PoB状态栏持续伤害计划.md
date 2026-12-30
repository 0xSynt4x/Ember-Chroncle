# PoB 状态栏持续伤害计划（2026-12-30 用户拍板）

用户要求：刚加的 PoB 状态栏缺少 DoT 伤害；毒蛇打击不显示中毒
持续伤害。看 PoB 代码把持续伤害加上。澄清：所有 DoT 都算——
点燃、灵魂汲取（原生持续）、中毒、流血等，不只毒蛇打击。

## 分析
- 任务：状态栏进攻组加持续伤害行，总 DPS 含持续；直击与持续
  分开显示，悬停看构成（中毒/流血/点燃/原生持续/衰败各多少）。
- 原版（vendor PoB v2.67.2）：BuildDisplayStats 侧栏有 Bleed DPS /
  Ignite DPS / Single Poison DPS / DoT DPS / Total DoT DPS /
  Combined DPS；CalcOffence 的 TotalDotDPS = 原生 DoT + 中毒总
  （单层×层数，层数=命中率×几率×持续×攻速）+ 点燃（层数封顶
  1/额外点燃）+ 流血（封顶 1/绯红舞蹈 8）+ 腐化之血 + 衰败 +
  地面；CombinedDPS = 直击 TotalDPS + TotalDotDPS。
- 本作同源：getStats 已有 ailmentRates（中毒/流血/点燃单层每秒，
  与战斗 applyHitEffects 同一份）、nativeDotRate（灵魂汲取/腐蚀
  箭地面等原生持续）、support.decayDps（衰败辅助）。在 getStats
  末尾按 PoB 期望口径算 dotDps + 分项 + combinedDps，不另造
  伤害公式；几率/持续/暴击期望与战斗判定同字段。
- 关联影响：stats.dps 语义不变（离线/推演/预报仍用直击口径，
  不偷改平衡）；状态栏总 DPS 改 combined、加直击 DPS 与持续
  DPS 两行（紧凑、栏内滚动不撑页）；无技能/无武器时持续为 0
  与直击同口径；召唤主技能不把召唤物持续算进玩家栏（与直击
  同口径，召唤物另有面板）；悬停构成全中文、无原生 title。
- 边界：状态栏最左侧常驻、数值同源实时（docs/边界.md 既有节）；
  本批补充持续口径写入边界。

## 步骤
- [x] 边界补充写入 docs/边界.md
- [x] getStats 计算 dotDps/分项/combinedDps（PoB 期望口径）
- [x] 状态栏直击/持续/总 DPS 三行 + 悬停构成
- [x] 增量测试（毒蛇中毒/点燃/流血/灵魂汲取原生/无持续为零）
- [x] 截图自查（毒蛇打击行囊页状态栏）
- [x] 提交（不打包不推送）
