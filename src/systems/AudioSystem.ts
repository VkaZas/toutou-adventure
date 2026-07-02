import { saveStore } from '../meta/save';

/**
 * 程序化 WebAudio 音效（spec §7 音频非重点 → 合成器方案：零素材、零版权、零体积）。
 * 首次用户手势后可用；所有播放前检查 context 状态。
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastPlay = new Map<string, number>();
  private pickupCombo = 0;
  private pickupComboAt = 0;
  private ambientNodes: AudioNode[] = [];

  private ensure(): boolean {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
      } catch {
        return false;
      }
    }
    // 后台标签页/自动播放策略下 context 可能 suspended：尝试恢复，恢复不了就静默跳过
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => { /* 等下一次用户手势 */ });
    this.master!.gain.value = saveStore.load().settings.volume * 0.5;
    return this.ctx.state === 'running';
  }

  /** 节流：同名音效最小间隔（毫秒） */
  private gate(key: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.lastPlay.get(key) ?? 0) < ms) return false;
    this.lastPlay.set(key, now);
    return true;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain).connect(this.master!);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.05);
  }

  private noise(dur: number, vol: number, lowpass = 800, filterType: BiquadFilterType = 'lowpass') {
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master!);
    src.start();
  }

  /** 延迟触发小工具（合成序列用；ctx 不可用时 tone/noise 自己会静默跳过） */
  private at(ms: number, fn: () => void) {
    setTimeout(fn, ms);
  }

  sweep() {
    if (!this.gate('sweep', 180)) return;
    this.noise(0.12, 0.12, 2400);
  }

  hit() {
    if (!this.gate('hit', 90)) return;
    this.noise(0.06, 0.08, 1200);
  }

  pickup() {
    if (!this.gate('pickup', 50)) return;
    const now = performance.now();
    if (now - this.pickupComboAt > 900) this.pickupCombo = 0;
    this.pickupComboAt = now;
    this.pickupCombo = Math.min(12, this.pickupCombo + 1);
    this.tone(500 + this.pickupCombo * 45, 0.1, 'sine', 0.1);
  }

  levelUp() {
    this.tone(392, 0.35, 'triangle', 0.16);
    setTimeout(() => this.tone(494, 0.35, 'triangle', 0.16), 110);
    setTimeout(() => this.tone(587, 0.5, 'triangle', 0.18), 220);
  }

  bell() {
    // 深沉钟声：基频 + 非谐泛音
    this.tone(98, 2.4, 'sine', 0.3);
    this.tone(196.5, 2.0, 'sine', 0.12);
    this.tone(261, 1.4, 'sine', 0.06);
  }

  hurt() {
    if (!this.gate('hurt', 250)) return;
    this.tone(120, 0.18, 'square', 0.14, 60);
  }

  execute() {
    if (!this.gate('execute', 150)) return;
    this.tone(880, 0.22, 'sawtooth', 0.07, 110);
    this.noise(0.18, 0.1, 600);
  }

  bossRoar() {
    this.tone(65, 1.2, 'sawtooth', 0.22, 48);
    this.noise(0.9, 0.16, 300);
  }

  stinger(win: boolean) {
    if (win) {
      this.tone(523, 0.6, 'triangle', 0.18);
      setTimeout(() => this.tone(659, 0.6, 'triangle', 0.18), 180);
      setTimeout(() => this.tone(784, 1.0, 'triangle', 0.2), 360);
    } else {
      this.tone(220, 0.8, 'sawtooth', 0.14, 110);
      setTimeout(() => this.tone(147, 1.4, 'sawtooth', 0.14, 73), 300);
    }
  }

  // ─────────────────────────── Task 17 新增音效 ───────────────────────────

  /** 收银「叮」（奶茶/网购付款）：高频双铃 + 抽屉合上的轻噪 */
  cashRegister() {
    if (!this.gate('cash', 120)) return;
    this.tone(1568, 0.28, 'sine', 0.14);
    this.tone(2093, 0.22, 'sine', 0.08);
    this.at(70, () => this.noise(0.05, 0.05, 3200));
  }

  /** 吸奶茶啵啵声（Q 使用外带）：三连低频「啵」上滑 + 尾口咕咚 */
  sipBoba() {
    if (!this.gate('sip', 300)) return;
    for (let i = 0; i < 3; i++) {
      this.at(i * 110, () => this.tone(180 + i * 40, 0.09, 'sine', 0.14, 420 + i * 60));
    }
    this.at(360, () => this.tone(300, 0.16, 'sine', 0.1, 130));
  }

  /** 火鸡咯咯（Boss 战外低频环境点缀）：一串短促下行「咯」，音量极低 + 长节流 */
  turkeyGobble() {
    if (!this.gate('gobble', 7000)) return;
    const n = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      this.at(i * 90, () => this.tone(250 - i * 18 + Math.random() * 20, 0.07, 'square', 0.028, 150));
    }
  }

  /** 完美闪避钟音（清脆高频铃，与深沉 bell 区分） */
  dodgeChime() {
    if (!this.gate('chime', 200)) return;
    this.tone(1318.5, 0.5, 'sine', 0.14);
    this.tone(1975.5, 0.4, 'sine', 0.07);
    this.at(60, () => this.tone(2637, 0.3, 'sine', 0.04));
  }

  /** 破防碎裂：闷响 + 高频噪声崩裂 + 三粒下行玻璃碴 */
  shatter() {
    if (!this.gate('shatter', 400)) return;
    this.tone(90, 0.3, 'square', 0.16, 45);
    this.noise(0.3, 0.16, 2600, 'highpass');
    for (const [ms, f] of [[60, 1900], [130, 1500], [210, 1150]] as const) {
      this.at(ms, () => this.tone(f, 0.12, 'triangle', 0.06, f * 0.7));
    }
  }

  /** QTE 成功：快速上行三连音（比 levelUp 更「弹」） */
  qteSuccess() {
    this.tone(659, 0.14, 'triangle', 0.16);
    this.at(90, () => this.tone(880, 0.14, 'triangle', 0.16));
    this.at(180, () => this.tone(1318.5, 0.4, 'triangle', 0.18));
  }

  /** QTE 失败：软「咘呜」下滑（无惩罚，音色也不重） */
  qteFail() {
    this.tone(220, 0.35, 'triangle', 0.12, 110);
    this.at(160, () => this.tone(147, 0.45, 'triangle', 0.09, 98));
  }

  /** 连击档位递进音（tierIdx 0-3 逐档升调，最后档补一记高音） */
  comboTier(tierIdx: number) {
    const base = 523 * Math.pow(1.19, tierIdx); // 每档约升三度
    this.tone(base, 0.16, 'triangle', 0.15);
    this.at(90, () => this.tone(base * 1.5, 0.28, 'triangle', 0.16));
    if (tierIdx >= 3) this.at(200, () => this.tone(base * 2, 0.4, 'triangle', 0.14));
  }

  /** Boss 登场低鸣（立绘演出底衬）：亚低频慢涌 + 远处滚雷噪 */
  bossIntro() {
    if (!this.gate('bossIntro', 1500)) return;
    this.tone(48, 2.2, 'sine', 0.24, 36);
    this.tone(72, 1.8, 'sine', 0.1, 54);
    this.noise(1.4, 0.08, 160);
  }

  /** 城市黄昏氛围底噪（比前作暗色小调明亮：A 大调三和音 + 高位微光） */
  startAmbient() {
    if (!this.ensure() || this.ambientNodes.length > 0) return;
    const ctx = this.ctx!;
    for (const [freq, vol] of [
      [110, 0.038],   // A2 底
      [164.8, 0.024], // E3 五度
      [277.2, 0.014], // C#4 大三度（亮色来源）
      [440, 0.006],   // A4 微光
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = vol;
      lfo.frequency.value = 0.12 + Math.random() * 0.14; // 比前作稍快的漂移=更有生气
      lfoGain.gain.value = vol * 0.45;
      lfo.connect(lfoGain).connect(gain.gain);
      osc.connect(gain).connect(this.master!);
      osc.start();
      lfo.start();
      this.ambientNodes.push(osc, lfo, gain);
    }
  }

  stopAmbient() {
    for (const n of this.ambientNodes) {
      try {
        (n as OscillatorNode).stop?.();
      } catch {
        /* already stopped */
      }
      n.disconnect();
    }
    this.ambientNodes = [];
  }

  setPaused(paused: boolean) {
    if (!this.ctx) return;
    if (paused) this.ctx.suspend().catch(() => { /* closed 等状态：忽略 */ });
    else this.ctx.resume().catch(() => { /* 无手势/后台：忽略 */ });
  }
}

export const audio = new AudioSystem();
