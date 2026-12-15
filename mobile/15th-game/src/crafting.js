/**
 * crafting.js
 * 역할: 제작법 확인과 제작 (재료를 빼고 결과물을 넣는다), 근처 제작대 찾기, 2×2·3×3 제작 격자 맞추기.
 */
import { CONFIG, RECIPES } from './config.js';
import { state } from './state.js';
import { getBlockType, worldToBlockCoord } from './world.js';
import { countItem, removeItem, addItem, hasRoomFor, storeSlot } from './inventory.js';
import { spawnDrop } from './drops.js';

export function getRecipes() {
  return RECIPES;
}

/**
 * 플레이어 주변 TABLE_REACH_DISTANCE 칸 안에 제작대가 있는가.
 * PERF: 9×9×9 = 729칸 검사라 매 프레임이 아니라 제작 화면을 열 때만 부른다
 */
export function isNearCraftingTable() {
  const reach = CONFIG.TABLE_REACH_DISTANCE;
  const { position } = state.player;
  const centerX = worldToBlockCoord(position.x);
  const centerY = worldToBlockCoord(position.y + 1);
  const centerZ = worldToBlockCoord(position.z);
  for (let dx = -reach; dx <= reach; dx++) {
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dz = -reach; dz <= reach; dz++) {
        if (getBlockType(centerX + dx, centerY + dy, centerZ + dz) === 'crafting_table') return true;
      }
    }
  }
  return false;
}

/** 인벤토리와 제작 격자에 있는 것을 합쳐 재료가 충분한가 (격자에 올려 둔 재료도 내 것이다). */
function hasIngredients(recipe) {
  return Object.entries(recipe.ingredients).every(([itemType, count]) => {
    const inGrid = state.craftingGrid.reduce((sum, slot) => sum + (slot?.itemType === itemType ? slot.count : 0), 0);
    return countItem(itemType) + inGrid >= count;
  });
}

/**
 * 지금 만들 수 있는가와 못 만드는 이유.
 * @returns {{canCraft:boolean, reason:string}}
 */
export function checkRecipe(recipe, hasTable) {
  if (recipe.needsTable && !hasTable) return { canCraft: false, reason: '제작대 필요' };
  if (!hasIngredients(recipe)) return { canCraft: false, reason: '재료 부족' };
  if (!hasRoomFor(recipe.result)) return { canCraft: false, reason: '자리 없음' };
  return { canCraft: true, reason: '' };
}

// ===== 제작 격자 =====
/** 격자 한 변 칸 수. 제작대를 쓸 수 있으면 3×3, 아니면 2×2. */
export function getCraftingGridSize(hasTable) {
  return hasTable ? CONFIG.CRAFTING_GRID_TABLE_SIZE : CONFIG.CRAFTING_GRID_SMALL_SIZE;
}

/** 격자에서 종류별로 몇 칸을 차지하는가. 칸의 쌓인 개수가 아니라 "칸 수" 를 센다. */
function countGridCells(gridSlots) {
  const cellsByType = {};
  for (const slot of gridSlots) {
    if (slot) cellsByType[slot.itemType] = (cellsByType[slot.itemType] ?? 0) + 1;
  }
  return cellsByType;
}

/**
 * 격자에 놓인 재료와 맞는 제작법을 모두 찾는다.
 * NOTE: 제작법은 배치 모양이 없는 "개수 기준" 이다. 재료 1개 = 격자 1칸으로 보고,
 *       종류마다 차지한 칸 수가 ingredients 개수와 정확히 같으면(다른 종류 없이) 맞는다.
 *       예: 널빤지 2칸 → 막대기, 4칸 → 제작대, 8칸 → 상자. 칸 수로 세므로 한 칸에 여러 개 쌓여 있어도 헷갈리지 않는다.
 *       곡괭이·도끼(재료 3 + 막대기 2)처럼 재료가 같은 제작법은 여럿이 맞으므로 화면에서 골라 바꾼다.
 * @returns {object[]} 맞는 제작법 (없으면 빈 배열)
 */
export function findGridRecipes(gridSlots, hasTable) {
  const cellsByType = countGridCells(gridSlots);
  const types = Object.keys(cellsByType);
  if (types.length === 0) return [];
  return RECIPES.filter((recipe) => {
    if (recipe.needsTable && !hasTable) return false;
    const ingredientTypes = Object.keys(recipe.ingredients);
    return ingredientTypes.length === types.length
      && ingredientTypes.every((itemType) => cellsByType[itemType] === recipe.ingredients[itemType]);
  });
}

/**
 * 격자로 만든다: 재료 칸마다 1개씩 쓰고 결과물을 인벤토리에 넣는다 (한 칸에 여러 개면 다시 누를 수 있다).
 * @param {object} recipe - findGridRecipes 가 돌려준 것 중 화면에서 고른 제작법
 * @returns {boolean} 만들었으면 true
 */
export function craftFromGrid(recipe, gridSlots, hasTable) {
  const isStillMatching = findGridRecipes(gridSlots, hasTable).includes(recipe);
  if (!isStillMatching || !hasRoomFor(recipe.result)) return false;
  gridSlots.forEach((slot, index) => {
    if (!slot) return;
    slot.count -= 1;
    if (slot.count === 0) gridSlots[index] = null;
  });
  const leftover = addItem(recipe.result, recipe.count);
  if (leftover > 0) spawnDrop({ itemType: recipe.result, count: leftover }, state.player.position);
  return true;
}

/**
 * 제작법 책에서 고른 제작법의 재료를 인벤토리에서 꺼내 격자에 1칸에 1개씩 올린다.
 * 격자에 있던 재료는 먼저 인벤토리로 돌려보낸다. 재료가 모자라면 아무것도 바꾸지 않는다.
 * @returns {boolean} 올렸으면 true
 */
export function fillGridWithRecipe(recipe, gridSlots, hasTable) {
  const cellCount = getCraftingGridSize(hasTable) ** 2;
  const totalCells = Object.values(recipe.ingredients).reduce((sum, count) => sum + count, 0);
  if ((recipe.needsTable && !hasTable) || totalCells > cellCount) return false;
  returnGridToInventory(gridSlots);
  if (!hasIngredients(recipe)) return false;
  let cellIndex = 0;
  for (const [itemType, count] of Object.entries(recipe.ingredients)) {
    removeItem(itemType, count);
    for (let i = 0; i < count; i++) gridSlots[cellIndex++] = { itemType, count: 1 };
  }
  return true;
}

/**
 * 격자의 재료를 모두 인벤토리로 돌려보낸다. 자리가 없으면 발밑에 떨어뜨려 잃지 않게 한다.
 */
export function returnGridToInventory(gridSlots) {
  gridSlots.forEach((slot, index) => {
    if (!slot) return;
    const rest = storeSlot(slot);
    if (rest) spawnDrop(rest, state.player.position);
    gridSlots[index] = null;
  });
}
