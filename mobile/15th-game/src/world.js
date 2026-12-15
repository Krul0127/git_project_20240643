/**
 * world.js
 * 역할: 블록 재질, 청크 생성·삭제·다시 그리기, 블록 조회·변경, 블록 조준(격자 레이캐스트).
 * 자연 지형 모양은 terrain.js, 좌표 변환은 coords.js, 청크 데이터는 chunk-data.js,
 * 청크 모양 만들기는 chunk-mesher.js 가 맡는다.
 */
import * as THREE from 'three';
import { CONFIG, BLOCK_TYPES, TEXTURE_FOLDER } from './config.js';
import { state } from './state.js';
import { scene } from './scene.js';
import {
  getBlockKey, parseBlockKey, getChunkKey, worldToBlockCoord, blockToChunkCoord,
} from './coords.js';
import { getTerrainHeight, fillColumn, addChunkTrees, addChunkDungeon } from './terrain.js';
import {
  createChunkData, getChunkBlock, setChunkBlock, isFluidType, isWaterType, isLavaType, WORLD_HEIGHT,
} from './chunk-data.js';
import { queueFluidUpdateAround } from './fluids.js';
import { queueFallCheckAround } from './falling-blocks.js';
import { queueFarmCheckAround } from './farming.js';
import { buildChunkGeometries } from './chunk-mesher.js';
import { computeChunkLight, getRegionIndex, skyLight, blockLight } from './lighting.js';
import { atlasTexture } from './block-atlas.js';

// 다른 모듈이 예전처럼 world.js 에서 가져다 쓸 수 있게 다시 내보낸다
export { getBlockKey, parseBlockKey, worldToBlockCoord } from './coords.js';
export { setWorldSeed, getTerrainHeight, createSeededRandom } from './terrain.js';

function getChunk(chunkX, chunkZ) {
  return state.loadedChunks.get(getChunkKey(chunkX, chunkZ));
}

function getChunkAtBlock(x, z) {
  return getChunk(blockToChunkCoord(x), blockToChunkCoord(z));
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

// 손에 든 블록·떨어진 아이템용 6면 재질. 물 재질은 청크 물 메시도 함께 쓴다
// PERF: 재질은 모든 청크가 공유한다. 청크를 지울 때 dispose 하면 다른 청크가 깨진다
const blockMaterialsByType = {};
for (const blockType of Object.keys(BLOCK_TYPES)) {
  // 흐르는 물·용암은 원천과 같은 재질을 쓴다 (원천이 BLOCK_TYPES 에서 먼저 나온다)
  const isFlowing = isFluidType(blockType) && BLOCK_TYPES[blockType].fluidLevel > 0;
  const sourceType = BLOCK_TYPES[blockType].fluidKind;
  blockMaterialsByType[blockType] = isFlowing ? blockMaterialsByType[sourceType] : createBlockMaterials(blockType);
}
/**
 * 청크용 재질에 빛 단계(light 속성)를 반영한다.
 * - 하늘빛: 해·주변광으로 밝아진 정도에 곱한다 → 동굴·지붕 아래가 어둡다. 낮/밤은 기존 조명이 맡는다
 * - 블록빛: 조명과 상관없이 따뜻한 색 밝기를 보장한다 → 밤에도 횃불 주변이 보인다
 * NOTE: three.js 기본 재질의 셰이더 중간에 코드를 끼워 넣는다. three 버전을 올리면 끼워 넣을 자리 이름을 확인한다
 */
function addLightLevelsToMaterial(material) {
  const blockLightColor = new THREE.Color(CONFIG.BLOCK_LIGHT_COLOR);
  const toGlsl = (value) => value.toFixed(4);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'attribute vec2 light;\nvarying vec2 vLightLevel;\n#include <common>')
      .replace('#include <begin_vertex>', 'vLightLevel = light;\n#include <begin_vertex>');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', 'varying vec2 vLightLevel;\n#include <common>')
      .replace('#include <aomap_fragment>', `
        float levelsBelowSky = (1.0 - vLightLevel.x) * ${toGlsl(CONFIG.MAX_LIGHT_LEVEL)};
        float skyBrightness = mix(${toGlsl(CONFIG.MIN_BRIGHTNESS)}, 1.0, pow(${toGlsl(CONFIG.LIGHT_FALLOFF)}, levelsBelowSky));
        reflectedLight.directDiffuse *= skyBrightness;
        reflectedLight.indirectDiffuse *= skyBrightness;
        float levelsBelowTorch = (1.0 - vLightLevel.y) * ${toGlsl(CONFIG.MAX_LIGHT_LEVEL)};
        float torchBrightness = vLightLevel.y > 0.0 ? pow(${toGlsl(CONFIG.LIGHT_FALLOFF)}, levelsBelowTorch) : 0.0;
        vec3 torchLight = diffuseColor.rgb * vec3(${toGlsl(blockLightColor.r)}, ${toGlsl(blockLightColor.g)}, ${toGlsl(blockLightColor.b)})
          * torchBrightness * ${toGlsl(CONFIG.BLOCK_LIGHT_INTENSITY)};
        reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, torchLight);
        #include <aomap_fragment>`);
  };
}

