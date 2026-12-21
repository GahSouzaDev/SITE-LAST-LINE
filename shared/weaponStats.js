import { ARSENAL_BY_ID } from './arsenalData.js';

// Converte as estatísticas do Arsenal (a/b/e/m/r/c/rc/mo/ac/nz/rl) em números de jogabilidade
// (metros, radianos, ms) e aplica ACESSÓRIOS com trade-offs:
//   pente estendido: +30% balas, recarga +12%, mobilidade −4 pts · tambor: +70%, recarga +35%, mobilidade −12 pts
//   silenciador: ruído ×0,3, dano ×0,95, alcance ×0,95, recuo ×0,9 · freio: recuo ×0,8, ruído ×1,1 · compensador: recuo ×0,7
//   laser: precisão +10% no quadril, mas revela quem atira (ruído de luz — atrai zumbis)
export const SHOT_PELLET_MUL = 0.92;                // escopetas: cada balim causa 8% menos dano (o total só aparece de PERTO, com o cone aberto)
export const SHOTGUN_DMG_MUL = 4 / 3;              // TODAS as escopetas: +1/3 de dano (o dobro, dez/2026, ficou exagerado)
export const RANGE_SCALE = 0.2;                     // unidades do Arsenal -> metros do jogo
export const MAG_OPTS = { 0: { cap: 1, reload: 1, mob: 0 }, 1: { cap: 1.3, reload: 1.12, mob: 0.04 }, 2: { cap: 1.7, reload: 1.35, mob: 0.12 } };   // mais realista: estendido +30%, tambor +70% (antes +50% / +150%)
export const MUZZLE_OPTS = { def: {}, supp: { noise: 0.3, dmg: 0.95, range: 0.95, recoil: 0.9 }, brake: { recoil: 0.8, noise: 1.1 }, comp: { recoil: 0.7 } };
export const SWAP_MS = { sniper: 650, lmg: 700, shotgun: 550, rifle: 450, energy: 450, smg: 350, pistol: 250, dual: 400, special: 500 };
// TROCA RÁPIDA: as armas de FERROLHO (as mesmas de BOLT_MS) cortam o ciclo do ferrolho trocando de arma e voltando (Q, Q). O custo é o tempo de troca (swapMs).
export const SWAP_CANCEL = new Set(['sniper', 'scout', 'amr', 'hunter', 'santa', 'mosquete', 'dragao', 'cangaco']);

function deriveRaw(id, att = {}, st = null) {
  const w = ARSENAL_BY_ID[id];
  if (!w) return null;
  const s = st || w.st, fx = w.fx;
  const mag = MAG_OPTS[att.mag | 0] || MAG_OPTS[0];
  const mu = MUZZLE_OPTS[att.tip || 'def'] || {};
  const continuous = s.r >= 2000;
  const rpm = continuous ? 800 : s.r;
  const scope = ['sniper', 'dmr'].includes(id);
  const tight = id === 'aa12' ? 0.8 : 1;   /* AA-12: chumbo mais fechado */
  const hip = (0.006 + (1 - s.ac) * 0.05 * (s.p > 1 ? 0.55 : 1) + (s.p > 1 ? 0.04 : 0)) * tight;   /* escopeta no quadril: cone ABERTO — o chumbo só junta de perto (ver SHOT_PELLET_MUL) */
  const ads = ((scope ? 0.0003 : 0.0015 + (1 - s.ac) * 0.01) + (s.p > 1 ? 0.027 : 0)) * tight;
  const recoilMul = mu.recoil ?? 1;
  const dmgMul = mu.dmg ?? 1;
  const rangeMul = mu.range ?? 1;
  return {
    dmg: s.a * dmgMul * (id === 'aa12' ? 1.15 : 1) * (s.p > 1 ? SHOT_PELLET_MUL : 1), dmgMin: s.b * dmgMul * (id === 'aa12' ? 1.15 : 1) * (s.p > 1 ? SHOT_PELLET_MUL : 1),
    head: id === 'sniper' || id === 'dmr' ? 2.5 : s.p > 1 ? 1.4 : 2.0,
    rpm, auto: !fx.semi && !fx.charge && !fx.rocket && !fx.burst,
    mag: Math.round(s.c * (w.cls === 'lmg' ? Math.min(mag.cap, 1.25) : mag.cap)),   // metralhadora já tem pente enorme: acessório rende no máx. +25%
     reserve: w.cls === 'launcher' ? Math.min(s.c * 4, 4) : s.c * 4,   // lança-foguetes: no máx. 4 foguetes de reserva (nunca infinito)
    reloadMs: Math.round(s.rl * mag.reload * 1000),
    swapMs: SWAP_MS[w.cls] ?? 450,
    falloff: [s.e * RANGE_SCALE * rangeMul, s.m * RANGE_SCALE * rangeMul, Math.max(0.08, s.b / s.a)],
    range: s.m * RANGE_SCALE * rangeMul,
    pellets: s.p || 1,
    spread: { hip, ads, move: 0.002 + (1 - s.ac) * 0.006, air: 0.03, crouch: 0.7, bloom: s.rc * 0.004 },
    recoil: { v: s.rc * 0.022 * recoilMul, h: s.rc * 0.008 * recoilMul, recover: s.rc > 0.7 ? 5 : 7 },
    mobility: Math.max(0.05, s.mo - mag.mob),                  // 0..1 — vira multiplicador de velocidade
    speedMul: 0.7 + 0.3 * Math.max(0.05, s.mo - mag.mob),
    noise: s.nz * (mu.noise ?? 1) * RANGE_SCALE * 0.6,          // raio (m) em que zumbis/jogadores ouvem o tiro
    swapCancel: SWAP_CANCEL.has(id),
    fx: { tracer: fx.beam || id === 'crimson' ? 'beam' : 'bullet', color: fx.col || 0xffc860, tr: fx.tr || 0xffe4a3, big: fx.big || att.tip === 'brake', supp: fx.supp || att.tip === 'supp', tip: att.tip || 'def', beam: fx.beam, flame: fx.flame, charge: fx.charge, rocket: fx.rocket, burst: fx.burst || 0, bi: fx.bi || 0, spin: fx.spin || 0, oh: fx.oh || id === 'crimson', cd: fx.cd || 0 }
  };
}

