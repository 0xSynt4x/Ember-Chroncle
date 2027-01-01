// PoB Data/Misc.lua monsterAllyLifeTable, actor levels 1–100.
// Shared by minions and totems. Preserve the approved owner-relative
// life scaling at the call sites; this module only supplies base life.
const ACTOR_LIFE = [15,16,18,20,22,24,27,29,32,35,38,41,44,48,52,56,60,65,70,75,81,87,93,99,106,114,121,130,138,148,158,168,179,190,203,215,229,244,259,275,292,310,328,348,369,392,415,440,465,493,522,552,584,618,653,691,730,772,816,862,910,961,1015,1072,1131,1194,1260,1329,1402,1478,1559,1644,1733,1827,1926,2029,2138,2253,2373,2500,2633,2773,2919,3074,3236,3406,3585,3773,3970,4178,4395,4624,4864,5116,5381,5659,5951,6257,6578,6916];

export function actorLife(level) {
  return ACTOR_LIFE[Math.max(0, Math.min(ACTOR_LIFE.length - 1, Math.trunc(level || 1) - 1))];
}
