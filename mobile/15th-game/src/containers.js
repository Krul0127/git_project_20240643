/**
 * containers.js
 * 역할: 상자·화로처럼 아이템을 담는 블록의 내용물과 화로 굽기.
 *       내용물은 블록 좌표 키("x,y,z")별로 state.containers 에 둔다 (메모리에만, 새로고침하면 사라진다).
 * 화로 칸: 0 = 재료, 1 = 연료, 2 = 결과. 화면을 닫아도, 멀리 가도 계속 굽는다.
 * 지하 돌방의 자연 상자는 처음 열거나 부술 때 전리품을 채운다 (prepareNaturalChest).
 */
import { CONFIG, BLOCK_TYPES, SMELTING_RECIPES, FUEL_SECONDS, DUNGEON_LOOT_TABLE } from './config.js';
import { state } from './state.js';
import { getMaxStack } from './items.js';
import { createSeededRandom } from './terrain.js';

export const FURNACE_SLOT = { INPUT: 0, FUEL: 1, OUTPUT: 2 };
const FURNACE_SLOT_COUNT = 3;

/** 이 블록 종류가 보관함이면 'chest' / 'furnace', 아니면 null. */
export function getContainerKind(blockType) {
  return (blockType && BLOCK_TYPES[blockType].container) || null;
}

function createContainer(kind) {
  if (kind === 'furnace') {
    return {
      kind,
      slots: new Array(FURNACE_SLOT_COUNT).fill(null),
      burnLeftSec: 0,    // 지금 타는 연료의 남은 시간
      burnTotalSec: 0,   // 지금 타는 연료의 처음 시간 (불꽃 막대 비율용)
      smeltProgressSec: 0,
    };
  }
  return { kind, slots: new Array(CONFIG.CHEST_SLOT_COUNT).fill(null) };
}

/**
 * 보관함 내용물. 처음 열 때 만든다 (블록을 놓을 때 만들지 않아도 되어 놓는 길이 단순하다).
 */
export function getOrCreateContainer(blockKey, kind) {
  let container = state.containers.get(blockKey);
  if (!container || container.kind !== kind) {
    container = createContainer(kind);
    state.containers.set(blockKey, container);
  }
  return container;
}

/**
 * 보관함을 지우고 들어 있던 아이템 칸 목록을 돌려준다 (블록을 부술 때 바닥에 쏟는다).
 * @returns {Array<{itemType:string, count:number, durability?:number}>}
 */
export function removeContainer(blockKey) {
  const container = state.containers.get(blockKey);
  if (!container) return [];
  state.containers.delete(blockKey);
  return container.slots.filter(Boolean);
}

// ===== 돌방 전리품 (Part 24) =====
/** 상자 좌표 + 월드 시드로 정해지는 난수: 같은 월드의 같은 상자는 늘 같은 전리품이 된다. */
function createChestRandom(blockKey) {
  const [x, y, z] = blockKey.split(',').map(Number);
  const seed = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ state.worldSeed;
  const seededRandom = createSeededRandom(seed);
  return () => seededRandom.random();
}

/** 가중치 표에서 하나를 뽑는다. */
function pickLootEntry(random) {
  const totalWeight = DUNGEON_LOOT_TABLE.reduce((total, entry) => total + entry.weight, 0);
  let roll = random() * totalWeight;
  for (const entry of DUNGEON_LOOT_TABLE) {
    roll -= entry.weight;
    if (roll < 0) return entry;
  }
  return DUNGEON_LOOT_TABLE[DUNGEON_LOOT_TABLE.length - 1];
}

/** 빈 상자에 전리품 묶음 DUNGEON_LOOT_ROLLS_MIN~MAX 개를 무작위 빈칸에 넣는다. */
function fillDungeonLoot(container, blockKey) {
  const random = createChestRandom(blockKey);
  const randomInt = (min, max) => min + Math.floor(random() * (max - min + 1));
  const rollCount = randomInt(CONFIG.DUNGEON_LOOT_ROLLS_MIN, CONFIG.DUNGEON_LOOT_ROLLS_MAX);
  for (let i = 0; i < rollCount; i++) {
    const emptyIndexes = container.slots.flatMap((slot, index) => (slot ? [] : [index]));
    if (emptyIndexes.length === 0) return;
    const { itemType, minCount, maxCount } = pickLootEntry(random);
    const slotIndex = emptyIndexes[Math.floor(random() * emptyIndexes.length)];
    container.slots[slotIndex] = { itemType, count: randomInt(minCount, maxCount) };
  }
}

