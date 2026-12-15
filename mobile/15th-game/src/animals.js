/**
 * animals.js
 * 역할: 평화 동물 '양' — 낮에 잔디 위 생성, 배회·정지, 맞으면 도망, 처치하면 양털, 멀어지면 제거.
 *       가위로 털을 깎으면 죽이지 않고 양털을 얻고, SHEEP_WOOL_REGROW_SECONDS 뒤 털이 다시 자란다.
 *       턱·벽·낭떠러지·물 처리는 mob-movement.js 를 그대로 쓴다.
 * NOTE: 양은 저장하지 않는다 (좀비처럼 플레이어 주변에서 다시 생긴다). 처치해도 점수는 오르지 않는다
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { scene, isNightTime } from './scene.js';
import { getGroundY, getBlockType, isChunkLoadedAt, worldToBlockCoord } from './world.js';
import { moveBody, updateLavaBurn } from './physics.js';
import { createMovementState, steerAroundObstacles, applyBuoyancy } from './mob-movement.js';
import { spawnParticles } from './entity.js';
import { spawnDrop, getRandomCount } from './drops.js';
import { playSound } from './sound.js';

// ===== 양 모양 =====
// 발이 원점, 얼굴이 +z. 동그란 털 몸통 위에 털 뭉치, 짙은 얼굴과 다리, 옆으로 뻗은 짧은 뿔, 털 꼬리.
// 모양(geometry)은 공유하고, 재질은 색별로 양마다 따로 만든다 (한 마리만 빨갛게 깜빡이게)
const WOOL_COLOR = 0xeae2c8;
const SHEEP_PARTS = [
  { size: [0.8, 0.55, 1.0], position: [0, 0.65, 0], color: WOOL_COLOR },            // 몸통
  { size: [0.6, 0.15, 0.7], position: [0, 0.99, -0.05], color: 0xf4eedc, isWoolTuft: true }, // 등 위 털 뭉치 (깎으면 숨김)
  { size: [0.16, 0.16, 0.12], position: [0, 0.78, -0.55], color: WOOL_COLOR },      // 꼬리
  { size: [0.38, 0.38, 0.36], position: [0, 0.85, 0.62], color: 0x6b5444 },         // 얼굴
  { size: [0.22, 0.08, 0.08], position: [0.27, 0.98, 0.58], color: 0xc9b48a },      // 오른쪽 뿔
  { size: [0.22, 0.08, 0.08], position: [-0.27, 0.98, 0.58], color: 0xc9b48a },     // 왼쪽 뿔
  ...[[0.22, 0.28], [-0.22, 0.28], [0.22, -0.28], [-0.22, -0.28]].map(([x, z]) => (
    { size: [0.18, 0.4, 0.18], position: [x, 0.2, z], color: 0x4a3a2e }              // 다리 4개
  )),
].map((part) => ({ ...part, geometry: new THREE.BoxGeometry(...part.size) }));
const HIT_FLASH_COLOR = 0xff0000;
// PERF: 처치·넉백 계산용 공용 벡터 (값을 바로 쓰고 보관하지 않는다)
const scratchVector = new THREE.Vector3();
const NO_FLASH_COLOR = 0x000000;

/** 각 부위 Mesh 의 userData.animal 로 조준할 때 어느 양인지 찾는다. */
function createSheepMesh(sheep) {
  const group = new THREE.Group();
  const materialByColor = new Map();
  for (const part of SHEEP_PARTS) {
    if (!materialByColor.has(part.color)) {
      materialByColor.set(part.color, new THREE.MeshLambertMaterial({ color: part.color }));
    }
    const partMesh = new THREE.Mesh(part.geometry, materialByColor.get(part.color));
    partMesh.position.set(...part.position);
    partMesh.userData.animal = sheep;
    group.add(partMesh);
    if (part.isWoolTuft) sheep.woolTuftMesh = partMesh;
  }
  sheep.materials = [...materialByColor.values()];
  // 몸통·꼬리가 같이 쓰는 털 색 재질. 양마다 따로라 깎인 양만 맨살 색으로 바꿀 수 있다
  sheep.woolMaterial = materialByColor.get(WOOL_COLOR);
  return group;
}

