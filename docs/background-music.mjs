/** Global, opt-in background score: original, generated handpan composition.
 * The player is independent of the ambient/bowl controls and survives SPA navigation.
 */
export function mountBackgroundMusic({toggle,play,slider,player,status}){
 if(!toggle||!play||!slider||!player||!status)return null;
 const AudioCtx=window.AudioContext||window.webkitAudioContext;
 const storageKey='frecuencia107.music.volume';
 let saved=.26;try{const v=localStorage.getItem(storageKey);if(v!==null&&Number.isFinite(+v)&&+v>=0&&+v<=1)saved=+v}catch{}
 slider.value=String(saved);let ctx=null,gain=null,source=null,graphUnavailable=false;
 function setLevel(){
  const v=Number(slider.value);
  if(gain&&ctx){gain.gain.setTargetAtTime(v,ctx.currentTime,.065);player.volume=1}
  else {try{player.volume=v}catch{}}
  try{localStorage.setItem(storageKey,String(v))}catch{}
 }
 function prepareGraph(){
  if(!AudioCtx||graphUnavailable)return;
  try{
   if(!ctx){ctx=new AudioCtx();gain=ctx.createGain();gain.gain.value=Number(slider.value);gain.connect(ctx.destination);
    source=ctx.createMediaElementSource(player);source.connect(gain);player.volume=1;}
   if(ctx.state!=='running')ctx.resume().catch(()=>{status.textContent='Pulsa el botón para reactivar el sonido.'});
  }catch{graphUnavailable=true;if(!source){try{ctx?.close()}catch{}ctx=null;gain=null;}setLevel()}
 }
 function update(label){const active=!player.paused;toggle.setAttribute('aria-pressed',String(active));toggle.classList.toggle('music-active',active);toggle.title=active?'Pausar música de fondo':'Activar música de fondo';play.textContent=active?'Pausar música':'Escuchar Órbita 107';if(label)status.textContent=label}
 function start(){
  prepareGraph();setLevel();
  try{const task=player.play();task?.catch(()=>update('Pulsa Escuchar Órbita 107 o el botón ▶ del reproductor.'))}catch{update('No se pudo iniciar el audio. Prueba los controles del reproductor.')}
 }
 function action(){if(player.paused)start();else player.pause()}
 toggle.addEventListener('click',action);play.addEventListener('click',action);
 slider.addEventListener('input',setLevel);
 player.addEventListener('play',()=>{prepareGraph();setLevel();update()});
 player.addEventListener('playing',()=>update('Reproduciendo Órbita 107 · handpan ambiental original.'));
 player.addEventListener('pause',()=>update('Música en pausa. Puedes retomarla en cualquier espacio.'));
 player.addEventListener('error',()=>update('No se pudo cargar Órbita 107. Comprueba tu conexión.'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!player.paused)player.pause()});
 // No playback until a deliberate user action. A fresh page opens in silence.
 setLevel();update('En silencio. Activa la música cuando te apetezca.');
 return {pause:()=>player.pause()};
}
