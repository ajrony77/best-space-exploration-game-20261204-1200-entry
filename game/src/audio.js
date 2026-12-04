// Sound with no audio files: a few WebAudio oscillators, made on the first
// user gesture, so the game stays silent in a screenshot and sings in play.
// Every call is guarded: no AudioContext, no crash, no sound.
export function createAudio() {
  let context = null;
  let master = null;
  let thrustOsc = null;
  let thrustGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!ensure() || muted) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, context.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, context.currentTime + seconds);
      gain.gain.setValueAtTime(volume, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(context.currentTime + seconds);
    } catch {
      // A sound that cannot play is a sound the game does without.
    }
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** The engine hum follows the thrust key: call every frame. */
    thrust(on) {
      if (!ensure() || muted) {
        if (thrustGain) thrustGain.gain.value = 0;
        return;
      }
      try {
        if (!thrustOsc) {
          thrustOsc = context.createOscillator();
          thrustGain = context.createGain();
          thrustOsc.type = 'sawtooth';
          thrustOsc.frequency.value = 52;
          thrustGain.gain.value = 0;
          thrustOsc.connect(thrustGain);
          thrustGain.connect(master);
          thrustOsc.start();
        }
        const target = on ? 0.05 : 0;
        thrustGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      } catch {
        // Silence is always an acceptable fallback.
      }
    },
    scanPing() {
      tone(880, 0.5, 'sine', 0.16, 1760);
    },
    surveyDone() {
      tone(523, 0.12, 'triangle', 0.2);
      setTimeout(() => tone(784, 0.2, 'triangle', 0.2), 110);
      setTimeout(() => tone(1047, 0.3, 'triangle', 0.18), 220);
    },
    pickup() {
      tone(660, 0.15, 'sine', 0.18, 990);
    },
    hit() {
      tone(140, 0.25, 'square', 0.2, 60);
    },
    dock() {
      tone(392, 0.15, 'triangle', 0.16);
      setTimeout(() => tone(587, 0.25, 'triangle', 0.16), 130);
    },
    alarm() {
      tone(440, 0.18, 'square', 0.1, 330);
    },
    win() {
      [523, 659, 784, 1047].forEach((freq, index) => {
        setTimeout(() => tone(freq, 0.4, 'triangle', 0.18), index * 140);
      });
    },
  };
}
