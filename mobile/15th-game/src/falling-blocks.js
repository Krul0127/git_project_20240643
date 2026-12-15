/**
 * falling-blocks.js
 * 역할: 모래·자갈(hasGravity) 낙하. 아래가 비거나 물이면 블록을 지우고 떨어지는 물체로 바꾼다.
 *       떨어지다 단단한 블록 위에 닿으면 그 칸에 다시 놓는다. 그 칸에 횃불처럼 통과하는 블록이 있으면
 *       덮어쓰지 않고 부서져 아이템으로 떨어진다.
 * NOTE: 블록이 바뀐 칸과 그 위 칸만 검사한다 (world.js writeBlock 이 부른다).
 *       아래 블록을 캐면 바로 위 모래가 떨어지며 그 칸이 비고, 그것이 다시 그 위 칸 검사를 불러
 *       기둥 전체가 차례로 무너진다 (연쇄 낙하).
 * NOTE: 떨어지는 중인 블록은 저장하지 않는다 (낙하는 길어야 1~2초)
 */
import * as THREE from 'three';
import { CONFIG, BLOCK_TYPES } from './config.js';
import { state } from './state.js';
import { scene } from './scene.js';
import { getBlockKey } from './coords.js';
import { isFluidType } from './chunk-data.js';
import {
  getBlockType, isSolidBlock, isChunkLoadedAt, setBlockQueued, getBlockMaterials,
} from './world.js';
import { isOverlappingPlayer } from './player.js';
import { spawnDrop } from './drops.js';

// PERF: 모양은 모든 낙하 블록이 공유하고, 재질은 손·떨어진 아이템과 같은 블록별 공유 재질을 쓴다.
//       그래서 착지·정리할 때 scene.remove 만 하고 dispose 하지 않는다 (공유 자원을 지우면 다른 곳이 깨진다)
const fallingBlockGeometry = new THREE.BoxGeometry(1, 1, 1);

// 다음 차례에 검사할 칸. key "x,y,z" → 좌표 (같은 칸이 여러 번 들어가지 않게 Map)
let pendingCells = new Map();

/** 블록이 바뀐 칸과 그 바로 위 칸을 낙하 검사 줄에 세운다. world.js 의 블록 쓰기가 부른다. */
export function queueFallCheckAround(position) {
  for (const offsetY of [0, 1]) {
    const cell = { x: position.x, y: position.y + offsetY, z: position.z };
    pendingCells.set(getBlockKey(cell.x, cell.y, cell.z), cell);
  }
}

function hasGravity(blockType) {
  return blockType !== null && BLOCK_TYPES[blockType].hasGravity === true;
}

/** 이 칸에 블록이 들어갈 수 있는가 (빈칸이거나 물). */
function isReplaceableCell(x, y, z) {
  const blockType = getBlockType(x, y, z);
  return blockType === null || isFluidType(blockType);
}

/** 칸의 모래·자갈이 공중에 떠 있으면 떨어지는 물체로 바꾼다. */
function checkCell(cell) {
  const { x, y, z } = cell;
  if (y <= 0 || !isChunkLoadedAt(cell)) return;
  const blockType = getBlockType(x, y, z);
  if (!hasGravity(blockType) || !isReplaceableCell(x, y - 1, z)) return;
  // 지우면 writeBlock 이 위 칸 검사를 줄에 세운다 → 위 모래도 다음 검사에서 떨어진다
  setBlockQueued(cell, null);
  spawnFallingBlock(blockType, x, y, z);
}

function spawnFallingBlock(blockType, x, y, z) {
  const mesh = new THREE.Mesh(fallingBlockGeometry, getBlockMaterials(blockType));
  mesh.position.set(x, y, z);
  scene.add(mesh);
  state.fallingBlocks.push({ blockType, x, z, centerY: y, velocityY: 0, mesh });
}

function removeFallingBlock(fallingBlock) {
  scene.remove(fallingBlock.mesh);
  const index = state.fallingBlocks.indexOf(fallingBlock);
  if (index !== -1) state.fallingBlocks.splice(index, 1);
}

/**
 * 이번 프레임 이동(centerY → nextCenterY) 중 단단한 블록 위에 닿는 칸. 없으면 null.
 * 블록 가운데가 칸 번호 y 에 오면 그 칸에 꼭 맞으므로, 지나가는 칸마다 바로 아래가 단단한지 본다.
 * NOTE: 한 프레임에 여러 칸을 지나도(빠른 낙하) 바닥을 뚫지 않게 지나간 칸을 모두 확인한다
 */
