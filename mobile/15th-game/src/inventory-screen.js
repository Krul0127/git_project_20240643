/**
 * inventory-screen.js
 * 역할: E 키(또는 제작대·상자·화로 우클릭)로 여는 인벤토리 창.
 *       칸을 눌러 집고 다른 칸을 눌러 옮기거나 합친다 (우클릭은 1개만 옮기기). 인벤토리 ↔ 상자·화로·제작 격자 모두 같은 방법이다.
 *       위쪽: 방어구 4칸 + 제작 격자(2×2, 제작대면 3×3) → 결과 칸. 상자·화로를 열면 그 칸으로 바뀐다.
 *       오른쪽 제작법 책에서 제작법을 누르면 재료를 격자에 올려 준다.
 * NOTE: 창을 닫을 때(E·ESC·사망·초기화) 격자에 남은 재료는 인벤토리로 돌려보낸다 (closeInventoryScreen).
 */
import { CONFIG, ARMOR_PIECES } from './config.js';
import { state } from './state.js';
import { controls } from './scene.js';
import { moveItemBetween, canMergeSlots } from './inventory.js';
import {
  getRecipes, checkRecipe, isNearCraftingTable,
  getCraftingGridSize, findGridRecipes, craftFromGrid, fillGridWithRecipe, returnGridToInventory,
} from './crafting.js';
import { canPutInContainerSlot, getFurnaceProgress, FURNACE_SLOT } from './containers.js';
import { getItemName, getItemIconBackground, getMaxStack } from './items.js';
import { playSound } from './sound.js';
import { createSlotElement, fillSlotElement, renderHotbar, updateArmorDisplay } from './ui.js';
import { canWearAt } from './armor.js';
import { cancelBowCharge } from './bow.js';

const inventoryScreen = document.getElementById('inventory-screen');
const inventoryTitle = document.getElementById('inventory-title');
const backpackGrid = document.getElementById('backpack-grid');
const hotbarGrid = document.getElementById('inventory-hotbar-grid');
const armorGrid = document.getElementById('armor-grid');
const craftingGridElement = document.getElementById('crafting-grid');
const craftingOutput = document.getElementById('crafting-output');
const craftingCycleButton = document.getElementById('crafting-cycle');
const recipeBook = document.getElementById('recipe-book');
const recipeList = document.getElementById('recipe-list');
const craftingSection = document.getElementById('crafting-section');
const containerSection = document.getElementById('container-section');
const containerTitle = document.getElementById('container-title');
const chestGrid = document.getElementById('chest-grid');
const furnacePanel = document.getElementById('furnace-panel');
const furnaceFlameFill = document.getElementById('furnace-flame-fill');
const furnaceArrowFill = document.getElementById('furnace-arrow-fill');

// 방어구 칸·제작 격자는 상자처럼 "보관함" 으로 다룬다: 옮기기 규칙(canPlaceAt)만 다르다
const ARMOR_CONTAINER = { kind: 'armor' };
const CRAFTING_CONTAINER = { kind: 'crafting' };
// 지금 연 상자·화로 칸 표시. 실제 규칙은 openContainer 로 확인한다
const OPEN_CONTAINER = { kind: 'open-container' };

// 집어 든 칸: { slots, index, container } (container 는 인벤토리 칸이면 null). 없으면 null
let heldSlot = null;
let hasTable = false;      // 이번에 연 화면에서 제작대 레시피(3×3 격자)를 쓸 수 있는가
let openContainer = null;  // 지금 연 상자·화로 (containers.js 의 내용물). 없으면 null
let matchingRecipes = [];  // 지금 격자와 맞는 제작법들
let preferredRecipe = null; // 재료가 같은 제작법이 여럿일 때 고른 것 (제작법 책·바꾸기 버튼)

// ===== 칸 만들기 =====
/**
 * 칸 요소에 좌클릭(통째로 옮기기)·우클릭(1개 옮기기)을 연결한다.
 * NOTE: 우클릭 메뉴는 main.js 가 문서 전체에서 막아 둔다
 */
function bindSlotClicks(slot, getSlots, index, container) {
  slot.addEventListener('click', () => handleSlotClick(getSlots(), index, container));
  slot.addEventListener('contextmenu', () => handleSlotRightClick(getSlots(), index, container));
}

/**
 * 인벤토리 36칸 요소를 만든다. 화면 배치는 가방(9~35) 위, 핫바(0~8) 아래로 장르 관례를 따른다.
 */
function createInventorySlots() {
  const slots = [];
  for (let index = 0; index < CONFIG.INVENTORY_SIZE; index++) {
    const isHotbar = index < CONFIG.HOTBAR_SLOT_COUNT;
    const slot = createSlotElement(isHotbar ? String(index + 1) : '');
    bindSlotClicks(slot, () => state.inventory, index, null);
    (isHotbar ? hotbarGrid : backpackGrid).appendChild(slot);
    slots[index] = slot;
  }
  return slots;
}

