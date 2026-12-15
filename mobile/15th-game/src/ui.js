/**
 * ui.js
 * 역할: HUD(체력·방어력·배고픔 아이콘 10칸, 핫바, 점수·시간, 물속 화면, 알림), 시작/일시정지 메뉴, 사망 화면, 설정.
 * 아이콘 그림은 assets/ui/ (직접 그린 16×16).
 * NOTE: 여기서 찾는 id 는 index.html 과 철자가 같아야 한다.
 */
import { CONFIG } from './config.js';
import { state } from './state.js';
import { controls } from './scene.js';
import { getItemIconBackground, getItemName, getMaxDurability } from './items.js';
import { getTotalDefense } from './armor.js';

const menuScreen = document.getElementById('menu-screen');
const menuTitle = document.getElementById('menu-title');
const menuSubtitle = document.getElementById('menu-subtitle');
const resumeButton = document.getElementById('resume-button');
const settingsButton = document.getElementById('settings-button');
const helpButton = document.getElementById('help-button');
const settingsPanel = document.getElementById('settings-panel');
const helpPanel = document.getElementById('help-panel');
const gameOverScreen = document.getElementById('game-over-screen');
const finalScore = document.getElementById('final-score');
const healthRow = document.getElementById('health-row');
const armorRow = document.getElementById('armor-row');
const hungerRow = document.getElementById('hunger-row');
const bowChargeBar = document.getElementById('bow-charge-bar');
const bowChargeFill = document.getElementById('bow-charge-fill');
const messageDisplay = document.getElementById('message-display');
const scoreDisplay = document.getElementById('score-display');
const timeDisplay = document.getElementById('time-display');
const waterOverlay = document.getElementById('water-overlay');
const lavaOverlay = document.getElementById('lava-overlay');
const inventoryBar = document.getElementById('inventory-bar');
const seedDisplay = document.getElementById('seed-display');
const inventorySlots = createHotbarSlots();

const UI_IMAGE_FOLDER = 'assets/ui/';
const healthIcons = createIconRow(healthRow, 'heart');
const armorIcons = createIconRow(armorRow, 'armor');
const hungerIcons = createIconRow(hungerRow, 'hunger');
let shownHealth = state.health;

/**
 * 아이콘 10칸 줄을 만든다. 칸마다 빈 그림 위에 찬 그림(.hud-icon-fill)을 폭으로 잘라 얹는다.
 * @param {string} iconName - assets/ui/<이름>.png 와 <이름>-empty.png
 * @returns {HTMLElement[]} 찬 그림 요소들 (폭만 바꾼다)
 */
function createIconRow(row, iconName) {
  const fills = [];
  for (let i = 0; i < CONFIG.HUD_ICON_COUNT; i++) {
    const icon = document.createElement('div');
    icon.className = 'hud-icon';
    icon.style.setProperty('--icon-empty', `url("${UI_IMAGE_FOLDER}${iconName}-empty.png")`);
    icon.style.setProperty('--icon-full', `url("${UI_IMAGE_FOLDER}${iconName}.png")`);
    const fill = document.createElement('div');
    fill.className = 'hud-icon-fill';
    icon.appendChild(fill);
    row.appendChild(icon);
    fills.push(fill);
  }
  return fills;
}

/**
 * 값을 아이콘 칸에 나눠 보인다. 칸마다 가득(100%)·반(50%)·빈(0%) 중 하나.
 * 반 칸은 "칸 값의 절반 이상" 남았을 때 보인다 (조금이라도 남으면 0 칸으로 보이지 않게 올림).
 */
function renderIconRow(fills, value, maxValue) {
  const valuePerIcon = maxValue / fills.length;
  const halfSteps = Math.ceil((value / valuePerIcon) * 2);
  fills.forEach((fill, index) => {
    const stepsInIcon = Math.min(2, Math.max(0, halfSteps - index * 2));
    fill.style.width = `${stepsInIcon * 50}%`;
  });
}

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
  const maxDurability = item && getMaxDurability(item.itemType);
  // 새 도구·방어구는 막대를 숨기고, 한 번이라도 닳으면 남은 비율을 초록→빨강으로 보여 준다
  const isWorn = Boolean(maxDurability) && item.durability < maxDurability;
  durabilityBar.classList.toggle('is-hidden', !isWorn);
  if (!isWorn) return;
  const ratio = item.durability / maxDurability;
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