// 청크의 단단한 블록은 모두 아틀라스 재질 하나로 그린다. vertexColors 는 모서리 그림자(AO)
const chunkOpaqueMaterial = new THREE.MeshLambertMaterial({ map: atlasTexture, vertexColors: true });
addLightLevelsToMaterial(chunkOpaqueMaterial);
// 잡초·작물의 X자 판: 판 한 장을 앞뒤에서 다 보이게(DoubleSide) 하고, 그림의 투명한 부분은 잘라 내(alphaTest)
// 뒤 블록을 가리지 않게 한다. 잘라 내기라 반투명 정렬이 필요 없어 불투명처럼 그린다
const chunkPlantMaterial = new THREE.MeshLambertMaterial({
  map: atlasTexture, vertexColors: true, side: THREE.DoubleSide, alphaTest: CONFIG.PLANT_ALPHA_TEST,
});
addLightLevelsToMaterial(chunkPlantMaterial);

// ===== 블록 조회 =====
/** 빈칸이거나 청크가 없으면 null. */
export function getBlockType(x, y, z) {
  const chunk = getChunkAtBlock(x, z);
  if (!chunk) return null;
  return getChunkBlock(chunk, x, y, z);
}

/** 부딪히는 블록인가. 물과 횃불(isPassable)은 통과한다. */
export function isSolidBlock(x, y, z) {
  const blockType = getBlockType(x, y, z);
  return blockType !== null && !isFluidType(blockType) && !BLOCK_TYPES[blockType].isPassable;
}

/** 조준해서 캘 수 있는 블록인가. 횃불은 통과하지만 조준은 된다. */
function isTargetBlock(x, y, z) {
  const blockType = getBlockType(x, y, z);
  return blockType !== null && !isFluidType(blockType);
}

/** 잡초·작물(X자 판)인가. 조준은 되지만 뒤의 생물을 가리지는 않는다. */
function isPlantBlock(x, y, z) {
  const blockType = getBlockType(x, y, z);
  return blockType !== null && BLOCK_TYPES[blockType].shape === 'cross';
}

/** 물(원천·흐르는 물)인가. 용암은 아니다 (헤엄·낙하 안전 판정용). */
export function isWaterBlock(x, y, z) {
  return isWaterType(getBlockType(x, y, z));
}

/** 용암(원천·흐르는 용암)인가. */
export function isLavaBlock(x, y, z) {
  return isLavaType(getBlockType(x, y, z));
}

export function isChunkLoadedAt(position) {
  return Boolean(getChunkAtBlock(worldToBlockCoord(position.x), worldToBlockCoord(position.z)));
}

/**
 * (x, z) 에서 가장 높은 블록(물 포함)의 윗면 높이. 청크가 없으면 자연 지형으로 계산한다.
 * 몸이 통과하는 블록(잡초·작물·횃불)은 건너뛴다: 그 위가 아니라 그 아래 땅에 서야 한다
 */
export function getGroundY(x, z) {
  if (getChunkAtBlock(x, z)) {
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      const blockType = getBlockType(x, y, z);
      if (blockType !== null && !BLOCK_TYPES[blockType].isPassable) return y + 0.5;
    }
  }
  return Math.max(getTerrainHeight(x, z), CONFIG.WATER_LEVEL) - 0.5;
}

// ===== 청크 메시 =====
// 옆 청크가 다 생겨서 경계 면을 정리해야 하는 청크들 ("cx,cz" → 청크)
const remeshQueue = new Map();

function removeChunkMeshes(chunk) {
  for (const mesh of chunk.meshes) {
    scene.remove(mesh);
    // 청크마다 따로 만든 모양만 해제한다 (재질은 공유 자원)
    mesh.geometry.dispose();
  }
  chunk.meshes = [];
}

