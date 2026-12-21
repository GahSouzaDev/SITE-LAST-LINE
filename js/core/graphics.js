// GRÁFICOS / DESEMPENHO. Começa em AUTOMÁTICO: mede o FPS e sobe/desce o nível de qualidade sozinho (escala de renderização, sombras, partículas…).
// Tudo pode ser configurado à mão em CONFIGURAÇÕES → VÍDEO (predefinições Baixo/Médio/Alto/Ultra ou Personalizado). Salvo por dispositivo.
const KEY = 'lastline.gfx';
export const SHADOW_Q = { off: { on: false }, low: { on: true, res: 1024, ext: 40 }, med: { on: true, res: 2048, ext: 50 }, high: { on: true, res: 2048, ext: 70 }, ultra: { on: true, res: 4096, ext: 90 }, extreme: { on: true, res: 4096, ext: 130 } };
export const PRESETS = {
  vlow: { scale: 0.55, shadows: 'off', aa: false, clouds: false, particles: 0.3, view: 350, zq: 0, ctex: false, cneon: false },   // MUITO BAIXO: para PC fraco (igual ao nível mais leve do automático)
  low: { scale: 0.7, shadows: 'low', aa: false, clouds: false, particles: 0.4, view: 400, zq: 0, ctex: true, cneon: true },
  med: { scale: 0.85, shadows: 'med', aa: true, clouds: true, particles: 0.7, view: 900, zq: 1 },
  high: { scale: 1, shadows: 'high', aa: true, clouds: true, particles: 1, view: 1800, zq: 2 },
  ultra: { scale: 1.25, shadows: 'ultra', aa: true, clouds: true, particles: 1, view: 3000, zq: 2 },
  extreme: { scale: 1.6, shadows: 'extreme', aa: true, clouds: true, particles: 1.5, view: 4000, env: true, zq: 2 }   // EXTREMO: para PC potente — máxima resolução, sombras amplas e suaves, REFLEXOS do céu nos metais, mais partículas
};
// níveis do modo AUTOMÁTICO (0 = mais leve … 4 = mais bonito)
export const TIERS = [
  { scale: 0.55, shadows: 'off', aa: false, clouds: false, particles: 0.3, view: 350, zq: 0, ctex: false, cneon: false }, { scale: 0.7, shadows: 'low', aa: false, clouds: true, particles: 0.5, view: 600, zq: 0 },
  { scale: 0.85, shadows: 'med', aa: true, clouds: true, particles: 0.7, view: 1000, zq: 1 }, { scale: 1, shadows: 'high', aa: true, clouds: true, particles: 1, view: 1800, zq: 2 }, { scale: 1.2, shadows: 'ultra', aa: true, clouds: true, particles: 1, view: 3000, zq: 2 }
];
export const TIER_NAMES = ['Muito baixo', 'Baixo', 'Médio', 'Alto', 'Ultra'];
const AUTO_MAX = 3;   // nível INICIAL máximo pelo hardware (Alto); o Ultra só vem depois, se várias partidas mostrarem que sobra FPS
const AUTO_TOP = 4;   // teto do automático aprendendo partida a partida (Ultra)
const gpuName = () => { try { const c = document.createElement('canvas'), g = c.getContext('webgl') || c.getContext('experimental-webgl'); const e = g?.getExtension('WEBGL_debug_renderer_info'); const n = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; g?.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch { return ''; } };
// nível INICIAL pelo hardware (CPU, memória e placa de vídeo): placa integrada/fraca começa no Baixo, placa dedicada boa no Médio/Alto; depois o jogo mede o FPS de verdade
const detectTier = () => {
  const touch = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent), cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4, gpu = gpuName();
  if (/SwiftShader|llvmpipe|Basic Render|Software/i.test(gpu)) return 0;
  if (touch) return 1;
  let t = cores <= 4 || mem <= 2 ? 1 : 2;
  if (/RTX|GTX 1[0-9]{3}|GTX 16|RX [5-9][0-9]{2,3}|Arc A|Apple M|Radeon Pro/i.test(gpu)) t = cores <= 4 ? 2 : 3;
  else if (/Intel|UHD|HD Graphics|Iris|Vega \d+ Graphics|Radeon\(TM\) Graphics|Radeon Graphics|Mali|Adreno|PowerVR/i.test(gpu) && !/Arc A/i.test(gpu)) t = 1;
  return Math.min(AUTO_MAX, t);
};
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
// IMPRESSÃO DIGITAL DO HARDWARE: placa de vídeo + núcleos + memória. Se mudar (placa nova, outro PC com a mesma conta no navegador), o automático recomeça do zero.
let HW = null; const hwId = () => HW || (HW = [gpuName() || '?', navigator.hardwareConcurrency || 0, navigator.deviceMemory || 0].join('|'));
const saved = load();
export const autoReset = () => ({ tier: detectTier(), cap: AUTO_TOP, settled: false, autoV: 3, hw: hwId(), good: 0, bad: 0, raised: -1, hist: [] });   // escolher "Automático" de novo = medir tudo outra vez
const fresh = saved.autoV !== 3 || saved.hw !== hwId();   // autoV 3: o automático que aprende ENTRE partidas; hardware diferente = nova leitura
export const gfx = { preset: 'auto', fps: 0, meter: false, dmgNums: true, custom: { ...PRESETS.high }, ...saved, ...(fresh ? autoReset() : {}) };
const listeners = new Set(); export const onGfx = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export function setGfx(patch) { Object.assign(gfx, patch); try { localStorage.setItem(KEY, JSON.stringify(gfx)); } catch { /* ignora */ } for (const fn of listeners) fn(gfx); }
export function effective() {
  const base = gfx.preset === 'auto' ? TIERS[Math.max(0, Math.min(4, gfx.tier))] : gfx.preset === 'custom' ? gfx.custom : (PRESETS[gfx.preset] || PRESETS.high);
  const out = { ctex: true, cneon: true, ...PRESETS.high, ...base, fps: gfx.fps || 0 };
  if (gfx.charTex === 'on' || gfx.charTex === 'off') out.ctex = gfx.charTex === 'on'; if (gfx.charNeon === 'on' || gfx.charNeon === 'off') out.cneon = gfx.charNeon === 'on';   // ajustes à parte: valem em qualquer predefinição if (gfx.preset !== 'auto' && protectMul < 1) out.scale = Math.max(0.4, out.scale * protectMul);   /* proteção de FPS: resolução reduzida só enquanto o jogo engasga */
  return out;
}
// ---- ajuste automático (histerese: desce rápido quando engasga, sobe devagar quando sobra FPS) ----
let acc = 0, n = 0, cool = 10, good = 0, bad = 0, protectMul = 1, pLow = 0, pHigh = 0;   // cool: ignora os primeiros segundos (carregar o mapa sempre engasga)
// PROTEÇÃO DE FPS (predefinição manual: Baixo/Médio/Alto/Ultra/Personalizado): se o FPS cair muito (ex.: dentro de prédio/torre, com zumbis perto), a resolução baixa sozinha em passos de 12% (nunca abaixo de 55%) e volta devagar quando o FPS sobra.
// Só mexe na RESOLUÇÃO (nada de recompilar sombras/shaders), então não gera travadinha.
function protect(dt) {
  acc += dt; n++; if (acc < 1.5) return false; const fps = n / acc, goal = gfx.fps ? Math.min(gfx.fps, 60) : 60; acc = 0; n = 0; if (document.hidden || fps < 3) return false;
  if (fps < Math.min(goal * 0.55, 32) ) { pLow++; pHigh = 0; if (pLow >= 2 && protectMul > 0.55) { protectMul = Math.max(0.55, protectMul * 0.88); pLow = 0; return true; } }
  else if (fps >= goal * 0.92) { pHigh++; pLow = 0; if (pHigh >= 5 && protectMul < 1) { protectMul = Math.min(1, protectMul * 1.1); pHigh = 0; return true; } }
  else { pLow = 0; pHigh = 0; }
  return false;
}
// AUTOMÁTICO INTELIGENTE (um único nível, sem ficar pulando):
//  • começa pelo nível que o HARDWARE aguenta (placa de vídeo/núcleos/memória) e guarda a "impressão digital" dele;
//  • DURANTE a partida só MEDE o FPS (nada de trocar o nível: cada troca recompila sombras e dá travada) — a única exceção é o jogo ficar injogável (< metade da meta por 15 s);
//  • NO FIM de cada partida avalia o FPS dela: partida ruim desce 1 nível; 3 partidas seguidas com FPS sobrando sobem 1 nível;
//  • se subiu e a partida seguinte foi ruim, volta e aquele nível vira o TETO (não tenta de novo): assim não fica alternando Alto↔Ultra;
//  • trocou de placa de vídeo/PC: recomeça a leitura do zero.
let samples = [], skip = 10, panic = 0, panicked = false;
export function autoTick(dt) {
  if (gfx.preset !== 'auto') return protect(dt); acc += dt; n++; if (acc < 1) return false;
  const fps = n / acc, goal = gfx.fps ? Math.min(gfx.fps, 60) : 60; acc = 0; n = 0; if (document.hidden || fps < 3) return false;
  if (skip > 0) { skip--; return false; }   // os primeiros segundos sempre engasgam (carregando o mapa)
  samples.push(fps); if (samples.length > 3600) samples.shift();
  if (fps < goal * 0.5 && gfx.tier > 0 && !panicked) { if (++panic >= 15) { panic = 0; panicked = true; samples = []; skip = 8; setGfx({ tier: gfx.tier - 1, good: 0, bad: 0, raised: -1 }); return true; } } else panic = 0;   // injogável: desce 1 nível já (no máximo uma vez por partida)
  return false;
}
const pct = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };
// chamado quando a partida ACABA (saiu dela). Devolve true se o nível mudou (vale a partir da próxima partida).
export function autoMatchEnd() {
  const S = samples; samples = []; skip = 10; panic = 0; panicked = false; acc = 0; n = 0;
  if (gfx.preset !== 'auto' || S.length < 45) return false;   // partida curta demais (menos de ~1 min medido) não conta
  const goal = gfx.fps ? Math.min(gfx.fps, 60) : 60, med = pct(S, 0.5), lo = pct(S, 0.1), t = gfx.tier, cap = Math.min(AUTO_TOP, gfx.cap ?? AUTO_TOP);
  const hist = [...(gfx.hist || []), { t, med: Math.round(med), lo: Math.round(lo) }].slice(-10);
  let p = { hist, settled: true };
  if ((med < goal * 0.93 || lo < goal * 0.6) && t > 0) {   // partida RUIM
    const bad = (gfx.bad || 0) + 1, hard = med < goal * 0.75 || gfx.raised === t;   // muito ruim, ou acabou de subir para este nível: desce já
    if (hard || bad >= 2) p = { ...p, tier: t - 1, bad: 0, good: 0, raised: -1, cap: gfx.raised === t ? t - 1 : cap };
    else p = { ...p, bad, good: 0 };
  } else if (lo >= goal * 0.95 && t < cap) {   // partida com FPS sobrando o tempo todo
    const good = (gfx.good || 0) + 1;
    p = good >= 3 ? { ...p, tier: t + 1, good: 0, bad: 0, raised: t + 1 } : { ...p, good, bad: 0 };
  } else p = { ...p, good: 0, bad: 0, raised: lo >= goal * 0.95 ? -1 : gfx.raised };   // meio-termo: fica onde está (FPS sobrando no nível novo = passou no teste)
  const changed = p.tier != null && p.tier !== t; setGfx(p); return changed;
}
export const lastFps = { v: 0 };
