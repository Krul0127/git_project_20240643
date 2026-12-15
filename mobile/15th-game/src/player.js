/**
 * player.js
 * 역할: 플레이어 생성 위치(침대 또는 원점), WASD 이동, 점프·수영, 피해·자연 회복·사망, 카메라 위치.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { camera } from './scene.js';
import {
  getGroundY, getBlockType, isChunkLoadedAt, isWaterBlock, isLavaBlock, worldToBlockCoord, loadAllNearbyChunks,
} from './world.js';
import { moveBody, getBodyBlockRange, isBoxColliding, updateLavaBurn } from './physics.js';
import { playSound } from './sound.js';
import { updateHealthBar, updateArmorDisplay, setWaterOverlay, setLavaOverlay, showGameOver, showMessage } from './ui.js';
import { reduceDamageByArmor, wearArmor } from './armor.js';
import { canHealFromHunger, spendHungerForHealing, canSprintWithHunger } from './survival.js';
import { dropAllInventory } from './drops.js';

const player = state.player;
const forwardDirection = new THREE.Vector3();
const rightDirection = new THREE.Vector3();
const moveDirection = new THREE.Vector3();

export function isSneaking() {
  return state.pressedKeys.has('ShiftLeft') || state.pressedKeys.has('ShiftRight');
}

export function updateCameraPosition() {
  const eyeHeight = CONFIG.PLAYER_EYE_HEIGHT - (isSneaking() ? CONFIG.SNEAK_EYE_DROP : 0);
  camera.position.set(player.position.x, player.position.y + eyeHeight, player.position.z);
}

/**
 * W 를 누를 때마다 불린다. 짧은 간격으로 두 번 누르면 달리기 시작.
 * NOTE: 장르 표준인 Ctrl 달리기는 Ctrl+W 가 브라우저 탭을 닫아 버려 쓰지 않는다.
 */
export function handleForwardKeyDown(nowSec) {
  const isDoubleTap = nowSec - state.lastForwardTapSec < CONFIG.SPRINT_DOUBLE_TAP_SECONDS;
  if (isDoubleTap && canSprintWithHunger()) state.isSprinting = true;
  state.lastForwardTapSec = nowSec;
}

function getMoveSpeed() {
  if (isSneaking()) return CONFIG.PLAYER_SPEED * CONFIG.SNEAK_SPEED_SCALE;
  if (state.isSprinting) return CONFIG.PLAYER_SPEED * CONFIG.SPRINT_SPEED_SCALE;
  return CONFIG.PLAYER_SPEED;
}

// PERF: 웅크리기 낙하 방지가 매 프레임 여러 번 검사하므로 위치 객체를 재사용한다
const groundProbe = { x: 0, y: 0, z: 0 };

/** 발 바로 아래에 디딜 블록이 있는가. */
function hasGroundBelow(x, y, z) {
  groundProbe.x = x;
  groundProbe.y = y - 0.05;
  groundProbe.z = z;
  return isBoxColliding(groundProbe, player.width, 0.05);
}

/**
 * 웅크린 채 땅을 딛고 있으면, 이번 이동으로 발밑(몸 너비 전체)이 비게 되는 축의 이동을 막는다.
 * 점프를 시작했거나(위로 가는 중) 이미 공중이면 막지 않는다: 공중에서 갑자기 멈추면 어색하다.
 * NOTE: z 는 x 이동을 마친 자리에서 검사한다 (moveBody 도 x → z 순서로 움직인다).
 *       두 축을 따로 원래 자리에서만 검사하면, 블록 꼭짓점에서 대각선으로 걸을 때
 *       x만·z만 갈 때는 둘 다 디딜 곳이 있어 통과하지만 둘을 합친 자리는 허공이라 떨어진다
 */
function preventSneakFall(dt) {
  const isJumping = player.velocity.y > 0;
  if (!isSneaking() || !player.isOnGround || isJumping) return;
  const { x, y, z } = player.position;
  if (!hasGroundBelow(x + player.velocity.x * dt, y, z)) player.velocity.x = 0;
  const nextX = x + player.velocity.x * dt;
  if (!hasGroundBelow(nextX, y, z + player.velocity.z * dt)) player.velocity.z = 0;
}

/**
 * 달리는 중에는 시야각을 넓히고, 멈추면 천천히 되돌린다.
 */
function updateFov(dt) {
  const targetFov = CONFIG.CAMERA_FOV_DEG + (state.isSprinting ? CONFIG.SPRINT_FOV_BONUS_DEG : 0);
  if (camera.fov === targetFov) return;
  const maxChange = CONFIG.FOV_CHANGE_PER_SECOND * dt;
  camera.fov += THREE.MathUtils.clamp(targetFov - camera.fov, -maxChange, maxChange);
  camera.updateProjectionMatrix();
}

