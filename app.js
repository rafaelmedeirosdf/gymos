// app.js — GymOS v4
import { initializeApp }       from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, addDoc, getDocs, collection, query, where, updateDoc, increment, serverTimestamp, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { getStorage, ref as sRef, uploadBytesResumable, getDownloadURL } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';

// ── CONFIG ───────────────────────────────────────────────────
const app = initializeApp({
  apiKey:            "AIzaSyDrycyaWFGrnZ0fHzYjYcC8MDFpSsmrwqI",
  authDomain:        "gymos-app.firebaseapp.com",
  projectId:         "gymos-app",
  storageBucket:     "gymos-app.firebasestorage.app",
  messagingSenderId: "128500011082",
  appId:             "1:128500011082:web:eacf8270fd4e2435b0d6b3"
});
const auth    = getAuth(app);
const db      = getFirestore(app);
const storage = getStorage(app);

// ── STATE ────────────────────────────────────────────────────
const S = {
  user:null, ud:null,
  aps:[], checkinOk:false,
  ciTime:null, ciCoords:null, coCoords:null,
  tipoSel:null, treinoAtual:null,
  timerIv:null, timerS:0,
  mTipo:'A', mExs:{A:[],B:[],C:[]}, mIds:{A:null,B:null,C:null},
  apAtual:null, editExIdx:null, activeTab:'treino',
  wakeLock: null,   // Wake Lock para manter tela ativa durante treino
  timerStart: null, // momento de início do treino (Date.now())
};

// ── WAKE LOCK (tela sempre ativa durante treino) ──────────────
// Usa Wake Lock API + vídeo silencioso como fallback (iOS/navegadores antigos)
let _noSleepVideo = null;

function criarNoSleepVideo() {
  const v = document.createElement('video');
  v.setAttribute('playsinline', '');
  v.muted = true; v.loop = true;
  v.style.cssText = 'position:fixed;top:-1px;left:-1px;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1';
  // Vídeo MP4 mínimo em base64 (1 frame, 1x1 pixel)
  v.src = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28ybXA0MQAAAAhmcmVlAAAApW1kYXQAAAGzBgX///+b3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE1MiByMjg1NCBlOWE1OTAzIC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlsZWZ0IDIwMDMtMjAxNyAtIGh0dHA6Ly93d3cudmlkZW9sYW4ub3JnL3gyNjQuaHRtbCAtIG9wdGlvbnM6IGNhYmFjPTEgcmVmPTMgZGVibG9jaz0xOjA6MCBhbmFseXNlPTB4MzoweDExMyBtZT1oZXggc3VibWU9NyBwc3k9MSBwc3lfcmQ9MS4wMDowLjAwIG1peGVkX3JlZj0xIG1lX3JhbmdlPTE2IGNocm9tYV9tZT0xIHRyZWxsaXM9MSA4eDhkY3Q9MSBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0tMiB0aHJlYWRzPTMgbG9va2FoZWFkX3RocmVhZHM9MSBzbGljZWRfdGhyZWFkcz0wIG5yPTAgZGVjaW1hdGU9MSBpbnRlcmxhY2VkPTAgYmx1cmF5X2NvbXBhdD0wIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0zIGJfcHlyYW1pZD0yIGJfYWRhcHQ9MSBiX2JpYXM9MCBkaXJlY3Q9MSB3ZWlnaHRiPTEgb3Blbl9nb3A9MCB3ZWlnaHRwPTIga2V5aW50PTI1MCBrZXlpbnRfbWluPTI1IHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NDAgcmM9Y3JmIG1idHJlZT0xIGNyZj0yMy4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAAAmWWIhAAz//727L4FNf2f0JcRLMXaSnA+KqSAgHc0wAAAAwAAAwAAFgn0I7DkqgN3QAAAAwAAAwAAAwAAAwADAAAAAwAAAwAAAwAAAwAAAwAABAAAAwAAAwAAAwAAAwAKAAAAAwAAAwAAAwAAAwAAAwAABAAAAwAAAwAAAwAAAwAABQAAAAMAAAMAAAMAAA==';
  document.body.appendChild(v);
  return v;
}

async function ativarWakeLock() {
  // Método 1: Wake Lock API (Chrome/Edge Android — mais confiável)
  if ('wakeLock' in navigator) {
    try {
      if (S.wakeLock) { try { await S.wakeLock.release(); } catch(e) {} S.wakeLock = null; }
      S.wakeLock = await navigator.wakeLock.request('screen');
      // Reativa automaticamente se o sistema liberar (ex: chamada recebida)
      S.wakeLock.addEventListener('release', async () => {
        if (S.timerIv !== null && document.visibilityState === 'visible') {
          try { S.wakeLock = await navigator.wakeLock.request('screen'); } catch(e) {}
        }
      });
      return; // Wake Lock API funcionou, não precisa do vídeo
    } catch(e) {
      console.warn('Wake Lock API falhou, usando vídeo:', e.message);
    }
  }
  // Método 2: vídeo silencioso em loop (iOS Safari e navegadores sem Wake Lock API)
  if (!_noSleepVideo) _noSleepVideo = criarNoSleepVideo();
  _noSleepVideo.play().catch(() => {});
}

async function liberarWakeLock() {
  if (S.wakeLock) { try { await S.wakeLock.release(); } catch(e) {} S.wakeLock = null; }
  if (_noSleepVideo) { _noSleepVideo.pause(); }
}

// Quando a tela volta (após apagar ou trocar de aba)
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible') {
    // Atualiza timer imediatamente com tempo real decorrido
    if (S.timerStart !== null) {
      const elapsed = Math.floor((Date.now() - S.timerStart) / 1000);
      S.timerS = elapsed;
      const m = String(Math.floor(elapsed / 60)).padStart(2,'0');
      const s = String(elapsed % 60).padStart(2,'0');
      const el = $('ex-timer'); if (el) el.textContent = `${m}:${s}`;
      const dt = document.getElementById('desc-treino-timer'); if (dt) dt.textContent = `${m}:${s}`;
    }
    // Reativa wake lock se ainda estiver em treino
    if (S.timerIv !== null) await ativarWakeLock();
  }
});

// ── ÁUDIO (Speech Synthesis + sons) ─────────────────────────
// Fala um texto em português usando a voz do dispositivo
function falar(texto, rate = 1.0) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel(); // cancela fala anterior
  const utt = new SpeechSynthesisUtterance(texto);
  utt.lang  = 'pt-BR';
  utt.rate  = rate;
  utt.pitch = 1;
  utt.volume= 1;
  // Tenta usar voz em português se disponível
  const vozes = window.speechSynthesis.getVoices();
  const vozPT = vozes.find(v => v.lang.startsWith('pt')) || null;
  if (vozPT) utt.voice = vozPT;
  window.speechSynthesis.speak(utt);
}

// Beep simples usando Web Audio API
function beep(freq = 880, dur = 0.15, vol = 0.4) {
  try {
    const ctx  = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = freq;
    osc.type            = 'sine';
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + dur);
    setTimeout(() => ctx.close(), (dur + 0.1) * 1000);
  } catch(e) {}
}

// Beep duplo — sinaliza fim do descanso
function beepFim() {
  beep(880, 0.15, 0.5);
  setTimeout(() => beep(1100, 0.25, 0.6), 200);
}

// ── DOM ──────────────────────────────────────────────────────
const $  = id => document.getElementById(id);
const $$ = s  => document.querySelectorAll(s);
const SCRS = ['login','checkin','sel','exec','montar','ap','rel','musica','perfil'];
const FB = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect fill="#1b1f2c" width="64" height="64"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-size="28" fill="#c9ff00">🏋️</text></svg>')}`;

// ── HELPERS ──────────────────────────────────────────────────
function show(nm) {
  SCRS.forEach(n => { const el = $(`s-${n}`); if (el) el.classList.toggle('hidden', n !== nm); });
  $('bnav').classList.toggle('hidden', nm === 'login');
  $$('.ni').forEach(b => b.classList.toggle('active', b.dataset.tab === S.activeTab));
}

let toastT;
function toast(msg, type = 's') {
  const el = $('toast');
  el.textContent = msg;
  el.className = `on ${type}`;
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), 3200);
}

function showL() { $('loader').classList.remove('hidden'); }
function hideL() { $('loader').classList.add('hidden'); }

function fmtDate(ts) {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric' });
}
function fmtHora(d) { return d ? d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' }) : '—'; }
function fmtDur(ms) { const m = Math.round(ms / 60000), h = Math.floor(m / 60), mm = m % 60; return h > 0 ? `${h}h ${mm}min` : `${mm} min`; }
function fmtCoord(c) { return c ? `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)} (±${c.acc}m)` : '—'; }
function greet() { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }

function ytId(url) {
  if (!url) return null;
  // Suporta todos os formatos:
  // https://www.youtube.com/watch?v=ID
  // https://youtu.be/ID
  // https://www.youtube.com/embed/ID
  // https://www.youtube.com/shorts/ID   ← Shorts
  // https://youtube.com/shorts/ID
  const m = url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([^&?\/\s]{11})/);
  return m ? m[1] : null;
}

function fotoAp(ap) {
  if (ap.url_foto) return ap.url_foto;
  if (ap.video_url) { const v = ytId(ap.video_url); if (v) return `https://img.youtube.com/vi/${v}/hqdefault.jpg`; }
  return FB;
}

// Retorna o número do aparelho de forma segura (inclusive "0" é válido se digitado)
function numAp(n) {
  if (n === undefined || n === null || n === '') return '?';
  const s = String(n).trim();
  return s === '' ? '?' : s;
}

// ── UPLOAD ───────────────────────────────────────────────────
function doUpload(file, uid, barId, pctId, progId) {
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error('Nenhum arquivo.')); return; }
    if (!file.type.startsWith('image/')) { reject(new Error('Selecione uma imagem.')); return; }
    if (file.size > 5 * 1024 * 1024) { reject(new Error('Imagem muito grande (máx 5MB).')); return; }
    const ext  = file.name.split('.').pop() || 'jpg';
    const path = `aparelhos/${uid}/${Date.now()}.${ext}`;
    const ref  = sRef(storage, path);
    const task = uploadBytesResumable(ref, file);
    const prog = $(progId), bar = $(barId), pct = $(pctId);
    if (prog) prog.classList.remove('hidden');
    task.on('state_changed',
      s => { const p = Math.round(s.bytesTransferred / s.totalBytes * 100); if (bar) bar.style.width = p + '%'; if (pct) pct.textContent = p + '%'; },
      err => { console.error('Upload erro:', err.code, err.message); reject(err); },
      async () => { try { resolve(await getDownloadURL(task.snapshot.ref)); } catch(e) { reject(e); } }
    );
  });
}

// Pré-carregar as vozes do dispositivo (pode demorar no primeiro acesso)
if (window.speechSynthesis) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    window.speechSynthesis.getVoices(); // força carregamento
  });
}

