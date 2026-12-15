/**
 * entity.js
 * 역할: 좀비(생성·추격·피격·처치·낮밤 마릿수)와 파괴 파편. 길찾기는 mob-movement.js.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { scene, isNightTime } from './scene.js';
import { getGroundY, isChunkLoadedAt, worldToBlockCoord } from './world.js';
import { moveBody, updateLavaBurn } from './physics.js';
import { createMovementState, steerAroundObstacles, applyBuoyancy } from './mob-movement.js';
import { damagePlayer } from './player.js';
import { playSound } from './sound.js';
import { updateScore } from './ui.js';

// ===== 파편 =====
// PERF: 모양과 색별 재질을 모든 파편이 공유한다. 파편이 사라질 때 dispose 하지 않아도
//       GPU 자원이 늘지 않으며, 매번 만들고 해제하는 것보다 빠르다
const particleGeometry = new THREE.BoxGeometry(CONFIG.PARTICLE_SIZE, CONFIG.PARTICLE_SIZE, CONFIG.PARTICLE_SIZE);
const particleMaterialByColor = new Map();

function getParticleMaterial(color) {
  if (!particleMaterialByColor.has(color)) {
    particleMaterialByColor.set(color, new THREE.MeshLambertMaterial({ color }));
  }
  return particleMaterialByColor.get(color);
}

/**
 * position 주변에서 color 색 파편을 사방으로 튀긴다.
 */
export function spawnParticles(position, color) {
  const material = getParticleMaterial(color);
  for (let i = 0; i < CONFIG.PARTICLE_COUNT; i++) {
    const mesh = new THREE.Mesh(particleGeometry, material);
    mesh.position.set(
      position.x + (Math.random() - 0.5) * 0.6,
      position.y + (Math.random() - 0.5) * 0.6,
      position.z + (Math.random() - 0.5) * 0.6
    );
    const velocity = new THREE.Vector3(
      (Math.random() - 0.5) * CONFIG.PARTICLE_SPEED,
      Math.random() * CONFIG.PARTICLE_SPEED,
      (Math.random() - 0.5) * CONFIG.PARTICLE_SPEED
    );
    scene.add(mesh);
    state.particles.push({ mesh, velocity, ageSeconds: 0 });
  }
}

export function updateParticles(dt) {
  // 뒤에서부터 돌아야 splice 로 지워도 다음 원소를 건너뛰지 않는다
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const particle = state.particles[i];
    particle.ageSeconds += dt;
    if (particle.ageSeconds > CONFIG.PARTICLE_LIFETIME_SECONDS) {
      scene.remove(particle.mesh);
      state.particles.splice(i, 1);
      continue;
    }
    particle.velocity.y -= CONFIG.GRAVITY * dt;
    particle.mesh.position.addScaledVector(particle.velocity, dt);
  }
}

export function clearParticles() {
  for (const particle of state.particles) scene.remove(particle.mesh);
  state.particles.length = 0;
}

// ===== 좀비 모양 =====
// 모양은 공유, 재질은 좀비마다 따로 만든다 (한 마리만 빨갛게 깜빡이려면 재질이 달라야 한다)
const ZOMBIE_PARTS = {
  legs: { geometry: new THREE.BoxGeometry(0.5, 0.6, 0.3), color: 0x2e3b55, y: 0.3 },
  body: { geometry: new THREE.BoxGeometry(0.6, 0.75, 0.35), color: 0x4a6b3a, y: 0.975 },
  head: { geometry: new THREE.BoxGeometry(0.5, 0.5, 0.5), color: 0x7fae63, y: 1.6 },
};
const zombieEyeGeometry = new THREE.BoxGeometry(0.1, 0.08, 0.02);
// Basic 재질은 조명과 무관하게 밝아서 밤에 눈만 빛나 보인다
const zombieEyeMaterial = new THREE.MeshBasicMaterial({ color: 0xff3030 });
const HIT_FLASH_COLOR = 0xff0000;
// PERF: 처치·넉백 계산용 공용 벡터 (값을 바로 쓰고 보관하지 않는다)
const scratchVector = new THREE.Vector3();
const NO_FLASH_COLOR = 0x000000;

/**
 * 좀비 모양을 만든다. 발이 원점, 얼굴이 +z.
 * 각 부위 Mesh 의 userData.zombie 로 조준 시 어느 좀비인지 찾는다.
 */
function createZombieMesh(zombie) {
  const group = new THREE.Group();
  for (const [partName, part] of Object.entries(ZOMBIE_PARTS)) {
    const material = new THREE.MeshLambertMaterial({ color: part.color });
    zombie.materials.push(material);
    const partMesh = new THREE.Mesh(part.geometry, material);
    partMesh.position.y = part.y;
    partMesh.userData.zombie = zombie;
    group.add(partMesh);
    if (partName === 'head') addZombieEyes(group, part.y, zombie);
  }
  return group;
}

