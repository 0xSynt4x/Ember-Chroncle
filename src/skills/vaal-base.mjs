// Vaal gems also grant their normal skill (PoE original). The idle
// abstraction decided 2026-12-31: no souls -> cast the normal version,
// souls full -> cast the Vaal version. This table is the single
// Vaal -> normal skill id mapping; most ids strip the vaal- segment,
// summon-family custom ids are listed explicitly.
const VAAL_BASE_OVERRIDES = Object.freeze({
  'vaal-summon-skeletons': 'summon-skeletons',
  'vaal-domination': 'dominating-blow',
  'vaal-animate-weapon': 'animate-weapon',
  'vaal-absolution': 'absolution',
  // Hand-written skill ids whose pob- twin does not exist in SKILLS.
  'pob-vaal-fireball': 'fireball',
  'pob-vaal-double-strike': 'double',
  'pob-vaal-arc': 'lightning',
  'pob-vaal-reave': 'reave',
  // Impurity gems grant the Purity aura of the same element.
  'pob-vaal-impurity-of-fire': 'pob-purity-of-fire',
  'pob-vaal-impurity-of-ice': 'pob-purity-of-ice',
  'pob-vaal-impurity-of-lightning': 'pob-purity-of-lightning',
});

export function vaalBaseSkillId(definitionId) {
  if (typeof definitionId !== 'string') return null;
  if (Object.hasOwn(VAAL_BASE_OVERRIDES, definitionId)) {
    return VAAL_BASE_OVERRIDES[definitionId];
  }
  if (definitionId.startsWith('pob-vaal-')) {
    return 'pob-' + definitionId.slice('pob-vaal-'.length);
  }
  if (definitionId.startsWith('vaal-')) {
    return 'pob-' + definitionId.slice('vaal-'.length);
  }
  return null;
}

export const isVaalSkillId = definitionId => vaalBaseSkillId(definitionId) !== null;