// ── AUTH ─────────────────────────────────────────────────────
$('btn-login').addEventListener('click', async () => {
  try { showL(); await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch(e) { hideL(); toast('Erro login: ' + e.message, 'e'); }
});

// ── PERFIL FÍSICO ────────────────────────────────────────────
$('btn-salvar-perfil').addEventListener('click', () => {
  const peso  = parseFloat($('inp-peso').value);
  const sexo  = $('inp-sexo').value;
  const idade = parseInt($('inp-idade').value);
  if (!peso || peso < 30) { toast('Digite um peso válido.', 'e'); return; }
  localStorage.setItem(PERFIL_KEY, JSON.stringify({ peso, sexo, idade }));
  toast('✅ Dados salvos! Calorias serão calculadas nos próximos treinos.');
});

function carregarPerfil() {
  const p = getPerfil();
  if (p.peso)  { const el = $('inp-peso');  if (el) el.value = p.peso; }
  if (p.sexo)  { const el = $('inp-sexo');  if (el) el.value = p.sexo; }
  if (p.idade) { const el = $('inp-idade'); if (el) el.value = p.idade; }
}

$('btn-logout').addEventListener('click', async () => {
  try {
    localStorage.removeItem('gymos_last_tab');
    sessionStorage.removeItem('gymos_checkin');
    await signOut(auth);
  } catch(e) { console.error(e); }
});

onAuthStateChanged(auth, async user => {
  if (user) {
    S.user = user; showL();
    try { await initApp(); } catch(e) { console.error(e); toast('Erro: ' + e.message, 'e'); hideL(); }
  } else {
    S.user = null; S.ud = null; show('login'); hideL();
  }
});

// ── INIT ─────────────────────────────────────────────────────
async function initApp() {
  const uid   = S.user.uid;
  const name  = (S.user.displayName || 'Atleta').split(' ')[0];
  const photo = S.user.photoURL || '';

  ['uav','pav'].forEach(id => { const el = $(id); if (el) { el.src = photo; el.onerror = () => el.style.display = 'none'; } });
  $('unm').textContent = name;
  $('ci-name').textContent = name;
  $('ci-time').textContent = greet();
  $('pnm').textContent = S.user.displayName || 'Atleta';
  $('pem').textContent = S.user.email || '';

  const uRef = doc(db, 'usuarios', uid);
  const snap = await getDoc(uRef);
  if (!snap.exists()) {
    await setDoc(uRef, { usuario_id: uid, contador_treinos: 0 });
    S.ud = { usuario_id: uid, contador_treinos: 0 };
  } else {
    S.ud = snap.data();
  }

  atualizaStats();
  await carregaAps();
  carregaDescTreinos();

  try {
    const hs = await getDocs(query(collection(db, 'historico_treinos'), where('usuario_id', '==', uid)));
    if (!hs.empty) {
      const sorted = hs.docs.sort((a, b) => (b.data().data?.toMillis?.() ?? 0) - (a.data().data?.toMillis?.() ?? 0));
      $('st-ult').textContent = fmtDate(sorted[0].data().data);
    }
  } catch(_) {}

  const ct = S.ud.contador_treinos ?? 0;
  if (ct >= 30) { showModal30(); hideL(); return; }

  // Restaura check-in salvo (persiste entre troca de abas/refresh)
  const savedCI = sessionStorage.getItem('gymos_checkin');
  if (savedCI) {
    try {
      const ci = JSON.parse(savedCI);
      S.checkinOk = true;
      S.ciTime    = new Date(ci.time);
      S.ciCoords  = ci.coords;
      $('ci-ico').textContent = '✅';
      $('ci-ring').style.borderColor = 'rgba(0,229,201,.4)';
      $('ci-tit').textContent = 'Check-in realizado!';
      $('ci-sub').textContent = `Entrada: ${fmtHora(S.ciTime)} · ±${S.ciCoords.acc}m`;
      $('btn-refazer').style.display = 'flex';
      $('btn-checkin').style.display = 'none';
    } catch(_) { sessionStorage.removeItem('gymos_checkin'); }
  }

  // Restaura última aba visitada
  await restoreLastTab();
  hideL();
}

async function restoreLastTab() {
  const lastTab = localStorage.getItem('gymos_last_tab') || 'treino';
  S.activeTab = lastTab;
  $$('.ni').forEach(b => b.classList.toggle('active', b.dataset.tab === lastTab));

  if (lastTab === 'treino') {
    // Verifica se havia treino em andamento
    const treinoSalvo = sessionStorage.getItem(TREINO_KEY);
    if (treinoSalvo && S.checkinOk) {
      const restaurado = await restaurarEstadoTreino();
      if (restaurado) return;
    }
    show(S.checkinOk ? 'sel' : 'checkin');
  } else if (lastTab === 'montar') {
    // Mesmo em outra aba, verifica se há treino ativo para restaurar
    const treinoSalvo2 = sessionStorage.getItem(TREINO_KEY);
    if (treinoSalvo2 && S.checkinOk) {
      const restaurado2 = await restaurarEstadoTreino();
      if (restaurado2) return;
    }
    show('montar'); await carregaMontar();
  } else if (lastTab === 'aparelhos') {
    show('ap'); await carregaAps();
  } else if (lastTab === 'relatorio') {
    show('rel'); await carregaRel();
  } else if (lastTab === 'musica') {
    show('musica'); initDeezer();
  } else if (lastTab === 'perfil') {
    show('perfil');
  } else {
    show(S.checkinOk ? 'sel' : 'checkin');
  }
}

function atualizaStats() {
  const ct  = S.ud?.contador_treinos ?? 0;
  const pct = Math.min((ct / 30) * 100, 100);
  $('st-ct').textContent  = ct;
  $('p-tot').textContent  = ct;
  $('st-pf').style.width  = pct + '%';
  $('st-pl').textContent  = `${ct} / 30`;
}

// ── MODAL 30 ─────────────────────────────────────────────────
function showModal30() {
  $('m30').classList.remove('hidden');
  SCRS.forEach(n => { const el = $(`s-${n}`); if (el) el.classList.add('hidden'); });
  $('bnav').classList.add('hidden');
}

$('btn-zerar').addEventListener('click', async () => {
  showL();
  try {
    await updateDoc(doc(db, 'usuarios', S.user.uid), { contador_treinos: 0 });
    S.ud.contador_treinos = 0;
    atualizaStats();
    $('m30').classList.add('hidden');
    toast('Contador zerado! 💪');
    S.activeTab = 'treino';
    show('checkin');
  } catch(e) { toast('Erro: ' + e.message, 'e'); }
  hideL();
});

// ── CHECK-IN ─────────────────────────────────────────────────
function doCheckin() {
  if (!navigator.geolocation) { toast('GPS indisponível.', 'e'); return; }
  const btn = $('btn-checkin');
  btn.disabled = true;
  btn.textContent = '📡 Localizando...';

  navigator.geolocation.getCurrentPosition(
    pos => {
      S.checkinOk  = true;
      S.ciTime     = new Date();
      S.ciCoords   = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy) };
      // Persiste no sessionStorage para sobreviver a troca de abas
      sessionStorage.setItem('gymos_checkin', JSON.stringify({ time: S.ciTime.toISOString(), coords: S.ciCoords }));
      btn.disabled = false;
      btn.textContent = '📍 Fazer Check-in';
      $('ci-ico').textContent   = '✅';
      $('ci-ring').style.borderColor = 'rgba(0,229,201,.4)';
      $('ci-tit').textContent   = 'Check-in realizado!';
      $('ci-sub').textContent   = `Entrada: ${fmtHora(S.ciTime)} · ±${S.ciCoords.acc}m`;
      $('btn-refazer').style.display = 'flex';
      btn.style.display = 'none';
      toast(`✅ Check-in OK! ±${S.ciCoords.acc}m`);
      setTimeout(() => { S.activeTab = 'treino'; show('sel'); }, 1000);
    },
    err => {
      btn.disabled = false;
      btn.textContent = '📍 Fazer Check-in';
      const msgs = { 1:'Permissão negada. Ative o GPS.', 2:'GPS indisponível.', 3:'Tempo esgotado.' };
      toast(msgs[err.code] || 'Erro de GPS.', 'e');
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
  );
}

$('btn-checkin').addEventListener('click', doCheckin);

$('btn-refazer').addEventListener('click', () => {
  S.checkinOk = false; S.ciTime = null; S.ciCoords = null;
  $('ci-ico').textContent = '📍';
  $('ci-ring').style.borderColor = '';
  $('ci-tit').textContent = 'Pronto para treinar?';
  $('ci-sub').textContent = 'Confirme sua localização para fazer o check-in.';
  $('btn-refazer').style.display = 'none';
  $('btn-checkin').style.display = 'flex';
  doCheckin();
});

$('btn-ir-ci').addEventListener('click', () => { S.checkinOk = false; S.activeTab = 'treino'; show('checkin'); });

// ── CHECK-OUT ────────────────────────────────────────────────
function abreCheckout() {
  $('co-h-ent').textContent = fmtHora(S.ciTime);
  $('co-l-ent').textContent = fmtCoord(S.ciCoords);
  $('co-h-sai').textContent = '📡 Obtendo GPS...';
  $('co-l-sai').textContent = 'Aguarde...';
  $('co-dur').textContent   = '—';
  $('btn-conf-co').disabled = true;
  $('m-checkout').classList.remove('hidden');

  navigator.geolocation?.getCurrentPosition(
    pos => {
      const saida = new Date();
      S.coCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy) };
      $('co-h-sai').textContent = fmtHora(saida);
      $('co-l-sai').textContent = fmtCoord(S.coCoords);
      $('co-dur').textContent   = S.ciTime ? fmtDur(saida - S.ciTime) : '—';
      $('btn-conf-co').disabled = false;
    },
    () => {
      const saida = new Date();
      $('co-h-sai').textContent = fmtHora(saida);
      $('co-l-sai').textContent = 'GPS indisponível';
      if (S.ciTime) $('co-dur').textContent = fmtDur(saida - S.ciTime);
      $('btn-conf-co').disabled = false;
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}

['btn-co-sel','btn-co-exec'].forEach(id => { const el = $(id); if (el) el.addEventListener('click', abreCheckout); });
$('btn-cancel-co').addEventListener('click', () => $('m-checkout').classList.add('hidden'));

$('btn-conf-co').addEventListener('click', async () => {
  showL();
  try {
    const saida = new Date(), uid = S.user.uid;
    await addDoc(collection(db, 'historico_treinos'), {
      usuario_id: uid, data: serverTimestamp(), tipo_treino: '🚪 Check-out',
      cardio: { aparelho: '', minutos: 0 }, forca: [],
      checkin:  { horario: S.ciTime?.toISOString() ?? null, lat: S.ciCoords?.lat ?? null, lng: S.ciCoords?.lng ?? null, precisao: S.ciCoords?.acc ?? null },
      checkout: { horario: saida.toISOString(), lat: S.coCoords?.lat ?? null, lng: S.coCoords?.lng ?? null, precisao: S.coCoords?.acc ?? null },
      duracao_minutos: S.ciTime ? Math.round((saida - S.ciTime) / 60000) : null
    });
    $('m-checkout').classList.add('hidden');
    S.checkinOk = false; S.ciTime = null; S.ciCoords = null; S.coCoords = null;
    sessionStorage.removeItem('gymos_checkin');
    toast('🏁 Checkout registrado! Bom descanso! 💪');
    setTimeout(() => { S.activeTab = 'treino'; show('checkin'); }, 1200);
  } catch(e) { toast('Erro checkout: ' + e.message, 'e'); }
  hideL();
});

// ── SELEÇÃO ──────────────────────────────────────────────────
async function carregaDescTreinos() {
  try {
    const snap = await getDocs(query(collection(db, 'treinos_base'), where('usuario_id', '==', S.user.uid)));
    ['A','B','C'].forEach(t => {
      const el = $(`td-${t}`); if (!el) return;
      const d  = snap.docs.find(d => d.data().nome === `Treino ${t}`);
      const exs = d ? d.data().exercicios || [] : [];
      // Conta só exercícios reais (com nome)
      const count = exs.filter(e => e.nome).length;
      el.textContent = count ? `${count} exercício${count > 1 ? 's' : ''}` : 'Sem exercícios — monte na aba Montar';
    });
  } catch(e) { console.error(e); }
}

$$('.tc').forEach(card => {
  card.addEventListener('click',   () => selTreino(card.dataset.tipo));
  card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') selTreino(card.dataset.tipo); });
});

async function selTreino(tipo) {
  S.tipoSel = tipo; showL();
  try {
    const snap = await getDocs(query(collection(db, 'treinos_base'), where('usuario_id', '==', S.user.uid), where('nome', '==', `Treino ${tipo}`)));
    if (snap.empty) {
      S.treinoAtual = { nome: `Treino ${tipo}`, exercicios: [] };
    } else {
      const data = snap.docs[0].data();
      // Sincroniza número e foto com aparelhos atualizados
      const exs = (data.exercicios || []).map(ex => {
        if (ex.aparelho_id) {
          const ap = S.aps.find(a => a.id === ex.aparelho_id);
          if (ap) {
            return {
              ...ex,
              numero_aparelho: ap.numero_aparelho,
              url_foto: ap.url_foto || ex.url_foto,
              video_url: ap.video_url || ex.video_url,
            };
          }
        }
        return ex;
      });
      S.treinoAtual = { ...data, exercicios: exs };
    }
    renderExec(); startTimer(); S.activeTab = 'treino'; show('exec');
  } catch(e) { toast('Erro: ' + e.message, 'e'); }
  hideL();
}

