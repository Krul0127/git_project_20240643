/**
 * music.js
 * 역할: 잔잔한 배경음악. 외부 음원 없이 피아노풍 선율 + 낮은 패드 화음을 한 소절씩 합성하고,
 *       소절 사이에는 MUSIC_REST_MIN~MAX_SECONDS 의 고요한 쉼을 둔다. ESC 메뉴에서 켜고 끈다 (state.settings.isMusicOn).
 * NOTE: 첫 클릭 전(오디오가 suspended)에는 음표를 예약하지 않고 기다린다. 예약해 두면 허용되는 순간 몰려서 난다.
 *       탭이 숨겨지면 sound.setAudioPaused 가 오디오 시계를 멈추고, 이 파일의 타이머도 화면 갱신이 멈춰 함께 멈춘다.
 */
import { CONFIG } from './config.js';
import { state } from './state.js';
import { getAudioContext, getMasterGain } from './sound.js';

// 장조 5음 음계(도레미솔라)를 두 옥타브. 반음이 없어 어떤 순서로 이어도 부딪히지 않는다
const BASE_HZ = 261.63; // 가온 도
const SCALE_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
// 선율 아래 깔리는 화음 (근음 기준 반음): 도 장조, 라 단조, 파 장조
const PAD_CHORDS = [[-12, -5, 4], [-15, -8, -3], [-19, -12, -3]];
const NOTE_LENGTH_BEATS = [1, 1, 1.5, 2];  // 긴 음을 섞어 서두르지 않게
const PIANO_DECAY_SECONDS = 2.4;
const PAD_ATTACK_SECONDS = 2;
const PAD_FILTER_HZ = 700;
const SCHEDULE_LEAD_SECONDS = 0.1;         // 지금 바로가 아니라 아주 조금 뒤로 예약해야 첫 음이 잘리지 않는다

let musicGain = null;        // 지금 켜진 음악의 음량 노드. 끄면 줄이고 떼어 낸 뒤 null
let restTimerSec = CONFIG.MUSIC_START_DELAY_SECONDS;

function semitonesToHz(semitones) {
  return BASE_HZ * 2 ** (semitones / 12);
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

/** 피아노풍 음 하나: 빠르게 울리고 길게 사라진다. 한 옥타브 위 사인파를 살짝 섞어 맑게. */
function playPianoNote(context, hz, startTime) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(0.5, startTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + PIANO_DECAY_SECONDS);
  gain.connect(musicGain);
  for (const [waveType, multiplier, level] of [['triangle', 1, 1], ['sine', 2, 0.25]]) {
    const oscillator = context.createOscillator();
    oscillator.type = waveType;
    oscillator.frequency.value = hz * multiplier;
    const partGain = context.createGain();
    partGain.gain.value = level;
    oscillator.connect(partGain);
    partGain.connect(gain);
    oscillator.start(startTime);
    oscillator.stop(startTime + PIANO_DECAY_SECONDS);
  }
}

/** 소절 내내 천천히 부풀었다 사라지는 낮은 화음. 저역 필터로 부드럽게. */
function playPad(context, chord, startTime, durationSec) {
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = PAD_FILTER_HZ;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(0.18, startTime + PAD_ATTACK_SECONDS);
  gain.gain.linearRampToValueAtTime(0.0001, startTime + durationSec);
  filter.connect(gain);
  gain.connect(musicGain);
  for (const semitones of chord) {
    const oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = semitonesToHz(semitones);
    oscillator.connect(filter);
    oscillator.start(startTime);
    oscillator.stop(startTime + durationSec);
  }
}

/**
 * 한 소절을 예약한다: 음계 위를 한두 칸씩 걷는 선율 + 화음. 마지막 음은 길게 끌어 끝맺는다.
 * @returns {number} 소절 길이(초)
 */
function schedulePhrase(context) {
  const startTime = context.currentTime + SCHEDULE_LEAD_SECONDS;
  const noteCount = Math.round(randomBetween(CONFIG.MUSIC_PHRASE_MIN_NOTES, CONFIG.MUSIC_PHRASE_MAX_NOTES));
  let scaleIndex = Math.floor(randomBetween(2, SCALE_SEMITONES.length - 2));
  let offsetSec = 0;
  for (let i = 0; i < noteCount; i++) {
    playPianoNote(context, semitonesToHz(SCALE_SEMITONES[scaleIndex]), startTime + offsetSec);
    const isLastNote = i === noteCount - 1;
    const beats = isLastNote ? 2 : NOTE_LENGTH_BEATS[Math.floor(Math.random() * NOTE_LENGTH_BEATS.length)];
    offsetSec += beats * CONFIG.MUSIC_NOTE_SECONDS;
    const step = Math.round(randomBetween(-2, 2));
    scaleIndex = Math.min(SCALE_SEMITONES.length - 1, Math.max(0, scaleIndex + step));
  }
  const phraseSec = offsetSec + PIANO_DECAY_SECONDS;
  playPad(context, PAD_CHORDS[Math.floor(Math.random() * PAD_CHORDS.length)], startTime, phraseSec);
  return phraseSec;
}

function ensureMusicGain(context) {
  if (musicGain) return;
  musicGain = context.createGain();
  musicGain.gain.value = CONFIG.MUSIC_VOLUME;
  musicGain.connect(getMasterGain());
}

/**
 * 매 프레임 (일시정지 메뉴에서도): 쉼이 끝나고 오디오가 허용돼 있으면 다음 소절을 예약한다.
 */
export function updateMusic(dt) {
  const context = getAudioContext();
  if (!state.settings.isMusicOn || !context) return;
  // 첫 입력 전·탭 숨김 중에는 쉼 시간도 흐르지 않고 기다린다
  if (context.state !== 'running') return;
  restTimerSec -= dt;
  if (restTimerSec > 0) return;
  ensureMusicGain(context);
  const phraseSec = schedulePhrase(context);
  restTimerSec = phraseSec + randomBetween(CONFIG.MUSIC_REST_MIN_SECONDS, CONFIG.MUSIC_REST_MAX_SECONDS);
}

/**
 * ESC 메뉴 토글. 끄면 지금 울리는 소절을 짧게 줄이고 떼어 낸다 (다시 켰을 때 남은 음이 이어서 나지 않게).
 */
export function setMusicEnabled(isEnabled) {
  state.settings.isMusicOn = isEnabled;
  const context = getAudioContext();
  if (isEnabled) {
    restTimerSec = CONFIG.MUSIC_START_DELAY_SECONDS;
    return;
  }
  if (!musicGain || !context) return;
  const fadingGain = musicGain;
  musicGain = null;
  fadingGain.gain.setValueAtTime(fadingGain.gain.value, context.currentTime);
  fadingGain.gain.linearRampToValueAtTime(0.0001, context.currentTime + CONFIG.MUSIC_FADE_SECONDS);
  setTimeout(() => fadingGain.disconnect(), CONFIG.MUSIC_FADE_SECONDS * 1000 + 100);
}
