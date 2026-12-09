// Junta Airbnb, Booking e OLX num unico docs/data.json.
// - Usa o arquivo mais recente de cada site (cada um pode ter data diferente).
// - Decide a cidade pela localizacao.
// - Junta o mesmo imovel de sites diferentes (fotos parecidas ou mesmo lugar com mesmo numero de quartos).
// - Guarda historico de precos em dados/historico.json.
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';
import { CIDADES, VIAGEM, DIR_DADOS, RAIZ, hoje } from './config.mjs';

const lerJSON = (f, padrao) => { try { return JSON.parse(fs.readFileSync(f)); } catch { return padrao; } };

// ---------- 1. ultimo arquivo de cada site ----------
function ultimo(nome) {
  const dias = fs.readdirSync(DIR_DADOS).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse();
  for (const d of dias) {
    const f = path.join(DIR_DADOS, d, nome + '.json');
    const linhas = lerJSON(f, null);
    if (Array.isArray(linhas) && linhas.length > 20) return { dia: d, linhas };
  }
  return { dia: null, linhas: [] };
}
const fonte = { a: ultimo('airbnb'), b: ultimo('booking'), o: ultimo('olx') };
for (const f of Object.values(fonte)) { const vistos = new Set(); f.linhas = f.linhas.filter(l => l && l.id && !vistos.has(l.id) && vistos.add(l.id)); }

// ---------- 2. cidade pela localizacao ----------
const rad = x => x * Math.PI / 180;
const distKm = (a, b, c, d) => { const x = rad(d - b) * Math.cos(rad((a + c) / 2)), y = rad(c - a); return Math.sqrt(x * x + y * y) * 6371; };
function cidadePorLocal(lat, lng) {
  if (lat < -23.70 && lat > -24.0 && lng > -45.385) return 'ilhabela';
  let melhor = null, dm = 1e9;
  for (const c of CIDADES) { if (c.id === 'ilhabela') continue; const d = distKm(lat, lng, c.lat, c.lng); if (d < dm) { dm = d; melhor = c.id; } }
  return dm < 32 ? melhor : null;
}
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const OLX_CIDADE = { 'ubatuba': 'ubatuba', 'caraguatatuba': 'caragua', 'ilhabela': 'ilhabela', 'bertioga': 'bertioga', 'guaruja': 'guaruja', 'santos': 'santos',
  'sao vicente': 'santos', 'praia grande': 'praiagrande', 'mongagua': 'mongagua', 'itanhaem': 'itanhaem', 'peruibe': 'peruibe' };
const SAO_SEBASTIAO = [['juque', 'juquehy'], ['barra do una', 'juquehy'], ['barra do sahy', 'juquehy'], ['sahy', 'juquehy'], ['baleia', 'juquehy'], ['boraceia', 'juquehy'],
  ['maresias', 'maresias'], ['pauba', 'maresias'], ['boicucanga', 'maresias'], ['camburi', 'maresias'], ['santiago', 'maresias'], ['toque toque', 'maresias']];