// ── EXECUÇÃO ─────────────────────────────────────────────────
function atualizarKcalRealtime(elapsedSecs) {
  const perfil = getPerfil();
  if (!perfil.peso) return;

  const minTreino  = elapsedSecs / 60;
  const minCardio  = parseFloat($('crd-min')?.value) || 0;
  const tipoCardio = $('crd-ap')?.value || 'esteira';
  const numExs     = S.treinoAtual?.exercicios?.length || 0;

  const cals = calcularCalorias(perfil.peso, minTreino, minCardio, tipoCardio, numExs);
  if (!cals) return;

  const el = $('ex-kcal-val');
  if (!el) return;

  const anterior = parseInt(el.textContent) || 0;
  el.textContent = cals.total;

  // Animação quando aumenta
  if (cals.total > anterior) {
    const wrap = $('ex-kcal-rt');
    if (wrap) {
      wrap.classList.add('kcal-pulse');
      setTimeout(() => wrap.classList.remove('kcal-pulse'), 600);
    }
  }
}

function startTimer() {
  S.timerS    = 0;
  S.timerStart = Date.now(); // salva o momento exato de início
  clearInterval(S.timerIv);

  S.timerIv = setInterval(() => {
    const elapsed = Math.floor((Date.now() - S.timerStart) / 1000);
    S.timerS = elapsed;
    const m = String(Math.floor(elapsed / 60)).padStart(2,'0');
    const s = String(elapsed % 60).padStart(2,'0');
    const el = $('ex-timer'); if (el) el.textContent = `${m}:${s}`;
    const dt = document.getElementById('desc-treino-timer'); if (dt) dt.textContent = `${m}:${s}`;

    // Atualiza calorias em tempo real a cada 5 segundos
    if (elapsed % 5 === 0) {
      atualizarKcalRealtime(elapsed);
      salvarEstadoTreino();
    }
  }, 1000);

  ativarWakeLock(); // Tenta manter tela ativa
}

function stopTimer() {
  clearInterval(S.timerIv);
  S.timerIv    = null;
  S.timerStart = null;
  liberarWakeLock();
}

function renderExec() {
  $('ex-tit').textContent = `Treino ${S.tipoSel}`;
  const list = $('ex-list'); list.innerHTML = '';
  const exs  = S.treinoAtual?.exercicios || [];
  $('ex-ct').textContent = `${exs.length} exercício${exs.length !== 1 ? 's' : ''}`;
  // Reset controle de séries concluídas
  S.seriesDone = {};
  // Inicia cronômetro regressivo do cardio ao mudar os minutos
  setupCardioCronometro();

  if (!exs.length) {
    list.innerHTML = `<div class="empty"><span class="empty-ico">📋</span><p class="empty-tit">Treino vazio</p><p class="empty-txt">Monte na aba <strong style="color:var(--acc)">Montar</strong> primeiro.</p></div>`;
    return;
  }

  exs.forEach((ex, i) => {
    const thumb  = ex.url_foto || (ex.video_url ? `https://img.youtube.com/vi/${ytId(ex.video_url) || ''}/hqdefault.jpg` : FB);
    const series = ex.series_meta || 3;
    S.seriesDone[i] = 0;
    const card  = document.createElement('div');
    card.className     = 'exc';
    card.dataset.index = i;

    // Gera botões de série
    let seriesBtns = '';
    for (let s = 1; s <= series; s++) {
      seriesBtns += `<button class="serie-btn" data-ex="${i}" data-serie="${s}">Série ${s}</button>`;
    }

    card.innerHTML = `
      <div class="ex-top">
        <img class="ex-thumb" src="${thumb}" alt="${ex.nome}" onerror="this.src='${FB}'" style="cursor:${ex.video_url ? 'pointer' : 'default'}">
        <div class="ex-nbadge"><span class="ex-n">${numAp(ex.numero_aparelho)}</span></div>
        <div class="ex-info">
          <div class="ex-nm">${ex.nome}</div>
          <div class="ex-mt">${series}x${ex.reps_meta || 12} reps · meta</div>
          ${ex.video_url ? '<div class="ex-vbadge">🎬 Ver tutorial</div>' : ''}
        </div>
      </div>
      <div class="ex-series-row">${seriesBtns}</div>
      <div class="ex-ins">
        <div class="ex-ic"><span class="fl">Carga (kg)</span><input type="number" class="inp-carga" placeholder="0" min="0" step="0.5" inputmode="decimal"></div>
        <div class="ex-ic"><span class="fl">Reps feitas</span><input type="number" class="inp-reps" placeholder="${ex.reps_meta || 12}" min="0" inputmode="numeric"></div>
      </div>`;

    // Clique nas séries — marca como feita e inicia descanso
    card.querySelectorAll('.serie-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('done')) return;
        btn.classList.add('done');
        btn.textContent = '✓ ' + btn.textContent.replace('✓ ', '');
        S.seriesDone[i] = (S.seriesDone[i] || 0) + 1;
        const total = ex.series_meta || 3;
        if (S.seriesDone[i] >= total) { card.classList.add('ex-concluido'); }
        salvarEstadoTreino(); // salva imediatamente ao marcar série
        // Inicia descanso de 45 segundos (exceto na última série do último exercício)
        const isLastEx    = i === exs.length - 1;
        const isLastSerie = S.seriesDone[i] >= total;
        if (!(isLastEx && isLastSerie)) {
          // Passa o próximo exercício: se for última série, mostra o próximo aparelho
          const proximoEx = isLastSerie ? (exs[i + 1] || null) : null;
          iniciarDescanso(isLastSerie ? 60 : 45, proximoEx);
          // Fala o nome do próximo exercício ao entrar no descanso entre exercícios
          if (proximoEx) {
            setTimeout(() => falar('Próximo: ' + proximoEx.nome, 1.0), 800);
          }
        }
      });
    });

    if (ex.video_url) {
      card.querySelector('.ex-thumb').addEventListener('click', () => abreVideo(ex.video_url, ex.nome));
      card.querySelector('.ex-vbadge')?.addEventListener('click', () => abreVideo(ex.video_url, ex.nome));
    }
    // Salva ao alterar carga ou reps
    card.querySelector('.inp-carga')?.addEventListener('change', salvarEstadoTreino);
    card.querySelector('.inp-reps')?.addEventListener('change',  salvarEstadoTreino);
    list.appendChild(card);
  });
}

// ── DESCANSO ─────────────────────────────────────────────────
let descansoIv = null;
function iniciarDescanso(segundos, proximoEx) {
  clearInterval(descansoIv);
  const overlay = document.createElement('div');
  overlay.id = 'descanso-overlay';
  const tAtual = $('ex-timer') ? $('ex-timer').textContent : '00:00';

  // Bloco do próximo exercício (se houver)
  let proximoHtml = '';
  if (proximoEx) {
    const thumb = proximoEx.url_foto || (proximoEx.video_url
      ? `https://img.youtube.com/vi/${ytId(proximoEx.video_url)||''}/hqdefault.jpg`
      : FB);
    proximoHtml = `
      <div class="desc-proximo">
        <div class="desc-proximo-label">📌 Próximo exercício</div>
        <div class="desc-proximo-card">
          <img class="desc-proximo-thumb" src="${thumb}" alt="${proximoEx.nome}" onerror="this.style.display='none'">
          <div class="desc-proximo-info">
            <div class="desc-proximo-num">#${numAp(proximoEx.numero_aparelho)}</div>
            <div class="desc-proximo-nome">${proximoEx.nome}</div>
            <div class="desc-proximo-meta">${proximoEx.series_meta||3} séries × ${proximoEx.reps_meta||12} reps</div>
          </div>
        </div>
      </div>`;
  }

  overlay.innerHTML = `
    <div class="desc-box">
      <div class="desc-treino-timer" id="desc-treino-timer">${tAtual}</div>
      <div class="desc-label">⏱️ Descanso</div>
      <div class="desc-timer" id="desc-num">${segundos}</div>
      <div class="desc-sub">${proximoEx ? 'Prepare-se para o próximo!' : 'Próxima série em breve...'}</div>
      <div class="desc-progress"><div class="desc-progress-fill" id="desc-fill" style="width:100%"></div></div>
      ${proximoHtml}
      <button class="desc-skip" id="desc-skip">Pular descanso →</button>
    </div>`;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('active'));

  const total  = segundos;
  let remaining = segundos;

  descansoIv = setInterval(() => {
    remaining--;
    const numEl  = document.getElementById('desc-num');
    const fillEl = document.getElementById('desc-fill');
    const trTimer = document.getElementById('desc-treino-timer');
    if (numEl)  numEl.textContent = remaining;
    if (fillEl) fillEl.style.width = ((remaining / total) * 100) + '%';
    if (trTimer && $('ex-timer')) trTimer.textContent = $('ex-timer').textContent;

    // Contagem regressiva por voz nos últimos 5 segundos
    if (remaining > 0 && remaining <= 5) {
      falar(String(remaining), 1.2);
    }

    // Fim do descanso: beep duplo + fala
    if (remaining <= 0) {
      beepFim();
      setTimeout(() => falar('Próxima série!', 1.1), 300);
      finalizarDescanso();
    }
  }, 1000);

  document.getElementById('desc-skip')?.addEventListener('click', finalizarDescanso);
}

function finalizarDescanso() {
  clearInterval(descansoIv);
  const el = document.getElementById('descanso-overlay');
  if (el) { el.classList.remove('active'); setTimeout(() => el.remove(), 400); }
}

// ── CARDIO CRONÔMETRO ────────────────────────────────────────
let cardioIv = null;
function setupCardioCronometro() {
  const minInput = $('crd-min');
  const btn = document.getElementById('btn-cardio-start');
  if (!btn || !minInput) return;

  btn.addEventListener('click', () => {
    const mins = parseInt(minInput.value) || 0;
    if (mins <= 0) { toast('Digite os minutos do cardio.', 'e'); return; }
    clearInterval(cardioIv);
    let remaining = mins * 60;
    const display = document.getElementById('cardio-countdown');
    if (display) { display.style.display = 'flex'; }
    btn.textContent = '⏹ Parar';
    btn.onclick = () => {
      clearInterval(cardioIv);
      if (display) display.style.display = 'none';
      btn.textContent = '▶ Iniciar';
      btn.onclick = null;
      setupCardioCronometro();
    };

    function tick() {
      const m = String(Math.floor(remaining / 60)).padStart(2,'0');
      const s = String(remaining % 60).padStart(2,'0');
      const numEl = document.getElementById('cardio-time-display');
      if (numEl) numEl.textContent = `${m}:${s}`;
      const pct = document.getElementById('cardio-prog-fill');
      if (pct) pct.style.width = ((remaining / (mins * 60)) * 100) + '%';

      // Últimos 5 segundos do cardio: contagem por voz
      if (remaining > 0 && remaining <= 5) {
        falar(String(remaining), 1.2);
      }

      if (remaining <= 0) {
        clearInterval(cardioIv);
        if (display) display.style.display = 'none';
        btn.textContent = '▶ Iniciar';
        beepFim();
        setTimeout(() => falar('Cardio concluído! Bom trabalho!', 1.0), 300);
        toast('✅ Cardio concluído! Bom trabalho! 💪');
        btn.onclick = null; setupCardioCronometro();
      }
      remaining--;
    }
    tick();
    cardioIv = setInterval(tick, 1000);
  });
}

