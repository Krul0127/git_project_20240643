/**
 * chunk-mesher.js
 * 역할: 청크 블록 데이터로 "보이는 면만" 담은 모양(BufferGeometry)을 만든다.
 *       꼭짓점마다 모서리 그림자(AO, color)와 빛 단계(light = 하늘빛, 블록빛)를 담는다.
 * PERF: 블록 하나를 정육면체 통째로 그리면 땅속에 묻힌 면까지 그린다.
 *       공기·물과 닿은 면만 모으면 그릴 면이 몇 분의 1로 준다.
 * 블록·빛은 lighting.js 가 채운 영역 배열(주변 8청크 포함)에서 읽는다.
 * 잡초·작물(shape 'cross')은 X자로 엇갈린 판 두 장을 따로 모은다: 양면·투명 잘라 내기 재질이 따로 필요해서.
 */
import * as THREE from 'three';
import { CONFIG, BLOCK_TYPES, MAX_FLOW_LEVEL, MAX_LAVA_FLOW_LEVEL } from './config.js';
import {
  EMPTY_BLOCK_ID, FLUID_LEVEL_BY_ID, FLUID_KIND_BY_ID, FLUID_KIND, BLOCK_TYPE_BY_ID,
} from './chunk-data.js';
import { getAtlasTileRect } from './block-atlas.js';
import {
  computeChunkLight, getRegionIndex, regionIds, skyLight, blockLight,
  REGION_SIZE, LAYER_SIZE, BELOW_WORLD_ID,
} from './lighting.js';

const CHUNK_SIZE = CONFIG.CHUNK_SIZE;
const MAX_LIGHT = CONFIG.MAX_LIGHT_LEVEL;

// 정육면체가 아닌 블록의 크기 (블록 한 칸 = 1). 바닥에 붙어 선다
const SHAPE_SIZES = {
  torch: { width: 2 / 16, height: 10 / 16 },
  bed: { width: 1, height: 9 / 16 },
  farmland: { width: 1, height: 15 / 16 },
};

const isOpaqueById = new Uint8Array(256);
const shapeById = BLOCK_TYPE_BY_ID.map((blockType) => (blockType ? SHAPE_SIZES[BLOCK_TYPES[blockType].shape] ?? null : null));
const isCrossById = new Uint8Array(256);
for (let id = 1; id < BLOCK_TYPE_BY_ID.length; id++) {
  isCrossById[id] = BLOCK_TYPES[BLOCK_TYPE_BY_ID[id]].shape === 'cross' ? 1 : 0;
  isOpaqueById[id] = FLUID_LEVEL_BY_ID[id] >= 0 || shapeById[id] || isCrossById[id] ? 0 : 1;
}
// 월드 바닥 아랫면은 아무도 볼 수 없으니 막힌 것으로 본다
isOpaqueById[BELOW_WORLD_ID] = 1;

/** 영역 배열에서 (dx, dy, dz) 만큼 떨어진 칸의 번호 차이. */
function getIndexDelta([dx, dy, dz]) {
  return dy * LAYER_SIZE + dz * REGION_SIZE + dx;
}

// ===== 면 정의 =====
/**
 * 면마다 바깥 방향과 네 꼭짓점(블록 중심 기준). 꼭짓점은 바깥에서 볼 때 왼쪽 아래부터 반시계 방향이라
 * UV (0,0) (1,0) (1,1) (0,1) 을 차례로 붙이면 옆면 그림의 위쪽이 하늘을 향한다.
 */
const FACES = [
  { normal: [1, 0, 0], tile: 'side', corners: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]] },
  { normal: [-1, 0, 0], tile: 'side', corners: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]] },
  { normal: [0, 1, 0], tile: 'top', corners: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]] },
  { normal: [0, -1, 0], tile: 'bottom', corners: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] },
  { normal: [0, 0, 1], tile: 'side', corners: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
  { normal: [0, 0, -1], tile: 'side', corners: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]] },
];
const BOTTOM_FACE_INDEX = FACES.findIndex((face) => face.normal[1] === -1);
const TOP_FACE_INDEX = FACES.findIndex((face) => face.normal[1] === 1);

