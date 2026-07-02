// 奶茶店经济（spec §4/§9）：6 品牌暗示化 + Dunkin' 寒酸补给，共 7 店型。
// 价格：普通款 60-90，招牌 120；外带 ×1.3；全局购买 CD 45s；同类 buff 不叠加只刷新。
// buff.key 由 GameScene 的奶茶 buff 通道消费；visual 为外观状态键（§4 一眼可读）。

export interface TeaBuff {
  key: string;
  value: number;
  /** 秒 */
  duration: number;
  /** 外观状态键：boba_particles / cream_mustache / purple_tint / mango_ring ... */
  visual: string;
}

export interface TeaItem {
  id: string;
  nameZh: string;
  price: number;
  desc: string;
  buff: TeaBuff;
  signature?: boolean;
  /** Dunkin' 免费寒酸补给专用 */
  free?: boolean;
}

export interface TeaShopDef {
  id: string;
  nameZh: string;
  color: number;
  facade: string;
  /** 需解锁矩阵上架（spec §8.2：3 家品牌走解锁） */
  unlockable?: boolean;
  menu: TeaItem[];
}

export const TEA_SHOPS: TeaShopDef[] = [
  {
    id: 'heytea', nameZh: '嘿茶', color: 0x37474f, facade: 'shop_heytea',
    menu: [
      {
        id: 'ht_boba', nameZh: '黑糖波霸鲜奶', price: 75, desc: '攻击力 +20%，喝完想打拳',
        buff: { key: 'atkPct', value: 0.2, duration: 40, visual: 'boba_particles' },
      },
      {
        id: 'ht_cheese', nameZh: '芝士奶盖绿', price: 70, desc: '获得一层奶盖护盾（脸上也有一层）',
        buff: { key: 'shield', value: 25, duration: 45, visual: 'cream_mustache' },
      },
      {
        id: 'ht_grape', nameZh: '多肉葡萄爆爆', price: 120, desc: '移速 +18%，全身发紫带速度线', signature: true,
        buff: { key: 'moveSpeedPct', value: 0.18, duration: 40, visual: 'purple_tint' },
      },
    ],
  },
  {
    id: 'gongcha', nameZh: '贡茶坊', color: 0x8d6e63, facade: 'shop_gongcha',
    menu: [
      {
        id: 'gc_pearl', nameZh: '招牌珍珠奶茶', price: 65, desc: '攻击力 +15%，经典就是经典',
        buff: { key: 'atkPct', value: 0.15, duration: 40, visual: 'boba_particles' },
      },
      {
        id: 'gc_dirty', nameZh: '阿华田脏脏', price: 85, desc: '每秒回血 2 点，脏但暖',
        buff: { key: 'regen', value: 2, duration: 30, visual: 'cocoa_smudge' },
      },
      {
        id: 'gc_panda', nameZh: '黑白熊猫奶盖', price: 120, desc: '暴击率 +15%，黑白分明下手稳', signature: true,
        buff: { key: 'critChance', value: 0.15, duration: 40, visual: 'panda_ears' },
      },
    ],
  },
  {
    id: 'yifang', nameZh: '一芳芳', color: 0x66bb6a, facade: 'shop_yifang',
    menu: [
      {
        id: 'yf_fruit', nameZh: '水果茶', price: 60, desc: '拾取范围 +40%，果香引来金币',
        buff: { key: 'pickupPct', value: 0.4, duration: 40, visual: 'fruit_sparkle' },
      },
      {
        id: 'yf_cane', nameZh: '甘蔗青茶', price: 80, desc: '技能冷却 -15%，清爽提速',
        buff: { key: 'cooldownPct', value: 0.15, duration: 35, visual: 'green_glow' },
      },
      {
        id: 'yf_mango', nameZh: '杨枝甘露', price: 120, desc: '拾取范围 +80%，芒果色光圈吸金', signature: true,
        buff: { key: 'pickupPct', value: 0.8, duration: 40, visual: 'mango_ring' },
      },
    ],
  },
  {
    id: 'cixi', nameZh: '慈禧太后奶茶', color: 0xd4af37, facade: 'shop_cixi', unlockable: true,
    menu: [
      {
        id: 'cx_red', nameZh: '太后同款红茶', price: 70, desc: '攻击力 +18%，喝了想垂帘听政',
        buff: { key: 'atkPct', value: 0.18, duration: 40, visual: 'gold_steam' },
      },
      {
        id: 'cx_double', nameZh: '御膳双拼', price: 90, desc: '生命上限 +20%，宫廷分量',
        buff: { key: 'maxHpPct', value: 0.2, duration: 45, visual: 'jade_glow' },
      },
      {
        id: 'cx_oolong', nameZh: '垂帘听政冻顶乌龙', price: 120, desc: '全属性 +8%，一杯掌握全场', signature: true,
        buff: { key: 'allStatsPct', value: 0.08, duration: 40, visual: 'curtain_shimmer' },
      },
    ],
  },
  {
    id: 'tigersugar', nameZh: '老虎堂堂', color: 0x4e342e, facade: 'shop_tigersugar', unlockable: true,
    menu: [
      {
        id: 'ts_stripe', nameZh: '虎纹黑糖', price: 80, desc: '攻击力 +25%，杯壁挂虎纹',
        buff: { key: 'atkPct', value: 0.25, duration: 35, visual: 'tiger_stripes' },
      },
      {
        id: 'ts_storm', nameZh: '虎虎生风冰沙', price: 75, desc: '移速 +15%，跑起来带风声',
        buff: { key: 'moveSpeedPct', value: 0.15, duration: 40, visual: 'wind_lines' },
      },
      {
        id: 'ts_paw', nameZh: '老虎爪爪厚乳', price: 120, desc: '暴击率 +10% 且暴伤 +30%，一爪一个', signature: true,
        buff: { key: 'critPack', value: 0.1, duration: 40, visual: 'paw_stamp' },
      },
    ],
  },
  {
    id: 'kungfupanda', nameZh: '功夫熊茶', color: 0x263238, facade: 'shop_kungfupanda', unlockable: true,
    menu: [
      {
        id: 'kf_stance', nameZh: '扎马步青茶', price: 70, desc: '受到伤害 -20%，下盘稳如泰山',
        buff: { key: 'damageTakenPct', value: -0.2, duration: 40, visual: 'stance_dust' },
      },
      {
        id: 'kf_palm', nameZh: '一掌拍碎柠檬茶', price: 85, desc: '攻击力 +20%，柠檬都是掌劈的',
        buff: { key: 'atkPct', value: 0.2, duration: 40, visual: 'palm_flash' },
      },
      {
        id: 'kf_hug', nameZh: '功夫抱抱奶绿', price: 120, desc: '护盾 30 点 + 每秒回血 1，被熊抱住的安全感', signature: true,
        buff: { key: 'shieldRegen', value: 30, duration: 45, visual: 'panda_hug' },
      },
    ],
  },
  {
    // Dunkin'：免费寒酸补给（§3.3），CD 长、无选择权、冷笑话事件池
    id: 'dunkin', nameZh: '当肯甜甜圈', color: 0xff6f00, facade: 'shop_dunkin',
    menu: [
      {
        id: 'dk_iced', nameZh: '冰美式（水感十足）', price: 0, free: true, desc: '攻速小幅 +8%，咖啡因聊胜于无',
        buff: { key: 'atkSpeedPct', value: 0.08, duration: 25, visual: 'coffee_jitter' },
      },
      {
        id: 'dk_munchkin', nameZh: 'Munchkin 甜甜圈球', price: 0, free: true, desc: '回复 10% 生命，一口一个',
        buff: { key: 'healPct', value: 0.1, duration: 0, visual: 'sugar_dust' },
      },
    ],
  },
];

