/**
 * storage.js
 * 역할: localStorage 저장·불러오기, v1 → v2 마이그레이션.
 * 저장 형식(v2): { version, changedBlocks, player:{x,y,z}, health, selectedSlotIndex, inventory, score, timeOfDaySec, settings }
 * 나중에 추가된 선택 항목: inventory(36칸, { itemType, count, durability? }), worldSeed, terrainVersion,
 *   hunger, containers({ "x,y,z": { kind, slots, burnLeftSec?, burnTotalSec?, smeltProgressSec? } }), spawnPoint({x,y,z}).
 *   없으면 기본값으로 시작한다 (예전 저장도 그대로 읽힌다).
 * - 예전 9칸 { blockType, count } 인벤토리도 읽는다.
 * - terrainVersion 이 다르면(지형 생성 방식이 바뀐 예전 저장) 블록 변경·위치는 새 지형과 어긋나므로 버리고,
 *   인벤토리·점수·설정만 살린다.
 * NOTE: 형식을 바꾸면 STORAGE_KEYS 버전을 올리고 마이그레이션을 추가한다. 말없이 바꾸면 기존 저장이 깨진다.
 */
import { CONFIG, STORAGE_KEYS, SAVE_VERSION, BLOCK_TYPES, INVENTORY_KEY_CODES } from './config.js';
import { state } from './state.js';
import { isKnownItem, getMaxStack, getToolInfo } from './items.js';

// 지형 생성 방식이 바뀔 때마다 올린다. 1 = 높이 노이즈만, 2 = 바이옴·동굴·광석, 3 = 월드 높이 128·지표 32칸 올림
const TERRAIN_VERSION = 3;

const BLOCK_KEY_PATTERN = /^-?\d+,-?\d+,-?\d+$/;

/**
 * 현재 진행 상태를 v2 형식으로 저장한다.
 */
// 바뀐 블록·핫바 선택처럼 "곧 저장해야 하는" 변경이 쌓였는가. main.js 가 주기적으로 확인해 저장한다
let isSaveDirty = false;

/**
 * 저장이 필요하다고 표시만 한다. 실제 저장은 saveGameIfDirty 가 SAVE_DEBOUNCE_SECONDS 마다 묶어서 한다.
 * PERF: saveGame 은 바뀐 블록 전체를 JSON 으로 만들어 localStorage 에 동기로 쓴다 (바뀐 블록 8000개면 약 25ms).
 *       블록을 캘 때마다 부르면 채굴·설치마다 프레임이 끊긴다
 */
export function markSaveDirty() {
  isSaveDirty = true;
}

/** 표시된 변경이 있을 때만 저장한다. 주기 저장·탭 숨김 때 쓴다. */
export function saveGameIfDirty() {
  if (isSaveDirty) saveGame();
}

/** 대기 중인 저장을 버린다. 월드를 지울 때 직전 월드 데이터가 뒤늦게 덮어써지지 않게. */
export function discardPendingSave() {
  isSaveDirty = false;
}

export function saveGame() {
  isSaveDirty = false;
  const { position } = state.player;
  const data = {
    version: SAVE_VERSION,
    terrainVersion: TERRAIN_VERSION,
    worldSeed: state.worldSeed,
    changedBlocks: Object.fromEntries(state.changedBlocks),
    player: { x: position.x, y: position.y, z: position.z },
    health: Math.round(state.health),
    hunger: state.hunger,
    containers: serializeContainers(),
    spawnPoint: state.spawnPoint,
    selectedSlotIndex: state.selectedSlotIndex,
    inventory: state.inventory.map((slot) => (slot ? { ...slot } : null)),
    score: state.score,
    timeOfDaySec: state.timeOfDaySec,
    settings: { ...state.settings },
  };
  try {
    localStorage.setItem(STORAGE_KEYS.V2_SAVE_DATA, JSON.stringify(data));
  } catch (error) {
    // 용량 초과(QuotaExceededError) 등. 게임은 계속하되 기록은 남긴다
    console.warn('저장에 실패했습니다:', error);
  }
}

