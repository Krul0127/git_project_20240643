/**
 * items.js
 * 역할: 아이템 종류 정보 조회 (블록 아이템 + 재료·도구 아이템을 같은 방식으로 다룬다).
 */
import * as THREE from 'three';
import { CONFIG, BLOCK_TYPES, ITEM_TYPES, TEXTURE_FOLDER } from './config.js';
import { isFluidType } from './chunk-data.js';

/** 설치할 수 있는 블록 아이템인가. 물·용암과 isBlockOnly 블록(잡초·작물·경작지)은 아이템이 아니다. */
export function isPlaceableBlock(itemType) {
  return Object.hasOwn(BLOCK_TYPES, itemType) && !isFluidType(itemType) && !BLOCK_TYPES[itemType].isBlockOnly;
}

/** 정육면체로 보여 줄 블록 아이템인가. 횃불처럼 모양이 다른 블록은 도구처럼 그림 한 장으로 보인다. */
export function isCubeBlockItem(itemType) {
  return isPlaceableBlock(itemType) && !BLOCK_TYPES[itemType].shape;
}

/** 저장 데이터 검증 등에 쓴다. */
export function isKnownItem(itemType) {
  return isPlaceableBlock(itemType) || Object.hasOwn(ITEM_TYPES, itemType);
}

function getItemInfo(itemType) {
  return BLOCK_TYPES[itemType] ?? ITEM_TYPES[itemType];
}

export function getItemName(itemType) {
  return getItemInfo(itemType).name;
}

export function getItemColor(itemType) {
  return getItemInfo(itemType).color;
}

export function getMaxStack(itemType) {
  return ITEM_TYPES[itemType]?.maxStack ?? CONFIG.MAX_STACK_SIZE;
}

/** 입는 방어구면 { slotIndex, defense, durability }, 아니면 null. */
export function getArmorInfo(itemType) {
  return ITEM_TYPES[itemType]?.armor ?? null;
}

/** 닳는 아이템(도구·방어구)의 새것 내구도. 닳지 않으면 null. */
export function getMaxDurability(itemType) {
  return getToolInfo(itemType)?.durability ?? getArmorInfo(itemType)?.durability ?? null;
}

/** 도구면 { kind, tier, speed, durability, attackDamage }, 아니면 null. */
export function getToolInfo(itemType) {
  return ITEM_TYPES[itemType]?.tool ?? null;
}

/** 핫바·인벤토리 칸에 보일 그림 파일. 블록은 옆면 그림을 쓴다. */
export function getItemIconFile(itemType) {
  return isPlaceableBlock(itemType) ? BLOCK_TYPES[itemType].side : ITEM_TYPES[itemType].icon;
}

/**
 * 인벤토리 칸의 CSS 배경. 블록 그림은 불투명이라 실패 대비 색을 깔고,
 * 도구 그림은 투명 배경이라 색을 깔면 네모로 보이므로 그림만 쓴다.
 */
export function getItemIconBackground(itemType) {
  const imageUrl = `url("${TEXTURE_FOLDER}${getItemIconFile(itemType)}") center / contain no-repeat`;
  if (!isCubeBlockItem(itemType)) return imageUrl;
  const colorHex = `#${getItemColor(itemType).toString(16).padStart(6, '0')}`;
  return `${colorHex} ${imageUrl}`;
}

// 3D 로 보여 줄 아이템 그림 (손에 든 도구, 떨어진 도구)
const textureLoader = new THREE.TextureLoader();
const iconMaterialByType = new Map();

/**
 * 평면에 붙일 아이템 그림 재질. 투명한 부분은 잘라 내 도구 모양만 보이게 한다.
 * PERF: 아이템 종류마다 하나만 만들어 손·떨어진 아이템이 공유한다
 */
export function getItemIconMaterial(itemType) {
  if (iconMaterialByType.has(itemType)) return iconMaterialByType.get(itemType);
  const material = new THREE.MeshLambertMaterial({
    color: getItemColor(itemType),
    side: THREE.DoubleSide, // 돌아가며 뒷면도 보이므로
    alphaTest: 0.5,
  });
  textureLoader.load(
    TEXTURE_FOLDER + getItemIconFile(itemType),
    (texture) => {
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      material.map = texture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    },
    undefined,
    (error) => console.warn(`아이템 그림을 불러오지 못했습니다: ${itemType}`, error)
  );
  iconMaterialByType.set(itemType, material);
  return material;
}
