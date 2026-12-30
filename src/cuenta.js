// Conecta la app con Firebase: cuentas (Google o correo) y entrenos en Firestore.
import {initializeApp} from 'firebase/app';
import {getAuth,GoogleAuthProvider,EmailAuthProvider,signInWithPopup,reauthenticateWithPopup,reauthenticateWithCredential,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendPasswordResetEmail,sendEmailVerification,onAuthStateChanged,signOut,deleteUser} from 'firebase/auth';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,collection,doc,setDoc,deleteField,onSnapshot,getDocsFromServer,writeBatch,terminate,clearIndexedDbPersistence} from 'firebase/firestore';

const $=i=>document.getElementById(i),cfg=window.FIREBASE_CONFIG||{};
let listo;const sesion=new Promise(r=>listo=r);
const aviso=(t,ok)=>{$('lerr').textContent=t;$('lerr').hidden=!t;$('lerr').classList.toggle('ok',!!ok)};

/* guardar: compartir en el móvil, descargar en el ordenador */
const descargas={save:async({filename,data})=>{
  const b=data instanceof Blob?data:new Blob([data],{type:'text/csv'}),f=new File([b],filename,{type:b.type});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')throw{code:'declined'}}}
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}};

/* la app pide aquí sus datos; no recibe nada hasta que hay sesión */
window.claude={use:async n=>n==='downloads'?descargas:(await sesion)[n]||null};

