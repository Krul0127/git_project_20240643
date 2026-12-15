/**
 * projectiles.js
 * 역할: 날아가는 화살. 중력을 받아 날다가 좀비·돌진꾼·양에 맞으면 피해를 주고 사라지고,
 *       블록에 맞으면 꽂혀 있다가 ARROW_STUCK_SECONDS 뒤 사라진다. 저장하지 않는다.
 * NOTE: 다 당긴 화살은 한 프레임에 2칸 넘게 나아간다. 위치만 옮겨 겹침을 보면 얇은 벽·몹을 뚫고 지나가므로
 *       "이전 위치 → 새 위치" 선분 위에서 블록(격자 걷기)과 몹(레이캐스트)을 찾아 가까운 쪽에 맞힌다.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { scene } from './scene.js';
import { raycastBlocks, isSolidBlock, isChunkLoadedAt } from './world.js';
import { getZombieMeshes, hitZombie } from './entity.js';
import { getAnimalMeshes, hitAnimal } from './animals.js';
import { getChargerMeshes, hitCharger } from './charger.js';
import { playSound } from './sound.js';

const ARROW_THICKNESS = 0.06;
// 꽂힌 화살이 블록 면에 살짝 박혀 보이도록 충돌 지점보다 이만큼 더 들어간 곳에 멈춘다
const ARROW_EMBED_DEPTH = 0.15;

// PERF: 모든 화살이 같은 모양·재질을 쓴다 (공유라서 화살을 없앨 때 dispose 하지 않는다)
const arrowGeometry = new THREE.BoxGeometry(ARROW_THICKNESS, ARROW_THICKNESS, CONFIG.ARROW_LENGTH);
// 모양의 중심이 아니라 앞 끝(촉)이 위치가 되게 뒤로 민다: 꽂힐 때 촉이 면에 닿는다
arrowGeometry.translate(0, 0, -CONFIG.ARROW_LENGTH / 2);
const arrowMaterial = new THREE.MeshLambertMaterial({ color: 0x7c5934 });

// PERF: 매 프레임 쓰는 계산용 객체는 다시 쓴다
const raycaster = new THREE.Raycaster();
const moveDirection = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const intersections = [];

/**
 * 화살 하나를 쏜다.
 * @param {THREE.Vector3} origin - 출발 위치 (눈 위치)
 * @param {THREE.Vector3} direction - 길이 1 방향
 * @param {number} speed - 초당 블록
 * @param {number} damage
 */
export function spawnArrow(origin, direction, speed, damage) {
  const mesh = new THREE.Mesh(arrowGeometry, arrowMaterial);
  mesh.position.copy(origin);
  scene.add(mesh);
  const arrow = {
    mesh,
    velocity: direction.clone().multiplyScalar(speed),
    damage,
    ageSec: 0,
    stuckBlock: null,   // 꽂힌 블록 { x, y, z }. 날고 있으면 null
  };
  faceVelocity(arrow);
  state.arrows.push(arrow);
}

function faceVelocity(arrow) {
  lookTarget.copy(arrow.mesh.position).add(arrow.velocity);
  arrow.mesh.lookAt(lookTarget);
}

function removeArrow(index) {
  scene.remove(state.arrows[index].mesh);
  state.arrows.splice(index, 1);
}

/** 선분(raycaster 에 맞춰 둔) 위에서 가장 먼저 닿는 생물 { distance, target } 또는 null. */
function findCreatureOnPath() {
  let nearest = null;
  const groups = [
    [getZombieMeshes(), 'zombie'],
    [getChargerMeshes(), 'charger'],
    [getAnimalMeshes(), 'animal'],
  ];
  for (const [meshes, key] of groups) {
    intersections.length = 0;
    const hit = raycaster.intersectObjects(meshes, true, intersections)[0];
    if (!hit || (nearest && nearest.distance <= hit.distance)) continue;
    nearest = { distance: hit.distance, kind: key, creature: hit.object.userData[key] };
  }
  return nearest;
}

function hitCreature({ kind, creature }, damage) {
  if (kind === 'zombie') hitZombie(creature, damage);
  else if (kind === 'charger') hitCharger(creature, damage);
  else hitAnimal(creature, damage);
}

/**
 * 날고 있는 화살 하나를 dt 만큼 옮긴다. 맞아서 사라져야 하면 true.
 */
function moveFlyingArrow(arrow, dt) {
  arrow.velocity.y -= CONFIG.ARROW_GRAVITY * dt;
  const start = arrow.mesh.position;
  const pathLength = arrow.velocity.length() * dt;
  moveDirection.copy(arrow.velocity).normalize();

  // 풀·작물은 지나간다 (풀숲 너머 몹도 맞힐 수 있게)
  const blockHit = raycastBlocks(start, moveDirection, pathLength, { skipsPlants: true });
  raycaster.set(start, moveDirection);
  raycaster.far = blockHit ? blockHit.distance : pathLength;
  const creatureHit = findCreatureOnPath();
  if (creatureHit) {
    hitCreature(creatureHit, arrow.damage);
    return true;
  }
  if (blockHit) {
    start.addScaledVector(moveDirection, blockHit.distance + ARROW_EMBED_DEPTH);
    arrow.stuckBlock = blockHit.block;
    arrow.ageSec = 0;
    playSound('arrowHit');
    return false;
  }
  start.addScaledVector(moveDirection, pathLength);
  faceVelocity(arrow);
  return false;
}

/**
 * 매 프레임: 화살을 옮기고, 맞히거나 오래된 화살을 없앤다.
 */
export function updateArrows(dt) {
  for (let i = state.arrows.length - 1; i >= 0; i--) {
    const arrow = state.arrows[i];
    arrow.ageSec += dt;
    const { position } = arrow.mesh;
    // 아직 만들어지지 않은 청크로 날아가면 블록에 맞을 수 없으므로 바로 정리한다
    if (!isChunkLoadedAt(position)) {
      removeArrow(i);
      continue;
    }
    if (arrow.stuckBlock) {
      const { x, y, z } = arrow.stuckBlock;
      // 꽂힌 블록을 부수면 화살도 함께 사라진다 (허공에 떠 있지 않게)
      const isExpired = arrow.ageSec >= CONFIG.ARROW_STUCK_SECONDS || !isSolidBlock(x, y, z);
      if (isExpired) removeArrow(i);
      continue;
    }
    const isFinished = moveFlyingArrow(arrow, dt) || arrow.ageSec >= CONFIG.ARROW_MAX_FLIGHT_SECONDS;
    if (isFinished) removeArrow(i);
  }
}

export function clearArrows() {
  for (let i = state.arrows.length - 1; i >= 0; i--) removeArrow(i);
}