// ===== BALANCEAMENTO: as armas de uma MESMA classe ficam mais parecidas (variação de atributos ~40% menor). =====
// A diferença entre armas continua existindo (e os acessórios continuam mudando o desempenho), só sem extremos absurdos.
const K = 0.6, _mean = {};
const NUM = (d) => ({ range: d.range, reloadMs: d.reloadMs, speedMul: d.speedMul, hip: d.spread.hip, ads: d.spread.ads, rv: d.recoil.v, rh: d.recoil.h, dps: d.dmg * d.rpm * (d.pellets || 1) });
function classMean(cls) {
  if (_mean[cls]) return _mean[cls]; const rows = Object.values(ARSENAL_BY_ID).filter((w) => w.cls === cls).map((w) => NUM(deriveRaw(w.id, {}))), m = {};
  for (const k of Object.keys(rows[0])) m[k] = rows.reduce((a, r) => a + r[k], 0) / rows.length; return (_mean[cls] = m);
}
// as MÉDIAS de cada classe são calculadas UMA vez, com os números originais (antes de qualquer ajuste do ADMIN): mexer numa arma não muda as outras sem querer
for (const c of new Set(Object.values(ARSENAL_BY_ID).map((w) => w.cls))) classMean(c);
export function deriveWeapon(id, att = {}) {
  const w = ARSENAL_BY_ID[id]; if (!w) return deriveRaw(id, att);
  const out = balanced(id, att, w.pristine || null);
  if (w.ov?.size) {   // AJUSTADO NO ADMIN: o atributo ajustado é o número que vale no jogo (acessórios continuam por cima dele)
    const raw = deriveRaw(id, att), o = w.ov, mu = MUZZLE_OPTS[att.tip || 'def'] || {};
    if (o.has('a')) out.dmg = Math.max(1, Math.round(w.st.a * (mu.dmg ?? 1)));
    if (o.has('b')) out.dmgMin = Math.max(1, Math.round(w.st.b * (mu.dmg ?? 1)));
    if (o.has('r')) { out.rpm = raw.rpm; out.auto = raw.auto; }
    if (o.has('c')) { out.mag = raw.mag; out.reserve = raw.reserve; }
    if (o.has('rl')) out.reloadMs = raw.reloadMs;
    if (o.has('mo')) { out.mobility = raw.mobility; out.speedMul = raw.speedMul; }
    if (o.has('ac')) out.spread = { ...raw.spread };
    if (o.has('rc')) { out.recoil = { ...raw.recoil }; out.spread = { ...out.spread, bloom: raw.spread.bloom }; }
    if (o.has('e') || o.has('m')) { out.range = raw.range; out.falloff = [Math.min(raw.falloff[0], raw.range), raw.range, raw.falloff[2]]; }
    out.dmgMin = Math.min(out.dmgMin, out.dmg);
    if (out.falloff) out.falloff = [out.falloff[0], out.falloff[1], Math.max(0.08, out.dmgMin / out.dmg)];
  }
  return out;
}
// valores EFETIVOS sem nenhum ajuste (é o “padrão” que o painel ADMIN mostra: os mesmos números que o jogo e o Arsenal usam)
export function baseEffective(id) {
  const w = ARSENAL_BY_ID[id], st = w.pristine || w.st, d = balanced(id, {}, st);
  return { a: d.dmg, b: d.dmgMin, e: Math.round(d.falloff[0] / RANGE_SCALE), m: Math.round(d.range / RANGE_SCALE), r: st.r >= 2000 ? st.r : Math.round(d.rpm), c: d.mag, rc: st.rc, mo: st.mo, ac: st.ac, rl: Math.round(d.reloadMs / 10) / 100 };
}
function balanced(id, att, st) {
  const raw = deriveRaw(id, att, st), base = deriveRaw(id, {}, st), w = ARSENAL_BY_ID[id];
  const m = classMean(w.cls), b = NUM(base), r = NUM(raw), comp = {};
  for (const k of Object.keys(b)) { const c = m[k] + (b[k] - m[k]) * K; comp[k] = b[k] ? c * (r[k] / b[k]) : r[k]; }       // base comprimida × efeito dos acessórios
  // dano: comprime o DPS da classe sem mexer na cadência (ferrolho continua lento e forte; semiautomática continua rápida e mais fraca)
  const f = Math.max(0.72, Math.min(1.4, comp.dps / (r.dps || 1))), out = { ...raw, spread: { ...raw.spread }, recoil: { ...raw.recoil } };
  const sg = w.cls === 'shotgun' ? SHOTGUN_DMG_MUL : 1;   // escopetas: +1/3 de dano (balim cheio e mínimo)
  out.dmg = Math.max(1, Math.round(raw.dmg * f * sg)); out.dmgMin = Math.max(1, Math.round(raw.dmgMin * f * sg)); out.range = comp.range; if (raw.falloff) out.falloff = [raw.falloff[0] * comp.range / (raw.range || 1), comp.range, raw.falloff[2]];
  out.reloadMs = Math.round(comp.reloadMs); out.speedMul = comp.speedMul; out.spread.hip = comp.hip; out.spread.ads = comp.ads; out.recoil.v = comp.rv; out.recoil.h = comp.rh;
  return out;
}

