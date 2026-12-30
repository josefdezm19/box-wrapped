// Conecta la app con Firebase: acceso con Google y entrenos en Firestore.
import {initializeApp} from 'firebase/app';
import {getAuth,GoogleAuthProvider,signInWithPopup,reauthenticateWithPopup,onAuthStateChanged,signOut,deleteUser} from 'firebase/auth';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,collection,doc,setDoc,deleteDoc,onSnapshot,getDocsFromServer,writeBatch,terminate,clearIndexedDbPersistence} from 'firebase/firestore';

const $=i=>document.getElementById(i),cfg=window.FIREBASE_CONFIG||{};
let listo;const sesion=new Promise(r=>listo=r);
const aviso=t=>{$('lerr').textContent=t;$('lerr').hidden=!t};

/* guardar: compartir en el móvil, descargar en el ordenador */
const descargas={save:async({filename,data})=>{
  const b=data instanceof Blob?data:new Blob([data],{type:'text/csv'}),f=new File([b],filename,{type:b.type});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')throw{code:'declined'}}}
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}};

/* la app pide aquí sus datos; no recibe nada hasta que hay sesión */
window.claude={use:async n=>n==='downloads'?descargas:(await sesion)[n]||null};

if(!cfg.apiKey){aviso('La web todavía no está conectada. Vuelve en un rato.');$('login').hidden=false}
else{
  const app=initializeApp(cfg),auth=getAuth(app);auth.languageCode='es';
  let fs;try{fs=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}catch{fs=initializeFirestore(app,{})}
  const google=()=>{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});return p};
  const lista=u=>collection(fs,'users',u.uid,'entrenos');
  /* sin cobertura Firestore guarda en el móvil y envía después: no dejamos la pantalla esperando */
  const cola=p=>navigator.onLine?Promise.race([p,new Promise(r=>setTimeout(r,6000))]):(p.catch(()=>{}),Promise.resolve());
  const errores=e=>{throw{code:e?.code==='permission-denied'?'invalid_argument':e?.code==='resource-exhausted'?'quota_exceeded':'unavailable'}};
  const datos=u=>({collection:()=>{const c=lista(u);return{
    doc:id=>{const r=id?doc(c,id):doc(c);return{id:r.id,set:d=>cola(setDoc(r,d)).catch(errores),delete:()=>cola(deleteDoc(r)).catch(errores)}},
    onSnapshot:(ok,ko)=>onSnapshot(c,{includeMetadataChanges:true},s=>ok({docs:s.docs,metadata:{fromCache:s.metadata.fromCache&&navigator.onLine,hasPendingWrites:s.metadata.hasPendingWrites}}),ko)}}});

  onAuthStateChanged(auth,u=>{$('login').hidden=!!u;document.body.classList.toggle('fuera',!u);$('entrar').disabled=!$('ok').checked;
    if(u){$('quien').textContent=u.email||u.displayName||'';listo({db:datos(u),user:{id:async()=>u.uid}})}});

  $('ok').onchange=()=>{$('entrar').disabled=!$('ok').checked;aviso('')};
  $('entrar').onclick=async()=>{aviso('');$('entrar').disabled=true;
    try{await signInWithPopup(auth,google())}
    catch(e){const c=e?.code||'';aviso(/popup-closed|cancelled-popup/.test(c)?'':c==='auth/popup-blocked'?'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes e inténtalo otra vez.':c==='auth/network-request-failed'?'No hay conexión. Inténtalo cuando la recuperes.':'No se ha podido entrar con Google. Inténtalo de nuevo.')}
    $('entrar').disabled=!$('ok').checked};

  const cerrar=async()=>{await signOut(auth);try{await terminate(fs);await clearIndexedDbPersistence(fs)}catch{}location.replace(location.pathname)};
  $('salir').onclick=cerrar;
  $('borrar').onclick=()=>{$('seguro').hidden=false;$('borrarno').focus()};$('borrarno').onclick=()=>$('seguro').hidden=true;
  $('borrarsi').onclick=async()=>{const u=auth.currentUser,b=$('borrarsi');if(!u)return;b.disabled=true;$('borrarmsg').textContent='Confirma tu cuenta de Google…';
    try{await reauthenticateWithPopup(u,google());$('borrarmsg').textContent='Borrando…';
      const q=await getDocsFromServer(lista(u));for(let i=0;i<q.docs.length;i+=400){const w=writeBatch(fs);q.docs.slice(i,i+400).forEach(d=>w.delete(d.ref));await w.commit()}
      await deleteUser(u);await cerrar()}
    catch(e){b.disabled=false;$('borrarmsg').textContent=/popup-closed|cancelled/.test(e?.code||'')?'No se ha borrado nada.':'No se ha podido completar. Comprueba la conexión e inténtalo de nuevo.'}};
}
/* Google no permite entrar desde los navegadores internos de otras apps */
if(/Instagram|FBAN|FBAV|TikTok|musical_ly|Line\//i.test(navigator.userAgent))$('interno').hidden=false;