// ===== 생성·제거 =====
function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * 플레이어 주변에서 잔디 블록이 맨 위인 기둥을 찾는다. 못 찾으면 null.
 * NOTE: 물 위·모래·눈 위에는 생기지 않는다 (getGroundY 는 물 포함 가장 높은 블록)
 */
function findGrassSpawnPosition() {
  const { position } = state.player;
  for (let attempt = 0; attempt < CONFIG.SHEEP_SPAWN_TRIES; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = randomBetween(CONFIG.SHEEP_SPAWN_MIN_DISTANCE, CONFIG.SHEEP_SPAWN_MAX_DISTANCE);
    const x = worldToBlockCoord(position.x + Math.cos(angle) * distance);
    const z = worldToBlockCoord(position.z + Math.sin(angle) * distance);
    if (!isChunkLoadedAt({ x, z })) continue;
    const groundTopY = getGroundY(x, z);
    if (getBlockType(x, worldToBlockCoord(groundTopY - 0.5), z) === 'grass') return { x, y: groundTopY, z };
  }
  return null;
}

function spawnSheep(spawnPosition) {
  const sheep = {
    position: new THREE.Vector3(spawnPosition.x, spawnPosition.y, spawnPosition.z),
    velocity: new THREE.Vector3(),
    isOnGround: false,
    isInWater: false,
    isInLava: false,
    width: CONFIG.SHEEP_WIDTH,
    height: CONFIG.SHEEP_HEIGHT,
    health: CONFIG.SHEEP_MAX_HEALTH,
    knockbackTimerSec: 0,
    flashTimerSec: 0,
    fleeTimerSec: 0,
    behaviorTimerSec: 0,     // 지금 걷기·서 있기를 얼마나 더 할지
    wanderX: 0,              // 배회 방향 (0, 0 이면 서 있기)
    wanderZ: 0,
    hasWool: true,
    woolRegrowTimerSec: 0,   // 털이 다시 자라기까지 남은 시간
    materials: [],
    woolMaterial: null,
    woolTuftMesh: null,
    mesh: null,
    ...createMovementState(),
  };
  sheep.mesh = createSheepMesh(sheep);
  sheep.mesh.rotation.y = Math.random() * Math.PI * 2;
  sheep.mesh.position.copy(sheep.position);
  scene.add(sheep.mesh);
  state.animals.push(sheep);
}

/**
 * 양을 장면에서 빼고 양 전용 재질을 해제한다.
 * PERF: scene.remove 만 하면 재질이 GPU 메모리에 남는다. 모양은 공유라 해제하지 않는다
 */
function removeSheep(sheep) {
  scene.remove(sheep.mesh);
  sheep.materials.forEach((material) => material.dispose());
  const index = state.animals.indexOf(sheep);
  if (index !== -1) state.animals.splice(index, 1);
}

/** 낮에만, 상한 마릿수까지 일정 간격으로 하나씩 생긴다. 밤에는 이미 있는 양만 남는다. */
export function updateAnimalSpawning(dt) {
  if (isNightTime() || state.animals.length >= CONFIG.SHEEP_MAX_COUNT) return;
  state.animalSpawnTimerSec -= dt;
  if (state.animalSpawnTimerSec > 0) return;
  state.animalSpawnTimerSec = CONFIG.SHEEP_SPAWN_INTERVAL_SECONDS;
  const spawnPosition = findGrassSpawnPosition();
  if (spawnPosition) spawnSheep(spawnPosition);
}

export function clearAnimals() {
  [...state.animals].forEach(removeSheep);
  state.animalSpawnTimerSec = 0;
}

// PERF: 조준할 때 매 프레임 부르므로 배열을 새로 만들지 않고 다시 채운다
const animalMeshes = [];

/** 양 메시 목록. 공용 배열이라 받은 자리에서 바로 쓴다. */
export function getAnimalMeshes() {
  animalMeshes.length = 0;
  for (const sheep of state.animals) animalMeshes.push(sheep.mesh);
  return animalMeshes;
}