// RECARGA POR CARTUCHO (só escopetas de bombeada/uma a uma): o tempo depende de QUANTAS balas faltam. Atirou 1 e recarregou 1 = rápido; vazia = recarga completa.
// As demais armas trocam o pente: tempo fixo, tanto faz quantas balas faltem. (Double-barrel, serrada e AA-12 também trocam tudo de uma vez.)
export const PER_SHELL = new Set(['shotgun', 'pump', 'spas', 'bulldog', 'champ', 'confete', 'tucano', 'piranha']);
export const SHELL_BASE_MS = 300;   // engatilhar/abrir o carregador antes da 1ª bala
export function reloadMsFor(id, def, mag) {
  if (!def) return 0; const full = def.reloadMs || 0; if (!PER_SHELL.has(id) || !(def.mag > 1)) return full;
  const miss = Math.max(1, Math.min(def.mag, def.mag - (mag | 0))), per = Math.max(120, (full - SHELL_BASE_MS) / def.mag); return Math.round(SHELL_BASE_MS + per * miss);
}

// Quantos cartuchos já entraram quando o jogador interrompe a recarga cartucho a cartucho (atirar no meio da recarga, como nos FPS de verdade).
export function shellsLoaded(id, def, mag, elapsedMs) {
  if (!def || !PER_SHELL.has(id) || !(def.mag > 1)) return 0; const n = Math.max(1, def.mag - (mag | 0)), total = reloadMsFor(id, def, mag), per = Math.max(60, (total - SHELL_BASE_MS) / n);
  return Math.max(0, Math.min(n, Math.floor((elapsedMs - SHELL_BASE_MS) / per)));
}