export const TEA_SHOP_BY_ID = new Map(TEA_SHOPS.map((s) => [s.id, s]));

// ─── 进店事件卡（§4：进店全局暂停 → 事件卡 1 张 + 菜单）───
export interface TeaEventCard {
  id: string;
  text: string;
  /** 可选小效果（key 由 TeaShopOverlay 消费） */
  effect?: { key: string; value: number };
}

export const TEA_EVENTS: TeaEventCard[] = [
  { id: 'ev_stamp', text: '店员多盖了一个集点章！“嘘，别告诉老板。”', effect: { key: 'extraStamp', value: 1 } },
  { id: 'ev_pearlBonus', text: '珍珠今天煮多了，本单加料不加价。', effect: { key: 'buffDurPct', value: 0.2 } },
  { id: 'ev_spill', text: '前面的顾客手滑打翻了一整杯。地板很滑，但跟你没关系。' },
  { id: 'ev_wifi', text: '店里 Wi-Fi 密码是 milktea123。你默默记下了，虽然不知道有什么用。' },
  { id: 'ev_catSeen', text: '窗外好像有只布偶猫路过？再看已经不见了。' },
  { id: 'ev_discount', text: '会员日！本单 9 折。', effect: { key: 'discountPct', value: 0.1 } },
  { id: 'ev_queue', text: '前面有人点了 14 杯。店员看了你一眼，眼神里全是求救。' },
  { id: 'ev_newPoster', text: '墙上贴着新品海报：“香菜青柠奶盖”。你决定假装没看见。' },
];

/** Dunkin' 冷笑话事件池（§3.3） */
export const DUNKIN_JOKES: string[] = [
  '“America runs on Dunkin.” 你今天也在 run，很合理。',
  '店员问你要几分糖。这里没有几分糖，只有默认甜到发齁。',
  '甜甜圈中间的洞去哪了？店员说这是波士顿未解之谜。',
  '你排在一辆双排停车的皮卡司机后面。他点了 24 个 munchkins。',
  '收银机坏了，店员心算找零，比收银机还快。',
  '“下一位！”——其实店里只有你一个人。',
];

// ─── 经济常量（§4/§9）───
/** 全局购买 CD（秒），替代同店 CD */
export const PURCHASE_CD = 45;
/** 外带价格倍率（Q 键杯位） */
export const TAKEOUT_MULT = 1.3;
/** 局外带回比例：本局总获得 ×70%，局内消费不影响带回 */
export const GOLD_CARRY_PCT = 0.7;
/** 集点卡：第 N 杯免费送招牌，默认进外带位 */
export const LOYALTY_NTH_FREE = 3;