/**
 * 꼭짓점 그림자·빛을 정할 때 볼 세 칸(옆1, 옆2, 대각선)의 블록 중심 기준 위치. 모두 면 바깥쪽 층에 있다.
 * 꼭짓점 좌표의 부호가 곧 그 꼭짓점이 향한 쪽이다.
 */
function getCornerNeighborOffsets(normal, corner) {
  const cornerOffset = corner.map((value, axis) => (normal[axis] !== 0 ? normal[axis] : Math.sign(value)));
  const tangentAxes = [0, 1, 2].filter((axis) => normal[axis] === 0);
  const side1 = [...cornerOffset];
  side1[tangentAxes[1]] = normal[tangentAxes[1]];
  const side2 = [...cornerOffset];
  side2[tangentAxes[0]] = normal[tangentAxes[0]];
  return { side1, side2, cornerOffset };
}

function subtractCorners(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

// PERF: 이웃 칸은 좌표 계산 없이 "칸 번호 + 차이" 로 바로 읽도록 차이를 미리 구해 둔다.
//       차이는 면 바깥 칸(블록 칸 + neighborDelta) 기준이다
for (const face of FACES) {
  face.neighborDelta = getIndexDelta(face.normal);
  face.cornerDeltas = face.corners.map((corner) => {
    const { side1, side2, cornerOffset } = getCornerNeighborOffsets(face.normal, corner);
    return {
      side1: getIndexDelta(side1) - face.neighborDelta,
      side2: getIndexDelta(side2) - face.neighborDelta,
      corner: getIndexDelta(cornerOffset) - face.neighborDelta,
    };
  });
  // 그림의 가로(u)·세로(v) 방향. 모양이 작은 블록은 이 방향으로 투영해 그림의 해당 부분만 붙인다
  face.uDirection = subtractCorners(face.corners[1], face.corners[0]);
  face.vDirection = subtractCorners(face.corners[3], face.corners[0]);
}

// 그림자 단계(0 = 가장 어두움 ~ 3 = 가려지지 않음)별 밝기
const AO_BRIGHTNESS = [0, 1, 2, 3].map((level) => 1 - CONFIG.AO_STRENGTH * (3 - level) / 3);

// 블록 번호 → 면별 아틀라스 UV 범위 (물은 단색 재질이라 없음)
const tileRectsById = BLOCK_TYPE_BY_ID.map((blockType) => {
  const info = blockType ? BLOCK_TYPES[blockType] : null;
  if (!info || !info.top) return null;
  return FACES.map((face) => getAtlasTileRect(info[face.tile]));
});

// ===== 꼭짓점 값 =====
function isOpaqueAt(index) {
  return isOpaqueById[regionIds[index]] === 1;
}

/** 꼭짓점 그림자 단계. 옆 두 칸이 모두 막혔으면 대각선과 상관없이 가장 어둡다. */
function getAoLevel(outsideIndex, cornerDelta) {
  const side1 = isOpaqueAt(outsideIndex + cornerDelta.side1) ? 1 : 0;
  const side2 = isOpaqueAt(outsideIndex + cornerDelta.side2) ? 1 : 0;
  if (side1 && side2) return 0;
  const corner = isOpaqueAt(outsideIndex + cornerDelta.corner) ? 1 : 0;
  return 3 - (side1 + side2 + corner);
}

/** 막히지 않은 칸이면 빛을 합에 더한다. */
function addLightSample(sums, index) {
  if (isOpaqueAt(index)) return;
  sums.sky += skyLight[index];
  sums.block += blockLight[index];
  sums.count += 1;
}

const lightSums = { sky: 0, block: 0, count: 0 };

/**
 * 꼭짓점의 빛을 버퍼에 쓴다: 면 바깥쪽 네 칸(정면, 옆1, 옆2, 대각선) 중 막히지 않은 칸의 평균.
 * 정면 칸은 면이 보이는 이상 막혀 있지 않으므로 늘 넣는다. 경계가 부드럽게 이어진다.
 */
function writeSmoothLight(buffers, vertexIndex, outsideIndex, cornerDelta) {
  lightSums.sky = skyLight[outsideIndex];
  lightSums.block = blockLight[outsideIndex];
  lightSums.count = 1;
  addLightSample(lightSums, outsideIndex + cornerDelta.side1);
  addLightSample(lightSums, outsideIndex + cornerDelta.side2);
  addLightSample(lightSums, outsideIndex + cornerDelta.corner);
  const scale = lightSums.count * MAX_LIGHT;
  buffers.lights[vertexIndex * 2] = lightSums.sky / scale;
  buffers.lights[vertexIndex * 2 + 1] = lightSums.block / scale;
}

/** 블록 중심 기준 꼭짓점을 모양 크기에 맞춘다. 모양 블록은 바닥 가운데에 선다. */
function getShapedCorner(corner, shape) {
  if (!shape) return corner;
  return [corner[0] * shape.width, -0.5 + (corner[1] + 0.5) * shape.height, corner[2] * shape.width];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

// ===== 면 쌓기 =====
/**
 * 꼭짓점 버퍼. 늘어날 때만 두 배로 키운다.
 * PERF: 일반 배열에 push 하면 메시 만들기 시간의 절반이 배열을 늘리는 데 쓰였다.
 *       한 번에 한 청크씩만 만드므로 세 벌(불투명·물·풀)을 만들어 계속 다시 쓴다
 */
const INITIAL_VERTEX_CAPACITY = 16384;

function createFaceBuffers() {
  return { capacity: 0, vertexCount: 0, indexCount: 0 };
}

function allocateFaceBuffers(buffers, capacity) {
  const old = { ...buffers };
  buffers.capacity = capacity;
  buffers.positions = new Float32Array(capacity * 3);
  buffers.normals = new Float32Array(capacity * 3);
  buffers.uvs = new Float32Array(capacity * 2);
  buffers.colors = new Float32Array(capacity * 3);
  buffers.lights = new Float32Array(capacity * 2);
  // 사각형 하나 = 꼭짓점 4개, 번호 6개
  buffers.indices = new Uint32Array(capacity * 1.5);
  if (old.capacity === 0) return;
  for (const name of ['positions', 'normals', 'uvs', 'colors', 'lights', 'indices']) buffers[name].set(old[name]);
}

function ensureQuadCapacity(buffers) {
  if (buffers.vertexCount + 4 <= buffers.capacity) return;
  allocateFaceBuffers(buffers, Math.max(INITIAL_VERTEX_CAPACITY, buffers.capacity * 2));
}

const opaqueBuffers = createFaceBuffers();
const waterBuffers = createFaceBuffers();
const plantBuffers = createFaceBuffers();

function writePositionAndNormal(buffers, vertexIndex, x, y, z, normal) {
  buffers.positions[vertexIndex * 3] = x;
  buffers.positions[vertexIndex * 3 + 1] = y;
  buffers.positions[vertexIndex * 3 + 2] = z;
  buffers.normals[vertexIndex * 3] = normal[0];
  buffers.normals[vertexIndex * 3 + 1] = normal[1];
  buffers.normals[vertexIndex * 3 + 2] = normal[2];
}

function writeQuadIndices(buffers, aoLevels) {
  const first = buffers.vertexCount;
  // NOTE: 사각형을 나누는 대각선을 그림자에 맞춰 고른다. 반대로 나누면 어두운 줄이 대각선으로 번진다
  const isFlipped = aoLevels !== null && aoLevels[0] + aoLevels[2] < aoLevels[1] + aoLevels[3];
  const order = isFlipped ? FLIPPED_QUAD_ORDER : QUAD_ORDER;
  for (let i = 0; i < 6; i++) buffers.indices[buffers.indexCount + i] = first + order[i];
  buffers.indexCount += 6;
  buffers.vertexCount += 4;
}

const QUAD_ORDER = [0, 1, 2, 0, 2, 3];
const FLIPPED_QUAD_ORDER = [1, 2, 3, 1, 3, 0];
const aoLevels = [0, 0, 0, 0];

/**
 * 텍스처 면 하나(꼭짓점 4개, 삼각형 2개)를 버퍼에 더한다.
 * 모양이 있는 블록(횃불)은 그림자 없이 자기 칸의 빛을 쓴다 (가늘어서 주변 칸을 섞으면 벽 쪽 면만 어두워진다).
 * @param {{buffers: object, face: object, position: number[], cellIndex: number, tileRect: object, shape: object|null}} faceInfo
 */
function addTexturedFace({ buffers, face, position, cellIndex, tileRect, shape }) {
  ensureQuadCapacity(buffers);
  const outsideIndex = shape ? cellIndex : cellIndex + face.neighborDelta;
  for (let cornerIndex = 0; cornerIndex < 4; cornerIndex++) {
    const vertexIndex = buffers.vertexCount + cornerIndex;
    const shapedCorner = getShapedCorner(face.corners[cornerIndex], shape);
    writePositionAndNormal(
      buffers, vertexIndex,
      position[0] + shapedCorner[0], position[1] + shapedCorner[1], position[2] + shapedCorner[2], face.normal
    );
    // 꼭짓점이 면 위 어디쯤인지(0~1). 정육면체면 0 또는 1 이고, 횃불이면 그림 가운데 부분이 된다
    const u = dot(shapedCorner, face.uDirection) + 0.5;
    const v = dot(shapedCorner, face.vDirection) + 0.5;
    buffers.uvs[vertexIndex * 2] = tileRect.u0 + (tileRect.u1 - tileRect.u0) * u;
    buffers.uvs[vertexIndex * 2 + 1] = tileRect.v0 + (tileRect.v1 - tileRect.v0) * v;

    const cornerDelta = face.cornerDeltas[cornerIndex];
    aoLevels[cornerIndex] = shape ? 3 : getAoLevel(outsideIndex, cornerDelta);
    const brightness = AO_BRIGHTNESS[aoLevels[cornerIndex]];
    buffers.colors[vertexIndex * 3] = brightness;
    buffers.colors[vertexIndex * 3 + 1] = brightness;
    buffers.colors[vertexIndex * 3 + 2] = brightness;
    if (shape) {
      buffers.lights[vertexIndex * 2] = skyLight[outsideIndex] / MAX_LIGHT;
      buffers.lights[vertexIndex * 2 + 1] = blockLight[outsideIndex] / MAX_LIGHT;
    } else {
      writeSmoothLight(buffers, vertexIndex, outsideIndex, cornerDelta);
    }
  }
  writeQuadIndices(buffers, aoLevels);
}

/**
 * 유체 수면 높이 (블록 아랫면 기준 0~1). 흐르는 것은 원천에서 멀수록 낮고, 위에 같은 유체가 있으면 가득 찬다.
 */
function getFluidSurfaceHeight(blockId, cellIndex) {
  const level = FLUID_LEVEL_BY_ID[blockId];
  const kind = FLUID_KIND_BY_ID[blockId];
  if (level === 0 || FLUID_KIND_BY_ID[regionIds[cellIndex + LAYER_SIZE]] === kind) return 1;
  const maxLevel = kind === FLUID_KIND.LAVA ? MAX_LAVA_FLOW_LEVEL : MAX_FLOW_LEVEL;
  return 1 - level / (maxLevel + 1);
}

// 용암은 텍스처 면이라 "높이만 낮은 모양"으로 그린다. 높이 종류가 몇 개뿐이라 모양 객체를 한 번씩만 만든다
const lavaShapeByHeight = new Map();

function getLavaShape(surfaceHeight) {
  if (!lavaShapeByHeight.has(surfaceHeight)) lavaShapeByHeight.set(surfaceHeight, { width: 1, height: surfaceHeight });
  return lavaShapeByHeight.get(surfaceHeight);
}

/** 물 면: 단색 반투명이라 위치·법선만 넣는다. */
function addWaterFace(buffers, face, position, surfaceHeight) {
  ensureQuadCapacity(buffers);
  // 윗변 꼭짓점(y = 0.5)만 수면 높이로 내린다
  const topY = surfaceHeight - 0.5;
  face.corners.forEach((corner, cornerIndex) => {
    const cornerY = corner[1] > 0 ? topY : corner[1];
    writePositionAndNormal(
      buffers, buffers.vertexCount + cornerIndex,
      position[0] + corner[0], position[1] + cornerY, position[2] + corner[2], face.normal
    );
  });
  writeQuadIndices(buffers, null);
}

// ===== X자 판 (잡초·작물) =====
// 칸의 대각선 두 개를 따라 세운 판. 꼭짓점은 바깥에서 볼 때 왼쪽 아래부터 반시계라 UV (0,0)(1,0)(1,1)(0,1) 을 붙인다
const CROSS_QUADS = [
  [[-0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]],
  [[0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, -0.5]],
];
const CROSS_UVS = [[0, 0], [1, 0], [1, 1], [0, 1]];
// NOTE: 법선을 위로 둔다. 판의 실제 법선을 쓰면 해 방향에 따라 두 장 중 한 장이 어둡고, 양면이라 뒷면은 더 어둡다
const CROSS_NORMAL = [0, 1, 0];
const SIDE_FACE_INDEX = 0;

/** X자 판 두 장을 더한다. 그림자 없이 자기 칸의 빛을 쓴다 (횃불 같은 모양 블록과 같은 이유). */
function addCrossFaces(blockId, cellIndex, position, buffers) {
  const tileRect = tileRectsById[blockId][SIDE_FACE_INDEX];
  for (const corners of CROSS_QUADS) {
    ensureQuadCapacity(buffers);
    for (let cornerIndex = 0; cornerIndex < 4; cornerIndex++) {
      const vertexIndex = buffers.vertexCount + cornerIndex;
      const corner = corners[cornerIndex];
      writePositionAndNormal(
        buffers, vertexIndex,
        position[0] + corner[0], position[1] + corner[1], position[2] + corner[2], CROSS_NORMAL
      );
      const [u, v] = CROSS_UVS[cornerIndex];
      buffers.uvs[vertexIndex * 2] = tileRect.u0 + (tileRect.u1 - tileRect.u0) * u;
      buffers.uvs[vertexIndex * 2 + 1] = tileRect.v0 + (tileRect.v1 - tileRect.v0) * v;
      buffers.colors[vertexIndex * 3] = 1;
      buffers.colors[vertexIndex * 3 + 1] = 1;
      buffers.colors[vertexIndex * 3 + 2] = 1;
      buffers.lights[vertexIndex * 2] = skyLight[cellIndex] / MAX_LIGHT;
      buffers.lights[vertexIndex * 2 + 1] = blockLight[cellIndex] / MAX_LIGHT;
    }
    writeQuadIndices(buffers, null);
  }
}

/** 버퍼에서 쓴 만큼만 잘라 낸 속성. slice 는 복사하므로 버퍼를 다시 써도 모양은 안전하다. */
function createAttribute(array, vertexCount, itemSize) {
  return new THREE.BufferAttribute(array.slice(0, vertexCount * itemSize), itemSize);
}

function createGeometry(buffers, hasTexture) {
  const { vertexCount, indexCount } = buffers;
  if (vertexCount === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', createAttribute(buffers.positions, vertexCount, 3));
  geometry.setAttribute('normal', createAttribute(buffers.normals, vertexCount, 3));
  if (hasTexture) {
    geometry.setAttribute('uv', createAttribute(buffers.uvs, vertexCount, 2));
    geometry.setAttribute('color', createAttribute(buffers.colors, vertexCount, 3));
    geometry.setAttribute('light', createAttribute(buffers.lights, vertexCount, 2));
  }
  // 꼭짓점이 65535 개 이하면 2바이트 번호로 충분하다 (GPU 메모리 절반)
  const indexArray = vertexCount <= 65535
    ? new Uint16Array(buffers.indices.subarray(0, indexCount))
    : buffers.indices.slice(0, indexCount);
  geometry.setIndex(new THREE.BufferAttribute(indexArray, 1));
  // 화면 밖 청크를 그리지 않으려면(절두체 컬링) 경계 구가 있어야 한다
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * 이 면을 그려야 하는가. 단단한 블록은 막히지 않은 칸과 닿을 때, 물은 공기와 닿을 때만.
 * 횃불처럼 가는 블록은 옆·윗면이 칸 경계에서 떨어져 있어 늘 보이고, 바닥면만 아래가 막히면 가려진다.
 */
function isFaceVisible(blockId, faceIndex, neighborId) {
  // 같은 유체끼리 맞닿은 면은 그리지 않는다 (물과 용암 사이는 보인다). 횃불처럼 막지 않는 블록 쪽은 보인다
  if (FLUID_LEVEL_BY_ID[blockId] >= 0) {
    return isOpaqueById[neighborId] === 0 && FLUID_KIND_BY_ID[neighborId] !== FLUID_KIND_BY_ID[blockId];
  }
  if (shapeById[blockId]) return faceIndex !== BOTTOM_FACE_INDEX || isOpaqueById[neighborId] === 0;
  return isOpaqueById[neighborId] === 0;
}

function addBlockFaces(blockId, cellIndex, position, buffersByKind) {
  if (isCrossById[blockId]) {
    addCrossFaces(blockId, cellIndex, position, buffersByKind.plant);
    return;
  }
  const isFluid = FLUID_LEVEL_BY_ID[blockId] >= 0;
  const isLava = FLUID_KIND_BY_ID[blockId] === FLUID_KIND.LAVA;
  const surfaceHeight = isFluid ? getFluidSurfaceHeight(blockId, cellIndex) : 1;
  for (let faceIndex = 0; faceIndex < FACES.length; faceIndex++) {
    const face = FACES[faceIndex];
    // 수면이 낮은 유체는 위가 같은 유체가 아니어도 윗면이 블록 경계 아래라 보여야 한다
    const isLoweredTop = isFluid && surfaceHeight < 1 && faceIndex === TOP_FACE_INDEX;
    if (!isLoweredTop && !isFaceVisible(blockId, faceIndex, regionIds[cellIndex + face.neighborDelta])) continue;
    if (isLava) {
      // 불투명한 텍스처 면으로 단단한 블록 메시에 함께 넣는다. 모양 블록처럼 자기 칸의 빛(블록빛 15)을 써서 늘 밝다
      const tileRect = tileRectsById[blockId][faceIndex];
      addTexturedFace({ buffers: buffersByKind.opaque, face, position, cellIndex, tileRect, shape: getLavaShape(surfaceHeight) });
    } else if (isFluid) {
      addWaterFace(buffersByKind.water, face, position, surfaceHeight);
    } else {
      const tileRect = tileRectsById[blockId][faceIndex];
      addTexturedFace({ buffers: buffersByKind.opaque, face, position, cellIndex, tileRect, shape: shapeById[blockId] });
    }
  }
}

/**
 * 청크의 보이는 면으로 모양을 만든다. 꼭짓점은 청크 시작 모서리 기준 좌표다.
 * @param {object} chunk - chunk-data.js 의 청크
 * @param {(offsetX:number, offsetZ:number) => object|undefined} getNeighborChunk - 옆 청크 찾기
 * @returns {{opaqueGeometry: THREE.BufferGeometry|null, waterGeometry: THREE.BufferGeometry|null,
 *            plantGeometry: THREE.BufferGeometry|null, hasMissingNeighbor: boolean}}
 */
export function buildChunkGeometries(chunk, getNeighborChunk) {
  // 빛 계산이 영역 배열을 채운다. 영역 높이(topY) 위로는 블록이 없어 볼 필요가 없다.
  // 아직 없는 옆 청크 자리는 빈칸이라 경계 면이 그려져 구멍이 보이지 않는다
  const { topY, hasMissingNeighbor } = computeChunkLight(chunk, getNeighborChunk);
  for (const buffers of [opaqueBuffers, waterBuffers, plantBuffers]) {
    buffers.vertexCount = 0;
    buffers.indexCount = 0;
  }
  const buffersByKind = { opaque: opaqueBuffers, water: waterBuffers, plant: plantBuffers };
  const position = [0, 0, 0];

  for (let y = 0; y < topY; y++) {
    for (let localZ = 0; localZ < CHUNK_SIZE; localZ++) {
      const rowIndex = getRegionIndex(0, y, localZ);
      for (let localX = 0; localX < CHUNK_SIZE; localX++) {
        const cellIndex = rowIndex + localX;
        const blockId = regionIds[cellIndex];
        if (blockId === EMPTY_BLOCK_ID) continue;
        position[0] = localX;
        position[1] = y;
        position[2] = localZ;
        addBlockFaces(blockId, cellIndex, position, buffersByKind);
      }
    }
  }

  return {
    opaqueGeometry: createGeometry(buffersByKind.opaque, true),
    waterGeometry: createGeometry(buffersByKind.water, false),
    plantGeometry: createGeometry(buffersByKind.plant, true),
    hasMissingNeighbor,
  };
}