/** 보관함 칸 요소. 어느 보관함을 열었는지는 누를 때 openContainer 로 정한다. */
function createContainerSlot(parent, index) {
  const slot = createSlotElement('');
  bindSlotClicks(slot, () => openContainer.slots, index, OPEN_CONTAINER);
  parent.appendChild(slot);
  return slot;
}

/** 방어구 4칸 요소. 빈 칸에는 부위 이름을 작게 보여 어디에 무엇을 입는지 알게 한다. */
function createArmorSlots() {
  const slots = [];
  for (const piece of Object.values(ARMOR_PIECES)) {
    const slot = createSlotElement(piece.name);
    bindSlotClicks(slot, () => state.armor, piece.slotIndex, ARMOR_CONTAINER);
    armorGrid.appendChild(slot);
    slots[piece.slotIndex] = slot;
  }
  return slots;
}

/** 제작 격자 9칸 요소. 2×2 일 때는 앞 4칸만 보인다. */
function createCraftingSlots() {
  return Array.from({ length: CONFIG.CRAFTING_GRID_MAX_CELLS }, (_, index) => {
    const slot = createSlotElement('');
    bindSlotClicks(slot, () => state.craftingGrid, index, CRAFTING_CONTAINER);
    craftingGridElement.appendChild(slot);
    return slot;
  });
}

const inventorySlotElements = createInventorySlots();
const armorSlotElements = createArmorSlots();
const craftingSlotElements = createCraftingSlots();
const outputSlotElement = createSlotElement('');
craftingOutput.appendChild(outputSlotElement);
const chestSlotElements = Array.from({ length: CONFIG.CHEST_SLOT_COUNT }, (_, index) => createContainerSlot(chestGrid, index));
const furnaceSlotElements = [];
furnaceSlotElements[FURNACE_SLOT.INPUT] = createContainerSlot(document.getElementById('furnace-input-slot'), FURNACE_SLOT.INPUT);
furnaceSlotElements[FURNACE_SLOT.FUEL] = createContainerSlot(document.getElementById('furnace-fuel-slot'), FURNACE_SLOT.FUEL);
furnaceSlotElements[FURNACE_SLOT.OUTPUT] = createContainerSlot(document.getElementById('furnace-output-slot'), FURNACE_SLOT.OUTPUT);

outputSlotElement.addEventListener('click', handleOutputClick);
craftingCycleButton.addEventListener('click', cycleMatchingRecipe);