/** 체력 하트 10칸. 줄어든 순간에는 줄을 잠깐 흔들어 맞았다는 것을 보인다. */
export function updateHealthBar() {
  renderIconRow(healthIcons, state.health, CONFIG.PLAYER_MAX_HEALTH);
  if (state.health < shownHealth) {
    healthRow.classList.remove('is-hurt');
    // 같은 애니메이션을 다시 시작하려면 한 번 그려진 뒤 클래스를 다시 붙여야 한다
    void healthRow.offsetWidth;
    healthRow.classList.add('is-hurt');
  }
  shownHealth = state.health;
}

/** 방어력 방패 10칸 (체력 위). 아무것도 안 입었으면 숨긴다. */
export function updateArmorDisplay() {
  const defense = getTotalDefense();
  armorRow.classList.toggle('is-hidden', defense === 0);
  renderIconRow(armorIcons, defense, CONFIG.HUD_ARMOR_MAX_DEFENSE);
}

/** 활을 당긴 정도(0~1) 막대. null 이면 숨긴다. */
export function setBowCharge(ratio) {
  bowChargeBar.classList.toggle('is-hidden', ratio === null);
  if (ratio !== null) bowChargeFill.style.width = `${ratio * 100}%`;
}

/** 배고픔 빵 10칸 (오른쪽부터 차 있다). */
export function updateHungerBar() {
  renderIconRow(hungerIcons, state.hunger, CONFIG.HUNGER_MAX);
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

/** 카메라가 용암에 잠기면 화면을 붉은 주황으로 덮는다. */
export function setLavaOverlay(isVisible) {
  lavaOverlay.classList.toggle('is-hidden', !isVisible);
}

/**
 * 핫바 칸 선택 (흰 입체 프레임 이동).
 */
export function selectInventorySlot(index) {
  state.selectedSlotIndex = index;
  inventorySlots.forEach((slot, slotIndex) => {
    slot.classList.toggle('is-selected', slotIndex === index);
  });
}

export function hideMenu() {
  menuScreen.classList.add('is-hidden');
  // NOTE: 메뉴 버튼(BGM 토글 등)에 포커스가 남아 있으면 게임 중 스페이스(점프)가 그 버튼을 다시 누른다
  //       (BGM 이 저절로 꺼지던 원인). 메뉴를 닫을 때 포커스를 놓는다
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

export function updateSeedDisplay() {
  seedDisplay.textContent = `시드 ${state.worldSeed}`;
}

/** 처음 시작 전(타이틀)과 ESC 일시정지에 같은 메뉴를 쓰고 제목·버튼 글자만 바꾼다. */
export function showMenu() {
  const hasStarted = state.isPaused;
  menuTitle.textContent = hasStarted ? '일시정지' : 'VOXEL WORLD';
  menuSubtitle.textContent = hasStarted
    ? '진행 기록은 저장되지 않습니다 — 새로고침하면 새 월드로 시작합니다'
    : '새로고침하면 언제나 새로운 월드에서 시작합니다';
  resumeButton.textContent = hasStarted ? '계속하기' : '게임 시작';
  menuScreen.classList.remove('is-hidden');
}

/** 설정·조작법 패널: 버튼을 누르면 열리고 다시 누르면 닫힌다. 한 번에 하나만 연다. */
function initMenuPanels() {
  const panelPairs = [[settingsButton, settingsPanel], [helpButton, helpPanel]];
  for (const [button, panel] of panelPairs) {
    button.addEventListener('click', () => {
      const willOpen = panel.classList.contains('is-hidden');
      for (const [otherButton, otherPanel] of panelPairs) {
        otherPanel.classList.add('is-hidden');
        otherButton.setAttribute('aria-expanded', 'false');
      }
      panel.classList.toggle('is-hidden', !willOpen);
      button.setAttribute('aria-expanded', String(willOpen));
    });
  }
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

/** BGM 켜기/끄기 버튼. 누를 때마다 바뀌고, 글자·aria-pressed 로 지금 상태를 보인다. */
function bindMusicToggle(onChange) {
  const button = document.getElementById('music-toggle');
  const showState = () => {
    button.textContent = state.settings.isMusicOn ? '켜짐' : '꺼짐';
    button.setAttribute('aria-pressed', String(state.settings.isMusicOn));
  };
  showState();
  button.addEventListener('click', () => {
    onChange(!state.settings.isMusicOn);
    showState();
  });
}

/**
 * 일시정지 메뉴의 설정 슬라이더와 BGM 토글을 연결한다. 값이 바뀌면 콜백으로 알린다.
 * @param {{onSensitivityChange: Function, onRenderDistanceChange: Function, onVolumeChange: Function,
 *          onMusicToggle: Function}} callbacks
 */
export function initSettingsControls(callbacks) {
  initMenuPanels();
  bindMusicToggle(callbacks.onMusicToggle);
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