// ---------- 3. registros por site ----------
const imoveis = [];
for (const l of fonte.a.linhas) {
  const c = cidadePorLocal(l.lat, l.lng); if (!c || !l.total) continue;
  imoveis.push({ k: 'a' + l.id, s: 'a', c, lat: l.lat, lng: l.lng, aprox: 0, bairro: l.bairro, nome: l.nome, tipo: l.tipo, quartos: l.quartos, camas: l.camas,
    nota: l.nota, aval: l.aval, total: l.total, fotos: l.fotos || [], extra: l.preferido ? 'Preferido dos hóspedes' : '',
    url: `https://www.airbnb.com.br/rooms/${l.id}?adults=${VIAGEM.adultos}&check_in=${VIAGEM.checkin}&check_out=${VIAGEM.checkout}` });
}
for (const l of fonte.b.linhas) {
  const c = cidadePorLocal(l.lat, l.lng); if (!c || !l.total) continue;
  if (l.quartos && l.quartos < VIAGEM.quartos) continue;
  imoveis.push({ k: 'b' + l.id, s: 'b', c, lat: l.lat, lng: l.lng, aprox: 0, bairro: '', nome: l.nome, tipo: 'Booking', quartos: l.quartos, camas: l.camas ? l.camas + (l.camas > 1 ? ' camas' : ' cama') : null,
    nota: l.nota, aval: l.aval, total: l.total, fotos: l.foto ? [l.foto] : [], extra: l.cancela ? 'Cancelamento grátis' : '',
    url: `https://www.booking.com/hotel/br/${l.id}.pt-br.html?checkin=${VIAGEM.checkin}&checkout=${VIAGEM.checkout}&group_adults=${VIAGEM.adultos}&no_rooms=1&group_children=0` });
}
// centro de cada bairro, a partir dos anuncios do Airbnb (para posicionar a OLX)
const centroBairro = {};
for (const i of imoveis) if (i.s === 'a' && i.bairro) { const k = i.c + '|' + norm(i.bairro).replace(/^(balneario|jardim|praia|vila) (do |da |de )?/, ''); (centroBairro[k] = centroBairro[k] || []).push([i.lat, i.lng]); }
function localOlx(c, bairro, id) {
  const b = norm(bairro).replace(/^(balneario|jardim|praia|vila) (do |da |de )?/, '');
  let pts = centroBairro[c + '|' + b];
  if (!pts && b) { const k = Object.keys(centroBairro).find(x => x.startsWith(c + '|') && (x.includes(b) || b.includes(x.split('|')[1]))); pts = k && centroBairro[k]; }
  let lat, lng;
  if (pts) { lat = pts.reduce((s, p) => s + p[0], 0) / pts.length; lng = pts.reduce((s, p) => s + p[1], 0) / pts.length; }
  else { const cc = CIDADES.find(x => x.id === c); lat = cc.lat; lng = cc.lng; }
  // espalha um pouco para os pinos do mesmo bairro nao ficarem empilhados
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const ang = (h % 360) * Math.PI / 180, r = 0.0012 + ((h >> 9) % 100) / 100 * (pts ? 0.003 : 0.008);
  return [lat + Math.sin(ang) * r, lng + Math.cos(ang) * r, pts ? 1 : 2];
}
for (const l of fonte.o.linhas) {
  const cn = norm(l.cidade);
  let c = OLX_CIDADE[cn];
  if (cn === 'sao sebastiao') { const b = norm(l.bairro + ' ' + l.nome); c = (SAO_SEBASTIAO.find(([k]) => b.includes(k)) || [null, 'maresias'])[1]; }
  if (!c) continue;
  const [lat, lng, aprox] = localOlx(c, l.bairro, l.id);
  imoveis.push({ k: 'o' + l.id, s: 'o', c, lat, lng, aprox, bairro: l.bairro, nome: l.nome, tipo: l.tipo, quartos: l.quartos, camas: l.acomoda ? 'acomoda ' + l.acomoda : null,
    nota: null, aval: null, total: null, diaria: l.preco, fotos: l.fotos || [], arOlx: l.ar, extra: l.profissional ? 'Imobiliária' : 'Direto com o dono', url: l.url });
}

