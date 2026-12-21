// Procedural audio: engine, siren, pickups — no audio files needed.
window.GameAudio = (function () {
  var ctx = null, engineOsc = null, engineGain = null, sirenOsc = null, sirenGain = null, muted = false;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
      var filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 700;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
      sirenOsc = ctx.createOscillator(); sirenOsc.type = 'triangle';
      sirenGain = ctx.createGain(); sirenGain.gain.value = 0;
      sirenOsc.connect(sirenGain); sirenGain.connect(ctx.destination);
      sirenOsc.start();
    } catch (e) { ctx = null; }
  }
  function engine(rpm, on) {
    if (!ctx || muted) return;
    engineOsc.frequency.value = 55 + rpm * 190;
    engineGain.gain.value = on ? 0.045 + rpm * 0.05 : 0;
  }
  function siren(on, t) {
    if (!ctx || muted) return;
    sirenOsc.frequency.value = 750 + Math.sin(t * 6) * 220;
    sirenGain.gain.value = on ? 0.028 : 0;
  }
  function blip(freq, dur, type, vol) {
    if (!ctx || muted) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur);
  }
  // ---- radio: 3 procedural stations, scheduled ahead of time ----
  var STATIONS = ['Radio off 📻', 'Chill Station 🌙', 'Energy Station ⚡', 'Bass Station 🎸'];
  var station = 0, radioTimer = null, nextStepTime = 0, step = 0, radioGain = null;
  function note(freq, at, dur, type, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(radioGain); o.start(at); o.stop(at + dur + 0.05);
  }
  var CHORDS = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6],
                [261.6, 329.6, 392, 493.9], [196, 246.9, 293.7, 392]];       // Am7 Fmaj7 Cmaj7 G
  var ARP = [523.3, 587.3, 659.3, 784, 880, 784, 659.3, 587.3, 523.3, 659.3, 784, 1046.5, 880, 784, 659.3, 587.3];
  var BASS = [55, 0, 55, 0, 65.4, 0, 55, 0, 49, 0, 49, 0, 73.4, 0, 82.4, 0];
  function scheduleStep(at) {
    if (station === 1) {                                   // chill pads, one chord / 2s
      CHORDS[step % 4].forEach(function (f) { note(f, at, 2.1, 'triangle', 0.05); });
      note(CHORDS[step % 4][0] / 2, at, 2.1, 'sine', 0.07);
    } else if (station === 2) {                            // upbeat arpeggio 8ths
      note(ARP[step % 16], at, 0.22, 'square', 0.028);
      if (step % 4 === 0) note(130.8, at, 0.3, 'triangle', 0.08);
      if (step % 8 === 4) note(196, at, 0.3, 'triangle', 0.07);
    } else if (station === 3) {                            // bass groove 16ths
      var b = BASS[step % 16];
      if (b) note(b * 2, at, 0.24, 'sawtooth', 0.075);
      if (step % 2 === 1) note(6000, at, 0.03, 'square', 0.008);   // hat tick
      if (step % 8 === 0) note(65.4, at, 0.4, 'sine', 0.12);       // kick-ish
    }
  }
  function radioTick() {
    if (!ctx || station === 0) return;
    var stepDur = station === 1 ? 2 : (station === 2 ? 0.21 : 0.155);
    while (nextStepTime < ctx.currentTime + 0.35) {
      if (!muted) scheduleStep(nextStepTime);
      nextStepTime += stepDur; step++;
    }
  }
  function cycleRadio() {
    station = (station + 1) % 4;
    if (ctx && !radioGain) { radioGain = ctx.createGain(); radioGain.gain.value = 0.9; radioGain.connect(ctx.destination); }
    if (station === 0) { clearInterval(radioTimer); radioTimer = null; }
    else if (!radioTimer && ctx) {
      step = 0; nextStepTime = ctx.currentTime + 0.06;
      radioTimer = setInterval(radioTick, 90); radioTick();
    }
    return STATIONS[station];
  }
  return {
    init: init, engine: engine, siren: siren, cycleRadio: cycleRadio,
    pickup: function () { blip(880, 0.15); setTimeout(function () { blip(1320, 0.22); }, 90); },
    crash: function () { blip(90, 0.25, 'square', 0.16); },
    door: function () { blip(180, 0.1, 'square', 0.07); },
    toggleMute: function () { muted = !muted; if (muted && ctx) { engineGain.gain.value = 0; sirenGain.gain.value = 0; } return muted; }
  };
})();
