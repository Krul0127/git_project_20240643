/**
 * drops.js
 * 역할: 바닥에 떨어진 아이템 — 튀어나오기, 중력, 빙글빙글·둥실, 가까이 가면 줍기, 오래되면 사라짐.
 * 떨어진 아이템은 저장하지 않는다 (새로고침하면 사라진다).
 */
import * as THREE from 'three';
import { CONFIG, BLOCK_TYPES } from './config.js';
import { state } from './state.js';
import { scene } from './scene.js';
import { getBlockMaterials, isChunkLoadedAt } from './world.js';
import { moveBody } from './physics.js';
import { addItem, hasRoomFor } from './inventory.js';
import { isCubeBlockItem, getItemIconMaterial } from './items.js';
import { playSound } from './sound.js';
import { renderHotbar } from './ui.js';

const BOB_HEIGHT = 0.08;
const POP_SPEED = 2.5;
// PERF: 모양은 모든 떨어진 아이템이 공유한다. 재질도 블록·아이콘 공유 재질을 쓰므로
//       아이템이 사라질 때 dispose 할 GPU 자원이 따로 없다
const dropCubeGeometry = new THREE.BoxGeometry(CONFIG.DROP_SIZE, CONFIG.DROP_SIZE, CONFIG.DROP_SIZE);
const dropIconGeometry = new THREE.PlaneGeometry(CONFIG.DROP_SIZE * 1.6, CONFIG.DROP_SIZE * 1.6);
const pickupCenter = new THREE.Vector3();

function createDropMesh(itemType) {
  if (isCubeBlockItem(itemType)) return new THREE.Mesh(dropCubeGeometry, getBlockMaterials(itemType));
  return new THREE.Mesh(dropIconGeometry, getItemIconMaterial(itemType));
}

/**
 * 아이템을 position 에 떨어뜨린다. 살짝 위·옆으로 튀어 오른다.
 * @param {{itemType:string, count:number, durability?:number}} item
 */
export function spawnDrop(item, position) {
  const mesh = createDropMesh(item.itemType);
  scene.add(mesh);
  state.drops.push({
    item: { ...item },
    mesh,
    position: new THREE.Vector3(position.x, position.y, position.z),
    velocity: new THREE.Vector3((Math.random() - 0.5) * POP_SPEED, POP_SPEED, (Math.random() - 0.5) * POP_SPEED),
    isOnGround: false,
    isInWater: false,
    width: CONFIG.DROP_SIZE,
    height: CONFIG.DROP_SIZE,
    ageSeconds: 0,
  });
}

/** min ~ max 사이 정수 하나 (양 끝 포함). */
export function getRandomCount(minCount, maxCount) {
  return minCount + Math.floor(Math.random() * (maxCount - minCount + 1));
}

/**
 * 블록이 부서질 때 나오는 것을 떨어뜨린다: 기본 drop(확률로 replaceDrop 으로 바뀜), 확률로 나오는 덤(bonusDrop),
 * 함께 나오는 덤(extraDrop).
 * @param {{isHarvested?: boolean}} options - false 면 기본 drop 을 주지 않는다 (맞는 곡괭이 없이 돌을 캔 경우)
 */
export function spawnBlockDrops(blockType, position, { isHarvested = true } = {}) {
  const { drop, bonusDrop, extraDrop, replaceDrop } = BLOCK_TYPES[blockType];
  const isReplaced = replaceDrop && Math.random() < replaceDrop.chance;
  const dropType = isReplaced ? replaceDrop.itemType : drop;
  if (dropType && isHarvested) spawnDrop({ itemType: dropType, count: 1 }, position);
  if (bonusDrop && Math.random() < bonusDrop.chance) spawnDrop({ itemType: bonusDrop.itemType, count: 1 }, position);
  if (extraDrop) {
    const count = getRandomCount(extraDrop.minCount, extraDrop.maxCount);
    if (count > 0) spawnDrop({ itemType: extraDrop.itemType, count }, position);
  }
}

function removeDrop(index) {
  scene.remove(state.drops[index].mesh);
  state.drops.splice(index, 1);
}

/**
 * 인벤토리를 모두 position 에 쏟고 비운다 (죽었을 때). 부활한 뒤 돌아와 주울 수 있다.
 */
export function dropAllInventory(position) {
  // 입은 방어구·제작 격자에 올려 둔 재료도 함께 떨어진다 (부활해 주우러 오면 다시 쓴다)
  for (const slots of [state.inventory, state.armor, state.craftingGrid]) {
    slots.forEach((item, index) => {
      if (!item) return;
      spawnDrop(item, position);
      slots[index] = null;
    });
  }
  renderHotbar();
}

export function clearDrops() {
  for (let i = state.drops.length - 1; i >= 0; i--) removeDrop(i);
}

/**
 * 플레이어 몸 가운데와 가까우면 줍는다. 도구는 내구도를 그대로 유지한다.
 * @returns {boolean} 주웠으면 true
 */
function tryPickUp(drop) {
  if (drop.ageSeconds < CONFIG.DROP_PICKUP_DELAY_SECONDS) return false;
  const { position, height } = state.player;
  pickupCenter.set(position.x, position.y + height / 2, position.z);
  if (pickupCenter.distanceTo(drop.position) > CONFIG.DROP_PICKUP_DISTANCE) return false;
  if (!hasRoomFor(drop.item.itemType)) return false;

  if (drop.item.durability !== undefined) {
    // 도구는 한 칸에 하나이고 닳은 정도를 지켜야 하므로 빈칸에 그대로 넣는다
    const emptyIndex = state.inventory.indexOf(null);
    if (emptyIndex === -1) return false;
    state.inventory[emptyIndex] = { ...drop.item };
  } else {
    const leftover = addItem(drop.item.itemType, drop.item.count);
    drop.item.count = leftover;
    if (leftover > 0) return false;
  }
  playSound('pickup');
  renderHotbar();
  return true;
}

export function updateDrops(dt) {
  const timeSec = performance.now() / 1000;
  for (let i = state.drops.length - 1; i >= 0; i--) {
    const drop = state.drops[i];
    drop.ageSeconds += dt;
    if (drop.ageSeconds > CONFIG.DROP_LIFETIME_SECONDS || tryPickUp(drop)) {
      removeDrop(i);
      continue;
    }
    // 청크가 지워진 곳(멀리 떠나 온 곳)에서는 땅이 없어 끝없이 떨어지므로 멈춰 둔다
    if (!isChunkLoadedAt(drop.position)) continue;
    moveBody(drop, dt);
    // 땅에 닿으면 미끄러지지 않게 수평 속도를 없앤다
    if (drop.isOnGround) drop.velocity.x = drop.velocity.z = 0;
    // 아이템마다 위상을 달리해 한꺼번에 똑같이 출렁이지 않게 한다
    const bob = Math.sin(timeSec * 2 + i) * BOB_HEIGHT;
    drop.mesh.position.set(drop.position.x, drop.position.y + CONFIG.DROP_SIZE / 2 + BOB_HEIGHT + bob, drop.position.z);
    drop.mesh.rotation.y += CONFIG.DROP_SPIN_PER_SECOND * dt;
  }
}
