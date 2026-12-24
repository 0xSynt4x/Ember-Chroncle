// Small cut-paper actors. Faces, mantles and silhouettes are shared with the class chooser.
const mantles={warrior:'#de4930',ranger:'#239795',witch:'#9155c9',duelist:'#d63d63',templar:'#d89939',shadow:'#6a5dae',scion:'#6299d8'};
const headpieces={
  warrior:'<path fill="#673035" d="M73 33 60 6l19 11 10-16 9 19 13-6-5 23Z"/><path fill="#ea7046" d="m76 24-9-12 14 8 8-15 6 13-6-6-6 13Z"/>',
  ranger:'<path fill="currentColor" d="m68 46 2-20 15-15 15 7 9 15-16-5-12 17Z"/><path fill="#abeecc" d="m73 29 12-18 16 7 7 14-16-11Z"/>',
  witch:'<path fill="#241b39" d="M43 37 70 24 86-3l15 25 26 10-34-5Z"/><path fill="#dca7ff" d="m77 18 11-21-3 15 13 9Z"/>',
  duelist:'<path fill="#371727" d="M70 41 64 19 82 9l23 8-9 13-12-3Z"/><path fill="#df705b" d="M69 23 83 9l24 9-23-2Z"/>',
  templar:'<path fill="#b9793c" d="M69 40 63 7l16 14 11-21 6 20 14-9-6 23-9-4-5 14-3-14Z"/><path fill="#fff1ba" d="m90 0 6 20-6 7-6-6Z"/>',
  shadow:'<path fill="#26283e" d="M65 50 70 19 90 6l19 24-19-3-9 20Z"/><path fill="#a598d5" d="m70 22 20-16 20 25-19-16Z"/>',
  scion:'<path fill="#dcb678" d="M52 59 67 23 86 9l20 10 4 13-14-10-17 27-7-11Z"/><path fill="#ffebbf" d="m67 23 19-14 20 10-20-3Z"/>'
};
const arms={
  dagger:'<path fill="#b8bfdf" d="m111 81 25-31 17-4-11 20-24 20Z"/><path fill="#fff4c1" d="m111 81 25-31 17-4-14 10Z"/><path stroke="#eda868" stroke-width="4" d="m109 70 16 21m-21 4 13-14"/>',
  claw:'<path fill="#575779" d="m104 75 21-7 13 18-26 6Z"/><path fill="#ffdf93" d="m118 70 29-15-22 22 34-11-29 17 27-4-28 11Z"/>',
  axe:'<path d="m101 116 39-82" stroke="#995c37" stroke-width="6"/><path fill="#60788a" d="m114 24 19 16 24 4 10 12-9 22-18 6 5-17-29-15Z"/><path fill="#ffe6b2" d="M152 44q29 29-12 40l17-2 14-22Z"/>',
  bow:'<path d="M119 24Q163 73 119 126" fill="none" stroke="#ffc67b" stroke-width="5"/><path d="m119 24-19 49 19 53m-25-53h66l-9-4 4 4-4 4" stroke="#fff2bd" fill="none"/>',
  mace:'<path d="M102 111 145 34" stroke="#c59052" stroke-width="6"/><path fill="#637887" stroke="#ffcd86" stroke-width="3" d="m119 34 10-17 41 24-11 20Z"/>',
  wand:'<path d="m109 107 33-74" stroke="#b47740" stroke-width="5"/><path fill="#ffe8a8" d="m138 55-9-34 14 15L159 9l-5 31Z"/><path fill="#fca058" d="m140 21 9-20 4 17-8 10Z"/>',
  sword:'<path fill="#afcbd6" d="m117 78 49-43 7-19-17 9-45 47Z"/><path fill="#fff2bd" d="m117 78 56-62-7 19Z"/><path stroke="#cd9258" stroke-width="4" d="m102 63 23 24m-26 6 16-18"/>'
};
export function hero(id,weapon,crop=false){
  const arm=arms[weapon]||(['staff','sceptre'].includes(weapon)?arms.wand:weapon?arms.sword:'');
  return `<svg aria-hidden="true" class="actor-art" viewBox="${crop?'45 0 83 86':'0 -3 178 176'}" style="color:${mantles[id]}">
    <path fill="#101621" d="m67 86 51 11-2 31 10 26 14 6-1 7-31-1-13-39-9-3-17 36-2 8-35-1 17-12 7-33Z"/>
    <path fill="#4c5763" d="m58 130 17-9-12 32-11 3Zm41-13 17-4-2 17-6 9Z"/>
    <g class="mantle"><path fill="currentColor" d="M81 41C61 48 46 49 10 36l19 20L0 53l24 15-10 3 30 5C31 92 26 109 1 118l23 1-16 17 35-9-6 14 28-15 17-34Z"/>
    <path fill="#2b142c" opacity=".58" d="m74 55-56 7 38 12-36 43 26-8-15 16 37-24Z"/><path fill="#ffc076" d="M81 41Q50 52 10 36l22 12 29 4Z"/></g>
    <path fill="#131928" d="m64 56 17-14 24 8 8 23-9 14 14 24-21-5-6 11-32-16Z"/>
    <path fill="#596a79" d="m82 51 25 5-7 23-17-4-16-14Z"/><path fill="#aababc" d="m107 56-8 22-9-4 6-18Z"/>
    <path fill="#1d1f29" d="m69 36 4-16 18-8 12 16-1 17-11 9-17-5Z"/><path fill="#0c101e" d="m82 30 15-6 7 12-6 11-14-5Z"/>
    ${headpieces[id]}<path fill="#fff0ad" d="m88 33 10 1-4 3Z"/><path fill="#ffcc86" d="m103 29 3 8-5 8-3 1 5-10Z"/>
    <path fill="currentColor" d="m67 39 36 9 5 7-25 9-24-17Z"/><path fill="#ffd592" d="m65 40 38 8-13 2Z"/>
    <path fill="#ae7547" d="m66 80 37 5 2 8-40-8Z"/><path fill="#ffe4a3" d="m93 84 6 5-6 5-5-6Z"/>
    <g class="swing">${arm}<path fill="#273747" stroke="#0c1822" stroke-width="2" d="m68 55 20 20 25-3 6 9-30 13-32-24Z"/>
    <path fill="#637787" d="m79 78 29-5-1 10-19 5Zm-28-9 11-19 15-2 12 12-8 13Z"/><path fill="#ffc678" d="m51 69 11-19 15-2 12 12-18-6Z"/>
    <path fill="#eab57c" d="m91 75 5 11 3-1-5-11Zm13-2 4 10 4-1-5-10Z"/></g></svg>`;
}