/**
 * 공중에 있는 동안 가장 높았던 곳을 기억했다가, 착지할 때 떨어진 높이만큼 피해를 준다.
 * 물·용암에 빠지면 낙하 피해 없이 초기화한다 (용암은 대신 화염 피해).
 */
function updateFallDamage() {
  if (player.isInWater || player.isInLava) {
    state.fallStartY = null;
    return;
  }
  if (!player.isOnGround) {
    state.fallStartY = Math.max(state.fallStartY ?? player.position.y, player.position.y);
    return;
  }
  if (state.fallStartY === null) return;
  const extraBlocks = Math.floor(state.fallStartY - player.position.y - CONFIG.SAFE_FALL_BLOCKS);
  state.fallStartY = null;
  if (extraBlocks > 0) damagePlayer(extraBlocks * CONFIG.FALL_DAMAGE_PER_BLOCK);
}

/**
 * 부활할 기둥. 침대가 있으면 침대 위, 없어졌으면 부활 지점을 지우고 원점.
 * NOTE: 침대가 남아 있는지는 그 청크를 만든 뒤에야 알 수 있어 청크를 먼저 만든다
 */
function getSpawnColumn() {
  const bed = state.spawnPoint;
  if (!bed) return { x: 0, z: 0 };
  player.position.set(bed.x, 0, bed.z);
  loadAllNearbyChunks();
  if (getBlockType(bed.x, bed.y, bed.z) === 'bed') return { x: bed.x, z: bed.z };
  state.spawnPoint = null;
  showMessage('침대가 없어져 처음 장소에서 부활합니다');
  return { x: 0, z: 0 };
}

/**
 * 부활 기둥의 땅 위에서 떨어지며 시작한다. 발밑 청크를 먼저 만들어야 설치한 블록 위에 정확히 선다.
 */
export function spawnPlayer() {
  const { x, z } = getSpawnColumn();
  player.position.set(x, 0, z);
  loadAllNearbyChunks();
  player.position.y = getGroundY(x, z) + CONFIG.SPAWN_HEIGHT_ABOVE_GROUND;
  player.velocity.set(0, 0, 0);
  // 죽기 직전의 공중 높이가 남아 있으면 부활하자마자 낙하 피해를 입는다
  state.fallStartY = null;
  updateCameraPosition();
}

/**
 * WASD → 수평 속도, 스페이스 → 점프(땅) 또는 헤엄(물).
 */
function applyMoveInput() {
  const keys = state.pressedKeys;
  camera.getWorldDirection(forwardDirection);
  // 위를 보고 걸어도 하늘로 가지 않도록 수평 성분만 쓴다
  forwardDirection.y = 0;
  forwardDirection.normalize();
  rightDirection.crossVectors(forwardDirection, camera.up).normalize();

  moveDirection.set(0, 0, 0);
  if (keys.has('KeyW')) moveDirection.add(forwardDirection);
  if (keys.has('KeyS')) moveDirection.sub(forwardDirection);
  if (keys.has('KeyD')) moveDirection.add(rightDirection);
  if (keys.has('KeyA')) moveDirection.sub(rightDirection);
  // 달리기는 앞으로 가는 동안, 배가 너무 고프지 않을 때만 유지한다
  if (!keys.has('KeyW') || isSneaking() || !canSprintWithHunger()) state.isSprinting = false;
  // 정규화하지 않으면 대각선 이동이 √2 배 빨라진다
  if (moveDirection.lengthSq() > 0) moveDirection.normalize().multiplyScalar(getMoveSpeed());
  player.velocity.x = moveDirection.x;
  player.velocity.z = moveDirection.z;

  if (!keys.has('Space')) return;
  if (player.isInLava) {
    player.velocity.y = CONFIG.LAVA_SWIM_UP_SPEED;
  } else if (player.isInWater) {
    player.velocity.y = CONFIG.SWIM_UP_SPEED;
  } else if (player.isOnGround) {
    player.velocity.y = CONFIG.JUMP_POWER;
    playSound('jump');
  }
}

/**
 * 땅 위를 걷는 동안 일정 간격으로 발소리, 물속에서는 헤엄 소리.
 */
function updateStepSound(dt) {
  const isMoving = player.velocity.x !== 0 || player.velocity.z !== 0;
  if (!isMoving || !(player.isOnGround || player.isInWater)) {
    state.stepSoundTimerSec = 0;
    return;
  }
  state.stepSoundTimerSec -= dt;
  if (state.stepSoundTimerSec > 0) return;
  playSound(player.isInWater ? 'swim' : 'step');
  state.stepSoundTimerSec = CONFIG.STEP_SOUND_INTERVAL_SECONDS;
}

