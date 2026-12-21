/* MOVIMENTO DAS PERNAS/TRONCO a partir de clipes do Mixamo (convertidos em rotações por osso, sem modelo nem pele).
   Só mexe em coxa, canela, tronco (somado) e altura do quadril; os BRAÇOS e a MÃO NA ARMA (ajuste de mãos, IK, mira) continuam 100% do sistema de sempre.
   Sem o arquivo (ou com ?mx=0), tudo funciona como antes. */
import * as THREE from 'three';

/* LIGADO para todos. Desliga só para teste/comparação com ?mx=0 na página (ou localStorage.mx='0'). */
const ON = (() => { try { return !/[?&]mx=0\b/.test(location.search) && localStorage.getItem('mx') !== '0'; } catch { return true; } })();
let CL = null, loading = false;
function load() {
  if (!ON || CL || loading) return; loading = true;
  fetch('/js/player/mxclips.json').then(r => r.json()).then(j => {
    for (const k in j) { const c = j[k]; if (k === 'apex') continue; c.mean = c.h.reduce((a, b) => a + b, 0) / c.h.length; }
    /* ANDAR DE LADO: o Rifle Side Step anda para a DIREITA e o Pistol Strafe para a ESQUERDA (medido no Blender); o outro lado é o espelho */
    if (j.sideR) { j.sideRR = j.sideR; j.sideLR = mirror(j.sideR); } if (j.sideP) { j.sideLP = j.sideP; j.sideRP = mirror(j.sideP); }
    for (const k of ['sideRR', 'sideLR', 'sideLP', 'sideRP']) { const c = j[k]; if (c) c.mean = c.h.reduce((a, b) => a + b, 0) / c.h.length; }
    for (const k of ['idleR', 'idleP']) { const c = j[k]; let t = 0; for (let i = 0; i < c.n; i++) t += leanOf(c.sp[i * 4], c.sp[i * 4 + 3]); c.lean0 = t / c.n; }
    CL = j;
  }).catch(() => { loading = false; });
}
export const mxEnabled = ON;
load();   /* baixa os clipes já na tela de carregamento do início (antes da primeira partida) */
/* espelho esquerda↔direita: troca as pernas e inverte a rotação em relação ao plano do meio do corpo (X = lado no Mixamo): (x, y, z, w) → (x, -y, -z, w) */
function mirror(c) {
  const m = (a) => { const o = new Array(a.length); for (let i = 0; i < a.length; i += 4) { o[i] = a[i]; o[i + 1] = -a[i + 1]; o[i + 2] = -a[i + 2]; o[i + 3] = a[i + 3]; } return o; };
  return { n: c.n, fps: c.fps, h: c.h.slice(), tL: m(c.tR), tR: m(c.tL), sL: m(c.sR), sR: m(c.sL), sp: m(c.sp) };
}
const SIDE_RATE = { R: 1.5, P: 1.0 };   /* ritmo do passo de lado em relação ao do andar (o Side Step do Mixamo tem passo curto; mais rápido que isso fica frenético) */

const _a = new THREE.Quaternion(), _b = new THREE.Quaternion(), _c = new THREE.Quaternion(), _I = new THREE.Quaternion();
/* amostra o clipe (ciclo 0..1) em um osso, interpolando entre quadros */
function sample(out, c, bone, u) {
  const n = c.n, f = ((u % 1) + 1) % 1 * n, i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f), d = c[bone];
  _a.set(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]); _b.set(d[j * 4], d[j * 4 + 1], d[j * 4 + 2], d[j * 4 + 3]);
  return out.copy(_a).slerp(_b, t);
}
function sampleH(c, u, abs) { const n = c.n, f = ((u % 1) + 1) % 1 * n, i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f); return c.h[i] + (c.h[j] - c.h[i]) * t - (abs || c.mean); }
const leanOf = (x, w) => 2 * Math.atan2(x, w);   /* só a inclinação para frente/trás do tronco (rotação em X); a torção e o giro de lado ficam por conta da pose de mira do jogo */
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const BONES = ['tL', 'tR', 'sL', 'sR', 'sp'];
const _q = {}; for (const k of BONES) _q[k] = new THREE.Quaternion();
const _c2 = {}; for (const k of BONES) _c2[k] = new THREE.Quaternion();
const _p = new THREE.Quaternion(), _r = new THREE.Quaternion();

