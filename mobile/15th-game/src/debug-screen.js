/**
 * debug-screen.js
 * 역할: F3 디버그 화면. FPS, 좌표, 청크, 바라보는 방향, 바이옴, 빛 단계, 시간, 몹 수, 그리기 통계를 보여 준다.
 * NOTE: 일시정지 중에도 갱신한다 (메뉴에서 렌더 거리를 바꾸며 청크 수를 볼 수 있게)
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { camera, renderer, isNightTime } from './scene.js';
import { getLightLevelsAt, worldToBlockCoord } from './world.js';
import { blockToChunkCoord } from './coords.js';
import { getBiome } from './terrain.js';

const debugScreen = document.getElementById('debug-screen');

const BIOME_NAMES = { plains: '들판', forest: '숲', desert: '사막', mountain: '산맥' };
// +x 동, -x 서, +z 남, -z 북 (화면에 축 부호도 함께 적어 좌표와 맞춰 보기 쉽게)
const FACING_NAMES = ['남 (+z)', '동 (+x)', '북 (-z)', '서 (-x)'];
const QUARTER_TURN_RAD = Math.PI / 2;

let isVisible = false;
let frameCount = 0;
let fpsTimerSec = 0;
let framesPerSecond = 0;
let refreshTimerSec = 0;
let lightTimerSec = CONFIG.DEBUG_LIGHT_REFRESH_SECONDS;
let lightText = '-';
// PERF: 매 갱신마다 벡터를 만들지 않는다
const lookDirection = new THREE.Vector3();

/** F3: 켜고 끈다. 켤 때는 바로 채워 빈 화면이 보이지 않게 한다. */
export function toggleDebugScreen() {
  isVisible = !isVisible;
  debugScreen.classList.toggle('is-hidden', !isVisible);
  if (!isVisible) return;
  refreshTimerSec = CONFIG.DEBUG_REFRESH_SECONDS;
  lightTimerSec = CONFIG.DEBUG_LIGHT_REFRESH_SECONDS;
}

/** 수평 시야 방향을 네 방위 중 가장 가까운 것으로. */
function getFacingName() {
  camera.getWorldDirection(lookDirection);
  const angle = Math.atan2(lookDirection.x, lookDirection.z);
  const quarter = Math.round(angle / QUARTER_TURN_RAD);
  return FACING_NAMES[(quarter + FACING_NAMES.length) % FACING_NAMES.length];
}

function updateLightText(blockX, blockY, blockZ) {
  const lightLevels = getLightLevelsAt(blockX, blockY, blockZ);
  lightText = lightLevels ? `하늘 ${lightLevels.sky} · 블록 ${lightLevels.block}` : '- (청크 없음)';
}

function formatTimeOfDay() {
  const dayRatio = state.timeOfDaySec / CONFIG.DAY_CYCLE_SECONDS;
  return `${isNightTime() ? '밤' : '낮'} (${Math.round(dayRatio * 100)}%)`;
}

function buildDebugLines() {
  const { position } = state.player;
  const blockX = worldToBlockCoord(position.x);
  // 발이 블록 윗면(y + 0.5)에 있으므로 서 있는 칸은 반올림이 아니라 +0.5 로 구한다
  const blockY = worldToBlockCoord(position.y + 0.5);
  const blockZ = worldToBlockCoord(position.z);
  if (lightTimerSec >= CONFIG.DEBUG_LIGHT_REFRESH_SECONDS) {
    lightTimerSec = 0;
    updateLightText(blockX, blockY, blockZ);
  }
  const { calls, triangles } = renderer.info.render;
  return [
    `Voxel World 디버그 (F3 닫기)`,
    `FPS ${framesPerSecond}`,
    `좌표 ${position.x.toFixed(2)} / ${position.y.toFixed(2)} / ${position.z.toFixed(2)}`,
    `블록 ${blockX} ${blockY} ${blockZ}`,
    `청크 ${blockToChunkCoord(blockX)}, ${blockToChunkCoord(blockZ)} · 불러온 청크 ${state.loadedChunks.size} · 렌더 거리 ${state.settings.renderDistance}`,
    `방향 ${getFacingName()}`,
    `바이옴 ${BIOME_NAMES[getBiome(blockX, blockZ)]}`,
    `빛 ${lightText}`,
    `시간 ${formatTimeOfDay()}`,
    `몹 좀비 ${state.zombies.length} · 돌진꾼 ${state.chargers.length} · 양 ${state.animals.length}`,
    `그리기 ${calls}번 · 삼각형 ${triangles.toLocaleString()}`,
    `시드 ${state.worldSeed}`,
  ];
}

/**
 * 매 프레임 부른다. FPS 는 1초마다 센 프레임 수, 글자는 DEBUG_REFRESH_SECONDS 마다 다시 쓴다.
 * NOTE: 월드를 그린 직후, 손을 그리기 전에 부른다 (renderer.info 는 render 마다 새로 세므로
 *       손을 그린 뒤에 읽으면 손 화면의 숫자만 나온다)
 * @param {number} rawDeltaSec - 클램핑하지 않은 실제 프레임 간격 (FPS 를 정확히 세려고)
 */
export function updateDebugScreen(rawDeltaSec) {
  frameCount++;
  fpsTimerSec += rawDeltaSec;
  if (fpsTimerSec >= 1) {
    framesPerSecond = Math.round(frameCount / fpsTimerSec);
    frameCount = 0;
    fpsTimerSec = 0;
  }
  if (!isVisible) return;
  refreshTimerSec += rawDeltaSec;
  lightTimerSec += rawDeltaSec;
  if (refreshTimerSec < CONFIG.DEBUG_REFRESH_SECONDS) return;
  refreshTimerSec = 0;
  debugScreen.textContent = buildDebugLines().join('\n');
}