function serializeContainers() {
  const result = {};
  for (const [blockKey, container] of state.containers) {
    result[blockKey] = { ...container, slots: container.slots.map((slot) => (slot ? { ...slot } : null)) };
  }
  return result;
}

/**
 * 저장 데이터를 불러와 state 에 적용한다. v2 가 없으면 v1 을 변환한다.
 * @returns {boolean} 플레이어 위치까지 복원했으면 true (아니면 시작 지점에서 출발)
 */
export function loadGame() {
  try {
    const v2Text = localStorage.getItem(STORAGE_KEYS.V2_SAVE_DATA);
    if (v2Text) return applySaveData(JSON.parse(v2Text));

    const v1Text = localStorage.getItem(STORAGE_KEYS.V1_CHANGED_BLOCKS);
    if (v1Text) migrateFromV1(JSON.parse(v1Text));
  } catch (error) {
    console.warn('저장 데이터를 읽지 못해 새로 시작합니다:', error);
    state.changedBlocks.clear();
    state.containers.clear();
  }
  return false;
}

/**
 * 저장 데이터를 모두 지운다. (R키 초기화)
 */
export function clearSave() {
  discardPendingSave();
  localStorage.removeItem(STORAGE_KEYS.V2_SAVE_DATA);
  localStorage.removeItem(STORAGE_KEYS.V1_CHANGED_BLOCKS);
}

/**
 * v1(변경 블록만 있는 객체)을 정리한다. v1 은 지형 버전 1 기준이라 블록 변경을 새 지형에 옮기면
 * 엉뚱한 곳에 구멍·블록이 생긴다. 그래서 개수만 알리고 버린다. v2 저장에 성공한 뒤에만 v1 을 지운다.
 */
function migrateFromV1(v1Data) {
  const oldBlockCount = typeof v1Data === 'object' && v1Data !== null ? Object.keys(v1Data).length : 0;
  saveGame();
  if (localStorage.getItem(STORAGE_KEYS.V2_SAVE_DATA)) {
    localStorage.removeItem(STORAGE_KEYS.V1_CHANGED_BLOCKS);
    console.warn(`v1 저장(블록 ${oldBlockCount}개)은 예전 지형 기준이라 새 지형에 옮기지 않았습니다.`);
  }
}

/**
 * 변경 블록 기록을 검증해 state 에 넣는다. 형식이 틀린 항목은 건너뛴다.
 */
