import {mountLibrary,appendOfflineLibrary} from './library.mjs?v=1.4.0';
import {mountBackgroundMusic} from './background-music.mjs?v=1.4.2-musica-local';
import {mountPlasmas} from './plasma.mjs?v=1.4.0';
import {mountBowls} from './bowls.mjs?v=1.4.0';
import {mountVault} from './vault.mjs?v=1.4.0';
import {VAULT_ENDPOINT,VAULT_ENDPOINT_EDITABLE} from './vault-config.mjs?v=1.4.0';
import {mountCosmos} from './cosmos.mjs?v=1.4.0';
import {matrixCell,moonDate,psiFor,GAP} from './galaxy-core.mjs?v=1.4.0';
import {toneGlyph} from './tone.mjs?v=1.4.0';
import {mountGalaxy} from "./galaxy.mjs?v=1.4.2-orden";
import {personalDaily} from "./daily-reflection.mjs?v=1.4.2-personal";
import {SEALS,TONES,CATEGORIES,MOODS,NEEDS,STEPS,QUESTIONS,mod,localISO,parseDate,kinNumber,kinInfo,dailyQuestion,newEntry,makeReflection,searchEntries,validateBackup,mergeEntries,backup,encryptBackup,decryptBackup,MAX_ATTACHMENT_BYTES,MAX_ATLAS_MEDIA_BYTES,attachmentKey} from "./core.mjs?v=1.4.0";
import {readMedia,storeMedia,removeMedia,backupMedia,importMedia,setVaultMedia,clearVaultMedia} from "./media.mjs?v=1.4.0";
const $=id=>document.getElementById(id);
const $$=sel=>[...document.querySelectorAll(sel)];
const on=(id,event,fn)=>$(id).addEventListener(event,fn);
const node=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el};
const key="frecuencia107.v1",qkey="frecuencia107.effects.quiet";
let enteredNow=false;
let state={entries:[],anchor:"",quiet:false},legacyState={entries:[],anchor:"",quiet:false},legacyBirth='',vaultSession=false,vault=null,hadStorageError=false,bowlControl=null,plasmaControl=null,musicControl=null,libraryControl=null;
try{const raw=localStorage.getItem(key);if(raw){const stored=JSON.parse(raw);legacyState={...validateBackup({...stored,format:"frecuencia107",version:2},{metadataOnly:true}),quiet:!!stored.quiet}}legacyBirth=localStorage.getItem('frecuencia107.profile.v1')||$('galaxyRoot').dataset.birth||'';state.quiet=localStorage.getItem(qkey)==='true'||legacyState.quiet}catch(e){hadStorageError=true;console.warn("Local data could not be opened",e)}
function requirePersonal(){if(vaultSession)return true;go('custodia');toast('Abre tu bóveda para guardar recuerdos y archivos. Los ciclos y el refugio siguen abiertos.');return false}
function persist(next){if(!requirePersonal())return false;state=next;vault?.notifyChange();return true}
let toastTimer;
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),3800)}
function updateCounters(){$("backupCount").textContent=state.entries.length;$("anchorPreview").textContent=state.anchor||"Puedes guardar algo que quieras recordar cuando necesites un punto de apoyo.";$("helpAnchor").textContent=state.anchor?"Tu ancla: "+state.anchor:""}
function save(entry){const entries=mergeEntries(state.entries,[entry]);if(!persist({...state,entries}))return false;renderAtlas();updateCounters();return true}
const currentTab=()=>location.hash.replace(/^#/,"");
const views=["umbral","brujula","atlas","frecuencia","sincronario","cristales","custodia"];
function go(view){location.hash=views.includes(view)?view:"umbral"}
function showView(){
 const active=!vaultSession?"custodia":views.includes(currentTab())?currentTab():"umbral";
 $$("[data-view]").forEach(el=>{el.hidden=el.dataset.view!==active});
 $$("[data-nav]").forEach(el=>{const selected=el.dataset.nav===active;el.classList.toggle("active",selected);if(selected)el.setAttribute("aria-current","page");else el.removeAttribute("aria-current")});
 if(active==="atlas") renderAtlas();
 if(active==="sincronario"){galaxy?.refresh();plasmaControl?.refresh()}
 if(active==="custodia"){$("anchorText").value=state.anchor;updateCounters()}
 if(active==="frecuencia"&&!drawReady)resetCanvas();
 if(active!=="frecuencia") {stopSound();bowlControl?.stop();pauseBreathing();$("musicPlayer").pause();stopSpeech()}
 window.scrollTo({top:0,behavior:"instant"});
}
window.addEventListener("hashchange",showView);
// Contextual shortcuts expose their own folded panel, without changing any vault or route semantics.
function revealSection(id,view){
 if(!vaultSession)return;
 if(view&&views.includes(view)&&currentTab()!==view)go(view);
 const target=$(id);if(!target)return;
 for(let el=target;el;el=el.parentElement){if(el.tagName==='DETAILS')el.open=true}
 setTimeout(()=>{if(!vaultSession||target.closest('[data-view]')?.hidden)return;target.scrollIntoView({block:'start',behavior:state.quiet||prefersReduced.matches?'instant':'smooth'})},80);
}
$$('[data-reveal]').forEach(control=>control.addEventListener('click',e=>{
 const target=$(control.dataset.reveal);if(!target)return;
 e.preventDefault();revealSection(target.id,target.closest('[data-view]')?.dataset.view);
}));
document.querySelector(".skip").addEventListener("click",e=>{e.preventDefault();$("main").focus();$("main").scrollIntoView()});
$$("[data-go]").forEach(x=>x.addEventListener("click",()=>go(x.dataset.go)));
$$("[data-close]").forEach(x=>x.addEventListener("click",()=>$(x.dataset.close).close()));
$$("[data-open-help]").forEach(x=>x.addEventListener("click",()=>{updateCounters();$("helpDialog").showModal()}));
const prefersReduced=matchMedia("(prefers-reduced-motion: reduce)");
function updateMotion(){document.body.classList.toggle("quiet-mode",state.quiet||prefersReduced.matches);$("quietMode").checked=state.quiet;$("motionToggle").setAttribute("aria-pressed",String(state.quiet));$("motionToggle").title=state.quiet?"Activar efectos visuales":"Reducir efectos visuales"}
function setQuiet(v){state={...state,quiet:v};try{localStorage.setItem(qkey,String(v))}catch{}updateMotion();toast(v?"Efectos visuales reducidos.":"Efectos visuales activados.")}
on("motionToggle","click",()=>setQuiet(!state.quiet));on("quietMode","change",e=>setQuiet(e.target.checked));prefersReduced.addEventListener?.("change",updateMotion);
let dailyProfileKin=107;
function updateDailyProfile(birthday){dailyProfileKin=kinNumber(birthday)||107;refreshToday()}
function refreshToday(){
 const date=localISO(),kin=kinNumber(date),info=kinInfo(kin);
 $("todayDate").textContent=new Date(date+"T12:00:00").toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).toUpperCase();
 $("dailyKinName").textContent=info?`Kin ${kin} · ${info.name}`:"Día 0.0 · Fuera de la cuenta";
 $("dailyKinMeta").textContent=info?`Onda ${info.wave} · Tono ${info.tone}${GAP[kin]===3?" · Portal de Activación Galáctica":""} · Dreamspell`:"29 de febrero en la convención Dreamspell";
 $("dailyQuestion").textContent=info?info.prompt:dailyQuestion(date);
 const reflection=personalDaily(dailyProfileKin,kin);$("personalDailyContext").textContent=reflection?.context||"";$("personalDailyText").textContent=reflection?.text||"";
 const moon=moonDate(date),psi=psiFor(date);$("dailyDetails").textContent=[moon?.pause?'Día 0.0':moon?.outOfTime?'Día fuera del tiempo':moon?`Luna ${moon.moon} · día ${moon.day} · ${moon.plasma}`:'',psi?`Psi Crono ${psi}`:''].filter(Boolean).join(' · ');
 $("dailyTone").replaceChildren(...(info?[toneGlyph(info.tone)]:[]));
}
refreshToday();setInterval(refreshToday,60000);window.addEventListener("focus",refreshToday);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshToday()});
// Decorative stars, made with device-native canvas; no remote assets.
const stars=$("stars"),sc=stars.getContext("2d");let bgStars=[],cw=0,ch=0;
function resizeStars(){cw=innerWidth;ch=innerHeight;const dpr=Math.min(devicePixelRatio||1,2);stars.width=Math.round(cw*dpr);stars.height=Math.round(ch*dpr);sc.setTransform(dpr,0,0,dpr,0,0);bgStars=Array.from({length:Math.min(140,Math.ceil(cw*ch/10500))},()=>({x:Math.random()*cw,y:Math.random()*ch,r:Math.random()*1.25+.25,phase:Math.random()*Math.PI*2,a:Math.random()*.55+.08}));}
resizeStars();addEventListener("resize",resizeStars);let lastFrame=0;
function renderStars(t){if(!state.quiet&&!prefersReduced.matches&&!document.hidden&&t-lastFrame>45){sc.clearRect(0,0,cw,ch);for(const s of bgStars){const alpha=s.a*(.78+.22*Math.sin(t/1450+s.phase));sc.fillStyle=`rgba(183,220,255,${alpha})`;sc.beginPath();sc.arc(s.x,s.y,s.r,0,Math.PI*2);sc.fill()}lastFrame=t}requestAnimationFrame(renderStars)}
requestAnimationFrame(renderStars);
// Brújula
let step=0,mood="",need="",promptIndex=0;
function createChips(target,options,get,set){for(const value of options){const b=node("button","chip",value);b.type="button";b.setAttribute("aria-pressed","false");b.addEventListener("click",()=>{set(get()===value?"":value);[...$(target).children].forEach(ch=>ch.setAttribute("aria-pressed",String(ch.textContent===get())));renderStep()});$(target).append(b)}}
createChips("moods",MOODS,()=>mood,v=>mood=v);
createChips("needs",NEEDS,()=>need,v=>need=v);
function renderStep(){
 $$("[data-compass-stage]").forEach(x=>x.hidden=Number(x.dataset.compassStage)!==step);
 $$("[data-step]").forEach(x=>{x.classList.toggle("active",Number(x.dataset.step)===step);if(Number(x.dataset.step)===step)x.setAttribute("aria-current","step");else x.removeAttribute("aria-current")});
 $("prevStep").disabled=step===0;$("nextStep").hidden=step===2;$("saveReflection").hidden=step!==2;
 $("stepSuggestion").textContent=STEPS[need]||"Tomar un momento para decidir qué necesito, sin obligarme a dar un paso antes de estar preparado.";
}
$$("[data-step]").forEach(x=>x.addEventListener("click",()=>{step=Number(x.dataset.step);renderStep()}));
on("prevStep","click",()=>{step=Math.max(0,step-1);renderStep()});on("nextStep","click",()=>{step=Math.min(2,step+1);renderStep()});
on("reflectionPrompt","click",()=>{const q=QUESTIONS[promptIndex++%QUESTIONS.length];$("understand").placeholder=q;toast(q)});
on("useSuggestion","click",()=>{$("stepText").value=$("stepSuggestion").textContent});
function resetReflection(){step=0;mood="";need="";$("compassForm").reset();$$(".chip").forEach(x=>x.setAttribute("aria-pressed","false"));renderStep()}
on("restartReflection","click",()=>{if(!["feel","understand","stepText","reflectionTitle"].some(x=>$(x).value.trim())||confirm("¿Empezar de nuevo sin guardar este borrador?"))resetReflection()});
on("compassForm","submit",e=>{e.preventDefault();const content=makeReflection(mood,need,$("feel").value.trim(),$("understand").value.trim(),$("stepText").value.trim());if(!content){toast("Añade alguna palabra, necesidad o paso antes de guardarlo.");return}try{if(save(newEntry({title:$("reflectionTitle").value||"Mi brújula de hoy",text:content,date:localISO(),category:"brujula",tags:[mood,need].filter(Boolean).join(",")}))){resetReflection();go("atlas");toast("Tu reflexión ya tiene una estrella en el Atlas.")}}catch(err){toast(err.message)}});
// Atlas
for(const [id,[label]] of Object.entries(CATEGORIES)){for(const target of ["atlasCategory","entryCategory"]){const opt=node("option","",label);opt.value=id;$(target).append(opt)}}
let favorites=false,editing=null,staged=[],mediaUrls=[],mediaRevision=0;
function cleanupMediaPreviews(){mediaRevision++;for(const u of mediaUrls)URL.revokeObjectURL(u);mediaUrls=[]}
function formEntry(entry){if(!requirePersonal())return false;editing=entry||null;staged=(entry?.attachments||[]).map(meta=>({meta,blob:null}));$("entryHeading").textContent=entry?"Editar estrella":"Nueva estrella";$("entryTitle").value=entry?.title||"";$("entryCategory").value=entry?.category||"recuerdo";$("entryDate").value=entry?.date||localISO();$("entryText").value=entry?.text||"";$("entryTags").value=entry?.tags?.join(", ")||"";$("entryFavorite").checked=entry?.favorite||false;$("deleteEntry").hidden=!entry;$("entryFiles").value="";renderEntryMedia();$("entryDialog").showModal();return true}
function stagedBytes(){return staged.reduce((n,x)=>n+x.meta.size,0)+state.entries.filter(e=>e.id!==editing?.id).reduce((n,e)=>n+(e.attachments||[]).reduce((v,a)=>v+a.size,0),0)}
function stageFile(file,name=file.name){
 if(!file.size||file.size>MAX_ATTACHMENT_BYTES){toast("El archivo debe tener entre 1 byte y 12 MiB.");return false}
 if(staged.length>=40||stagedBytes()+file.size>MAX_ATLAS_MEDIA_BYTES){toast("El Atlas no tiene espacio para este archivo. Exporta una copia o retira otros adjuntos.");return false}
 const id=globalThis.crypto?.randomUUID?.()||`m-${Date.now()}-${Math.random().toString(36).slice(2)}`;
 staged.push({meta:{id,name:String(name||"Archivo").slice(0,240),type:String(file.type||"application/octet-stream").slice(0,150),size:file.size},blob:file});return true;
}
async function renderEntryMedia(){
 cleanupMediaPreviews();const revision=mediaRevision,list=$("entryMediaList");list.replaceChildren();
 if(!staged.length){list.append(node("p","muted fineprint","Todavía no hay archivos."));return}
 for(const item of staged){
  const card=node("article","attachment-card");card.append(node("strong","",item.meta.name),node("p","muted fineprint",`${(item.meta.size/1024/1024).toFixed(2)} MiB · ${item.blob?"Pendiente de guardar":"Guardado local"}`));
  const preview=node("div"),actions=node("div","wrap-actions"),remove=node("button","button ghost small","Retirar");
  remove.type="button";remove.addEventListener("click",()=>{staged=staged.filter(x=>x.meta.id!==item.meta.id);renderEntryMedia()});actions.append(remove);card.append(preview,actions);list.append(card);
  try{
   const blob=item.blob||await readMedia(editing?.id,item.meta.id);
   if(revision!==mediaRevision)return;
   if(!blob){preview.textContent="Archivo no disponible en este dispositivo.";continue}
   const url=URL.createObjectURL(blob);mediaUrls.push(url);
   const mime=item.meta.type.toLowerCase();let el;
   if(/^image\/(jpeg|png|gif|webp|avif|bmp|heic|heif)$/.test(mime)){el=node("img");el.alt=item.meta.name;el.loading="lazy"}
   else if(mime.startsWith("audio/")){el=node("audio");el.controls=true;el.preload="none"}
   else if(mime.startsWith("video/")){el=node("video");el.controls=true;el.playsInline=true;el.preload="metadata"}
   if(el){el.src=url;preview.append(el)}else preview.append(node("p","fineprint muted","Documento local: puedes abrirlo con una aplicación de tu dispositivo."));
   const downloadLink=node("a","button ghost small","Descargar");downloadLink.href=url;downloadLink.download=item.meta.name;actions.prepend(downloadLink);
  }catch{if(revision===mediaRevision)preview.textContent="No se pudo acceder al archivo."}
 }
}
on("entryFiles","change",e=>{let count=0;for(const f of e.target.files||[])if(stageFile(f))count++;e.target.value="";renderEntryMedia();if(count)toast(`${count} archivo(s) listos para guardar.`)});
on("entryDialog","close",()=>{cleanupMediaPreviews();staged=[];$("entryMediaList").replaceChildren()});
on("newEntry","click",()=>formEntry());
on("entryForm","submit",async e=>{
 e.preventDefault();if(!requirePersonal())return;const btn=$("entrySave");btn.disabled=true;
 try{
  const entry=newEntry({title:$("entryTitle").value,text:$("entryText").value,category:$("entryCategory").value,date:$("entryDate").value,tags:$("entryTags").value,favorite:$("entryFavorite").checked,attachments:staged.map(x=>x.meta)},editing);
  const added=staged.filter(x=>x.blob).map(x=>({entryId:entry.id,id:x.meta.id,blob:x.blob}));
  const removed=(editing?.attachments||[]).filter(a=>!staged.some(x=>x.meta.id===a.id)).map(a=>a.id);
  await storeMedia(added);
  if(save(entry)){$("entryDialog").close();toast("Estrella y archivos guardados.");removeMedia(entry.id,removed).catch(console.warn)}
  else await removeMedia(entry.id,added.map(a=>a.id)).catch(console.warn);
 }catch(err){toast(err.message||"No se pudo guardar el archivo.")}finally{btn.disabled=false}
});
on("deleteEntry","click",()=>{if(!editing||!confirm("¿Eliminar esta estrella y sus archivos del Atlas? Exporta antes una copia si deseas conservarlos."))return;const entry=editing;if(persist({...state,entries:state.entries.filter(x=>x.id!==entry.id)})){$("entryDialog").close();renderAtlas();updateCounters();removeMedia(entry.id,(entry.attachments||[]).map(a=>a.id)).catch(console.warn);toast("Estrella eliminada.")}});
on("atlasSearch","input",renderAtlas);on("atlasCategory","change",renderAtlas);on("onlyFavorites","click",()=>{favorites=!favorites;$("onlyFavorites").setAttribute("aria-pressed",String(favorites));$("onlyFavorites").textContent=favorites?"★ Favoritas":"☆ Favoritas";renderAtlas()});
function renderAtlas(){
 const lock=$('atlasLock');lock.hidden=vaultSession;
 const entries=searchEntries(state.entries,$("atlasSearch").value,$("atlasCategory").value,favorites);
 $("atlasCount").textContent=`${entries.length} ${entries.length===1?"estrella":"estrellas"}`;
 const map=$("constellation"),list=$("entryList");map.replaceChildren();list.replaceChildren();
 if(!entries.length){const empty=node("div","empty-map");const symbol=node("div");symbol.append(node("i"),node("span","",state.entries.length?"Ninguna estrella coincide con estos filtros.":vaultSession?"El universo espera tu propia historia.":"Tu constelación está a salvo."));empty.append(symbol);map.append(empty);list.append(node("div","empty",state.entries.length?"Prueba otra palabra o categoría.":vaultSession?"Guarda una reflexión, una creación o tu primer recuerdo.":"Abre la bóveda personal para ver y guardar tus recuerdos."));$("constellationCaption").textContent="La forma de la constelación es una visualización artística de tus entradas.";return}
 const visible=entries.slice(0,30),N=visible.length;
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 100 100");svg.setAttribute("preserveAspectRatio","none");svg.classList.add("constellation-lines");
 const points=visible.map((e,i)=>{const r=Math.sqrt((i+.5)/N),a=i*2.39996323-0.6;return {x:50+Math.cos(a)*r*43,y:50+Math.sin(a)*r*39,e}});
 for(let i=1;i<points.length;i++){const a=points[i],b=points[Math.max(0,i-1)],line=document.createElementNS(ns,"line");for(const [k,v] of Object.entries({x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:"#a1caf0","stroke-width":".16",opacity:".38"}))line.setAttribute(k,v);svg.append(line)}map.append(svg);
 for(const p of points){const b=node("button","map-star");b.style.left=p.x+"%";b.style.top=p.y+"%";b.style.setProperty("--star-color",CATEGORIES[p.e.category][1]);b.type="button";b.setAttribute("aria-label",`Abrir ${p.e.title}`);b.append(node("span","",p.e.title));b.addEventListener("click",()=>formEntry(p.e));map.append(b)}
 $("constellationCaption").textContent=N<entries.length?`Últimas ${N} de ${entries.length} estrellas en el cielo; todas están en la bitácora.`:"Cada estrella abre una entrada real de tu Atlas. La forma es artística, no una carta astronómica.";
 for(const e of entries){const row=node("article","entry-row");const dot=node("span","entry-dot");dot.style.setProperty("--star-color",CATEGORIES[e.category][1]);const open=node("button","entry-open");open.append(node("strong","",e.title),node("p","snippet",e.text||"Sin descripción"),node("span","entry-meta",`${e.date.split("-").reverse().join("/")} · ${CATEGORIES[e.category][0]}${e.tags.length?" · "+e.tags.join(", "):""}${e.attachments?.length?" · 📎 "+e.attachments.length:""}`));open.addEventListener("click",()=>formEntry(e));const fav=node("button","fav-btn",e.favorite?"★":"☆");fav.setAttribute("aria-pressed",String(e.favorite));fav.setAttribute("aria-label",e.favorite?"Quitar de favoritas":"Marcar como favorita");fav.addEventListener("click",()=>save({...e,favorite:!e.favorite,updated:new Date().toISOString()}));row.append(dot,open,fav);list.append(row)}
}
// Frecuencia: optional comfortable breathing timer
let breathRunning=false,remaining=+($("breathDuration").value)*1000,breathStarted=0,elapsed=0,breathRAF=0;
function breathRender(){
 const secs=Math.max(0,Math.ceil(remaining/1000));$("breathTime").textContent=`${Math.floor(secs/60)}:${String(secs%60).padStart(2,"0")}`;
}
function breatheFrame(t){if(!breathRunning)return;const delta=t-breathStarted;remaining=Math.max(0,Number($("breathDuration").value)*1000-elapsed-delta);const [inn,out]=$("breathPace").value.split(",").map(Number),cycle=((elapsed+delta)/1000)%(inn+out);const inhale=cycle<inn,scale=inhale?.86+.30*cycle/inn:1.16-.30*(cycle-inn)/out;$("breathOrb").style.transform=state.quiet||prefersReduced.matches?"none":`scale(${scale})`;$("breathPhase").textContent=inhale?"Inspira":"Suelta";breathRender();
 if(remaining<=0){breathRunning=false;elapsed=Number($("breathDuration").value)*1000;$("breathPhase").textContent="Aquí";$("breathOrb").style.transform="none";$("breathStart").textContent="Repetir";$("breathDuration").disabled=false;$("breathPace").disabled=false;toast("Has reservado este instante para ti.");return}
 breathRAF=requestAnimationFrame(breatheFrame)
}
function pauseBreathing(){if(!breathRunning)return;breathRunning=false;elapsed+=performance.now()-breathStarted;cancelAnimationFrame(breathRAF);$("breathPhase").textContent="Pausa";$("breathOrb").style.transform="none";$("breathStart").textContent="Continuar"}
function resetBreathing(){pauseBreathing();elapsed=0;remaining=Number($("breathDuration").value)*1000;$("breathPhase").textContent="Aquí";$("breathOrb").style.transform="none";$("breathStart").textContent="Comenzar";$("breathDuration").disabled=false;$("breathPace").disabled=false;breathRender()}
on("breathStart","click",()=>{if(breathRunning){pauseBreathing();return}if(remaining<=0)resetBreathing();breathRunning=true;breathStarted=performance.now();$("breathDuration").disabled=true;$("breathPace").disabled=true;$("breathStart").textContent="Pausar";breathRAF=requestAnimationFrame(breatheFrame)});
on("breathReset","click",resetBreathing);on("breathDuration","change",resetBreathing);on("breathPace","change",resetBreathing);breathRender();
// Real field recordings (CC0), credits in UI and docs. Direct user-triggered native HTML audio for Safari/iOS.
const ambient=$("ambientPlayer"),soundNames={ocean:"Océano · olas de Whidbey Island",rain:"Lluvia · gotas entre hojas",wind:"Viento · bosque y aves"};
let noisemode="",soundGeneration=0;
function soundState(label){$("soundStatus").textContent=label;$("soundVisual").classList.toggle("playing",!ambient.paused&&!!noisemode);$$("[data-sound]").forEach(b=>{const active=b.dataset.sound===noisemode&&!ambient.paused;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active))})}
function startSound(mode){
 bowlControl?.stop();$("musicPlayer").pause();
 const generation=++soundGeneration;noisemode=mode;ambient.pause();ambient.src=new URL(`./assets/sound/${mode}.mp3`,location.href).href;ambient.hidden=false;ambient.volume=Number($("soundVolume").value);soundState("Preparando "+soundNames[mode]+"…");
 // Call play directly within click handler, before any async task consumes Safari user activation.
 try{const playing=ambient.play();playing?.catch(()=>{if(generation===soundGeneration)soundState("El navegador no ha iniciado el sonido. Pulsa ▶ en el reproductor.")})}catch{soundState("Pulsa ▶ en el reproductor para intentar iniciar el sonido.")}
}
function stopSound(){soundGeneration++;ambient.pause();noisemode="";ambient.removeAttribute("src");ambient.load();ambient.hidden=true;soundState("En silencio.")}
ambient.addEventListener("playing",()=>soundState("Reproduciendo: "+soundNames[noisemode]+"."));
ambient.addEventListener("pause",()=>{if(noisemode)soundState("En pausa: "+soundNames[noisemode]+".")});
ambient.addEventListener("waiting",()=>{if(noisemode)soundState("Cargando sonido…")});
ambient.addEventListener("error",()=>{if(noisemode)soundState("No se pudo cargar el sonido. Comprueba tu conexión o prueba otro ambiente.")});
$$("[data-sound]").forEach(b=>b.addEventListener("click",()=>{if(noisemode===b.dataset.sound&&!ambient.paused)stopSound();else startSound(b.dataset.sound)}));
on("soundStop","click",stopSound);on("soundVolume","input",()=>{ambient.volume=Number($("soundVolume").value)});
let musicUrl=null;
function clearMusic(){const a=$("musicPlayer");a.pause();a.removeAttribute("src");a.load();if(musicUrl)URL.revokeObjectURL(musicUrl);musicUrl=null;a.hidden=true;$("musicName").textContent="Ningún archivo seleccionado.";$("clearMusic").hidden=true;$("musicFile").value=""}
on("musicFile","change",e=>{const file=e.target.files[0];if(!file)return;const a=$("musicPlayer");a.pause();if(musicUrl)URL.revokeObjectURL(musicUrl);musicUrl=URL.createObjectURL(file);a.src=musicUrl;a.hidden=false;$("musicName").textContent=file.name+" · Pulsa ▶ para escuchar.";$("clearMusic").hidden=false});on("clearMusic","click",clearMusic);on("musicPlayer","error",()=>toast("No se ha podido reproducir este archivo de audio."));on("musicPlayer","playing",()=>{stopSound();bowlControl?.stop();const f=$("musicFile").files[0];$("musicName").textContent=(f?.name||"Archivo local")+" · Reproduciendo"});on("musicPlayer","pause",()=>{const f=$("musicFile").files[0];if(f)$("musicName").textContent=f.name+" · En pausa."});
document.addEventListener("visibilitychange",()=>{if(document.hidden){stopSound();bowlControl?.stop();pauseBreathing();$("musicPlayer").pause();stopSpeech()}});
// Radial mandala drawing
const canvas=$("mandalaCanvas"),dc=canvas.getContext("2d");let drawReady=false,strokes=[],currentStroke=null;
function resetCanvas(){const size=600;dc.fillStyle="#060d20";dc.fillRect(0,0,size,size);const glow=dc.createRadialGradient(300,300,0,300,300,300);glow.addColorStop(0,"#193454");glow.addColorStop(1,"#040b1e");dc.fillStyle=glow;dc.fillRect(0,0,size,size);dc.save();dc.translate(300,300);dc.strokeStyle="#749dc02d";dc.lineWidth=1;for(let r=50;r<300;r+=50){dc.beginPath();dc.arc(0,0,r,0,Math.PI*2);dc.stroke()}for(let i=0;i<12;i++){dc.beginPath();dc.moveTo(0,0);dc.lineTo(Math.cos(i*Math.PI/6)*300,Math.sin(i*Math.PI/6)*300);dc.stroke()}dc.restore();drawReady=true}
function drawSegment(a,b,stroke){dc.save();dc.translate(300,300);dc.lineWidth=2.5;dc.strokeStyle=stroke.color;dc.lineCap="round";dc.shadowColor=stroke.color;dc.shadowBlur=9;for(let i=0;i<stroke.sym;i++){dc.save();dc.rotate(i*Math.PI*2/stroke.sym);dc.beginPath();dc.moveTo(a.x,a.y);dc.lineTo(b.x,b.y);dc.stroke();dc.restore()}dc.restore()}
function renderDrawing(){resetCanvas();for(const s of strokes){for(let i=1;i<s.points.length;i++)drawSegment(s.points[i-1],s.points[i],s)}}
function point(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*600/r.width-300,y:(e.clientY-r.top)*600/r.height-300}}
function begin(e){if(e.button!==undefined&&e.button!==0)return;e.preventDefault();const p=point(e);currentStroke={color:$("drawColor").value,sym:Number($("drawSym").value),points:[p,{x:p.x+.3,y:p.y+.3}]};strokes.push(currentStroke);drawSegment(...currentStroke.points,currentStroke);canvas.setPointerCapture?.(e.pointerId)}
canvas.addEventListener("pointerdown",begin);canvas.addEventListener("pointermove",e=>{if(!currentStroke)return;const p=point(e),last=currentStroke.points.at(-1);currentStroke.points.push(p);drawSegment(last,p,currentStroke)});for(const ev of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(ev,()=>currentStroke=null);
on("addStroke","click",()=>{const offset=Math.random()*Math.PI*2,r=35+Math.random()*175;const s={color:$("drawColor").value,sym:Number($("drawSym").value),points:[]};for(let i=0;i<30;i++){const a=offset+i*.025;const v=r+Math.sin(i/29*Math.PI)*42;s.points.push({x:Math.cos(a)*v,y:Math.sin(a)*v})}strokes.push(s);renderDrawing()});
on("undoStroke","click",()=>{if(strokes.length){strokes.pop();renderDrawing()}});
on("clearDrawing","click",()=>{if(strokes.length&&!confirm("¿Limpiar el mandala actual?"))return;strokes=[];renderDrawing()});
function download(blob,name){const url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
on("saveDrawing","click",()=>{canvas.toBlob(blob=>{if(blob){download(blob,"Frecuencia107-mandala-"+localISO()+".png");toast("Mandala preparado para descargar.")}else toast("No se pudo exportar el dibujo.")},"image/png")});
on("saveDrawingAtlas","click",()=>{canvas.toBlob(blob=>{if(!blob){toast("No se pudo preparar el dibujo.");return}if(!formEntry())return;$("entryCategory").value="creacion";$("entryTitle").value="Mi mandala de luz · "+localISO();stageFile(blob,"Mandala-"+localISO()+".png");renderEntryMedia()},"image/png")});
on("saveCreation","click",()=>{try{if(save(newEntry({title:$("creativeTitle").value,text:$("creativeText").value,date:localISO(),category:"creacion"}))){$("creativeTitle").value="";$("creativeText").value="";go("atlas");toast("Creación guardada en tu Atlas.")}}catch(err){toast(err.message)}});
function stopSpeech(){if("speechSynthesis" in window)speechSynthesis.cancel();$("readCreation").textContent="Escuchar mis palabras"}
function loadVoices(){
 const select=$("localVoice"),saved=select.value||"";select.replaceChildren();
 if(!("speechSynthesis" in window)){$("voiceStatus").textContent="El navegador no admite lectura en voz alta.";select.append(node("option","","No disponible"));return}
 const voices=speechSynthesis.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith("es"));
 if(!voices.length){const option=node("option","","Sin voz española local");option.value="";select.append(option);$("voiceStatus").textContent="Si tu dispositivo tiene una voz española instalada, aparecerá aquí. No se envían tus palabras a una IA.";return}
 for(const v of voices){const option=node("option","",v.name+" · "+v.lang);option.value=v.voiceURI;select.append(option)}if(voices.some(v=>v.voiceURI===saved))select.value=saved;
 $("voiceStatus").textContent="Voz local disponible. Tus palabras no salen del navegador.";
}
loadVoices();if("speechSynthesis" in window)speechSynthesis.addEventListener?.("voiceschanged",loadVoices);
on("readCreation","click",()=>{
 if(!("speechSynthesis" in window)){toast("La lectura en voz alta no está disponible en este navegador.");return}
 if(speechSynthesis.speaking){stopSpeech();return}const value=$("creativeText").value.trim();if(!value){toast("Escribe algo primero.");return}
 loadVoices();const voices=speechSynthesis.getVoices(),voice=voices.find(v=>v.localService&&v.lang.toLowerCase().startsWith("es")&&v.voiceURI===$("localVoice").value);
 if(!voice){toast("No se ha encontrado una voz española local. No se enviará el texto fuera de tu dispositivo.");return}
 const u=new SpeechSynthesisUtterance(value);u.voice=voice;u.lang=voice.lang;u.rate=.88;u.onstart=()=>{$("voiceStatus").textContent="Leyendo con "+voice.name+"…"};u.onend=()=>{$("readCreation").textContent="Escuchar mis palabras";$("voiceStatus").textContent="Lectura terminada."};u.onerror=()=>{toast("La voz local no ha podido leer el texto.");$("readCreation").textContent="Escuchar mis palabras";$("voiceStatus").textContent="No se pudo leer. Comprueba la voz instalada."};speechSynthesis.speak(u);$("readCreation").textContent="Detener lectura";
});
let card=null;
on("drawCard","click",()=>{const n=Math.floor(Math.random()*33);if(n<20){const s=SEALS[n];card={title:`${s[0]} ${s[1]} · ${s[2]}`,prompt:s[3]}}else{const t=TONES[n-20];card={title:`${t[0]} · ${t[2]}`,prompt:t[3]}}$("drawnCard").textContent=card.title;$("drawnPrompt").textContent=card.prompt;$("saveCard").hidden=false});
on("saveCard","click",()=>{if(!card)return;if(!formEntry(newEntry({title:card.title,text:card.prompt+"\n\nMi reflexión:\n",category:"simbolo",date:localISO()})))return;$("entryHeading").textContent="Guardar símbolo";$("deleteEntry").hidden=true;editing=null});
// Sincronario
const colorClass={Rojo:"red",Roja:"red",Blanco:"white",Blanca:"white",Azul:"blue",Amarillo:"yellow",Amarilla:"yellow"};
let selectedKin=kinNumber(localISO())||107;
const matrix=$("kinMatrix");
const legendCell=(txt,cls='matrix-label')=>node('span',cls,txt);
matrix.append(legendCell('Sello','matrix-label matrix-corner'));
for(let c=1;c<=13;c++)matrix.append(legendCell(String(c),c===7?'matrix-col mystic-label':'matrix-col'));
for(let s=1;s<=20;s++){
 const seal=SEALS[s-1],label=legendCell(seal[0],`matrix-label ${colorClass[seal[1]]}-label`);label.title=`${s} · ${seal[0]}`;matrix.append(label);
 for(let c=1;c<=13;c++){
 const cell=matrixCell(s,c),n=cell.kin,info=kinInfo(n),b=node('button',`${colorClass[info.color]}${cell.portal?' pag':''}${cell.mystic?' mystic':''}`);
 b.type='button';b.dataset.kin=n;b.title=`Kin ${n} · ${info.name}${cell.portal?' · Portal de Activación Galáctica':''}${cell.mystic?' · Columna Mística':''}`;
 b.setAttribute('aria-label',b.title);b.append(toneGlyph(cell.tone),node('span','matrix-number',String(n)));if(cell.portal)b.append(node('span','matrix-portal-marker','✦'));
 b.addEventListener('click',()=>{selectKin(n,'Selección del mapa');$("kinResult").scrollIntoView({block:'nearest',behavior:state.quiet||prefersReduced.matches?'instant':'smooth'})});matrix.append(b);
 }
}
on('matrixCompact','click',()=>{const v=matrix.classList.toggle('compact');$('matrixCompact').setAttribute('aria-pressed',String(v));$('matrixCompact').textContent=v?'Ampliar símbolos':'Ver mapa completo'});
function selectKin(n,context=""){
 const info=kinInfo(n),res=$("kinResult"),wave=$("waveGrid");selectedKin=n;res.replaceChildren();wave.replaceChildren();
 if(!info){res.append(node("h3","","Día 0.0"),node("p","muted","En la convención Dreamspell el 29 de febrero no recibe Kin. Explora el día anterior o el siguiente."));$("waveName").textContent="Sin onda asignada para 0.0.";return}
 res.append(node("div","kin-n",`KIN ${n} · ${context||"EXPLORACIÓN"}`),node("h3","",info.name),toneGlyph(info.tone),node("p","muted",`Sello ${info.seal} · ${info.quality} · Tono ${info.tone} · ${info.stage}`),node("p","",info.prompt),node("p","gold",info.tonePrompt));
 const col=Math.floor((n-1)/20)+1, attributes=[`Armónico ${Math.ceil(n/4)} · Columna ${col} · Fila ${info.seal}`];
 if(GAP[n]===3)attributes.push('Portal de Activación Galáctica');if(col===7)attributes.push('Columna Mística');if(n===130||n===131)attributes.push('Centro del Tzolk’in');
 res.append(node('p','matrix-context',attributes.join(' · ')));
 const saveSymbol=node("button","button ghost small","Reflexionar y guardar");saveSymbol.addEventListener("click",()=>{if(!formEntry())return;$("entryCategory").value="simbolo";$("entryTitle").value=`Kin ${n} · ${info.name}`;$("entryText").value=`${info.prompt}\n${info.tonePrompt}\n\n`});res.append(saveSymbol);
 for(let i=0;i<13;i++){const k=info.waveStart+i,b=node("button",k===n?"active":"");b.append(node("span","",String(i+1)),node("b","",String(k)));b.setAttribute("aria-label",`Día ${i+1}, Kin ${k}`);b.addEventListener("click",()=>selectKin(k,"Selección de la onda"));wave.append(b)}$("waveName").textContent=`Onda ${info.wave} · ${kinInfo(info.waveStart).name} · ${info.waveStart}–${info.waveStart+12}`;
 $$("[data-kin]").forEach(b=>{b.classList.toggle("selected",+b.dataset.kin===n);b.classList.toggle("today",+b.dataset.kin===kinNumber(localISO()));b.setAttribute("aria-pressed",String(+b.dataset.kin===n))});
}
$("kinDate").value=localISO();selectKin(selectedKin,"HOY");
let lastCycleDate=localISO();
function refreshDailyCycle(){const now=localISO();if(now===lastCycleDate)return;const wasToday=$('kinDate').value===lastCycleDate&&selectedKin===kinNumber(lastCycleDate);lastCycleDate=now;if(wasToday){$('kinDate').value=now;selectKin(kinNumber(now),'HOY')}else $$('[data-kin]').forEach(b=>b.classList.toggle('today',+b.dataset.kin===kinNumber(now)));galaxy?.refresh()}
setInterval(refreshDailyCycle,60000);window.addEventListener('focus',refreshDailyCycle);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDailyCycle()});
on("kinDate","change",()=>{const n=kinNumber($("kinDate").value);if(n===null){toast("Elige una fecha válida.");return}selectKin(n,$("kinDate").value.split("-").reverse().join("/"))});
on("kinToday","click",()=>{$("kinDate").value=localISO();selectKin(kinNumber(localISO()),"HOY")});
on("birthKin","click",()=>{const birth=galaxy?.profile()||"";$("kinDate").value=birth;selectKin(107,"KIN 107");$("kinResult").scrollIntoView({block:"nearest",behavior:state.quiet||prefersReduced.matches?"instant":"smooth"})});
function renderSymbols(tones=false){const lib=$("symbolLibrary");lib.replaceChildren();(tones?TONES:SEALS).forEach((a,i)=>{const article=node("article");article.append(node("p","symbol-num",(tones?"TONO ":"SELLO ")+(i+1)),...(tones?[toneGlyph(i+1)]:[]),node("h3","",tones?a[0]:a[0]+" "+a[1]),node("p","gold",a[2]),node("p","",a[3]));lib.append(article)});$("showSeals").classList.toggle("active",!tones);$("showTones").classList.toggle("active",tones)}
on("showSeals","click",()=>renderSymbols(false));on("showTones","click",()=>renderSymbols(true));renderSymbols();
const galaxy=mountGalaxy($("galaxyRoot"),{volatileProfile:true,onProfileChange:birthday=>{updateDailyProfile(birthday);if(vaultSession)vault?.notifyChange()},getEntries:()=>state.entries,onReflect:(title,text)=>{if(!formEntry())return;$("entryCategory").value="simbolo";$("entryTitle").value=title;$("entryText").value=text;},onExplore:n=>{selectKin(n,"MAPA GALÁCTICO");$("kinResult").scrollIntoView({block:"nearest",behavior:state.quiet||prefersReduced.matches?"instant":"smooth"})}});
// Custodia
on("saveAnchor","click",()=>{if(persist({...state,anchor:$("anchorText").value.trim()})){updateCounters();toast("Ancla guardada.")}});
function downloadBackup(data,encrypted=false){download(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),`Frecuencia107-${localISO()}${encrypted?"-cifrada":""}.json`)}
async function completeBackup(){if(!vaultSession){const files=await backupMedia(legacyState.entries);return backup(legacyState.entries,legacyState.anchor,files,legacyBirth)}const files=await backupMedia(state.entries);return backup(state.entries,state.anchor,files,galaxy?.profile())}
function setVaultAccess(open){
 if(!open){musicControl?.lockPersonal();libraryControl?.lock();}
 vaultSession=open;enteredNow=open;document.body.classList.toggle("locked-entry",!open);$("custodiaTitle").textContent=open?"Lo tuyo sigue siendo tuyo.":"Abre tu universo.";if(!open)showView();setVaultMedia(open);state={entries:[],anchor:'',quiet:state.quiet};
 if(!open){resetReflection();['creativeTitle','creativeText','entryTitle','entryText','entryTags','atlasSearch','backupPass','importPass','anchorText'].forEach(id=>{$(id).value=''});$('entryFiles').value='';$('importFile').value='';$('importName').textContent='No hay archivo seleccionado.';importFile=null;
 if($('entryDialog').open)$('entryDialog').close();cleanupMediaPreviews();editing=null;staged=[];$('entryMediaList').replaceChildren();stopSpeech();clearMusic();}

 galaxy?.setProfile('');updateDailyProfile('');renderAtlas();updateCounters();$('vaultBanner').textContent=open?'Bóveda abierta · tus recuerdos se sincronizan cifrados con Drive.':'Entra con tu frase para abrir tu espacio.';
 $('vaultBanner').classList.toggle('open',open);$('personalTools').hidden=!open;
}
async function loadVaultSnapshot(raw){const data=validateBackup(raw);clearVaultMedia();await importMedia(data.files||[],data.entries);state={...state,entries:data.entries,anchor:data.anchor};galaxy?.setProfile(data.profileBirth||'');updateDailyProfile(galaxy?.profile()||'');$('anchorText').value=state.anchor;renderAtlas();updateCounters();galaxy?.refresh();if(enteredNow){enteredNow=false;go('umbral');showView();}libraryControl?.unlock();void musicControl?.refreshPersonal()}
vault=mountVault($('vaultRoot'),{endpoint:VAULT_ENDPOINT,allowEndpointInput:VAULT_ENDPOINT_EDITABLE,exportSnapshot:completeBackup,loadSnapshot:loadVaultSnapshot,onUnlock:()=>setVaultAccess(true),onLock:()=>setVaultAccess(false),onOfflineRead:(root,phrase,isOpen)=>appendOfflineLibrary(root,phrase,{isOpen})});
libraryControl=mountLibrary($('libraryRoot'),{getSession:()=>vault.librarySession(),notify:toast});
$('legacyNotice').hidden=!(legacyState.entries.length||legacyState.anchor||legacyBirth);
$('personalTools').hidden=true;
on("exportPlain","click",async()=>{if(!requirePersonal())return;if(!confirm("Esta copia JSON incluye tus textos y archivos sin cifrar. ¿Descargarla?"))return;const btn=$("exportPlain");btn.disabled=true;try{downloadBackup(await completeBackup());toast("Copia JSON preparada, incluidos los adjuntos.")}catch(e){toast(e.message)}finally{btn.disabled=false}});
on("exportEncrypted","click",async()=>{if(!requirePersonal())return;const btn=$("exportEncrypted");btn.disabled=true;try{const out=await encryptBackup(await completeBackup(),$("backupPass").value);downloadBackup(out,true);$("backupPass").value="";toast("Copia cifrada preparada, incluidos los adjuntos.")}catch(e){toast(e.message)}finally{btn.disabled=false}});
let importFile=null;
on("importFile","change",e=>{importFile=e.target.files[0]||null;$("importName").textContent=importFile?.name||"No hay archivo seleccionado."});
on("importBtn","click",async()=>{
 if(!requirePersonal())return;
 if(!importFile){toast("Selecciona una copia JSON.");return}
 if(importFile.size>75000000){toast("Archivo demasiado grande para importar de forma segura en este navegador.");return}
 const btn=$("importBtn");btn.disabled=true;
 try{
  const raw=JSON.parse(await importFile.text());const data=raw.format==="frecuencia107-encrypted"?await decryptBackup(raw,$("importPass").value):validateBackup(raw);
  const old=new Map(state.entries.map(e=>[e.id,e])),incoming=data.entries.filter(e=>!old.has(e.id)||e.updated>old.get(e.id).updated);
  const merged=mergeEntries(state.entries,incoming);const bytes=merged.reduce((n,e)=>n+(e.attachments||[]).reduce((v,a)=>v+a.size,0),0);
  if(bytes>MAX_ATLAS_MEDIA_BYTES)throw Error("La combinación excedería 30 MiB de archivos. Exporta o retira algunos antes de importar.");
  const kept=new Set(incoming.map(e=>e.id));await importMedia((data.files||[]).filter(f=>kept.has(f.entryId)),incoming);
  if(persist({...state,entries:merged,anchor:state.anchor||data.anchor})){
    for(const entry of incoming){const removed=(old.get(entry.id)?.attachments||[]).filter(a=>!(entry.attachments||[]).some(b=>b.id===a.id)).map(a=>a.id);removeMedia(entry.id,removed).catch(console.warn)}
    $("importPass").value="";$("anchorText").value=state.anchor;galaxy?.restoreProfile(data.profileBirth);updateCounters();renderAtlas();toast(`Atlas combinado: ${merged.length} estrellas.`);importFile=null;$("importFile").value="";$("importName").textContent="No hay archivo seleccionado.";
  }
 }catch(e){toast(e instanceof SyntaxError?"JSON inválido.":e.message)}finally{btn.disabled=false}
});
mountCosmos($("cosmosGallery"),{onReflect:(title,text)=>{if(!formEntry())return;$("entryTitle").value=title;$("entryCategory").value="simbolo";$("entryText").value=text;}});
plasmaControl=mountPlasmas($("plasmaRoot"),{getBirth:()=>galaxy?.profile()||(vaultSession?legacyBirth:''),onReflect:(title,text)=>{if(!formEntry())return;$( "entryTitle").value=title;$("entryCategory").value="simbolo";$("entryText").value=text}});
bowlControl=mountBowls($("bowlRoot"),{onPlay:()=>{stopSound();$("musicPlayer").pause()}});
const plasmaNav=()=>revealSection('plasmaRoot','sincronario');
on('explorePlasma','click',plasmaNav);
const refreshPlasma=()=>plasmaControl?.refresh();window.addEventListener('focus',refreshPlasma);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPlasma()});setInterval(refreshPlasma,60000);
musicControl=mountBackgroundMusic({toggle:$("backgroundMusicToggle"),play:$("backgroundMusicPlay"),slider:$("backgroundMusicVolume"),player:$("backgroundMusicPlayer"),status:$("backgroundMusicStatus"),chooser:$("backgroundMusicChoice"),fileInput:$("backgroundMusicFile"),personalLabel:$("backgroundMusicChoiceLabel"),trackLabel:$("backgroundMusicTitle"),remember:$("backgroundMusicRemember"),forget:$("backgroundMusicForget"),listPersonal:()=>vault.listPersonalAudio(),readPersonal:track=>vault.readPersonalAudio(track),isUnlocked:()=>vault?.isUnlocked()===true,onNeedSource:()=>revealSection('backgroundMusic','frecuencia')});
updateMotion();updateCounters();renderStep();renderAtlas();showView();
if(hadStorageError)toast("No se pudo leer el almacenamiento anterior. Se conserva intacto; recupera una copia cuando puedas.");
if("serviceWorker" in navigator&&location.protocol!=="file:"){
 navigator.serviceWorker.register("./sw.js").then(()=>navigator.serviceWorker.ready).then(()=>{$("offlineStatus").textContent="Recursos preparados para acceso local cuando el navegador lo permita."}).catch(()=>{$("offlineStatus").textContent="La caché offline no está disponible en este navegador; conserva una copia."});
}else $("offlineStatus").textContent="El modo de instalación offline necesita HTTPS o localhost.";
const hero=document.querySelector('.hero');
if(hero&&matchMedia('(hover:hover) and (pointer:fine)').matches){
 hero.addEventListener('pointermove',ev=>{if(state.quiet||prefersReduced.matches)return;const r=hero.getBoundingClientRect();hero.style.setProperty('--mx',((ev.clientX-r.left)/r.width-.5)*8+'px');hero.style.setProperty('--my',((ev.clientY-r.top)/r.height-.5)*8+'px')});
 hero.addEventListener('pointerleave',()=>{hero.style.setProperty('--mx','0px');hero.style.setProperty('--my','0px')});
}