const boneHead = '<path fill="#e5dfc4" d="m34 47-4-14 5-15 14-9 17 7 8 16-7 17-15 9-11-4Z"/><path fill="#a9a18a" d="m32 28 7-17 17-7 16 13-13-2-8 9-10 2Z"/><path fill="#151c25" d="m37 31 10-5 3 7-10 5Zm17 0 10-5 4 8-11 3Z"/><path fill="#b4fff0" d="m41 34 5-2 2 2-5 2Zm18-1 5-2 2 2-5 2Z"/><path fill="#a9a18a" d="m40 46 9 2 9-3 8 4-8 8-12-1-8-5Z"/>';
const boneLegs = '<path fill="#e1ddc4" d="m36 67 8 1 2 25-7 12-5-12Zm20 2 7-2 3 28-7 10-5-9Zm-26 43 10 1-2 13-11 3-4-4Zm35 1 10-4 9 14-5 4-15-3Z"/>';

function skeletonArt(caster) {
  const robe = caster ? '#22535a' : '#a54d3e';
  const clothes = caster
    ? '<path fill="#17343b" d="M31 48Q28 25 45 12l13-8 20 12 8 30 11 49-18 24-42-3-21-18Z"/><path fill="#35686a" d="m22 88 26 18-12 19-19-18Zm59 16 15-15 6 24-18 12-10-9Z"/>'
    : '<path fill="#3a2931" d="m42 55-19 7-8 39 15 13 23-10 21 12 17-12-6-37-22-13Z"/>';
  const weapon = caster
    ? '<path d="m83 84 15-63" stroke="#956343" stroke-width="5"/><path fill="#78e6cf" stroke="#d8d6bb" stroke-width="2" d="m96 20 2-15 5 11 6-12-1 17-6 6Z"/>'
    : '<path d="m84 69 12-40" stroke="#754a39" stroke-width="5"/><path fill="#afc5c6" stroke="#1a2630" stroke-width="2" d="m84 21 9-15 13 4 2 17-12 10Z"/><path fill="#7a302d" d="m31 19-14-9 8 15-16 4 17 4Zm34-7 14-9-7 17 13 3-17 6Z"/>';
  return clothes + boneLegs + '<path fill="' + robe + '" d="m25 64 21-10 9 12-4 32-22 9-11-10Zm38 3 19-8 9 35-12 10-20-11Z"/>' + boneHead +
    '<g class="summon-arm"><path d="m22 67-6 18 17 9 4-8-8-8 6-8m39 0 8 12 17-6-5-10-12 3-7-4" fill="#ddd8c3" stroke="#161d28" stroke-width="4" stroke-linejoin="round"/>' + weapon + '</g>';
}

