/**
 * sound.js
 * 역할: 효과음. 외부 음원 없이 Web Audio API 로 짧은 소리를 합성한다 (라이선스 문제 없음).
 *       배경음악(music.js)도 여기서 만든 오디오 장치와 마스터 음량을 함께 쓴다.
 * NOTE: 브라우저는 사용자 클릭 전에는 소리를 막으므로 initSound 는 클릭 처리 안에서 부른다.
 */
import { state } from './state.js';

let audioContext = null;
let masterGain = null;
let noiseBuffer = null;
// playSound 의 volumeScale. 소리 하나를 만드는 동안만 바뀐다 (거리에 따라 작아지는 몹 소리용)
let currentVolumeScale = 1;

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

/** music.js 가 쓰는 오디오 장치·마스터 음량. 첫 클릭 전이면 null. */
export function getAudioContext() {
  return audioContext;
}

export function getMasterGain() {
  return masterGain;
}

/**
 * 탭이 숨겨지면 오디오 시계를 멈추고, 돌아오면 이어서 흐르게 한다.
 * NOTE: suspend 하면 이미 예약한 음표도 그 자리에서 멈췄다가 resume 때 이어진다 (선율이 끊기지 않음)
 */
export function setAudioPaused(isPaused) {
  if (!audioContext) return;
  if (isPaused) audioContext.suspend();
  else audioContext.resume();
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
  gain.gain.setValueAtTime(Math.max(0.0001, volume * currentVolumeScale), startTime);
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
function playNoise({ durationSec, volume, filterHz, delaySec = 0 }) {
  const startTime = audioContext.currentTime + delaySec;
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
    playNoise({ durationSec: 0.08, volume: 0.3, filterHz: 1200, delaySec: 0.12 });
  },
  containerOpen: () => playTone({ waveType: 'triangle', fromHz: 300, toHz: 200, durationSec: 0.12, volume: 0.3 }),
  toolBreak: () => playNoise({ durationSec: 0.3, volume: 0.5, filterHz: 3000 }),
  craft: () => playTone({ waveType: 'triangle', fromHz: 440, toHz: 660, durationSec: 0.12, volume: 0.3 }),
  mineHit: () => playNoise({ durationSec: 0.06, volume: 0.3, filterHz: 1000 }),
  place: () => playTone({ waveType: 'sine', fromHz: 180, toHz: 80, durationSec: 0.08, volume: 0.6 }),
  step: () => playNoise({ durationSec: 0.05, volume: 0.25, filterHz: 600 }),
  jump: () => playTone({ waveType: 'sine', fromHz: 220, toHz: 440, durationSec: 0.1, volume: 0.25 }),
  swim: () => playNoise({ durationSec: 0.2, volume: 0.2, filterHz: 900 }),
  // 짧은 사각파 + 낮은 톱니파 = 맞아서 으르렁대는 좀비
  zombieHit: () => {
    playTone({ waveType: 'square', fromHz: 260, toHz: 120, durationSec: 0.15, volume: 0.22 });
    playTone({ waveType: 'sawtooth', fromHz: 140, toHz: 90, durationSec: 0.3, volume: 0.15 });
  },
  zombieDeath: () => {
    playTone({ waveType: 'sawtooth', fromHz: 200, toHz: 50, durationSec: 0.4, volume: 0.3 });
    playNoise({ durationSec: 0.3, volume: 0.4, filterHz: 1200 });
  },
  // 짧게 떨리며 내려가는 음 = 동물이 놀란 소리
  animalHit: () => playTone({ waveType: 'triangle', fromHz: 520, toHz: 380, durationSec: 0.25, volume: 0.3 }),
  // 낮게 시작해 올라가는 거친 음 = 돌진 직전 경고 (피할 시간을 준다)
  chargerWindup: () => playTone({ waveType: 'sawtooth', fromHz: 110, toHz: 330, durationSec: 0.6, volume: 0.3 }),
  chargerHit: () => playTone({ waveType: 'square', fromHz: 180, toHz: 90, durationSec: 0.15, volume: 0.3 }),
  chargerBump: () => playNoise({ durationSec: 0.25, volume: 0.5, filterHz: 500 }),
  // 흙을 긁는 짧은 저음 잡음 = 괭이질 / 높은 짧은 잡음 = 가위질
  till: () => playNoise({ durationSec: 0.12, volume: 0.5, filterHz: 700 }),
  shear: () => playNoise({ durationSec: 0.08, volume: 0.4, filterHz: 5000 }),
  // 줄이 튕기는 빠른 하강음 = 활 쏘기 / 둔탁한 짧은 잡음 = 화살이 블록에 꽂힘
  bowShoot: () => playTone({ waveType: 'triangle', fromHz: 700, toHz: 250, durationSec: 0.12, volume: 0.35 }),
  arrowHit: () => playNoise({ durationSec: 0.07, volume: 0.4, filterHz: 900 }),
  // 금속이 깨지는 높은 잡음 + 떨어지는 음 = 방어구 파괴 (도구 파괴보다 무겁게)
  armorBreak: () => {
    playNoise({ durationSec: 0.4, volume: 0.55, filterHz: 3500 });
    playTone({ waveType: 'square', fromHz: 500, toHz: 120, durationSec: 0.3, volume: 0.25 });
  },
  // 높은 소리의 짧은 잡음 = 용암이 물에 닿아 식는 "치익" 소리
  lavaHiss: () => playNoise({ durationSec: 0.35, volume: 0.35, filterHz: 4000 }),
  // 몹 대기음 (mob-sounds.js 가 거리만큼 작게 낸다)
  // 낮은 톱니파가 더 낮게 끌려 내려감 = 좀비 으르렁
  zombieGroan: () => {
    playTone({ waveType: 'sawtooth', fromHz: 110, toHz: 70, durationSec: 0.9, volume: 0.18 });
    playTone({ waveType: 'sine', fromHz: 82, toHz: 60, durationSec: 0.9, volume: 0.25 });
  },
  // 짧게 두 번 떨리는 높은 삼각파 = 양 울음
  sheepBleat: () => {
    playTone({ waveType: 'triangle', fromHz: 520, toHz: 470, durationSec: 0.18, volume: 0.2 });
    playTone({ waveType: 'triangle', fromHz: 500, toHz: 430, durationSec: 0.35, volume: 0.18, delaySec: 0.2 });
  },
  // 아주 낮은 잡음이 들이쉬고 내쉬듯 두 번 = 돌진꾼 숨소리
  chargerBreath: () => {
    playNoise({ durationSec: 0.6, volume: 0.35, filterHz: 260 });
    playNoise({ durationSec: 0.8, volume: 0.3, filterHz: 200, delaySec: 0.7 });
  },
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
 * @param {{volumeScale?: number}} options - 0~1. 먼 몹 소리를 작게 낼 때 쓴다
 * NOTE: 배율은 소리를 만드는 그 순간에만 적용된다. 뒤에 이어지는 음은 setTimeout 대신 delaySec 로 예약해야 같이 작아진다
 */
export function playSound(name, { volumeScale = 1 } = {}) {
  if (!audioContext) return;
  currentVolumeScale = volumeScale;
  SOUND_RECIPES[name]();
  currentVolumeScale = 1;
}
