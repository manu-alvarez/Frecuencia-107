/** Private/local music. Personal assets are retrieved only using the open vault's
 * authenticated API. Nothing protected is embedded in the web distribution. */
export function mountBackgroundMusic({toggle,play,slider,player,status,chooser,fileInput,personalLabel,trackLabel,listPersonal,readPersonal,isUnlocked,onNeedSource}){
 if(!toggle||!play||!slider||!player||!status||!chooser||!fileInput||!trackLabel)return null;
 const AudioCtx=window.AudioContext||window.webkitAudioContext, storageKey='frecuencia107.music.volume';
 let saved=.26;try{const v=localStorage.getItem(storageKey);if(v!==null&&Number.isFinite(+v)&&+v>=0&&+v<=1)saved=+v}catch{}
 slider.value=String(saved);
 let ctx=null,gain=null,source=null,graphUnavailable=false,objectURL=null,activeTrack=null,catalog=[],catalogLoaded=false,generation=0,loading=false,autoPending=false;
 function setLevel(){const v=Number(slider.value);if(gain&&ctx){gain.gain.setTargetAtTime(v,ctx.currentTime,.065);player.volume=1}else{try{player.volume=v}catch{}}try{localStorage.setItem(storageKey,String(v))}catch{}}
 function prepareGraph(){if(!AudioCtx||graphUnavailable)return;try{if(!ctx){ctx=new AudioCtx();gain=ctx.createGain();gain.gain.value=Number(slider.value);gain.connect(ctx.destination);source=ctx.createMediaElementSource(player);source.connect(gain);player.volume=1;}if(ctx.state!=='running')ctx.resume().catch(()=>{status.textContent='Pulsa el botón para reactivar el sonido.'})}catch{graphUnavailable=true;if(!source){try{ctx?.close()}catch{}ctx=null;gain=null;}setLevel()}}
 function update(label){const active=!!activeTrack&&!player.paused;toggle.setAttribute('aria-pressed',String(active));toggle.classList.toggle('music-active',active);toggle.title=active?'Pausar música de fondo':'Activar música de fondo';play.textContent=active?'Pausar música':loading?'Preparando audio…':'Escuchar mi música';play.disabled=loading;trackLabel.textContent=activeTrack?.label||'Tu música personal';player.hidden=!activeTrack;if(label)status.textContent=label}
 function release(){player.pause();player.removeAttribute('src');player.load();if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;activeTrack=null;}
 function install(blob,kind,label,id=null){release();objectURL=URL.createObjectURL(blob);activeTrack={kind,label,id};player.src=objectURL;setLevel();update('Preparada: '+label+'. Toca ♫ o Escuchar para reproducirla.')}
 function start(){if(!activeTrack){onNeedSource?.();update(loading?'Preparando tu audio.':'Abre tu bóveda o elige un archivo de tu dispositivo.');return}prepareGraph();setLevel();try{const task=player.play();task?.catch(()=>update('Pulsa Escuchar mi música o ▶ en el reproductor.'))}catch{update('No se pudo iniciar el audio. Prueba los controles del reproductor.')}}
 function action(){autoPending=false;if(player.paused)start();else player.pause()}
 // iOS may deny async autoplay; start on the next genuine in-app gesture.
 function attemptAuto(){if(!autoPending||!activeTrack||!isUnlocked?.())return;try{prepareGraph();setLevel();const task=player.play();task?.then(()=>{autoPending=false}).catch(()=>update('Música preparada. Sonará cuando toques la pantalla.'));}catch{update('Música preparada. Toca la pantalla para escucharla.')}}
 document.addEventListener('pointerup',e=>{if(autoPending&&e.target!==toggle&&!toggle.contains(e.target)&&e.target!==play&&!play.contains(e.target)&&e.target!==player)attemptAuto()});
 toggle.addEventListener('click',action);play.addEventListener('click',action);slider.addEventListener('input',setLevel);
 player.addEventListener('play',()=>{prepareGraph();setLevel();update()});
 player.addEventListener('playing',()=>update('Reproduciendo '+(activeTrack?.label||'tu música')+'.'));
 player.addEventListener('pause',()=>{if(activeTrack)update('Música en pausa. Puedes retomarla en cualquier espacio.')});
 player.addEventListener('error',()=>{if(activeTrack)update('No se pudo reproducir este archivo de audio.')});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!player.paused)player.pause()});
 function renderCatalog(){chooser.replaceChildren();let placeholder=new Option('Selecciona música personal','');chooser.append(placeholder);for(const t of catalog){chooser.append(new Option(t.title+' · '+t.artist,t.id))}chooser.hidden=!catalog.length;personalLabel.hidden=!catalog.length;if(activeTrack?.kind==='personal')chooser.value=activeTrack.id;else chooser.value='';}
 async function choosePersonal(id){const track=catalog.find(t=>t.id===id);if(!track||!isUnlocked?.())return;const g=++generation;loading=true;update('Preparando tu música desde el Mac…');try{const blob=await readPersonal(track);if(g!==generation||!isUnlocked?.())return;install(blob,'personal',track.title+' · '+track.artist,track.id);chooser.value=track.id;if(autoPending)attemptAuto();}catch{if(g===generation)update('No se pudo preparar la pista privada. Puedes seleccionar un archivo local.')}finally{if(g===generation){loading=false;update()}}}
 async function refreshPersonal(){if(!isUnlocked?.()||catalogLoaded)return;catalogLoaded=true;autoPending=true;const g=++generation;
  try{const tracks=await listPersonal();if(g!==generation||!isUnlocked?.())return;catalog=tracks;renderCatalog();if(catalog.length&&!activeTrack)await choosePersonal(catalog[0].id);else if(!catalog.length&&!activeTrack)update('No hay pistas privadas disponibles; puedes elegir un archivo local.')}
  catch{if(g===generation&&!activeTrack)update('La música privada no está disponible en este origen. Abre tu bóveda directamente en el Mac o selecciona un archivo.')}
 }
 function lockPersonal(){autoPending=false;generation++;catalogLoaded=false;catalog=[];loading=false;if(activeTrack?.kind==='personal')release();renderCatalog();update(activeTrack?.kind==='local'?'Archivo local disponible.':'Bóveda cerrada. Tus pistas privadas se han retirado de la memoria.')}
 chooser.addEventListener('change',()=>{if(chooser.value)void choosePersonal(chooser.value)});
 fileInput.addEventListener('change',()=>{autoPending=false;const file=fileInput.files?.[0];if(!file)return;generation++;loading=false;install(file,'local',file.name);chooser.value='';fileInput.value='';});
 setLevel();renderCatalog();update('En silencio. Abre tu bóveda para acceder a tu música personal o elige un archivo.');
 return {pause:()=>player.pause(),refreshPersonal,lockPersonal};
}