function totemArt() {
  return '<path fill="#31434a" stroke="#111a23" stroke-width="4" d="m27 110 7-76 12-17h22l14 17 5 76Z"/><path fill="#53665f" d="m34 103 6-64 14 6-2 62Zm26 4 2-62 17-7 4 69Z"/><path fill="#c3c4a6" d="m41 54 13-8 17 7 3 15-8 13-16-1-11-13Z"/><path fill="#16232a" d="m45 59 8-4 3 8-8 4Zm18 1 8-4 2 8-8 4Z"/><path fill="#8af1d1" d="m49 60 3-2 2 4-3 2Zm18 1 3-2 2 4-3 2Z"/><path d="M55 13V2m-23 25-8-8m57 8 9-8" stroke="#c9a86f" stroke-width="4"/><path fill="#bc8755" d="M35 93h43v6H35Zm-3 11h50v5H32Z"/><path class="summon-core" fill="#75d9bd" d="m51 88 4-9 5 9-5 8Z"/>';
}

function spiritArt() {
  return '<path fill="#ff682d" d="M54 116Q12 111 25 70l13 11Q31 51 59 15q-1 30 15 43l10-17q26 44-5 68Z"/><path fill="#ffca69" d="M54 111Q30 99 43 71l9 11 10-36 17 34-9 24Z"/><path fill="#e8dfbf" d="m38 75 8-17 21-4 15 17-6 22-20 10-16-12Z"/><path fill="#371e28" d="m43 74 12-7 3 11-11 6Zm21 1 10-7 3 10-10 6Z"/><path fill="#fff0ab" d="m48 75 5-3 1 4-5 3Zm20 1 4-3 1 4-4 3Z"/>';
}

function golemArt(family='') {
  const palettes={
    'summon-chaos-golem':['#263b35','#526e59','#9ccb88','#9af1b4'],
    'summon-ice-golem':['#233c53','#547d9b','#b2e8f5','#abf4ff'],
    'summon-flame-golem':['#49352f','#925541','#f4a36c','#ff9d55'],
    'summon-lightning-golem':['#34394f','#6e7399','#d4d0ff','#c8c6ff'],
    'summon-stone-golem':['#343b3d','#6a7774','#b4c1ae','#e5d3a4'],
    'summon-carrion-golem':['#394638','#71834f','#d6bb77','#d6e092']
  };
  const [shadow,stone,light,core]=palettes[family]||['#14212b','#536b63','#88b0a1','#a7ffe0'];
  return `<path fill="${shadow}" stroke="#09141f" stroke-width="3" d="m32 32 19-15 22 8 14 27 16 16-3 32-17 13-11-16-4 28H43l-3-29-15 16-15-9-4-27 14-17Z"/><path fill="${stone}" d="m32 34 20-13 18 9-9 15-20 1Zm-12 25 21-10 8 22-15 23-16-4Zm45-10 20 4 12 20-7 15-19-9Zm-22 29 18-5 16 15-7 27H45Z"/><path fill="${light}" d="m43 46 11-6 9 6-3 16-13 3Z"/><path class="summon-core" fill="${core}" d="m43 75 12-10 13 9-13 20Z"/><path fill="#1a3134" d="m43 51 7-3 1 5-7 3Zm13-1 6-2 1 5-6 3Z"/>`;
}