function addChunkMesh(chunk, geometry, material) {
  if (!geometry) return null;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(chunk.chunkX * CONFIG.CHUNK_SIZE, 0, chunk.chunkZ * CONFIG.CHUNK_SIZE);
  // PERF: 청크는 움직이지 않으므로 매 프레임 행렬을 다시 계산하지 않는다
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  scene.add(mesh);
  chunk.meshes.push(mesh);
  return mesh;
}

/**
 * 청크를 보이는 면만 담은 메시(단단한 블록 1개 + 풀 1개 + 물 1개)로 (다시) 만든다.
 * PERF: 청크당 그리기 호출이 많아야 3번이다 (풀·물이 없는 청크는 그 메시를 만들지 않는다)
 */
function buildChunkMeshes(chunk) {
  removeChunkMeshes(chunk);
  const getNeighborChunk = (offsetX, offsetZ) => getChunk(chunk.chunkX + offsetX, chunk.chunkZ + offsetZ);
  const { opaqueGeometry, waterGeometry, plantGeometry, hasMissingNeighbor } = buildChunkGeometries(chunk, getNeighborChunk);
  chunk.hasMissingNeighbor = hasMissingNeighbor;

  addChunkMesh(chunk, opaqueGeometry, chunkOpaqueMaterial);
  addChunkMesh(chunk, plantGeometry, chunkPlantMaterial);
  const waterMesh = addChunkMesh(chunk, waterGeometry, blockMaterialsByType.water);
  // 반투명은 불투명한 것들을 다 그린 뒤에 그려야 뒤 지형이 비친다
  if (waterMesh) waterMesh.renderOrder = 1;
}

/**
 * 한 칸의 빛 단계 (F3 디버그 화면용). 청크가 없으면 null.
 * NOTE: 빛은 청크에 저장하지 않고 메시를 만들 때만 계산하므로 여기서 그 청크 둘레를 다시 계산한다.
 * PERF: 청크 하나를 다시 그리는 것만큼 든다. 매 프레임이 아니라 가끔만 부른다
 * @returns {{sky:number, block:number}|null}
 */
export function getLightLevelsAt(x, y, z) {
  const chunk = getChunkAtBlock(x, z);
  if (!chunk || y < 0 || y >= WORLD_HEIGHT) return null;
  const getNeighborChunk = (offsetX, offsetZ) => getChunk(chunk.chunkX + offsetX, chunk.chunkZ + offsetZ);
  computeChunkLight(chunk, getNeighborChunk);
  const cellIndex = getRegionIndex(x - chunk.chunkX * CONFIG.CHUNK_SIZE, y, z - chunk.chunkZ * CONFIG.CHUNK_SIZE);
  return { sky: skyLight[cellIndex], block: blockLight[cellIndex] };
}

const NEIGHBOR_OFFSETS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

function hasAllNeighbors(chunk) {
  return NEIGHBOR_OFFSETS.every(([dx, dz]) => getChunk(chunk.chunkX + dx, chunk.chunkZ + dz));
}

/**
 * 새 청크가 생기면, 옆 청크 중 "옆이 비어 있던 채로 그린" 것이 이제 다 채워졌는지 보고 다시 그리기 목록에 넣는다.
 * NOTE: 옆 청크가 생길 때마다 다시 그리면 청크 하나를 최대 9번 그린다. 다 채워졌을 때 한 번만 다시 그린다
 */
function queueNeighborRemesh(chunkX, chunkZ) {
  for (const [dx, dz] of NEIGHBOR_OFFSETS) {
    const neighborChunk = getChunk(chunkX + dx, chunkZ + dz);
    if (!neighborChunk || !neighborChunk.hasMissingNeighbor) continue;
    if (hasAllNeighbors(neighborChunk)) remeshQueue.set(getChunkKey(chunkX + dx, chunkZ + dz), neighborChunk);
  }
}

function applyChangedBlocks(chunk) {
  for (const [key, blockType] of state.changedBlocks) {
    const { x, y, z } = parseBlockKey(key);
    if (blockToChunkCoord(x) !== chunk.chunkX || blockToChunkCoord(z) !== chunk.chunkZ) continue;
    setChunkBlock(chunk, x, y, z, blockType);
  }
}

/**
 * 청크 생성: 자연 지형(바이옴·동굴·광석) → 물 → 나무 → 지하 돌방 → 플레이어 변경 적용 → 메시.
 */
