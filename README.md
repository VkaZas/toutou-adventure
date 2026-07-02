# 头头历险记

给头头的游戏。波士顿下班路上的幸存者类 Roguelite：无限街区、奶茶店经济、五来源构筑、四位同事 Boss、以及很多只属于她的彩蛋。

**▶ https://vkazas.github.io/toutou-adventure/**

操作：WASD 移动 · Space 冲刺（无敌帧内被打中=完美闪避）· Q 喝外带奶茶 · Esc 暂停。

## ✍️ 上线后待办（vkazas 亲笔部分）

1. **信件**：编辑 `src/data/letters.ts`——6 封信的 body 直接改文字；两封日期信把 `dateLock: '00-00'` 改成真实 `'MM-DD'`（生日/纪念日），当天邮筒会必刷且发光。改完执行下方"发布"两步
2. **生活细节扩充**：新奶茶店/地标/家具/台词都是"往 `src/data/` 对应表加一行"，无需改逻辑代码

## 开发

```bash
npm install
npm run dev    # 本地开发
npm test       # 205 项测试
npm run build  # 产物在 dist/
```

## 发布（gh-pages 分支，手动两步）

```bash
npm run build
cd dist && git init -b gh-pages && git add -A && git commit -m deploy && git push -f https://github.com/VkaZas/toutou-adventure.git gh-pages && cd .. && rm -rf dist/.git
```

美术由 `tools/gen_assets.py` 调 Gemini 生成（`GEMINI_API_KEY` 环境变量；ref 参考链保证角色跨动作一致）；音效为 WebAudio 程序化合成。引擎 fork 自 [grim-harvest](https://github.com/VkaZas/grim-harvest)。
