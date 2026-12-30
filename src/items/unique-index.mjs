// Shared unique/corruption indexes (循环优化第4批): pob-uniques,
// unique-skills, unique-systems and unique-socketed each rebuilt the
// same Maps from the same data at load. One copy, data-layer imports
// only, so no import cycle can form through here.
import {POB_UNIQUES} from '../data/pob-unique-data.mjs';
import {POB_CORRUPTION_ROWS} from '../data/pob-corruption-data.mjs';

export const POB_UNIQUE_BY_ID = new Map(POB_UNIQUES.map(def => [def.id, def]));
export const CORRUPTION_LINES_BY_ID = new Map(
  POB_CORRUPTION_ROWS.map(row => [row[0], row[1]]));
