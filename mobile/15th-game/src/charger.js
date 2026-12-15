/**
 * charger.js
 * 역할: 밤 적대 몹 '돌진꾼'. 밤에는 지표에, 낮에는 플레이어가 동굴에 있을 때 근처 빈칸에 생긴다.
 *       다가오다가(chase) 가까워지면 웅크리고 깜빡인 뒤(windup) 곧게 돌진한다(charge).
 *       벽에 부딪히면 잠시 기절하고(stunned), 돌진이 끝나면 숨을 고른다(recover).
 *       턱·벽·낭떠러지·물 처리는 mob-movement.js 를 좀비·양과 같이 쓴다.
 * NOTE: 저장하지 않는다. 낮에 동굴 밖(자연 지표 근처)에 있으면 햇빛에 사라진다
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { scene, isNightTime } from './scene.js';
import { getGroundY, getBlockType, isSolidBlock, isChunkLoadedAt, worldToBlockCoord } from './world.js';
import { isFluidType } from './chunk-data.js';
import { getTerrainHeight } from './terrain.js';
import { moveBody, updateLavaBurn } from './physics.js';
import {
  createMovementState, steerAroundObstacles, applyBuoyancy, getStepKind, STEP_KIND,
} from './mob-movement.js';
import { spawnParticles } from './entity.js';
import { damagePlayer } from './player.js';
import { playSound } from './sound.js';
import { updateScore } from './ui.js';

const MODE = {
  CHASE: 'chase',
  WINDUP: 'windup',
  CHARGE: 'charge',
  STUNNED: 'stunned',
  RECOVER: 'recover',
};

// ===== 모양 =====
// 발이 원점, 얼굴이 +z. 낮고 넓은 네발 몸통, 어깨 혹, 앞을 막는 뼈 판, 짧은 엄니, 빛나는 눈.
// 모양(geometry)은 공유하고, 재질은 색별로 몹마다 따로 만든다 (한 마리만 깜빡이게)
const BODY_COLOR = 0x3d3a4f;
const PLATE_COLOR = 0x9a9488;
const CHARGER_PARTS = [
  { size: [0.8, 0.6, 1.1], position: [0, 0.7, 0], color: BODY_COLOR },          // 몸통
  { size: [0.9, 0.3, 0.5], position: [0, 1.1, 0.2], color: 0x2c2a3a },          // 어깨 혹
  { size: [0.6, 0.5, 0.45], position: [0, 0.8, 0.75], color: BODY_COLOR },      // 머리
  { size: [0.7, 0.3, 0.1], position: [0, 0.65, 1.0], color: PLATE_COLOR },      // 이마 뼈 판
  { size: [0.08, 0.08, 0.3], position: [0.22, 0.5, 1.05], color: 0xd8d2c0 },    // 오른쪽 엄니
  { size: [0.08, 0.08, 0.3], position: [-0.22, 0.5, 1.05], color: 0xd8d2c0 },   // 왼쪽 엄니
  ...[[0.25, 0.35], [-0.25, 0.35], [0.25, -0.35], [-0.25, -0.35]].map(([x, z]) => (
    { size: [0.2, 0.45, 0.2], position: [x, 0.22, z], color: 0x2a2836 }          // 다리 4개
  )),
].map((part) => ({ ...part, geometry: new THREE.BoxGeometry(...part.size) }));
const chargerEyeGeometry = new THREE.BoxGeometry(0.1, 0.07, 0.02);
// Basic 재질은 조명과 무관하게 밝아서 어두운 동굴에서도 눈이 보인다 (다가오는 것을 알아챌 수 있게)
const chargerEyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffb020 });
const HIT_FLASH_COLOR = 0xff0000;
const WINDUP_FLASH_COLOR = 0xff8800;
const NO_FLASH_COLOR = 0x000000;
const WINDUP_BLINK_SECONDS = 0.1;
const WINDUP_SQUASH_SCALE = 0.85;  // 웅크린 모습: 돌진 직전임을 알린다
// PERF: 처치·넉백 계산용 공용 벡터 (값을 바로 쓰고 보관하지 않는다)
const scratchVector = new THREE.Vector3();

/** 각 부위 Mesh 의 userData.charger 로 조준할 때 어느 몹인지 찾는다. */
function createChargerMesh(charger) {
  const group = new THREE.Group();
  const materialByColor = new Map();
  for (const part of CHARGER_PARTS) {
    if (!materialByColor.has(part.color)) {
      materialByColor.set(part.color, new THREE.MeshLambertMaterial({ color: part.color }));
    }
    const partMesh = new THREE.Mesh(part.geometry, materialByColor.get(part.color));
    partMesh.position.set(...part.position);
    partMesh.userData.charger = charger;
    group.add(partMesh);
  }
  for (const eyeX of [-0.17, 0.17]) {
    const eye = new THREE.Mesh(chargerEyeGeometry, chargerEyeMaterial);
    eye.position.set(eyeX, 0.92, 0.98);
    // 눈을 맞혀도 돌진꾼으로 판정되어야 한다
    eye.userData.charger = charger;
    group.add(eye);
  }
  charger.materials = [...materialByColor.values()];
  return group;
}

