/**
 * interaction.js
 * 역할: 조준(블록·생물 중 가까운 것), 조준 블록 테두리, 좌클릭 유지 채굴(금 가는 효과),
 *       도구 속도·등급·내구도, 부순 블록은 떨어진 아이템으로, 좀비·돌진꾼·양 공격,
 *       우클릭: 제작대·상자·화로 열기, 침대 쓰기, 활 당기기(떼면 발사), 음식 먹기, 블록 설치.
 */
import * as THREE from 'three';
import { CONFIG, BLOCK_TYPES, MOUSE_BUTTON } from './config.js';
import { state } from './state.js';
import { scene, camera } from './scene.js';
import { getBlockType, getBlockKey, setBlock, raycastBlocks, isSolidBlock } from './world.js';
import { getZombieMeshes, hitZombie, spawnParticles } from './entity.js';
import { getAnimalMeshes, hitAnimal, shearSheep } from './animals.js';
import { getChargerMeshes, hitCharger } from './charger.js';
import { isOverlappingPlayer, isSneaking } from './player.js';
import { getSelectedBlockType, getSelectedItemType, useSelectedItem, wearSelectedTool } from './inventory.js';
import { isFarmlandType } from './farming.js';
import { getToolInfo } from './items.js';
import { spawnDrop, spawnBlockDrops } from './drops.js';
import { openInventoryScreen } from './inventory-screen.js';
import { getContainerKind, getOrCreateContainer, removeContainer, prepareNaturalChest } from './containers.js';
import { isFluidType } from './chunk-data.js';
import { eatSelectedFood, isFoodItem, useBed } from './survival.js';
import { swingHand, isHandSwinging } from './hand.js';
import { isHoldingBow, startBowCharge, releaseBow } from './bow.js';
import { playSound } from './sound.js';
import { renderHotbar } from './ui.js';

const raycaster = new THREE.Raycaster();
const aimDirection = new THREE.Vector3();

// ===== 조준 테두리 =====
// 블록보다 아주 살짝 크게 해야 블록 면과 겹쳐 깜빡이지 않는다
const OUTLINE_SIZE = 1.004;
const outline = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(OUTLINE_SIZE, OUTLINE_SIZE, OUTLINE_SIZE)),
  new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 })
);
outline.visible = false;
scene.add(outline);

// ===== 금 가는 효과 =====
/**
 * 단계별 금 그림을 만든다. 앞 단계 그림 위에 금을 더 그어 점점 갈라지게 한다.
 * 이미지 파일 대신 코드로 그려 외부 자료가 필요 없다.
 */
function createCrackTextures() {
  const size = 16;
  const textures = [];
  let previousCanvas = null;
  for (let stage = 0; stage < CONFIG.CRACK_STAGE_COUNT; stage++) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (previousCanvas) context.drawImage(previousCanvas, 0, 0);
    context.fillStyle = 'rgba(0, 0, 0, 0.75)';
    drawCrackLine(context, size);
    previousCanvas = canvas;

    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    textures.push(texture);
  }
  return textures;
}

/** 가운데 근처에서 시작해 무작위로 꺾이며 뻗는 금 한 줄. */
function drawCrackLine(context, size) {
  const stepCount = 10;
  let x = size / 2 + Math.floor(Math.random() * 5) - 2;
  let y = size / 2 + Math.floor(Math.random() * 5) - 2;
  const directionX = Math.random() < 0.5 ? -1 : 1;
  const directionY = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i < stepCount; i++) {
    context.fillRect(x, y, 1, 1);
    if (Math.random() < 0.6) x += directionX;
    if (Math.random() < 0.6) y += directionY;
  }
}

const crackTextures = createCrackTextures();
const crackMaterial = new THREE.MeshBasicMaterial({
  map: crackTextures[0],
  transparent: true,
  depthWrite: false,
  // 블록 면과 같은 위치에 그려도 금이 앞에 보이도록 깊이를 살짝 당긴다
  polygonOffset: true,
  polygonOffsetFactor: -1,
});
const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(OUTLINE_SIZE, OUTLINE_SIZE, OUTLINE_SIZE), crackMaterial);
crackMesh.visible = false;
scene.add(crackMesh);

// ===== 조준 =====
/**
 * 조준 대상. 좀비면 { zombie }, 돌진꾼이면 { charger }, 양이면 { animal }, 블록이면 { block, placeAt }, 없으면 null.
 * 생물 검사는 블록까지의 거리 안에서만 해 벽 뒤 생물을 때리지 않게 한다 (잡초·작물은 생물을 가리지 않는다).
 */
