/**
 * inventory-screen.js
 * 역할: E 키(또는 제작대·상자·화로 우클릭)로 여는 인벤토리 화면.
 *       칸을 눌러 집고 다른 칸을 눌러 옮기거나 합친다. 인벤토리 ↔ 상자·화로 사이도 같은 방법으로 옮긴다.
 *       오른쪽에는 제작 목록, 또는 연 상자·화로의 칸이 보인다.
 */
import { CONFIG } from './config.js';
import { state } from './state.js';
import { controls } from './scene.js';
import { moveItemBetween, canMergeSlots } from './inventory.js';
import { getRecipes, checkRecipe, craft, isNearCraftingTable } from './crafting.js';
import { canPutInContainerSlot, getFurnaceProgress, FURNACE_SLOT } from './containers.js';
import { getItemName, getItemIconBackground } from './items.js';
import { playSound } from './sound.js';
import { createSlotElement, fillSlotElement, renderHotbar } from './ui.js';

const inventoryScreen = document.getElementById('inventory-screen');
const inventoryTitle = document.getElementById('inventory-title');
const backpackGrid = document.getElementById('backpack-grid');
const hotbarGrid = document.getElementById('inventory-hotbar-grid');
const recipeList = document.getElementById('recipe-list');
const craftingSection = document.getElementById('crafting-section');
const containerSection = document.getElementById('container-section');
const containerTitle = document.getElementById('container-title');
const chestGrid = document.getElementById('chest-grid');
const furnacePanel = document.getElementById('furnace-panel');
const furnaceFlameFill = document.getElementById('furnace-flame-fill');
const furnaceArrowFill = document.getElementById('furnace-arrow-fill');

// 집어 든 칸: { slots, index, container } (container 는 인벤토리 칸이면 null). 없으면 null
let heldSlot = null;
let hasTable = false;      // 이번에 연 화면에서 제작대 레시피를 쓸 수 있는가
let openContainer = null;  // 지금 연 상자·화로 (containers.js 의 내용물). 없으면 null

// ===== 칸 만들기 =====
/**
 * 인벤토리 36칸 요소를 만든다. 화면 배치는 가방(9~35) 위, 핫바(0~8) 아래로 장르 관례를 따른다.
 */
function createInventorySlots() {
  const slots = [];
  for (let index = 0; index < CONFIG.INVENTORY_SIZE; index++) {
    const isHotbar = index < CONFIG.HOTBAR_SLOT_COUNT;
    const slot = createSlotElement(isHotbar ? String(index + 1) : '');
    slot.addEventListener('click', () => handleSlotClick(state.inventory, index, null));
    (isHotbar ? hotbarGrid : backpackGrid).appendChild(slot);
    slots[index] = slot;
  }
  return slots;
}

/** 보관함 칸 요소. 어느 보관함을 열었는지는 누를 때 openContainer 로 정한다. */
function createContainerSlot(parent, index) {
  const slot = createSlotElement('');
  slot.addEventListener('click', () => handleSlotClick(openContainer.slots, index, openContainer));
  parent.appendChild(slot);
  return slot;
}

const inventorySlotElements = createInventorySlots();
const chestSlotElements = Array.from({ length: CONFIG.CHEST_SLOT_COUNT }, (_, index) => createContainerSlot(chestGrid, index));
const furnaceSlotElements = [];
furnaceSlotElements[FURNACE_SLOT.INPUT] = createContainerSlot(document.getElementById('furnace-input-slot'), FURNACE_SLOT.INPUT);
furnaceSlotElements[FURNACE_SLOT.FUEL] = createContainerSlot(document.getElementById('furnace-fuel-slot'), FURNACE_SLOT.FUEL);
furnaceSlotElements[FURNACE_SLOT.OUTPUT] = createContainerSlot(document.getElementById('furnace-output-slot'), FURNACE_SLOT.OUTPUT);

// ===== 칸 옮기기 =====
/** 이 칸에 이 아이템을 둘 수 있는가. 인벤토리 칸은 무엇이든, 보관함 칸은 그 규칙대로. */
function canPlaceAt(container, index, item) {
  if (!item || !container) return true;
  return canPutInContainerSlot(container, index, item.itemType);
}

