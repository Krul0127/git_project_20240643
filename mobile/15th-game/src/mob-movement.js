/**
 * mob-movement.js
 * 역할: 몹(좀비·양·밤 몹) 공통 이동 판단. 가려는 방향의 앞 칸을 미리 보고
 *       1칸 턱은 점프, 2칸 이상 벽·깊은 낭떠러지·용암은 옆으로 돌아가며, 물·용암에서는 떠오른다.
 * 몹 형식: physics.js 의 body + { detourTimerSec, detourSide, detourX, detourZ }
 * NOTE: 블록 판정은 isSolidBlock·isWaterBlock 으로 한다 (청크 blockIds 를 바로 읽는다)
 */
import { CONFIG } from './config.js';
import { isSolidBlock, isWaterBlock, isLavaBlock, worldToBlockCoord } from './world.js';

export const STEP_KIND = {
  FLAT: 'flat',     // 그냥 걸어가면 된다 (얕은 내리막·물 포함)
  STEP: 'step',     // 1칸 턱: 점프로 오른다
  WALL: 'wall',     // 2칸 이상 벽 또는 머리가 걸리는 곳
  CLIFF: 'cliff',   // MOB_MAX_DROP_HEIGHT 보다 깊은 낭떠러지
};

const LEFT_SIDE = 1;

// PERF: 몹마다 매 프레임 방향 객체를 새로 만들지 않도록 결과를 담아 돌려주는 공용 객체.
//       받은 쪽은 그 프레임 안에서 바로 읽고 보관하지 않는다 (다음 호출이 덮어쓴다)
const moveResult = { x: 0, z: 0 };
const sidewaysScratch = { x: 0, z: 0 };

function setMoveResult(x, z) {
  moveResult.x = x;
  moveResult.z = z;
  return moveResult;
}

/** 몹을 처음 만들 때 넣는 이동 상태. */
export function createMovementState() {
  return { detourTimerSec: 0, detourSide: LEFT_SIDE, detourX: 0, detourZ: 0 };
}

/** 발이 있는 칸. 블록 윗면(g + 0.5)에 서 있으면 g + 1. */
function getFeetCell(mob) {
  return worldToBlockCoord(mob.position.y + 0.5);
}

/**
 * 발밑 몇 칸이 비어 있는가. 물을 만나면 떨어져도 다치지 않으므로 0 으로 본다.
 * 용암을 만나면 아무리 얕아도 낭떠러지(Infinity)로 본다: 몹이 스스로 용암에 들어가지 않게.
 */
function getDropHeight(x, feetCell, z) {
  for (let depth = 0; depth <= CONFIG.MOB_MAX_DROP_HEIGHT; depth++) {
    const y = feetCell - 1 - depth;
    if (isLavaBlock(x, y, z)) return Infinity;
    if (isWaterBlock(x, y, z)) return 0;
    if (isSolidBlock(x, y, z)) return depth;
  }
  return Infinity;
}

/**
 * (dirX, dirZ) 방향 앞 칸의 지형 종류.
 * 앞을 보는 거리는 몸 절반 + MOB_LOOKAHEAD_DISTANCE: 막히기 전에 미리 판단해야 점프가 자연스럽다.
 */
export function getStepKind(mob, dirX, dirZ) {
  const reach = mob.width / 2 + CONFIG.MOB_LOOKAHEAD_DISTANCE;
  const x = worldToBlockCoord(mob.position.x + dirX * reach);
  const z = worldToBlockCoord(mob.position.z + dirZ * reach);
  const feetCell = getFeetCell(mob);

  // 몸 높이(2칸 미만)가 들어갈 자리: 발 칸 + 머리 칸
  if (isSolidBlock(x, feetCell + 1, z)) return STEP_KIND.WALL;
  // 앞 칸 자체가 용암이면 낭떠러지처럼 피한다 (흘러나온 용암 둑)
  if (isLavaBlock(x, feetCell, z)) return STEP_KIND.CLIFF;
  if (isSolidBlock(x, feetCell, z)) {
    // 턱 위로 올라서면 머리가 feetCell + 2 에 닿는다
    return isSolidBlock(x, feetCell + 2, z) ? STEP_KIND.WALL : STEP_KIND.STEP;
  }
  return getDropHeight(x, feetCell, z) > CONFIG.MOB_MAX_DROP_HEIGHT ? STEP_KIND.CLIFF : STEP_KIND.FLAT;
}

function isPassableKind(kind) {
  return kind === STEP_KIND.FLAT || kind === STEP_KIND.STEP;
}