// ===== 칸 옮기기 =====
/** 이 칸에 이 아이템을 둘 수 있는가. 인벤토리·제작 격자는 무엇이든, 방어구 칸은 맞는 부위만, 보관함 칸은 그 규칙대로. */
function canPlaceAt(container, index, item) {
  if (!item || !container || container === CRAFTING_CONTAINER) return true;
  if (container === ARMOR_CONTAINER) return canWearAt(index, item.itemType);
  return canPutInContainerSlot(openContainer, index, item.itemType);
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

/**
 * 우클릭: 집은 칸에서 1개만 옮긴다 (빈칸이거나 같은 종류가 덜 찬 칸). 집은 칸은 계속 들고 있어
 * 제작 격자 여러 칸에 하나씩 놓기 쉽다. 집은 칸이 비면 놓는다.
 */
function handleSlotRightClick(slots, index, container) {
  if (heldSlot === null) return;
  const heldItem = heldSlot.slots[heldSlot.index];
  const targetItem = slots[index];
  const isSameSlot = heldSlot.slots === slots && heldSlot.index === index;
  const canStack = targetItem && targetItem.itemType === heldItem.itemType && targetItem.count < getMaxStack(targetItem.itemType);
  if (isSameSlot || !canPlaceAt(container, index, heldItem) || (targetItem && !canStack)) return;
  if (targetItem) targetItem.count += 1;
  else slots[index] = { ...heldItem, count: 1 };
  heldItem.count -= 1;
  if (heldItem.count === 0) {
    heldSlot.slots[heldSlot.index] = null;
    heldSlot = null;
  }
  renderInventoryScreen();
}

function isHeld(slots, index) {
  return heldSlot !== null && heldSlot.slots === slots && heldSlot.index === index;
}

// ===== 제작 격자 =====
/** 지금 격자와 맞는 제작법 중 보여 줄 것. 고른 것이 맞으면 그것, 아니면 첫 번째. */
function getShownRecipe() {
  if (matchingRecipes.includes(preferredRecipe)) return preferredRecipe;
  return matchingRecipes[0] ?? null;
}

function handleOutputClick() {
  const recipe = getShownRecipe();
  if (!recipe) return;
  // 격자 칸을 집고 있었다면 개수가 바뀌므로 놓는다
  heldSlot = null;
  if (!craftFromGrid(recipe, state.craftingGrid, hasTable)) return;
  playSound('craft');
  renderInventoryScreen();
}

/** 재료가 같은 제작법(곡괭이·도끼 등) 사이를 돌아가며 고른다. */
function cycleMatchingRecipe() {
  const currentIndex = matchingRecipes.indexOf(getShownRecipe());
  preferredRecipe = matchingRecipes[(currentIndex + 1) % matchingRecipes.length] ?? null;
  renderCraftingGrid();
}

function renderCraftingGrid() {
  const gridSize = getCraftingGridSize(hasTable);
  craftingGridElement.style.setProperty('--grid-columns', gridSize);
  craftingSlotElements.forEach((element, index) => {
    element.classList.toggle('is-hidden', index >= gridSize * gridSize);
  });
  renderSlotElements(craftingSlotElements, state.craftingGrid);

  matchingRecipes = findGridRecipes(state.craftingGrid, hasTable);
  const recipe = getShownRecipe();
  fillSlotElement(outputSlotElement, recipe ? { itemType: recipe.result, count: recipe.count } : null);
  outputSlotElement.classList.toggle('is-ready', Boolean(recipe));
  craftingCycleButton.classList.toggle('is-hidden', matchingRecipes.length < 2);
  craftingCycleButton.textContent = `${matchingRecipes.indexOf(recipe) + 1}/${matchingRecipes.length} 바꾸기`;
}

// ===== 제작법 책 =====
function formatIngredients(ingredients) {
  return Object.entries(ingredients)
    .map(([itemType, count]) => `${getItemName(itemType)} ${count}`)
    .join(' + ');
}

/**
 * 제작법 한 줄. 누르면 재료를 격자에 올린다. 못 만들면 흐리게 하고 이유를 보여 준다.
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
    heldSlot = null;
    if (!fillGridWithRecipe(recipe, state.craftingGrid, hasTable)) return;
    preferredRecipe = recipe;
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
  renderSlotElements(armorSlotElements, state.armor);
  if (openContainer) {
    renderContainer();
  } else {
    renderCraftingGrid();
    renderRecipes();
  }
  renderHotbar();
  updateArmorDisplay();
}

/**
 * 화로를 열어 둔 동안 매 프레임 칸과 막대를 갱신한다 (화로는 화면을 보는 중에도 굽는다).
 * PERF: 제작법 책은 다시 만들지 않는다
 */
export function updateOpenContainerView() {
  if (!state.isInventoryOpen || !openContainer || openContainer.kind !== 'furnace') return;
  renderContainer();
}

// ===== 열기·닫기 =====
function showUpperSection(container, title) {
  craftingSection.classList.toggle('is-hidden', Boolean(container));
  recipeBook.classList.toggle('is-hidden', Boolean(container));
  containerSection.classList.toggle('is-hidden', !container);
  if (!container) return;
  containerTitle.textContent = title;
  chestGrid.classList.toggle('is-hidden', container.kind !== 'chest');
  furnacePanel.classList.toggle('is-hidden', container.kind !== 'furnace');
}

/**
 * 화면을 연다. 제작대를 우클릭했거나 근처에 제작대가 있으면 3×3 격자와 제작대 제작법을 쓸 수 있다.
 * container 를 주면 제작 격자 대신 그 상자·화로의 칸을 보여 준다.
 * NOTE: 마우스로 칸을 누르려면 포인터 잠금을 풀어야 한다. 이때 일시정지 메뉴가 뜨지 않도록
 *       isInventoryOpen 을 먼저 켠다 (main.js 의 unlock 처리에서 확인).
 * @param {{isFromTable?: boolean, container?: object|null, containerName?: string}} options
 */
export function openInventoryScreen({ isFromTable = false, container = null, containerName = '' } = {}) {
  hasTable = isFromTable || isNearCraftingTable();
  openContainer = container;
  heldSlot = null;
  preferredRecipe = null;
  // 당기던 활은 쏘지 않고 놓는다. 포인터 잠금 해제 이벤트에만 맡기면 잠기지 않은 상태에서 연 경우를 놓친다
  cancelBowCharge();
  state.isInventoryOpen = true;
  inventoryTitle.textContent = hasTable && !container ? '제작대' : '인벤토리';
  showUpperSection(container, containerName);
  inventoryScreen.classList.remove('is-hidden');
  renderInventoryScreen();
  controls.unlock();
}

/** 창을 닫는다. 제작 격자에 남은 재료는 인벤토리로 돌려보낸다 (자리가 없으면 발밑에 떨어진다). */
export function closeInventoryScreen() {
  returnGridToInventory(state.craftingGrid);
  renderHotbar();
  state.isInventoryOpen = false;
  heldSlot = null;
  openContainer = null;
  inventoryScreen.classList.add('is-hidden');
}
