# 头头历险记 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现并上线《头头历险记》——无限波士顿地图的幸存者类 Roguelite，五来源构筑+奶茶经济+四同事 Boss+完整局外成长，画面对标 Death Must Die，公网 URL 交付。

**Architecture:** 基于已 fork 的 Grim Harvest 引擎（EffectEngine/StatusManager/DamagePipeline/save，41 测试已迁移）。逻辑层与渲染层分离：所有新系统（ChunkMap/MarkCluster/Posture/StatTracker 等）先无头 TDD，GameScene 只做编排与表现。数据驱动到极致：约 20 张内容表，验收标准=加内容零逻辑代码。

**Tech Stack:** Phaser 3.90 / TS / Vite / Vitest / Python(Pillow+requests) 素材管线 v2 / GitHub Pages(gh-pages 分支)

**Spec:** `docs/superpowers/specs/2026-07-02-toutou-adventure-design.md`（数值/规则以 spec 为准，引用记 §N）

## Global Constraints

- 随机数一律经 `core/rng.ts`；时间线只用累计 gameTime；delta 钳制 50ms
- **浮动原点**：玩家离原点 >8192px 全域平移；深度排序一律用 `y - camera.scrollY` 相对值；禁止绝对 y 深度
- 敌群分离用 SpatialHash；对象池复用必须 killTweensOf + 新 id + release 接入（含 MarkCluster 分群表）
- 事件走 flush 预算 200/帧 + procDepth≤2；分群引爆同帧同群去重
- 数据表全在 `src/data/`；GEMINI_API_KEY 只走环境变量
- 每任务终点：`npx tsc --noEmit` 干净 + `npm test` 全绿 + git commit

---

### Task 1: 脚手架与场景骨架
**Files:** Create: `index.html, src/main.ts, src/scenes/{BootScene,BootRitual,HomeScene,GameScene,LevelUpOverlay,TeaShopOverlay,PauseMenu,ResultScene,QteOverlay}.ts`（骨架空场景）
**Produces:** `npm run dev/build/test` 可用；场景注册表；BootRitual 检查 localStorage flag `firstBootDone`，未设时播放伪 RStudio 开机动画（打字机文本 §2）后进 HomeScene。
- [ ] 场景骨架 + 1280×720 FIT 配置 + `window.__game` 测试句柄
- [ ] BootRitual：文本行数组逐行打字（`install.packages("toutou.adventure")`…），Space/点击可跳过，演完置 flag
- [ ] 验证 build+test → Commit `chore: scaffold scenes + boot ritual`

### Task 2: 核心类型扩展与状态表
**Files:** Modify: `src/data/statusDefs.ts, src/data/blessingTypes.ts`; Test: `tests/status.test.ts`(追加)
**Produces:** `StatusId += 'marked'|'lectured'|'broken'`（marked: 8s 不可消耗带分群；lectured: 4s 受击必暴不消耗层；broken: 4s 受伤×1.5+必暴）；`SourceId = 'sport'|'science'|'vkazas'|'danta'|'boar'`；BlessingDef.god → source: SourceId|'duo'|'generic'；新增 `upgradeOf?: string`（升阶卡）、`charm?: boolean` 等字段。DamagePipeline: lectured/broken 必暴逻辑（不消耗层，区别于 jolt）。
- [ ] 失败测试：marked 不被暴击消耗、lectured 必暴且层数不减、broken 乘区 1.5、三状态叠层/过期
- [ ] 实现 + 全测试绿 → Commit

### Task 3: 内容数据表全量
**Files:** Create: `src/data/{sources,blessings,upgrades,duos,contracts,relics,charms,enemies,bosses,waves,teaMenus,landmarks,districts,weather,worldEvents,furniture,unlocks,bonds,dialogue,letters,shop,oracleLines}.ts`; Test: `tests/data.test.ts`
**Produces:** spec §3-§9 全部内容落库：30 技能（每来源 4 初始+2 解锁）+20 升阶+8 双重+4 契约+10 遗物+6 小物件+12 猪护符+5 敌种+6 词缀+4 Boss 定义+6 天气+10 地标+4 街区+10 家具+22 解锁条+4 羁绊轨+台词表+3 占位信+奶茶菜单（7 店型）+网购 6 项。
- [ ] 一致性测试：来源×技能数、升阶 upgradeOf 指向存在且 maxLevel=3、解锁条 statKey 枚举有效、地标限次字段、菜单价格>0、羁绊阈值递增、每来源恰 1 传奇且 unlockable
- [ ] Commit `feat: full content tables`