function applyChangedBlocks(changedBlocks) {
  if (typeof changedBlocks !== 'object' || changedBlocks === null) return;
  for (const [key, blockType] of Object.entries(changedBlocks)) {
    const isValidType = blockType === null || Object.hasOwn(BLOCK_TYPES, blockType);
    if (BLOCK_KEY_PATTERN.test(key) && isValidType) state.changedBlocks.set(key, blockType);
  }
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * v2 데이터를 검증하며 state 에 적용한다. 값마다 따로 검사해 일부가 깨져도 나머지는 살린다.
 * @returns {boolean} 플레이어 위치를 복원했으면 true
 */
function applySaveData(data) {
  if (typeof data !== 'object' || data === null) throw new Error('저장 데이터가 객체가 아닙니다');
  applySettings(data.settings);
  applyInventory(data.inventory);

  // 체력 0 으로 저장된 경우(게임 오버 중 종료) 다시 가득 채워 시작한다
  if (isFiniteNumber(data.health) && data.health > 0) {
    state.health = clamp(data.health, 1, CONFIG.PLAYER_MAX_HEALTH);
  }
  if (Number.isInteger(data.selectedSlotIndex)) {
    state.selectedSlotIndex = clamp(data.selectedSlotIndex, 0, INVENTORY_KEY_CODES.length - 1);
  }
  if (Number.isInteger(data.score) && data.score >= 0) state.score = data.score;
  if (isFiniteNumber(data.timeOfDaySec)) {
    state.timeOfDaySec = clamp(data.timeOfDaySec, 0, CONFIG.DAY_CYCLE_SECONDS);
  }

  if (isFiniteNumber(data.hunger)) state.hunger = clamp(data.hunger, 0, CONFIG.HUNGER_MAX);

  if (data.terrainVersion !== TERRAIN_VERSION) {
    console.warn('지형 생성 방식이 바뀐 예전 저장이라 블록 변경과 위치는 불러오지 않습니다 (인벤토리·점수·설정은 유지).');
    return false;
  }
  if (Number.isInteger(data.worldSeed)) state.worldSeed = data.worldSeed;
  applyChangedBlocks(data.changedBlocks);
  // 보관함과 침대는 블록 좌표에 붙어 있으므로 지형이 같을 때만 살린다
  applyContainers(data.containers);
  applySpawnPoint(data.spawnPoint);

  const { player } = data;
  const isValidPosition = player && isFiniteNumber(player.x) && isFiniteNumber(player.y) && isFiniteNumber(player.z);
  if (!isValidPosition || player.y <= CONFIG.UNBREAKABLE_Y) return false;
  state.player.position.set(player.x, player.y, player.z);
  return true;
}

/**
 * 인벤토리 칸 하나를 검증한다. 예전 9칸 저장의 blockType 필드도 받는다.
 * @returns {{itemType:string, count:number, durability?:number} | null}
 */
function parseInventorySlot(slot) {
  if (typeof slot !== 'object' || slot === null) return null;
  const itemType = slot.itemType ?? slot.blockType;
  if (!isKnownItem(itemType)) return null;
  const isValidCount = Number.isInteger(slot.count) && slot.count >= 1 && slot.count <= getMaxStack(itemType);
  if (!isValidCount) return null;
  const tool = getToolInfo(itemType);
  if (!tool) return { itemType, count: slot.count };
  const durability = Number.isInteger(slot.durability)
    ? clamp(slot.durability, 1, tool.durability)
    : tool.durability;
  return { itemType, count: slot.count, durability };
}

const CONTAINER_SLOT_COUNTS = { chest: CONFIG.CHEST_SLOT_COUNT, furnace: 3 };

/**
 * 보관함 하나를 검증한다. 종류·칸 수가 맞지 않으면 null (그 보관함은 빈 것으로 다시 만들어진다).
 */
function parseContainer(container) {
  if (typeof container !== 'object' || container === null) return null;
  const slotCount = CONTAINER_SLOT_COUNTS[container.kind];
  if (!slotCount || !Array.isArray(container.slots) || container.slots.length !== slotCount) return null;
  const parsed = { kind: container.kind, slots: container.slots.map(parseInventorySlot) };
  if (container.kind === 'furnace') {
    parsed.burnLeftSec = isFiniteNumber(container.burnLeftSec) ? Math.max(0, container.burnLeftSec) : 0;
    parsed.burnTotalSec = isFiniteNumber(container.burnTotalSec) ? Math.max(0, container.burnTotalSec) : 0;
    parsed.smeltProgressSec = isFiniteNumber(container.smeltProgressSec) ? Math.max(0, container.smeltProgressSec) : 0;
  }
  return parsed;
}

function applyContainers(containers) {
  if (typeof containers !== 'object' || containers === null) return;
  for (const [blockKey, container] of Object.entries(containers)) {
    const parsed = BLOCK_KEY_PATTERN.test(blockKey) ? parseContainer(container) : null;
    if (parsed) state.containers.set(blockKey, parsed);
  }
}

function applySpawnPoint(spawnPoint) {
  const isValid = spawnPoint && [spawnPoint.x, spawnPoint.y, spawnPoint.z].every(Number.isInteger);
  state.spawnPoint = isValid ? { x: spawnPoint.x, y: spawnPoint.y, z: spawnPoint.z } : null;
}

/**
 * 인벤토리를 검증해 적용한다. 모르는 아이템·범위 밖 개수는 빈칸으로 둔다.
 */
function applyInventory(inventory) {
  if (!Array.isArray(inventory)) return;
  for (let i = 0; i < state.inventory.length; i++) {
    state.inventory[i] = parseInventorySlot(inventory[i]);
  }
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
}