function findAimTarget() {
  camera.getWorldDirection(aimDirection);
  const blockHit = raycastBlocks(camera.position, aimDirection, CONFIG.REACH_DISTANCE);

  // 생물은 잡초·작물 너머까지 찾는다 (풀숲 뒤 양·좀비를 칠 수 있게). 단단한 블록 뒤는 찾지 않는다
  const sightBlockHit = raycastBlocks(camera.position, aimDirection, CONFIG.REACH_DISTANCE, { skipsPlants: true });
  raycaster.set(camera.position, aimDirection);
  raycaster.far = sightBlockHit ? sightBlockHit.distance : CONFIG.REACH_DISTANCE;
  const creatureTarget = findNearestCreature();
  if (creatureTarget) return creatureTarget;

  if (!blockHit) return null;
  const { block, normal } = blockHit;
  const placeAt = { x: block.x + normal.x, y: block.y + normal.y, z: block.z + normal.z };
  return { block, placeAt };
}

/**
 * 좀비·돌진꾼·양 중 조준선에 먼저 닿는(가장 가까운) 생물. raycaster 를 미리 맞춰 두고 부른다.
 * NOTE: 목록마다 따로 검사해 거리를 비교한다. 좀비를 먼저 확인하면 좀비 앞의 양을 때려도 뒤의 좀비가 맞는다
 */
// PERF: 레이캐스트 결과 배열을 매 프레임 새로 만들지 않고 비워서 다시 쓴다
const zombieIntersections = [];
const animalIntersections = [];
const chargerIntersections = [];

/** 두 레이캐스트 결과 중 가까운 쪽 (없으면 undefined). 거리가 같으면 앞의 것. */
function pickNearerHit(firstHit, secondHit) {
  if (!secondHit) return firstHit;
  if (!firstHit) return secondHit;
  return firstHit.distance <= secondHit.distance ? firstHit : secondHit;
}

function findNearestCreature() {
  zombieIntersections.length = 0;
  animalIntersections.length = 0;
  chargerIntersections.length = 0;
  const zombieHit = raycaster.intersectObjects(getZombieMeshes(), true, zombieIntersections)[0];
  const animalHit = raycaster.intersectObjects(getAnimalMeshes(), true, animalIntersections)[0];
  const chargerHit = raycaster.intersectObjects(getChargerMeshes(), true, chargerIntersections)[0];
  const nearestHit = pickNearerHit(pickNearerHit(zombieHit, chargerHit), animalHit);
  if (!nearestHit) return null;
  const { zombie, charger, animal } = nearestHit.object.userData;
  if (zombie) return { zombie };
  if (charger) return { charger };
  return { animal };
}

function updateOutline(target) {
  outline.visible = Boolean(target && target.block);
  if (outline.visible) outline.position.set(target.block.x, target.block.y, target.block.z);
}

// ===== 채굴 =====
function resetMining() {
  state.mining.blockKey = null;
  state.mining.progress = 0;
  crackMesh.visible = false;
}

/** 들고 있는 도구가 이 블록에 맞는 종류면 도구 정보, 아니면 null. */
function getMatchingTool(blockType) {
  const tool = getToolInfo(getSelectedItemType());
  return tool && tool.kind === BLOCK_TYPES[blockType].toolKind ? tool : null;
}

/** 이 블록을 캤을 때 아이템이 나오는가. 돌 같은 블록은 곡괭이가 있어야 한다. */
function canHarvest(blockType) {
  const { requiredTier } = BLOCK_TYPES[blockType];
  if (!requiredTier) return true;
  const tool = getMatchingTool(blockType);
  return Boolean(tool && tool.tier >= requiredTier);
}

/** 초당 채굴 진행도(1 이 되면 부서짐). 맞는 도구는 speed 배 빠르다. */
function getMiningRatePerSec(blockType) {
  const tool = getMatchingTool(blockType);
  const speed = tool ? tool.speed : 1;
  return speed / BLOCK_TYPES[blockType].hardnessSec;
}

/**
 * 블록을 부수고 아이템을 블록 자리에 떨어뜨린다. 도구로 캤으면 내구도가 닳는다.
 */
function breakBlock(position) {
  const blockType = getBlockType(position.x, position.y, position.z);
  if (blockType === null) return;
  removeBlockWithDrop(position, blockType);
  playSound('break');
  useTool();
  // 받침이 사라진 횃불은 함께 떨어진다
  const abovePosition = { x: position.x, y: position.y + 1, z: position.z };
  const aboveType = getBlockType(abovePosition.x, abovePosition.y, abovePosition.z);
  if (aboveType && BLOCK_TYPES[aboveType].shape === 'torch') removeBlockWithDrop(abovePosition, aboveType);
}

/**
 * 블록을 없애고 나올 것을 떨어뜨린다: 블록 아이템, 덤(사과·씨앗), 상자·화로 내용물.
 * 위에 있던 풀·작물은 farming.js 가 받침이 사라진 것을 보고 떨어뜨린다
 */