function abreVideo(url, nome) {
  const vid = ytId(url); if (!vid) { toast('URL inválida.', 'e'); return; }
  const ov = document.createElement('div');
  ov.className = 'modal'; ov.style.zIndex = '6000'; ov.style.alignItems = 'center';
  ov.innerHTML = `<div style="background:var(--sur);border-radius:20px;padding:18px;width:calc(100% - 32px);max-width:440px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <span style="font-family:var(--fd);font-size:18px">${nome}</span>
      <button id="xvid" style="width:32px;height:32px;border-radius:50%;background:var(--sur2);border:1px solid var(--bor2);color:var(--txt2);font-size:14px;display:flex;align-items:center;justify-content:center;cursor:pointer">✕</button>
    </div>
    <div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:10px">
      <iframe src="https://www.youtube.com/embed/${vid}?autoplay=1&rel=0&modestbranding=1" style="position:absolute;top:0;left:0;width:100%;height:100%;border:none" allowfullscreen allow="autoplay"></iframe>
    </div></div>`;
  document.body.appendChild(ov);
  ov.querySelector('#xvid').addEventListener('click', () => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
}

$('btn-voltar').addEventListener('click', () => {
  if (confirm('Sair do treino? O progresso será perdido.')) {
    stopTimer(); limparEstadoTreino(); S.activeTab = 'treino'; show('sel');
  }
});

$('btn-fin').addEventListener('click', async () => {
  stopTimer();
  const uid   = S.user.uid;
  const forca = [];
  $$('.exc').forEach(card => {
    const i  = parseInt(card.dataset.index);
    const ex = S.treinoAtual.exercicios[i];
    forca.push({ nome_aparelho: ex.nome, numero_aparelho: ex.numero_aparelho || '', series: ex.series_meta || 3, reps: parseInt(card.querySelector('.inp-reps').value) || 0, carga: parseFloat(card.querySelector('.inp-carga').value) || 0 });
  });
  showL();
  try {
    await addDoc(collection(db, 'historico_treinos'), { usuario_id: uid, data: serverTimestamp(), tipo_treino: `Treino ${S.tipoSel}`, cardio: { aparelho: $('crd-ap').value, minutos: parseInt($('crd-min').value) || 0 }, forca });
    await updateDoc(doc(db, 'usuarios', uid), { contador_treinos: increment(1) });
    S.ud.contador_treinos = (S.ud.contador_treinos ?? 0) + 1;
    atualizaStats();
    falar('Treino finalizado! Parabéns!', 1.0);
    limparEstadoTreino();
    toast('🎉 Treino salvo!');

    // Calcular e mostrar calorias queimadas
    const perfil     = getPerfil();
    const minTreino  = Math.max(1, Math.round(S.timerS / 60));
    const minCardio  = parseInt($('crd-min')?.value) || 0;
    const tipoCardio = $('crd-ap')?.value || 'esteira';
    const numExs     = S.treinoAtual?.exercicios?.length || 0;
    const cals       = perfil.peso ? calcularCalorias(perfil.peso, minTreino, minCardio, tipoCardio, numExs) : null;

    if (cals) {
      const mm = String(Math.floor(minTreino / 60)).padStart(2,'0');
      const ss = String(minTreino % 60).padStart(2,'0');

      const elKcal  = $('cal-kcal');  if (elKcal)  elKcal.textContent  = cals.total;
      const elTempo = $('cal-tempo'); if (elTempo) elTempo.textContent = mm + ':' + ss;
      const det = $('cal-detalhe');
      if (det) det.innerHTML =
        '<div class="cal-row"><span>🏋️ Musculação</span><strong>' + cals.kcalForca + ' kcal</strong></div>' +
        (minCardio > 0 ? '<div class="cal-row"><span>❤️ Cardio (' + minCardio + 'min)</span><strong>' + cals.kcalCardio + ' kcal</strong></div>' : '');
      const elEquiv = $('cal-equiv'); if (elEquiv) elEquiv.textContent = equivCalorias(cals.total);

      const mCal = $('m-calorias');
      if (mCal) mCal.classList.remove('hidden');

    } else {
      // Sem perfil cadastrado — avisa e redireciona
      if (!perfil.peso) toast('💡 Cadastre seu peso no Perfil para ver as calorias!', 'i');
      if (S.ud.contador_treinos >= 30) setTimeout(showModal30, 900);
      else setTimeout(() => { S.activeTab = 'treino'; show('checkin'); }, 1400);
    }
  } catch(e) { toast('Erro: ' + e.message, 'e'); alert('Erro:\n' + e.message); }
  hideL();
});

// ── MONTAR ───────────────────────────────────────────────────
$$('.mtab').forEach(b => b.addEventListener('click', () => {
  $$('.mtab').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  S.mTipo = b.dataset.treino;
  renderMontar();
}));

async function carregaMontar() {
  try {
    const snap = await getDocs(query(collection(db, 'treinos_base'), where('usuario_id', '==', S.user.uid)));
    ['A','B','C'].forEach(t => {
      const d = snap.docs.find(d => d.data().nome === `Treino ${t}`);
      if (d) {
        // Sincroniza número e foto de cada exercício com o aparelho cadastrado
        const exs = (d.data().exercicios || []).map(ex => {
          if (ex.aparelho_id) {
            const ap = S.aps.find(a => a.id === ex.aparelho_id);
            if (ap) {
              return {
                ...ex,
                numero_aparelho: ap.numero_aparelho,
                url_foto: ap.url_foto || ex.url_foto,
                video_url: ap.video_url || ex.video_url,
              };
            }
          }
          return ex;
        });
        S.mExs[t] = exs;
        S.mIds[t] = d.id;
      } else {
        S.mExs[t] = []; S.mIds[t] = null;
      }
    });
    renderMontar();
  } catch(e) { toast('Erro: ' + e.message, 'e'); }
}

function renderMontar() {
  const t   = S.mTipo;
  const exs = S.mExs[t] || [];
  const list = $('mex-list');
  $('mc-let').textContent = t;
  $('mc-nm').textContent  = `Treino ${t}`;
  $('mc-ct').textContent  = `${exs.length} exercício${exs.length !== 1 ? 's' : ''}`;
  list.innerHTML = '';

  if (!exs.length) {
    list.innerHTML = `<div class="tip"><span class="tip-ico">💡</span><span class="tip-txt">Nenhum exercício. Toque em <strong>"Adicionar Exercício"</strong> abaixo.</span></div>`;
    return;
  }

  exs.forEach((ex, i) => {
    const thumb = ex.url_foto || (ex.video_url ? `https://img.youtube.com/vi/${ytId(ex.video_url) || ''}/hqdefault.jpg` : FB);
    const item  = document.createElement('div');
    item.className = 'mex-item';
    item.innerHTML = `
      <img class="mex-thumb" src="${thumb}" alt="${ex.nome}" onerror="this.src='${FB}'">
      <div class="mex-num">${numAp(ex.numero_aparelho)}</div>
      <div class="mex-inf">
        <div class="mex-nm">${ex.nome}</div>
        <div class="mex-mt">${ex.series_meta || 3} séries × ${ex.reps_meta || 12} reps</div>
        ${ex.video_url ? '<div class="mex-vb">🎬 Ver tutorial</div>' : '<div class="mex-novid">Sem vídeo</div>'}
      </div>
      <div class="mex-btns">
        <button class="mex-edit" title="Editar">✏️</button>
        <button class="mex-del" title="Remover">✕</button>
      </div>`;
    const clickVid = () => {
      if (ex.video_url) abreVideo(ex.video_url, ex.nome);
      else toast('Sem vídeo. Edite e adicione um link do YouTube.', 'i');
    };
    item.querySelector('.mex-thumb').addEventListener('click', clickVid);
    item.querySelector('.mex-inf').addEventListener('click', clickVid);
    item.querySelector('.mex-edit').addEventListener('click', e => { e.stopPropagation(); abreEditEx(i); });
    item.querySelector('.mex-del').addEventListener('click',  e => { e.stopPropagation(); if (confirm(`Remover "${ex.nome}"?`)) { S.mExs[S.mTipo].splice(i, 1); renderMontar(); toast('Removido.', 'i'); } });
    list.appendChild(item);
  });
}

function abreEditEx(idx) {
  const ex = S.mExs[S.mTipo][idx]; S.editExIdx = idx;
  $('addex-tit').textContent = 'Editar Exercício';
  $('sel-ap-ex').value = '';
  $('ex-nome').value = ex.nome || '';
  $('ex-num').value  = ex.numero_aparelho || '';
  $('ex-ser').value  = ex.series_meta || 3;
  $('ex-rep').value  = ex.reps_meta || 12;
  $('ex-vid').value  = ex.video_url || '';
  $('m-addex').classList.remove('hidden');
}

$('btn-sav-treino').addEventListener('click', async () => {
  showL();
  try {
    const uid = S.user.uid, t = S.mTipo;
    const data = { usuario_id: uid, nome: `Treino ${t}`, exercicios: S.mExs[t] };
    if (S.mIds[t]) await updateDoc(doc(db, 'treinos_base', S.mIds[t]), data);
    else { const r = await addDoc(collection(db, 'treinos_base'), data); S.mIds[t] = r.id; }
    toast(`✅ Treino ${t} salvo!`); carregaDescTreinos();
  } catch(e) { toast('Erro: ' + e.message, 'e'); }
  hideL();
});

$('btn-addex').addEventListener('click', () => {
  S.editExIdx = null; $('addex-tit').textContent = 'Adicionar Exercício';
  popularSelAp();
  ['sel-ap-ex','ex-nome','ex-num','ex-ser','ex-rep','ex-vid'].forEach(id => { const el = $(id); if (el) el.value = ''; });
  $('m-addex').classList.remove('hidden');
});
$('btn-close-addex').addEventListener('click', () => $('m-addex').classList.add('hidden'));
$('m-addex').addEventListener('click', e => { if (e.target === $('m-addex')) $('m-addex').classList.add('hidden'); });
$('sel-ap-ex').addEventListener('change', e => {
  const ap = S.aps.find(a => a.id === e.target.value);
  if (ap) { $('ex-nome').value = ap.nome; $('ex-num').value = ap.numero_aparelho; if (ap.video_url) $('ex-vid').value = ap.video_url; }
});

function popularSelAp() {
  const sel = $('sel-ap-ex');
  sel.innerHTML = '<option value="">-- Escolha um aparelho --</option>';
  S.aps.forEach(ap => { const o = document.createElement('option'); o.value = ap.id; o.textContent = `#${ap.numero_aparelho} · ${ap.nome}`; sel.appendChild(o); });
}

$('btn-conf-addex').addEventListener('click', () => {
  const nome = $('ex-nome').value.trim();
  if (!nome) { toast('Digite o nome.', 'e'); return; }
  const apId = $('sel-ap-ex').value;
  const ap   = S.aps.find(a => a.id === apId);
  // Prioriza dados do aparelho cadastrado; fallback para manual
  const obj = {
    aparelho_id:     ap?.id || '',
    nome,
    numero_aparelho: ap ? ap.numero_aparelho : $('ex-num').value.trim(),
    url_foto:        ap?.url_foto || '',
    video_url:       ap?.video_url || $('ex-vid').value.trim(),
    series_meta:     parseInt($('ex-ser').value) || 3,
    reps_meta:       parseInt($('ex-rep').value) || 12,
  };
  if (S.editExIdx !== null) { S.mExs[S.mTipo][S.editExIdx] = obj; toast('Atualizado! ✅'); }
  else { S.mExs[S.mTipo].push(obj); toast(`"${nome}" adicionado! 💪`); }
  $('m-addex').classList.add('hidden'); renderMontar();
});

// ── APARELHOS ────────────────────────────────────────────────
let formOpen = false;

$('btn-tog-form').addEventListener('click', () => {
  formOpen = !formOpen;
  $('form-ap-wrap').classList.toggle('hidden', !formOpen);
  $('btn-tog-form').classList.toggle('open', formOpen);
  $('btn-tog-form').textContent = formOpen ? '✕' : '＋';
});

$('btn-cancel-form').addEventListener('click', resetFormAp);

function resetFormAp() {
  formOpen = false;
  $('form-ap-wrap').classList.add('hidden');
  $('btn-tog-form').classList.remove('open');
  $('btn-tog-form').textContent = '＋';
  $('form-ap').reset();
  $('prev-foto').style.display = 'none';
  $('foto-ico').textContent = '📷';
  $('foto-txt').innerHTML = 'Toque para <strong>fotografar</strong>';
  $('foto-prog').classList.add('hidden');
}

$('inp-foto-ap').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  $('prev-foto').src = URL.createObjectURL(f);
  $('prev-foto').style.display = 'block';
  $('foto-ico').textContent = '✅';
  $('foto-txt').innerHTML = `<strong>${f.name}</strong>`;
});

$('form-ap').addEventListener('submit', async e => {
  e.preventDefault();
  const nome = $('inp-nome-ap').value.trim();
  const num  = $('inp-num-ap').value.trim();
  const vid  = $('inp-vid-ap').value.trim();
  const file = $('inp-foto-ap').files[0];
  if (!nome || !num) { toast('Preencha nome e número.', 'e'); return; }
  const btn = $('btn-subm-ap'); btn.disabled = true; $('subm-lbl').textContent = 'Salvando...'; showL();
  try {
    let url_foto = '';
    if (file) url_foto = await doUpload(file, S.user.uid, 'foto-bar', 'foto-pct', 'foto-prog');
    await addDoc(collection(db, 'aparelhos'), { usuario_id: S.user.uid, nome, numero_aparelho: num, url_foto, video_url: vid });
    resetFormAp(); toast('✅ Aparelho cadastrado!'); await carregaAps();
  } catch(e) { toast('Erro: ' + e.message, 'e'); alert('Erro:\n' + e.message); }
  finally { btn.disabled = false; $('subm-lbl').textContent = 'Salvar'; hideL(); }
});