/**
 * 자연 생성 상자(돌방 상자)를 처음 건드릴 때(열기·부수기 직전) 전리품을 채우고 바로 기록한다.
 * 자연 상자 = 상자 블록인데 changedBlocks 에 기록이 없는 것 (플레이어가 놓은 상자는 항상 기록이 있다).
 * NOTE: 아무것도 꺼내지 않고 닫아도 다시 채워지지 않도록, 연 순간 changedBlocks·containers 양쪽에 등록한다.
 *       열지 않은 상자는 기록하지 않아도 된다 (지형처럼 시드로 다시 만들어지므로)
 */
export function prepareNaturalChest(blockKey, blockType) {
  if (blockType !== 'chest') return;
  if (state.changedBlocks.has(blockKey) || state.containers.has(blockKey)) return;
  fillDungeonLoot(getOrCreateContainer(blockKey, 'chest'), blockKey);
  state.changedBlocks.set(blockKey, 'chest');
}

export function isFuel(itemType) {
  return Object.hasOwn(FUEL_SECONDS, itemType);
}

/**
 * 이 칸에 이 아이템을 넣을 수 있는가. 화로 결과 칸은 꺼내기만 하고, 연료 칸에는 연료만 들어간다.
 */
export function canPutInContainerSlot(container, slotIndex, itemType) {
  if (container.kind !== 'furnace') return true;
  if (slotIndex === FURNACE_SLOT.OUTPUT) return false;
  if (slotIndex === FURNACE_SLOT.FUEL) return isFuel(itemType);
  return true;
}

// ===== 화로 =====
/** 재료 칸의 아이템을 지금 구울 수 있는가 (결과 칸이 비었거나 같은 종류이고 덜 찼을 때). */
function getSmeltableResult(furnace) {
  const input = furnace.slots[FURNACE_SLOT.INPUT];
  if (!input) return null;
  const resultType = SMELTING_RECIPES[input.itemType];
  if (!resultType) return null;
  const output = furnace.slots[FURNACE_SLOT.OUTPUT];
  if (!output) return resultType;
  const hasRoom = output.itemType === resultType && output.count < getMaxStack(resultType);
  return hasRoom ? resultType : null;
}

function takeOne(slots, slotIndex) {
  const slot = slots[slotIndex];
  slot.count -= 1;
  if (slot.count <= 0) slots[slotIndex] = null;
}

/** 구울 것이 있는데 불이 꺼져 있으면 연료를 하나 넣는다. */
function refuelIfNeeded(furnace) {
  if (furnace.burnLeftSec > 0) return;
  const fuel = furnace.slots[FURNACE_SLOT.FUEL];
  if (!fuel || !isFuel(fuel.itemType)) return;
  furnace.burnTotalSec = FUEL_SECONDS[fuel.itemType];
  furnace.burnLeftSec = furnace.burnTotalSec;
  takeOne(furnace.slots, FURNACE_SLOT.FUEL);
}

function finishSmelting(furnace, resultType) {
  takeOne(furnace.slots, FURNACE_SLOT.INPUT);
  const output = furnace.slots[FURNACE_SLOT.OUTPUT];
  if (output) output.count += 1;
  else furnace.slots[FURNACE_SLOT.OUTPUT] = { itemType: resultType, count: 1 };
}

/**
 * 화로 하나를 dt 만큼 진행한다. 연료는 구울 것이 있을 때만 새로 태우고, 이미 붙은 불은 끝까지 탄다.
 */
function updateFurnace(furnace, dt) {
  furnace.burnLeftSec = Math.max(0, furnace.burnLeftSec - dt);
  const resultType = getSmeltableResult(furnace);
  if (!resultType) {
    furnace.smeltProgressSec = 0;
    return;
  }
  refuelIfNeeded(furnace);
  if (furnace.burnLeftSec <= 0) {
    furnace.smeltProgressSec = 0;
    return;
  }
  furnace.smeltProgressSec += dt;
  if (furnace.smeltProgressSec < CONFIG.SMELT_SECONDS) return;
  furnace.smeltProgressSec = 0;
  finishSmelting(furnace, resultType);
}

export function updateFurnaces(dt) {
  for (const container of state.containers.values()) {
    if (container.kind === 'furnace') updateFurnace(container, dt);
  }
}

/** 화로 화면에 보일 비율(0~1): 불꽃은 남은 연료, 화살표는 굽기 진행. */
export function getFurnaceProgress(furnace) {
  return {
    burnRatio: furnace.burnTotalSec > 0 ? furnace.burnLeftSec / furnace.burnTotalSec : 0,
    smeltRatio: furnace.smeltProgressSec / CONFIG.SMELT_SECONDS,
  };
}
