import type { SourceId } from './blessingTypes';
import type { StatusId } from './statusDefs';

// 五大构筑来源（spec §5.1）：运动/科研=头头本人的两面，其余为三位守护者
export interface SourceDef {
  id: SourceId;
  nameZh: string;
  title: string;
  color: number;
  portrait: string;
  /** 招牌状态（spec §5.2 状态黑板归属） */
  signatureStatus: StatusId;
  /** 结缘卡角标短语 */
  tagline: string;
}

export const SOURCES: SourceDef[] = [
  {
    id: 'sport', nameZh: '运动系', title: '泳池与冰场的头头', color: 0x4fc3f7,
    portrait: 'src_sport', signatureStatus: 'chill',
    tagline: '自由泳、芭蕾、花滑，全都会一点点',
  },
  {
    id: 'science', nameZh: '科研系', title: '单细胞测序大师', color: 0xb388ff,
    portrait: 'src_science', signatureStatus: 'marked',
    tagline: '先标记，再引爆，p<0.05',
  },
  {
    id: 'vkazas', nameZh: 'vkazas', title: '嘴硬心软的程序员', color: 0xffd54f,
    portrait: 'src_vkazas', signatureStatus: 'lectured',
    tagline: '说教输出，字字暴击',
  },
  {
    id: 'danta', nameZh: '蛋挞', title: '乖张的布偶猫', color: 0xffcc80,
    portrait: 'src_danta', signatureStatus: 'burn',
    tagline: '臭臭、掉毛、半夜乱跑',
  },
  {
    id: 'boar', nameZh: '野猪仙女', title: '哼哼作响的守护灵', color: 0xf48fb1,
    portrait: 'src_boar', signatureStatus: 'wither',
    tagline: '猪突猛进，处决一切',
  },
];

export const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));
