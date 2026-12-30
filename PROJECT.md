---
name: butcher-survival
status: active
stage: 第 1 步（能跑能冲能砍）待试玩
summary: 羊角屠夫的第三人称高速生存砍杀网页游戏，写实压黑的屠宰场，越久怪越多
next: 按真人体型规则重做屠夫的身体（胸腔、肩、胯、手臂），清单等设计者确认
tags:
  - three.js
  - game
links:
  repo: ""
  deploy: ""
created: 2026-12-30
cover: cover.jpg
---

## 现状
- 能玩的：跑、冲刺（3 格）、五段连斩、砍挂着的肉（砍 5 刀断开）。还没有怪、弹反、处决、计时。
- 打开方式：`python tools/serve.py 8790`，浏览器开 http://localhost:8790 。需要联网（three.js 和 Rapier 走 CDN）。
- 衣服、头发是自己写的布料物理（`src/cloth.js`）；肉和铁链是 Rapier（`src/physics.js`）；动作是姿势加反向运动学，关节角度按真人范围限制（`src/motion.js`）。
- 目标机器是 Intel Iris Xe 集成显卡，跟不上时自动降分辨率。

## Backlog
- [ ] 重做屠夫的身体（规则来自 ElementsBattle `docs/CUSTOM_MODELS.md`「A grown woman's face and body」）
- [ ] 弹反、完美闪避、处决镜头
- [ ] 5 种怪，数量种类强度密度随时间上涨
- [ ] 完整音效、配乐、计时、最高纪录
- [ ] 打包成单文件离线版

## 决策记录
- 2026-12-30 世界写实，屠夫保留动漫脸。
- 2026-12-30 节奏向 ULTRAKILL 看齐：高速、反应时间短、大量动态模糊。
- 2026-12-30 和 ElementsBattle 无关，不读那边；例外是 UI 风格参考和真人建模规则。
- 2026-12-30 不做逐帧穿模检测，由设计者肉眼看。
- 2026-12-30 肉、铁链、以后怪物的尸体用 Rapier；衣服头发不用，因为要分层贴身碰撞。
- 屠夫模型来自 `../horned-butcher`（只读），用 `python tools/export_her.py` 重新导出。

## 日志
- 2026-12-30 建项目，做完第 1 步：场景、动作、布料、动态模糊、刚体物理