// ---------- 4. hash das fotos (para achar o mesmo imovel em sites diferentes) ----------
const ARQ_HASH = path.join(DIR_DADOS, 'hash_fotos.json');
const hashes = lerJSON(ARQ_HASH, {});
const miniatura = u => u.includes('muscache.com') ? u + '?im_w=320' : u.replace(/square\d+|max\d+/, 'square240');
const fotosParaHash = i => i.fotos.slice(0, i.s === 'b' ? 1 : 3);
const faltando = [...new Set(imoveis.flatMap(fotosParaHash))].filter(u => !(u in hashes));
if (faltando.length) {
  console.log('fotos novas para comparar:', faltando.length);
  const nav = await chromium.launch({ channel: 'chrome', headless: true });
  const pg = await nav.newPage();
  await pg.setContent('<canvas id=c width=9 height=8></canvas>');
  const fila = [...faltando]; let feitos = 0;
  async function trabalhador() {
    while (fila.length) {
      const u = fila.shift();
      try {
        const r = await fetch(miniatura(u), { signal: AbortSignal.timeout(15000) });
        if (!r.ok) { hashes[u] = null; continue; }
        const b64 = Buffer.from(await r.arrayBuffer()).toString('base64');
        hashes[u] = await pg.evaluate(async (b64) => {
          const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
          const bmp = await createImageBitmap(new Blob([bin]));
          const lado = Math.min(bmp.width, bmp.height), sx = (bmp.width - lado) / 2, sy = (bmp.height - lado) / 2;
          const cv = document.getElementById('c'), cx = cv.getContext('2d', { willReadFrequently: true });
          cx.drawImage(bmp, sx, sy, lado, lado, 0, 0, 9, 8);
          const d = cx.getImageData(0, 0, 9, 8).data, g = [];
          for (let i = 0; i < 72; i++) g.push(d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11);
          let h = '';
          for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h += g[y * 9 + x] > g[y * 9 + x + 1] ? '1' : '0';
          return BigInt('0b' + h).toString(16).padStart(16, '0');
        }, b64);
      } catch { hashes[u] = null; }
      if (++feitos % 150 === 0) { fs.writeFileSync(ARQ_HASH, JSON.stringify(hashes)); console.log('  fotos', feitos, '/', faltando.length); }
    }
  }
  await Promise.all(Array.from({ length: 8 }, trabalhador));
  await nav.close();
  fs.writeFileSync(ARQ_HASH, JSON.stringify(hashes));
}
const bits = h => BigInt('0x' + h);
// foto quase lisa (toda branca, toda escura) nao serve para comparar
const util = h => { if (!h) return false; const n = [...BigInt('0x' + h).toString(2)].filter(c => c === '1').length; return n >= 10 && n <= 54; };
const hamming = (x, y) => { let v = bits(x) ^ bits(y), n = 0; while (v) { n += Number(v & 1n); v >>= 1n; } return n; };

// ---------- 5. agrupar o mesmo imovel ----------
const pai = imoveis.map((_, i) => i);
const raiz = i => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
const unir = (i, j) => { pai[raiz(i)] = raiz(j); };
const palavras = s => new Set(norm(s).split(' ').filter(w => w.length > 3));
const parecido = (a, b) => { const A = palavras(a), B = palavras(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size); };
let porFoto = 0, porLocal = 0;
const pares = [];
for (let i = 0; i < imoveis.length; i++) for (let j = i + 1; j < imoveis.length; j++) {
  const A = imoveis[i], B = imoveis[j];
  if (A.s === B.s || A.c !== B.c) continue;
  if (A.quartos && B.quartos && Math.abs(A.quartos - B.quartos) > 1) continue;
  let melhorH = 99;
  for (const fa of fotosParaHash(A)) { if (!util(hashes[fa])) continue; for (const fb of fotosParaHash(B)) if (util(hashes[fb])) melhorH = Math.min(melhorH, hamming(hashes[fa], hashes[fb])); }
  if (melhorH <= 5) { pares.push([melhorH, i, j, 'foto']); continue; }
  if (A.s !== 'o' && B.s !== 'o' && A.quartos === B.quartos) {
    const d = distKm(A.lat, A.lng, B.lat, B.lng), p = parecido(A.nome, B.nome);
    const nums = x => new Set((norm(x).match(/\b\d{1,4}\b/g) || []).filter(n => !/^(100|150|200|250|300|50|80)$/.test(n)));
    const na = nums(A.nome), nb = nums(B.nome), numDif = na.size && nb.size && ![...na].some(n => nb.has(n));
    if (d < 0.12 && p >= 0.6 && !numDif) pares.push([10 + d * 20 + (1 - p) * 5, i, j, 'local']);
  }
}
// aceita do par mais certo para o menos certo; cada grupo tem no maximo um anuncio de cada site
pares.sort((x, y) => x[0] - y[0]);
const sitesDo = imoveis.map(im => new Set([im.s]));
for (const [, i, j, tipo] of pares) {
  const ri = raiz(i), rj = raiz(j);
  if (ri === rj) continue;
  if ([...sitesDo[ri]].some(x => sitesDo[rj].has(x))) continue;
  pai[ri] = rj; for (const x of sitesDo[ri]) sitesDo[rj].add(x);
  tipo === 'foto' ? porFoto++ : porLocal++;
}
const grupos = {};
imoveis.forEach((im, i) => (grupos[raiz(i)] = grupos[raiz(i)] || []).push(im));

