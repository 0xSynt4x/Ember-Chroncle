// Single source for essence Chinese names (wardrobe + league panels).
const TIER={Whispering:'低语',Muttering:'呢喃',Weeping:'哀泣',Wailing:'悲鸣',Screaming:'尖啸',Shrieking:'咆哮',Deafening:'震耳'};
const TYPE={Hatred:'憎恨',Woe:'悲伤',Greed:'贪婪',Contempt:'蔑视',Sorrow:'悲哀',Anger:'愤怒',Torment:'折磨',Fear:'恐惧',Suffering:'苦难',Rage:'狂怒',Wrath:'怒火',Doubt:'疑虑',Anguish:'痛苦',Loathing:'厌恶',Spite:'怨恨',Zeal:'热忱',Misery:'悲惨',Dread:'畏惧',Scorn:'轻蔑',Envy:'嫉妒',Hysteria:'歇斯底里',Insanity:'疯狂',Horror:'惊恐',Delirium:'谵妄'};
export function essenceNameZh(name){const m=/^(?:(\w+) )?Essence of (\w+)$/.exec(name||'');return m?`${m[1]?TIER[m[1]]||'':''}${TYPE[m[2]]||''}精华`:'精华';}