const zombieArt = '<path fill="#526552" stroke="#121c20" stroke-width="4" d="m36 42-10 8-5 29 11 19 4 24-11 11 39 2-8-15 7-23 12-15-5-29-13-10-2-16-19 1Z"/><path fill="#78896d" d="m36 45 9 8 11-4 9 9 3 22-10 12-20-4-9-15 3-18Z"/><path fill="#9b604c" d="m31 56-13 5-8 27 9 17 9-7-5-14 8-11Zm38 2 15 8 8 20-9 13-8-7 4-11-8-8Z"/><path fill="#182126" d="m36 60 10-2 3 8-11 3Zm18-1 9 3-1 7-10-3Z"/><path fill="#c8a875" d="m27 114 14 1-2 11-16 3-6-5Zm34 1 13-4 10 12-5 5-17-2Z"/><path fill="#b9c5a4" d="m41 77 10 4 9-6 3 9-11 9-13-7Z"/>';
const spectreArt = '<path fill="#73b3bd" opacity=".8" d="M54 11Q26 20 33 52l-12 13 17-4-19 28 18-8-4 31 17-17 17 22 4-32 19 13-11-27 17 4-16-21Q87 18 54 11Z"/><path fill="#294854" d="m42 38 9-14 18 3 10 18-5 19-18 10-16-13Z"/><path fill="#10232f" d="m45 43 10-5 3 8-10 4Zm17 1 8-5 3 8-8 4Z"/><path fill="#b7fff0" d="m48 45 4-3 2 4-5 3Zm18 2 3-3 2 4-4 3Z"/><path fill="#b7fff0" opacity=".55" d="m27 102 12-18 1 29Zm53-10 15 14-19-2Z"/>';
const skeletonArcherArt = '<path fill="#29323a" d="m39 54-12 9 2 35 14 12-6 15 27 1-4-18 14-15-6-30-15-10Z"/>' + boneLegs + boneHead + '<path d="M83 20Q110 57 83 93M84 21 75 57l9 36m-13-37h27" fill="none" stroke="#f3d391" stroke-width="4"/><path d="m45 67 20 9 8-4" fill="none" stroke="#ddd8c3" stroke-width="5"/>';
const sentinelArt = '<path fill="#48505b" stroke="#131b25" stroke-width="4" d="m31 45 8-17 17-10 18 9 8 19 8 41-13 28H38L24 91Z"/><path fill="#a8b7b2" d="m39 42 17-13 18 13-4 17-14 8-15-9Zm-8 28 17-7 8 14-4 25-15 7-9-20Zm31 7 12-12 11 13-8 24-13-2Z"/><path fill="#c9a86f" d="m54 18 7-17 8 17 18 2-14 11-11-3-11 4-12-11Z"/><path fill="#101b25" d="m44 47 9-3 2 8-9 3Zm19 0 8-3 2 8-9 3Z"/><path fill="#8ff0d0" d="m52 54 5 2 4 13-7 11-6-13Z"/><path stroke="#b9c9c3" stroke-width="5" d="m29 90-9 30m61-32 12 29"/>';
const guardianArt = '<path fill="#35434d" stroke="#111b24" stroke-width="4" d="m32 45 9-19 14-7 16 8 9 19 7 45-13 29H35L22 91Z"/><path fill="#8d9da0" d="m42 43 13-13 16 12-3 18-14 8-14-10Zm-9 28 17-9 8 15-3 29-17 7-10-21Zm31 6 12-14 11 17-8 24-13-3Z"/><path fill="#bd8755" d="m52 22 5-17 7 16 14 5-13 6-15-3-11 5-6-8Z"/><path fill="#151e27" d="m46 47 7-3 2 7-8 3Zm17 0 7-3 2 7-8 3Z"/><path fill="#c9e5d4" d="m51 57 6 2 3 12-7 9-7-13Z"/><path d="m78 92 23 30m-17-39 14-16" stroke="#b9c8ce" stroke-width="5"/><path fill="#d7e1d8" d="m91 17 7 14 14 2-11 9-3 15-8-13-14-4 12-8Z"/>';
const animatedWeaponArt = '<path d="M54 119 57 31" stroke="#b8a06e" stroke-width="6"/><path fill="#d8e6df" stroke="#314552" stroke-width="4" d="m58 5 20 30-9 42-13 20-13-20-8-42Z"/><path fill="#9bceb9" d="m57 15 10 24-10 40-9-40Z"/><path d="m39 55 18 6 20-6M45 91l12 12 12-12M51 114l7 13 7-13" fill="none" stroke="#e8cf93" stroke-width="5"/>';
const crawlerArt = '<path fill="#425b58" stroke="#101e25" stroke-width="4" d="m54 33 15 10 15-4 13 17-6 24 11 17-25 6-8 16H44l-7-17-20-9 11-22-8-18 18-17Z"/><path fill="#82a995" d="m37 49 18-9 18 8 7 17-15 16-23-6-9-13Z"/><path fill="#19252b" d="m42 53 11-3 2 9-12 3Zm19 0 10-4 3 9-11 3Z"/><path fill="#d4b481" d="m43 40-13-20 5-3 19 17m14 4 15-22 5 3-14 26m-36 45-20 14-3-5 20-20m45 3 21 12-2 5-26-13"/><path d="m53 31 4-20 9-8 6 18-12 17Z" fill="#bd7657" stroke="#182229" stroke-width="3"/>';
const holyRelicArt = '<circle cx="55" cy="58" r="22" fill="#344c55" stroke="#c5ae79" stroke-width="5"/><path fill="#f0d79b" d="m51 8 8-7 8 8-3 38 18 7-5 11-16-5-2 36-8 9-7-9-1-36-18 7-5-10 23-11Z"/><path fill="#8bf2d4" d="m46 53 10-7 12 8-3 15-11 7-10-9Z"/><path d="m26 40-15-9m83 10 14-11m-78 58-18 9m75-11 19 10" stroke="#efe2b8" stroke-width="4"/>';
function skitterbotArt(actor){
  const actorId=String(actor||'').toLowerCase();
  const palette=actorId.includes('cold')
    ? {shell:'#263d49',plate:'#6faab7',eyes:'#c4f8ff',trim:'#bceff8',core:'#7ee6ff'}
    : actorId.includes('lightning')
      ? {shell:'#30354a',plate:'#7778a7',eyes:'#eee8ff',trim:'#d5ccff',core:'#b7a8ff'}
      : actorId.includes('fire')
        ? {shell:'#42312e',plate:'#a96850',eyes:'#fff0bc',trim:'#ffc27b',core:'#ff8353'}
        : {shell:'#263b43',plate:'#73898a',eyes:'#b5fff0',trim:'#bfaa76',core:'#8cf1d0'};
  return `<path fill="${palette.shell}" stroke="#121d24" stroke-width="4" d="m30 52 12-16 27-2 15 16 6 27-11 17-30 2-18-17Z"/><path fill="${palette.plate}" d="m40 52 13-8 19 4 9 15-8 14-23 4-12-12Z"/><path fill="${palette.eyes}" d="m46 59 8-5 6 7-8 5Zm17 0 8-4 5 7-8 4Z"/><path d="m30 61-16-17m18 30-20 8m69-28 18-15m-15 45 20 12M48 37l-6-21 13-10 7 13-5 17m12 0 10-17 13 8-9 17" fill="none" stroke="${palette.trim}" stroke-width="5"/><circle cx="55" cy="81" r="6" fill="${palette.core}"/><circle cx="69" cy="81" r="6" fill="${palette.core}" opacity=".72"/>`;
}
const bowCloneArt = '<path fill="#36494e" d="m43 38 13-9 18 7 10 23 5 38-16 25H39L25 96 33 60Z"/><path fill="#718d80" d="m43 44 13-8 15 9 6 20-8 13-21-2-9-16Z"/><path fill="#18252d" d="m44 50 9-4 3 8-9 4Zm17 0 8-4 3 8-9 4Z"/><path d="M85 19Q114 65 85 109M85 20 74 64l11 45M72 64h25" fill="none" stroke="#e8d49f" stroke-width="4"/><path d="m38 62 27 9" stroke="#8fc6bd" stroke-width="5"/>';
const reaperArt = '<path fill="#1d2731" d="M37 55 28 37l18-23 20-6 21 20-9 30 19 56-21 12-17-34-14 36-24-9 22-56Z"/><path fill="#475a65" d="m44 25 18-13 16 18-8 23-19 8-13-15Z"/><path fill="#111922" d="m48 34 11-5 4 9-12 4Zm15 4 9-5 3 8-9 5Z"/><path fill="#d1c6a3" d="m48 49 11 3 10-5-4 12-10 7-10-8Z"/><path d="m79 84 19-65m-10 17q34-25 45 5-23-10-38 15" fill="none" stroke="#b7c8c1" stroke-width="5"/><path fill="#9ff4d5" d="m54 78 6-9 6 9-6 12Z"/>';
const sentinelPurityArt = '<path fill="#49634f" stroke="#19251f" stroke-width="4" d="m29 44 10-20 17-9 19 12 9 21 6 44-16 25H35L20 92Z"/><path fill="#b9c7a5" d="m40 42 17-14 17 14-4 19-14 8-15-10Zm-9 31 17-8 10 12-4 26-18 7-12-20Zm32 6 14-14 13 17-9 23-14-2Z"/><path fill="#d6c78b" d="m53 20 7-16 9 16 19 4-16 10-11-4-12 5-12-12Z"/><path fill="#17231e" d="m45 47 8-3 3 8-9 3Zm18 0 8-3 2 8-9 3Z"/><path fill="#f0e7b2" d="m52 57 6 2 4 12-7 9-7-13Z"/><path d="m24 89-8 30m64-33 11 32" stroke="#d5dbb3" stroke-width="5"/>';
const phantasmArt = '<path fill="#283344" d="M53 9Q26 22 35 49L19 69l21-5-17 34 19-9-6 30 18-17 16 18 3-29 23 14-12-28 20 4-20-23Q88 15 53 9Z"/><path fill="#a39ad8" d="m43 36 10-12 18 5 10 16-8 18-16 7-17-12Z"/><path fill="#171e30" d="m46 42 10-5 3 8-10 4Zm17 1 8-5 3 8-8 4Z"/><path fill="#eedbff" d="m49 45 5-3 2 4-5 3Zm19 1 4-3 2 4-4 3Z"/><path fill="#8bf1d4" opacity=".65" d="m31 100 12-24 2 35Zm44-12 15 23-20-6Z"/>';
const unknownMinionArt = '<path fill="#253543" stroke="#182530" stroke-width="4" d="m55 8 20 14 7 25 18 15-14 17 5 27-26-8-12 22-15-21-27 5 7-27L0 59l25-11 7-25Z"/><path fill="#718a8b" d="m39 37 16-14 19 11 9 17-10 16-20 7-17-13Z"/><circle cx="49" cy="48" r="5" fill="#b5fff0"/><circle cx="68" cy="47" r="5" fill="#ffca81"/><path d="M54 58 65 56l-4 12h-9Z" fill="#1a2730"/><path d="m26 82-15 19m72-17 18 13M37 27 28 7m39 19L78 6" stroke="#d0b984" stroke-width="4"/>';

