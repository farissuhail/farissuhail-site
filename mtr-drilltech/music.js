/**
 * HWU x GAMING: a quiet soundtrack, synthesised in the browser.
 *
 * Original music: four slow chords, a soft bass, and a light pulse and plucked notes
 * while a job is running. Nothing is loaded and nothing is recorded; every note is an
 * oscillator. It stays under the game's own cues, falls silent when the tab is hidden,
 * and has its own switch (Music: on / off).
 *
 *   const music = createMusic(() => audioContext)
 *   music.start() / music.stop()
 *   music.mood('menu' | 'job')
 */
const BEAT = 0.75;                 // seconds: 80 beats a minute
const BAR = 8;                     // beats to a chord
// Bass note, then the chord, as MIDI numbers: A minor 9, F major 7, C major 7, G 6/9.
const CHORDS = [
  [45, [57, 60, 64, 71]],
  [41, [57, 60, 64, 67]],
  [48, [55, 60, 64, 71]],
  [43, [55, 59, 62, 69]],
];
const PLUCK = [0, 2, 1, 3, 2, 1, 3, 2];   // which chord note, one every beat
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createMusic(context) {
  const M = { on: false, mood: 'menu', timer: 0, next: 0, beat: 0, out: null, wet: null, ac: null };

  function chain(ac) {
    if (M.ac === ac && M.out) return;
    M.ac = ac;
    const out = ac.createGain(); out.gain.value = 0.0001;
    const tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2100; tone.Q.value = 0.3;
    // A short echo gives the plucked notes somewhere to go.
    const delay = ac.createDelay(1); delay.delayTime.value = BEAT * 0.75;
    const back = ac.createGain(); back.gain.value = 0.32;
    const wet = ac.createGain(); wet.gain.value = 0.5;
    wet.connect(delay); delay.connect(back); back.connect(delay); delay.connect(tone);
    out.connect(tone); tone.connect(ac.destination);
    M.out = out; M.wet = wet; M.tone = tone;
    wet.connect(out);   // the dry part of a plucked note
  }

  function voice(ac, to, type, freq, at, attack, hold, release, peak, detune = 0) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.setValueAtTime(peak, at + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
    o.connect(g).connect(to);
    o.start(at); o.stop(at + attack + hold + release + 0.05);
  }

  function schedule() {
    const ac = context();
    if (!M.on || !ac || ac.state !== 'running') return;
    chain(ac);
    if (M.next < ac.currentTime) { M.next = ac.currentTime + 0.08; }
    while (M.next < ac.currentTime + 0.9) {
      const at = M.next, step = M.beat % BAR, [bass, chord] = CHORDS[Math.floor(M.beat / BAR) % CHORDS.length];
      const job = M.mood === 'job';
      if (step === 0) {
        const len = BAR * BEAT;
        for (const n of chord) {
          voice(ac, M.out, 'triangle', hz(n), at, 1.6, len - 2.2, 2.6, 0.02, -5);
          voice(ac, M.out, 'sine', hz(n), at, 1.9, len - 2.4, 2.6, 0.018, 6);
        }
        voice(ac, M.out, 'sine', hz(bass), at, 0.5, len - 1.6, 1.6, 0.075);
      }
      if (job) {
        // A soft pulse on the first and fifth beat, and one plucked note a beat.
        if (step === 0 || step === 4) {
          const o = ac.createOscillator(), g = ac.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(92, at); o.frequency.exponentialRampToValueAtTime(46, at + 0.16);
          g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.09, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
          o.connect(g).connect(M.out); o.start(at); o.stop(at + 0.34);
        }
        voice(ac, M.wet, 'triangle', hz(chord[PLUCK[step]] + 12), at, 0.012, 0.03, 0.55, 0.028);
      } else if (step === 2 || step === 6) {
        voice(ac, M.wet, 'sine', hz(chord[step === 2 ? 3 : 1] + 12), at, 0.02, 0.05, 1.2, 0.016);
      }
      M.beat += 1; M.next += BEAT;
    }
  }

  function level(v, sec = 1.2) {
    const ac = M.ac;
    if (!ac || !M.out) return;
    const g = M.out.gain, t = ac.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t);
    g.exponentialRampToValueAtTime(Math.max(0.0001, v), t + sec);
  }

  const FULL = 0.5;   // the whole mix sits near the level of one of the game's cues
  function start() {
    if (M.on) return;
    M.on = true; M.beat = 0; M.next = 0;
    clearInterval(M.timer);
    M.timer = setInterval(() => { schedule(); if (M.out && !M.up && M.ac?.state === 'running' && !document.hidden) { M.up = true; level(FULL, 2.5); } }, 180);
    schedule();
  }
  function stop() {
    if (!M.on) return;
    M.on = false; M.up = false;
    clearInterval(M.timer);
    level(0.0001, 0.6);
  }
  // A hidden tab is silent; coming back fades it in again.
  document.addEventListener('visibilitychange', () => { if (!M.on) return; if (document.hidden) { M.up = false; level(0.0001, 0.3); } });

  return {
    start, stop,
    mood(name) { M.mood = name === 'job' ? 'job' : 'menu'; },
    get state() { return { on: M.on, mood: M.mood, beat: M.beat, playing: !!(M.on && M.ac?.state === 'running'), level: M.out ? +M.out.gain.value.toFixed(3) : 0 }; },
  };
}
