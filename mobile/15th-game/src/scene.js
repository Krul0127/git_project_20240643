/**
 * scene.js
 * 역할: 장면·카메라·렌더러·조작기 생성, 안개, 낮/밤 조명.
 */
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CONFIG, BASE_MOUSE_SENSITIVITY } from './config.js';
import { state } from './state.js';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(CONFIG.DAY_SKY_COLOR);
// 안개 색은 매 프레임 하늘색과 맞춘다 (updateDayNight)
scene.fog = new THREE.Fog(CONFIG.DAY_SKY_COLOR, 1, 2);

export const camera = new THREE.PerspectiveCamera(
  CONFIG.CAMERA_FOV_DEG,
  window.innerWidth / window.innerHeight,
  CONFIG.CAMERA_NEAR,
  CONFIG.CAMERA_FAR
);

export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
// 고해상도 화면에서 3배 이상은 체감 차이에 비해 너무 느리다
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

export const controls = new PointerLockControls(camera, document.body);

const ambientLight = new THREE.AmbientLight(0xffffff, CONFIG.DAY_AMBIENT_INTENSITY);
const sunLight = new THREE.DirectionalLight(0xffffff, CONFIG.DAY_SUN_INTENSITY);
scene.add(ambientLight, sunLight);

const daySkyColor = new THREE.Color(CONFIG.DAY_SKY_COLOR);
const nightSkyColor = new THREE.Color(CONFIG.NIGHT_SKY_COLOR);

/**
 * 렌더 거리 설정에 맞춰 안개 범위를 다시 정한다.
 */
export function updateFog() {
  const viewDistance = state.settings.renderDistance * CONFIG.CHUNK_SIZE;
  scene.fog.near = viewDistance * CONFIG.FOG_START_RATIO;
  scene.fog.far = viewDistance;
}

/**
 * 마우스 감도 설정을 조작기에 반영한다.
 */
export function applyMouseSensitivity() {
  controls.pointerSpeed = state.settings.mouseSensitivity / BASE_MOUSE_SENSITIVITY;
}

/**
 * 해의 높이(-1 아래 ~ 1 위)를 돌려준다. 하루 비율 0 에서 떠서 0.5 에서 진다.
 */
function getSunHeight() {
  const dayRatio = state.timeOfDaySec / CONFIG.DAY_CYCLE_SECONDS;
  return Math.sin(dayRatio * Math.PI * 2);
}

/**
 * 해가 지평선 아래면 밤.
 */
export function isNightTime() {
  return getSunHeight() < 0;
}

/**
 * 시간을 흘리고 하늘색·안개·조명 세기와 방향을 바꾼다.
 */
export function updateDayNight(dt) {
  state.timeOfDaySec = (state.timeOfDaySec + dt) % CONFIG.DAY_CYCLE_SECONDS;
  applyDayNightLighting();
}

/**
 * 현재 시각에 맞는 하늘색·조명을 적용한다. (불러오기 직후에도 호출)
 */
export function applyDayNightLighting() {
  const sunHeight = getSunHeight();
  // 지평선 근처에서 부드럽게 섞어야 하늘색이 툭 바뀌지 않는다
  const daylight = THREE.MathUtils.smoothstep(sunHeight, -CONFIG.TWILIGHT_RANGE, CONFIG.TWILIGHT_RANGE);

  scene.background.lerpColors(nightSkyColor, daySkyColor, daylight);
  scene.fog.color.copy(scene.background);
  ambientLight.intensity = THREE.MathUtils.lerp(CONFIG.NIGHT_AMBIENT_INTENSITY, CONFIG.DAY_AMBIENT_INTENSITY, daylight);
  sunLight.intensity = THREE.MathUtils.lerp(CONFIG.NIGHT_SUN_INTENSITY, CONFIG.DAY_SUN_INTENSITY, daylight);

  // 밤에는 같은 궤도의 반대편(달)에서 비춘다. 아래에서 비추면 블록 밑면만 밝아진다
  const dayAngle = (state.timeOfDaySec / CONFIG.DAY_CYCLE_SECONDS) * Math.PI * 2;
  sunLight.position.set(
    Math.cos(dayAngle) * CONFIG.SUN_DISTANCE,
    Math.abs(Math.sin(dayAngle)) * CONFIG.SUN_DISTANCE,
    CONFIG.SUN_DISTANCE * 0.3
  );
}

/**
 * 창 크기가 바뀌면 화면 비율을 맞춘다.
 */
export function handleResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
