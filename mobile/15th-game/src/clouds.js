/**
 * clouds.js
 * 역할: 하늘 높이 납작한 네모 구름층. 바람에 +x 쪽으로 천천히 흘러간다.
 */
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { scene } from './scene.js';
import { createSeededRandom } from './world.js';

const CLOUD_THICKNESS = 2;
const CLOUD_NOISE_SCALE = 0.15;
// 바닥 지형과 같은 무늬가 나오지 않도록 씨앗을 바꾼다
const cloudNoise = new SimplexNoise(createSeededRandom(CONFIG.WORLD_SEED + 1));

const gridWidth = CONFIG.CLOUD_GRID_RADIUS * 2 + 1;
const cloudMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(CONFIG.CLOUD_CELL_SIZE, CLOUD_THICKNESS, CONFIG.CLOUD_CELL_SIZE),
  // fog:false — 구름은 렌더 거리보다 멀리 있어 안개를 받으면 하늘색에 묻혀 사라진다
  new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false }),
  gridWidth * gridWidth
);
// 인스턴스 위치가 계속 바뀌어 감싸는 공 계산이 맞지 않으므로 화면 밖 판정을 끈다
cloudMesh.frustumCulled = false;
scene.add(cloudMesh);

const tempMatrix = new THREE.Matrix4();
let windOffsetX = 0;
let lastCenterCellKey = null;

function isCloudCell(cellX, cellZ) {
  const threshold = 1 - CONFIG.CLOUD_COVERAGE * 2;
  return cloudNoise.noise(cellX * CLOUD_NOISE_SCALE, cellZ * CLOUD_NOISE_SCALE) > threshold;
}

/**
 * 중심 셀 주변 구름 셀을 다시 배치한다. 구름 무늬 좌표(바람 이동 전 기준)로 놓는다.
 */
function rebuildClouds(centerCellX, centerCellZ) {
  let count = 0;
  const radius = CONFIG.CLOUD_GRID_RADIUS;
  for (let cellX = centerCellX - radius; cellX <= centerCellX + radius; cellX++) {
    for (let cellZ = centerCellZ - radius; cellZ <= centerCellZ + radius; cellZ++) {
      if (!isCloudCell(cellX, cellZ)) continue;
      const halfCell = CONFIG.CLOUD_CELL_SIZE / 2;
      tempMatrix.makeTranslation(
        cellX * CONFIG.CLOUD_CELL_SIZE + halfCell,
        CONFIG.CLOUD_HEIGHT,
        cellZ * CONFIG.CLOUD_CELL_SIZE + halfCell
      );
      cloudMesh.setMatrixAt(count, tempMatrix);
      count++;
    }
  }
  cloudMesh.count = count;
  cloudMesh.instanceMatrix.needsUpdate = true;
}

/**
 * 바람만큼 구름층 전체를 옮기고, 플레이어가 다른 셀로 가면 주변 구름을 다시 깐다.
 * PERF: 셀이 바뀔 때만 다시 계산한다 (매 프레임 600개 노이즈 계산을 피함)
 */
export function updateClouds(dt) {
  windOffsetX += CONFIG.CLOUD_SPEED * dt;
  cloudMesh.position.x = windOffsetX;

  const { position } = state.player;
  const centerCellX = Math.floor((position.x - windOffsetX) / CONFIG.CLOUD_CELL_SIZE);
  const centerCellZ = Math.floor(position.z / CONFIG.CLOUD_CELL_SIZE);
  const centerCellKey = `${centerCellX},${centerCellZ}`;
  if (centerCellKey === lastCenterCellKey) return;
  lastCenterCellKey = centerCellKey;
  rebuildClouds(centerCellX, centerCellZ);
}