// ===== 동굴 판정 =====
/**
 * 자연 지표보다 CHARGER_CAVE_MIN_DEPTH 칸 이상 아래인가.
 * NOTE: 지형 노이즈로 판단한다. 나무 그늘이나 플레이어가 지은 집 안은 동굴로 치지 않는다
 */
function isUnderground(position) {
  const surfaceY = getTerrainHeight(worldToBlockCoord(position.x), worldToBlockCoord(position.z)) - 0.5;
  return position.y < surfaceY - CONFIG.CHARGER_CAVE_MIN_DEPTH;
}

// ===== 생성·제거 =====
function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function pickColumnNearPlayer(minDistance, maxDistance) {
  const { position } = state.player;
  const angle = Math.random() * Math.PI * 2;
  const distance = randomBetween(minDistance, maxDistance);
  return {
    x: worldToBlockCoord(position.x + Math.cos(angle) * distance),
    z: worldToBlockCoord(position.z + Math.sin(angle) * distance),
  };
}

/** 밤: 플레이어 주변 지표 위. 청크가 없으면 null. */
function findSurfaceSpawnPosition() {
  const { x, z } = pickColumnNearPlayer(CONFIG.CHARGER_SPAWN_MIN_DISTANCE, CONFIG.CHARGER_SPAWN_MAX_DISTANCE);
  if (!isChunkLoadedAt({ x, z })) return null;
  return { x, y: getGroundY(x, z), z };
}

/** 발 칸 y 에 설 수 있는가: 발밑은 단단하고, 발·머리 칸은 비어 있고 물이 아니다. */
function isStandableCell(x, y, z) {
  return isSolidBlock(x, y - 1, z)
    && !isSolidBlock(x, y, z) && !isSolidBlock(x, y + 1, z)
    && !isFluidType(getBlockType(x, y, z));
}

/** 낮의 동굴: 플레이어 발 높이 위아래에서 동굴 깊이의 빈칸을 찾는다. 못 찾으면 null. */
function findCaveSpawnPosition() {
  const { x, z } = pickColumnNearPlayer(CONFIG.CHARGER_CAVE_SPAWN_MIN_DISTANCE, CONFIG.CHARGER_CAVE_SPAWN_MAX_DISTANCE);
  if (!isChunkLoadedAt({ x, z })) return null;
  const playerFeetCell = worldToBlockCoord(state.player.position.y + 0.5);
  for (let offset = -CONFIG.CHARGER_CAVE_SEARCH_HEIGHT; offset <= CONFIG.CHARGER_CAVE_SEARCH_HEIGHT; offset++) {
    const y = playerFeetCell + offset;
    // 발 칸 y 에 서면 발 높이는 아래 블록 윗면(y - 0.5)
    const spawnPosition = { x, y: y - 0.5, z };
    if (isStandableCell(x, y, z) && isUnderground(spawnPosition)) return spawnPosition;
  }
  return null;
}

function findSpawnPosition() {
  for (let attempt = 0; attempt < CONFIG.CHARGER_SPAWN_TRIES; attempt++) {
    const spawnPosition = isNightTime() ? findSurfaceSpawnPosition() : findCaveSpawnPosition();
    if (spawnPosition) return spawnPosition;
  }
  return null;
}

