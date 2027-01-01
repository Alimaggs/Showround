// Exported tours load their own bundled styles.css first, then this file on
// top of it, so a design change can reach already-published tours without a
// re-export. The version is pinned per export: old tours keep the version they
// shipped with, and anything structural gets a new one rather than editing v1.
// A tour whose copy fails to load must still render correctly, so styles.css
// always carries the complete design and this layer only adjusts it.
export const playerThemeVersion = 'v1'
export const playerThemeUrl = `https://showround.app/player/${playerThemeVersion}/theme.css`

export const playerHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#f17022">
  <title>Showround Tour</title>
  <link rel="stylesheet" href="./styles.css">
  <link rel="stylesheet" href="${playerThemeUrl}">
</head>
<body>
  <header>
    <div class="brand"><i class="brand-mark"><svg class="orbit-mark" viewBox="0 0 40 40" aria-hidden="true"><g transform="rotate(-15 20 20)"><path class="orbit-arc" d="M29.83 13.12A12 12 0 1 0 20 32"/><path class="orbit-head" d="M19.5 26.3 27.6 32 19.5 37.7Z"/></g><circle class="orbit-core" cx="20" cy="20" r="3.6"/></svg></i><span class="brand-lockup"><span class="brand-name">SHOW<b>ROUND</b></span><span class="brand-by">by Chaos Created</span></span></div>
    <h1 id="tour-name">360° Tour</h1>
    <select id="scene-picker" aria-label="Choose scene"></select>
  </header>
  <main id="viewer">
    <div id="hotspots"></div>
    <div id="loading">Loading tour…</div>
    <div class="hint">Drag to look around · Scroll to zoom</div>
  </main>
  <footer>
    <button id="play" aria-label="Play or pause">▶</button>
    <span id="current">00:00</span>
    <input id="seek" type="range" min="0" max="1000" value="0" aria-label="Video position">
    <span id="duration">00:00</span>
  </footer>
  <script type="module" src="./player.js"></script>