/**
 * 가려는 방향에 가장 가까운 축(±x 또는 ±z)의 옆 방향. side 1 = 왼쪽, -1 = 오른쪽.
 * NOTE: 블록은 격자에 맞춰 있으므로 축 방향으로 돌아야 벽·구덩이 가장자리를 따라 곧게 간다.
 *       비스듬한 옆 방향은 걸을수록 구덩이 쪽으로 기울어 다시 막힌다
 */
function getSidewaysOnGrid(dirX, dirZ, side) {
  const isMainlyX = Math.abs(dirX) >= Math.abs(dirZ);
  const forwardX = isMainlyX ? Math.sign(dirX) : 0;
  const forwardZ = isMainlyX ? 0 : Math.sign(dirZ);
  // PERF: 공용 객체에 담아 돌려준다 (우회 판단마다 객체를 만들지 않게)
  sidewaysScratch.x = -forwardZ * side;
  sidewaysScratch.z = forwardX * side;
  return sidewaysScratch;
}

/**
 * 벽·낭떠러지 앞에서 돌아갈 쪽을 고른다. 지난번에 돌던 쪽이 갈 수 있으면 그쪽을 먼저 고른다
 * (우회가 끝나고 다시 막혀도 반대쪽으로 바꾸지 않아 좌우로 오가지 않게).
 * @returns {number|null} 고른 쪽, 양쪽 다 막혔으면 null
 */
function chooseDetourSide(mob, dirX, dirZ) {
  for (const side of [mob.detourSide, -mob.detourSide]) {
    const sideways = getSidewaysOnGrid(dirX, dirZ, side);
    if (isPassableKind(getStepKind(mob, sideways.x, sideways.z))) return side;
  }
  return null;
}

/** 앞 칸이 턱이면 오른다: 땅에서는 점프, 물에서는 물가로 솟아오른다. */
function climbIfStep(mob, kind) {
  if (kind !== STEP_KIND.STEP) return;
  if (mob.isOnGround) mob.velocity.y = CONFIG.JUMP_POWER;
  else if (mob.isInWater || mob.isInLava) mob.velocity.y = Math.max(mob.velocity.y, CONFIG.WATER_EXIT_SPEED);
}

/** 우회 중: 시작할 때 정한 방향으로만 간다. 그쪽마저 막히면 우회가 끝날 때까지 멈춘다. */
function followDetour(mob, dt) {
  mob.detourTimerSec -= dt;
  const kind = getStepKind(mob, mob.detourX, mob.detourZ);
  if (!isPassableKind(kind)) return null;
  climbIfStep(mob, kind);
  return setMoveResult(mob.detourX, mob.detourZ);
}

/**
 * 가고 싶은 방향(길이 1)을 받아 실제로 갈 방향을 돌려준다. 멈춰야 하면 null.
 * 공중에서는(점프·낙하 중) 방향을 바꾸지 않는다: 앞을 잘못 읽어 허공에서 방향이 튀지 않게.
 * @returns {{x:number, z:number}|null} 공용 객체라 그 자리에서 읽고 보관하지 않는다
 */
export function steerAroundObstacles(mob, dirX, dirZ, dt) {
  if (mob.detourTimerSec > 0) return followDetour(mob, dt);

  const isSupported = mob.isOnGround || mob.isInWater || mob.isInLava;
  if (!isSupported) return setMoveResult(dirX, dirZ);

  const kind = getStepKind(mob, dirX, dirZ);
  if (isPassableKind(kind)) {
    climbIfStep(mob, kind);
    return setMoveResult(dirX, dirZ);
  }
  const side = chooseDetourSide(mob, dirX, dirZ);
  if (side === null) return null;
  // 정한 쪽과 방향을 저장해 두고 MOB_DETOUR_SECONDS 동안 그대로 간다 (좌우로 떨지 않게)
  const sideways = getSidewaysOnGrid(dirX, dirZ, side);
  mob.detourSide = side;
  mob.detourX = sideways.x;
  mob.detourZ = sideways.z;
  mob.detourTimerSec = CONFIG.MOB_DETOUR_SECONDS;
  return setMoveResult(sideways.x, sideways.z);
}

/**
 * 물에 잠기면 위로 떠오른다. 허리가 물 밖으로 나오면 중력으로 다시 내려가 수면에서 둥실거린다.
 * NOTE: moveBody 전에 부른다 (isInWater 는 지난 프레임 moveBody 가 정한 값)
 */
export function applyBuoyancy(mob) {
  // 용암에서도 떠야 가장자리로 기어 나올 수 있다 (바닥에 가라앉으면 나오지 못하고 타 버린다)
  if (mob.isInLava) {
    mob.velocity.y = Math.max(mob.velocity.y, CONFIG.LAVA_SWIM_UP_SPEED);
    return;
  }
  if (!mob.isInWater) return;
  mob.velocity.y = Math.max(mob.velocity.y, CONFIG.MOB_SWIM_UP_SPEED);
}