### Task 4: ChunkMap + 浮动原点 + 街区噪声
**Files:** Create: `src/systems/ChunkMap.ts, src/core/FloatingOrigin.ts`; Test: `tests/chunkmap.test.ts`
**Produces:** `ChunkMap.update(px,py) → {spawn: ChunkSpec[], despawn: chunkKey[]}`；ChunkSpec 含 district、landmark?: LandmarkSpec、decorations[]（全 seeded：hash(chunkX,chunkY,runSeed)）；`FloatingOrigin.check(px,py) → shift?: {dx,dy}`（>8192 触发）；`districtAt(cx,cy)`（8×8 块噪声）。
- [ ] 失败测试：同种子同 chunk 内容一致；不同种子不同；地标密度 ≈1/9 chunk（1000 chunk 统计 ±30%）；奶茶店占地标 ~50%；Chinatown 街区奶茶权重×2 生效；shift 后 chunk 键不变；despawn 返回视野外 3 圈键
- [ ] 实现 + Commit

### Task 5: LandmarkSystem（限次/歇业/事件）
**Files:** Create: `src/systems/LandmarkSystem.ts`; Test: `tests/landmarks.test.ts`
**Produces:** `enter(landmarkId, type, now) → LandmarkResult`（'teashop_open'|'event'|'reward'|'closed'|'exhausted'）；每局限次表（§3.3）；`setBossLockdown(bool)` 全体歇业；T 站传送目标选择 `pickTeleportTarget(discovered[])`（最近已打烊奶茶店优先）+15% delay 掷骰；MIT/Quincy/天鹅船/TJ 奖励发放回调。
- [ ] 失败测试：限次耗尽→'exhausted'；lockdown 全部'closed'；T 站 delay 概率 seeded 确定；TJ 断货 20%
- [ ] 实现 + Commit

### Task 6: 奖池 v2（五来源混合出卡+升阶+契约）
**Files:** Create: `src/systems/BlessingPool.ts`; Test: `tests/pool.test.ts`
**Produces:** `rollLevelUp() → {offers: Offer[3], canDecline}`（跨来源混合；Offer 带 isNewSource 角标数据/isUpgrade）；结缘 5 选 3（契约可扩 4）；3 级技能→升阶二选一卡保底进下次 roll（复用 duo pity 通道）；初始池=每来源 4 技（UnlockRegistry 注入解锁）；`grantContractSlot()`；婉拒→属性小卡不耗结缘。
- [ ] 失败测试：混合出卡可含多来源；满 3 结缘只出已结缘；升阶卡在 3 级后必现且二选一互斥；解锁技能注入后进池；隐藏技能不在池（直至解锁）；第 4 槽契约后可结缘第 4 来源
- [ ] 实现 + Commit

### Task 7: MarkCluster（分群+批量引爆）
**Files:** Create: `src/systems/MarkCluster.ts`; Test: `tests/markcluster.test.ts`
**Produces:** `assign(hostIds[], now) → groupId`（扫描一次分一群）；`onAoeHit(hitIds[], now) → DetonationOrder[]`（**同帧同群去重**：返回每群一条 {groupId, memberIds, sourceDepth+1}）；`release(hostId)`（对象池接入）；8s 过期。
- [ ] 失败测试：同帧 30 命中同群→1 条引爆单；跨群→各 1 条；过期群不引爆；release 后成员不在单内；压力：250 主机 30 群 assign+detonate <5ms（性能断言 loose：<50ms）
- [ ] 实现 + Commit

### Task 8: 操作层三件套（Dash/Combo/Posture）
**Files:** Create: `src/systems/{DashSystem,ComboSystem,PostureSystem}.ts`; Test: `tests/action.test.ts`
**Produces:** Dash: 2 充能/4s 回充/0.25s 无敌窗，`tryDash(now)→bool`、`isInvuln(now)`、`onOverlapDuringInvuln(now)→'perfect_dodge'|null`（每次冲刺最多一次）；Combo: `onKill(now)`、2.5s 窗口、档位 25/50/100/200 事件、`onHurt()` 扣半；Posture: `addPosture(hostId, amount, source)`（击退/减速/标记类加成）、积满→`ON_POSTURE_BREAK` 事件+broken 状态、Boss 独立条读数。
- [ ] 失败测试（各 4+ 条）：充能恢复节奏、完美闪避窗口一次性、连击档位触发与扣半、韧性积满破防+重置、破防期间不再积累
- [ ] 实现 + Commit