/**
 * 마지막 피해 후 HEAL_DELAY_SECONDS 가 지나고 배가 충분히 차 있으면 서서히 회복한다. 회복한 만큼 배고픔을 쓴다.
 */
function updateHealing(dt) {
  state.invincibleTimerSec = Math.max(0, state.invincibleTimerSec - dt);
  state.secondsSinceDamage += dt;
  if (state.secondsSinceDamage < CONFIG.HEAL_DELAY_SECONDS) return;
  if (state.health >= CONFIG.PLAYER_MAX_HEALTH || !canHealFromHunger()) return;
  const healedAmount = Math.min(CONFIG.PLAYER_MAX_HEALTH - state.health, CONFIG.HEAL_PER_SECOND * dt);
  state.health += healedAmount;
  spendHungerForHealing(healedAmount);
  updateHealthBar();
}

/**
 * 물속에서 벽(물가 턱)을 향해 헤엄치면 위로 밀어 올린다. 수면에서 허리가 물 밖으로 나오면 헤엄이 끊겨
 * 1칸 턱도 못 오르기 때문이다 (장르 관례: 물가로 헤엄치면 기어오른다).
 */
function climbOutOfWater(isBlockedHorizontally) {
  // 용암 웅덩이에서도 가장자리로 가면 기어 나올 수 있어야 한다 (못 나오면 갇혀 타 죽는다)
  const isSwimming = player.isInWater || player.isInLava;
  if (!isSwimming || !isBlockedHorizontally) return;
  player.velocity.y = Math.max(player.velocity.y, CONFIG.WATER_EXIT_SPEED);
}

function isCameraIn(isFluidBlock) {
  return isFluidBlock(
    worldToBlockCoord(camera.position.x),
    worldToBlockCoord(camera.position.y),
    worldToBlockCoord(camera.position.z)
  );
}

/** 용암에 닿아 있으면 일정 간격으로 화염 피해. */
function updateLavaDamage(dt) {
  if (updateLavaBurn(player, dt)) damagePlayer(CONFIG.LAVA_DAMAGE);
}

export function updatePlayer(dt) {
  updateHealing(dt);
  // 발밑 청크가 아직 없으면 충돌할 땅이 없어 끝없이 떨어진다
  if (!isChunkLoadedAt(player.position)) return;
  applyMoveInput();
  preventSneakFall(dt);
  const isBlockedHorizontally = moveBody(player, dt);
  climbOutOfWater(isBlockedHorizontally);
  updateFallDamage();
  updateLavaDamage(dt);
  updateStepSound(dt);
  updateFov(dt);
  updateCameraPosition();
  setWaterOverlay(isCameraIn(isWaterBlock));
  setLavaOverlay(isCameraIn(isLavaBlock));
}

/**
 * 피해를 입힌다. 무적 시간 중이면 무시하고, 0 이 되면 가진 아이템을 그 자리에 떨어뜨리고 게임 오버.
 * @param {{isArmorApplied?: boolean}} options - 몬스터·낙하·용암 피해는 방어구가 줄이고 방어구가 닳는다.
 *        굶주림처럼 몸 안에서 오는 피해는 false 로 준다
 */
export function damagePlayer(amount, { isArmorApplied = true } = {}) {
  if (state.invincibleTimerSec > 0 || state.isGameOver) return;
  const finalAmount = isArmorApplied ? reduceDamageByArmor(amount) : amount;
  if (isArmorApplied) {
    wearArmor();
    updateArmorDisplay();
  }
  state.health = Math.max(0, state.health - finalAmount);
  state.invincibleTimerSec = CONFIG.INVINCIBLE_SECONDS;
  state.secondsSinceDamage = 0;
  updateHealthBar();

  if (state.health > 0) {
    playSound('playerHurt');
    return;
  }
  state.isGameOver = true;
  dropAllInventory(player.position);
  updateArmorDisplay();
  playSound('gameOver');
  showGameOver();
}

/** 블록 자리가 플레이어 몸과 겹치는가 (자기 몸 안에 블록을 놓지 않게). */
export function isOverlappingPlayer(blockPosition) {
  const range = getBodyBlockRange(player.position, player.width, player.height);
  return blockPosition.x >= range.fromX && blockPosition.x <= range.toX
    && blockPosition.y >= range.fromY && blockPosition.y <= range.toY
    && blockPosition.z >= range.fromZ && blockPosition.z <= range.toZ;
}
