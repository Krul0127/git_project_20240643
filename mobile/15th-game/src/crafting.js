/**
 * crafting.js
 * 역할: 제작법 확인과 제작 (재료를 빼고 결과물을 넣는다), 근처 제작대 찾기.
 */
import { CONFIG, RECIPES } from './config.js';
import { state } from './state.js';
import { getBlockType, worldToBlockCoord } from './world.js';
import { countItem, removeItem, addItem, hasRoomFor } from './inventory.js';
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

function hasIngredients(recipe) {
  return Object.entries(recipe.ingredients).every(([itemType, count]) => countItem(itemType) >= count);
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

/**
 * 만든다. 재료를 먼저 확인하므로 실패하면 아무것도 바뀌지 않는다.
 * @returns {boolean} 만들었으면 true
 */
export function craft(recipe, hasTable) {
  if (!checkRecipe(recipe, hasTable).canCraft) return false;
  for (const [itemType, count] of Object.entries(recipe.ingredients)) removeItem(itemType, count);
  const leftover = addItem(recipe.result, recipe.count);
  // 한 칸에 다 안 들어가면 (예: 4개 만들었는데 3자리) 남은 것은 발밑에 떨어뜨려 잃지 않게 한다
  if (leftover > 0) spawnDrop({ itemType: recipe.result, count: leftover }, state.player.position);
  return true;
}
