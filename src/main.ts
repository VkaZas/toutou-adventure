import Phaser from 'phaser';
import { BootRitual } from './scenes/BootRitual';
import { BootScene } from './scenes/BootScene';
import { HomeScene } from './scenes/HomeScene';
import { GameScene } from './scenes/GameScene';
import { LevelUpOverlay } from './scenes/LevelUpOverlay';
import { TeaShopOverlay } from './scenes/TeaShopOverlay';
import { LetterOverlay } from './scenes/LetterOverlay';
import { ContractOverlay } from './scenes/ContractOverlay';
import { QteOverlay } from './scenes/QteOverlay';
import { PauseMenu } from './scenes/PauseMenu';
import { ResultScene } from './scenes/ResultScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#0e0c12',
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    BootRitual,
    BootScene,
    HomeScene,
    GameScene,
    LevelUpOverlay,
    TeaShopOverlay,
    LetterOverlay,
    ContractOverlay,
    QteOverlay,
    PauseMenu,
    ResultScene,
  ],
});

// 调试/自动化测试句柄
(window as unknown as { __game: Phaser.Game }).__game = game;
