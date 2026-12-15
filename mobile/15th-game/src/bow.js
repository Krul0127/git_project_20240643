/**
 * bow.js
 * 역할: 활 당기기·쏘기. 활을 들고 우클릭을 누르고 있으면 당기고, 떼면 당긴 정도만큼 멀리·세게 화살을 쏜다.
 *       화살이 없으면 당기지 않는다. 당기는 중에 칸을 바꾸거나 화면(E·ESC)을 열면 바로 취소된다.
 * 상태: state.bowCharge = { slotIndex, chargeSec } (당기는 중) 또는 null
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { camera } from './scene.js';
import { countItem, removeItem, getSelectedItemType, wearSelectedTool } from './inventory.js';
import { spawnArrow } from './projectiles.js';
import { playSound } from './sound.js';
import { renderHotbar, setBowCharge, showMessage } from './ui.js';

const shootDirection = new THREE.Vector3();

export function isHoldingBow() {
  return getSelectedItemType() === 'bow';
}

/** 당긴 정도 0~1 (당기는 중이 아니면 0). 손 모양·막대가 쓴다. */
export function getBowChargeRatio() {
  if (!state.bowCharge) return 0;
  return Math.min(1, state.bowCharge.chargeSec / CONFIG.BOW_FULL_CHARGE_SECONDS);
}

/** 우클릭을 눌렀을 때: 화살이 있으면 당기기 시작한다. */
export function startBowCharge() {
  if (countItem('arrow') === 0) {
    showMessage('화살이 없습니다');
    return;
  }
  state.bowCharge = { slotIndex: state.selectedSlotIndex, chargeSec: 0 };
}

/** 당기던 것을 쏘지 않고 놓는다 (칸 바꾸기·화면 열기·죽음). */
export function cancelBowCharge() {
  if (!state.bowCharge) return;
  state.bowCharge = null;
  setBowCharge(null);
}

/**
 * 우클릭을 뗐을 때: 충분히 당겼으면 화살 1개를 쓰고 활 내구도를 1 깎아 쏜다.
 */
export function releaseBow() {
  if (!state.bowCharge) return;
  const isEnoughCharge = state.bowCharge.chargeSec >= CONFIG.BOW_MIN_CHARGE_SECONDS;
  const ratio = getBowChargeRatio();
  cancelBowCharge();
  // 당기는 사이 화살을 상자에 넣었을 수도 있으므로 쏘기 직전에 다시 센다
  if (!isEnoughCharge || countItem('arrow') === 0) return;

  removeItem('arrow', 1);
  camera.getWorldDirection(shootDirection);
  const speed = THREE.MathUtils.lerp(CONFIG.ARROW_MIN_SPEED, CONFIG.ARROW_MAX_SPEED, ratio);
  const damage = THREE.MathUtils.lerp(CONFIG.ARROW_MIN_DAMAGE, CONFIG.ARROW_MAX_DAMAGE, ratio);
  spawnArrow(camera.position, shootDirection, speed, damage);
  playSound('bowShoot');
  if (wearSelectedTool()) playSound('toolBreak');
  renderHotbar();
}

/**
 * 매 프레임: 당긴 시간을 늘리고 막대를 갱신한다.
 * 숫자키·휠 외의 방법으로 든 칸이 바뀌어도(활이 부서짐 등) 여기서 취소된다.
 */
export function updateBow(dt) {
  if (!state.bowCharge) return;
  const isStillHolding = state.bowCharge.slotIndex === state.selectedSlotIndex && isHoldingBow();
  if (!isStillHolding) {
    cancelBowCharge();
    return;
  }
  state.bowCharge.chargeSec += dt;
  setBowCharge(getBowChargeRatio());
}
