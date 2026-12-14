/**
 * containers.js
 * 역할: 상자·화로처럼 아이템을 담는 블록의 내용물과 화로 굽기.
 *       내용물은 블록 좌표 키("x,y,z")별로 state.containers 에 두고 저장한다.
 * 화로 칸: 0 = 재료, 1 = 연료, 2 = 결과. 화면을 닫아도, 멀리 가도 계속 굽는다.
 */
import { CONFIG, BLOCK_TYPES, SMELTING_RECIPES, FUEL_SECONDS } from './config.js';
import { state } from './state.js';
import { getMaxStack } from './items.js';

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
 * 보관함 내용물. 처음 열 때 만든다 (블록을 놓을 때 만들지 않아도 되므로 저장에서 복원한 블록도 같은 길로 간다).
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
