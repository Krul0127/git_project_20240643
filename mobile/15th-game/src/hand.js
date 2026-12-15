/**
 * hand.js
 * 역할: 1인칭 화면 오른쪽 아래의 손(빈손이면 팔, 블록이면 작은 상자, 도구·재료면 그림 판)과 휘두르기·걷기 흔들림.
 * NOTE: 손을 월드에 두면 벽에 가까이 붙을 때 벽 속으로 파묻힌다.
 *       그래서 별도 장면으로 그리고, 월드를 그린 뒤 깊이만 지우고 위에 덧그린다.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { renderer } from './scene.js';
import { getBlockMaterials } from './world.js';
import { getSelectedItemType } from './inventory.js';
import { isCubeBlockItem, getItemIconMaterial } from './items.js';
import { getBowChargeRatio } from './bow.js';

const HAND_REST_POSITION = new THREE.Vector3(0.5, -0.45, -0.8);
const WALK_BOB_FREQUENCY = 10;  // 초당 흔들림 속도
const WALK_BOB_AMOUNT = 0.025;

const handScene = new THREE.Scene();
const handCamera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 10);
handScene.add(new THREE.AmbientLight(0xffffff, 0.8));
const handLight = new THREE.DirectionalLight(0xffffff, 0.6);
handLight.position.set(1, 2, 1);
handScene.add(handLight);

const handGroup = new THREE.Group();
handGroup.position.copy(HAND_REST_POSITION);
handScene.add(handGroup);

// 빈손일 때의 팔 (단순한 상자. 특정 게임 캐릭터를 본뜨지 않는다)
const armMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.16, 0.16, 0.55),
  new THREE.MeshLambertMaterial({ color: 0xc9956b })
);
armMesh.rotation.set(0.3, -0.2, 0);
handGroup.add(armMesh);

// 들고 있는 블록. 재질은 월드 블록과 공유한다
const heldBlockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32));
heldBlockMesh.rotation.set(0.2, Math.PI / 4, 0);
heldBlockMesh.position.set(-0.05, 0.05, -0.1);
handGroup.add(heldBlockMesh);

// 들고 있는 도구·재료. 투명한 부분을 잘라 낸 그림 판이라 도구 모양으로 보인다
const heldIconMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5));
// 손잡이가 아래, 날이 앞을 향하도록 기울인다
heldIconMesh.rotation.set(0, -Math.PI / 2.4, Math.PI / 12);
heldIconMesh.position.set(0, 0.12, -0.1);
handGroup.add(heldIconMesh);

let shownItemType;
let walkBobTimeSec = 0;

/** 손을 한 번 휘두른다 (캐기·공격·설치). */
export function swingHand() {
  state.handSwingTimerSec = CONFIG.HAND_SWING_SECONDS;
}

export function isHandSwinging() {
  return state.handSwingTimerSec > 0;
}

function updateHeldItem() {
  const itemType = getSelectedItemType();
  if (itemType === shownItemType) return;
  shownItemType = itemType;
  const isBlock = itemType !== null && isCubeBlockItem(itemType);
  armMesh.visible = itemType === null;
  heldBlockMesh.visible = isBlock;
  heldIconMesh.visible = itemType !== null && !isBlock;
  if (isBlock) heldBlockMesh.material = getBlockMaterials(itemType);
  else if (itemType) heldIconMesh.material = getItemIconMaterial(itemType);
}

/**
 * 휘두르기(아래로 내려찍었다 돌아옴)와 걷기 흔들림을 손 위치에 적용한다.
 */
export function updateHand(dt) {
  updateHeldItem();
  state.handSwingTimerSec = Math.max(0, state.handSwingTimerSec - dt);
  const swingProgress = 1 - state.handSwingTimerSec / CONFIG.HAND_SWING_SECONDS;
  const swing = state.handSwingTimerSec > 0 ? Math.sin(swingProgress * Math.PI) : 0;

  const { velocity, isOnGround } = state.player;
  const isWalking = isOnGround && (velocity.x !== 0 || velocity.z !== 0);
  if (isWalking) walkBobTimeSec += dt;
  const bob = isWalking ? Math.sin(walkBobTimeSec * WALK_BOB_FREQUENCY) * WALK_BOB_AMOUNT : 0;

  // 활을 당기면 손이 몸 쪽(+z)·가운데로 끌려온다
  const pull = getBowChargeRatio() * CONFIG.BOW_PULL_DISTANCE;
  handGroup.position.set(
    HAND_REST_POSITION.x - swing * 0.15 - pull,
    HAND_REST_POSITION.y + swing * 0.1 + Math.abs(bob),
    HAND_REST_POSITION.z - swing * 0.2 + pull
  );
  handGroup.rotation.x = -swing * 0.9;
}

/** 월드를 그린 다음 호출: 깊이만 지우고 손을 맨 앞에 덧그린다. */
export function renderHand() {
  const previousAutoClear = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(handScene, handCamera);
  renderer.autoClear = previousAutoClear;
}

export function resizeHand() {
  handCamera.aspect = window.innerWidth / window.innerHeight;
  handCamera.updateProjectionMatrix();
}
