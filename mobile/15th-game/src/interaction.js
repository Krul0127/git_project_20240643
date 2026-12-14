/**
 * interaction.js
 * 역할: 조준(블록·좀비 중 가까운 것), 조준 블록 테두리, 좌클릭 유지 채굴(금 가는 효과),
 *       도구 속도·등급·내구도, 부순 블록은 떨어진 아이템으로, 좀비 공격, 우클릭 설치·제작대 열기.
 */
import * as THREE from 'three';
import { CONFIG, BLOCK_TYPES, MOUSE_BUTTON } from './config.js';
import { state } from './state.js';
import { scene, camera } from './scene.js';
import { getBlockType, getBlockKey, setBlock, raycastBlocks } from './world.js';
import { getZombieMeshes, hitZombie, spawnParticles } from './entity.js';
import { isOverlappingPlayer, isSneaking } from './player.js';
import { getSelectedBlockType, getSelectedItemType, useSelectedItem, wearSelectedTool } from './inventory.js';
import { getToolInfo } from './items.js';
import { spawnDrop } from './drops.js';
import { openInventoryScreen } from './inventory-screen.js';
import { swingHand, isHandSwinging } from './hand.js';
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
 * 조준 대상. 좀비면 { zombie }, 블록이면 { block, placeAt }, 없으면 null.
 * 좀비 검사는 블록까지의 거리 안에서만 해 벽 뒤 좀비를 때리지 않게 한다.
 */
function findAimTarget() {
  camera.getWorldDirection(aimDirection);
  const blockHit = raycastBlocks(camera.position, aimDirection, CONFIG.REACH_DISTANCE);

  raycaster.set(camera.position, aimDirection);
  raycaster.far = blockHit ? blockHit.distance : CONFIG.REACH_DISTANCE;
  const zombieHits = raycaster.intersectObjects(getZombieMeshes(), true);
  if (zombieHits.length > 0) return { zombie: zombieHits[0].object.userData.zombie };

  if (!blockHit) return null;
  const { block, normal } = blockHit;
  const placeAt = { x: block.x + normal.x, y: block.y + normal.y, z: block.z + normal.z };
  return { block, placeAt };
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
  const dropType = canHarvest(blockType) ? BLOCK_TYPES[blockType].drop : null;
  setBlock(position, null);
  spawnParticles(position, BLOCK_TYPES[blockType].color);
  playSound('break');
  if (dropType) spawnDrop({ itemType: dropType, count: 1 }, position);
  useTool();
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
function placeBlock(position) {
  const blockType = getSelectedBlockType();
  if (!blockType) return;
  if (position.y > CONFIG.MAX_BUILD_HEIGHT) return;
  // 빈칸과 물칸에만 놓을 수 있다 (물은 블록으로 대체된다)
  const existingType = getBlockType(position.x, position.y, position.z);
  if (existingType !== null && existingType !== 'water') return;
  if (isOverlappingPlayer(position)) return;
  setBlock(position, blockType);
  useSelectedItem();
  renderHotbar();
  swingHand();
  playSound('place');
}

function attackZombie(zombie) {
  if (state.attackCooldownSec > 0) return;
  state.attackCooldownSec = CONFIG.ATTACK_COOLDOWN_SECONDS;
  swingHand();
  const tool = getToolInfo(getSelectedItemType());
  hitZombie(zombie, tool ? tool.attackDamage : CONFIG.HAND_ATTACK_DAMAGE);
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
 * 좌클릭: 좀비면 공격, 아니면 누르고 있는 동안 채굴. 우클릭: 블록 설치.
 */
export function handleMouseDown(event) {
  // 메뉴를 누른 클릭이 게임 조작으로 이어지지 않게 한다
  if (!state.isPlaying || state.isGameOver) return;
  const target = findAimTarget();

  if (event.button === MOUSE_BUTTON.LEFT) {
    state.isLeftMouseDown = true;
    if (target && target.zombie) attackZombie(target.zombie);
    else swingHand();
  }
  if (event.button === MOUSE_BUTTON.RIGHT && target && target.block) {
    const { block } = target;
    // 웅크리고 있으면 제작대 옆에도 블록을 놓을 수 있게 한다 (장르 관례)
    const isTable = getBlockType(block.x, block.y, block.z) === 'crafting_table';
    if (isTable && !isSneaking()) {
      state.isLeftMouseDown = false;
      openInventoryScreen({ isFromTable: true });
      return;
    }
    placeBlock(target.placeAt);
  }
}

export function handleMouseUp(event) {
  if (event.button === MOUSE_BUTTON.LEFT) state.isLeftMouseDown = false;
}
