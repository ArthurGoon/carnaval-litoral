// Baixa do OpenStreetMap (Overpass) os bares, restaurantes, pracas e praias do litoral todo.
// Guarda em dados/osm.json e so baixa de novo depois de 14 dias.
// Uso: node robo/osm.mjs [--forcar]
import fs from 'fs';
import path from 'path';
import { DIR_DADOS } from './config.mjs';

const ARQ = path.join(DIR_DADOS, 'osm.json');
const forcar = process.argv.includes('--forcar');
try {
  const v = JSON.parse(fs.readFileSync(ARQ));
  if (!forcar && Date.now() - new Date(v.quando).getTime() < 14 * 864e5) { console.log('osm em dia', v.quando); process.exit(0); }
} catch {}

const BB = '-24.45,-47.15,-23.30,-44.75';
const consulta = (q) => `[out:json][timeout:180];(${q});out center;`;
const URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
async function overpass(q) {
  for (let volta = 0; volta < 3; volta++) for (const u of URLS) {
    if (volta) await new Promise(r => setTimeout(r, 30000));
    try {
      const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'carnaval-litoral/1.0' }, signal: AbortSignal.timeout(240000) });
      if (r.ok) return (await r.json()).elements;
      console.log(u, r.status);
    } catch (e) { console.log(u, e.message); }
  }
  throw new Error('Overpass indisponivel');
}
const ponto = e => e.lat != null ? [+e.lat.toFixed(5), +e.lon.toFixed(5)] : e.center ? [+e.center.lat.toFixed(5), +e.center.lon.toFixed(5)] : null;

// noite: bar, pub, balada; comida: restaurante, lanchonete, sorveteria, cafe; praca
const lugares = await overpass(consulta(
  `nwr["amenity"~"^(bar|pub|nightclub|biergarten|restaurant|cafe|ice_cream|fast_food)$"](${BB});` +
  `nwr["place"="square"](${BB});nwr["leisure"="park"]["name"~"[Pp]ra[cç]a"](${BB});`));
const bares = [], comida = [], pracas = [];
for (const e of lugares) {
  const p = ponto(e); if (!p) continue;
  const t = e.tags || {};
  if (/^(bar|pub|nightclub|biergarten)$/.test(t.amenity)) bares.push(p);
  else if (t.amenity) comida.push(p);
  else pracas.push(p);
}
// praia: vertices das areas de praia
const praiasEl = await overpass(`[out:json][timeout:180];way["natural"="beach"](${BB});out geom;`);
const praia = [];
for (const w of praiasEl) for (const g of w.geometry || []) praia.push([+g.lat.toFixed(5), +g.lon.toFixed(5)]);
// linha da costa: reserva para onde a praia nao esta desenhada como area
const costaEl = await overpass(`[out:json][timeout:180];way["natural"="coastline"](${BB});out geom;`);
const costa = [];
for (const w of costaEl) { const g = w.geometry || []; for (let k = 0; k < g.length; k++) {
  costa.push([+g[k].lat.toFixed(5), +g[k].lon.toFixed(5)]);
  // pontos a cada ~100 m entre os vertices, para a distancia nao errar em trechos retos longos
  const h = g[k + 1]; if (!h) continue; const passos = Math.floor(Math.hypot(h.lat - g[k].lat, h.lon - g[k].lon) / 0.001);
  for (let q = 1; q < passos; q++) costa.push([+(g[k].lat + (h.lat - g[k].lat) * q / passos).toFixed(5), +(g[k].lon + (h.lon - g[k].lon) * q / passos).toFixed(5)]);
} }
fs.writeFileSync(ARQ, JSON.stringify({ quando: new Date().toISOString(), bares, comida, pracas, praia, costa }));
console.log('osm: bares', bares.length, 'comida', comida.length, 'pracas', pracas.length, 'pontos de praia', praia.length, 'costa', costa.length);
