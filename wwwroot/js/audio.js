// Builds the soundtrack for a trailer recipe with Tone.js. Every note is scheduled
// from the recipe (style, bpm, root note, mode and seed), so a trailer always sounds the same.

const MODES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};

const PROGRESSIONS = {
  minor: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 5, 6, 4], [0, 4, 5, 3]],
  major: [[0, 4, 5, 3], [0, 3, 4, 4], [0, 5, 3, 4], [0, 1, 4, 0]],
  dorian: [[0, 3, 6, 4], [0, 6, 3, 4], [0, 4, 3, 6]],
  phrygian: [[0, 1, 5, 4], [0, 5, 1, 4], [0, 1, 3, 1]],
};

const ENERGY = {
  epic: { kick: 1, hats: 0.75, snare: 0.9, arp: 0.9, arpStep: 2, rest: 0.06 },
  adventure: { kick: 1, hats: 0.8, snare: 0.7, arp: 1, arpStep: 2, rest: 0.08 },
  scifi: { kick: 0.8, hats: 0.9, snare: 0, arp: 0.9, arpStep: 1, rest: 0.12 },
  fantasy: { kick: 0.7, hats: 0.55, snare: 0, arp: 0.9, arpStep: 1, rest: 0.1 },
  tension: { kick: 0.6, hats: 0.5, snare: 0, arp: 0.45, arpStep: 1, rest: 0.25 },
  crime: { kick: 1, hats: 0.7, snare: 0.45, arp: 0.35, arpStep: 2, rest: 0.2 },
  mystery: { kick: 0.6, hats: 0.45, snare: 0, arp: 0.8, arpStep: 1, rest: 0.2 },
  drama: { kick: 0.5, hats: 0.3, snare: 0, arp: 0.5, arpStep: 2, rest: 0.32 },
  horror: { kick: 0.45, hats: 0.2, snare: 0, arp: 0.3, arpStep: 2, rest: 0.42 },
  comedy: { kick: 0.9, hats: 0.9, snare: 0.55, arp: 1, arpStep: 2, rest: 0.12 },
  romance: { kick: 0.5, hats: 0.3, snare: 0, arp: 0.9, arpStep: 2, rest: 0.28 },
};

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function unlockAudio() {
  if (!window.Tone) return Promise.resolve();
  if (window.Tone.context.state === 'running') return Promise.resolve();
  return window.Tone.start().catch(() => undefined);
}

