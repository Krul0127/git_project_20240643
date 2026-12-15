/**
 * armor.js
 * 역할: 입은 방어구 4칸(state.armor: 투구·흉갑·각반·부츠)의 방어력 합, 피해 경감, 피격 시 내구도 소모·파괴.
 * NOTE: 칸 형식은 인벤토리와 같다 ({ itemType, count: 1, durability }). 칸에 맞는 부위만 들어가는 규칙은
 *       inventory-screen.js 의 canPlaceAt 이 지킨다.
 */
import { CONFIG } from './config.js';
import { state } from './state.js';
import { getArmorInfo } from './items.js';
import { playSound } from './sound.js';

/** 지금 입은 방어구의 방어력 합. */
export function getTotalDefense() {
  return state.armor.reduce((total, item) => total + (item ? getArmorInfo(item.itemType).defense : 0), 0);
}

/** 이 칸(0 투구 ~ 3 부츠)에 이 아이템을 입을 수 있는가. */
export function canWearAt(slotIndex, itemType) {
  return getArmorInfo(itemType)?.slotIndex === slotIndex;
}

/**
 * 방어력만큼 줄인 피해. 줄이는 비율은 ARMOR_MAX_REDUCTION 을 넘지 않는다 (아무리 입어도 피해는 남는다).
 */
export function reduceDamageByArmor(amount) {
  const reduction = Math.min(CONFIG.ARMOR_MAX_REDUCTION, getTotalDefense() * CONFIG.ARMOR_REDUCTION_PER_POINT);
  return amount * (1 - reduction);
}

/**
 * 맞을 때마다 입은 방어구가 1씩 닳는다. 0 이 되면 그 칸을 비우고 깨지는 소리를 낸다.
 * @returns {boolean} 하나라도 깨졌는가
 */
export function wearArmor() {
  let isAnyBroken = false;
  state.armor.forEach((item, slotIndex) => {
    if (!item) return;
    item.durability -= 1;
    if (item.durability > 0) return;
    state.armor[slotIndex] = null;
    isAnyBroken = true;
  });
  if (isAnyBroken) playSound('armorBreak');
  return isAnyBroken;
}