function spawnCharger(spawnPosition) {
  const charger = {
    position: new THREE.Vector3(spawnPosition.x, spawnPosition.y, spawnPosition.z),
    velocity: new THREE.Vector3(),
    isOnGround: false,
    isInWater: false,
    isInLava: false,
    width: CONFIG.CHARGER_WIDTH,
    height: CONFIG.CHARGER_HEIGHT,
    health: CONFIG.CHARGER_MAX_HEALTH,
    mode: MODE.CHASE,
    modeTimerSec: 0,
    chargeX: 0,               // 돌진 방향. 돌진을 시작할 때 정하고 끝날 때까지 바꾸지 않는다
    chargeZ: 0,
    knockbackTimerSec: 0,
    flashTimerSec: 0,
    materials: [],
    mesh: null,
    ...createMovementState(),
  };
  charger.mesh = createChargerMesh(charger);
  charger.mesh.position.copy(charger.position);
  scene.add(charger.mesh);
  state.chargers.push(charger);
}

/**
 * 장면에서 빼고 몹 전용 재질을 해제한다.
 * PERF: scene.remove 만 하면 재질이 GPU 메모리에 남는다. 모양·눈 재질은 공유라 해제하지 않는다
 */
function removeCharger(charger) {
  scene.remove(charger.mesh);
  charger.materials.forEach((material) => material.dispose());
  const index = state.chargers.indexOf(charger);
  if (index !== -1) state.chargers.splice(index, 1);
}

function getTargetChargerCount() {
  if (isNightTime()) return CONFIG.CHARGER_NIGHT_COUNT;
  return isUnderground(state.player.position) ? CONFIG.CHARGER_CAVE_COUNT : 0;
}

/** 목표 마릿수보다 적으면 일정 간격으로 하나씩 생긴다. 자리를 못 찾으면 다음 간격에 다시 찾는다. */
export function updateChargerSpawning(dt) {
  if (state.chargers.length >= getTargetChargerCount()) return;
  state.chargerSpawnTimerSec -= dt;
  if (state.chargerSpawnTimerSec > 0) return;
  state.chargerSpawnTimerSec = CONFIG.CHARGER_SPAWN_INTERVAL_SECONDS;
  const spawnPosition = findSpawnPosition();
  if (spawnPosition) spawnCharger(spawnPosition);
}

export function clearChargers() {
  [...state.chargers].forEach(removeCharger);
  state.chargerSpawnTimerSec = CONFIG.CHARGER_SPAWN_INTERVAL_SECONDS;
}

// PERF: 조준할 때 매 프레임 부르므로 배열을 새로 만들지 않고 다시 채운다
const chargerMeshes = [];

/** 돌진꾼 메시 목록. 공용 배열이라 받은 자리에서 바로 쓴다. */
export function getChargerMeshes() {
  chargerMeshes.length = 0;
  for (const charger of state.chargers) chargerMeshes.push(charger.mesh);
  return chargerMeshes;
}

/** 시각 효과용 몸 가운데. 공용 벡터라 받은 자리에서 바로 쓴다. */
function getCenter(charger) {
  const center = scratchVector.copy(charger.position);
  center.y += charger.height / 2;
  return center;
}

// ===== 피격·처치 =====
function killCharger(charger) {
  spawnParticles(getCenter(charger), BODY_COLOR);
  removeCharger(charger);
  state.score += CONFIG.CHARGER_SCORE;
  updateScore();
  playSound('zombieDeath');
}

/**
 * 플레이어 공격: 체력 감소, 빨간 점멸, 넉백. 돌진 준비·돌진 중에 맞으면 돌진이 끊긴다.
 */
export function hitCharger(charger, damage) {
  charger.health -= damage;
  if (charger.health <= 0) {
    killCharger(charger);
    return;
  }
  playSound('chargerHit');
  charger.flashTimerSec = CONFIG.ZOMBIE_FLASH_SECONDS;
  setMode(charger, MODE.RECOVER, CONFIG.CHARGER_RECOVER_SECONDS);

  const pushDirection = scratchVector.copy(charger.position).sub(state.player.position);
  pushDirection.y = 0;
  if (pushDirection.lengthSq() === 0) pushDirection.set(0, 0, 1);
  pushDirection.normalize().multiplyScalar(CONFIG.CHARGER_KNOCKBACK);
  charger.velocity.set(pushDirection.x, CONFIG.ZOMBIE_KNOCKBACK_LIFT, pushDirection.z);
  charger.knockbackTimerSec = CONFIG.ZOMBIE_KNOCKBACK_SECONDS;
}

/**
 * 용암 화상: 체력이 줄고 빨갛게 깜빡인다. 점수는 없다 (플레이어가 처치한 것이 아니다).
 * @returns {boolean} 타서 없어졌으면 true
 */
