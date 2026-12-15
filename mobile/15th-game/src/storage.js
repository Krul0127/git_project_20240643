/**
 * storage.js
 * 역할: 설정(마우스 감도·렌더 거리·효과음·BGM)만 localStorage 에 저장·불러오기.
 * NOTE: 웹 플래시 게임처럼 월드 진행 데이터(블록 변경·인벤토리·체력·배고픔·방어구·상자·점수·위치)는
 *       메모리(state)에만 두고 저장하지 않는다. 새로고침하면 매번 새 월드로 시작한다.
 *       예전 버전이 남긴 월드 저장 키는 처음 불러올 때 지운다 (쓰지 않는 데이터가 저장 공간을 차지하지 않게).
 * 설정 형식: { mouseSensitivity, renderDistance, volume, isMusicOn } — 빠지거나 범위를 벗어난 값은 기본값을 쓴다.
 */
import { CONFIG, STORAGE_KEYS } from './config.js';
import { state } from './state.js';

/** 지금 설정을 저장한다. 설정을 바꿀 때마다 부른다 (작은 객체라 바로 써도 된다). */
export function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  } catch (error) {
    // 시크릿 창 용량 제한 등. 게임은 계속하되 기록은 남긴다
    console.warn('설정을 저장하지 못했습니다:', error);
  }
}

/**
 * 저장된 설정을 불러오고, 예전 월드 저장 키를 지운다. 깨진 데이터는 무시하고 기본 설정으로 시작한다.
 */
export function loadSettings() {
  removeLegacyWorldSaves();
  try {
    const text = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (text) applySettings(JSON.parse(text));
  } catch (error) {
    console.warn('설정을 읽지 못해 기본값으로 시작합니다:', error);
  }
}

/**
 * Part 24 까지 쓰던 월드 저장(v1·v2)을 지운다.
 * 처음 한 번은 v2 저장 안의 설정을 새 설정 키로 옮겨, 업데이트해도 감도·음량이 바뀌지 않게 한다.
 */
function removeLegacyWorldSaves() {
  try {
    const v2Text = localStorage.getItem(STORAGE_KEYS.LEGACY_V2_SAVE_DATA);
    const hasSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS) !== null;
    if (v2Text && !hasSettings) {
      applySettings(JSON.parse(v2Text).settings);
      saveSettings();
    }
  } catch (error) {
    console.warn('예전 저장의 설정을 옮기지 못했습니다 (기본 설정으로 시작):', error);
  }
  localStorage.removeItem(STORAGE_KEYS.LEGACY_V2_SAVE_DATA);
  localStorage.removeItem(STORAGE_KEYS.LEGACY_V1_CHANGED_BLOCKS);
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * 설정값을 허용 범위 안으로 맞춰 적용한다.
 */
function applySettings(settings) {
  if (typeof settings !== 'object' || settings === null) return;
  if (isFiniteNumber(settings.mouseSensitivity)) {
    state.settings.mouseSensitivity = clamp(settings.mouseSensitivity, CONFIG.MIN_MOUSE_SENSITIVITY, CONFIG.MAX_MOUSE_SENSITIVITY);
  }
  if (Number.isInteger(settings.renderDistance)) {
    state.settings.renderDistance = clamp(settings.renderDistance, CONFIG.MIN_RENDER_DISTANCE, CONFIG.MAX_RENDER_DISTANCE);
  }
  if (isFiniteNumber(settings.volume)) state.settings.volume = clamp(settings.volume, 0, 1);
  if (typeof settings.isMusicOn === 'boolean') state.settings.isMusicOn = settings.isMusicOn;
}