### Task 9: Meta 层（StatTracker/Unlock/Bond/Furniture/存档 v2）
**Files:** Create: `src/systems/{StatTracker,UnlockRegistry,BondSystem,FurnitureSystem}.ts`; Modify: `src/meta/save.ts`(v2 迁移); Test: `tests/meta.test.ts`
**Produces:** StatTracker: `inc(key, n)` 15 个统计键+存档持久化；UnlockRegistry: `check() → 新解锁[]`、`isUnlocked(id)`、离完成最近 2 条查询；BondSystem: `settleRun(cardPicks[]) → 各轨增量`（每轨上限+6）、等级奖励发放；FurnitureSystem: 购买/已购 buff 汇总为 run-start 钩子集；save v2: `{version:2, gold, shopLevels, furniture[], unlockStats{}, bonds{}, charms{equipped,owned[]}, letters{found[]}, gallery[], streak{losses}, daily{date,best}}` + v1 迁移。
- [ ] 失败测试：v1 存档迁移保 gold/shopLevels；解锁阈值跨局累计触发一次；羁绊单局封顶；家具 buff 叠加计算；连败计数通关清零
- [ ] 实现 + Commit

### Task 10: WeaponSystem v2 + PetSystem（无头）
**Files:** Create: `src/systems/{WeaponSystem,PetSystem}.ts`; Test: `tests/weapons.test.ts`
**Produces:** 头头默认武器=移液枪连射（最近目标，interval 0.75s）；技能武器行为键：sweep_ballet/scan_sequencing（扇形标记+分群调 MarkCluster）/volcano（对最近标记群引爆）/cluster_pull/pig_charge/orbit_bug/chain_for/aura_lecture/mine_poop/aura_fur/field_static 等（FireOrder 联合类型扩展）；PetSystem: 小小猫 seek 最近敌 <300px 扑咬（0.9s CD 低伤）、贴身 <40px 且玩家静止→回血 tick、受击炸毛 3s 不攻击。
- [ ] 失败测试：移液枪目标选择与 CD；测序扇形命中集合正确传给 MarkCluster；火山图选最大群；宠物状态机（追击/回位/炸毛/回血条件）
- [ ] 实现 + Commit

### Task 11: 素材 batch 1（角色/敌人/Boss/门面）后台生成
**Files:** Create: `tools/manifest.json`; 产出 `public/assets/gen/**`
**Interfaces:** 管线 v2 已就绪（ref 参考链+pro/flash 分档）。条目：头头基准立姿→ref 链出侧走 4f/待机 2f/冲刺 2f/施法 2f/受击 1f + 表情芯片 4；小小猫 3 组、蛋挞 2 组；5 敌种各 2f；4 Boss 战斗 2×2f + 立绘 pro；三神+野猪仙女立绘 pro；7 店面+7 地标；4 街区地面基调图。约 55 张。
- [ ] 写 manifest batch1 → 后台跑 `GEMINI_API_KEY=... python tools/gen_assets.py`
- [ ] 逐张 Read 查验关键角色（头头一致性、Boss 可读性），不合格改 prompt 重跑
- [ ] Commit `feat: asset batch 1`

### Task 12: GameScene 核心整合
**Files:** Create: `src/scenes/GameScene.ts`(完整), `src/entities/{Enemy,Pet}.ts`, `src/systems/{SpawnDirector,WorldEventSystem,WeatherSystem}.ts`; Test: `tests/spawn.test.ts`
**Produces:** 无限地图渲染（scrollFactor(0) tileSprite 背景+chunk 装饰池+浮动原点应用到所有实体/相机）；玩家+Dash+完美闪避微时停；宠物跟随；刷怪（词缀精英升格 1%→4%，六词缀行为）；海鸥 AI（叼金币逃逸）；金币拾取=经验+钱包；天气开局注入；Storrowed 事件演出；昼夜色调；ActionRuntime 落地（含分群引爆批处理、posture 积累接线、ON_PERFECT_DODGE/ON_COMBO_TIER/ON_POSTURE_BREAK 触发）。
- [ ] SpawnDirector/词缀升格无头测试先行
- [ ] 场景实现 → 泵帧实测：移动/冲刺/杀怪/标记引爆链/海鸥叼币/精英词缀/浮动原点跨界（走 10000px 深度与碰撞正常）
- [ ] Commit

### Task 13: 地标交互 + 奶茶店 + 天气/事件表现
**Files:** Create: `src/scenes/TeaShopOverlay.ts`, `src/systems/CompassMinimap.ts`; Modify: GameScene
**Produces:** 地标实体生成/交互光圈/限次视觉（打烊卷帘）；奶茶店 overlay（事件卡→菜单→外带位 Q 键→出店无敌+击退波）；全局购买 CD；奶茶外观状态（tint/粒子/贴片）；小地图+罗盘距离；T 站传送+delay 演出；MIT/Quincy/天鹅船/TJ/DFCI/Dunkin/邮筒交互全通。
- [ ] 泵帧实测：进店买外带→Q 使用→buff 外观可见；T 站传送；邮筒开信；限次耗尽
- [ ] Commit