// ===== 피격·처치 =====
function killSheep(sheep) {
  const center = scratchVector.copy(sheep.position);
  center.y += sheep.height / 2;
  spawnParticles(center, WOOL_COLOR);
  // 털을 깎인 양은 양털이 없다
  if (sheep.hasWool) {
    spawnDrop({ itemType: 'wool', count: getRandomCount(CONFIG.SHEEP_WOOL_DROP_MIN, CONFIG.SHEEP_WOOL_DROP_MAX) }, center);
  }
  removeSheep(sheep);
  playSound('animalHit');
}

// ===== 털 깎기 (Part 22) =====
/** 털 모양을 바꾼다: 등 위 털 뭉치를 숨기거나 보이고, 몸통·꼬리를 맨살 색 또는 털 색으로. */
function setWoolVisible(sheep, isVisible) {
  sheep.woolTuftMesh.visible = isVisible;
  sheep.woolMaterial.color.setHex(isVisible ? WOOL_COLOR : CONFIG.SHEARED_SHEEP_COLOR);
}

/**
 * 가위로 털을 깎는다: 양털 SHEEP_SHEAR_WOOL_MIN~MAX 개가 떨어지고, 양은 죽지 않는다.
 * @returns {boolean} 깎았으면 true (이미 깎인 양이면 false)
 */
export function shearSheep(sheep) {
  if (!sheep.hasWool) return false;
  sheep.hasWool = false;
  sheep.woolRegrowTimerSec = CONFIG.SHEEP_WOOL_REGROW_SECONDS;
  setWoolVisible(sheep, false);
  const center = scratchVector.copy(sheep.position);
  center.y += sheep.height;
  spawnDrop({ itemType: 'wool', count: getRandomCount(CONFIG.SHEEP_SHEAR_WOOL_MIN, CONFIG.SHEEP_SHEAR_WOOL_MAX) }, center);
  playSound('shear');
  return true;
}

function updateWoolRegrow(sheep, dt) {
  if (sheep.hasWool) return;
  sheep.woolRegrowTimerSec -= dt;
  if (sheep.woolRegrowTimerSec > 0) return;
  sheep.hasWool = true;
  setWoolVisible(sheep, true);
}

/**
 * 플레이어 공격: 체력 감소, 빨간 점멸, 넉백 뒤 SHEEP_FLEE_SECONDS 동안 도망.
 */
export function hitAnimal(sheep, damage) {
  sheep.health -= damage;
  if (sheep.health <= 0) {
    killSheep(sheep);
    return;
  }
  playSound('animalHit');
  sheep.flashTimerSec = CONFIG.ZOMBIE_FLASH_SECONDS;
  sheep.fleeTimerSec = CONFIG.SHEEP_FLEE_SECONDS;
  sheep.detourTimerSec = 0;

  const pushDirection = scratchVector.copy(sheep.position).sub(state.player.position);
  pushDirection.y = 0;
  if (pushDirection.lengthSq() === 0) pushDirection.set(0, 0, 1);
  pushDirection.normalize().multiplyScalar(CONFIG.SHEEP_KNOCKBACK);
  sheep.velocity.set(pushDirection.x, CONFIG.ZOMBIE_KNOCKBACK_LIFT, pushDirection.z);
  sheep.knockbackTimerSec = CONFIG.ZOMBIE_KNOCKBACK_SECONDS;
}

/** 용암 화상: 체력이 줄고 깜빡이며 도망친다. 타서 죽으면 양털은 함께 타 버려 떨어지지 않는다. */
function burnSheep(sheep) {
  sheep.health -= CONFIG.LAVA_DAMAGE;
  sheep.flashTimerSec = CONFIG.ZOMBIE_FLASH_SECONDS;
  sheep.fleeTimerSec = CONFIG.SHEEP_FLEE_SECONDS;
  if (sheep.health > 0) return;
  const center = scratchVector.copy(sheep.position);
  center.y += sheep.height / 2;
  spawnParticles(center, WOOL_COLOR);
  removeSheep(sheep);
  playSound('animalHit');
}