function addZombieEyes(group, headY, zombie) {
  for (const eyeX of [-0.12, 0.12]) {
    const eye = new THREE.Mesh(zombieEyeGeometry, zombieEyeMaterial);
    eye.position.set(eyeX, headY + 0.05, 0.26);
    // 눈을 맞혀도 좀비로 판정되어야 한다 (없으면 블록으로 잘못 계산된다)
    eye.userData.zombie = zombie;
    group.add(eye);
  }
}

// ===== 좀비 생성·제거 =====
function placeZombieNearPlayer(zombie) {
  const { position } = state.player;
  const angle = Math.random() * Math.PI * 2;
  const distanceRange = CONFIG.ZOMBIE_SPAWN_MAX_DISTANCE - CONFIG.ZOMBIE_SPAWN_MIN_DISTANCE;
  const distance = CONFIG.ZOMBIE_SPAWN_MIN_DISTANCE + Math.random() * distanceRange;
  const x = worldToBlockCoord(position.x + Math.cos(angle) * distance);
  const z = worldToBlockCoord(position.z + Math.sin(angle) * distance);
  zombie.position.set(x, getGroundY(x, z) + 1, z);
  zombie.velocity.set(0, 0, 0);
  zombie.detourTimerSec = 0;
  zombie.mesh.position.copy(zombie.position);
}

function spawnZombie() {
  const zombie = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    isOnGround: false,
    isInWater: false,
    isInLava: false,
    width: CONFIG.PLAYER_WIDTH,
    height: CONFIG.PLAYER_HEIGHT,
    health: CONFIG.ZOMBIE_MAX_HEALTH,
    knockbackTimerSec: 0,
    flashTimerSec: 0,
    materials: [],
    mesh: null,
    ...createMovementState(),
  };
  zombie.mesh = createZombieMesh(zombie);
  scene.add(zombie.mesh);
  placeZombieNearPlayer(zombie);
  state.zombies.push(zombie);
}

/**
 * 좀비를 장면에서 빼고 좀비 전용 재질을 해제한다.
 * PERF: scene.remove 만 하면 재질이 GPU 메모리에 남는다. 모양·눈 재질은 공유라 해제하지 않는다
 */
function removeZombie(zombie) {
  scene.remove(zombie.mesh);
  zombie.materials.forEach((material) => material.dispose());
  const index = state.zombies.indexOf(zombie);
  if (index !== -1) state.zombies.splice(index, 1);
}

function getTargetZombieCount() {
  return isNightTime() ? CONFIG.ZOMBIE_COUNT : CONFIG.ZOMBIE_DAY_COUNT;
}

/** 모든 좀비를 지우고 현재 시간대 마릿수만큼 새로 만든다. */
export function resetZombies() {
  [...state.zombies].forEach(removeZombie);
  for (let i = 0; i < getTargetZombieCount(); i++) spawnZombie();
}

/**
 * 목표 마릿수보다 적으면 일정 간격으로 하나씩 보충한다 (밤에 늘고, 처치하면 다시 채워진다).
 */
export function updateZombieSpawning(dt) {
  if (state.zombies.length >= getTargetZombieCount()) return;
  state.zombieSpawnTimerSec -= dt;
  if (state.zombieSpawnTimerSec > 0) return;
  spawnZombie();
  state.zombieSpawnTimerSec = CONFIG.ZOMBIE_SPAWN_INTERVAL_SECONDS;
}

// PERF: 조준할 때 매 프레임 부르므로 배열을 새로 만들지 않고 다시 채운다
const zombieMeshes = [];

/** 좀비 메시 목록. 공용 배열이라 받은 자리에서 바로 쓴다. */
export function getZombieMeshes() {
  zombieMeshes.length = 0;
  for (const zombie of state.zombies) zombieMeshes.push(zombie.mesh);
  return zombieMeshes;
}

// ===== 전투 =====
function killZombie(zombie) {
  // PERF: 공용 벡터에 담는다 (spawnParticles 는 값만 읽는다)
  const center = scratchVector.copy(zombie.position);
  center.y += zombie.height / 2;
  spawnParticles(center, ZOMBIE_PARTS.body.color);
  removeZombie(zombie);
  state.score += 1;
  updateScore();
  playSound('zombieDeath');
}

/**
 * 플레이어 공격: 체력 감소, 빨간 점멸, 플레이어 반대쪽으로 넉백.
 */
