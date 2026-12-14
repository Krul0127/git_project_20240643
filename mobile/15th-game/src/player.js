/**
 * player.js
 * 역할: 플레이어 생성 위치, WASD 이동, 점프·수영, 피해·자연 회복, 카메라 위치.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { camera } from './scene.js';
import { getGroundY, isChunkLoadedAt, isWaterBlock, worldToBlockCoord, loadAllNearbyChunks } from './world.js';
import { moveBody, getBodyBlockRange, isBoxColliding } from './physics.js';
import { playSound } from './sound.js';
import { updateHealthBar, setWaterOverlay, showGameOver } from './ui.js';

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
  if (nowSec - state.lastForwardTapSec < CONFIG.SPRINT_DOUBLE_TAP_SECONDS) state.isSprinting = true;
  state.lastForwardTapSec = nowSec;
}

function getMoveSpeed() {
  if (isSneaking()) return CONFIG.PLAYER_SPEED * CONFIG.SNEAK_SPEED_SCALE;
  if (state.isSprinting) return CONFIG.PLAYER_SPEED * CONFIG.SPRINT_SPEED_SCALE;
  return CONFIG.PLAYER_SPEED;
}

/** 발 바로 아래에 디딜 블록이 있는가. */
function hasGroundBelow(x, y, z) {
  return isBoxColliding({ x, y: y - 0.05, z }, player.width, 0.05);
}

/**
 * 웅크린 채 땅 위에 있으면, 이번 이동으로 발밑이 비게 되는 축의 이동을 막는다 (모서리에서 안 떨어짐).
 */
function preventSneakFall(dt) {
  if (!isSneaking() || !player.isOnGround) return;
  const { x, y, z } = player.position;
  if (!hasGroundBelow(x + player.velocity.x * dt, y, z)) player.velocity.x = 0;
  if (!hasGroundBelow(x, y, z + player.velocity.z * dt)) player.velocity.z = 0;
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
 * 물에 빠지면 피해 없이 초기화한다.
 */
function updateFallDamage() {
  if (player.isInWater) {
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
 * 원점 땅 위에서 떨어지며 시작한다. 발밑 청크를 먼저 만들어야 설치한 블록 위에 정확히 선다.
 */
export function spawnPlayer() {
  player.position.set(0, 0, 0);
  loadAllNearbyChunks();
  player.position.y = getGroundY(0, 0) + CONFIG.SPAWN_HEIGHT_ABOVE_GROUND;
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
  // 달리기는 앞으로 가는 동안만 유지한다
  if (!keys.has('KeyW') || isSneaking()) state.isSprinting = false;
  // 정규화하지 않으면 대각선 이동이 √2 배 빨라진다
  if (moveDirection.lengthSq() > 0) moveDirection.normalize().multiplyScalar(getMoveSpeed());
  player.velocity.x = moveDirection.x;
  player.velocity.z = moveDirection.z;

  if (!keys.has('Space')) return;
  if (player.isInWater) {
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
 * 마지막 피해 후 HEAL_DELAY_SECONDS 가 지나면 서서히 회복한다.
 */
function updateHealing(dt) {
  state.invincibleTimerSec = Math.max(0, state.invincibleTimerSec - dt);
  state.secondsSinceDamage += dt;
  if (state.secondsSinceDamage < CONFIG.HEAL_DELAY_SECONDS) return;
  if (state.health >= CONFIG.PLAYER_MAX_HEALTH) return;
  state.health = Math.min(CONFIG.PLAYER_MAX_HEALTH, state.health + CONFIG.HEAL_PER_SECOND * dt);
  updateHealthBar();
}

function isCameraInWater() {
  return isWaterBlock(
    worldToBlockCoord(camera.position.x),
    worldToBlockCoord(camera.position.y),
    worldToBlockCoord(camera.position.z)
  );
}

export function updatePlayer(dt) {
  updateHealing(dt);
  // 발밑 청크가 아직 없으면 충돌할 땅이 없어 끝없이 떨어진다
  if (!isChunkLoadedAt(player.position)) return;
  applyMoveInput();
  preventSneakFall(dt);
  moveBody(player, dt);
  updateFallDamage();
  updateStepSound(dt);
  updateFov(dt);
  updateCameraPosition();
  setWaterOverlay(isCameraInWater());
}

/**
 * 피해를 입힌다. 무적 시간 중이면 무시하고, 0 이 되면 게임 오버.
 */
export function damagePlayer(amount) {
  if (state.invincibleTimerSec > 0 || state.isGameOver) return;
  state.health = Math.max(0, state.health - amount);
  state.invincibleTimerSec = CONFIG.INVINCIBLE_SECONDS;
  state.secondsSinceDamage = 0;
  updateHealthBar();

  if (state.health > 0) {
    playSound('playerHurt');
    return;
  }
  state.isGameOver = true;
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