async function carregaAps() {
  try {
    const snap = await getDocs(query(collection(db, 'aparelhos'), where('usuario_id', '==', S.user.uid)));
    S.aps = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    $('p-ap').textContent = S.aps.length;
    renderAps(S.aps);
  } catch(e) { console.error(e); }
}

function renderAps(list) {
  const grid = $('ap-grid'); if (!grid) return; grid.innerHTML = '';
  if (!list.length) { grid.innerHTML = `<div class="empty"><span class="empty-ico">🏋️</span><p class="empty-tit">Sem aparelhos</p><p class="empty-txt">Cadastre o primeiro usando o + acima.</p></div>`; return; }
  list.forEach(ap => {
    const item = document.createElement('div'); item.className = 'ap-item';
    const semNum = !ap.numero_aparelho || String(ap.numero_aparelho).trim() === '' || String(ap.numero_aparelho).trim() === '0';
    item.innerHTML = `<img class="ap-img" src="${fotoAp(ap)}" alt="${ap.nome}" onerror="this.src='${FB}'">${ap.video_url ? '<div class="ap-vbadge">🎬</div>' : ''}${semNum ? '<div class="ap-sem-num">✏️ Sem nº</div>' : ''}<div class="ap-inf"><div class="ap-num">#${numAp(ap.numero_aparelho)}</div><div class="ap-nome">${ap.nome}</div></div>`;
    item.addEventListener('click', () => abreModalAp(ap));
    grid.appendChild(item);
  });
}

$('ap-srch').addEventListener('input', e => {
  const q = e.target.value.toLowerCase();
  renderAps(S.aps.filter(a => a.nome.toLowerCase().includes(q) || a.numero_aparelho.toLowerCase().includes(q)));
});

// Modal aparelho detalhe
function abreModalAp(ap) {
  S.apAtual = ap;
  $('ap-nome-m').textContent = ap.nome;
  $('ap-num-m').textContent  = `#${numAp(ap.numero_aparelho)}`;
  const foto = $('ap-foto-m'); foto.src = fotoAp(ap); foto.style.display = 'block';
  const yt = $('ap-yt'), ph = $('ap-vid-ph');
  yt.innerHTML = ''; yt.classList.add('hidden'); ph.classList.remove('hidden');
  if (ap.video_url) {
    const vid = ytId(ap.video_url);
    if (vid) {
      ph.classList.add('hidden'); yt.classList.remove('hidden');
      yt.innerHTML = `<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden"><iframe src="https://www.youtube.com/embed/${vid}?rel=0&modestbranding=1" style="position:absolute;top:0;left:0;width:100%;height:100%;border:none" allowfullscreen></iframe></div>`;
    }
  }
  $('m-ap').classList.remove('hidden');
}

$('btn-close-ap').addEventListener('click', () => $('m-ap').classList.add('hidden'));
$('m-ap').addEventListener('click', e => { if (e.target === $('m-ap')) $('m-ap').classList.add('hidden'); });

// Editar aparelho
$('btn-edit-ap').addEventListener('click', () => {
  const ap = S.apAtual;
  $('eap-nome').value = ap.nome; $('eap-num').value = ap.numero_aparelho; $('eap-vid').value = ap.video_url || '';
  $('m-ap').classList.add('hidden'); $('m-edit-ap').classList.remove('hidden');
});
$('btn-close-edit-ap').addEventListener('click',  () => $('m-edit-ap').classList.add('hidden'));
$('btn-cancel-edit-ap').addEventListener('click', () => $('m-edit-ap').classList.add('hidden'));
$('btn-save-edit-ap').addEventListener('click', async () => {
  const nome = $('eap-nome').value.trim(), num = $('eap-num').value.trim(), vid = $('eap-vid').value.trim();
  if (!nome || !num) { toast('Preencha nome e número.', 'e'); return; }
  showL();
  try {
    await updateDoc(doc(db, 'aparelhos', S.apAtual.id), { nome, numero_aparelho: num, video_url: vid });
    Object.assign(S.apAtual, { nome, numero_aparelho: num, video_url: vid });
    $('m-edit-ap').classList.add('hidden'); toast('✅ Atualizado!'); await carregaAps();
  } catch(e) { toast('Erro: ' + e.message, 'e'); }
  hideL();
});

// Vídeo rápido
$('btn-add-vid').addEventListener('click', () => {
  $('m-ap').classList.add('hidden');
  $('eap-nome').value = S.apAtual.nome; $('eap-num').value = S.apAtual.numero_aparelho; $('eap-vid').value = S.apAtual.video_url || '';
  $('m-edit-ap').classList.remove('hidden');
  setTimeout(() => $('eap-vid').focus(), 300);
});

// Trocar foto
$('btn-troca-foto').addEventListener('click', () => {
  $('m-ap').classList.add('hidden');
  $('nova-prev').style.display = 'none';
  $('nova-ico').textContent = '📷';
  $('nova-txt').innerHTML = 'Toque para <strong>fotografar</strong>';
  $('nova-prog').classList.add('hidden');
  $('inp-nova-foto').value = '';
  $('m-troca-foto').classList.remove('hidden');
});
$('btn-close-troca').addEventListener('click',  () => $('m-troca-foto').classList.add('hidden'));
$('btn-cancel-troca').addEventListener('click', () => $('m-troca-foto').classList.add('hidden'));
$('inp-nova-foto').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  $('nova-prev').src = URL.createObjectURL(f);
  $('nova-prev').style.display = 'block';
  $('nova-ico').textContent = '✅';
  $('nova-txt').innerHTML = `<strong>${f.name}</strong>`;
});
$('btn-conf-troca').addEventListener('click', async () => {
  const file = $('inp-nova-foto').files[0];
  if (!file)     { toast('Selecione uma foto.', 'e'); return; }
  if (!S.apAtual){ toast('Nenhum aparelho.', 'e'); return; }
  const btn = $('btn-conf-troca'); btn.disabled = true; btn.textContent = 'Salvando...'; showL();
  try {
    const url = await doUpload(file, S.user.uid, 'nova-bar', 'nova-pct', 'nova-prog');
    await updateDoc(doc(db, 'aparelhos', S.apAtual.id), { url_foto: url });
    S.apAtual.url_foto = url;
    $('m-troca-foto').classList.add('hidden');
    $('inp-nova-foto').value = '';
    toast('✅ Foto atualizada!'); await carregaAps();
  } catch(e) {
    const msg = e.code === 'storage/unauthorized' ? 'Sem permissão no Storage. Verifique as regras do Firebase.' : e.message;
    toast('Erro: ' + msg, 'e'); alert('Erro ao salvar foto:\n' + msg);
  } finally { btn.disabled = false; btn.textContent = 'Salvar Foto'; hideL(); }
});

// Deletar aparelho
$('btn-del-ap').addEventListener('click', async () => {
  if (!confirm(`Excluir "${S.apAtual.nome}"?`)) return;
  showL();
  try {
    await deleteDoc(doc(db, 'aparelhos', S.apAtual.id));
    $('m-ap').classList.add('hidden');
    toast('Aparelho excluído.', 'i'); await carregaAps();
  } catch(e) { toast('Erro: ' + e.message, 'e'); }
  hideL();
});

// Fechar modal calorias
$('btn-fechar-calorias').addEventListener('click', () => {
  $('m-calorias').classList.add('hidden');
  if (S.ud.contador_treinos >= 30) showModal30();
  else { S.activeTab = 'treino'; show('checkin'); }
});

// ── RELATÓRIO ────────────────────────────────────────────────
async function carregaRel() {
  const uid = S.user.uid;
  try {
    const snap = await getDocs(query(collection(db, 'historico_treinos'), where('usuario_id', '==', uid)));
    const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                         .sort((a, b) => (b.data?.toMillis?.() ?? 0) - (a.data?.toMillis?.() ?? 0));
    const now  = new Date(), sem7 = 7 * 24 * 60 * 60 * 1000;
    const isSem = d => { const dt = d.data?.toDate?.(); return dt && (now - dt) < sem7; };
    const isMes = d => { const dt = d.data?.toDate?.(); return dt && dt.getMonth() === now.getMonth() && dt.getFullYear() === now.getFullYear(); };

    $('rel-tot').textContent = docs.length;
    $('rel-sem').textContent = docs.filter(isSem).length;
    $('rel-mes').textContent = docs.filter(isMes).length;

    // Frequência
    const freq = {};
    docs.forEach(d => { const t = d.tipo_treino || '?'; freq[t] = (freq[t] || 0) + 1; });
    const fw = $('rel-freq'); fw.innerHTML = '';
    Object.entries(freq).sort((a, b) => b[1] - a[1]).forEach(([tipo, n]) => {
      const pct  = docs.length ? Math.round((n / docs.length) * 100) : 0;
      const item = document.createElement('div'); item.className = 'freq-item';
      item.innerHTML = '<div class="freq-lbl"><span class="freq-tipo">' + tipo + '</span><span class="freq-n">' + n + 'x</span></div><div class="freq-bw"><div class="freq-bf" style="width:' + pct + '%"></div></div>';
      fw.appendChild(item);
    });
    if (!Object.keys(freq).length) fw.innerHTML = '<p style="color:var(--txt3);font-size:13px">Nenhum treino ainda.</p>';

    // Calendário
    const cg = $('cal-grid'); cg.innerHTML = '';
    const diasT = new Set(docs.map(d => { const dt = d.data?.toDate?.(); return dt ? dt.toLocaleDateString('pt-BR') : null; }).filter(Boolean));
    const hoje  = new Date(); hoje.setHours(0,0,0,0);
    const ini   = new Date(hoje); ini.setDate(ini.getDate() - 34);
    const dw    = ini.getDay();
    for (let i = 0; i < dw; i++) { const b = document.createElement('div'); b.className = 'cal-d em'; cg.appendChild(b); }
    for (let i = 0; i <= 34; i++) {
      const d    = new Date(ini); d.setDate(d.getDate() + i);
      const str  = d.toLocaleDateString('pt-BR');
      const cell = document.createElement('div');
      cell.className = 'cal-d' + (diasT.has(str) ? ' ct' : '') + (d.getTime() === hoje.getTime() ? ' hj' : '');
      cell.textContent = d.getDate(); cell.title = str + (diasT.has(str) ? ' — Treinou' : '');
      cg.appendChild(cell);
    }

    // Histórico com botões editar/deletar
    const hl = $('hist-list'); hl.innerHTML = '';
    if (!docs.length) {
      hl.innerHTML = '<div class="empty"><span class="empty-ico">📊</span><p class="empty-tit">Sem histórico</p><p class="empty-txt">Complete seu primeiro treino!</p></div>';
      return;
    }

    docs.slice(0, 30).forEach(h => {
      const card = document.createElement('div');
      card.className = 'hcard';

      // Header com título, data e botões
      const hd = document.createElement('div'); hd.className = 'hcard-hd';
      const tipo = document.createElement('span'); tipo.className = 'hcard-tipo'; tipo.textContent = h.tipo_treino;
      const actions = document.createElement('div'); actions.className = 'hcard-actions';
      const dt = document.createElement('span'); dt.className = 'hcard-dt'; dt.textContent = fmtDate(h.data);
      const btnEdit = document.createElement('button'); btnEdit.className = 'hcard-edit-btn'; btnEdit.title = 'Editar'; btnEdit.textContent = '✏️';
      const btnDel  = document.createElement('button'); btnDel.className  = 'hcard-del-btn';  btnDel.title  = 'Excluir'; btnDel.textContent = '🗑️';
      actions.appendChild(dt); actions.appendChild(btnEdit); actions.appendChild(btnDel);
      hd.appendChild(tipo); hd.appendChild(actions);
      card.appendChild(hd);

      // Detalhe checkout
      if (h.tipo_treino === '🚪 Check-out' && h.checkin && h.checkout) {
        const ent = h.checkin.horario  ? new Date(h.checkin.horario).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) : '—';
        const sai = h.checkout.horario ? new Date(h.checkout.horario).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) : '—';
        const dur = h.duracao_minutos != null ? (h.duracao_minutos >= 60 ? Math.floor(h.duracao_minutos/60) + 'h ' + (h.duracao_minutos%60) + 'min' : h.duracao_minutos + ' min') : '—';

        const detail = document.createElement('div'); detail.className = 'co-detail';

        const rows = [
          ['🕐 Entrada', ent, false],
          ['🕐 Saída',   sai, false],
          ['⏱️ Duração', dur, true],
        ];
        rows.forEach(([label, val, isDur]) => {
          const row = document.createElement('div'); row.className = 'co-row';
          const sp  = document.createElement('span'); sp.textContent = label;
          const st  = document.createElement('strong'); st.textContent = val;
          if (isDur) st.className = 'co-dur-v';
          row.appendChild(sp); row.appendChild(st); detail.appendChild(row);
        });

        if (h.checkin.lat) {
          const row = document.createElement('div'); row.className = 'co-row';
          const sp  = document.createElement('span'); sp.textContent = '📍 Entrada';
          const a   = document.createElement('a'); a.className = 'co-map'; a.textContent = 'Ver no mapa';
          a.href = 'https://maps.google.com/?q=' + h.checkin.lat + ',' + h.checkin.lng; a.target = '_blank';
          row.appendChild(sp); row.appendChild(a); detail.appendChild(row);
        }
        if (h.checkout.lat) {
          const row = document.createElement('div'); row.className = 'co-row';
          const sp  = document.createElement('span'); sp.textContent = '📍 Saída';
          const a   = document.createElement('a'); a.className = 'co-map'; a.textContent = 'Ver no mapa';
          a.href = 'https://maps.google.com/?q=' + h.checkout.lat + ',' + h.checkout.lng; a.target = '_blank';
          row.appendChild(sp); row.appendChild(a); detail.appendChild(row);
        }
        card.appendChild(detail);
      }

      // Tags cardio e força
      const tagsWrap = document.createElement('div'); tagsWrap.className = 'hcard-tags';
      const tags = [];
      if (h.cardio?.minutos > 0) {
        const t = document.createElement('span'); t.className = 'htag co';
        t.textContent = '❤️ ' + h.cardio.aparelho + ' · ' + h.cardio.minutos + 'min';
        tagsWrap.appendChild(t);
      }
      (h.forca || []).forEach(ex => {
        if (ex.carga > 0 || ex.reps > 0) {
          const t = document.createElement('span'); t.className = 'htag';
          t.textContent = ex.nome_aparelho + ' · ' + ex.carga + 'kg × ' + ex.reps + ' reps';
          tagsWrap.appendChild(t);
        }
      });
      if (!tagsWrap.children.length && h.tipo_treino !== '🚪 Check-out') {
        const t = document.createElement('span'); t.className = 'htag'; t.textContent = 'Treino registrado';
        tagsWrap.appendChild(t);
      }
      card.appendChild(tagsWrap);

      // Eventos dos botões
      btnDel.addEventListener('click', async () => {
        if (!confirm('Excluir este registro de "' + h.tipo_treino + '" em ' + fmtDate(h.data) + '?')) return;
        showL();
        try {
          await deleteDoc(doc(db, 'historico_treinos', h.id));
          card.style.opacity = '0'; card.style.transform = 'translateX(20px)'; card.style.transition = 'all .3s';
          setTimeout(() => card.remove(), 300);
          if (h.tipo_treino !== '🚪 Check-out') {
            const ct = Math.max(0, (S.ud.contador_treinos ?? 1) - 1);
            await updateDoc(doc(db, 'usuarios', S.user.uid), { contador_treinos: ct });
            S.ud.contador_treinos = ct; atualizaStats();
          }
          toast('Registro excluído.', 'i');
        } catch(e) { toast('Erro: ' + e.message, 'e'); }
        hideL();
      });

      btnEdit.addEventListener('click', () => abreEditHistorico(h, card));

      hl.appendChild(card);
    });
  } catch(e) { console.error(e); toast('Erro relatório.', 'e'); }
}