</body>
</html>`

const embedStyles = `html,body{height:100%}.visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}body.embed{background:#0e1112}body.embed #viewer{position:relative;height:100%;width:100%;overflow:hidden}.embed-scene{position:absolute;top:12px;right:12px;z-index:6}.embed-scene select{width:auto;max-width:230px;height:auto;padding:8px 11px;border:1px solid #ffffff3d;border-radius:9px;background:#101817d1;color:#fff;font-size:11px;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}.embed-scene select option{color:#171b1c;background:#fff}.embed-transport{position:absolute;left:14px;right:14px;bottom:44px;z-index:6;display:grid;grid-template-columns:30px 40px 1fr 40px;gap:10px;align-items:center;padding:8px 13px;border-radius:26px;background:#101817bf;color:#e7edea;font-size:10px;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}.embed-transport button{width:28px;height:28px;padding:0;border:0;border-radius:50%;background:var(--orange);color:#171b1c;font-size:11px;cursor:pointer}body.embed.still .embed-transport{display:none}.embed-credit{position:absolute;right:12px;bottom:12px;z-index:6;padding:6px 11px;border-radius:20px;background:#101817bf;color:#fff;font-size:10px;text-decoration:none;opacity:.9;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}.embed-credit:hover{opacity:1;text-decoration:underline}body.embed .hint{left:14px;bottom:14px;transform:none}body.embed.still .hint{bottom:14px}@media (max-width:520px){.embed-credit{left:12px;right:auto}body.embed .hint{display:none}}body.embed .embed-scene{display:flex;align-items:center;gap:8px}#fullscreen{flex:none;width:32px;height:32px;padding:0;display:grid;place-items:center;border:1px solid #ffffff3d;border-radius:9px;background:#101817d1;color:#fff;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}#fullscreen:hover{background:#101817}#fullscreen svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}body.embed .embed-credit.plain{padding:3px 8px;border-radius:12px;background:#10181799;font-size:8.5px;letter-spacing:.02em;opacity:.8}`

export const playerStyles = `@import url('https://fonts.googleapis.com/css2?family=Bungee&display=swap');:root{font-family:Arial,sans-serif;color:#171b1c;background:#0e1112;--orange:#f17022;--aqua:#62c2cc;--ice:#e4f6f8;--lime:#eeff66}*{box-sizing:border-box}body{margin:0;overflow:hidden}header{height:64px;padding:0 22px;display:grid;grid-template-columns:180px 1fr 180px;align-items:center;background:#fff}header h1{text-align:center;font-size:16px;margin:0}.brand{display:flex;align-items:center}.brand-mark{display:inline-grid;place-items:center;width:36px;height:36px;margin-right:8px;border-radius:50%;background:var(--orange);flex:none}.brand-mark svg{width:33px;height:33px;stroke-linecap:round;stroke-linejoin:round}.brand-lockup{display:flex;flex-direction:column;gap:2px}.brand-name{font-family:'Bungee','Arial Black',Impact,sans-serif;font-size:15px;font-weight:400;letter-spacing:-.3px;text-transform:uppercase;line-height:1}.brand-by{font-size:9px;font-weight:700;color:#8b9491;line-height:1}.orbit-arc{fill:none;stroke:#fff;stroke-width:5.5}.orbit-head,.orbit-core{fill:#fff;stroke:none}.brand-name b{color:var(--orange);font-weight:400}select{width:100%;padding:8px;border:1px solid #dcebed;border-radius:7px;background:#fff}main{position:relative;height:calc(100vh - 120px);overflow:hidden}canvas{width:100%;height:100%;display:block;cursor:grab;touch-action:none}canvas:active{cursor:grabbing}#hotspots{position:absolute;inset:0;overflow:hidden;pointer-events:none}.hotspot{position:absolute;top:0;left:0;width:0;height:0;border:0;padding:0;background:none;pointer-events:auto;cursor:pointer;transition:opacity .15s}.hotspot.hidden{opacity:0;pointer-events:none}.hotspot>i{position:absolute;left:0;top:0;z-index:2;width:42px;height:42px;display:grid;place-items:center;transform:translate(-50%,-50%);border:3px solid #fff;border-radius:50%;background:var(--lime);color:#171b1c;font-style:normal;box-shadow:0 5px 18px #0007}.pin-icon{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.hotspot.info>i{background:var(--aqua)}.card{position:absolute;left:0;top:0;z-index:1;width:max-content;min-width:130px;max-width:250px;overflow:hidden;transform:translate(14px,-50%);padding:9px 13px 9px 18px;border-radius:0 8px 8px 0;background:#17201ee8;color:#fff;text-align:left;box-shadow:0 5px 18px #0005}.hotspot.flipped .card{left:auto;right:0;transform:translate(-14px,-50%);padding:9px 18px 9px 13px;border-radius:8px 0 0 8px}.card strong{display:block;font-size:12px;line-height:1.35;overflow-wrap:anywhere}.card p{display:none;margin:7px 0 0;color:#dce8e3;font-size:10px;line-height:1.5;overflow-wrap:anywhere}.info:hover .card p,.info.open .card p{display:block}.link .card{opacity:0;transition:.15s}.link:hover .card{opacity:1}.fixed-view .hint{display:none}.fixed-view canvas,.fixed-view canvas:active{cursor:default}.brand-plain a{color:#8b9491;font-size:9px;font-weight:700;letter-spacing:.02em;text-decoration:none}.brand-plain a:hover{text-decoration:underline}#scene-ref{position:absolute;left:12px;top:12px;z-index:6;padding:6px 9px;border-radius:7px;background:#101817d9;color:#fff;font:700 13px/1 ui-monospace,Consolas,monospace;letter-spacing:.05em;pointer-events:none}#scene-ref[hidden]{display:none}#loading{position:absolute;inset:0;display:grid;place-items:center;background:#16201d;color:#fff}.hint{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);padding:7px 12px;border-radius:20px;background:#101817cc;color:#fff;font-size:10px;pointer-events:none}footer{height:56px;padding:0 24px;display:grid;grid-template-columns:34px 42px 1fr 42px;gap:10px;align-items:center;background:#fff;color:#6d7773;font-size:10px}footer button{width:32px;height:32px;border:0;border-radius:50%;background:var(--orange);cursor:pointer}body.still footer{display:none}body.still main{height:calc(100vh - 64px)}input[type=range]{accent-color:var(--orange)}.error{color:#ff9c76}` + embedStyles


export const embedHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#f17022">
  <title>Showround Tour</title>
  <link rel="stylesheet" href="./styles.css">
  <link rel="stylesheet" href="${playerThemeUrl}">
</head>
<body class="embed">
  <h1 id="tour-name" class="visually-hidden">360° Tour</h1>
  <main id="viewer">
    <div id="hotspots"></div>
    <div id="loading">Loading tour…</div>
    <div class="embed-scene"><select id="scene-picker" aria-label="Choose scene"></select></div>
    <div class="embed-transport">
      <button id="play" aria-label="Play or pause">▶</button>
      <span id="current">00:00</span>
      <input id="seek" type="range" min="0" max="1000" value="0" aria-label="Video position">
      <span id="duration">00:00</span>
    </div>
    <div class="hint">Drag to look around</div>
    <a class="embed-credit" href="https://showround.app" target="_blank" rel="noopener">Create your own virtual tours at showround.app</a>
  </main>
  <script type="module" src="./player.js"><\/script>
</body>
</html>`

export const playerScript = `import * as THREE from './three.module.js';

const PIN_ICONS = __PIN_ICONS__;
// The editor resolves both the background and a readable ink for each type,
// so this only has to apply them. Older manifests have no theme, hence the
// original colours as the fallback.
const DEFAULT_THEME={hotspot:{background:'#eeff66',ink:'#171b1c'},info:{background:'#62c2cc',ink:'#171b1c'}};
const pinStyle=info=>{const t=(tour&&tour.theme?tour.theme:DEFAULT_THEME)[info?'info':'hotspot']||DEFAULT_THEME[info?'info':'hotspot'];return 'background:'+t.background+';color:'+t.ink};
const pinIcon=(name,fallback)=>'<svg class="pin-icon" viewBox="0 0 24 24" aria-hidden="true">'+(PIN_ICONS[name]||PIN_ICONS[fallback]||PIN_ICONS.arrow||'')+'</svg>';

const viewer=document.querySelector('#viewer'),hotspotLayer=document.querySelector('#hotspots');
const video=document.createElement('video');
video.playsInline=true;video.preload='metadata';
const scene3d=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(72,1,.1,1100);
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
viewer.prepend(renderer.domElement);
const videoTexture=new THREE.VideoTexture(video);
videoTexture.colorSpace=THREE.SRGBColorSpace;
const material=new THREE.MeshBasicMaterial({map:videoTexture});
const photoTextures=new Map();
const geometry=new THREE.SphereGeometry(500,60,40);geometry.scale(-1,1,1);
scene3d.add(new THREE.Mesh(geometry,material));
let tour,currentScene,longitude=0,latitude=0,dragging=false,startX=0,startY=0,startLong=0,startLat=0;

// Moving between scenes turns towards the hotspot and pushes in, then
// dissolves from a still of the old scene into the new one as the view widens
// back out. Styled inline so tours keep working with any version of styles.css.
const fade=document.createElement('canvas');
fade.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;cursor:default';
renderer.domElement.after(fade);
hotspotLayer.style.transition='opacity .2s';
let tween=null,travelling=false,sceneReady=Promise.resolve(),markReady=()=>{};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

const formatTime=(seconds=0)=>{if(!Number.isFinite(seconds))return'00:00';return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(Math.floor(seconds%60)).padStart(2,'0')};
const escapeHtml=value=>{const node=document.createElement('span');node.textContent=value;return node.innerHTML};

// Full screen, for embedded tours. The embed code the editor writes carries
// allowfullscreen, so the frame may fill the screen. Where it may not, which
// is every browser on an iPhone and any page whose author removed that
// permission, the button opens the tour in a tab of its own instead, where it
// fills the window. Opened that way there is nothing further to offer, so
// the button is left out.
if(document.body.classList.contains('embed')){
  const root=document.documentElement;
  const enter=root.requestFullscreen||root.webkitRequestFullscreen;
  const leave=document.exitFullscreen||document.webkitExitFullscreen;
  const allowed=Boolean(enter&&leave&&(document.fullscreenEnabled||document.webkitFullscreenEnabled));
  let framed=true;
  try{framed=window.self!==window.top}catch(error){}
  if(allowed||framed){
    const isFull=()=>Boolean(document.fullscreenElement||document.webkitFullscreenElement);
    const ownTab=()=>{window.open(window.location.href,'_blank','noopener')};
    const button=document.createElement('button');
    button.id='fullscreen';button.type='button';
    const paint=()=>{
      const full=isFull();
      const label=full?'Leave full screen':'View full screen';
      button.setAttribute('aria-label',label);button.title=label;
      button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(full?'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5':'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')+'"/></svg>';
    };
    button.addEventListener('click',()=>{
      if(isFull()){leave.call(document);return}
      if(!allowed){ownTab();return}
      try{Promise.resolve(enter.call(root)).catch(ownTab)}catch(error){ownTab()}
    });
    document.addEventListener('fullscreenchange',paint);
    document.addEventListener('webkitfullscreenchange',paint);
    paint();
    document.querySelector('.embed-scene').appendChild(button);
  }
}

let sceneLabel=scene=>scene.name;

// How far a visitor may turn in the current scene, from its viewLimit: the
// direction at the middle of what they may see and how many degrees that
// covers, where 0 holds the view still. Scenes without one, which is every
// scene in a tour made before this existed, turn all the way round.
const limitOf=target=>{const l=target&&target.viewLimit;if(!l)return null;const yaw=Number(l.yaw),pitch=Number(l.pitch),range=Number(l.range);return Number.isFinite(yaw)&&Number.isFinite(range)&&range<360?{yaw:yaw,pitch:Number.isFinite(pitch)?pitch:0,range:Math.max(0,range)}:null};
// The limit is on what can be seen, not where the middle of the screen
// points, so the turn allowed either way is half the range less half the
// width of the picture. Looking up or down brings more of the scene into the
// corners, which the pitch term accounts for. The editor's Preview has the
// same sums in applyViewLimit and the two must agree.
function applyViewLimit(){
  const limit=limitOf(currentScene);
  if(!limit)return;
  if(!limit.range){longitude=limit.yaw;latitude=limit.pitch;return}
  const tanHalfHeight=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const pitch=THREE.MathUtils.degToRad(Math.max(-85,Math.min(85,latitude)));
  const forward=Math.cos(pitch)-tanHalfHeight*Math.abs(Math.sin(pitch));
  const halfWidth=forward>0?THREE.MathUtils.radToDeg(Math.atan2(tanHalfHeight*camera.aspect,forward)):180;
  const room=Math.max(0,limit.range/2-halfWidth);
  const offset=((longitude-limit.yaw)%360+540)%360-180;
  longitude=limit.yaw+Math.max(-room,Math.min(room,offset));
}

async function loadTour(){
  try{
    tour=await fetch('./tour.json').then(response=>{if(!response.ok)throw new Error('Tour data could not be loaded');return response.json()});
    document.title=tour.branding==='minimal'?tour.name:tour.name+' — Showround';
    document.querySelector('#tour-name').textContent=tour.name;
    const picker=document.querySelector('#scene-picker');
    // References are for a client reviewing the tour, so they only show when
    // the author exported with them switched on.
    const showRefs=tour.showRefs===true;
    sceneLabel=scene=>(showRefs&&scene.ref?scene.ref+' \u00b7 ':'')+scene.name;
    // Scenes the author left off the menu, corridors and the like, are not
    // listed. loadScene adds the current one while the visitor is in it.
    picker.innerHTML=tour.scenes.filter(scene=>scene.hideFromMenu!==true).map(scene=>'<option value="'+scene.id+'">'+escapeHtml(sceneLabel(scene))+'</option>').join('');
    if(showRefs){const badge=document.createElement('div');badge.id='scene-ref';badge.hidden=true;document.querySelector('#viewer').appendChild(badge)}
    picker.addEventListener('change',()=>{const id=picker.value;travel(null,()=>loadScene(id))});
    loadScene(tour.entrySceneId);
  }catch(error){
    const loading=document.querySelector('#loading');loading.textContent=error.message;loading.classList.add('error');
  }
}

// A hotspot can say which way to face on arrival, and the tour can say which
// way its first scene faces. Tours without either open facing yaw 0, as every
// tour did before those existed.
const viewOf=value=>value&&Number.isFinite(Number(value.yaw))&&Number.isFinite(Number(value.pitch))?{yaw:Number(value.yaw),pitch:Number(value.pitch)}:null;

function loadScene(id,view){
  currentScene=tour.scenes.find(scene=>scene.id===id);
  if(!currentScene)return;
  sceneReady=new Promise(resolve=>{markReady=resolve});
  const start=viewOf(view)||(id===tour.entrySceneId?viewOf(tour.entryView):null);
  const source=currentScene.src||currentScene.video;
  const still=currentScene.kind==='photo';
  // A scene with a limit opens facing the middle of what may be seen.
  const opening=start||limitOf(currentScene);
  longitude=opening?opening.yaw:0;latitude=opening?opening.pitch:0;
  // In a scene that is off the menu the picker still has to say where the
  // visitor is, so it gets an entry for as long as they are there. It is
  // marked hidden, which keeps it out of the opened list in most browsers.
  const picker=document.querySelector('#scene-picker');
  const passing=picker.querySelector('option[data-passing]');
  if(passing)passing.remove();
  if(currentScene.hideFromMenu===true){const here=document.createElement('option');here.value=id;here.textContent=sceneLabel(currentScene);here.hidden=true;here.dataset.passing='';picker.prepend(here)}
  picker.value=id;
  const refBadge=document.querySelector('#scene-ref');
  if(refBadge){refBadge.textContent=currentScene.ref||'';refBadge.hidden=!currentScene.ref}
  renderHotspots();
  document.body.classList.toggle('still',still);
  const held=limitOf(currentScene);
  document.body.classList.toggle('fixed-view',Boolean(held&&!held.range));
  const loading=document.querySelector('#loading');
  loading.textContent='Loading scene\u2026';loading.classList.remove('error');loading.style.display='grid';
  if(still){video.pause();showPhoto(currentScene,source);return}
  material.map=videoTexture;material.needsUpdate=true;
  video.pause();video.src=source;video.load();
  video.addEventListener('canplay',()=>{loading.style.display='none';markReady();video.play().catch(()=>{})},{once:true});
}

function showPhoto(target,source){
  const loading=document.querySelector('#loading');
  const show=photoTexture=>{if(currentScene!==target)return;material.map=photoTexture;material.needsUpdate=true;loading.style.display='none';markReady()};
  const cached=photoTextures.get(target.id);
  if(cached){show(cached);return}
  const image=new Image();
  image.addEventListener('load',()=>{
    let drawn=image;
    const limit=renderer.capabilities.maxTextureSize,largest=Math.max(image.naturalWidth,image.naturalHeight);
    if(limit&&largest>limit){
      const scale=limit/largest,canvas=document.createElement('canvas');
      canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);drawn=canvas;
    }
    const photoTexture=new THREE.Texture(drawn);
    photoTexture.colorSpace=THREE.SRGBColorSpace;photoTexture.needsUpdate=true;
    photoTextures.set(target.id,photoTexture);show(photoTexture);
  },{once:true});
  image.addEventListener('error',()=>{if(currentScene!==target)return;loading.textContent='This photo could not be loaded';loading.classList.add('error');markReady()},{once:true});
  image.src=source;
}