/* pantalla de inicio: siempre se ve al abrir el enlace */
const vista=v=>{for(const x of['inicio','dentro','acceso'])$('v-'+x).hidden=x!==v;$('login').classList.toggle('acceso',v==='acceso');$('atras').hidden=v!=='acceso';if(v!=='acceso')$('ltit').textContent='Habitlete';aviso('');$('login').scrollTop=0};
const abrir=()=>{$('login').hidden=true;document.body.classList.remove('fuera')};
if(!cfg.apiKey){$('lsub').textContent='La web todavía no está conectada. Vuelve en un rato.'}
else{
  const app=initializeApp(cfg),auth=getAuth(app);auth.languageCode='es';
  let fs;try{fs=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}catch{fs=initializeFirestore(app,{})}
  const google=()=>{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});return p};

  /* Un documento por año: users/{uid}/anios/{2026} = {e:{id:"entreno en JSON"}}.
     Abrir la app cuesta una lectura por año, no una por entreno, y así cunde el plan gratuito. */
  const lista=u=>collection(fs,'users',u.uid,'anios');
  /* sin cobertura Firestore guarda en el móvil y envía después: no dejamos la pantalla esperando */
  const cola=p=>navigator.onLine?Promise.race([p,new Promise(r=>setTimeout(r,6000))]):(p.catch(()=>{}),Promise.resolve());
  const errores=e=>{throw{code:e?.code==='permission-denied'?'invalid_argument':e?.code==='resource-exhausted'?'quota_exceeded':'unavailable'}};
  const datos=u=>{const donde=new Map();return{collection:()=>{const c=lista(u);return{
    doc:id=>{id=id||doc(c).id;return{id,
      set:d=>{const a=d.fecha.slice(0,4),antes=donde.get(id),w=writeBatch(fs);
        if(antes&&antes!==a)w.set(doc(c,antes),{e:{[id]:deleteField()}},{merge:true});
        w.set(doc(c,a),{e:{[id]:JSON.stringify(d)}},{merge:true});donde.set(id,a);return cola(w.commit()).catch(errores)},
      delete:()=>{const a=donde.get(id);if(!a)return Promise.resolve();donde.delete(id);return cola(setDoc(doc(c,a),{e:{[id]:deleteField()}},{merge:true})).catch(errores)}}},
    onSnapshot:(ok,ko)=>onSnapshot(c,{includeMetadataChanges:true},s=>{const docs=[];donde.clear();
      s.docs.forEach(a=>Object.entries(a.data().e||{}).forEach(([id,t])=>{let d;try{d=JSON.parse(t)}catch{return}donde.set(id,a.id);docs.push({id,data:()=>d})}));
      ok({docs,metadata:{fromCache:s.metadata.fromCache&&navigator.onLine,hasPendingWrites:s.metadata.hasPendingWrites}})},ko)}}}};

  const conClave=u=>u.providerData.some(p=>p.providerId==='password')&&!u.providerData.some(p=>p.providerId==='google.com');
  let entrando=false;
  onAuthStateChanged(auth,u=>{
    if(!u){if($('v-acceso').hidden)vista('inicio');return}
    $('quien').textContent=$('lquien').textContent=u.email||u.displayName||'';$('claveborrar').hidden=!conClave(u);$('verificar').hidden=u.emailVerified;
    listo({db:datos(u),user:{id:async()=>u.uid}});
    if(entrando)abrir();else{const n=(u.displayName||'').trim().split(/\s+/)[0];$('lsub').textContent=n?`Hola, ${n}. ¿Qué tal el entreno de hoy?`:'Hola de nuevo. ¿Qué tal el entreno de hoy?';vista('dentro')}});
  $('seguir').onclick=abrir;

  /* ---- entrar ---- */
  let modo='nueva';
  try{if(localStorage.getItem('acepta')){$('ok').checked=true;$('acepto').hidden=true}}catch{}
  const pinta=()=>{const n=modo==='nueva';$('ltit').textContent=n?'Crea tu cuenta':'Inicia sesión';$('enviar').textContent=n?'Crear cuenta':'Iniciar sesión';$('entrar').textContent=n?'Registrarme con Google':'Entrar con Google';$('cambia').textContent=n?'Ya tengo cuenta':'Crear una cuenta';$('olvido').hidden=n;$('clave').autocomplete=n?'new-password':'current-password';$('clave').placeholder=n?'Contraseña (8 caracteres o más)':'Contraseña'};
  const acepta=()=>{if(!$('ok').checked){aviso('Marca la casilla para continuar.');$('ok').focus();return false}try{localStorage.setItem('acepta','1')}catch{}return true};
  const fallo=e=>{const c=e?.code||'';return/popup-closed|cancelled-popup/.test(c)?'':({
    'auth/popup-blocked':'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes e inténtalo otra vez.',
    'auth/network-request-failed':'No hay conexión. Inténtalo cuando la recuperes.',
    'auth/email-already-in-use':'Ese correo ya tiene cuenta. Pulsa «Ya tengo cuenta» o entra con Google.',
    'auth/invalid-email':'Revisa el correo: no parece válido.',
    'auth/weak-password':'Usa una contraseña de 8 caracteres o más.',
    'auth/password-does-not-meet-requirements':'Usa una contraseña más larga o variada.',
    'auth/too-many-requests':'Demasiados intentos. Espera unos minutos.',
    'auth/user-disabled':'Esta cuenta está desactivada.'})[c]||(/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)?'El correo o la contraseña no coinciden. Si te registraste con Google, entra con ese botón.':'No se ha podido entrar. Inténtalo de nuevo.')};
  const ocupado=b=>['entrar','enviar','olvido'].forEach(i=>$(i).disabled=b);
  $('ok').onchange=()=>aviso('');
  $('entrar').onclick=async()=>{if(!acepta())return;aviso('');ocupado(true);entrando=true;try{await signInWithPopup(auth,google())}catch(e){entrando=false;aviso(fallo(e))}ocupado(false)};
  const acceso=m=>{modo=m;vista('acceso');pinta()};
  $('crear').onclick=()=>acceso('nueva');$('iniciar').onclick=()=>acceso('entrar');$('atras').onclick=()=>vista('inicio');
  $('cambia').onclick=()=>{modo=modo==='nueva'?'entrar':'nueva';aviso('');pinta()};
  $('concorreo').onsubmit=async e=>{e.preventDefault();const m=$('correo').value.trim(),k=$('clave').value;
    if(!m)return aviso('Escribe tu correo.');
    if(modo==='nueva'&&k.length<8)return aviso('Usa una contraseña de 8 caracteres o más.');
    if(!k)return aviso('Escribe tu contraseña.');
    if(!acepta())return;
    aviso('');ocupado(true);entrando=true;
    try{if(modo==='nueva'){const r=await createUserWithEmailAndPassword(auth,m,k);sendEmailVerification(r.user).catch(()=>{})}else await signInWithEmailAndPassword(auth,m,k);$('clave').value=''}
    catch(x){entrando=false;aviso(fallo(x))}
    ocupado(false)};
  const enviado='Si ese correo tiene cuenta, te llegará un enlace para cambiar la contraseña. Mira también en spam.';
  $('olvido').onclick=async()=>{const m=$('correo').value.trim();if(!m)return aviso('Escribe tu correo y vuelve a pulsar.');ocupado(true);
    try{await sendPasswordResetEmail(auth,m);aviso(enviado,true)}
    catch(e){if(/user-not-found/.test(e?.code))aviso(enviado,true);else aviso(fallo(e))}
    ocupado(false)};
  pinta();

  /* ---- cuenta ---- */
  $('reenviar').onclick=async()=>{const b=$('reenviar');b.disabled=true;try{await sendEmailVerification(auth.currentUser);b.textContent='Correo enviado'}catch{b.disabled=false;b.textContent='No se ha enviado. Reintentar'}};
  const cerrar=async()=>{await signOut(auth);try{await terminate(fs);await clearIndexedDbPersistence(fs)}catch{}location.replace(location.pathname)};
  $('salir').onclick=$('otra-cuenta').onclick=cerrar;
  $('borrar').onclick=()=>{$('seguro').hidden=false;$('borrarno').focus()};
  $('borrarno').onclick=()=>{$('seguro').hidden=true;$('claveb').value='';$('borrarmsg').textContent=''};
  $('borrarsi').onclick=async()=>{const u=auth.currentUser,b=$('borrarsi');if(!u)return;b.disabled=true;$('borrarmsg').textContent='Comprobando que eres tú…';
    try{if(conClave(u))await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,$('claveb').value));else await reauthenticateWithPopup(u,google());
      $('borrarmsg').textContent='Borrando…';const q=await getDocsFromServer(lista(u)),w=writeBatch(fs);q.docs.forEach(d=>w.delete(d.ref));await w.commit();await deleteUser(u);await cerrar()}
    catch(e){b.disabled=false;const c=e?.code||'';$('borrarmsg').textContent=/popup-closed|cancelled/.test(c)?'No se ha borrado nada.':/invalid-credential|wrong-password|missing-password/.test(c)?'La contraseña no es correcta. No se ha borrado nada.':'No se ha podido completar. Comprueba la conexión e inténtalo de nuevo.'}};
}
/* Google no permite entrar desde los navegadores internos de otras apps */
if(/Instagram|FBAN|FBAV|TikTok|musical_ly|Line\//i.test(navigator.userAgent))$('interno').hidden=false;