// ===== 행동 =====
/** 다음 배회 행동을 고른다: 서 있기 또는 무작위 방향으로 걷기. */
function chooseNextWander(sheep) {
  sheep.behaviorTimerSec = randomBetween(CONFIG.SHEEP_WANDER_MIN_SECONDS, CONFIG.SHEEP_WANDER_MAX_SECONDS);
  if (Math.random() < CONFIG.SHEEP_IDLE_CHANCE) {
    sheep.wanderX = 0;
    sheep.wanderZ = 0;
    return;
  }
  const angle = Math.random() * Math.PI * 2;
  sheep.wanderX = Math.cos(angle);
  sheep.wanderZ = Math.sin(angle);
}

/** 가고 싶은 방향과 속도. 도망 중이면 플레이어 반대쪽, 아니면 배회 방향. 서 있으면 null. */
function getDesiredMove(sheep, dt) {
  if (sheep.fleeTimerSec > 0) {
    sheep.fleeTimerSec -= dt;
    const awayX = sheep.position.x - state.player.position.x;
    const awayZ = sheep.position.z - state.player.position.z;
    const length = Math.hypot(awayX, awayZ) || 1;
    return { x: awayX / length, z: awayZ / length, speed: CONFIG.SHEEP_FLEE_SPEED };
  }
  sheep.behaviorTimerSec -= dt;
  if (sheep.behaviorTimerSec <= 0) chooseNextWander(sheep);
  if (sheep.wanderX === 0 && sheep.wanderZ === 0) return null;
  return { x: sheep.wanderX, z: sheep.wanderZ, speed: CONFIG.SHEEP_WALK_SPEED };
}

/** 수평 속도를 정한다. 넉백 중에는 밀려나는 속도를 유지한다. */
function steerSheep(sheep, dt) {
  if (sheep.knockbackTimerSec > 0) {
    sheep.knockbackTimerSec -= dt;
    return;
  }
  const desired = getDesiredMove(sheep, dt);
  const move = desired ? steerAroundObstacles(sheep, desired.x, desired.z, dt) : null;
  if (!move) {
    sheep.velocity.x = 0;
    sheep.velocity.z = 0;
    // 배회 중 길이 막혔으면 바로 다른 행동을 고른다 (벽만 보고 서 있지 않게)
    if (desired && sheep.fleeTimerSec <= 0) sheep.behaviorTimerSec = 0;
    return;
  }
  sheep.velocity.x = move.x * desired.speed;
  sheep.velocity.z = move.z * desired.speed;
  sheep.mesh.rotation.y = Math.atan2(move.x, move.z);
}

function updateSheepFlash(sheep, dt) {
  sheep.flashTimerSec = Math.max(0, sheep.flashTimerSec - dt);
  const emissiveColor = sheep.flashTimerSec > 0 ? HIT_FLASH_COLOR : NO_FLASH_COLOR;
  sheep.materials.forEach((material) => material.emissive.setHex(emissiveColor));
}

function updateSheep(sheep, dt) {
  const distance = Math.hypot(
    state.player.position.x - sheep.position.x,
    state.player.position.z - sheep.position.z
  );
  if (distance > CONFIG.SHEEP_DESPAWN_DISTANCE) {
    removeSheep(sheep);
    return;
  }
  updateSheepFlash(sheep, dt);
  updateWoolRegrow(sheep, dt);
  // 청크가 지워진 곳에서는 땅이 없어 끝없이 떨어지므로 멈춰 둔다
  if (!isChunkLoadedAt(sheep.position)) return;

  steerSheep(sheep, dt);
  applyBuoyancy(sheep);
  moveBody(sheep, dt);
  sheep.mesh.position.copy(sheep.position);
  if (updateLavaBurn(sheep, dt)) burnSheep(sheep);
}

export function updateAnimals(dt) {
  // 제거로 배열이 줄어들 수 있으므로 복사본을 돈다
  for (const sheep of [...state.animals]) updateSheep(sheep, dt);
}