function removeBlockWithDrop(position, blockType) {
  const blockKey = getBlockKey(position.x, position.y, position.z);
  // 열지 않은 돌방 상자를 바로 부숴도 전리품이 쏟아지도록, 블록을 지우기 전에 먼저 채운다
  prepareNaturalChest(blockKey, blockType);
  setBlock(position, null);
  spawnParticles(position, BLOCK_TYPES[blockType].color);
  spawnBlockDrops(blockType, position, { isHarvested: canHarvest(blockType) });
  // 보관함을 부수면 안의 물건이 쏟아진다 (도구로 캐지 못해도 내용물은 잃지 않게)
  for (const item of removeContainer(blockKey)) spawnDrop(item, position);
}

/** 도구를 한 번 쓴다. 부서지면 소리를 낸다. */
function useTool() {
  if (wearSelectedTool()) playSound('toolBreak');
  renderHotbar();
}

function showCrack(block) {
  const stage = Math.min(CONFIG.CRACK_STAGE_COUNT - 1, Math.floor(state.mining.progress * CONFIG.CRACK_STAGE_COUNT));
  crackMaterial.map = crackTextures[stage];
  crackMesh.position.set(block.x, block.y, block.z);
  crackMesh.visible = true;
}

/**
 * 좌클릭을 누르고 있는 동안 조준한 블록을 단단함만큼 시간을 들여 캔다.
 * 다른 블록으로 조준을 옮기면 처음부터 다시 캔다.
 */
function updateMining(target, dt) {
  const block = target && target.block;
  const canMine = state.isLeftMouseDown && block && block.y > CONFIG.UNBREAKABLE_Y;
  if (!canMine) {
    resetMining();
    return;
  }
  const blockKey = getBlockKey(block.x, block.y, block.z);
  if (state.mining.blockKey !== blockKey) {
    state.mining.blockKey = blockKey;
    state.mining.progress = 0;
  }
  const blockType = getBlockType(block.x, block.y, block.z);
  state.mining.progress += dt * getMiningRatePerSec(blockType);
  if (!isHandSwinging()) {
    swingHand();
    playSound('mineHit');
  }
  if (state.mining.progress >= 1) {
    breakBlock(block);
    resetMining();
    return;
  }
  showCrack(block);
}

// ===== 설치·공격 =====
/** 블록을 놓으면 그냥 덮어쓰는 풀 (작물은 덮어쓰지 않는다: 키우던 밀이 실수로 사라지지 않게). */
function isReplaceablePlant(blockType) {
  return blockType === 'tall_grass';
}

function placeBlock(position) {
  const blockType = getSelectedBlockType();
  if (!blockType) return;
  if (position.y > CONFIG.MAX_BUILD_HEIGHT) return;
  // 빈칸·물칸·잡초 칸에만 놓을 수 있다 (물·잡초는 블록으로 대체된다)
  const existingType = getBlockType(position.x, position.y, position.z);
  if (existingType !== null && !isFluidType(existingType) && !isReplaceablePlant(existingType)) return;
  // 횃불은 단단한 블록 위에만 선다
  const isTorch = BLOCK_TYPES[blockType].shape === 'torch';
  if (isTorch && !isSolidBlock(position.x, position.y - 1, position.z)) return;
  if (!BLOCK_TYPES[blockType].isPassable && isOverlappingPlayer(position)) return;
  setBlock(position, blockType);
  useSelectedItem();
  renderHotbar();
  swingHand();
  playSound('place');
}

/** 좀비·돌진꾼·양 공통 공격. 쿨다운 중이면 무시하고, 도구를 쓰면 내구도가 닳는다. */
function attackCreature(target) {
  if (state.attackCooldownSec > 0) return;
  state.attackCooldownSec = CONFIG.ATTACK_COOLDOWN_SECONDS;
  swingHand();
  const tool = getToolInfo(getSelectedItemType());
  const damage = tool ? tool.attackDamage : CONFIG.HAND_ATTACK_DAMAGE;
  if (target.zombie) hitZombie(target.zombie, damage);
  else if (target.charger) hitCharger(target.charger, damage);
  else hitAnimal(target.animal, damage);
  if (tool) useTool();
}

/**
 * 매 프레임: 조준 갱신 → 테두리 → 채굴 진행.
 */
export function updateInteraction(dt) {
  state.attackCooldownSec = Math.max(0, state.attackCooldownSec - dt);
  const target = findAimTarget();
  updateOutline(target);
  updateMining(target, dt);
}

/** 게임 밖(일시정지·게임 오버)에서는 테두리·금을 숨긴다. */
export function hideInteractionMarkers() {
  outline.visible = false;
  resetMining();
}

