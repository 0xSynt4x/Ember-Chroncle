// The scenery is painted once per composition. Its private seed never consumes combat rolls.
const palettes=[
  ['#101d35','#456887','#fa9970','#ffdc94','#203749'],['#091f2a','#277070','#9cd8ae','#fff5ab','#153939'],
  ['#19162c','#746181','#edb397','#ffdaae','#40354c'],['#091628','#195888','#7edcef','#c8ffff','#19334e'],
  ['#351d31','#a44742','#f8995d','#ffe5a3','#542433'],['#16162b','#4b4265','#bb94ad','#ffcebb','#2c293e'],
  ['#102840','#427caa','#bee9fa','#ffffff','#223b57'],['#220e1f','#89232b','#fc6227','#ffdb55','#441722'],
  ['#1b2032','#70625d','#e9b770','#fff3ce','#433437'],['#121638','#4253a5','#b68cde','#ffe4fa','#212955'],
  ['#140d29','#4e2678','#be68d4','#ffbfea','#341d4b'],['#090c1f','#36335b','#d27178','#ffe69f','#231c3f']
];
const cache=new Map(), mounted=new WeakMap();
let paper;
export const scenery=(id=0,mode='field')=>`<canvas class="scenery" data-zone="${id}" data-scene="${mode}" aria-hidden="true"></canvas>`;
export function mountScenery(){
  for(const canvas of document.querySelectorAll('canvas.scenery')){
    const key=canvas.dataset.scene+':'+canvas.dataset.zone;
    if(mounted.get(canvas)===key&&canvas.width===1440&&canvas.height===810)continue;
    if(!cache.has(key)){
      if(cache.size>=4)cache.delete(cache.keys().next().value);
      const surface=document.createElement('canvas');
      surface.width=1440;surface.height=810;
      draw(surface.getContext('2d'),Number(canvas.dataset.zone),canvas.dataset.scene==='title');
      cache.set(key,surface);
    }
    const image=cache.get(key);canvas.width=image.width;canvas.height=image.height;
    canvas.getContext('2d').drawImage(image,0,0);
    mounted.set(canvas,key);
  }
}
function draw(c,id,title){
  let seed=39854+id*873;
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const [night,sky,dawn,sun,ink]=palettes[Math.abs(id)%palettes.length];
  c.scale(1.5,1.5);
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const disk=(x,y,rad,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,rad,0,7);c.fill();};
  const poly=(pts,col)=>{c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.closePath();c.fillStyle=col;c.fill();};
  function grad(start,end,colors){const g=c.createLinearGradient(0,start,0,end);colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;}
  function halo(x,y,radius,color){const g=c.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');disk(x,y,radius,g);}
  function ridge(x,y,x2,y2,amp,depth=6){
    if(depth===0)return [[x,y]];
    const a=(x+x2)/2,b=(y+y2)/2+(r()-.5)*amp;
    return [...ridge(x,y,a,b,amp*.61,depth-1),...ridge(a,b,x2,y2,amp*.61,depth-1)];
  }
  // At centred cover the common safe window is x=116..844, y=75..465.
  // The top of the eclipse (including the fine outer arc) stays below that cut.
  const X=title?636:484,Y=title?194:173,R=title?92:66;
  const near='#101522',deep='#090f1a';
  function shape(d,fill,edge,width=1){
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p,'evenodd');}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);}
  }
  const line=(d,col,w)=>shape(d,null,col,w);
  function stamp(x,y,sx,sy,paint){
    c.save();c.translate(x,y);c.scale(sx,sy);paint();c.restore();
  }
  function sides(paint){paint(1);stamp(960,0,-1,1,()=>paint(-1));}
  function mist(y,h,color){rect(0,y,960,h,grad(y,y+h,[color.slice(0,7)+'00',color,color.slice(0,7)+'00']));}
  function point(x,y,size,col=sun){
    halo(x,y,size*7,col+'70');disk(x,y,size,col);
    poly([[x-size*5,y],[x,y-size*.43],[x+size*5,y],[x,y+size*.43]],col);
  }
  rect(0,0,960,540,grad(0,315,[night,sky,dawn,sun]));
  halo(X,Y+77,335,dawn+'da');halo(X,Y,200,sun+'be');
  for(let i=0;i<430;i++){
    const x=r()*960,y=r()*236,size=r()**5*1.4+.2;
    disk(x,y,size,`rgba(255,241,203,${r()*.68})`);
    if(size>1.54){rect(x-4,y,8,.6,sun);rect(x,y-5,.5,10,sun);}
  }
  // Engraved eclipse: split outer arc, chipped corona and orbiting stones.
  halo(X,Y,R+53,sun);disk(X,Y,R,grad(Y-R,Y+R,[night,ink,sky+'95']));
  for(const [radius,width,from,to,col] of [[R,2.6,-2.9,1.82,sun],[R,1.3,2,3.28,sun],[R+7,.8,3.2,5.4,sun],[R+16,.6,-1.65,.3,sun],[R+7,1,0,1.55,sun],[R-3,.7,-2,1,sun]]){
    c.beginPath();c.arc(X,Y,radius,from,to);c.lineWidth=width;c.strokeStyle=col;c.shadowBlur=8;c.shadowColor=dawn;c.stroke();c.shadowBlur=0;
  }
  for(let i=0;i<250;i++){
    const t=r()*6.28,dist=R+Math.pow(r(),4)*24,x=X+dist*Math.cos(t),y=Y+dist*Math.sin(t),n=r()**4*3+.3;
    poly([[x,y],[x+n,y-n*2],[x+n*1.5,y+n]],r()<.78?sun:ink);
  }
  for(let i=0;i<75;i++){
    const x=r()*1100-220,y=5+r()*276,w=r()*260+64,h=r()*26+2;
    if(x<X+R+15&&x+w>X-R-15&&Math.abs(y-Y)<R+h)continue;
    const top=ridge(x,y,x+w,y-h*.55,h,6),bottom=ridge(x+w,y-h*.55,x,y+5,h*.62,5);
    c.globalAlpha=r()*.4+.06;poly([...top,...bottom],y>218?dawn:ink);
    c.globalAlpha=.35;rect(x+w*.22,y+2,w*.52,r()*1.6,y>100?sun:sky);
  }
  c.globalAlpha=1;
  // Receding headlands with broken facets.
  for(let j=0;j<3;j++){
    const base=(title?303:270)+j*20,color=[sky+'69',ink+'78',ink+'cf'][j];
    let px=-25,py=base-74;
    while(px<960){
      const x=px+35+r()*98,fall=Math.max(0,Math.abs(x-X)-R-34)/340;
      const y=base-fall*(r()*(id===6?137:69)+10);
      const edge=ridge(px,py,x,y,16+fall*14,5);
      poly([...edge,[x+1,y],[x+1,355],[px,355]],color);
      if(y<py)poly([...edge,[x,y],[x-16,y+32],[x-9,y+24],[px,py+23]],dawn+'24');
      px=x;py=y;
    }
  }
  // Low clouds in the pass. Only the coast has a sea and reflected sunlight.
  rect(0,267,960,90,grad(267,357,[dawn+'00',dawn+'87',dawn]));
  rect(0,315,960,225,grad(315,391,[dawn,sky,ink]));
  for(let i=0;i<23;i++){
    const x=r()*1100-230,y=287+r()*59,w=90+r()*295;
    poly([...ridge(x,y,x+w,y-8,12,5),[x+w,y-8],[x+w*.46,y+5]],sun+'20');
  }
  halo(X,308,105,sun+'54');
  function pine(x,y,h,col){
    rect(x-h*.012,y-h,h*.025,h,col);
    for(let j=1;j<=20;j++){
      const a=y-h+j*h*.041,w=h*(j/118+.024)*(.5+r()*.59);
      for(const d of [-1,1]){
        const b=x+w*d;
        poly([[x,a-h*.1],[b,a],[b+d*h*.028,a+h*.034],[b-w*d*.4,a+h*.017],[b,a+h*.05],[x,a+h*.024]],col);
      }
    }
  }
  function rock(x,y,w,h,tone=ink){
    stamp(x,y,w/100,h/100,()=>{
      shape('M-55 0L-37-18-30-66-5-94 17-100 30-79 33-43 53 0Z',tone);
      shape('M-30-66L-5-94 17-100 6-83-6-81-15-47-19-60-33-24Z',dawn+'49');
      shape('M17-100L30-79 33-43 49-4 17-56 11-26Z',deep+'54');
    });
  }
  function flight(x,y){
    for(let i=0;i<9;i++)stamp(x-i*13+r()*12,y+Math.abs(3-i)*6+r()*13,1,1,()=>{
      const s=.38+r()*.69;c.scale(s,s);
      shape('M-10-4Q-4-4 0-1Q3-7 10-7Q4-5 0 2Q-4-2-10-4',night);
    });
  }
  function coast(){
    // One pin of fire, far beyond the high-water line.
    stamp(title?802:773,305,.93,.93,()=>{
      shape('M-102 6L-67-6-61-19-39-21-20-38 21-35 56-13 103 5Z',ink);
      shape('M-13-28L-7-85-11-90H11L7-85 13-28Z M-11-101L0-111 11-101Z',night);
      shape('M-12-34L-7-85-3-85-5-48Z',dawn+'93');
      rect(-8,-102,2,13,night);rect(6,-102,2,13,night);
      halo(0,-96,23,'#ff812dc9');point(0,-96,3.5,'#fff1b4');
    });
    flight(title?505:395,179);
    const horizon=310;
    rect(0,horizon,960,109,grad(310,413,[dawn,sky,ink,night]));
    halo(X,310,95,sun+'6d');
    for(let i=0;i<750;i++){
      const x=r()*960,y=horizon+r()*94,w=1+r()*(y-282)*.4;
      rect(x,y,w,.35+r()*1.2,Math.abs(x-X)<r()*(22+(y-310)*1.3)?sun+'a6':r()>.5?night+'4c':dawn+'63');
    }
    // Broken junk, its last battens still strung from the listing mast.
    stamp(title?394:170,340,title?1.07:1,1,()=>{
      line('M-115-49Q-80-70-43-190Q12-87 104-45M-43-190Q-44-100-66-44M-46-169Q8-66 65-42M-114-46Q-105-107-100-116',near,1.5);
      shape('M-5-7L-47-197-42-190-41-199-37-180 6-9Z M-76-9L-104-124-99-121-70-6Z M51-22L79-107 81-99 81-110 84-106 57-20Z',near);
      shape('M-44-186C-68-177-76-202-109-178Q-92-185-81-180L-102-167Q-68-185-42-179Z','#853e3a');
      shape('M-77-151L25-175Q12-152 28-126L12-128 28-119 14-106 6-116 5-100-14-92-10-79-28-73-35-82-33-70-53-66Q-76-99-77-151Z M-49-131L-31-131-36-124Z M-19-106L-11-111-10-105Z',ink);
      shape('M-76-150L-46-157Q-68-127-51-77Q-76-113-76-150M23-173Q11-152 27-127L17-131 9-156Z',sky+'89');
      line('M-83-151L32-177M-78-129L20-151M-72-108L21-127M-63-88L6-103M-57-67L-26-74',near,2.4);
      line('M-82-153L31-179M-39-178L-7-47M85-105L58-20',dawn+'94');
      shape('M-134-70L-83-63-78-52-31-44-8-37 10-41 27-34 31-43 69-48 114-69Q94-17 56 0L-40 2-112-17Z',near);
      shape('M-116-50Q-6-2 102-55L81-33 14-17-27-20-114-40Z',ink);
      line('M-130-70L-83-63-77-53-33-45M31-42L69-48 116-71 139-83M-110-32Q4 7 82-31',dawn+'98',1.6);
      for(let j=-92;j<81;j+=14)rect(j,-26-Math.abs(j)*.19,6,3,night);
    });
    for(const [x,y,w,h] of [[31,347,156,82],[112,351,113,35],[236,349,91,23],[367,360,43,15],[554,332,51,9],[715,350,72,23],[843,347,143,47],[945,355,150,83],[804,373,81,28],[112,379,156,44]]){
      rock(x,y,w,h,near);
      stamp(x,y,w/105,.8,()=>{
        shape('M-82 2Q-40-6-34-14L-36-3 10 0 47-4 72-1 22 2 34 4-46 3-26 1Z',sun+'9b');
        line('M-39 7L20 6 8 8 61 7',sky,1.5);
      });
    }
  }
  function woods(){
    sides(d=>{
      for(let j=0;j<33;j++){
        const x=r()*403,h=40+r()*(338-x*.74);
        pine(x,353,h,ink+'b6');
      }
      stamp(0,d>0?0:44,1,1,()=>{
        shape('M0 358V0H92L161 103 234 82 278 25 243 90 335 74 265 106 218 109 183 141 162 233 221 188 282 171 300 134 292 174 347 165 287 189 245 193 180 252 214 299 282 340 168 323 136 365Z',near);
        shape('M157 117L225 99 182 124 149 183 132 251 147 159ZM145 275L208 205 171 255 196 311 155 285 130 324Z',sky+'80');
        for(let j=0;j<12;j++){
          const x=202+r()*83,y=100+(x-240)*-.18;
          line(`M${x} ${y}q-9 34 2 ${20+r()*61}`,near,1+r()*2);
        }
        line('M0 18Q109 221 241 97Q296 129 368 68M0 53Q72 265 175 139',near,3);
      });
      for(let j=0;j<9;j++){
        const x=84+r()*193,y=212+r()*120;
        point(x,y,.65+r());
      }
    });
    mist(259,113,dawn+'61');
    shape('M0 206Q57 303 100 311T214 365H0ZM960 219Q834 328 756 314L671 381H960Z',near);
  }
  function halls(){
    sides(d=>{
      for(const [x,s] of [[376,.33],[321,.54],[241,.8],[124,1.2],[5,1.38]]){
        stamp(x,363,s,s,()=>{
          const col=s<.7?ink:night;
          shape('M-31 0V-16H-21V-27H-17V-176H-24V-186H-33V-197H31V-186H23V-176H16V-27H22V-16H31V0Z',col);
          shape('M4-175H13V-81L6-68 12-47V-28H4Z M-23-185H22V-182H-23Z',dawn+'75');
          line('M-8-174V-32M-31-195H31M-21-20H22',sky,2);
          if(x!==241||d===-1){
            shape('M-19-197Q-5-303 127-311L110-298 112-284Q40-278 19-197Z',col);
            line('M19-197Q39-278 111-284',sun+'7b',2);
          }else shape('M-19-197L-2-237 8-230 25-245 18-215 27-214 19-197Z',col);
        });
      }
      shape('M0 14L101 39 144 75 119 119 51 210 45 379H0Z',near);
      line('M98 97Q144 250 240 208M103 98Q154 216 227 188',ink,2);
    });
    flight(380,209);
  }
  function mines(){
    sides(()=>{
      shape('M0 0H297L282 51 259 37 241 132 224 76 182 114 151 226 77 319 0 339Z',ink);
      shape('M0 0H229L175 72 152 51 119 212 88 119 60 288 0 347Z',near);
      shape('M0 354L159 287 237 297 358 348 399 381H0Z',night);
      for(const [x,y,s] of [[128,338,1.14],[174,334,.86],[95,342,.63],[227,341,.38]]){
        stamp(x,y,s,s,()=>{
          halo(10,-74,78,'#59def787');
          shape('M-25-8L-18-122 15-186 33-125 24-69 47-106 43-16 9 0Z',ink);
          shape('M15-186L5-115 21-48 33-125Z M47-106L26-35 42-53Z',dawn+'cf');
          shape('M15-186L-18-122 5-115Z',sun+'87');
          line('M15-186L5-115-18-122-22-34M33-125L5-115',sun,1.2);
        });
      }
    });
    line('M0 112Q287 281 398 190M637 202Q762 241 960 132',night,2.5);
    for(const [x,y] of [[261,215],[741,211]]){
      stamp(x,y,1,1,()=>{
        line('M-20 33L-4-2H4L20 33',near,3);
        shape('M-27 31H27L21 55H-21Z',near);rect(-23,34,46,2,dawn);point(0,29,2);
      });
    }
  }
  function wastes(){
    shape('M0 190L70 184 116 158 239 169 252 199 261 277 326 319 0 366Z M960 132L855 143 808 199 782 211 771 272 689 309 960 354Z',ink);
    shape('M116 158L239 169 252 199 237 186 221 186 228 239 194 207 176 232 181 187ZM808 199L855 143 886 140 851 181 839 228 815 253Z',dawn+'59');
    for(let i=0;i<5;i++){
      const y=267+i*19;
      shape(`M0 ${y}Q194 ${y+60} 392 ${y+34}T775 ${y-10}L960 ${y-42}V402H0Z`,[dawn,sky,ink,sky,night][i]);
      line(`M0 ${y}Q194 ${y+60} 392 ${y+34}T775 ${y-10}L960 ${y-42}`,sun+'6a',1.4);
    }
    // A colossal rib cage emerging from the dune.
    for(let i=0;i<7;i++)stamp(935-42*i,359-i*3,1-i*.092,1-i*.092,()=>{
      shape('M-36 0Q-86-117 22-194Q-48-105-3-46L16 0Z',near);
      shape('M22-194Q-45-115-19-78Q-35-122 22-194Z',dawn);
    });
    mist(276,86,dawn+'69');flight(400,171);
  }
  function graves(){
    sides(d=>{
      shape('M0 249Q176 283 418 362H0Z',ink);
      for(let i=0;i<19;i++){
        const x=r()*330,s=(1-x/441)*(.7+r());
        stamp(x,318+x*.13,s,s,()=>{
          c.rotate((r()-.55)*.37);
          shape('M-12 0V-51L-14-55-9-56-6-66 1-69 12-57 10 0Z',near);
          line('M-9-56L-6-66 1-69 10-58V-19M-5-50H6M-4-44H5',sky,1.4);
        });
      }
      stamp(165,346,d===1?1:.72,1,()=>{
        shape('M-53 0V-19H-35L-27-139-37-152-18-153 0-198 18-153 37-152 27-139 35-19H53V0Z',night);
        shape('M0-198L18-153 37-152 8-146 15-36 0-54Z',sky+'9b');
        line('M-21-140H21L0-118Z M0-89V-45M-11-79H12',dawn);point(0,-97,2);
      });
      line('M0 184Q92 307 163 212Q201 328 300 319',near,2.7);
      for(let j=0;j<5;j++)point(172+r()*110,256+r()*73,1.2,'#b1e0da');
    });
    mist(253,134,dawn+'72');
  }
  function glacier(){
    sides(d=>{
      stamp(0,d>0?0:35,1,1,()=>{
        shape('M0 263L60 203 94 210 198 101 236 180 251 164 290 239 304 231 384 307 414 356H0Z',ink);
        shape('M198 101L236 180 251 164 290 239 305 232 384 307 308 267 315 292 250 228 267 275 185 174 151 199 167 158 95 210Z',dawn+'d8');
        shape('M198 101L185 174 151 199 167 158 95 210Z M251 164L249 208 222 219Z',sky);
        line('M94 210L198 101 236 180 251 164 290 239',sun,2);
      });
      for(let i=0;i<17;i++){
        const x=r()*285;pine(x,364,45+r()*(200-x*.53),night);
      }
      shape('M0 318L87 264 132 292 168 243 209 296 234 276 383 371H0Z',ink);
      shape('M0 318L87 264 132 292 168 243 209 296 234 276 272 302 229 291 198 338 161 271 124 325 75 291Z',dawn+'ae');
    });
    for(let i=0;i<110;i++){
      const x=r()*960,y=114+r()*230;if(Math.abs(x-X)>92)rect(x,y,r()*3+.8,.9,sun+'bf');
    }
  }
  function abyss(){
    sides(d=>{
      shape('M0 197L114 151 184 203 211 266 348 353 397 388H0Z',night);
      for(let j=0;j<6;j++){
        const x=j*50,y=157+j*29+r()*20;
        halo(x+42,y+64,69,'#ff642b9d');
        shape(`M${x} ${y}l15-17 31 2 2 167-46 27Z`,ink);
        shape(`M${x} ${y}l15-17 31 2-19 16Z`,dawn+'92');
        stamp(x+45,y-12,1,j%3===1?1.1:.7,()=>{
          shape('M-3 0H3L7 32 5 122 17 141-8 136-2 57Z',grad(0,147,[sun,dawn,'#fd4c16']));
          line('M0 2L4 50 2 114',sun);
        });
      }
      if(d===1)line('M0 63Q187 284 357 98M0 41Q175 249 382 67',near,5);
      for(let i=0;i<36;i++){
        const x=r()*273,y=166+r()*178;
        poly([[x,y],[x+4,y-7],[x+2,y]],sun+'ab');
      }
    });
    mist(282,112,'#ff6c277e');
  }
  function sanctum(){
    sides(d=>{
      // A pair of eroded votive statues, facing the last altar.
      stamp(155,d>0?0:14,1,1,()=>{
        halo(15,145,106,sun+'5d');
        c.beginPath();c.arc(15,145,72,-2.9,1);c.strokeStyle=sun+'ac';c.lineWidth=2;c.stroke();
        shape('M-120 369L-77 241-36 191-32 137-13 97 18 95 53 125 59 151 48 146 42 165 37 172 48 204 78 229 118 178 142 185 106 277 96 362Z',night);
        shape('M18 95L53 125 59 151 48 146 18 131-16 184-1 132Z M48 146L42 165 30 177 15 165 31 159Z M37 172L48 204 78 229 116 178 105 215 77 261 51 228 67 316-1 199Z',sky);
        line('M18 95L53 125 59 151 48 146M78 229L118 178M-39 195L-61 251-64 329',sun+'98',1.7);
        shape('M91 169H160L142 189H111Z',ink);point(126,163,3);
      });
    });
    rect(419,315,126,49,ink);rect(407,307,150,11,night);rect(410,307,144,1.5,sun);
    for(let i=0;i<9;i++)rect(441+i*10,331,2,5+r()*9,dawn);
    shape('M480 268L487 285 480 296 473 285Z',sun);halo(480,282,34,sun+'93');
  }
  function starfall(){
    // A tilted armillary rising from a broken observatory.
    stamp(770,227,1,1,()=>{
      c.rotate(-.48);
      for(const [a,b,angle,w] of [[119,119,0,7],[111,111,0,1],[56,119,0,4],[129,36,.2,6],[99,20,.2,1]]){
        c.beginPath();c.ellipse(0,0,a,b,angle,0,Math.PI*2);
        c.lineWidth=w;c.strokeStyle=w===1?sun:night;c.stroke();
      }
      for(let i=0;i<36;i++){
        c.rotate(Math.PI/18);rect(-.9,-116,1.8,i%3===0?12:5,sun+'c6');
      }
      point(0,0,6);line('M0-149V142',ink,3);point(0,-122,3);
    });
    for(let i=0;i<6;i++){
      const x=36+i*54,y=193+r()*110;
      rock(x,y,95,45+r()*38,ink);
      line(`M${x} ${y-48}l102-110`,sun+'a7',1.5);point(x,y-48,2);
      poly([[x-42,y-1],[x+52,y-1],[x+4,y+43]],ink);
    }
    sides(()=>shape('M0 311L92 286 110 302 198 300 205 320 240 322 299 379H0Z',near));
  }
  function voidlands(){
    sides(d=>{
      // Missing slivers of sky break away from the two rift faces.
      stamp(0,d>0?0:31,1,1,()=>{
        shape('M0 0H318L206 161 287 127 186 266 276 242 355 353 0 403Z',night);
        shape('M318 0L206 161 287 127 181 205 85 327 136 177 206 105 177 135Z',ink);
        shape('M205 161L287 127 186 266 219 197 161 230 246 149Z',dawn+'bc');
        line('M317 0L206 161 287 127 186 266 276 242 355 353',sun,1.8);
      });
      for(let i=0;i<17;i++){
        const x=208+r()*160,y=91+r()*236,w=3+r()**2*25;
        stamp(x,y,w/15,w/14,()=>{
          c.rotate(.5+r()*.6);
          shape('M0-29L11 0 0 28-13 0Z',near);
          shape('M0-29L11 0 0 28 3 0Z',dawn+'ab');
        });
      }
    });
    mist(277,104,ink+'7d');
  }
  function throne(){
    // A crown carved out of the skyline; the empty seat is deliberately small.
    sides(()=>{
      shape('M0 337V135L54 109 90 185 122 176 163 249 193 194 220 246 286 276 356 325 421 339Z',ink+'ad');
      shape('M0 364V0H127L256 76 346 101 255 99 174 74 126 88 104 226 53 332Z',near);
      shape('M115 318L166 202 168 119 187 158 203 87 222 190 251 153 243 249 270 310 325 365 60 384Z',night);
      shape('M203 87L222 190 251 153 228 216 202 246 192 203 206 172Z',sky+'ac');
      line('M203 87L222 190 251 153 243 248 270 309M104 46L239 85 309 96',sun+'a2',1.4);
      shape('M107 37Q198 145 366 111Q239 174 193 272L199 206 172 234 179 178 138 199Z','#672837');
      line('M108 40Q198 152 365 111Q247 164 198 252',dawn,1.6);
      for(let i=0;i<4;i++){
        const x=288+i*25,y=137-i*6;
        line(`M${x} ${y}v${57-i*9}`,sun+'72');
        stamp(x,y+57-i*9,1,1,()=>shape('M0-3L3 4 0 13-3 4Z',sun));
      }
      for(let j=0;j<7;j++){
        const x=80+j*45,y=337-j*4;
        rect(x,y,19,38,near);rect(x-5,y-4,29,5,near);point(x+9,y-8,2.3);
      }
    });
    for(let j=0;j<8;j++){
      const w=64+j*j*2.4,y=315+j*6;
      rect(480-w,y,2*w,7,ink);rect(480-w,y,2*w,1,dawn+'86');
      rect(464-j*5,y,32+j*10,6,'#79323f');
    }
    stamp(480,316,.87,.70,()=>{
      shape('M-40 0L-37-7-40-37-29-29-34-87-19-63-16-78 0-107 16-78 19-63 34-87 29-29 40-37 37-7 40 0Z',night,sun+'b2',1.3);
      shape('M-18-31L-15-62 0-86 15-62 18-31 0-25Z','#653446',dawn+'ac');
      shape('M0-79L5-60 0-39-5-60Z',sun);rect(-24,-23,48,6,dawn+'9a');
      line('M-38-36L-24-25-22-4M38-36L24-25 22-4',sun,2);
      point(0,-60,2.3);
    });
  }
  const places=[coast,woods,halls,mines,wastes,graves,glacier,abyss,sanctum,starfall,voidlands,throne];
  places[Math.abs(id)%places.length]();
  mist(321,57,dawn+(id===0?'17':'3b'));
  const ground=title?404:364;
  // Both crop extremes put the feet on this shelf (logical y=368..405).
  const paved=Math.abs(id)%12===2||Math.abs(id)%12===8;
  const rocks=ridge(0,ground-5,960,ground-4,paved?2:9,8);
  poly([...rocks,[960,ground-4],[960,540],[0,540]],grad(ground-6,ground+100,[ink,near,deep]));
  poly([...rocks,[960,ground],[480,ground+2],[0,ground+4]],dawn+'51');
  if(paved){
    for(let j=-6;j<=6;j++){
      line(`M${480+j*76} ${ground}l${j*72} 190`,deep,2);
    }
    for(const y of [ground+8,ground+26,ground+57,ground+107]){
      rect(0,y,960,2,deep);rect(0,y+2,960,.7,dawn+'54');
    }
    if(id===11){
      shape('M429 362H531L621 540H339Z',grad(362,540,['#6b303e','#361b31',deep]));
      line('M434 362L348 540M526 362L612 540',sun+'93',1.7);
      line('M452 421L480 407 508 421 480 435Z M469 421L480 415 491 421 480 427Z',sun+'80',1.3);
    }
  }
  for(let i=0;i<(paved?120:310);i++){
    const x=r()*1000-32,y=ground+3+r()*147;
    if(paved&&Math.abs(x-480)<328&&y<443)continue;
    const w=3+r()**2*(y<417?34:78),h=w*(.04+r()*.19);
    poly([[x,y],[x+w*.38,y-h],[x+w,y-h*.18],[x+w*.74,y+h],[x-7,y+h*1.2]],y>447?deep:near+'95');
    poly([[x,y],[x+w*.38,y-h],[x+w,y-h*.18],[x+w*.51,y-h*.45]],r()<.24?dawn+'54':sky+'42');
  }
  sides(()=>{
    if([1,6].includes(id))for(let i=0;i<9;i++)pine(r()*97,455,r()*390+55,deep);
    else for(let i=0;i<10;i++){
      const x=r()*202;
      rock(x,439+r()*45,44+r()*95,26+r()*(212-x)*.66,deep);
    }
    if([0,1,4,5,6].includes(id))for(let i=0;i<109;i++){
      const x=r()*240,y=424+r()*84,h=4+r()**3*(248-x)*.5;
      poly([[x,y],[x-3,y-h*.53],[x-r()*29,y-h],[x+4,y]],deep);
    }
  });
  // Side-weighted ink wash leaves the centre luminous, even beneath a wide HUD.
  sides(()=>{
    const g=c.createRadialGradient(12,72,28,12,72,391);
    g.addColorStop(0,deep+'d0');g.addColorStop(1,deep+'00');rect(0,0,410,490,g);
  });
  rect(0,426,960,114,grad(426,540,[deep+'00',deep+'cf']));
  if(title){
    const veil=c.createLinearGradient(0,0,590,0);
    veil.addColorStop(0,deep+'f6');veil.addColorStop(.48,deep+'cb');veil.addColorStop(.73,deep+'67');veil.addColorStop(1,deep+'00');
    rect(0,0,590,540,veil);
  }
  // Tile a small grain plate instead of reading back the full canvas on every new zone.
  if(!paper){
    paper=document.createElement('canvas');paper.width=173;paper.height=151;
    const p=paper.getContext('2d'),img=p.createImageData(173,151),pixels=img.data;
    let n=871;
    for(let i=0;i<pixels.length;i+=4){
      n=Math.imul(n,1664525)+1013904223>>>0;
      pixels[i]=pixels[i+1]=pixels[i+2]=n>>>31?255:0;pixels[i+3]=(n>>>25)&7;
    }
    p.putImageData(img,0,0);
  }
  c.resetTransform();rect(0,0,1440,810,c.createPattern(paper,'repeat'));
}
