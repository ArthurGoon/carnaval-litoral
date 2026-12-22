// Clima no carnaval: historico de 01 a 20 de fevereiro dos ultimos 11 anos em cada praia (Open-Meteo, dados ERA5).
// Grava clima.json na raiz (muda pouco: rodar uma vez por ano).
// Uso: node robo/clima.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { CIDADES } from './config.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANOS = Array.from({ length: 11 }, (_, k) => 2015 + k);
let saida = { fonte: 'Open-Meteo (ERA5), 01 a 20 de fevereiro de 2015 a 2025', cidades: {} };
try { saida = JSON.parse(fs.readFileSync(path.join(RAIZ, 'clima.json'))); } catch {}

for (const c of CIDADES) {
  if (saida.cidades[c.id]) continue;
  const u = `https://archive-api.open-meteo.com/v1/archive?latitude=${c.lat}&longitude=${c.lng}&start_date=2015-02-01&end_date=2025-02-28` +
    '&daily=precipitation_sum,temperature_2m_max,temperature_2m_min,sunshine_duration&timezone=America%2FSao_Paulo';
  let j = null;
  for (let t = 0; t < 3 && !j; t++) {
    try { const r = await fetch(u, { signal: AbortSignal.timeout(60000) }); if (r.ok) j = await r.json(); else console.log(c.id, r.status); }
    catch (e) { console.log(c.id, e.message); }
    if (!j) await new Promise(r => setTimeout(r, 65000));
  }
  if (!j) continue;
  const d = j.daily, dias = [];
  d.time.forEach((t, k) => { const [a, m, dd] = t.split('-').map(Number); if (m === 2 && dd <= 20 && ANOS.includes(a)) dias.push(k); });
  const med = f => dias.reduce((s, k) => s + (d[f][k] ?? 0), 0) / dias.length;
  const frac = f => dias.filter(k => f(k)).length / dias.length;
  saida.cidades[c.id] = {
    chuvaDia: +med('precipitation_sum').toFixed(1),                          // mm por dia, em media
    diasChuva: +(7 * frac(k => d.precipitation_sum[k] >= 1)).toFixed(1),    // dias com chuva numa semana
    diasForte: +(7 * frac(k => d.precipitation_sum[k] >= 10)).toFixed(1),   // dias de chuva forte numa semana
    max: +med('temperature_2m_max').toFixed(0), min: +med('temperature_2m_min').toFixed(0),
    sol: +(med('sunshine_duration') / 3600).toFixed(1),                      // horas de sol por dia
  };
  console.log(c.id, JSON.stringify(saida.cidades[c.id]));
  await new Promise(r => setTimeout(r, 1500));
}
fs.writeFileSync(path.join(RAIZ, 'clima.json'), JSON.stringify(saida, null, 1));
