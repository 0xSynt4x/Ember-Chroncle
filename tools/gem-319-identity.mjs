// Names can change across PoB editions. Support is part of the physical
// gem identity: Barrage and Barrage Support are two distinct 3.19 gems.
const renamed = {
  'holy sweep':'sweep', 'dark bargain':'dark pact',
  'multiple projectiles':'lesser multiple projectiles',
  'more duration':'increased duration',
};
export function gem319Name(name){
  const normalized=String(name??'').trim().toLowerCase().replace(/ support$/,'');
  return renamed[normalized]??normalized;
}
export const gem319Key=(name,support=false)=>gem319Name(name)+'|'+(support?'support':'active');
