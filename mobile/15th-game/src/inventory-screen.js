/**
 * inventory-screen.js
 * 역할: E 키(또는 제작대 우클릭)로 여는 인벤토리·제작 화면.
 *       칸을 눌러 집고 다른 칸을 눌러 옮기거나 합친다. 오른쪽 목록에서 아이템을 만든다.
 */
import { CONFIG } from './config.js';
import { state } from './state.js';
import { controls } from './scene.js';
import { moveSlot } from './inventory.js';
import { getRecipes, checkRecipe, craft, isNearCraftingTable } from './crafting.js';
import { getItemName, getItemIconBackground } from './items.js';
import { playSound } from './sound.js';
import { createSlotElement, fillSlotElement, renderHotbar } from './ui.js';

const inventoryScreen = document.getElementById('inventory-screen');
const inventoryTitle = document.getElementById('inventory-title');
const backpackGrid = document.getElementById('backpack-grid');
const hotbarGrid = document.getElementById('inventory-hotbar-grid');
const recipeList = document.getElementById('recipe-list');

let heldSlotIndex = null; // 집어 든 칸 번호 (없으면 null)
let hasTable = false;     // 이번에 연 화면에서 제작대 레시피를 쓸 수 있는가

/**
 * 36칸 요소를 만든다. 화면 배치는 가방(9~35) 위, 핫바(0~8) 아래로 장르 관례를 따른다.
 */
function createScreenSlots() {
  const slots = [];
  for (let index = 0; index < CONFIG.INVENTORY_SIZE; index++) {
    const isHotbar = index < CONFIG.HOTBAR_SLOT_COUNT;
    const slot = createSlotElement(isHotbar ? String(index + 1) : '');
    slot.addEventListener('click', () => handleSlotClick(index));
    (isHotbar ? hotbarGrid : backpackGrid).appendChild(slot);
    slots[index] = slot;
  }
  return slots;
}
const screenSlots = createScreenSlots();

function handleSlotClick(index) {
  if (heldSlotIndex === null) {
    // 빈칸은 집을 것이 없다
    if (state.inventory[index]) heldSlotIndex = index;
  } else {
    if (heldSlotIndex !== index) moveSlot(heldSlotIndex, index);
    heldSlotIndex = null;
  }
  renderInventoryScreen();
}

function formatIngredients(ingredients) {
  return Object.entries(ingredients)
    .map(([itemType, count]) => `${getItemName(itemType)} ${count}`)
    .join(' + ');
}

/**
 * 제작법 한 줄. 못 만들면 흐리게 하고 이유를 보여 준다.
 */
function createRecipeRow(recipe) {
  const { canCraft, reason } = checkRecipe(recipe, hasTable);
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'recipe-row';
  row.disabled = !canCraft;
  row.innerHTML = `
    <div class="recipe-icon"></div>
    <div class="recipe-text">
      <div class="recipe-name">${getItemName(recipe.result)} × ${recipe.count}</div>
      <div class="recipe-ingredients">${formatIngredients(recipe.ingredients)}</div>
    </div>
    <div class="recipe-reason">${reason}</div>`;
  row.querySelector('.recipe-icon').style.background = getItemIconBackground(recipe.result);
  row.addEventListener('click', () => {
    if (!craft(recipe, hasTable)) return;
    playSound('craft');
    renderInventoryScreen();
  });
  return row;
}

function renderRecipes() {
  recipeList.replaceChildren();
  // 만들 수 있는 것을 위로 올려 찾기 쉽게 한다
  const recipes = [...getRecipes()].sort(
    (a, b) => Number(checkRecipe(b, hasTable).canCraft) - Number(checkRecipe(a, hasTable).canCraft)
  );
  for (const recipe of recipes) recipeList.appendChild(createRecipeRow(recipe));
}

export function renderInventoryScreen() {
  screenSlots.forEach((slot, index) => {
    fillSlotElement(slot, state.inventory[index]);
    slot.classList.toggle('is-held', index === heldSlotIndex);
  });
  renderRecipes();
  renderHotbar();
}

/**
 * 화면을 연다. 제작대를 우클릭했거나 근처에 제작대가 있으면 제작대 레시피도 쓸 수 있다.
 * NOTE: 마우스로 칸을 누르려면 포인터 잠금을 풀어야 한다. 이때 일시정지 메뉴가 뜨지 않도록
 *       isInventoryOpen 을 먼저 켠다 (main.js 의 unlock 처리에서 확인).
 */
export function openInventoryScreen({ isFromTable = false } = {}) {
  hasTable = isFromTable || isNearCraftingTable();
  heldSlotIndex = null;
  state.isInventoryOpen = true;
  inventoryTitle.textContent = hasTable ? '제작대' : '인벤토리';
  inventoryScreen.classList.remove('is-hidden');
  renderInventoryScreen();
  controls.unlock();
}

export function closeInventoryScreen() {
  state.isInventoryOpen = false;
  heldSlotIndex = null;
  inventoryScreen.classList.add('is-hidden');
}
