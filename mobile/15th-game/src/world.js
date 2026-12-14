/**
 * world.js
 * 역할: 블록 재질, 청크 생성·삭제, 블록 조회·변경, 블록 조준(격자 레이캐스트).
 * 자연 지형 모양은 terrain.js, 좌표 변환은 coords.js 가 맡는다.
 */
import * as THREE from 'three';
import { CONFIG, BLOCK_TYPES, TEXTURE_FOLDER } from './config.js';
import { state } from './state.js';
import { scene } from './scene.js';
import { saveGame } from './storage.js';
import {
  getBlockKey, parseBlockKey, getChunkKey, worldToBlockCoord, blockToChunkCoord,
} from './coords.js';
import { getTerrainHeight, fillColumn, addChunkTrees } from './terrain.js';

// 다른 모듈이 예전처럼 world.js 에서 가져다 쓸 수 있게 다시 내보낸다
export { getBlockKey, parseBlockKey, worldToBlockCoord } from './coords.js';
export { setWorldSeed, getTerrainHeight, createSeededRandom } from './terrain.js';

function getChunkAtBlock(x, z) {
  return state.loadedChunks.get(getChunkKey(blockToChunkCoord(x), blockToChunkCoord(z)));
}

// ===== 재질 =====
const textureLoader = new THREE.TextureLoader();
const materialByCacheKey = new Map();

/**
 * 텍스처 재질을 돌려준다. 이미지가 도착하기 전·실패 시에는 기본 색으로 보인다.
 */
function getTextureMaterial(fileName, fallbackColor) {
  const cacheKey = `${fileName}:${fallbackColor}`;
  if (materialByCacheKey.has(cacheKey)) return materialByCacheKey.get(cacheKey);

  const material = new THREE.MeshLambertMaterial({ color: fallbackColor });
  textureLoader.load(
    TEXTURE_FOLDER + fileName,
    (texture) => {
      // 16px 그림을 키울 때 흐려지지 않게 한다
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      material.map = texture;
      // 최종 색 = 바탕색 × 텍스처이므로 흰색으로 바꿔야 그림 색 그대로 나온다
      material.color.set(0xffffff);
      material.needsUpdate = true;
    },
    undefined,
    (error) => console.warn(`텍스처를 불러오지 못해 기본 색으로 표시합니다: ${fileName}`, error)
  );
  materialByCacheKey.set(cacheKey, material);
  return material;
}

/**
 * 블록 종류의 6면 재질. BoxGeometry 면 순서는 [+x, -x, +y, -y, +z, -z].
 */
function createBlockMaterials(blockType) {
  const info = BLOCK_TYPES[blockType];
  if (blockType === 'water') {
    // depthWrite 를 끄지 않으면 물 뒤쪽 물면이 가려져 호수가 얼룩덜룩해진다
    return new THREE.MeshLambertMaterial({
      color: info.color,
      transparent: true,
      opacity: CONFIG.WATER_OPACITY,
      depthWrite: false,
    });
  }
  const top = getTextureMaterial(info.top, info.color);
  const side = getTextureMaterial(info.side, info.color);
  const bottom = getTextureMaterial(info.bottom, info.color);
  return [side, side, top, bottom, side, side];
}

// PERF: 재질과 모양은 모든 청크가 공유한다. 청크를 지울 때 dispose 하면 다른 청크가 깨진다
const blockMaterialsByType = {};
for (const blockType of Object.keys(BLOCK_TYPES)) {
  blockMaterialsByType[blockType] = createBlockMaterials(blockType);
}
const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
const tempMatrix = new THREE.Matrix4();

// ===== 블록 조회 =====
/** 빈칸이거나 청크가 없으면 null. */
export function getBlockType(x, y, z) {
  const chunk = getChunkAtBlock(x, z);
  if (!chunk) return null;
  return chunk.blockTypeByKey.get(getBlockKey(x, y, z)) ?? null;
}

/** 부딪히는 블록인가. 물은 통과한다. */
export function isSolidBlock(x, y, z) {
  const blockType = getBlockType(x, y, z);
  return blockType !== null && blockType !== 'water';
}

export function isWaterBlock(x, y, z) {
  return getBlockType(x, y, z) === 'water';
}

export function isChunkLoadedAt(position) {
  return Boolean(getChunkAtBlock(worldToBlockCoord(position.x), worldToBlockCoord(position.z)));
}

/**
 * (x, z) 에서 가장 높은 블록(물 포함)의 윗면 높이. 청크가 없으면 자연 지형으로 계산한다.
 */
export function getGroundY(x, z) {
  if (getChunkAtBlock(x, z)) {
    for (let y = CONFIG.MAX_BUILD_HEIGHT; y >= 0; y--) {
      if (getBlockType(x, y, z) !== null) return y + 0.5;
    }
  }
  return Math.max(getTerrainHeight(x, z), CONFIG.WATER_LEVEL) - 0.5;
}

