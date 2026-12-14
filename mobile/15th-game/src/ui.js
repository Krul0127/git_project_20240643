/**
 * ui.js
 * 역할: HUD(체력바·배고픔·점수·시간·인벤토리·물속 화면·알림), 시작/일시정지 메뉴, 게임 오버 화면, 설정 슬라이더.
 * NOTE: 여기서 찾는 id 는 index.html 과 철자가 같아야 한다.
 */
import { CONFIG } from './config.js';
import { state } from './state.js';
import { controls } from './scene.js';
import { getItemIconBackground, getItemName, getToolInfo } from './items.js';

const menuScreen = document.getElementById('menu-screen');
const menuTitle = document.getElementById('menu-title');
const resumeButton = document.getElementById('resume-button');
const gameOverScreen = document.getElementById('game-over-screen');
const finalScore = document.getElementById('final-score');
const healthBarFill = document.getElementById('health-bar-fill');
const hungerBarFill = document.getElementById('hunger-bar-fill');
const messageDisplay = document.getElementById('message-display');
const scoreDisplay = document.getElementById('score-display');
const timeDisplay = document.getElementById('time-display');
const waterOverlay = document.getElementById('water-overlay');
const inventoryBar = document.getElementById('inventory-bar');
const seedDisplay = document.getElementById('seed-display');
const inventorySlots = createHotbarSlots();

/**
 * 아이템 칸 하나(그림·개수·내구도 막대)를 만든다. 핫바와 인벤토리 화면이 같이 쓴다.
 * @param {string} keyLabel - 왼쪽 위 작은 글자 (핫바 번호). 없으면 빈 문자열
 */
export function createSlotElement(keyLabel) {
  const slot = document.createElement('div');
  slot.className = 'inventory-slot';
  slot.innerHTML = `
    <div class="slot-icon"></div>
    <span class="slot-key">${keyLabel}</span>
    <span class="slot-count"></span>
    <div class="slot-durability"><div class="slot-durability-fill"></div></div>`;
  return slot;
}

/**
 * 칸 요소를 아이템 내용과 맞춘다. 마우스를 올리면 이름이 보인다.
 */
export function fillSlotElement(slot, item) {
  slot.querySelector('.slot-icon').style.background = item ? getItemIconBackground(item.itemType) : 'none';
  // 1개일 때는 숫자를 숨긴다 (장르 관례)
  slot.querySelector('.slot-count').textContent = item && item.count > 1 ? item.count : '';
  slot.title = item ? getItemName(item.itemType) : '';

  const durabilityBar = slot.querySelector('.slot-durability');
  const tool = item && getToolInfo(item.itemType);
  // 새 도구는 막대를 숨기고, 한 번이라도 쓰면 남은 비율을 초록→빨강으로 보여 준다
  const isWorn = tool && item.durability < tool.durability;
  durabilityBar.classList.toggle('is-hidden', !isWorn);
  if (!isWorn) return;
  const ratio = item.durability / tool.durability;
  const fill = durabilityBar.querySelector('.slot-durability-fill');
  fill.style.width = `${ratio * 100}%`;
  fill.style.background = `hsl(${Math.round(ratio * 120)}, 80%, 45%)`;
}

/**
 * 핫바 칸 9개를 만든다. 칸 수가 CONFIG 에 따라 바뀌므로 HTML 에 적지 않고 여기서 만든다.
 */
function createHotbarSlots() {
  const slots = [];
  for (let i = 0; i < CONFIG.HOTBAR_SLOT_COUNT; i++) {
    const slot = createSlotElement(String(i + 1));
    inventoryBar.appendChild(slot);
    slots.push(slot);
  }
  return slots;
}

/**
 * 핫바 칸을 state.inventory 앞 9칸과 맞춘다.
 */
export function renderHotbar() {
  inventorySlots.forEach((slot, index) => fillSlotElement(slot, state.inventory[index]));
}

export function updateHealthBar() {
  const healthPercent = (state.health / CONFIG.PLAYER_MAX_HEALTH) * 100;
  healthBarFill.style.width = `${healthPercent}%`;
}