function burnCharger(charger) {
  charger.health -= CONFIG.LAVA_DAMAGE;
  charger.flashTimerSec = CONFIG.ZOMBIE_FLASH_SECONDS;
  if (charger.health > 0) return false;
  spawnParticles(getCenter(charger), BODY_COLOR);
  removeCharger(charger);
  playSound('zombieDeath');
  return true;
}

// ===== 행동 =====
function setMode(charger, mode, durationSec) {
  charger.mode = mode;
  charger.modeTimerSec = durationSec;
  charger.mesh.scale.y = mode === MODE.WINDUP ? WINDUP_SQUASH_SCALE : 1;
}

function stopHorizontal(charger) {
  charger.velocity.x = 0;
  charger.velocity.z = 0;
}

function facePlayer(charger) {
  const { position } = state.player;
  charger.mesh.rotation.y = Math.atan2(position.x - charger.position.x, position.z - charger.position.z);
}

/** 돌진을 시작해도 되는가: 가깝고, 높이가 비슷하고, 땅을 딛고 있다. */
function canStartCharge(charger, horizontalDistance) {
  const heightDifference = Math.abs(state.player.position.y - charger.position.y);
  return charger.isOnGround
    && horizontalDistance < CONFIG.CHARGER_TRIGGER_DISTANCE
    && heightDifference < CONFIG.CHARGER_TRIGGER_MAX_HEIGHT_DIFF;
}

function updateChase(charger, dt) {
  const dx = state.player.position.x - charger.position.x;
  const dz = state.player.position.z - charger.position.z;
  const horizontalDistance = Math.hypot(dx, dz) || 0.0001;
  if (canStartCharge(charger, horizontalDistance)) {
    stopHorizontal(charger);
    setMode(charger, MODE.WINDUP, CONFIG.CHARGER_WINDUP_SECONDS);
    playSound('chargerWindup');
    return;
  }
  const move = steerAroundObstacles(charger, dx / horizontalDistance, dz / horizontalDistance, dt);
  if (!move) {
    stopHorizontal(charger);
    return;
  }
  charger.velocity.x = move.x * CONFIG.CHARGER_WALK_SPEED;
  charger.velocity.z = move.z * CONFIG.CHARGER_WALK_SPEED;
  charger.mesh.rotation.y = Math.atan2(move.x, move.z);
}

/** 준비 동안 플레이어를 바라본다. 끝나는 순간 플레이어가 있던 쪽으로 방향을 고정한다. */
function updateWindup(charger) {
  stopHorizontal(charger);
  facePlayer(charger);
  if (charger.modeTimerSec > 0) return;
  const dx = state.player.position.x - charger.position.x;
  const dz = state.player.position.z - charger.position.z;
  const length = Math.hypot(dx, dz) || 1;
  charger.chargeX = dx / length;
  charger.chargeZ = dz / length;
  setMode(charger, MODE.CHARGE, CONFIG.CHARGER_CHARGE_SECONDS);
}

/**
 * 고정한 방향으로 달린다. 1칸 턱은 뛰어넘고, 깊은 낭떠러지 앞에서는 멈춘다 (떨어져 죽지 않게).
 * @returns {string} 앞 칸 종류 (부딪힘 판정에 쓴다)
 */
function updateCharge(charger) {
  const kind = getStepKind(charger, charger.chargeX, charger.chargeZ);
  if (kind === STEP_KIND.CLIFF || charger.modeTimerSec <= 0) {
    stopHorizontal(charger);
    setMode(charger, MODE.RECOVER, CONFIG.CHARGER_RECOVER_SECONDS);
    return kind;
  }
  if (kind === STEP_KIND.STEP && charger.isOnGround) charger.velocity.y = CONFIG.JUMP_POWER;
  charger.velocity.x = charger.chargeX * CONFIG.CHARGER_CHARGE_SPEED;
  charger.velocity.z = charger.chargeZ * CONFIG.CHARGER_CHARGE_SPEED;
  return kind;
}

/** 돌진 중 벽에 막히면 기절. 턱에 걸린 것은 점프로 넘어가는 중이라 제외한다. */
function checkWallBump(charger, isBlocked, kind) {
  if (!isBlocked || kind === STEP_KIND.STEP) return;
  stopHorizontal(charger);
  setMode(charger, MODE.STUNNED, CONFIG.CHARGER_STUN_SECONDS);
  spawnParticles(getCenter(charger), PLATE_COLOR);
  playSound('chargerBump');
}

