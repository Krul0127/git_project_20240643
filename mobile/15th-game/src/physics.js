/**
 * physics.js
 * 역할: 플레이어·몹이 공유하는 AABB 충돌, 중력, 물·용암 속 물리, 용암 화상 간격.
 * body 형식: { position(발 가운데), velocity, isOnGround, isInWater, isInLava, width, height }
 */
import { CONFIG } from './config.js';
import { isSolidBlock, isWaterBlock, isLavaBlock, worldToBlockCoord } from './world.js';

/** 범위 [min, …] 와 겹치는 첫 블록 번호. 블록 b 는 (b-0.5, b+0.5). 경계에 딱 닿은 블록은 제외한다. */
export function getFirstOverlappingBlock(min) {
  return Math.floor(min - 0.5) + 1;
}

/** 범위 […, max] 와 겹치는 마지막 블록 번호. */
export function getLastOverlappingBlock(max) {
  return Math.ceil(max + 0.5) - 1;
}

// PERF: 충돌 검사는 몸마다 한 프레임에 여러 번 돈다. 범위 객체를 매번 만들지 않고 이것을 덮어쓴다
const sharedBlockRange = { fromX: 0, toX: 0, fromY: 0, toY: 0, fromZ: 0, toZ: 0 };
const HORIZONTAL_AXES = ['x', 'z'];

/**
 * 몸이 차지하는 블록 범위. 공용 객체를 돌려주므로 받은 자리에서 바로 쓰고 보관하지 않는다.
 */
export function getBodyBlockRange(position, width, height) {
  const halfWidth = width / 2;
  sharedBlockRange.fromX = getFirstOverlappingBlock(position.x - halfWidth);
  sharedBlockRange.toX = getLastOverlappingBlock(position.x + halfWidth);
  sharedBlockRange.fromY = getFirstOverlappingBlock(position.y);
  sharedBlockRange.toY = getLastOverlappingBlock(position.y + height);
  sharedBlockRange.fromZ = getFirstOverlappingBlock(position.z - halfWidth);
  sharedBlockRange.toZ = getLastOverlappingBlock(position.z + halfWidth);
  return sharedBlockRange;
}

export function isBoxColliding(position, width, height) {
  const range = getBodyBlockRange(position, width, height);
  for (let x = range.fromX; x <= range.toX; x++) {
    for (let y = range.fromY; y <= range.toY; y++) {
      for (let z = range.fromZ; z <= range.toZ; z++) {
        if (isSolidBlock(x, y, z)) return true;
      }
    }
  }
  return false;
}

/** 허리 높이가 물에 잠겼는가. 발끝만 담갔을 때 수영 상태가 되면 얕은 물가에서 점프가 안 된다. */
function isBodyInWater(body) {
  const waistY = body.position.y + body.height * 0.4;
  return isWaterBlock(
    worldToBlockCoord(body.position.x),
    worldToBlockCoord(waistY),
    worldToBlockCoord(body.position.z)
  );
}

/**
 * 몸이 용암에 닿았는가. 발 높이와 허리 높이를 본다 (발만 담가도 뜨겁다).
 * NOTE: 발 높이는 발바닥보다 살짝 위를 본다. 블록 윗면에 선 발바닥 높이는 아래 칸 경계라 바닥 칸이 잡힌다
 */
function isBodyInLava(body) {
  const x = worldToBlockCoord(body.position.x);
  const z = worldToBlockCoord(body.position.z);
  return isLavaBlock(x, worldToBlockCoord(body.position.y + 0.1), z)
    || isLavaBlock(x, worldToBlockCoord(body.position.y + body.height * 0.4), z);
}

/**
 * 용암 화상 타이머. 용암 안에 있으면 LAVA_DAMAGE_INTERVAL_SECONDS 마다 true (그때 피해를 준다).
 * 들어가는 순간 바로 한 번 데인다. 나오면 타이머를 되돌린다.
 * NOTE: moveBody 다음에 부른다 (isInLava 는 moveBody 가 정한다)
 */
export function updateLavaBurn(body, dt) {
  if (!body.isInLava) {
    body.lavaBurnTimerSec = 0;
    return false;
  }
  body.lavaBurnTimerSec = (body.lavaBurnTimerSec ?? 0) - dt;
  if (body.lavaBurnTimerSec > 0) return false;
  body.lavaBurnTimerSec = CONFIG.LAVA_DAMAGE_INTERVAL_SECONDS;
  return true;
}

function getGravityScale(body) {
  if (body.isInLava) return CONFIG.LAVA_GRAVITY_SCALE;
  return body.isInWater ? CONFIG.WATER_GRAVITY_SCALE : 1;
}

function getMaxFallSpeed(body) {
  if (body.isInLava) return CONFIG.LAVA_MAX_SINK_SPEED;
  return body.isInWater ? CONFIG.WATER_MAX_SINK_SPEED : CONFIG.MAX_FALL_SPEED;
}

/**
 * 중력·충돌을 적용해 dt 초만큼 움직인다. 축마다 따로 움직여 벽을 따라 미끄러지게 한다.
 * 용암 속에서는 수평 이동이 LAVA_MOVE_SCALE 배로 느려진다 (플레이어·몹 공통이라 여기서 줄인다).
 * @returns {boolean} 수평으로 막혔으면 true (좀비 점프 판단용)
 */
export function moveBody(body, dt) {
  body.isInWater = isBodyInWater(body);
  body.isInLava = isBodyInLava(body);
  body.velocity.y = Math.max(body.velocity.y - CONFIG.GRAVITY * getGravityScale(body) * dt, -getMaxFallSpeed(body));

  const horizontalScale = body.isInLava ? CONFIG.LAVA_MOVE_SCALE : 1;
  let isBlockedHorizontally = false;
  for (const axis of HORIZONTAL_AXES) {
    const step = body.velocity[axis] * horizontalScale * dt;
    body.position[axis] += step;
    if (isBoxColliding(body.position, body.width, body.height)) {
      body.position[axis] -= step;
      isBlockedHorizontally = true;
    }
  }

  const previousY = body.position.y;
  body.position.y += body.velocity.y * dt;
  body.isOnGround = false;
  if (isBoxColliding(body.position, body.width, body.height)) {
    if (body.velocity.y < 0) {
      // 되돌리기만 하면 프레임마다 땅 위에 떠 있는 틈이 생기므로 블록 윗면에 붙인다
      body.position.y = worldToBlockCoord(body.position.y) + 0.5;
      body.isOnGround = true;
    }
    if (isBoxColliding(body.position, body.width, body.height)) body.position.y = previousY;
    body.velocity.y = 0;
  }
  return isBlockedHorizontally;
}