function findLandingCellY(fallingBlock, nextCenterY) {
  const { x, z, centerY } = fallingBlock;
  for (let cellY = Math.floor(centerY); cellY >= Math.ceil(nextCenterY); cellY--) {
    if (cellY <= 0 || isSolidBlock(x, cellY - 1, z)) return Math.max(cellY, 0);
  }
  return null;
}

/**
 * 착지: 빈칸·물이면 블록으로 놓고, 횃불 같은 통과 블록이 있거나 플레이어 몸과 겹치면 아이템으로 떨어뜨린다.
 * NOTE: 플레이어 몸 안에 블록을 놓으면 갇혀 움직일 수 없어 아이템으로 바꾼다
 */
function landFallingBlock(fallingBlock, cellY) {
  const cell = { x: fallingBlock.x, y: cellY, z: fallingBlock.z };
  // 같은 칸에 먼저 놓인 단단한 블록이 있으면 그 위에 쌓는다 (같은 기둥이 한꺼번에 떨어질 때의 안전장치)
  while (isSolidBlock(cell.x, cell.y, cell.z)) cell.y++;
  if (isReplaceableCell(cell.x, cell.y, cell.z) && !isOverlappingPlayer(cell)) {
    setBlockQueued(cell, fallingBlock.blockType);
    return;
  }
  spawnDrop({ itemType: fallingBlock.blockType, count: 1 }, cell);
}

/** 쌓인 칸을 검사한다. 검사 중 새로 쌓인 칸(연쇄)도 한도까지 같은 프레임에 처리한다. */
function processPendingChecks() {
  let checkedCount = 0;
  while (pendingCells.size > 0 && checkedCount < CONFIG.MAX_FALL_CHECKS_PER_FRAME) {
    const cellsThisRound = pendingCells;
    pendingCells = new Map();
    for (const [key, cell] of cellsThisRound) {
      // PERF: 한도를 넘은 칸은 다음 프레임으로 미룬다 (긴 기둥이 무너져도 한 프레임이 길어지지 않게)
      if (checkedCount >= CONFIG.MAX_FALL_CHECKS_PER_FRAME) {
        pendingCells.set(key, cell);
        continue;
      }
      checkCell(cell);
      checkedCount++;
    }
  }
}

function updateFallingBlock(fallingBlock, dt) {
  // 청크가 지워진 곳에서는 바닥을 알 수 없으므로 멈춰 둔다
  if (!isChunkLoadedAt(fallingBlock)) return;
  fallingBlock.velocityY = Math.max(
    fallingBlock.velocityY - CONFIG.FALLING_BLOCK_GRAVITY * dt,
    -CONFIG.FALLING_BLOCK_MAX_SPEED
  );
  const nextCenterY = fallingBlock.centerY + fallingBlock.velocityY * dt;
  const landingCellY = findLandingCellY(fallingBlock, nextCenterY);
  if (landingCellY !== null) {
    landFallingBlock(fallingBlock, landingCellY);
    removeFallingBlock(fallingBlock);
    return;
  }
  fallingBlock.centerY = nextCenterY;
  fallingBlock.mesh.position.y = nextCenterY;
}

/** y 가 낮은 것부터. */
function compareByHeight(first, second) {
  return first.centerY - second.centerY;
}

/**
 * NOTE: 아래쪽 블록부터 움직인다. 위쪽부터 움직이면, 한 기둥이 같은 속도로 떨어질 때
 *       위 블록이 아직 놓이지 않은 아래 블록의 자리를 지나쳐 버려 같은 칸에 겹쳐 착지한다
 */
export function updateFallingBlocks(dt) {
  processPendingChecks();
  // 착지로 원래 배열이 줄어들므로 정렬한 복사본을 돈다
  const blocksBottomFirst = [...state.fallingBlocks].sort(compareByHeight);
  for (const fallingBlock of blocksBottomFirst) updateFallingBlock(fallingBlock, dt);
}

/** 월드를 새로 만들 때: 떨어지는 블록과 남은 검사를 버린다. */
export function clearFallingBlocks() {
  [...state.fallingBlocks].forEach(removeFallingBlock);
  pendingCells.clear();
}
