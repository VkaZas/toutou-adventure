// 泵帧机器人：多构筑全程模拟（Task 18）。注入到 ?test=1 页面。
window.__bot = (() => {
  const g = window.__game;
  const BUILDS = {
    science: {
      prio: ['scSeq','volcanoPlot','diffExpr','clustering','cytof','rstudioSuite','forLoop','lectureAura','buyDress','niben','summonBug','refactor','attrAtk','attrCooldown','attrCrit','attrPickup','attrGold','attrSpeed','attrHp'],
      gods: ['science','vkazas','generic'], signContracts: false, bossRange: 280,
    },
    boar: {
      prio: ['pigStomp','pigCharge','rootUp','boarBlood','humWave','boarKing','pooMine','furAura','dantaDash','howl','catAssist','demolition','attrAtk','attrHp','attrSpeed','attrCrit','attrPickup','attrGold','attrCooldown'],
      gods: ['boar','danta','generic'], signContracts: false, bossRange: 100,
    },
    contract: {
      prio: ['ballet','freestyle','attrAtk','breathe','ligament','iceStep','tripleAxel','attrCrit','attrHp','attrSpeed','attrPickup','attrGold','attrCooldown'],
      gods: ['sport','generic'], signContracts: true, bossRange: 100,
    },
  };
  const bot = { t: window.__t || performance.now(), build: null, cfg: null, state: null, wander: 0 };

  function freshState() {
    return { samples: [], bosses: [], picks: [], contracts: [], teas: 0, final: null,
      eco: { xpDrop: 0, goldDrop: 0, xpGet: 0, goldGet: 0 } };
  }

  function pumpUntil(cond, maxMs) {
    const w0 = performance.now();
    while (performance.now() - w0 < maxMs) {
      for (let i = 0; i < 30; i++) { bot.t += 16.7; g.loop.step(bot.t); }
      if (cond()) return true;
    }
    return cond();
  }

  function instrument(sc) {
    const proto = Object.getPrototypeOf(sc);
    const origDrop = proto.dropCoin.bind(sc);
    sc.dropCoin = (x, y, xp, gold, fake) => {
      if (!fake) { bot.state.eco.xpDrop += xp; bot.state.eco.goldDrop += gold; }
      return origDrop(x, y, xp, gold, fake);
    };
    const origCollect = proto.collectGold.bind(sc);
    sc.collectGold = (goldValue, xpValue) => {
      bot.state.eco.goldGet += goldValue; bot.state.eco.xpGet += xpValue;
      return origCollect(goldValue, xpValue);
    };
    bot._bossPhase = 'idle'; bot._bossKillCount = 0; bot._nextSample = 30; bot._curBoss = null;
  }

  function trackFrame(sc) {
    // 测量模式：排除死亡方差，专测 Boss 战时长/经济曲线（不用于存活性结论）
    if (bot.godMode && sc.hp < sc.stats.maxHp * 0.6) sc.hp = sc.stats.maxHp;
    const bd = sc.bossDirector;
    const phase = bd.phase;
    if (phase === 'fight' && bot._bossPhase !== 'fight') {
      bot._curBoss = { id: bd.def && bd.def.id, start: sc.gameTime };
    }
    if (bot._bossPhase === 'fight' && phase !== 'fight' && bot._curBoss) {
      const killed = sc.bossesDefeated.length > bot._bossKillCount;
      bot._bossKillCount = sc.bossesDefeated.length;
      bot.state.bosses.push({ id: bot._curBoss.id, start: Math.round(bot._curBoss.start),
        dur: +(sc.gameTime - bot._curBoss.start).toFixed(1), outcome: killed ? 'killed' : 'escaped' });
      bot._curBoss = null;
    }
    bot._bossPhase = phase;
    if (sc.gameTime >= bot._nextSample) {
      bot._nextSample += 30;
      bot.state.samples.push({ t: Math.round(sc.gameTime), lvl: sc.level, gold: sc.gold,
        goldTot: sc.goldEarnedTotal, kills: sc.kills, hp: Math.round(sc.hp),
        drop: [Math.round(bot.state.eco.xpDrop), Math.round(bot.state.eco.goldDrop)],
        get: [Math.round(bot.state.eco.xpGet), Math.round(bot.state.eco.goldGet)] });
    }
  }

  function scoreOffer(o) {
    const def = o.blessing || o.def;
    const id = def.id;
    const cfg = bot.cfg;
    const idx = cfg.prio.indexOf(id);
    if (idx >= 0) return 2000 - idx * 10 + (o.rarity || 0);
    if (o.isUpgrade && def.upgradeOf && cfg.prio.indexOf(def.upgradeOf) >= 0)
      return 1800 - cfg.prio.indexOf(def.upgradeOf) * 10;
    if (o.source === 'duo') return 300;
    if (cfg.gods.indexOf(def.god) >= 0) return 100 + (o.rarity || 0) * 10;
    return 0;
  }

  function handleLevelUp(ov) {
    // 场景单例复用：标记必须锚定到本次 roll 对象，而非场景实例
    if (ov.picked || ov.__botRoll === ov.roll) return;
    ov.__botRoll = ov.roll;
    const offers = ov.roll.offers;
    let best = -1, bestScore = 0;
    offers.forEach((o, i) => { const s = scoreOffer(o); if (s > bestScore) { bestScore = s; best = i; } });
    const gt = Math.round(ov.ctx2.game.gameTime);
    if (best < 0) { bot.state.picks.push({ t: gt, pick: 'decline' }); ov.decline(); return; }
    const o = offers[best];
    const def = o.blessing || o.def;
    bot.state.picks.push({ t: gt, pick: def.id, r: o.rarity, up: !!o.isUpgrade });
    ov.pick(best);
    if (!ov.picked && ov.confirmIdx === best) ov.pick(best);
  }

  function handleTea(ov) {
    if (ov.__botData === ov.data2) return;
    ov.__botData = ov.data2;
    const sc = ov.game2;
    bot._lastTeaVisit = sc.gameTime;
    const btns = ov.menuTexts.filter((t) => t.text === '[喝]');
    if (btns.length && sc.tea.purchaseCdRemaining(sc.gameTime) <= 0) {
      // 低血量优先买防御/回复款：菜单第 2 项多为回复/护盾（数据表排布），否则买第 1 项
      const idx = (sc.hp / sc.stats.maxHp < 0.6 && btns.length > 1) ? 1 : 0;
      btns[Math.min(idx, btns.length - 1)].emit('pointerdown');
      bot.state.teas++;
    }
    ov.exit();
  }

  function handleOverlays() {
    const sm = g.scene;
    if (sm.isActive('LevelUp')) { handleLevelUp(sm.getScene('LevelUp')); return; }
    if (sm.isActive('Contract')) {
      const o = sm.getScene('Contract');
      if (o.__botData === o.data2) return;
      o.__botData = o.data2;
      bot.state.contracts.push({ id: o.data2.contract.id, signed: bot.cfg.signContracts });
      if (bot.cfg.signContracts) o.sign(); else o.close(false);
      return;
    }
    if (sm.isActive('Qte')) {
      const o = sm.getScene('Qte');
      if (!o.resolved) o.tryCounter();
      return;
    }
    if (sm.isActive('TeaShop')) { handleTea(sm.getScene('TeaShop')); return; }
    if (sm.isActive('Letter')) { const o = sm.getScene('Letter'); o.input.emit('pointerdown'); return; }
  }

  // 风筝走位：对近敌斥力向量 + 无威胁时奔向最近金币/奶茶店，贴身冲刺
  function drive(sc) {
    const px = sc.player.x, py = sc.player.y;
    let tx = 0, ty = 0, minD = 1e9;
    const es = sc.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.active) continue;
      const dx = px - e.x, dy = py - e.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < minD) minD = d;
      const R = e.isBoss ? Math.max(140, (bot.cfg.bossRange || 280) - 40) : 260;
      if (d < R) { const w = (R - d) / R; const ww = w * w * (e.isBoss ? 2 : 1); tx += (dx / d) * ww; ty += (dy / d) * ww; }
    }
    // 敌方弹幕规避（人类玩家的基本操作：侧移躲气泡/胶带/邮件）
    for (const pr of sc.projectiles) {
      if (!pr.fromEnemy) continue;
      const dx = px - pr.sprite.x, dy = py - pr.sprite.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 130) { const w = (130 - d) / 130; tx += (dx / d) * w * 1.6; ty += (dy / d) * w * 1.6; }
    }
    const threat = Math.hypot(tx, ty);
    let dirX = 0, dirY = 0;
    const boss = sc.bossDirector.activeBoss;
    if (threat > 0.55) {
      dirX = tx / threat; dirY = ty / threat;
      // 逃跑时加一点切向分量，避免被推进死角
      const px2 = -dirY * 0.4, py2 = dirX * 0.4;
      dirX += px2; dirY += py2;
      const n0 = Math.hypot(dirX, dirY) || 1; dirX /= n0; dirY /= n0;
    } else if (boss && boss.active && Math.hypot(boss.x - px, boss.y - py) > (bot.cfg.bossRange || 280)) {
      // Boss 战聚焦：威胁不高时贴近 Boss 保持移液枪射程（模拟玩家集火）
      const d = Math.hypot(boss.x - px, boss.y - py) || 1;
      dirX = (boss.x - px) / d + tx * 0.8; dirY = (boss.y - py) / d + ty * 0.8;
      const n1 = Math.hypot(dirX, dirY) || 1; dirX /= n1; dirY /= n1;
    } else {
      let goal = null, bc = 1e9;
      for (const c of sc.coins) {
        if (c.fake) continue;
        const d = Math.hypot(c.sprite.x - px, c.sprite.y - py);
        if (d < bc && d < 800) { bc = d; goal = { x: c.sprite.x, y: c.sprite.y }; }
      }
      if (!goal && sc.gold >= 80 && sc.tea.purchaseCdRemaining(sc.gameTime) <= 0 && !sc.landmarkSys.lockdown && sc.gameTime - (bot._lastTeaVisit || -99) > 55) {
        let bt = 1e9;
        for (const dm of sc.landmarkSys.discovered) {
          if (dm.type !== 'teashop' && dm.type !== 'dunkin') continue;
          const d = Math.hypot(dm.x - px, dm.y - py);
          if (d < bt && d < 1400) { bt = d; goal = { x: dm.x, y: dm.y }; }
        }
      }
      if (goal) {
        const d = Math.hypot(goal.x - px, goal.y - py) || 1;
        dirX = (goal.x - px) / d + tx * 0.6; dirY = (goal.y - py) / d + ty * 0.6;
      } else {
        bot.wander += (Math.random() - 0.5) * 0.2;
        dirX = Math.cos(bot.wander) + tx * 0.6; dirY = Math.sin(bot.wander) + ty * 0.6;
      }
      const n = Math.hypot(dirX, dirY) || 1;
      dirX /= n; dirY /= n;
    }
    const k = sc.keys;
    k.W.isDown = dirY < -0.35; k.S.isDown = dirY > 0.35;
    k.A.isDown = dirX < -0.35; k.D.isDown = dirX > 0.35;
    if (minD < 55) sc.tryDash();
  }

  function finalize(sc) {
    if (bot.state.final) return;
    if (bot._curBoss) {
      bot.state.bosses.push({ id: bot._curBoss.id, start: Math.round(bot._curBoss.start),
        dur: +(sc.gameTime - bot._curBoss.start).toFixed(1), outcome: 'ongoing_at_death' });
      bot._curBoss = null;
    }
    bot.state.final = {
      build: bot.build, won: sc.bossesDefeated.length >= 4,
      time: +sc.gameTime.toFixed(1), level: sc.level, kills: sc.kills,
      goldTotal: sc.goldEarnedTotal, goldWallet: sc.gold, cause: sc.lastHitBy || '弹幕/尾迹',
      bossesDefeated: sc.bossesDefeated.slice(), teas: bot.state.teas,
      eco: { ...bot.state.eco },
    };
  }

  bot.startRun = function (build) {
    bot.build = build; bot.cfg = BUILDS[build]; bot.state = freshState();
    bot.wander = Math.random() * Math.PI * 2;
    const sm = g.scene;
    if (sm.isActive('Result')) sm.getScene('Result').scene.start('Home');
    if (sm.isActive('Game')) sm.getScene('Game').scene.start('Home');
    if (!pumpUntil(() => sm.isActive('Home'), 5000)) return 'FAIL: home not active';
    sm.getScene('Home').depart(false);
    if (!pumpUntil(() => sm.isActive('Game') && sm.getScene('Game').player, 8000)) return 'FAIL: game not started';
    instrument(sm.getScene('Game'));
    return 'run started: ' + build;
  };

  bot.run = function (msBudget) {
    msBudget = msBudget || 6000;
    const sm = g.scene;
    const sc = sm.getScene('Game');
    const w0 = performance.now();
    let frames = 0;
    while (performance.now() - w0 < msBudget) {
      for (let b = 0; b < 12; b++) {
        frames++;
        bot.t += 16.7;
        g.loop.step(bot.t);
        if (sc.ended) break;
        trackFrame(sc);
        handleOverlays();
        if (!sm.isPaused('Game') && frames % 2 === 0) drive(sc);
      }
      if (sc.ended) { finalize(sc); break; }
    }
    return bot.status();
  };

  bot.status = function () {
    const sc = g.scene.getScene('Game');
    return {
      build: bot.build, ended: sc.ended, t: +sc.gameTime.toFixed(1), lvl: sc.level,
      hp: Math.round(sc.hp), gold: sc.gold, goldTot: sc.goldEarnedTotal, kills: sc.kills,
      bosses: bot.state.bosses, final: bot.state.final,
    };
  };

  bot.report = function () { return bot.state; };
  return bot;
})();
'bot installed';
