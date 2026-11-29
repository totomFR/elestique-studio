import { TUNINGS } from '../data/scoreTabData';
import { GuitarTone, StringFrets, TuningId } from '../types/tab';

class GuitarSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 3;
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  public playStringNote(
    midi: number,
    startTime: number,
    durationSec: number,
    tone: GuitarTone,
    isPizz = false,
    velocity = 0.7
  ) {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const freq = this.midiToFreq(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    if (tone === 'nylon') {
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc2.frequency.value = freq * 2;
    } else if (tone === 'jazz') {
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc2.frequency.value = freq;
    } else {
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc2.frequency.value = freq * 2;
    }

    osc1.frequency.value = freq;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = tone === 'nylon' ? 0.14 : tone === 'jazz' ? 0.16 : 0.22;

    filter.type = 'lowpass';
    const peakCutoff =
      tone === 'nylon'
        ? Math.min(3600, freq * 5.2)
        : tone === 'jazz'
          ? Math.min(2600, freq * 3.8)
          : Math.min(5800, freq * 8.0);
    const sustainCutoff = tone === 'jazz' ? Math.max(380, freq * 1.6) : Math.max(480, freq * 2.1);

    filter.frequency.setValueAtTime(peakCutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(sustainCutoff, startTime + (isPizz ? 0.14 : 0.45));
    filter.Q.value = tone === 'steel' ? 1.4 : 0.8;

    const effectiveDur = isPizz ? Math.min(durationSec, 0.28) : Math.max(durationSec, 0.45);
    const peakAmp = (tone === 'steel' ? 0.24 : 0.3) * velocity;

    amp.gain.setValueAtTime(0.0001, startTime);
    amp.gain.linearRampToValueAtTime(peakAmp, startTime + 0.009);
    amp.gain.exponentialRampToValueAtTime(peakAmp * (isPizz ? 0.06 : 0.32), startTime + Math.min(effectiveDur * 0.45, 0.35));
    amp.gain.exponentialRampToValueAtTime(0.0001, startTime + effectiveDur + 0.12);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(amp);
    amp.connect(this.masterGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + effectiveDur + 0.16);
    osc2.stop(startTime + effectiveDur + 0.16);
  }

  public playTabEvent(
    frets: StringFrets,
    tuning: TuningId,
    tone: GuitarTone,
    durationSec = 1.1,
    isPizz = false,
    delayOffsetSec = 0
  ) {
    const ctx = this.ensureContext();
    const baseTime = ctx.currentTime + delayOffsetSec;
    const midiOpen = TUNINGS[tuning].midiOpen;

    // Collect active strings from lowest (5) to highest (0) for natural downward strum
    const activeNotes: { stringIdx: number; midi: number }[] = [];
    for (let s = 5; s >= 0; s--) {
      const fret = frets[s];
      if (fret !== null) {
        activeNotes.push({ stringIdx: s, midi: midiOpen[s] + fret });
      }
    }

    const strumStep = activeNotes.length > 1 ? 0.016 : 0;
    activeNotes.forEach((n, idx) => {
      const vel = idx === 0 && activeNotes.length > 1 ? 0.85 : 0.72;
      this.playStringNote(n.midi, baseTime + idx * strumStep, durationSec, tone, isPizz, vel);
    });
  }

  public playMetronomeClick(accent: boolean, delayOffsetSec = 0) {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const t = ctx.currentTime + delayOffsetSec;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1280 : 880, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(accent ? 0.16 : 0.09, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public getCurrentTime(): number {
    return this.ensureContext().currentTime;
  }
}

export const guitarSynth = new GuitarSynthEngine();
