/**
 * sound.js
 * 역할: 효과음. 외부 음원 없이 Web Audio API 로 짧은 소리를 합성한다 (라이선스 문제 없음).
 * NOTE: 브라우저는 사용자 클릭 전에는 소리를 막으므로 initSound 는 클릭 처리 안에서 부른다.
 */
import { state } from './state.js';

let audioContext = null;
let masterGain = null;
let noiseBuffer = null;

/**
 * 오디오를 준비한다. 두 번째 호출부터는 일시 중단된 오디오를 다시 켠다.
 */
export function initSound() {
  if (audioContext) {
    audioContext.resume();
    return;
  }
  audioContext = new AudioContext();
  masterGain = audioContext.createGain();
  masterGain.connect(audioContext.destination);
  setVolume(state.settings.volume);
  noiseBuffer = createNoiseBuffer();
}

export function setVolume(volume) {
  if (masterGain) masterGain.gain.value = volume;
}

/** 부서지는 소리·발소리용 0.5초 백색 소음. 매번 만들지 않고 재사용한다. */
function createNoiseBuffer() {
  const length = audioContext.sampleRate * 0.5;
  const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

/** 시작 음량에서 끝까지 빠르게 줄어드는 음량 조절기. 뚝 끊기면 "딱" 잡음이 난다. */
function createFadingGain(volume, startTime, durationSec) {
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(volume, startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);
  gain.connect(masterGain);
  return gain;
}

/**
 * 주파수가 fromHz → toHz 로 미끄러지는 음.
 */
function playTone({ waveType, fromHz, toHz, durationSec, volume, delaySec = 0 }) {
  const startTime = audioContext.currentTime + delaySec;
  const oscillator = audioContext.createOscillator();
  oscillator.type = waveType;
  oscillator.frequency.setValueAtTime(fromHz, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(toHz, startTime + durationSec);
  oscillator.connect(createFadingGain(volume, startTime, durationSec));
  oscillator.start(startTime);
  oscillator.stop(startTime + durationSec);
}

/**
 * 저역 통과 필터를 거친 소음. filterHz 가 낮을수록 둔탁하다.
 */
function playNoise({ durationSec, volume, filterHz }) {
  const startTime = audioContext.currentTime;
  const source = audioContext.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterHz;
  source.connect(filter);
  filter.connect(createFadingGain(volume, startTime, durationSec));
  source.start(startTime);
  source.stop(startTime + durationSec);
}

const SOUND_RECIPES = {
  break: () => playNoise({ durationSec: 0.15, volume: 0.6, filterHz: 1800 }),
  pickup: () => playTone({ waveType: 'sine', fromHz: 600, toHz: 900, durationSec: 0.07, volume: 0.2 }),
  // 짧은 잡음 두 번 = 씹는 소리
  eat: () => {
    playNoise({ durationSec: 0.08, volume: 0.35, filterHz: 1400 });
    setTimeout(() => playNoise({ durationSec: 0.08, volume: 0.3, filterHz: 1200 }), 120);
  },
  containerOpen: () => playTone({ waveType: 'triangle', fromHz: 300, toHz: 200, durationSec: 0.12, volume: 0.3 }),
  toolBreak: () => playNoise({ durationSec: 0.3, volume: 0.5, filterHz: 3000 }),
  craft: () => playTone({ waveType: 'triangle', fromHz: 440, toHz: 660, durationSec: 0.12, volume: 0.3 }),
  mineHit: () => playNoise({ durationSec: 0.06, volume: 0.3, filterHz: 1000 }),
  place: () => playTone({ waveType: 'sine', fromHz: 180, toHz: 80, durationSec: 0.08, volume: 0.6 }),
  step: () => playNoise({ durationSec: 0.05, volume: 0.25, filterHz: 600 }),
  jump: () => playTone({ waveType: 'sine', fromHz: 220, toHz: 440, durationSec: 0.1, volume: 0.25 }),
  swim: () => playNoise({ durationSec: 0.2, volume: 0.2, filterHz: 900 }),
  zombieHit: () => playTone({ waveType: 'square', fromHz: 260, toHz: 120, durationSec: 0.15, volume: 0.25 }),
  zombieDeath: () => {
    playTone({ waveType: 'sawtooth', fromHz: 200, toHz: 50, durationSec: 0.4, volume: 0.3 });
    playNoise({ durationSec: 0.3, volume: 0.4, filterHz: 1200 });
  },
  // 짧게 떨리며 내려가는 음 = 동물이 놀란 소리
  animalHit: () => playTone({ waveType: 'triangle', fromHz: 520, toHz: 380, durationSec: 0.25, volume: 0.3 }),
  playerHurt: () => playTone({ waveType: 'sawtooth', fromHz: 320, toHz: 140, durationSec: 0.2, volume: 0.35 }),
  gameOver: () => {
    const notesHz = [392, 330, 262, 196];
    notesHz.forEach((hz, index) => playTone({
      waveType: 'triangle', fromHz: hz, toHz: hz * 0.98, durationSec: 0.3, volume: 0.4, delaySec: index * 0.25,
    }));
  },
};

/**
 * 이름으로 효과음을 낸다. 오디오 준비 전이면 조용히 넘어간다 (첫 클릭 전에는 정상).
 */
export function playSound(name) {
  if (!audioContext) return;
  SOUND_RECIPES[name]();
}