// ===== 청크 메시 =====
/**
 * 그려야 하는 블록인가. 단단한 블록은 빈칸·물과 닿은 면이 있을 때,
 * 물은 공기와 닿은 면이 있을 때만 그린다.
 * PERF: 사방이 막힌 블록을 빼면 그릴 블록 수가 10분의 1 이하로 준다
 */
function shouldRenderBlock(x, y, z, blockType) {
  const neighborOffsets = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const [dx, dy, dz] of neighborOffsets) {
    if (y + dy < 0) continue;
    const neighborType = getBlockType(x + dx, y + dy, z + dz);
    const isNeighborOpen = blockType === 'water'
      ? neighborType === null
      : neighborType === null || neighborType === 'water';
    if (isNeighborOpen) return true;
  }
  return false;
}

function removeChunkMeshes(chunk) {
  for (const mesh of chunk.meshes) {
    scene.remove(mesh);
    // 인스턴스 위치 버퍼만 해제한다 (모양·재질은 공유 자원)
    mesh.dispose();
  }
  chunk.meshes = [];
}

/**
 * 청크를 블록 종류별 InstancedMesh 로 (다시) 만든다.
 * PERF: 블록마다 Mesh 를 만들면 draw call 이 수만 개가 된다. 종류별로 묶으면 청크당 몇 개뿐이다
 */
function buildChunkMeshes(chunk) {
  removeChunkMeshes(chunk);

  const positionsByType = new Map();
  for (const [key, blockType] of chunk.blockTypeByKey) {
    const position = parseBlockKey(key);
    if (!shouldRenderBlock(position.x, position.y, position.z, blockType)) continue;
    if (!positionsByType.has(blockType)) positionsByType.set(blockType, []);
    positionsByType.get(blockType).push(position);
  }

  for (const [blockType, positions] of positionsByType) {
    const mesh = new THREE.InstancedMesh(blockGeometry, blockMaterialsByType[blockType], positions.length);
    positions.forEach((position, index) => {
      tempMatrix.makeTranslation(position.x, position.y, position.z);
      mesh.setMatrixAt(index, tempMatrix);
    });
    mesh.computeBoundingSphere();
    mesh.userData.isWater = blockType === 'water';
    // 반투명은 불투명한 것들을 다 그린 뒤에 그려야 뒤 지형이 비친다
    if (mesh.userData.isWater) mesh.renderOrder = 1;
    scene.add(mesh);
    chunk.meshes.push(mesh);
  }
}

function applyChangedBlocks(chunk) {
  for (const [key, blockType] of state.changedBlocks) {
    const { x, z } = parseBlockKey(key);
    if (blockToChunkCoord(x) !== chunk.chunkX || blockToChunkCoord(z) !== chunk.chunkZ) continue;
    if (blockType === null) {
      chunk.blockTypeByKey.delete(key);
    } else {
      chunk.blockTypeByKey.set(key, blockType);
    }
  }
}

/**
 * 청크 생성: 자연 지형(바이옴·동굴·광석) → 물 → 나무 → 플레이어 변경 적용 → 메시.
 */
function createChunk(chunkX, chunkZ) {
  const chunk = { chunkX, chunkZ, blockTypeByKey: new Map(), meshes: [] };
  const startX = chunkX * CONFIG.CHUNK_SIZE;
  const startZ = chunkZ * CONFIG.CHUNK_SIZE;

  for (let x = startX; x < startX + CONFIG.CHUNK_SIZE; x++) {
    for (let z = startZ; z < startZ + CONFIG.CHUNK_SIZE; z++) {
      fillColumn(chunk, x, z);
    }
  }
  addChunkTrees(chunk, startX, startZ);
  applyChangedBlocks(chunk);
  // NOTE: 맵에 먼저 등록해야 메시를 만들 때 getBlockType 이 이 청크를 찾는다
  state.loadedChunks.set(getChunkKey(chunkX, chunkZ), chunk);
  buildChunkMeshes(chunk);
}

/**
 * 렌더 거리 안에서 아직 없는 청크를 가까운 순으로.
 */
function getMissingChunks(centerX, centerZ, renderDistance) {
  const missingChunks = [];
  for (let dx = -renderDistance; dx <= renderDistance; dx++) {
    for (let dz = -renderDistance; dz <= renderDistance; dz++) {
      if (state.loadedChunks.has(getChunkKey(centerX + dx, centerZ + dz))) continue;
      missingChunks.push({ chunkX: centerX + dx, chunkZ: centerZ + dz, distance: Math.hypot(dx, dz) });
    }
  }
  return missingChunks.sort((a, b) => a.distance - b.distance);
}