/* aplica no rig. ph = fase do passo do jogo (2π = um ciclo completo); bobK = 0 parado .. 1 andando; pistol = arma curta na mão */
export function applyMotion(rig, ph, spd, sgn, bobK, pistol, crouch = 0, air = false, dt = .016, lat = 0, kneel = 0, fire = false) {
  load(); if (!CL) return false;
  const sfx = pistol ? 'P' : 'R', idle = CL['idle' + sfx];
  const ti = performance.now() / 1000 * idle.fps / idle.n, ui = ti % 1, back_ = sgn < 0, u = back_ ? -ph / (2 * Math.PI) : ph / (2 * Math.PI), wr = sm(2.0, 3.8, spd);
  /* PLANTAR / DESARMAR A BOMBA: ajoelha com a pose "Kneel" do Mixamo (entra em ~0,3 s e levanta suave no fim) */
  const kst = rig.hips.userData.mxk || (rig.hips.userData.mxk = { w: 0 }); kst.w += (kneel - kst.w) * Math.min(1, dt * (kneel > kst.w ? 7 : 5));
  const cw = Math.max(sm(.1, .9, crouch), kst.w);
  /* em pé */
  const walk = CL['walk' + sfx], run = CL['run' + sfx], back = CL['back' + sfx];
  const Q = {}, QC = {}; let h = 0, hc = 0;
  /* lado: lat = quanto do movimento é para a direita (+) ou esquerda (−); na diagonal mistura com o andar de frente/trás */
  const st0 = rig.hips.userData.mxs || (rig.hips.userData.mxs = { u: 0, lph: ph, w: 0 });
  { let d = ph - st0.lph; d = ((d % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; st0.lph = ph; st0.u += Math.abs(d) / (2 * Math.PI) * SIDE_RATE[sfx]; }
  st0.w += (sm(.35, .9, Math.abs(lat)) - st0.w) * Math.min(1, dt * 10);
  const side = st0.w > .001 && bobK > .001 ? CL[(lat >= 0 ? 'sideR' : 'sideL') + sfx] : null, sw = side ? st0.w : 0, us = st0.u;
  for (const k of BONES) {
    Q[k] = _q[k]; sample(Q[k], idle, k, ui);
    if (bobK > .001) { if (back_) sample(_p, back, k, u); else { sample(_p, walk, k, u); sample(_r, run, k, u); _p.slerp(_r, wr); } if (sw) { sample(_r, side, k, us); _p.slerp(_r, sw); } Q[k].slerp(_p, bobK); }
  }
  h = sampleH(idle, ui) * (1 - bobK); if (bobK > .001) h += ((back_ ? sampleH(back, u) : sampleH(walk, u) * (1 - wr) + sampleH(run, u) * wr) * (1 - sw) + (sw ? sampleH(side, us) * sw : 0)) * bobK;
  if (cw > .001) {   /* agachado: ajoelhado parado / andar agachado, misturado pela quantidade de agachamento */
    const kn = CL['kneel' + sfx], cwk = CL[(back_ ? 'cback' : 'cwalk') + sfx];
    for (const k of BONES) { QC[k] = _c2[k]; sample(QC[k], kn, k, (performance.now() / 1000 * kn.fps / kn.n) % 1); if (bobK > .001) { sample(_p, cwk, k, u); QC[k].slerp(_p, bobK); } Q[k].slerp(QC[k], cw); }
    hc = sampleH(kn, 0, idle.mean) * (1 - bobK) + (bobK > .001 ? sampleH(cwk, u, idle.mean) * bobK : 0);
    h = h * (1 - cw) + (hc) * cw;
  }
  /* ATIRANDO / MIRANDO: some a inclinação do tronco e o sobe-e-desce do quadril (a arma fica firme, sem ir para posições aleatórias); volta suave depois. As pernas continuam andando */
  const fst = rig.hips.userData.mxf || (rig.hips.userData.mxf = { w: 0 }); fst.w += ((fire ? 1 : 0) - fst.w) * Math.min(1, dt * (fire ? 22 : 3.5));
  const still = fst.w * (1 - cw);   // ajoelhado/agachado mantém a altura do clipe (senão o corpo flutuaria)
  /* NO AR: pernas na pose de salto do Mixamo (suave entrando e saindo) */
  const st = rig.hips.userData.mx || (rig.hips.userData.mx = { a: 0 }); st.a += ((air ? 1 : 0) - st.a) * Math.min(1, dt * (air ? 14 : 9));
  if (st.a > .002) { const A = CL.apex; for (const k of BONES) { _p.set(A[k][0], A[k][1], A[k][2], A[k][3]); Q[k].slerp(_p, st.a); } h *= 1 - st.a; }
  rig.tL.quaternion.copy(Q.tL); rig.tR.quaternion.copy(Q.tR); rig.sL.quaternion.copy(Q.sL); rig.sR.quaternion.copy(Q.sR);
  /* tronco: soma só a INCLINAÇÃO do Mixamo (menos a da pose parada) por cima da pose do jogo */
  /* (nunca para TRÁS: os clipes de andar de frente, de costas e de lado com fuzil jogavam o tronco ~12–17° para trás, o que ninguém faz andando; correr e agachar mantêm a inclinação para frente) */
  { const q = Q.sp, a = Math.max(0, (leanOf(q.x, q.w) - idle.lean0) * .7) * (1 - fst.w); rig.spine.rotation.x += a; }
  rig.hips.position.y = rig.hips.userData.y + h * (1 - .85 * still) * (rig.hips.userData.y / .897);
  return true;
}
