import Phaser from 'phaser';
import type { GameScene } from './GameScene';
import { TEA_SHOP_BY_ID, TEA_EVENTS, DUNKIN_JOKES, type TeaItem } from '../data/teaMenus';
import { audio } from '../systems/AudioSystem';

interface TeaShopData {
  game: GameScene;
  shopId: string;
  onExit: () => void;
}

/**
 * 奶茶店 overlay（spec §4）：进店全局暂停 → 事件卡 1 张 → 菜单（金币支付、
 * 全局购买 CD 45s、外带 ×1.3 存杯位）→ 出店由 LandmarkController 做无敌+击退波。
 */
export class TeaShopOverlay extends Phaser.Scene {
  private game2!: GameScene;
  private data2!: TeaShopData;
  private eventDiscount = 0;
  private eventDurBonus = 0;
  private eventExtraStamp = 0;
  private menuTexts: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('TeaShop');
  }

  create(data: TeaShopData) {
    this.game2 = data.game;
    this.data2 = data;
    this.eventDiscount = 0;
    this.eventDurBonus = 0;
    this.eventExtraStamp = 0;
    this.menuTexts = [];

    const shop = TEA_SHOP_BY_ID.get(data.shopId)!;
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6);
    this.add.rectangle(640, 370, 820, 560, 0x1e1a26, 0.97).setStrokeStyle(3, shop.color);
    this.add.image(400, 200, shop.facade).setScale(1.1);
    this.add.text(700, 160, shop.nameZh, { fontFamily: 'serif', fontSize: '34px', color: '#e8c86a' }).setOrigin(0.5);

    // 事件卡（1 张）
    const isDunkin = data.shopId === 'dunkin';
    let eventText: string;
    if (isDunkin) {
      eventText = DUNKIN_JOKES[Math.floor(Math.random() * DUNKIN_JOKES.length)];
    } else {
      const ev = TEA_EVENTS[Math.floor(Math.random() * TEA_EVENTS.length)];
      eventText = ev.text;
      if (ev.effect?.key === 'discountPct') this.eventDiscount = ev.effect.value;
      if (ev.effect?.key === 'buffDurPct') this.eventDurBonus = ev.effect.value;
      if (ev.effect?.key === 'extraStamp') this.eventExtraStamp = ev.effect.value;
    }
    this.add.text(640, 270, `“${eventText}”`, {
      fontFamily: 'serif', fontSize: '17px', color: '#c8b8a0', fontStyle: 'italic', wordWrap: { width: 720 }, align: 'center',
    }).setOrigin(0.5);

    this.renderMenu(shop.menu);

    this.add.text(640, 636, '[Esc / 点这里] 端着奶茶出门', { fontFamily: 'monospace', fontSize: '16px', color: '#8a8a92' })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.exit());
    this.input.keyboard!.on('keydown-ESC', () => this.exit());
  }

  private renderMenu(menu: TeaItem[]) {
    for (const t of this.menuTexts) t.destroy();
    this.menuTexts = [];
    const now = this.game2.gameTime;
    const tea = this.game2.tea;
    const cdLeft = tea.purchaseCdRemaining(now);
    if (cdLeft > 0) {
      this.menuTexts.push(
        this.add.text(640, 330, `刚喝过一杯——购买冷却 ${Math.ceil(cdLeft)}s`, { fontFamily: 'monospace', fontSize: '15px', color: '#e8b04a' }).setOrigin(0.5),
      );
    }
    menu.forEach((item, i) => {
      const y = 372 + i * 62;
      const price = tea.price(item, false, this.eventDiscount);
      const priceTakeout = tea.price(item, true, this.eventDiscount);
      const priceLabel = item.free ? '免费' : `${price}💰`;
      const line = this.add.text(280, y, `${item.signature ? '★' : '·'} ${item.nameZh}  ${priceLabel}\n  ${item.desc}`, {
        fontFamily: 'serif', fontSize: '16px', color: '#e0d8c8',
      });
      this.menuTexts.push(line);
      const canBuy = cdLeft <= 0 && (item.free || this.game2.gold >= price);
      const buyBtn = this.add.text(790, y + 8, '[喝]', {
        fontFamily: 'monospace', fontSize: '17px', color: canBuy ? '#a5d6a7' : '#555555',
      }).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.buy(item, false));
      this.menuTexts.push(buyBtn);
      if (!item.free) {
        const canTakeout = cdLeft <= 0 && this.game2.gold >= priceTakeout && !tea.takeoutItem;
        const toBtn = this.add.text(860, y + 8, `[外带 ${priceTakeout}💰]`, {
          fontFamily: 'monospace', fontSize: '15px', color: canTakeout ? '#80d8ff' : '#555555',
        }).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.buy(item, true));
        this.menuTexts.push(toBtn);
      }
    });
  }

  private buy(item: TeaItem, takeout: boolean) {
    const game = this.game2;
    const tea = game.tea;
    const now = game.gameTime;
    if (!tea.canPurchase(now)) return;
    const price = item.free ? 0 : tea.price(item, takeout, this.eventDiscount);
    if (takeout && tea.takeoutItem) return;
    if (price > 0 && !game.spendGold(price)) return;
    tea.notePurchase(now);
    audio.cashRegister();
    game.incStat('tea_cups');
    if (takeout) {
      tea.storeTakeout(item);
      game.toast(`外带 ${item.nameZh} 已存入杯位——按 Q 使用`);
    } else {
      tea.applyBuff(item, this.eventDurBonus);
    }
    // 集点卡：第 3 杯免费送招牌（spec §4）
    const freebie = tea.addStamp(this.data2.shopId, this.eventExtraStamp);
    if (freebie) game.toast(`集点满啦！赠送招牌 ${freebie}（已进外带位）`);
    this.eventExtraStamp = 0;
    const shop = TEA_SHOP_BY_ID.get(this.data2.shopId)!;
    this.renderMenu(shop.menu);
  }

  private exit() {
    this.scene.stop();
    this.game2.overlayClosed();
    this.game2.resumeGame('teashop');
    this.data2.onExit();
  }
}