function renderHotspots(){
  hotspotLayer.innerHTML=(currentScene.hotspots||[]).map(point=>{
    const info=point.type==='info';
    return '<button class="hotspot '+(info?'info':'link')+'" data-id="'+point.id+'"><i style="'+pinStyle(info)+'">'+pinIcon(point.icon,info?'info':'arrow')+'</i><span class="card"><strong>'+escapeHtml(point.label)+'</strong>'+(info?'<p>'+escapeHtml(point.description||'')+'</p>':'')+'</span></button>';
  }).join('');
  hotspotLayer.querySelectorAll('.hotspot').forEach(button=>button.addEventListener('click',()=>{
    const point=currentScene.hotspots.find(item=>item.id===button.dataset.id);
    if(point.type==='info')button.classList.toggle('open');else travel(point,()=>loadScene(point.targetSceneId,point.targetView));
  }));
  measureCards();
}

function measureCards(){
  hotspotLayer.querySelectorAll('.hotspot').forEach(button=>{
    const card=button.querySelector('.card');
    button.dataset.cardWidth=card?Math.ceil(card.getBoundingClientRect().width):0;
  });
}

function positionHotspots(){
  if(!currentScene)return;
  hotspotLayer.querySelectorAll('.hotspot').forEach(button=>{
    const point=currentScene.hotspots.find(item=>item.id===button.dataset.id);
    const phi=THREE.MathUtils.degToRad(point.pitch),theta=THREE.MathUtils.degToRad(point.yaw);
    const position=new THREE.Vector3(Math.cos(phi)*Math.cos(theta),Math.sin(phi),Math.cos(phi)*Math.sin(theta));
    const visible=position.dot(camera.getWorldDirection(new THREE.Vector3()))>0;
    position.project(camera);
    const rect=renderer.domElement.getBoundingClientRect();
    button.style.transform='translate('+(position.x*.5+.5)*rect.width+'px,'+(-position.y*.5+.5)*rect.height+'px)';
    button.classList.toggle('hidden',!visible);
    const cardWidth=Number(button.dataset.cardWidth)||0,x=(position.x*.5+.5)*rect.width;
    button.classList.toggle('flipped',x+cardWidth>rect.width-16&&x-cardWidth>=16);
  });
}