// ── EDITAR HISTÓRICO ─────────────────────────────────────────
function abreEditHistorico(h, cardEl) {
  // Cria modal de edição inline
  const overlay = document.createElement('div');
  overlay.className = 'modal';
  overlay.style.zIndex = '5500';

  const isCheckout = h.tipo_treino === '🚪 Check-out';
  const cardioAp   = h.cardio?.aparelho || 'esteira';
  const cardioMin  = h.cardio?.minutos  || 0;

  const forçaRows = (h.forca || []).map((ex, i) => `
    <div class="hedit-ex-row" data-idx="${i}">
      <div class="hedit-ex-nm">${ex.nome_aparelho}</div>
      <div class="hedit-ex-fields">
        <div class="hedit-field">
          <label class="fl">Carga (kg)</label>
          <input type="number" class="hedit-carga" value="${ex.carga || 0}" min="0" step="0.5" inputmode="decimal"/>
        </div>
        <div class="hedit-field">
          <label class="fl">Reps</label>
          <input type="number" class="hedit-reps" value="${ex.reps || 0}" min="0" inputmode="numeric"/>
        </div>
      </div>
    </div>`).join('');

  overlay.innerHTML = `
    <div class="modal-box">
      <div class="mhd">
        <h3 class="mtit">Editar Registro</h3>
        <button class="mclose" id="hedit-close">✕</button>
      </div>

      <div class="hedit-tipo-row">
        <span class="fl">Tipo de treino</span>
        <select id="hedit-tipo" style="margin-top:6px">
          <option value="Treino A" ${h.tipo_treino==='Treino A'?'selected':''}>Treino A</option>
          <option value="Treino B" ${h.tipo_treino==='Treino B'?'selected':''}>Treino B</option>
          <option value="Treino C" ${h.tipo_treino==='Treino C'?'selected':''}>Treino C</option>
          <option value="🚪 Check-out" ${isCheckout?'selected':''}>🚪 Check-out</option>
        </select>
      </div>

      ${!isCheckout ? `
      <div style="margin-top:14px">
        <span class="fl">❤️ Cardio</span>
        <div class="f2" style="margin-top:6px">
          <select id="hedit-cardio-ap">
            <option value="esteira"  ${cardioAp==='esteira' ?'selected':''}>🏃 Esteira</option>
            <option value="bike"     ${cardioAp==='bike'    ?'selected':''}>🚴 Bike</option>
            <option value="eliptico" ${cardioAp==='eliptico'?'selected':''}>🌀 Elíptico</option>
            <option value="remo"     ${cardioAp==='remo'    ?'selected':''}>🚣 Remo</option>
            <option value="escada"   ${cardioAp==='escada'  ?'selected':''}>🪜 Escada</option>
          </select>
          <input id="hedit-cardio-min" type="number" value="${cardioMin}" min="0" max="180" placeholder="min" inputmode="numeric"/>
        </div>
      </div>

      ${forçaRows.length ? `
      <div style="margin-top:16px">
        <span class="fl">🏋️ Exercícios</span>
        <div id="hedit-forca" style="margin-top:10px;display:flex;flex-direction:column;gap:10px">
          ${forçaRows}
        </div>
      </div>` : ''}` : ''}

      <div class="fac" style="margin-top:20px">
        <button class="btn btn-ghost" id="hedit-cancel">Cancelar</button>
        <button class="btn btn-acc" id="hedit-save">💾 Salvar</button>
      </div>
    </div>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('active'));

  overlay.querySelector('#hedit-close').addEventListener('click',  () => overlay.remove());
  overlay.querySelector('#hedit-cancel').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });

  overlay.querySelector('#hedit-save').addEventListener('click', async () => {
    showL();
    try {
      const novoTipo = overlay.querySelector('#hedit-tipo').value;
      const updates  = { tipo_treino: novoTipo };

      if (!isCheckout) {
        const ap  = overlay.querySelector('#hedit-cardio-ap');
        const min = overlay.querySelector('#hedit-cardio-min');
        if (ap && min) updates.cardio = { aparelho: ap.value, minutos: parseInt(min.value) || 0 };

        // Atualiza cargas e reps
        const novaForca = (h.forca || []).map((ex, i) => {
          const row   = overlay.querySelector(`.hedit-ex-row[data-idx="${i}"]`);
          const carga = row ? parseFloat(row.querySelector('.hedit-carga').value) || 0 : ex.carga;
          const reps  = row ? parseInt(row.querySelector('.hedit-reps').value)   || 0 : ex.reps;
          return { ...ex, carga, reps };
        });
        updates.forca = novaForca;
      }

      await updateDoc(doc(db, 'historico_treinos', h.id), updates);
      overlay.remove();
      toast('✅ Registro atualizado!');
      // Recarrega o relatório
      showL(); await carregaRel(); hideL();
    } catch(e) { toast('Erro: ' + e.message, 'e'); }
    hideL();
  });
}

// ── PERSISTÊNCIA DO TREINO ───────────────────────────────────
function salvarEstadoTreino() {
  if (!S.tipoSel || !S.treinoAtual) return;
  const estado = {
    tipoSel:      S.tipoSel,
    treinoAtual:  S.treinoAtual,
    timerStart:   S.timerStart,
    timerS:       S.timerS,
    seriesDone:   S.seriesDone || {},
    cargas:       {},
    reps:         {},
    cardioAp:     $('crd-ap')?.value || '',
    cardioMin:    $('crd-min')?.value || '',
  };
  // Salva cargas e reps preenchidas
  document.querySelectorAll('.exc').forEach(card => {
    const idx   = card.dataset.index;
    const carga = card.querySelector('.inp-carga')?.value;
    const rep   = card.querySelector('.inp-reps')?.value;
    if (carga) estado.cargas[idx] = carga;
    if (rep)   estado.reps[idx]   = rep;
  });
  sessionStorage.setItem(TREINO_KEY, JSON.stringify(estado));
}

function limparEstadoTreino() {
  sessionStorage.removeItem(TREINO_KEY);
}

async function restaurarEstadoTreino() {
  const raw = sessionStorage.getItem(TREINO_KEY);
  if (!raw) return false;
  try {
    const estado = JSON.parse(raw);
    if (!estado.tipoSel || !estado.treinoAtual) return false;

    S.tipoSel     = estado.tipoSel;
    S.treinoAtual = estado.treinoAtual;
    S.timerStart  = estado.timerStart;
    S.seriesDone  = estado.seriesDone || {};

    // Renderiza a tela de execução
    renderExec();

    // Restaura cardio
    if (estado.cardioAp) { const el = $('crd-ap'); if (el) el.value = estado.cardioAp; }
    if (estado.cardioMin) { const el = $('crd-min'); if (el) el.value = estado.cardioMin; }

    // Restaura cargas, reps e séries concluídas
    document.querySelectorAll('.exc').forEach(card => {
      const idx = card.dataset.index;
      if (estado.cargas[idx]) { const el = card.querySelector('.inp-carga'); if (el) el.value = estado.cargas[idx]; }
      if (estado.reps[idx])   { const el = card.querySelector('.inp-reps');  if (el) el.value = estado.reps[idx]; }

      // Restaura botões de série marcados
      const done = estado.seriesDone[idx] || 0;
      card.querySelectorAll('.serie-btn').forEach((btn, si) => {
        if (si < done) {
          btn.classList.add('done');
          btn.textContent = '✓ Série ' + (si + 1);
        }
      });
      // Marca card como concluído se todas as séries foram feitas
      const ex = S.treinoAtual.exercicios[parseInt(idx)];
      if (ex && done >= (ex.series_meta || 3)) card.classList.add('ex-concluido');
    });

    // Retoma o cronômetro do ponto certo
    if (S.timerStart) {
      const elapsed = Math.floor((Date.now() - S.timerStart) / 1000);
      S.timerS = elapsed;
      const m = String(Math.floor(elapsed / 60)).padStart(2,'0');
      const s = String(elapsed % 60).padStart(2,'0');
      const el = $('ex-timer'); if (el) el.textContent = `${m}:${s}`;
      // Reinicia o interval
      clearInterval(S.timerIv);
      S.timerIv = setInterval(() => {
        const e2 = Math.floor((Date.now() - S.timerStart) / 1000);
        S.timerS = e2;
        const mm = String(Math.floor(e2 / 60)).padStart(2,'0');
        const ss = String(e2 % 60).padStart(2,'0');
        const el2 = $('ex-timer'); if (el2) el2.textContent = `${mm}:${ss}`;
        const dt  = document.getElementById('desc-treino-timer'); if (dt) dt.textContent = `${mm}:${ss}`;
      }, 1000);
      await ativarWakeLock();
    }

    S.activeTab = 'treino';
    show('exec');
    toast('🔄 Treino restaurado! Continue de onde parou.', 'i');
    return true;
  } catch(e) {
    console.error('Erro ao restaurar treino:', e);
    limparEstadoTreino();
    return false;
  }
}

// ── YOUTUBE MUSIC ────────────────────────────────────────────
const YT_SAVED_KEY    = 'gymos_yt_saved';
const TREINO_KEY      = 'gymos_treino_ativo';
const PERFIL_KEY      = 'gymos_perfil_fisico';

// ── TABELA MET (Equivalente Metabólico) ──────────────────────
// MET = kcal queimadas por kg por hora
// Fonte: Compendium of Physical Activities (Ainsworth et al.)
const METS = {
  // Musculação
  forca_leve:    3.0,  // musculação leve / iniciante
  forca_moderado:4.0,  // musculação moderada
  forca_intenso: 6.0,  // musculação intensa / pesada
  // Cardio
  esteira:       8.0,
  bike:          7.0,
  eliptico:      5.0,
  remo:          7.0,
  escada:        9.0,
  // Descanso (entre séries)
  descanso:      1.5,
};

function getPerfil() {
  try { return JSON.parse(localStorage.getItem(PERFIL_KEY) || '{}'); }
  catch(e) { return {}; }
}

// Calcula calorias queimadas
// Fórmula: kcal = MET × peso(kg) × tempo(h)
function calcularCalorias(pesoKg, minTreino, minCardio, tipoCardio, numExercicios) {
  if (!pesoKg || pesoKg <= 0) return null;
  const h = minTreino / 60;

  // Cardio
  const metCardio = METS[tipoCardio] || METS.esteira;
  const kcalCardio = metCardio * pesoKg * (minCardio / 60);

  // Força: estima intensidade pelo número de exercícios e tempo
  const minForca  = Math.max(0, minTreino - minCardio);
  const metForca  = numExercicios >= 5 ? METS.forca_intenso : numExercicios >= 3 ? METS.forca_moderado : METS.forca_leve;
  const kcalForca = metForca * pesoKg * (minForca / 60);

  const total = Math.round(kcalCardio + kcalForca);
  return {
    total,
    kcalCardio: Math.round(kcalCardio),
    kcalForca:  Math.round(kcalForca),
    metForca,
    metCardio,
  };
}

// Equivalência divertida das calorias
function equivCalorias(kcal) {
  if (kcal >= 500) return `Equivale a ${Math.round(kcal/500)} hambúrgueres! 🍔`;
  if (kcal >= 300) return `Equivale a ${Math.round(kcal/150)} bananas! 🍌`;
  if (kcal >= 200) return `Equivale a ${Math.round(kcal/100)} copos de suco! 🧃`;
  if (kcal >= 100) return `Equivale a ${Math.round(kcal/52)} fatias de pão! 🍞`;
  return `Continue assim! Cada caloria conta! 💪`;
}
// ⚠️ Chave restrita ao domínio gymos-app.web.app e à YouTube Data API v3
const YT_API_KEY    = 'AIzaSyApswnHy0aWh1RWMJHCBjPOtt0swK73Lzo';

let ytTipo = 'video'; // tipo de busca ativo: 'video' ou 'playlist'

function initDeezer() {
  renderYtSaved();
  setupYtEvents();
  setupDzEvents();
  renderDzYtSets();
}

/* ═══ DEEZER ═══ */
let dzEventsSetup = false;
function setupDzEvents() {
  if (dzEventsSetup) return;
  dzEventsSetup = true;

  const btn = $('btn-dz-play');
  if (btn) {
    btn.addEventListener('click', () => {
      const url = $('dz-url-input').value.trim();
      if (!url) { toast('Cole um link do Deezer.', 'e'); return; }
      tocarDeezerUrl(url);
    });
    $('dz-url-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') btn.click();
    });
  }

  document.querySelectorAll('.deezer-preset-card').forEach(card => {
    card.addEventListener('click', () => {
      tocarDeezer(card.dataset.dzType, card.dataset.dzId);
    });
  });
}

function pararYoutube() {
  if (window._ytTimer) { clearInterval(window._ytTimer); window._ytTimer = null; }
  if (window._ytPlayer) { try { window._ytPlayer.destroy(); } catch (e) {} window._ytPlayer = null; }
  const c = $('yt-iframe-container');
  if (c) c.innerHTML = '';
  const w = $('yt-player-wrap');
  if (w) w.classList.add('hidden');
}
function pararDeezer() {
  const c = $('dz-iframe-container');
  if (c) c.innerHTML = '';
  const w = $('dz-player-wrap');
  if (w) w.classList.add('hidden');
}

function tocarDeezer(tipo, id) {
  if (!tipo || !id) return;
  pararYoutube();
  const wrap = $('dz-player-wrap');
  const box = $('dz-iframe-container');
  wrap.classList.remove('hidden');
  box.innerHTML = '<iframe title="Player Deezer" src="https://widget.deezer.com/widget/dark/'
    + encodeURIComponent(tipo) + '/' + encodeURIComponent(id)
    + '?tracklist=true" width="100%" height="300" frameborder="0" allowtransparency="true" allow="encrypted-media; clipboard-write"></iframe>';
  wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function tocarDeezerUrl(url) {
  let partes;
  try {
    const u = new URL(url);
    if (!u.hostname.includes('deezer.com')) { toast('Link do Deezer inválido.', 'e'); return; }
    partes = u.pathname.split('/').filter(Boolean);
  } catch (e) { toast('Link do Deezer inválido.', 'e'); return; }
  // pula o idioma, ex.: /br/playlist/123
  if (partes.length && partes[0].length <= 5 && isNaN(partes[0])) {
    if (['playlist', 'album', 'track', 'artist'].includes(partes[1] || '')) partes.shift();
  }
  const tipo = partes[0];
  const id = partes[1];
  if (!['playlist', 'album', 'track', 'artist'].includes(tipo) || !id || isNaN(id)) {
    toast('Não reconheci esse link do Deezer. Use o link completo da playlist, álbum ou faixa.', 'e');
    return;
  }
  tocarDeezer(tipo, id);
}

let ytEventsSetup = false;
function setupYtEvents() {
  if (ytEventsSetup) return;
  ytEventsSetup = true;

  // Abas de tipo de busca
  document.querySelectorAll('.yt-stab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.yt-stab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      ytTipo = tab.dataset.tipo;
      const q = $('yt-busca').value.trim();
      if (q) buscarYoutube(q);
    });
  });

  // Buscar
  $('btn-yt-buscar').addEventListener('click', () => {
    const q = $('yt-busca').value.trim();
    if (!q) { toast('Digite algo para buscar.', 'e'); return; }
    buscarYoutube(q);
  });
  $('yt-busca').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('btn-yt-buscar').click();
  });

  // Tocar link direto
  $('btn-yt-play').addEventListener('click', () => {
    const url = $('yt-url-input').value.trim();
    if (!url) { toast('Cole um link do YouTube.', 'e'); return; }
    tocarYoutubeUrl(url, true);
  });
  $('yt-url-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('btn-yt-play').click();
  });

  // Playlists preset
  document.querySelectorAll('.yt-preset-card').forEach(card => {
    card.querySelector('.yt-preset-btn').addEventListener('click', () => {
      tocarYoutubeUrl(card.dataset.url, false);
    });
    card.addEventListener('click', e => {
      if (e.target.classList.contains('yt-preset-btn')) return;
      tocarYoutubeUrl(card.dataset.url, false);
    });
  });
}

async function buscarYoutube(q) {
  const results = $('yt-search-results');
  results.classList.remove('hidden');
  results.innerHTML = '<div class="yt-loading">🔍 Buscando...</div>';

  const url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=12&type='
    + encodeURIComponent(ytTipo) + '&q=' + encodeURIComponent(q) + '&key=' + YT_API_KEY;

  try {
    const controller = new AbortController();
    const timeoutId   = setTimeout(() => controller.abort(), 10000);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    const dados = await resp.json();

    if (dados.error) {
      console.error('YouTube API erro:', dados.error);
      results.innerHTML = '<div class="yt-no-results">❌ Erro na busca: ' + (dados.error.message || 'desconhecido') + '</div>';
      return;
    }

    if (!dados.items || !dados.items.length) {
      results.innerHTML = '<div class="yt-no-results">😕 Nenhum resultado encontrado para "' + q + '".</div>';
      return;
    }

    renderResultadosYt(dados.items, ytTipo, results);
  } catch(e) {
    console.error('YouTube busca erro:', e);
    results.innerHTML = '<div class="yt-no-results">❌ Não foi possível buscar agora. Tente colar o link direto abaixo.</div>';
  }
}

function renderResultadosYt(items, tipo, container) {
  container.innerHTML = '';
  items.forEach(item => {
    const card = document.createElement('div');
    card.className = 'yt-result-card';

    const cover = item.snippet.thumbnails?.default?.url || '';
    const title = item.snippet.title;
    const sub   = item.snippet.channelTitle || '';

    let embedUrl, vidId, playlistId;
    if (tipo === 'video') {
      vidId    = item.id.videoId;
      embedUrl = 'https://www.youtube.com/embed/' + vidId + '?autoplay=1&rel=0&modestbranding=1';
    } else {
      playlistId = item.id.playlistId;
      embedUrl   = 'https://www.youtube.com/embed/videoseries?list=' + playlistId + '&autoplay=1&rel=0&modestbranding=1';
    }

    card.innerHTML =
      '<img class="yt-result-cover" src="' + cover + '" alt="" onerror="this.style.display=&quot;none&quot;">' +
      '<div class="yt-result-info">' +
        '<div class="yt-result-title">' + title + '</div>' +
        '<div class="yt-result-sub">' + sub + '</div>' +
      '</div>' +
      '<button class="yt-result-play" title="Tocar">▶</button>';

    const tocar = () => tocarYoutubeEmbed(embedUrl, title);
    card.querySelector('.yt-result-play').addEventListener('click', tocar);
    card.addEventListener('click', e => {
      if (e.target.classList.contains('yt-result-play')) return;
      tocar();
    });

    container.appendChild(card);
  });
}

function carregarYtApi(cb) {
  if (window.YT && YT.Player) { cb(); return; }
  const anterior = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = function () {
    if (anterior) anterior();
    cb();
  };
  if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  }
}

function fmtTempo(s) {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

function tocarYoutubeEmbed(embedUrl, titulo) {
  pararDeezer();
  pararYoutube();
  const container  = $('yt-iframe-container');
  const wrap       = $('yt-player-wrap');
  const nowPlaying = $('yt-now-playing');

  let ytUrl = embedUrl
    .replace('https://www.youtube.com/embed/videoseries?list=', 'https://www.youtube.com/playlist?list=')
    .replace(/https:\/\/www\.youtube\.com\/embed\/([^?]+)(\?.*)/, 'https://www.youtube.com/watch?v=$1');
  ytUrl = ytUrl.split('&autoplay')[0].split('&rel')[0];

  let videoId = null, listId = null;
  const mList = embedUrl.match(/[?&]list=([^&]+)/);
  const mVid = embedUrl.match(/\/embed\/([^?&/]+)/);
  if (embedUrl.includes('videoseries') && mList) listId = mList[1];
  else if (mVid) videoId = mVid[1];

  container.innerHTML =
    '<div id="yt-api-slot"></div>' +
    '<div class="yt-controls">' +
      '<button id="yt-btn-prev" class="yt-ctl-btn" title="Voltar">⏮</button>' +
      '<button id="yt-btn-toggle" class="yt-ctl-btn yt-ctl-main" title="Pausar ou tocar">⏸</button>' +
      '<button id="yt-btn-next" class="yt-ctl-btn" title="Avançar">⏭</button>' +
      '<div class="yt-prog-wrap"><div class="yt-prog-track"><div id="yt-prog-fill" class="yt-prog-fill"></div></div>' +
      '<span id="yt-tempo" class="yt-tempo">0:00 / 0:00</span></div>' +
    '</div>' +
    '<div class="yt-player-actions">' +
      '<span class="yt-now-label">' + (titulo ? '🎵 ' + titulo : '🎵 Tocando') + '</span>' +
      '<a href="' + ytUrl + '" target="_blank" class="btn-yt-abrir">Abrir no YouTube ↗</a>' +
    '</div>';

  nowPlaying.style.display = 'none';
  wrap.classList.remove('hidden');
  wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });

  carregarYtApi(() => {
    const slot = $('yt-api-slot');
    if (!slot) return;
    const opts = {
      width: '100%',
      height: '220',
      playerVars: { autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1 },
      events: {
        onStateChange: e => {
          const btn = $('yt-btn-toggle');
          if (btn) btn.textContent = (e.data === YT.PlayerState.PLAYING) ? '⏸' : '▶';
        }
      }
    };
    if (listId) { opts.playerVars.listType = 'playlist'; opts.playerVars.list = listId; }
    else if (videoId) { opts.videoId = videoId; }
    window._ytPlayer = new YT.Player('yt-api-slot', opts);

    const btnToggle = $('yt-btn-toggle');
    if (btnToggle) btnToggle.addEventListener('click', () => {
      const p = window._ytPlayer;
      if (!p || !p.getPlayerState) return;
      if (p.getPlayerState() === YT.PlayerState.PLAYING) p.pauseVideo();
      else p.playVideo();
    });
    const btnNext = $('yt-btn-next');
    if (btnNext) btnNext.addEventListener('click', () => {
      const p = window._ytPlayer;
      if (p && p.nextVideo) p.nextVideo();
    });
    const btnPrev = $('yt-btn-prev');
    if (btnPrev) btnPrev.addEventListener('click', () => {
      const p = window._ytPlayer;
      if (p && p.previousVideo) p.previousVideo();
    });

    if (window._ytTimer) clearInterval(window._ytTimer);
    window._ytTimer = setInterval(() => {
      const p = window._ytPlayer;
      if (!p || !p.getCurrentTime || !p.getDuration) return;
      const atual = p.getCurrentTime() || 0;
      const total = p.getDuration() || 0;
      const fill = $('yt-prog-fill');
      if (fill) fill.style.width = (total > 0 ? (atual / total * 100) : 0) + '%';
      const tempo = $('yt-tempo');
      if (tempo) tempo.textContent = fmtTempo(atual) + ' / ' + fmtTempo(total);
    }, 500);
  });

  toast('🎵 Tocando!');
}

// Extrai ID de vídeo ou playlist de uma URL do YouTube
function ytUrlInfo(url) {
  try {
    const u = new URL(url);
    let host = u.hostname.replace('www.', '').replace('m.', '');

    if (host === 'youtu.be') {
      const id = u.pathname.slice(1);
      if (id) return { type: 'video', id };
    }

    if (host === 'youtube.com' || host === 'music.youtube.com') {
      const listId = u.searchParams.get('list');
      const vId    = u.searchParams.get('v');

      if (u.pathname === '/playlist' && listId) return { type: 'playlist', id: listId };
      if (vId) return { type: 'video', id: vId, listId: listId || null };
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/')[2];
        if (id) return { type: 'video', id };
      }
    }
    return null;
  } catch(e) { return null; }
}

function tocarYoutubeUrl(url, salvar) {
  const info = ytUrlInfo(url);
  if (!info) { toast('Link do YouTube inválido.', 'e'); return; }

  let embedUrl;
  if (info.type === 'playlist') {
    embedUrl = 'https://www.youtube.com/embed/videoseries?list=' + info.id + '&autoplay=1&rel=0&modestbranding=1';
  } else {
    embedUrl = 'https://www.youtube.com/embed/' + info.id + '?autoplay=1&rel=0&modestbranding=1';
    if (info.listId) embedUrl += '&list=' + info.listId;
  }

  tocarYoutubeEmbed(embedUrl, null);

  if (salvar && url) {
    salvarYoutubeLink(url, info.type);
    $('yt-url-input').value = '';
  }
}

function salvarYoutubeLink(url, type) {
  try {
    const saved = JSON.parse(localStorage.getItem(YT_SAVED_KEY) || '[]');
    if (saved.find(s => s.url === url)) return;
    const icons = { video: '🎵', playlist: '📋' };
    saved.unshift({ url, type, icon: icons[type] || '🎵', data: new Date().toLocaleDateString('pt-BR') });
    if (saved.length > 20) saved.pop();
    localStorage.setItem(YT_SAVED_KEY, JSON.stringify(saved));
    renderYtSaved();
    toast('⭐ Salvo nos favoritos!');
  } catch(e) { console.error(e); }
}

function renderYtSaved() {
  const list = $('yt-saved-list'); if (!list) return;
  const saved = JSON.parse(localStorage.getItem(YT_SAVED_KEY) || '[]');
  list.innerHTML = '';
  if (!saved.length) {
    list.innerHTML = '<div class="yt-empty-saved"><span>🎵</span><p>Nenhum link salvo ainda.<br/>Cole um link e toque para salvar.</p></div>';
    return;
  }
  saved.forEach((item, i) => {
    const card = document.createElement('div');
    card.className = 'yt-saved-card';
    const label = item.type === 'playlist' ? 'playlist' : 'vídeo';
    card.innerHTML =
      '<span class="yt-saved-icon">' + item.icon + '</span>' +
      '<div class="yt-saved-info">' +
        '<div class="yt-saved-type">' + label + '</div>' +
        '<div class="yt-saved-url">' + item.url.replace('https://www.youtube.com/', '').replace('https://youtu.be/', '') + '</div>' +
      '</div>' +
      '<div class="yt-saved-btns">' +
        '<button class="yt-saved-play" title="Tocar">▶</button>' +
        '<button class="yt-saved-del" title="Remover">✕</button>' +
      '</div>';
    card.querySelector('.yt-saved-play').addEventListener('click', () => tocarYoutubeUrl(item.url, false));
    card.querySelector('.yt-saved-del').addEventListener('click', () => {
      const all = JSON.parse(localStorage.getItem(YT_SAVED_KEY) || '[]');
      all.splice(i, 1);
      localStorage.setItem(YT_SAVED_KEY, JSON.stringify(all));
      renderYtSaved();
      toast('Removido.', 'i');
    });
    card.addEventListener('click', e => {
      if (e.target.classList.contains('yt-saved-play') || e.target.classList.contains('yt-saved-del')) return;
      tocarYoutubeUrl(item.url, false);
    });
    list.appendChild(card);
  });
}

// ── STATS DO PERFIL ──────────────────────────────────────────
async function carregarStatsPerfil() {
  try {
    const snap = await getDocs(query(collection(db,'historico_treinos'),where('usuario_id','==',S.user.uid)));
    const docs = snap.docs.map(d => d.data()).filter(d => d.tipo_treino !== '🚪 Check-out');
    const totalKcal  = docs.reduce((a, d) => a + (d.kcal || 0), 0);
    const totalMin   = docs.reduce((a, d) => a + (d.duracao_minutos || 0), 0);
    const h = Math.floor(totalMin / 60), m = totalMin % 60;
    const el1 = $('p-kcal');  if (el1) el1.textContent = totalKcal > 0 ? totalKcal.toLocaleString('pt-BR') : '—';
    const el2 = $('p-tempo'); if (el2) el2.textContent = totalMin > 0 ? (h > 0 ? h + 'h ' + m + 'min' : m + 'min') : '—';
  } catch(e) { console.error(e); }
}

// ── BOTTOM NAV ───────────────────────────────────────────────
$$('.ni').forEach(btn => {
  btn.addEventListener('click', async () => {
    const tab = btn.dataset.tab;
    S.activeTab = tab;
    localStorage.setItem('gymos_last_tab', tab);   // persiste entre sessões
    $$('.ni').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    if      (tab === 'treino')    { show(S.checkinOk ? 'sel' : 'checkin'); }
    else if (tab === 'montar')    { show('montar');  showL(); await carregaMontar(); hideL(); }
    else if (tab === 'aparelhos') { show('ap');      showL(); await carregaAps();   hideL(); }
    else if (tab === 'relatorio') { show('rel');     showL(); await carregaRel();   hideL(); }
    else if (tab === 'musica')    { show('musica');  initDeezer(); }
    else if (tab === 'perfil')    { show('perfil'); carregarPerfil(); carregarStatsPerfil(); }
  });
});

// ── Do Deezer para o YouTube: filas da biblioteca convertida ──
function renderDzYtSets() {
  const wrap = $('dz-yt-sets');
  if (!wrap || !window.DEEZER_YT) return;
  wrap.innerHTML = '';
  window.DEEZER_YT.forEach(set => {
    const card = document.createElement('div');
    card.className = 'deezer-preset-card';
    card.innerHTML =
      '<div class="deezer-preset-cover">▶️</div>' +
      '<div class="deezer-preset-info"><div class="deezer-preset-name"></div>' +
      '<div class="deezer-preset-sub">' + set.faixas.length + ' músicas no YouTube</div></div>' +
      '<button class="deezer-preset-btn">▶</button>';
    card.querySelector('.deezer-preset-name').textContent = set.nome;
    card.addEventListener('click', () => {
      tocarFilaYoutube(set.faixas.map(f => f.id), set.nome);
    });
    wrap.appendChild(card);
  });
}

function tocarFilaYoutube(ids, titulo) {
  if (!ids || !ids.length) return;
  pararDeezer();
  pararYoutube();
  const container  = $('yt-iframe-container');
  const wrap       = $('yt-player-wrap');
  const nowPlaying = $('yt-now-playing');
  const ytUrl = 'https://www.youtube.com/watch?v=' + ids[0];

  container.innerHTML =
    '<div id="yt-api-slot"></div>' +
    '<div class="yt-controls">' +
      '<button id="yt-btn-prev" class="yt-ctl-btn" title="Voltar">⏮</button>' +
      '<button id="yt-btn-toggle" class="yt-ctl-btn yt-ctl-main" title="Pausar ou tocar">⏸</button>' +
      '<button id="yt-btn-next" class="yt-ctl-btn" title="Avançar">⏭</button>' +
      '<div class="yt-prog-wrap"><div class="yt-prog-track"><div id="yt-prog-fill" class="yt-prog-fill"></div></div>' +
      '<span id="yt-tempo" class="yt-tempo">0:00 / 0:00</span></div>' +
    '</div>' +
    '<div class="yt-player-actions">' +
      '<span class="yt-now-label">🎵 ' + titulo + ' (' + ids.length + ' músicas)</span>' +
      '<a href="' + ytUrl + '" target="_blank" class="btn-yt-abrir">Abrir no YouTube ↗</a>' +
    '</div>';

  nowPlaying.style.display = 'none';
  wrap.classList.remove('hidden');
  wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });

  carregarYtApi(() => {
    const slot = $('yt-api-slot');
    if (!slot) return;
    window._ytPlayer = new YT.Player('yt-api-slot', {
      width: '100%',
      height: '220',
      videoId: ids[0],
      playerVars: { autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1 },
      events: {
        onReady: e => { e.target.loadPlaylist(ids); },
        onStateChange: e => {
          const btn = $('yt-btn-toggle');
          if (btn) btn.textContent = (e.data === YT.PlayerState.PLAYING) ? '⏸' : '▶';
        }
      }
    });

    const btnToggle = $('yt-btn-toggle');
    if (btnToggle) btnToggle.addEventListener('click', () => {
      const p = window._ytPlayer;
      if (!p || !p.getPlayerState) return;
      if (p.getPlayerState() === YT.PlayerState.PLAYING) p.pauseVideo();
      else p.playVideo();
    });
    const btnNext = $('yt-btn-next');
    if (btnNext) btnNext.addEventListener('click', () => {
      const p = window._ytPlayer;
      if (p && p.nextVideo) p.nextVideo();
    });
    const btnPrev = $('yt-btn-prev');
    if (btnPrev) btnPrev.addEventListener('click', () => {
      const p = window._ytPlayer;
      if (p && p.previousVideo) p.previousVideo();
    });

    if (window._ytTimer) clearInterval(window._ytTimer);
    window._ytTimer = setInterval(() => {
      const p = window._ytPlayer;
      if (!p || !p.getCurrentTime || !p.getDuration) return;
      const atual = p.getCurrentTime() || 0;
      const total = p.getDuration() || 0;
      const fill = $('yt-prog-fill');
      if (fill) fill.style.width = (total > 0 ? (atual / total * 100) : 0) + '%';
      const tempo = $('yt-tempo');
      if (tempo) tempo.textContent = fmtTempo(atual) + ' / ' + fmtTempo(total);
    }, 500);
  });

  toast('🎵 Tocando!');
}