export function startSoundtrack(audio, times, leadSec = 0.12) {
  const T = window.Tone;
  if (!T) return null;

  const nodes = [];
  const timers = [];
  let stopped = false;
  let master;
  const keep = (node) => {
    nodes.push(node);
    return node;
  };

  try {
    const limiter = keep(new T.Limiter(-2).toDestination());
    master = keep(new T.Volume(-6).connect(limiter));
  } catch {
    return null;
  }

  const t0 = T.now() + leadSec;
  const totalSec = times.totalMs / 1000;
  const t3 = times.t3Ms / 1000;
  const style = ENERGY[audio.style] ? audio.style : 'drama';
  const energy = ENERGY[style];
  const mode = MODES[audio.mode] ? audio.mode : 'minor';
  const scale = MODES[mode];
  const beat = 60 / audio.bpm;
  const bar = beat * 4;
  const rootMidi = audio.root;
  const seed = ((audio.seed >>> 0) ^ Math.floor(audio.seed / 4294967296) ^ (audio.bpm * 131)) >>> 0;
  const rng = makeRng(seed);

  const progs = PROGRESSIONS[mode];
  const prog = progs[Math.floor(rng() * progs.length)];
  const seventh = (style === 'mystery' || style === 'scifi' || style === 'romance') && rng() < 0.6;

  const chordAt = (deg, baseMidi) => {
    const idx = ((deg % 7) + 7) % 7;
    const oct = Math.floor(deg / 7);
    const tones = seventh ? [0, 2, 4, 6] : [0, 2, 4];
    return tones.map((t) => midiToFreq(baseMidi + oct * 12 + scale[(idx + t) % 7] + 12 * Math.floor((idx + t) / 7)));
  };

  // --- pad ---
  try {
    const pad = keep(
      new T.PolySynth(T.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.55, decay: 0.5, sustain: 0.72, release: 1.7 },
      })
    );
    pad.maxPolyphony = 12;
    pad.volume.value = -19;
    const padFilter = keep(new T.Filter(1500, 'lowpass'));
    const reverb = keep(new T.Freeverb({ roomSize: 0.72, dampening: 2200, wet: 0.35 }));
    pad.connect(padFilter);
    padFilter.connect(reverb);
    reverb.connect(master);

    const padEnd = Math.min(totalSec + 0.4, t3 + 1.8);
    let barIdx = 0;
    for (let time = 0; time < padEnd - 0.15; time += bar, barIdx++) {
      const deg = prog[barIdx % prog.length];
      const freqs = chordAt(deg, rootMidi + 24);
      const dur = Math.max(0.5, Math.min(bar * 1.04, padEnd - time + 0.8));
      pad.triggerAttackRelease(freqs, dur, t0 + time, barIdx === 0 ? 0.55 : 0.72);
    }
  } catch {
    // The rest of the soundtrack can still play without the pad.
  }

  // --- bass ---
  try {
    const bass = keep(
      new T.MonoSynth({
        oscillator: { type: 'sawtooth' },
        filter: { Q: 1, type: 'lowpass', rolloff: -24 },
        envelope: { attack: 0.01, decay: 0.25, sustain: 0.35, release: 0.3 },
        filterEnvelope: { attack: 0.01, decay: 0.2, sustain: 0.3, release: 0.4, baseFrequency: 90, octaves: 2.2 },
      })
    );
    bass.volume.value = -13;
    bass.connect(master);

    const step = beat / 2;
    const bassEnd = t3 - 0.06;
    for (let time = 0, i = 0; time < bassEnd; time += step, i++) {
      if (i > 0 && rng() < energy.rest) continue;
      const deg = prog[Math.floor(time / bar) % prog.length];
      const idx = ((deg % 7) + 7) % 7;
      let midi = rootMidi + 12 + Math.floor(deg / 7) * 12 + scale[idx];
      if (rng() < 0.16) midi += 7;
      else if (rng() < 0.08) midi += 12;
      bass.triggerAttackRelease(midiToFreq(midi), step * 0.82, t0 + time, i % 2 === 0 ? 0.8 : 0.55);
    }
  } catch {
    // Ignore and keep other parts.
  }

  // --- drums ---
  try {
    const kick = keep(
      new T.MembraneSynth({
        pitchDecay: 0.05,
        octaves: 6,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.001, decay: 0.3, sustain: 0.01, release: 0.3 },
      })
    );
    kick.volume.value = -9;
    kick.connect(master);

    const snare = keep(
      new T.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.05 },
      })
    );
    snare.volume.value = -18;
    const snareFilter = keep(new T.Filter(1800, 'bandpass').connect(master));
    snare.connect(snareFilter);

    const hat = keep(
      new T.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 },
      })
    );
    hat.volume.value = -26;
    const hatFilter = keep(new T.Filter(7500, 'highpass').connect(master));
    hat.connect(hatFilter);

    const drumEnd = t3 - 0.08;
    const step = beat / 2;
    for (let time = 0, i = 0; time < drumEnd; time += step, i++) {
      const barNum = Math.floor(time / bar + 1e-6);
      const pos = i % 8; // 8 eighth notes in a bar
      if (pos === 0) kick.triggerAttackRelease(42, 0.3, t0 + time, 0.95);
      else if (barNum >= 1 && pos === 4 && energy.kick >= 0.5) kick.triggerAttackRelease(42, 0.3, t0 + time, 0.85);
      else if (barNum >= 1 && (pos === 3 || pos === 5 || pos === 7) && rng() < 0.2 * energy.kick) {
        kick.triggerAttackRelease(42, 0.22, t0 + time, 0.6);
      }

      if (energy.snare > 0 && barNum >= 1 && (pos === 2 || pos === 6) && rng() < energy.snare) {
        snare.triggerAttackRelease(0.16, t0 + time, 0.8);
      }

      if (barNum >= 1 && rng() < energy.hats * 0.92) {
        hat.triggerAttackRelease(0.05, t0 + time, pos % 2 === 0 ? 0.75 : 0.4);
      }
    }
  } catch {
    // Ignore and keep other parts.
  }

  // --- arp ---
  try {
    const arp = keep(new T.PluckSynth({ attackNoise: 1, dampening: 3000, resonance: 0.86 }));
    arp.volume.value = -13;
    const delay = keep(new T.FeedbackDelay({ delayTime: beat / 2, feedback: 0.22, wet: 0.2 }));
    arp.connect(delay);
    delay.connect(master);

    const pattern = [];
    for (let i = 0; i < 8; i++) pattern.push(Math.floor(rng() * 4));
    const step = beat * (energy.arpStep === 1 ? 0.25 : 0.5);
    const arpStart = bar;
    const arpEnd = t3 - 0.12;
    for (let time = arpStart, i = 0; time < arpEnd; time += step, i++) {
      if (rng() > energy.arp) continue;
      const deg = prog[Math.floor(time / bar) % prog.length];
      const freqs = chordAt(deg, rootMidi + 36);
      const note = freqs[pattern[i % pattern.length] % freqs.length];
      arp.triggerAttack(note, t0 + time, 0.55);
    }
  } catch {
    // Ignore and keep other parts.
  }

  // --- sound effects from recipe cues ---
  const noiseFx = (type, tStart, tEnd, gainPeak, filterType, f0, f1, q = 1) => {
    try {
      const noise = keep(new T.Noise(type).start(tStart).stop(tEnd + 0.06));
      const filter = keep(new T.Filter(f0, filterType));
      filter.Q.value = q;
      const gain = keep(new T.Gain(0).connect(master));
      noise.connect(filter);
      filter.connect(gain);
      const dur = Math.max(0.05, tEnd - tStart);
      gain.gain.setValueAtTime(0.0001, tStart);
      gain.gain.exponentialRampToValueAtTime(gainPeak, tStart + dur * 0.5);
      gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);
      filter.frequency.setValueAtTime(f0, tStart);
      filter.frequency.exponentialRampToValueAtTime(f1, tEnd);
    } catch {
      // Sound effect is optional.
    }
  };

  const hasCue = (type) => audio.cues.some((c) => c.type === type);

  for (const cue of audio.cues) {
    const t = t0 + cue.atMs / 1000;
    const end = t0 + cue.endMs / 1000;
    try {
      if (cue.type === 'whoosh') {
        noiseFx('pink', t, end, 0.5, 'bandpass', 350, 3000, 1.1);
      } else if (cue.type === 'riser') {
        const dur = Math.max(0.3, end - t);
        noiseFx('white', t, end, 0.3, 'highpass', 260, 3200, 0.8);
        const syn = keep(
          new T.Synth({
            oscillator: { type: 'sawtooth' },
            envelope: { attack: dur * 0.9, decay: 0.1, sustain: 0.9, release: 0.08 },
          }).connect(master)
        );
        syn.volume.value = -19;
        syn.frequency.setValueAtTime(midiToFreq(rootMidi + 24), t);
        syn.frequency.exponentialRampToValueAtTime(midiToFreq(rootMidi + 36), end);
        syn.triggerAttack(t);
        syn.triggerRelease(end + 0.02);
      } else if (cue.type === 'impact') {
        const boom = keep(
          new T.MembraneSynth({
            pitchDecay: 0.32,
            octaves: 5,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.002, decay: 1.15, sustain: 0.01, release: 0.8 },
          }).connect(master)
        );
        boom.volume.value = -4;
        boom.triggerAttackRelease(36, 1.3, t, 1);
        const burst = keep(
          new T.NoiseSynth({
            noise: { type: 'pink' },
            envelope: { attack: 0.002, decay: 0.55, sustain: 0, release: 0.1 },
          }).connect(master)
        );
        burst.volume.value = -9;
        burst.triggerAttackRelease(0.6, t, 0.7);
      } else if (cue.type === 'braam') {
        const synth = keep(
          new T.PolySynth(T.Synth, {
            oscillator: { type: 'sawtooth' },
            envelope: { attack: 0.02, decay: 1.1, sustain: 0.05, release: 1.0 },
          })
        );
        synth.volume.value = -15;
        const dist = keep(new T.Distortion(0.35));
        const lp = keep(new T.Filter(750, 'lowpass'));
        synth.connect(dist);
        dist.connect(lp);
        lp.connect(master);
        const base = midiToFreq(rootMidi + 12);
        synth.triggerAttackRelease([base, base * 1.5, base * 2, base * 2.996], 1.3, t, 0.7);
      } else if (cue.type === 'thunder') {
        const synth = keep(
          new T.NoiseSynth({
            noise: { type: 'brown' },
            envelope: { attack: 0.02, decay: 1.1, sustain: 0, release: 0.2 },
          })
        );
        synth.volume.value = -11;
        const lp = keep(new T.Filter(240, 'lowpass').connect(master));
        synth.connect(lp);
        synth.triggerAttackRelease(1.1, t, 0.9);
      } else if (cue.type === 'chime') {
        const synth = keep(
          new T.PolySynth(T.Synth, {
            oscillator: { type: 'sine' },
            envelope: { attack: 0.004, decay: 0.9, sustain: 0, release: 0.8 },
          }).connect(master)
        );
        synth.volume.value = -15;
        const base = midiToFreq(rootMidi + 36);
        [base, base * 1.5, base * 2].forEach((f, i) => synth.triggerAttackRelease(f, 1.0, t + i * 0.13, 0.6));
      }
    } catch {
      // A single failed cue should never stop the trailer.
    }
  }

  if (!hasCue('impact')) noiseFx('pink', t0 + t3 - 0.3, t0 + t3, 0.3, 'bandpass', 300, 1600, 1);

  const dispose = () => {
    if (stopped) return;
    stopped = true;
    timers.forEach((id) => clearTimeout(id));
    for (const node of nodes.reverse()) {
      try {
        node.dispose();
      } catch {
        // Already disposed.
      }
    }
    nodes.length = 0;
  };
  timers.push(setTimeout(dispose, (leadSec + totalSec + 2.4) * 1000));

  return {
    setMuted(value) {
      try {
        master.mute = !!value;
      } catch {
        // Ignore.
      }
    },
    stop: dispose,
  };
}