// ---------- 6. historico de precos ----------
const ARQ_HIST = path.join(DIR_DADOS, 'historico.json');
const hist = lerJSON(ARQ_HIST, {});
for (const im of imoveis) {
  const v = im.total || im.diaria; if (!v) continue;
  const dia = fonte[im.s].dia;
  const h = (hist[im.k] = hist[im.k] || {});
  h[dia] = v;
}
fs.writeFileSync(ARQ_HIST, JSON.stringify(hist));
function variacao(k) {
  const h = hist[k]; if (!h) return null;
  const dias = Object.keys(h).sort(); if (dias.length < 2) return null;
  const atual = h[dias[dias.length - 1]];
  for (let i = dias.length - 2; i >= 0; i--) if (h[dias[i]] !== atual) return { de: h[dias[i]], dia: dias[i] };
  return null;
}

// ---------- 7. curadoria (notas escritas a mao) ----------
const curadoria = lerJSON(path.join(RAIZ, 'curadoria.json'), {});

// ---------- 8. saida ----------
const ordemFonte = { a: 0, b: 1, o: 2 };
const saida = [];
for (const g of Object.values(grupos)) {
  g.sort((x, y) => ordemFonte[x.s] - ordemFonte[y.s]);
  const comLocal = g.find(x => x.s === 'b') || g.find(x => x.s === 'a') || g[0];
  const principal = g.find(x => x.s === 'a') || g.find(x => x.s === 'b') || g[0];
  const ofertas = g.map(x => {
    const v = variacao(x.k);
    return { s: x.s, k: x.k, nome: x.nome, total: x.total, diaria: x.diaria || null, url: x.url, nota: x.nota, aval: x.aval, extra: x.extra, ...(v ? { antes: v.de } : {}) };
  }).sort((x, y) => (x.total || 9e9) - (y.total || 9e9));
  const melhor = ofertas.find(o => o.total) || null;
  const nota = g.map(x => curadoria[x.k]).find(Boolean) || null;
  const fotos = [...new Set(g.flatMap(x => x.fotos))].slice(0, 8);
  saida.push({
    id: principal.k, c: comLocal.c, lat: +comLocal.lat.toFixed(5), lng: +comLocal.lng.toFixed(5), aprox: comLocal.aprox || 0,
    nome: principal.nome, tipo: principal.tipo === 'Booking' ? (g.find(x => x.s !== 'b') || {}).tipo || 'Casa ou apartamento' : principal.tipo,
    bairro: g.map(x => x.bairro).find(Boolean) || '', quartos: principal.quartos || g.map(x => x.quartos).find(Boolean) || null,
    camas: g.map(x => x.camas).find(c => c && !/^acomoda/.test(c)) || g.map(x => x.camas).find(Boolean) || null,
    fotos, preco: melhor ? melhor.total : null, ofertas, ...(nota ? { nota } : {}), ...(g.some(x => x.arOlx) ? { arOlx: 1 } : {}),
  });
}
const mediana = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const cidades = CIDADES.map(c => {
  const p = saida.filter(x => x.c === c.id && x.preco).map(x => x.preco);
  return { id: c.id, nome: c.nome, lat: c.lat, lng: c.lng, zoom: c.zoom, n: saida.filter(x => x.c === c.id).length, min: p.length ? Math.min(...p) : null, med: mediana(p) };
});
const status = lerJSON(path.join(DIR_DADOS, fonte.a.dia || '', 'airbnb_status.json'), {});
const dados = {
  gerado: new Date().toISOString(), viagem: VIAGEM,
  fontes: { a: fonte.a.dia, b: fonte.b.dia, o: fonte.o.dia }, airbnbQuando: status.quando || null,
  cidades, imoveis: saida,
};
fs.mkdirSync(path.join(RAIZ, 'docs'), { recursive: true });
fs.writeFileSync(path.join(RAIZ, 'docs', 'data.json'), JSON.stringify(dados));
const multi = saida.filter(x => new Set(x.ofertas.map(o => o.s)).size > 1).length;
console.log(`imoveis ${saida.length} (anuncios ${imoveis.length}); em mais de um site: ${multi} (foto ${porFoto}, local ${porLocal})`);
console.log('fontes', dados.fontes, 'tamanho', (fs.statSync(path.join(RAIZ, 'docs', 'data.json')).size / 1024).toFixed(0) + ' KB');
for (const c of cidades) console.log(c.id.padEnd(12), String(c.n).padStart(4), c.min, c.med);