/**
 * 집은 칸을 slots[index] 로 옮긴다. 맞바꾸는 경우 상대 아이템이 원래 자리 규칙도 지켜야 한다
 * (예: 화로 연료 칸에 돌을 넣지 못하게).
 */
function moveHeldTo(slots, index, container) {
  const heldItem = heldSlot.slots[heldSlot.index];
  const targetItem = slots[index];
  if (!canPlaceAt(container, index, heldItem)) return;
  const isSwap = !canMergeSlots(heldItem, targetItem);
  if (isSwap && !canPlaceAt(heldSlot.container, heldSlot.index, targetItem)) return;
  moveItemBetween(heldSlot.slots, heldSlot.index, slots, index);
}

function handleSlotClick(slots, index, container) {
  if (heldSlot === null) {
    // 빈칸은 집을 것이 없다
    if (slots[index]) heldSlot = { slots, index, container };
  } else {
    const isSameSlot = heldSlot.slots === slots && heldSlot.index === index;
    if (!isSameSlot) moveHeldTo(slots, index, container);
    heldSlot = null;
  }
  renderInventoryScreen();
}

function isHeld(slots, index) {
  return heldSlot !== null && heldSlot.slots === slots && heldSlot.index === index;
}

// ===== 제작 목록 =====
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

// ===== 그리기 =====
function renderSlotElements(elements, slots) {
  elements.forEach((element, index) => {
    fillSlotElement(element, slots[index]);
    element.classList.toggle('is-held', isHeld(slots, index));
  });
}

function renderFurnaceBars() {
  const { burnRatio, smeltRatio } = getFurnaceProgress(openContainer);
  furnaceFlameFill.style.height = `${burnRatio * 100}%`;
  furnaceArrowFill.style.width = `${smeltRatio * 100}%`;
}

function renderContainer() {
  if (openContainer.kind === 'furnace') {
    renderSlotElements(furnaceSlotElements, openContainer.slots);
    renderFurnaceBars();
  } else {
    renderSlotElements(chestSlotElements, openContainer.slots);
  }
}

export function renderInventoryScreen() {
  renderSlotElements(inventorySlotElements, state.inventory);
  if (openContainer) renderContainer();
  else renderRecipes();
  renderHotbar();
}

/**
 * 화로를 열어 둔 동안 매 프레임 칸과 막대를 갱신한다 (화로는 화면을 보는 중에도 굽는다).
 * PERF: 제작 목록은 다시 만들지 않는다
 */
export function updateOpenContainerView() {
  if (!state.isInventoryOpen || !openContainer || openContainer.kind !== 'furnace') return;
  renderContainer();
}

// ===== 열기·닫기 =====
function showRightSection(container, title) {
  craftingSection.classList.toggle('is-hidden', Boolean(container));
  containerSection.classList.toggle('is-hidden', !container);
  if (!container) return;
  containerTitle.textContent = title;
  chestGrid.classList.toggle('is-hidden', container.kind !== 'chest');
  furnacePanel.classList.toggle('is-hidden', container.kind !== 'furnace');
}

/**
 * 화면을 연다. 제작대를 우클릭했거나 근처에 제작대가 있으면 제작대 레시피도 쓸 수 있다.
 * container 를 주면 제작 목록 대신 그 상자·화로의 칸을 보여 준다.
 * NOTE: 마우스로 칸을 누르려면 포인터 잠금을 풀어야 한다. 이때 일시정지 메뉴가 뜨지 않도록
 *       isInventoryOpen 을 먼저 켠다 (main.js 의 unlock 처리에서 확인).
 * @param {{isFromTable?: boolean, container?: object|null, containerName?: string}} options
 */
export function openInventoryScreen({ isFromTable = false, container = null, containerName = '' } = {}) {
  hasTable = isFromTable || isNearCraftingTable();
  openContainer = container;
  heldSlot = null;
  state.isInventoryOpen = true;
  inventoryTitle.textContent = hasTable && !container ? '제작대' : '인벤토리';
  showRightSection(container, containerName);
  inventoryScreen.classList.remove('is-hidden');
  renderInventoryScreen();
  controls.unlock();
}

export function closeInventoryScreen() {
  state.isInventoryOpen = false;
  heldSlot = null;
  openContainer = null;
  inventoryScreen.classList.add('is-hidden');
}