function animateTo(to,duration,ease){
  const from={longitude:longitude,latitude:latitude,fov:camera.fov};
  const turn=to.yaw===undefined?0:((to.yaw-longitude)%360+540)%360-180;
  return new Promise(resolve=>{
    const start=performance.now();
    tween=now=>{
      const progress=Math.min(1,(now-start)/duration),eased=ease(progress);
      if(to.yaw!==undefined)longitude=from.longitude+turn*eased;
      if(to.pitch!==undefined)latitude=from.latitude+(to.pitch-from.latitude)*eased;
      if(to.fov!==undefined)camera.fov=from.fov+(to.fov-from.fov)*eased;
      if(progress===1){tween=null;resolve()}
    };
  });
}

function holdStill(){
  renderer.render(scene3d,camera);
  fade.width=renderer.domElement.width;fade.height=renderer.domElement.height;
  fade.getContext('2d').drawImage(renderer.domElement,0,0);
  fade.style.transition='none';fade.style.opacity='1';fade.style.transform='none';
}

function releaseStill(duration){
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    fade.style.transition='opacity '+duration+'ms ease,transform '+(duration+150)+'ms cubic-bezier(.2,.7,.2,1)';
    fade.style.opacity='0';fade.style.transform='scale(1.08)';
  }));
  return wait(duration+150);
}