export function updateHungerBar() {
  const hungerPercent = (state.hunger / CONFIG.HUNGER_MAX) * 100;
  hungerBarFill.style.width = `${hungerPercent}%`;
}

let messageTimeoutId = null;

/** 화면 가운데에 알림을 잠깐 띄운다. 새 알림이 오면 이전 것을 바로 바꾼다. */
export function showMessage(text) {
  messageDisplay.textContent = text;
  messageDisplay.classList.remove('is-hidden');
  clearTimeout(messageTimeoutId);
  messageTimeoutId = setTimeout(() => messageDisplay.classList.add('is-hidden'), CONFIG.MESSAGE_SECONDS * 1000);
}

export function updateScore() {
  scoreDisplay.textContent = `처치 ${state.score}`;
}

export function updateTimeDisplay(isNight) {
  const label = isNight ? '밤' : '낮';
  // 매 프레임 같은 글자를 다시 쓰면 불필요한 화면 갱신이 생긴다
  if (timeDisplay.textContent !== label) timeDisplay.textContent = label;
}

export function setWaterOverlay(isVisible) {
  waterOverlay.classList.toggle('is-hidden', !isVisible);
}

/**
 * 인벤토리 칸 선택 (빨간 테두리 이동).
 */
export function selectInventorySlot(index) {
  state.selectedSlotIndex = index;
  inventorySlots.forEach((slot, slotIndex) => {
    slot.classList.toggle('is-selected', slotIndex === index);
  });
}

export function hideMenu() {
  menuScreen.classList.add('is-hidden');
}

export function updateSeedDisplay() {
  seedDisplay.textContent = `시드 ${state.worldSeed}`;
}

/** 처음 시작 전과 ESC 일시정지에 같은 메뉴를 쓰고 제목·버튼 글자만 바꾼다. */
export function showMenu() {
  const hasStarted = state.isPaused;
  menuTitle.textContent = hasStarted ? '일시정지' : 'Voxel World';
  resumeButton.textContent = hasStarted ? '계속하기' : '게임 시작';
  menuScreen.classList.remove('is-hidden');
}

export function showGameOver() {
  finalScore.textContent = `처치한 좀비: ${state.score}`;
  gameOverScreen.classList.remove('is-hidden');
  controls.unlock();
}

export function hideGameOver() {
  gameOverScreen.classList.add('is-hidden');
}

/**
 * 슬라이더 하나를 state.settings 값과 연결한다.
 * @param {object} options - { sliderId, labelId, settingName, formatLabel, onChange }
 */
function bindSettingSlider({ sliderId, labelId, settingName, formatLabel, onChange }) {
  const slider = document.getElementById(sliderId);
  const label = document.getElementById(labelId);
  slider.value = state.settings[settingName];
  label.textContent = formatLabel(state.settings[settingName]);

  // input: 드래그하는 동안에도 즉시 반영한다
  slider.addEventListener('input', () => {
    const value = Number(slider.value);
    state.settings[settingName] = value;
    label.textContent = formatLabel(value);
    onChange(value);
  });
}

/**
 * 일시정지 메뉴의 설정 슬라이더를 연결한다. 값이 바뀌면 콜백으로 알린다.
 * @param {{onSensitivityChange: Function, onRenderDistanceChange: Function, onVolumeChange: Function}} callbacks
 */
export function initSettingsControls(callbacks) {
  bindSettingSlider({
    sliderId: 'sensitivity-slider',
    labelId: 'sensitivity-value',
    settingName: 'mouseSensitivity',
    formatLabel: (value) => `${(value / CONFIG.MOUSE_SENSITIVITY).toFixed(1)}x`,
    onChange: callbacks.onSensitivityChange,
  });
  bindSettingSlider({
    sliderId: 'render-distance-slider',
    labelId: 'render-distance-value',
    settingName: 'renderDistance',
    formatLabel: (value) => `${value}청크`,
    onChange: callbacks.onRenderDistanceChange,
  });
  bindSettingSlider({
    sliderId: 'volume-slider',
    labelId: 'volume-value',
    settingName: 'volume',
    formatLabel: (value) => `${Math.round(value * 100)}%`,
    onChange: callbacks.onVolumeChange,
  });
}