export function hitZombie(zombie, damage) {
  zombie.health -= damage;
  if (zombie.health <= 0) {
    killZombie(zombie);
    return;
  }
  playSound('zombieHit');
  zombie.flashTimerSec = CONFIG.ZOMBIE_FLASH_SECONDS;

  const pushDirection = scratchVector.copy(zombie.position).sub(state.player.position);
  pushDirection.y = 0;
  // 완전히 겹쳐 방향이 없으면 길이 0 벡터를 정규화하지 않도록 기본 방향을 쓴다
  if (pushDirection.lengthSq() === 0) pushDirection.set(0, 0, 1);
  pushDirection.normalize().multiplyScalar(CONFIG.ZOMBIE_KNOCKBACK);
  zombie.velocity.set(pushDirection.x, CONFIG.ZOMBIE_KNOCKBACK_LIFT, pushDirection.z);
  zombie.knockbackTimerSec = CONFIG.ZOMBIE_KNOCKBACK_SECONDS;
}

/**
 * 용암 화상: 체력이 줄고 빨갛게 깜빡인다. 넉백·점수는 없다 (플레이어가 처치한 것이 아니다).
 * @returns {boolean} 타서 없어졌으면 true
 */
function burnZombie(zombie) {
  zombie.health -= CONFIG.LAVA_DAMAGE;
  zombie.flashTimerSec = CONFIG.ZOMBIE_FLASH_SECONDS;
  if (zombie.health > 0) return false;
  const center = scratchVector.copy(zombie.position);
  center.y += zombie.height / 2;
  spawnParticles(center, ZOMBIE_PARTS.body.color);
  removeZombie(zombie);
  playSound('zombieDeath');
  return true;
}

// ===== 좀비 AI =====
function updateZombieFlash(zombie, dt) {
  zombie.flashTimerSec = Math.max(0, zombie.flashTimerSec - dt);
  const emissiveColor = zombie.flashTimerSec > 0 ? HIT_FLASH_COLOR : NO_FLASH_COLOR;
  zombie.materials.forEach((material) => material.emissive.setHex(emissiveColor));
}

/**
 * 플레이어 쪽으로 가되 턱·벽·낭떠러지에 맞춰 방향을 고친다. 넉백 중에는 밀려나는 속도를 유지한다.
 */
function steerZombie(zombie, dx, dz, horizontalDistance, dt) {
  if (zombie.knockbackTimerSec > 0) {
    zombie.knockbackTimerSec -= dt;
    return;
  }
  const isCloseEnough = horizontalDistance < CONFIG.ZOMBIE_HIT_DISTANCE * CONFIG.ZOMBIE_STOP_DISTANCE_RATIO;
  const moveDirection = isCloseEnough
    ? null
    : steerAroundObstacles(zombie, dx / horizontalDistance, dz / horizontalDistance, dt);
  if (!moveDirection) {
    zombie.velocity.x = 0;
    zombie.velocity.z = 0;
    zombie.mesh.rotation.y = Math.atan2(dx, dz);
    return;
  }
  const timeScale = isNightTime() ? 1 : CONFIG.ZOMBIE_DAY_SPEED_SCALE;
  const speed = CONFIG.ZOMBIE_SPEED * timeScale;
  zombie.velocity.x = moveDirection.x * speed;
  zombie.velocity.z = moveDirection.z * speed;
  zombie.mesh.rotation.y = Math.atan2(moveDirection.x, moveDirection.z);
}

function updateZombie(zombie, dt) {
  const { position } = state.player;
  const dx = position.x - zombie.position.x;
  const dz = position.z - zombie.position.z;
  const horizontalDistance = Math.hypot(dx, dz) || 0.0001;

  if (horizontalDistance > CONFIG.ZOMBIE_DESPAWN_DISTANCE) {
    placeZombieNearPlayer(zombie);
    return;
  }
  updateZombieFlash(zombie, dt);
  if (!isChunkLoadedAt(zombie.position)) return;

  steerZombie(zombie, dx, dz, horizontalDistance, dt);
  applyBuoyancy(zombie);
  moveBody(zombie, dt);
  zombie.mesh.position.copy(zombie.position);
  if (updateLavaBurn(zombie, dt) && burnZombie(zombie)) return;

  const heightDifference = Math.abs(position.y - zombie.position.y);
  if (horizontalDistance < CONFIG.ZOMBIE_HIT_DISTANCE && heightDifference < CONFIG.PLAYER_HEIGHT) {
    damagePlayer(CONFIG.ZOMBIE_DAMAGE);
  }
}

export function updateZombies(dt) {
  // 처치로 배열이 줄어들 수 있으므로 복사본을 돈다
  for (const zombie of [...state.zombies]) updateZombie(zombie, dt);
}