// toward is the pin being followed, or null for a plain dissolve from the
// scene menu. A pin is only looked at halfway down, so one on the floor does
// not leave the visitor staring at the carpet.
async function travel(toward,go){
  if(travelling)return;
  travelling=true;dragging=false;
  hotspotLayer.style.opacity='0';
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(toward&&!calm)await animateTo({yaw:Number(toward.yaw),pitch:Number(toward.pitch)*.5,fov:50},520,p=>p*p*(3-2*p));
  holdStill();
  go();
  await Promise.race([sceneReady,wait(2500)]);
  if(!calm)camera.fov=toward?58:66;
  const arrival=calm?null:animateTo({fov:72},750,p=>1-Math.pow(1-p,3));
  await Promise.all([releaseStill(calm?260:520),arrival]);
  hotspotLayer.style.opacity='';
  travelling=false;
}

function animate(){
  requestAnimationFrame(animate);
  if(tween)tween(performance.now());
  const width=viewer.clientWidth,height=viewer.clientHeight;
  renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
  applyViewLimit();
  latitude=Math.max(-85,Math.min(85,latitude));
  const phi=THREE.MathUtils.degToRad(90-latitude),theta=THREE.MathUtils.degToRad(longitude);
  camera.lookAt(500*Math.sin(phi)*Math.cos(theta),500*Math.cos(phi),500*Math.sin(phi)*Math.sin(theta));
  renderer.render(scene3d,camera);positionHotspots();
}