/**
 * 좌클릭: 좀비·양이면 공격, 아니면 누르고 있는 동안 채굴. 우클릭: 블록 설치.
 */
export function handleMouseDown(event) {
  // 메뉴를 누른 클릭이 게임 조작으로 이어지지 않게 한다
  if (!state.isPlaying || state.isGameOver) return;
  const target = findAimTarget();

  if (event.button === MOUSE_BUTTON.LEFT) {
    state.isLeftMouseDown = true;
    if (target && (target.zombie || target.charger || target.animal)) attackCreature(target);
    else swingHand();
  }
  if (event.button === MOUSE_BUTTON.RIGHT) handleRightClick(target);
}

/**
 * 쓸 수 있는 블록(제작대·상자·화로·침대)을 우클릭했으면 쓰고 true.
 * 웅크리고 있으면 쓰지 않는다: 그 옆에도 블록을 놓을 수 있게 (장르 관례)
 */
function useTargetBlock(block) {
  if (isSneaking()) return false;
  const blockType = getBlockType(block.x, block.y, block.z);
  const containerKind = getContainerKind(blockType);
  if (blockType === 'crafting_table') {
    state.isLeftMouseDown = false;
    openInventoryScreen({ isFromTable: true });
    return true;
  }
  if (containerKind) {
    state.isLeftMouseDown = false;
    const blockKey = getBlockKey(block.x, block.y, block.z);
    prepareNaturalChest(blockKey, blockType);
    const container = getOrCreateContainer(blockKey, containerKind);
    playSound('containerOpen');
    openInventoryScreen({ container, containerName: BLOCK_TYPES[blockType].name });
    return true;
  }
  if (blockType === 'bed') {
    useBed(block);
    return true;
  }
  return false;
}

// ===== 농사·털 깎기 (Part 22) =====
function isHoldingTool(kind) {
  const tool = getToolInfo(getSelectedItemType());
  return Boolean(tool && tool.kind === kind);
}

/**
 * 괭이로 잔디·흙을 경작지로 간다. 바로 위 칸이 비어 있을 때만 (잡초가 있으면 먼저 뽑아야 한다).
 * 갈면 괭이 내구도가 1 닳는다.
 */
function tillWithHoe(block) {
  const blockType = getBlockType(block.x, block.y, block.z);
  if (blockType !== 'grass' && blockType !== 'dirt') return;
  if (getBlockType(block.x, block.y + 1, block.z) !== null) return;
  setBlock(block, 'farmland');
  useTool();
  swingHand();
  playSound('till');
}

/** 경작지 위 빈칸에 씨앗을 하나 심는다. */
function plantSeeds(block) {
  if (!isFarmlandType(getBlockType(block.x, block.y, block.z))) return;
  const cropPosition = { x: block.x, y: block.y + 1, z: block.z };
  if (getBlockType(cropPosition.x, cropPosition.y, cropPosition.z) !== null) return;
  setBlock(cropPosition, 'wheat_0');
  useSelectedItem();
  renderHotbar();
  swingHand();
  playSound('place');
}

/** 가위로 양의 털을 깎는다. 깎았으면 가위 내구도가 1 닳는다. */
function shearTarget(sheep) {
  if (!shearSheep(sheep)) return;
  useTool();
  swingHand();
}

/**
 * 우클릭 순서: 블록 쓰기 → 손에 든 것의 특수 동작(가위·괭이·씨앗) → 음식 먹기 → 블록 설치.
 * 가위·괭이·씨앗을 들고 있으면 할 일이 없어도 설치로 넘어가지 않는다 (설치할 블록이 아니므로)
 */
function handleRightClick(target) {
  const block = target && target.block;
  if (block && useTargetBlock(block)) return;
  if (isHoldingBow()) {
    startBowCharge();
    return;
  }
  if (isHoldingTool('shears')) {
    if (target && target.animal) shearTarget(target.animal);
    return;
  }
  if (isHoldingTool('hoe')) {
    if (block) tillWithHoe(block);
    return;
  }
  if (getSelectedItemType() === 'wheat_seeds') {
    if (block) plantSeeds(block);
    return;
  }
  if (isFoodItem(getSelectedItemType())) {
    if (eatSelectedFood()) swingHand();
    return;
  }
  if (!block) return;
  // 잡초를 조준하고 놓으면 그 앞 칸이 아니라 잡초 자리에 놓는다 (잡초는 블록으로 대체된다)
  const blockType = getBlockType(block.x, block.y, block.z);
  placeBlock(isReplaceablePlant(blockType) ? block : target.placeAt);
}

export function handleMouseUp(event) {
  if (event.button === MOUSE_BUTTON.LEFT) state.isLeftMouseDown = false;
  if (event.button === MOUSE_BUTTON.RIGHT) releaseBow();
}