function removeFarChunks(centerX, centerZ, renderDistance) {
  for (const [chunkKey, chunk] of state.loadedChunks) {
    const isFar = Math.abs(chunk.chunkX - centerX) > renderDistance
      || Math.abs(chunk.chunkZ - centerZ) > renderDistance;
    if (!isFar) continue;
    removeChunkMeshes(chunk);
    state.loadedChunks.delete(chunkKey);
  }
}

/**
 * 플레이어 주변 청크를 최대 maxCreateCount 개 만들고, 먼 청크를 지운다.
 */
export function updateChunks(maxCreateCount) {
  const { position } = state.player;
  const centerX = blockToChunkCoord(worldToBlockCoord(position.x));
  const centerZ = blockToChunkCoord(worldToBlockCoord(position.z));
  const { renderDistance } = state.settings;

  const missingChunks = getMissingChunks(centerX, centerZ, renderDistance);
  const createCount = Math.min(maxCreateCount, missingChunks.length);
  for (let i = 0; i < createCount; i++) {
    createChunk(missingChunks[i].chunkX, missingChunks[i].chunkZ);
  }
  removeFarChunks(centerX, centerZ, renderDistance);
}

/** 시작·재시작 때 렌더 거리 안 청크를 한 번에 만든다 (발밑 땅이 없으면 안 되므로). */
export function loadAllNearbyChunks() {
  updateChunks(Infinity);
}

/**
 * 블록을 바꾸고(null 이면 파괴) 저장한다. 경계 블록이면 옆 청크도 다시 그린다.
 */
export function setBlock(position, blockType) {
  const { x, y, z } = position;
  const chunk = getChunkAtBlock(x, z);
  if (!chunk) return;
  const key = getBlockKey(x, y, z);

  if (blockType === null) {
    chunk.blockTypeByKey.delete(key);
  } else {
    chunk.blockTypeByKey.set(key, blockType);
  }
  state.changedBlocks.set(key, blockType);
  saveGame();

  // 옆 청크의 블록 면이 새로 드러나거나 가려질 수 있다
  const affectedChunks = new Set();
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const neighborChunk = getChunkAtBlock(x + dx, z + dz);
    if (neighborChunk) affectedChunks.add(neighborChunk);
  }
  affectedChunks.forEach(buildChunkMeshes);
}

/** 손에 든 블록을 그릴 때 쓰는 공유 재질. */
export function getBlockMaterials(blockType) {
  return blockMaterialsByType[blockType];
}

/**
 * 격자를 한 칸씩 따라가며 처음 만나는 단단한 블록을 찾는다 (Amanatides–Woo DDA).
 * PERF: Three.js Raycaster 로 InstancedMesh 수만 개를 검사하면 매 프레임 쓰기엔 느리다.
 *       격자 걷기는 사거리 5칸이면 많아야 15칸만 확인한다.
 * @param {THREE.Vector3} origin - 시작점 (카메라)
 * @param {THREE.Vector3} direction - 길이 1 방향
 * @param {number} maxDistance - 최대 거리
 * @returns {{block: object, normal: object, distance: number}|null} normal 은 맞은 면의 바깥 방향
 */
export function raycastBlocks(origin, direction, maxDistance) {
  const position = {
    x: worldToBlockCoord(origin.x),
    y: worldToBlockCoord(origin.y),
    z: worldToBlockCoord(origin.z),
  };
  const step = {};
  const tDelta = {};
  const tMax = {};
  for (const axis of ['x', 'y', 'z']) {
    step[axis] = Math.sign(direction[axis]);
    if (step[axis] === 0) {
      tDelta[axis] = Infinity;
      tMax[axis] = Infinity;
      continue;
    }
    tDelta[axis] = Math.abs(1 / direction[axis]);
    // 블록 경계는 정수 ± 0.5 에 있다
    const boundary = position[axis] + step[axis] * 0.5;
    tMax[axis] = (boundary - origin[axis]) / direction[axis];
  }

  for (;;) {
    let axis = 'x';
    if (tMax.y < tMax[axis]) axis = 'y';
    if (tMax.z < tMax[axis]) axis = 'z';
    const distance = tMax[axis];
    if (distance > maxDistance) return null;
    position[axis] += step[axis];
    tMax[axis] += tDelta[axis];
    if (isSolidBlock(position.x, position.y, position.z)) {
      const normal = { x: 0, y: 0, z: 0 };
      normal[axis] = -step[axis];
      return { block: { ...position }, normal, distance };
    }
  }
}

/**
 * 변경 기록과 청크를 모두 지운다. 다음 updateChunks 에서 자연 지형으로 다시 생긴다.
 */
export function resetWorld() {
  state.changedBlocks.clear();
  for (const chunk of state.loadedChunks.values()) removeChunkMeshes(chunk);
  state.loadedChunks.clear();
}
