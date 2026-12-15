/**
 * inventory.js
 * 역할: 인벤토리 36칸(0~8 핫바, 9~35 가방) 관리 — 넣기, 쓰기, 개수 세기, 칸 바꾸기, 도구 내구도.
 * 칸 형식: { itemType, count, durability? } 또는 빈칸 null. durability 는 도구·방어구에만 있다.
 */
import { state } from './state.js';
import { getMaxStack, getMaxDurability, isPlaceableBlock } from './items.js';

function createSlot(itemType, count) {
  const maxDurability = getMaxDurability(itemType);
  return maxDurability ? { itemType, count, durability: maxDurability } : { itemType, count };
}

/**
 * 아이템을 count 개 넣는다. 같은 종류가 덜 찬 칸부터 채우고, 남으면 빈칸(핫바 먼저)에 넣는다.
 * @returns {number} 자리가 없어 못 넣은 개수 (0 이면 전부 넣음)
 */
export function addItem(itemType, count = 1) {
  let remaining = count;
  const maxStack = getMaxStack(itemType);
  for (const slot of state.inventory) {
    if (remaining === 0) break;
    if (!slot || slot.itemType !== itemType || slot.count >= maxStack) continue;
    const added = Math.min(maxStack - slot.count, remaining);
    slot.count += added;
    remaining -= added;
  }
  for (let i = 0; i < state.inventory.length && remaining > 0; i++) {
    if (state.inventory[i]) continue;
    const added = Math.min(maxStack, remaining);
    state.inventory[i] = createSlot(itemType, added);
    remaining -= added;
  }
  return remaining;
}

/**
 * 칸 하나(내구도 포함)를 그대로 인벤토리에 넣는다. 같은 종류 칸에 먼저 합치고(내구도 없는 것만), 남으면 빈칸에 둔다.
 * 제작 격자를 닫을 때 재료를 돌려보내는 데 쓴다 (addItem 은 도구의 닳은 내구도를 새것으로 바꿔 버린다).
 * @returns {object|null} 자리가 없어 못 넣은 나머지 칸 (전부 넣었으면 null)
 */
export function storeSlot(item) {
  const rest = { ...item };
  if (rest.durability === undefined) rest.count = addItem(rest.itemType, rest.count);
  if (rest.count === 0) return null;
  const emptyIndex = state.inventory.indexOf(null);
  if (emptyIndex === -1) return rest;
  state.inventory[emptyIndex] = rest;
  return null;
}

/** 넣을 자리가 있는가 (떨어진 아이템을 주울지 판단). */
export function hasRoomFor(itemType) {
  const maxStack = getMaxStack(itemType);
  return state.inventory.some((slot) => !slot || (slot.itemType === itemType && slot.count < maxStack));
}

export function countItem(itemType) {
  return state.inventory.reduce((total, slot) => total + (slot && slot.itemType === itemType ? slot.count : 0), 0);
}

/**
 * itemType 을 count 개 빼낸다. 호출 전에 countItem 으로 충분한지 확인해야 한다.
 */
export function removeItem(itemType, count) {
  let remaining = count;
  for (let i = 0; i < state.inventory.length && remaining > 0; i++) {
    const slot = state.inventory[i];
    if (!slot || slot.itemType !== itemType) continue;
    const removed = Math.min(slot.count, remaining);
    slot.count -= removed;
    remaining -= removed;
    if (slot.count === 0) state.inventory[i] = null;
  }
}

export function getSelectedItemType() {
  const slot = state.inventory[state.selectedSlotIndex];
  return slot ? slot.itemType : null;
}

/** 선택한 아이템이 설치 가능한 블록이면 그 종류, 아니면 null. */
export function getSelectedBlockType() {
  const itemType = getSelectedItemType();
  return itemType && isPlaceableBlock(itemType) ? itemType : null;
}

/** 선택한 칸에서 하나를 쓴다. 0개가 되면 빈칸으로 만든다. */
export function useSelectedItem() {
  const slot = state.inventory[state.selectedSlotIndex];
  if (!slot) return;
  slot.count -= 1;
  if (slot.count <= 0) state.inventory[state.selectedSlotIndex] = null;
}

/**
 * 선택한 도구의 내구도를 1 줄인다. 0 이 되면 부서진다.
 * @returns {boolean} 도구가 부서졌으면 true
 */
export function wearSelectedTool() {
  const slot = state.inventory[state.selectedSlotIndex];
  if (!slot || slot.durability === undefined) return false;
  slot.durability -= 1;
  if (slot.durability > 0) return false;
  state.inventory[state.selectedSlotIndex] = null;
  return true;
}

/** 두 칸이 같은 종류라 합칠 수 있는가 (맞바꾸지 않고 한쪽으로 모은다). */
export function canMergeSlots(fromSlot, toSlot) {
  return Boolean(fromSlot && toSlot && fromSlot.itemType === toSlot.itemType);
}

/**
 * 한 칸을 다른 칸으로 옮긴다. 칸 목록은 인벤토리·상자·화로 어느 것이든 된다.
 * 같은 종류면 가능한 만큼 합치고, 아니면 맞바꾼다.
 */
export function moveItemBetween(fromSlots, fromIndex, toSlots, toIndex) {
  const fromSlot = fromSlots[fromIndex];
  const toSlot = toSlots[toIndex];
  if (!canMergeSlots(fromSlot, toSlot)) {
    fromSlots[fromIndex] = toSlot;
    toSlots[toIndex] = fromSlot;
    return;
  }
  const moved = Math.min(getMaxStack(toSlot.itemType) - toSlot.count, fromSlot.count);
  toSlot.count += moved;
  fromSlot.count -= moved;
  if (fromSlot.count === 0) fromSlots[fromIndex] = null;
}