function createChunk(chunkX, chunkZ) {
  const chunk = createChunkData(chunkX, chunkZ);
  const startX = chunkX * CONFIG.CHUNK_SIZE;
  const startZ = chunkZ * CONFIG.CHUNK_SIZE;

  for (let x = startX; x < startX + CONFIG.CHUNK_SIZE; x++) {
    for (let z = startZ; z < startZ + CONFIG.CHUNK_SIZE; z++) {
      fillColumn(chunk, x, z);
    }
  }
  addChunkTrees(chunk, startX, startZ);
  addChunkDungeon(chunk, chunkX, chunkZ);
  applyChangedBlocks(chunk);
  // NOTE: 맵에 먼저 등록해야 옆 청크를 다시 그릴 때 이 청크를 찾는다
  state.loadedChunks.set(getChunkKey(chunkX, chunkZ), chunk);
  buildChunkMeshes(chunk);
  queueNeighborRemesh(chunkX, chunkZ);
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

/**
 * 렌더 거리 + 여유분보다 먼 청크를 지운다.
 * NOTE: 경계에서 앞뒤로 움직일 때 같은 청크를 지웠다 만들었다 반복하지 않도록 여유분을 둔다
 */
function removeFarChunks(centerX, centerZ, renderDistance) {
  const unloadDistance = renderDistance + CONFIG.CHUNK_UNLOAD_MARGIN;
  for (const [chunkKey, chunk] of state.loadedChunks) {
    const isFar = Math.abs(chunk.chunkX - centerX) > unloadDistance
      || Math.abs(chunk.chunkZ - centerZ) > unloadDistance;
    if (!isFar) continue;
    removeChunkMeshes(chunk);
    state.loadedChunks.delete(chunkKey);
    remeshQueue.delete(chunkKey);
  }
}

function getPlayerChunkCoord() {
  const { position } = state.player;
  return {
    centerX: blockToChunkCoord(worldToBlockCoord(position.x)),
    centerZ: blockToChunkCoord(worldToBlockCoord(position.z)),
  };
}

/**
 * 시간이 남는 동안 다시 그릴 청크를 먼저 그리고, 가까운 청크부터 새로 만든다.
 * PERF: 청크 생성은 몇 ms 걸린다. 개수가 아니라 시간으로 끊어야 느린 컴퓨터에서도 프레임이 끊기지 않는다
 */
function buildChunksWithinBudget(centerX, centerZ, loadDistance, budgetMs) {
  const deadline = performance.now() + budgetMs;
  // 다시 그리기를 먼저 한다: 블록을 놓은 뒤 옆 청크 빛이 늦게 바뀌면 어색하다
  for (const [chunkKey, chunk] of remeshQueue) {
    if (performance.now() >= deadline) return;
    remeshQueue.delete(chunkKey);
    buildChunkMeshes(chunk);
  }
  for (const missingChunk of getMissingChunks(centerX, centerZ, loadDistance)) {
    if (performance.now() >= deadline) return;
    createChunk(missingChunk.chunkX, missingChunk.chunkZ);
  }
}

/**
 * 플레이어 주변 청크를 budgetMs 동안 만들고, 먼 청크를 지운다.
 * @param {number} budgetMs - 이번 프레임에 청크 생성에 쓸 시간. 0 이면 지우기만 한다
 */
export function updateChunks(budgetMs) {
  const { centerX, centerZ } = getPlayerChunkCoord();
  const { renderDistance } = state.settings;
  if (budgetMs > 0) buildChunksWithinBudget(centerX, centerZ, renderDistance, budgetMs);
  removeFarChunks(centerX, centerZ, renderDistance);
}

/**
 * 시작·재시작 때 발밑 주변 청크만 한 번에 만든다 (발밑 땅이 없으면 안 되므로).
 * 나머지는 updateChunks 가 프레임마다 나눠 만든다. 한꺼번에 만들면 렌더 거리 12 에서 몇 초 멈춘다
 */
export function loadAllNearbyChunks() {
  const { centerX, centerZ } = getPlayerChunkCoord();
  const loadDistance = Math.min(CONFIG.SPAWN_LOAD_DISTANCE, state.settings.renderDistance);
  buildChunksWithinBudget(centerX, centerZ, loadDistance, Infinity);
}

/** 주변 8청크를 나중에 다시 그리도록 줄 세운다 (빛은 15칸까지 퍼지므로). */
function queueNeighborChunksRemesh(chunk, exceptChunks) {
  for (const [dx, dz] of NEIGHBOR_OFFSETS) {
    const neighborChunk = getChunk(chunk.chunkX + dx, chunk.chunkZ + dz);
    if (neighborChunk && !exceptChunks.has(neighborChunk)) {
      remeshQueue.set(getChunkKey(neighborChunk.chunkX, neighborChunk.chunkZ), neighborChunk);
    }
  }
}

/** 블록 데이터만 바꾸고 변경 기록에 남긴다. 바꿨으면 그 청크, 못 바꿨으면 null. */
function writeBlock(position, blockType) {
  const { x, y, z } = position;
  const chunk = getChunkAtBlock(x, z);
  if (!chunk || y < 0 || y >= WORLD_HEIGHT) return null;
  setChunkBlock(chunk, x, y, z, blockType);
  state.changedBlocks.set(getBlockKey(x, y, z), blockType);
  queueFluidUpdateAround(position);
  queueFallCheckAround(position);
  queueFarmCheckAround(position);
  return chunk;
}

/**
 * 한꺼번에 여러 칸이 바뀌는 블록(물 흐름·떨어지는 모래). 바로 저장·다시 그리지 않고,
 * 다시 그리기는 줄에 세우고 저장은 자동 저장에 맡긴다.
 * PERF: setBlock 처럼 칸마다 5청크를 바로 다시 그리면 물이 퍼지거나 기둥이 무너질 때 프레임이 크게 끊긴다
 */
export function setBlockQueued(position, blockType) {
  const chunk = writeBlock(position, blockType);
  if (!chunk) return;
  remeshQueue.set(getChunkKey(chunk.chunkX, chunk.chunkZ), chunk);
  queueNeighborChunksRemesh(chunk, new Set([chunk]));
}

/** 물이 흘러 바뀐 블록 (fluids.js). */
export function setFluidBlock(position, blockType) {
  setBlockQueued(position, blockType);
}

/**
 * 블록을 바꾸고(null 이면 파괴) 저장 대기로 표시한다. 빛이 바뀔 수 있는 주변 청크도 다시 그린다.
 */
export function setBlock(position, blockType) {
  const { x, z } = position;
  const chunk = writeBlock(position, blockType);
  if (!chunk) return;

  // 이 청크와, 맞닿은 면이 바뀌는 옆 청크는 바로 다시 그린다 (안 그러면 한 프레임 구멍이 보인다)
  const immediateChunks = new Set([chunk]);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const neighborChunk = getChunkAtBlock(x + dx, z + dz);
    if (neighborChunk) immediateChunks.add(neighborChunk);
  }
  immediateChunks.forEach(buildChunkMeshes);
  // 나머지 주변 청크는 다음 프레임들에 나눠 다시 그린다
  queueNeighborChunksRemesh(chunk, immediateChunks);
}