renderer.domElement.addEventListener('pointerdown',event=>{if(travelling)return;dragging=true;startX=event.clientX;startY=event.clientY;startLong=longitude;startLat=latitude;renderer.domElement.setPointerCapture(event.pointerId)});
// Each move starts from where the last one was allowed to reach, so a drag
// held against a limit turns back the moment it is reversed.
renderer.domElement.addEventListener('pointermove',event=>{if(!dragging)return;longitude=startLong+(startX-event.clientX)*.14;latitude=startLat+(event.clientY-startY)*.14;applyViewLimit();startX=event.clientX;startY=event.clientY;startLong=longitude;startLat=Math.max(-85,Math.min(85,latitude))});
renderer.domElement.addEventListener('pointerup',()=>dragging=false);
renderer.domElement.addEventListener('wheel',event=>{const limit=limitOf(currentScene);if(limit&&!limit.range)return;camera.fov=Math.max(35,Math.min(90,camera.fov+event.deltaY*.04));camera.updateProjectionMatrix()},{passive:true});
document.querySelector('#play').addEventListener('click',()=>video.paused?video.play():video.pause());
document.querySelector('#seek').addEventListener('input',event=>{if(Number.isFinite(video.duration))video.currentTime=event.target.value/1000*video.duration});
video.addEventListener('timeupdate',()=>{document.querySelector('#current').textContent=formatTime(video.currentTime);document.querySelector('#duration').textContent=formatTime(video.duration);document.querySelector('#seek').value=video.duration?video.currentTime/video.duration*1000:0});
video.addEventListener('play',()=>document.querySelector('#play').textContent='❚❚');
video.addEventListener('pause',()=>document.querySelector('#play').textContent='▶');
animate();loadTour();`

// The alternative to the Showround branding, chosen per tour with Hide
// Showround branding. It is swapped in when the tour is exported rather than
// by the player at run time, so a visitor never sees the full branding flash
// up before the tour's settings have loaded.
export const plainCredit = '360° Tours by Chaos Created'
const plainCreditUrl = 'https://chaoscreated.com/service/360-photography-virtual-tours/'

// Takes playerHtml or embedHtml and returns it with the plain credit line in
// place of the Showround logo or the showround.app link.
export function withPlainBranding(html) {
  const link = (className) => `<a${className ? ` class="${className}"` : ''} href="${plainCreditUrl}" target="_blank" rel="noopener">${plainCredit}</a>`
  return html
    .replace(/<div class="brand">.*?<\/div>(?=\s*<h1)/s, `<div class="brand brand-plain">${link('')}</div>`)
    .replace(/<a class="embed-credit"[^>]*>[^<]*<\/a>/, link('embed-credit plain'))
    .replace('<title>Showround Tour</title>', '<title>360° Tour</title>')
}

export const exportReadme = `SHOWROUND PUBLISHED TOUR

This folder contains a complete Showround tour, built with Showround by Chaos Created.

To preview locally:
1. Open a terminal in this folder.
2. Run one of these commands:
   python -m http.server 8080
   npx serve .
3. Visit http://localhost:8080

To publish:
Upload the entire folder to any static web host, including GitHub Pages,
Netlify, Cloudflare Pages, Amazon S3, or your existing web server.

To embed the tour in another page:
Use embed.html rather than index.html. It is the same tour with the page
chrome removed, so it fills whatever iframe you give it. The Embed button
in the editor writes the iframe code for you.

Keep index.html, embed.html, tour.json, player.js, styles.css,
three.module.js, three.core.min.js, and the media folder together.

About the theme stylesheet:
Both pages load a small theme file from showround.app after their own
styles.css, which lets the player's look be refreshed without re-exporting
the tour. It is optional. If it cannot be reached the tour still renders
correctly from its bundled styles, so the folder above remains complete on
its own and will work on a private network or behind a firewall. Opening index.html
directly from a file:// address is blocked by browser security; serve it
over HTTP instead.
`