### Task 14: 四 Boss + 契约 + 遗物
**Files:** Create: `src/systems/BossDirector.ts, src/scenes/ContractOverlay.ts`; Modify: GameScene
**Produces:** 钟声→清场→立绘登场演出→Boss 战（刷怪-50%、地标歇业、软圈 900px、拖过钟声"提前下班"退场）；四 Boss 招式全套（spec §7.2，小 Dave 护盾走 Posture 特化+返还封顶 18%）；胜后绩效评估表+遗物必掉+契约卡；遗物/小物件拾取即生效（RelicSystem 内联 GameScene）。
- [ ] 泵帧实测四 Boss 各自招式与击破流程、契约效果（第 4 槽实测结缘 4 来源）
- [ ] Commit

### Task 15: UI 全家桶
**Files:** Create: `src/scenes/{LevelUpOverlay,QteOverlay,PauseMenu,ResultScene}.ts` 完整版; Modify: GameScene HUD
**Produces:** 升级三选一（来源角标/新结缘❤角标/升阶金卡/婉拒/重掷/轻确认）；"你笨" QTE overlay（判定条+表情芯片+成功全属性+15%）；HUD：血/经验/连击槽/冲刺充能/外带杯位/已结缘来源托盘/Boss 血条+韧性条/小地图/街区名/天气图标；暂停菜单（音量/震动/低特效）；结算页（好消息优先排序+最近 2 解锁进度+羁绊增量+拍立得下载+你笨统计行）；失焦暂停+`?test=1`。
- [ ] 泵帧实测完整局 UI 流 + 结构化断言（文本存在性）
- [ ] Commit

### Task 16: 家场景 + 图鉴 + 信箱 + 解锁页
**Files:** Create: `src/scenes/HomeScene.ts` 完整版
**Produces:** 家场景（家具贴片按购买显示/活猫状态机：小小猫蹭鼠标 vs 蛋挞 50% 走开/特殊日期礼物盒）；网购页（原 6 项）；装修页；图鉴四页（猪/插画/双重/信箱，未解锁剪影+???）；解锁矩阵页（22 条进度条）；猪护符佩戴选择；每日挑战入口；出门开局。
- [ ] 泵帧实测：买家具→出现在家+开局 buff 生效；摸猫 buff；防剧透渲染
- [ ] Commit

### Task 17: 素材 batch 2 + 音频 + juice
**Files:** manifest 追加（icons 40+遗物 10+奶茶 20+猪 12 底图拼装+家具 10+天气 5+VFX 12 组+插画 4 pro+信件小图+UI 框 3）约 75 张; Create: `src/systems/AudioSystem.ts` 扩展
**Produces:** 全 icon 接入卡面/HUD/图鉴；VFX 精灵接入技能（水痕/冰面/火山图爆发/猪冲锋…additive 辉光）；音频扩展（收银叮/吸奶茶/火鸡咯咯/完美闪避钟音/破防碎裂/QTE 音）；处决/破防/连击档位的 juice 演出。
- [ ] 逐张查验 icon 可读性；泵帧实测视觉整体
- [ ] Commit

### Task 18: 平衡模拟与调参
**Files:** Create: `tests/balance.sim.test.ts`
- [ ] 数值护栏断言（§9 全部基准）+ 浏览器泵帧机器人多构筑全程（标记引爆流/野猪处决流/契约莽夫流），Boss 战时长 40-90s 校验，调 data 直到过
- [ ] Commit

### Task 19: 质量关卡（review agents）
- [ ] code-review agent（对象池/浮动原点/事件预算/暂停状态机/存档迁移）+ spec 验收 agent（逐条+彩蛋防剧透+发布阻断）并行
- [ ] 修复全部高危 → 全测试绿 → Commit

### Task 20: 上线
- [ ] `npm run build` → gh repo create toutou-adventure --public → push main → dist 推 gh-pages → Pages 启用
- [ ] 线上验证：资产 200 全查 + Chrome 实测截图 + 泵帧完整局
- [ ] 报告 URL

## Self-Review 记录
- Spec 覆盖：§2 循环→T1/12/15；§3 地图→T4/5/12/13；§4 经济→T5/13；§5 构筑→T2/3/6/7/10；§6 操作→T8/12/15；§7 敌人 Boss→T3/12/14；§8 局外→T9/16；§9 数值→T18；§10 工程→各任务测试；§11 素材→T11/17；上线→T20 ✓
- 类型一致性：SourceId/StatusId/FireOrder/Offer 贯穿 T2-T6-T10-T15 ✓；无占位符 ✓