function summonDrawing(kind,family,actor){
  switch(kind){
    case 'totem':return totemArt();
    case 'srs':case 'raging-spirit':return spiritArt();
    case 'golem':return golemArt(family);
    case 'skeleton-archer':return skeletonArcherArt;
    case 'skeleton-mage':return skeletonArt(true);
    case 'skeleton':return skeletonArt(false);
    case 'zombie':return zombieArt;
    case 'spectre':return spectreArt;
    case 'sentinel-of-dominance':return sentinelArt;
    case 'sentinel-of-absolution':return sentinelArt+'<ellipse cx="57" cy="18" rx="28" ry="8" fill="none" stroke="#f9e6ad" stroke-width="4"/><path d="m17 45 10 13-12 8 15 15m64-39-9 15 12 6-13 17" fill="none" stroke="#f9e6ad" stroke-width="3"/>';
    case 'sentinel-of-purity':return sentinelPurityArt;
    case 'animated-guardian':case 'guardian':return guardianArt;
    case 'animated-weapon':case 'weapon':return animatedWeaponArt;
    case 'agony-crawler':return crawlerArt;
    case 'phantasm':return phantasmArt;
    case 'holy-relic':return holyRelicArt;
    case 'holy-armament':return animatedWeaponArt+'<circle cx="56" cy="64" r="39" fill="none" stroke="#f5dfa5" stroke-width="3"/><path d="M14 65h18m48 0h18M56 16v14m0 66v16" stroke="#fff2bb" stroke-width="4"/>';
    case 'skitterbot':return skitterbotArt(actor);
    case 'bow-clone':return bowCloneArt;
    case 'reaper':return reaperArt;
    default:return unknownMinionArt;
  }
}
const variantMarks={
  slamming:'<path d="m16 111 18-10-8 15 20-10m48 5-18-10 8 15-20-10m-25 8 9-5m20 0 9 5" fill="none" stroke="#ffd38b" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  falling:'<path d="M55 1v25m-11-11 11 13 11-13" fill="none" stroke="#ffd99a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="55" cy="5" r="3" fill="#fff1c0"/>',
  transience:'<path d="M5 82Q16 37 39 54m27 0q25-20 39 16M12 94q14-20 30-10m28-2q19-11 29 5" fill="none" stroke="#c8fff0" stroke-width="5" stroke-linecap="round" opacity=".9"/>',
  vaal:'<path d="M55 4 64 20 82 24 68 36 72 54 55 44 38 54 42 36 28 24 46 20Z" fill="#ff665d" stroke="#ffd0ad" stroke-width="2"/>',
  inspiring:'<path d="M20 42Q55 2 90 42M27 39Q55 15 83 39" fill="none" stroke="#ffe6a5" stroke-width="5" stroke-linecap="round"/>',
  smiting:'<path d="m77 4-17 25 13 1-25 30 9-25-13-1Z" fill="#fff1a6" stroke="#fff8d7" stroke-width="2" stroke-linejoin="round"/>',
  'self-reflection':'<path d="M91 31q17 39-1 74m-69-74Q4 70 22 105m65-70q11 30 0 54M23 35Q12 65 24 89" fill="none" stroke="#b4e4dc" stroke-width="5" stroke-linecap="round" opacity=".9"/>',
  'ranged-arms':'<path d="m80 38 23-21m-25 34 29-11m-29 27h31" stroke="#d9e7df" stroke-width="5" stroke-linecap="round"/><path d="m97 14 7 3-1 8m-1 12 9 5-7 7" fill="none" stroke="#fff2bd" stroke-width="3"/>',
  enormity:'<ellipse cx="55" cy="69" rx="50" ry="62" fill="none" stroke="#f5d18f" stroke-width="4" opacity=".88"/>',
  hordes:'<g fill="#ffe0a2" stroke="#fff2c8" stroke-width="2"><circle cx="17" cy="52" r="6"/><circle cx="94" cy="40" r="6"/><circle cx="93" cy="91" r="5"/><circle cx="18" cy="100" r="4"/></g>',
  maelstrom:'<path d="M8 72q23-34 47 0t47 0M12 87q20-28 42 0t42 0M24 98q14-18 30 0t30 0" fill="none" stroke="#a8f4e7" stroke-width="5" stroke-linecap="round" opacity=".95"/>',
  shattering:'<path d="m10 39 18 12-14 15m76-27L74 52l17 14M12 92l18-10-7 21m69-12L74 82l11 20" fill="none" stroke="#dcfaff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  meteor:'<path d="M8 8 39 34 19 30 41 49" fill="none" stroke="#ff9a58" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="11" cy="10" r="5" fill="#ffe0a2"/>',
  safeguarding:'<path d="M55 10 96 28v34q-5 35-41 52Q14 97 14 62V28Z" fill="none" stroke="#f1dfa9" stroke-width="5" stroke-linejoin="round" opacity=".9"/>',
  conviction:'<circle cx="55" cy="68" r="40" fill="none" stroke="#fff0bd" stroke-width="5" opacity=".95"/><path d="M55 17v14m-38 37h14m48 0h14m-38 38V91" stroke="#fff0bd" stroke-width="4"/>',
  scavenging:'<path d="m11 96 14-24 15 24Zm54-34 13-23 15 23Z" fill="#e9d39a" stroke="#fff0bd" stroke-width="3" stroke-linejoin="round"/>',
  'bombarding-clones':'<g stroke="#ffdc9a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="m78 36 25-22m-23 26 22-2-4-20m-18 57 25-13m-22 18 21 4 2-20"/></g>',
  'prismatic-clones':'<g fill="none" stroke-width="4"><circle cx="55" cy="70" r="38" stroke="#ffb6a3"/><circle cx="55" cy="70" r="46" stroke="#8df1e5"/><circle cx="55" cy="70" r="54" stroke="#c6b5ff"/></g>',
  revenants:'<path d="M19 76Q5 48 32 27m59 0q25 22 9 50M23 92q-8-18 9-30m50-1q17 12 9 31" fill="none" stroke="#b7caff" stroke-width="6" stroke-linecap="round" opacity=".82"/>',
  eviscerating:'<path d="m71 37 28-25M72 53l31-13M70 70h34" stroke="#f0e6d0" stroke-width="6" stroke-linecap="round"/>',
  shock:'<path d="m78 4-17 27h14L52 62l8-26H46Z" fill="#d5c8ff" stroke="#f2eaff" stroke-width="2" stroke-linejoin="round"/>',
  chill:'<path d="M55 4v42m-19-31 38 22m-38 0 38-22m-19-11-7 8m7 34-7 8m26-30 9-2m-47 0-9-2" stroke="#b8f0ff" stroke-width="5" stroke-linecap="round"/>',
  base:''
};
const familyMarks={
  'summon-chaos-golem':'<path d="M27 44 17 26l19 10m40 2 16-18-5 26" fill="#8fad6e"/><circle cx="25" cy="69" r="7" fill="#b5d779" opacity=".8"/>',
  'summon-ice-golem':'<path d="m25 53-9-25 18 11 3-26 13 10m25 18 15-20 1 27" fill="#b9eef4" stroke="#547d9b" stroke-width="2"/>',
  'summon-flame-golem':'<path d="M34 32q-8-15 5-30l7 17 13-17-1 18 16-10-5 24" fill="#ffb65e"/><path d="m15 79 7-18 5 25m60-8 9-22 1 28" fill="#ff9360"/>',
  'summon-lightning-golem':'<path d="m28 13-10 24 12-2-5 21m61-44L75 38l13-3-7 23" fill="none" stroke="#e5dcff" stroke-width="4"/>',
  'summon-stone-golem':'<path d="m18 49-7-17 21 1 10-10 4 18m33 2 16-10 4 22" fill="#8b9784" stroke="#343b3d" stroke-width="3"/>',
  'summon-carrion-golem':'<path d="m27 49-14-26 5-4 20 19m40 5 13-29 5 3-8 33m-51 52 14-9 20 7-1 8-20-7-13 8" fill="#d8c79a"/>',
  'blink-arrow':'<path d="M20 34Q4 65 22 99m-8-17 8 17-17-1" fill="none" stroke="#9fe9e1" stroke-width="4"/>',
  'mirror-arrow':'<path d="M19 26h13M19 26v79h13m64-79h-9m9 0v79h-9" fill="none" stroke="#e5c78f" stroke-width="3" opacity=".85"/>'
};
const summonFamilyAccents={
  'raise-zombie':'#b9d783','raise-spectre':'#90e9f1','summon-skeletons':'#e4d9b8',
  'dominating-blow':'#f3d58e','animate-guardian':'#a8c6bd','animate-weapon':'#dce8df',
  'summon-raging-spirit':'#ff9b61','herald-of-agony':'#c0e98b','herald-of-purity':'#f0e3b2',
  'blink-arrow':'#9fe9e1','mirror-arrow':'#e5c78f','summon-chaos-golem':'#b5f195',
  'summon-ice-golem':'#a9f0ff','summon-flame-golem':'#ffad66','summon-lightning-golem':'#d0c7ff',
  'summon-stone-golem':'#e6d5a6','summon-carrion-golem':'#dce69b','summon-holy-relic':'#a8f3d3',
  'summon-skitterbots':'#8cf1d0','absolution':'#f0d79b','summon-reaper':'#b7c8c1','holy-strike':'#ffe4a3'
};
const summonVariantAccents={
  archers:'#f3d391',mages:'#a5e9f4',slamming:'#ffd38b',falling:'#ffd99a',transience:'#c8fff0',
  vaal:'#ff7068',inspiring:'#ffe6a5',smiting:'#fff1a6','self-reflection':'#b4e4dc',
  'ranged-arms':'#d9e7df',enormity:'#f5d18f',hordes:'#ffe0a2',maelstrom:'#a8f4e7',
  shattering:'#b4efff',meteor:'#ff9a58',safeguarding:'#d2f2cf',conviction:'#fff0bd',
  scavenging:'#e9d39a','bombarding-clones':'#ffdc9a','prismatic-clones':'#cbb9ff',
  revenants:'#b7caff',eviscerating:'#f0e6d0',shock:'#d5c8ff',chill:'#b8f0ff',
  fire:'#ff8a50',ember:'#ff8a50',cold:'#8beaff',frost:'#8beaff',ice:'#8beaff',
  lightning:'#c2bdff',chaos:'#bcff79',base:''
};
const summonKindAccents={
  zombie:'#b9d783',spectre:'#90e9f1',skeleton:'#e4d9b8','skeleton-archer':'#f3d391',
  'skeleton-mage':'#a5e9f4',golem:'#9ef3d6',totem:'#8af1d1','raging-spirit':'#ff9b61',
  'animated-guardian':'#a8c6bd','animated-weapon':'#dce8df','agony-crawler':'#c0e98b',
  'holy-relic':'#a8f3d3','holy-armament':'#f0d79b',skitterbot:'#8cf1d0',reaper:'#b7c8c1',
  'bow-clone':'#e5c78f','sentinel-of-dominance':'#8ff0d0',
  'sentinel-of-absolution':'#f0d79b','sentinel-of-purity':'#f0e3b2',phantasm:'#c6b5ff'
};
export function summonAccent(kind='skeleton',variant='base',family='',actor=''){
  const normalized=String(variant||'base').toLowerCase();
  const actorId=String(actor||'').toLowerCase();
  if(kind==='skitterbot'){
    if(actorId.includes('cold'))return '#9eeeff';
    if(actorId.includes('lightning'))return '#c5baff';
    if(actorId.includes('fire'))return '#ff9a64';
  }
  return summonVariantAccents[normalized]||summonFamilyAccents[family]||summonKindAccents[kind]||'#9ef3d6';
}
export function summonArt(kind='skeleton',variant='base',family='',actor='') {
  const drawing=summonDrawing(kind,family,actor);
  const normalized=String(variant||'base').toLowerCase();
  const variantColor=summonAccent(kind,normalized,family,actor);
  const mark=(familyMarks[family]||'')+(variantMarks[normalized]||'');
  return '<svg aria-hidden="true" class="summon-art" viewBox="0 0 110 132" focusable="false" data-family="'+family+'" data-variant="'+normalized+'" style="--summon-core-color:'+variantColor+';--summon-accent:'+variantColor+'"><style>.summon-core{fill:var(--summon-core-color,#9ef3d6)}</style><path fill="#09131e" opacity=".7" d="M12 121Q55 107 99 121l5 7H9Z"/>' + drawing + mark + '</svg>';
}
export const fire=`<div class="campfire"><svg viewBox="0 0 80 85" aria-hidden="true"><path stroke="#743d29" stroke-width="7" d="m7 80 60-13m-56 1 55 12"/><path fill="#ff681e" d="M36 76Q5 69 20 31l9 9Q28 17 47 3q-5 21 6 33l7-10Q75 70 36 76"/><path fill="#ffda64" d="M37 75Q19 66 30 47l9 6 4-24Q70 67 37 75"/><path fill="#fff5ab" d="M35 75 42 51l6 20Z"/></svg></div>`;
export const sparks=`<div class="sparks" aria-hidden="true">${Array.from({length:24},(_,i)=>`<i style="left:${i*47%99}%;bottom:${i*13%45}%;animation-delay:-${i*.63}s;animation-duration:${4+i%5}s"></i>`).join('')}</div>`;