/** 돌진 중 플레이어에 닿으면 피해를 주고 살짝 띄운다. 한 번 맞히면 돌진을 끝낸다. */
function checkPlayerHit(charger) {
  const { player } = state;
  const horizontalDistance = Math.hypot(player.position.x - charger.position.x, player.position.z - charger.position.z);
  const heightDifference = Math.abs(player.position.y - charger.position.y);
  if (horizontalDistance >= CONFIG.CHARGER_HIT_DISTANCE || heightDifference >= CONFIG.PLAYER_HEIGHT) return;
  damagePlayer(CONFIG.CHARGER_DAMAGE);
  player.velocity.y = Math.max(player.velocity.y, CONFIG.CHARGER_PLAYER_LIFT);
  stopHorizontal(charger);
  setMode(charger, MODE.RECOVER, CONFIG.CHARGER_RECOVER_SECONDS);
}

/** 기절·숨 고르기: 제자리에 있다가 시간이 다 되면 다시 쫓는다. */
function updateResting(charger) {
  stopHorizontal(charger);
  if (charger.modeTimerSec <= 0) setMode(charger, MODE.CHASE, 0);
}

/** 맞으면 빨강, 돌진 준비 중이면 주황으로 깜빡인다. */
function updateFlash(charger, dt) {
  charger.flashTimerSec = Math.max(0, charger.flashTimerSec - dt);
  let emissiveColor = NO_FLASH_COLOR;
  if (charger.flashTimerSec > 0) {
    emissiveColor = HIT_FLASH_COLOR;
  } else if (charger.mode === MODE.WINDUP) {
    const isBlinkOn = Math.floor(charger.modeTimerSec / WINDUP_BLINK_SECONDS) % 2 === 0;
    if (isBlinkOn) emissiveColor = WINDUP_FLASH_COLOR;
  }
  charger.materials.forEach((material) => material.emissive.setHex(emissiveColor));
}

/** 이번 프레임의 수평 속도를 정한다. 넉백 중에는 밀려나는 속도를 유지한다. @returns 돌진 중 앞 칸 종류 */
function steerCharger(charger, dt) {
  if (charger.knockbackTimerSec > 0) {
    charger.knockbackTimerSec -= dt;
    return null;
  }
  charger.modeTimerSec -= dt;
  if (charger.mode === MODE.CHASE) updateChase(charger, dt);
  else if (charger.mode === MODE.WINDUP) updateWindup(charger);
  else if (charger.mode === MODE.CHARGE) return updateCharge(charger);
  else updateResting(charger);
  return null;
}

/** 낮에 동굴 밖으로 나오면 연기처럼 흩어진다 (점수 없음). */
function vanishInSunlight(charger) {
  spawnParticles(getCenter(charger), BODY_COLOR);
  removeCharger(charger);
}

function updateCharger(charger, dt) {
  const distance = Math.hypot(
    state.player.position.x - charger.position.x,
    state.player.position.z - charger.position.z
  );
  if (distance > CONFIG.CHARGER_DESPAWN_DISTANCE) {
    removeCharger(charger);
    return;
  }
  if (!isNightTime() && !isUnderground(charger.position)) {
    vanishInSunlight(charger);
    return;
  }
  updateFlash(charger, dt);
  // 청크가 지워진 곳에서는 땅이 없어 끝없이 떨어지므로 멈춰 둔다
  if (!isChunkLoadedAt(charger.position)) return;

  const chargeKind = steerCharger(charger, dt);
  applyBuoyancy(charger);
  const isBlocked = moveBody(charger, dt);
  charger.mesh.position.copy(charger.position);
  if (updateLavaBurn(charger, dt) && burnCharger(charger)) return;
  if (charger.mode !== MODE.CHARGE || chargeKind === null) return;
  checkWallBump(charger, isBlocked, chargeKind);
  if (charger.mode === MODE.CHARGE) checkPlayerHit(charger);
}

export function updateChargers(dt) {
  // 처치·제거로 배열이 줄어들 수 있으므로 복사본을 돈다
  for (const charger of [...state.chargers]) updateCharger(charger, dt);
}

/** 침대 근처 적 확인용. */
export function isChargerNear(position, maxDistance) {
  const maxDistanceSq = maxDistance ** 2;
  return state.chargers.some((charger) => charger.position.distanceToSquared(position) < maxDistanceSq);
}