/** 손에 든 블록·떨어진 아이템을 그릴 때 쓰는 공유 재질. */
export function getBlockMaterials(blockType) {
  return blockMaterialsByType[blockType];
}

/**
 * 격자를 한 칸씩 따라가며 처음 만나는 블록(물 제외)을 찾는다 (Amanatides–Woo DDA).
 * PERF: Three.js Raycaster 로 청크 메시의 삼각형 수만 개를 검사하면 매 프레임 쓰기엔 느리다.
 *       격자 걷기는 사거리 5칸이면 많아야 15칸만 확인한다.
 * @param {THREE.Vector3} origin - 시작점 (카메라)
 * @param {THREE.Vector3} direction - 길이 1 방향
 * @param {number} maxDistance - 최대 거리
 * @returns {{block: object, normal: object, distance: number}|null} normal 은 맞은 면의 바깥 방향
 */
// PERF: 조준은 매 프레임 한다. 격자 걷기용 객체를 매번 만들지 않고 덮어쓴다 (돌려주는 결과만 새로 만든다)
const rayPosition = { x: 0, y: 0, z: 0 };
const rayStep = { x: 0, y: 0, z: 0 };
const rayDelta = { x: 0, y: 0, z: 0 };
const rayMax = { x: 0, y: 0, z: 0 };
const RAY_AXES = ['x', 'y', 'z'];

export function raycastBlocks(origin, direction, maxDistance, { skipsPlants = false } = {}) {
  const position = rayPosition;
  const step = rayStep;
  const tDelta = rayDelta;
  const tMax = rayMax;
  position.x = worldToBlockCoord(origin.x);
  position.y = worldToBlockCoord(origin.y);
  position.z = worldToBlockCoord(origin.z);
  for (const axis of RAY_AXES) {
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
    if (isTargetBlock(position.x, position.y, position.z)) {
      if (skipsPlants && isPlantBlock(position.x, position.y, position.z)) continue;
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
  remeshQueue.clear();
}
