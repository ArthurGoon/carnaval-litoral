// Junta Airbnb, Booking e OLX e gera o site:
//   docs/dados/resumo.json      cidades, carnaval de cada uma, top 5 do dia
//   docs/dados/<cidade>.json    imoveis da cidade
// Tambem: agrupa o mesmo imovel de sites diferentes, guarda historico de precos,
// avalia as camas para a familia e escolhe os candidatos para o detalhes.mjs ler as camas.
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';
import { CIDADES, VIAGEM, DIR_DADOS, RAIZ, TETO } from './config.mjs';

const lerJSON = (f, padrao) => { try { return JSON.parse(fs.readFileSync(f)); } catch { return padrao; } };
const CARNAVAL = lerJSON(path.join(RAIZ, 'carnaval.json'), {});
const DETALHES = lerJSON(path.join(DIR_DADOS, 'detalhes.json'), {});
const CURADORIA = lerJSON(path.join(RAIZ, 'curadoria.json'), {});
const CLIMA = lerJSON(path.join(RAIZ, 'clima.json'), { cidades: {} }).cidades;

// ---------- 1. ultimo arquivo de cada site ----------
function ultimo(nome) {
  const dias = fs.readdirSync(DIR_DADOS).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse();
  for (const d of dias) {
    const linhas = lerJSON(path.join(DIR_DADOS, d, nome + '.json'), null);
    if (Array.isArray(linhas) && linhas.length > 20) return { dia: d, linhas };
  }
  return { dia: null, linhas: [] };
}
const fonte = { a: ultimo('airbnb'), b: ultimo('booking'), o: ultimo('olx') };
const VALIDADE = 21;
for (const [k, f] of Object.entries(fonte)) {
  if (f.dia && (Date.now() - new Date(f.dia + 'T12:00:00').getTime()) / 864e5 > VALIDADE) { console.log(`${k}: dados de ${f.dia} vencidos (mais de ${VALIDADE} dias), fora do site`); f.linhas = []; f.vencido = f.dia; f.dia = null; }
}
for (const f of Object.values(fonte)) { const vistos = new Set(); f.linhas = f.linhas.filter(l => l && l.id && !vistos.has(l.id) && vistos.add(l.id)); }

// ---------- 2. geografia ----------
const rad = x => x * Math.PI / 180;
const distKm = (a, b, c, d) => { const x = rad(d - b) * Math.cos(rad((a + c) / 2)), y = rad(c - a); return Math.sqrt(x * x + y * y) * 6371; };
function cidadePorLocal(lat, lng) {
  if (lat < -23.70 && lat > -24.0 && lng > -45.385) return 'ilhabela';
  let melhor = null, dm = 1e9;
  for (const c of CIDADES) {
    if (c.id === 'ilhabela') continue;
    const [sla, slo, nla, nlo] = c.caixa;
    if (lat >= sla && lat <= nla && lng >= slo && lng <= nlo) return c.id;
    const d = distKm(lat, lng, c.lat, c.lng); if (d < dm) { dm = d; melhor = c.id; }
  }
  return dm < 20 ? melhor : null;
}
function kmCarnaval(c, lat, lng) {
  const pts = (CARNAVAL[c] || {}).pontos || [];
  let m = null; for (const p of pts) { const d = distKm(lat, lng, p.lat, p.lng); if (m == null || d < m) m = d; }
  return m == null ? null : Math.round(m * 10) / 10;
}
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const OLX_CIDADE = { 'ubatuba': 'ubatuba', 'caraguatatuba': 'caragua', 'ilhabela': 'ilhabela', 'bertioga': 'bertioga', 'guaruja': 'guaruja', 'santos': 'santos',
  'sao vicente': 'santos', 'praia grande': 'praiagrande', 'mongagua': 'mongagua', 'itanhaem': 'itanhaem', 'peruibe': 'peruibe' };
const SAO_SEBASTIAO = [['juque', 'juquehy'], ['barra do una', 'juquehy'], ['barra do sahy', 'juquehy'], ['sahy', 'juquehy'], ['baleia', 'juquehy'], ['boraceia', 'juquehy'],
  ['maresias', 'maresias'], ['pauba', 'maresias'], ['boicucanga', 'maresias'], ['camburi', 'maresias'], ['santiago', 'maresias'], ['toque toque', 'maresias']];

// ---------- 3. camas: cabe a familia? ----------
// O que eles querem: 2 quartos com cama de casal (pais; Arthur e Carol) e as outras 2 pessoas em camas de solteiro.
//   otimo: 2 quartos de casal + outro quarto com cama de casal ou 2 de solteiro (as duas meninas juntas ou separadas)
//   bom:   2 quartos de casal + as outras 2 em beliche, solteiro no quarto de um casal, sofa-cama ou colchoes
function contarCamas(txt) {
  const c = { casal: 0, solteiro: 0, beliche: 0, sofa: 0, colchao: 0 };
  for (const parte of (txt || '').split(',')) {
    const n = +((parte.match(/(\d+)/) || [])[1] || 1), p = norm(parte);
    if (/infantil|berco/.test(p)) continue;
    if (/casal|queen|king|dupla|double|grande/.test(p)) c.casal += n;
    else if (/solteiro|single|individual/.test(p)) c.solteiro += n;
    else if (/beliche|bunk/.test(p)) c.beliche += n;
    else if (/sofa/.test(p)) c.sofa += n;
    else if (/colch|futon|rede/.test(p)) c.colchao += n;
  }
  return c;
}
function avaliarCamas(quartos) {
  const dorm = quartos.filter(q => /quarto|suite|dormit/.test(norm(q.nome))).map(q => contarCamas(q.camas));
  if (!dorm.length) return null;
  const vagas = q => q.casal * 2 + q.solteiro + q.beliche * 2;
  const total = dorm.reduce((s, q) => s + vagas(q), 0);
  // os quartos dos casais sao os de casal com menos solteiros (sobra mais solteiro para os outros)
  const comCasal = dorm.map((q, i) => [q, i]).filter(([q]) => q.casal > 0).sort((a, b) => a[0].solteiro - b[0].solteiro || vagas(a[0]) - vagas(b[0]));
  if (comCasal.length >= 2) {
    const usados = new Set([comCasal[0][1], comCasal[1][1]]);
    const outros = dorm.filter((_, i) => !usados.has(i));
    if (outros.reduce((s, q) => s + q.solteiro, 0) >= 2 || outros.some(q => q.casal > 0)) return 'otimo';
    const resto = outros.reduce((s, q) => s + q.solteiro + q.beliche * 2, 0) + comCasal[0][0].solteiro + comCasal[1][0].solteiro;
    const extrasB = quartos.map(q => contarCamas(q.camas)).reduce((s, q) => s + q.sofa * 2 + q.colchao, 0);
    if (resto + extrasB >= 2) return 'bom';
  }
  const extras = quartos.map(q => contarCamas(q.camas)).reduce((s, q) => s + q.sofa + q.colchao, 0);
  if (total >= 6 || total + extras >= 6) return 'apertado';
  return 'nao';
}

// camas pela descricao, quando a pagina nao lista por quarto. Conservador: usa o maior numero citado de cada tipo.
const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5 };
function camasDoTexto(trechos) {
  if (!trechos || !trechos.length) return null;
  const t = trechos.map(norm).join(' . ');
  const maior = re => { let m = 0; for (const x of t.matchAll(re)) m = Math.max(m, +(NUM[x[1]] || x[1])); return m; };
  const casal = maior(/\b(\d|uma|um|duas|dois|tres|quatro|cinco) (?:camas? )?(?:de )?(?:casal|queen|king|box casal)/g);
  const solteiro = maior(/\b(\d|uma|um|duas|dois|tres|quatro|cinco) (?:camas? )?(?:de )?solteiro/g);
  const sofa = /sofa ?camas?|bicama/.test(t), beliche = /beliche|treliche/.test(t);
  if (casal >= 3 || (casal >= 2 && solteiro >= 2)) return 'otimo';
  if (casal >= 2 && (sofa || beliche || solteiro >= 1)) return 'bom';
  return null;
}

// ar em todos os quartos, a partir dos trechos da descricao que falam de ar
const AR_SIM = [
  /(todos|todas|cada|os\s*\d|os\s*tr[eê]s|tr[eê]s|quatro|\d)\s*(os\s*)?(\d\s*)?(quartos|dormit[oó]rios|su[ií]tes|c[oô]modos|ambientes)\s*(s[aã]o\s*|possuem\s*|t[eê]m\s*|tem\s*|com\s*|c\/\s*)?[^.;]{0,30}(ar\b|ar[- ]?cond|split|climatizad)/i,
  /(ar[- ]?condicionado|ar[- ]?cond\.?|splits?)\s*(\([^)]*\)\s*)?(split\s*)?[^.;]{0,20}\b(em|nos|nas|para)\s+(todos|todas|cada|os|as)?\s*(os\s*|as\s*)?(\d|tr[eê]s)?\s*(quartos|dormit[oó]rios|su[ií]tes|c[oô]modos|ambientes)/i,
  /(quartos|su[ií]tes|dormit[oó]rios)\s+(todos\s+)?(climatizad|com\s+ar\b|com\s+ar[- ]?cond|com\s+split|c\/\s*ar)/i,
];
const AR_NAO = /(somente|apenas|s[oó]\s+(no|na|em)|exceto|menos\s+(no|na|um)|um\s+dos|1\s+dos|dois\s+dos|2\s+dos|no\s+quarto\s+(do\s+)?casal|na\s+su[ií]te\s+principal|ventilador\s+(nos|em)\s+(outros|demais))/i;
function arNosQuartos(det) {
  const tr = det.arTrechos || (det.arTrecho ? [det.arTrecho] : []);
  const nao = tr.find(t => AR_NAO.test(t) && /(quarto|su[ií]te|dormit)/i.test(t));
  if (nao) return { ok: false, txt: nao };
  const sim = tr.find(t => AR_SIM.some(r => r.test(t)));
  if (sim) return { ok: true, txt: sim };
  return { ok: null, txt: tr.find(t => /(quarto|su[ií]te|dormit)/i.test(t)) || tr[0] || '' };
}

// apartamento (ou condominio) e mais seguro
const SEGURO = t => /apartamento|condom[ií]nio|flat|cobertura|loft/i.test(t || '');
const SEGURO_NOME = n => { const x = norm(n || '').replace(/[^a-z0-9 ]/g, ' '); return /\b(apto|apt|ap|apartamento|cobertura|flat)\b/.test(x) && !/\b(casa|sobrado|chale)\b/.test(x); };

// ---------- 3b. arredores (OpenStreetMap): bares, restaurantes, pracas e praia ----------
const OSM = lerJSON(path.join(DIR_DADOS, 'osm.json'), null);
const grade = {};
const CEL = 0.01;
if (OSM) for (const [tipo, pts] of Object.entries({ b: OSM.bares, c: OSM.comida, p: OSM.pracas, m: OSM.praia, k: OSM.costa || [] }))
  for (const [la, ln] of pts) { const k = Math.floor(la / CEL) + ':' + Math.floor(ln / CEL); ((grade[k] = grade[k] || { b: [], c: [], p: [], m: [], k: [] })[tipo]).push([la, ln]); }
function arredores(lat, lng) {
  if (!OSM) return null;
  const r = { bares: 0, comida: 0, pracas: 0, praia: null }; let costa = null;
  const gi = Math.floor(lat / CEL), gj = Math.floor(lng / CEL);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    const g = grade[(gi + a) + ':' + (gj + b)]; if (!g) continue;
    for (const [la, ln] of g.b) if (distKm(lat, lng, la, ln) <= 0.5) r.bares++;
    for (const [la, ln] of g.c) if (distKm(lat, lng, la, ln) <= 0.5) r.comida++;
    for (const [la, ln] of g.p) if (distKm(lat, lng, la, ln) <= 0.5) r.pracas++;
    for (const [la, ln] of g.m) { const d = distKm(lat, lng, la, ln); if (r.praia == null || d < r.praia) r.praia = d; }
    for (const [la, ln] of g.k) { const d = distKm(lat, lng, la, ln); if (costa == null || d < costa) costa = d; }
  }
  // praia desenhada como area vale mais; sem ela, usa a linha da costa
  if (r.praia == null) r.praia = costa;
  if (r.praia != null) r.praia = Math.round(r.praia * 1000 / 50) * 50;
  return r;
}
// 3 = muita coisa a pe, 2 = alguma coisa, 1 = quase nada
const nivelNoite = a => !a ? null : (a.bares >= 4 || a.comida >= 20) ? 3 : (a.bares >= 1 || a.comida >= 8) ? 2 : 1;

// ---------- 4. registros por site ----------
const imoveis = [];
for (const l of fonte.a.linhas) {
  const c = cidadePorLocal(l.lat, l.lng); if (!c || !l.total || l.total > TETO * 1.15) continue;
  const det = DETALHES[l.id];
  imoveis.push({ k: 'a' + l.id, s: 'a', c, lat: l.lat, lng: l.lng, aprox: 0, bairro: l.bairro, nome: l.nome, tipo: l.tipo, quartos: l.quartos, camas: l.camas,
    nota: l.nota, aval: l.aval, total: l.total, fotos: l.fotos || [], extra: l.preferido ? 'Preferido dos hóspedes' : '',
    seguro: SEGURO(l.tipo) || (l.tipo === 'Condomínio'), ar: det ? arNosQuartos(det) : null,
    det: det ? { quartos: det.quartos || [], sem: det.semSecao, beiraMar: det.beiraMar, novo: det.novo, camasTxt: det.camasTrechos } : null });
}
for (const l of fonte.b.linhas) {
  const c = cidadePorLocal(l.lat, l.lng); if (!c || !l.total || l.total > TETO * 1.15) continue;
  if (l.quartos && l.quartos < VIAGEM.quartos) continue;
  if (/^[2-9] /.test(l.tipo || '')) continue; // 2 ou 3 apartamentos separados: nao serve
  let det = null;
  if (Array.isArray(l.quartosCamas) && l.quartosCamas.length) det = { quartos: l.quartosCamas, sem: false };
  const tipoB = /apartamento|est[uú]dio/i.test(l.tipo || '') ? 'Apartamento' : /villa|vila/i.test(l.tipo || '') ? 'Casa' : /casa|chal/i.test(l.tipo || '') ? 'Casa' : (SEGURO_NOME(l.nome) ? 'Apartamento' : '');
  imoveis.push({ k: 'b' + l.id, s: 'b', c, lat: l.lat, lng: l.lng, aprox: 0, bairro: '', nome: l.nome, tipo: tipoB, seguro: tipoB === 'Apartamento', ar: l.ar ? { ok: null, txt: '', imovel: true } : null, quartos: l.quartos, camas: l.camas ? l.camas + (l.camas > 1 ? ' camas' : ' cama') : null,
    nota: l.nota, aval: l.aval, total: l.total, fotos: l.foto ? [l.foto] : [], extra: l.cancela ? 'Cancelamento grátis' : '', det });
}
const centroBairro = {};
const chaveBairro = b => norm(b).replace(/^(balneario|jardim|praia|vila) (do |da |de )?/, '');
for (const i of imoveis) if (i.s === 'a' && i.bairro) { const k = i.c + '|' + chaveBairro(i.bairro); (centroBairro[k] = centroBairro[k] || []).push([i.lat, i.lng]); }
function localOlx(c, bairro, id) {
  const b = chaveBairro(bairro);
  let pts = centroBairro[c + '|' + b];
  if (!pts && b) { const k = Object.keys(centroBairro).find(x => x.startsWith(c + '|') && (x.includes(b) || b.includes(x.split('|')[1]))); pts = k && centroBairro[k]; }
  let lat, lng;
  if (pts) { lat = pts.reduce((s, p) => s + p[0], 0) / pts.length; lng = pts.reduce((s, p) => s + p[1], 0) / pts.length; }
  else { const cc = CIDADES.find(x => x.id === c); lat = cc.lat; lng = cc.lng; }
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
    nota: null, aval: null, total: null, diaria: l.preco, fotos: l.fotos || [], arOlx: l.ar, extra: l.profissional ? 'Imobiliária' : 'Direto com o dono', url: l.url, det: null });
}
console.log('anuncios', imoveis.length, '(airbnb', fonte.a.linhas.length, 'booking', fonte.b.linhas.length, 'olx', fonte.o.linhas.length + ')');

// ---------- 5. hash das fotos ----------
const ARQ_HASH = path.join(DIR_DADOS, 'hash_fotos.json');
const hashes = lerJSON(ARQ_HASH, {});
const miniatura = u => u.includes('muscache.com') ? u + '?im_w=320' : u.replace(/(square|max)\d+(x\d+)?/, 'square240');
const fotosParaHash = i => i.fotos.slice(0, i.s === 'o' ? 3 : 1);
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
      if (++feitos % 300 === 0) { fs.writeFileSync(ARQ_HASH, JSON.stringify(hashes)); console.log('  fotos', feitos, '/', faltando.length); }
    }
  }
  await Promise.all(Array.from({ length: 8 }, trabalhador));
  await nav.close();
  fs.writeFileSync(ARQ_HASH, JSON.stringify(hashes));
}
const util = h => { if (!h) return false; const n = [...BigInt('0x' + h).toString(2)].filter(c => c === '1').length; return n >= 10 && n <= 54; };
const hamming = (x, y) => { let v = BigInt('0x' + x) ^ BigInt('0x' + y), n = 0; while (v) { n += Number(v & 1n); v >>= 1n; } return n; };

// ---------- 6. agrupar o mesmo imovel (no maximo um anuncio de cada site por grupo) ----------
const pai = imoveis.map((_, i) => i);
const raiz = i => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
const palavras = s => new Set(norm(s).split(' ').filter(w => w.length > 3));
const parecido = (a, b) => { const A = palavras(a), B = palavras(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size); };
const nums = x => new Set((norm(x).match(/\b\d{1,4}\b/g) || []).filter(n => !/^(100|150|200|250|300|50|80)$/.test(n)));
const porCidade = {};
imoveis.forEach((im, i) => ((porCidade[im.c] = porCidade[im.c] || { a: [], b: [], o: [] })[im.s].push(i)));
const pares = [];
function comparar(i, j) {
  const A = imoveis[i], B = imoveis[j];
  if (A.quartos && B.quartos && Math.abs(A.quartos - B.quartos) > 1) return;
  let h = 99;
  for (const fa of fotosParaHash(A)) { if (!util(hashes[fa])) continue; for (const fb of fotosParaHash(B)) if (util(hashes[fb])) h = Math.min(h, hamming(hashes[fa], hashes[fb])); }
  if (h <= 5) { pares.push([h, i, j, 'foto']); return; }
  if (A.s !== 'o' && B.s !== 'o' && A.quartos === B.quartos) {
    const d = distKm(A.lat, A.lng, B.lat, B.lng); if (d >= 0.12) return;
    const p = parecido(A.nome, B.nome), na = nums(A.nome), nb = nums(B.nome);
    const numDif = na.size && nb.size && ![...na].some(n => nb.has(n));
    if (p >= 0.6 && !numDif) pares.push([10 + d * 20 + (1 - p) * 5, i, j, 'local']);
  }
}
for (const g of Object.values(porCidade)) {
  for (const j of [...g.b, ...g.o]) for (const i of g.a) comparar(i, j);
  for (const j of g.o) for (const i of g.b) comparar(i, j);
}
pares.sort((x, y) => x[0] - y[0]);
const sitesDo = imoveis.map(im => new Set([im.s]));
let porFoto = 0, porLocal = 0;
for (const [, i, j, tipo] of pares) {
  const ri = raiz(i), rj = raiz(j);
  if (ri === rj || [...sitesDo[ri]].some(x => sitesDo[rj].has(x))) continue;
  pai[ri] = rj; for (const x of sitesDo[ri]) sitesDo[rj].add(x);
  tipo === 'foto' ? porFoto++ : porLocal++;
}
const grupos = {};
imoveis.forEach((im, i) => (grupos[raiz(i)] = grupos[raiz(i)] || []).push(im));

// ---------- 7. historico de precos ----------
const ARQ_HIST = path.join(DIR_DADOS, 'historico.json');
const hist = lerJSON(ARQ_HIST, {});
for (const im of imoveis) { const v = im.total || im.diaria; if (!v) continue; (hist[im.k] = hist[im.k] || {})[fonte[im.s].dia] = v; }
fs.writeFileSync(ARQ_HIST, JSON.stringify(hist));
function antes(k) {
  const h = hist[k]; if (!h) return null;
  const dias = Object.keys(h).sort(); if (dias.length < 2) return null;
  const atual = h[dias[dias.length - 1]];
  for (let i = dias.length - 2; i >= 0; i--) if (h[dias[i]] !== atual) return h[dias[i]];
  return null;
}

// ---------- 8. montar cada imovel ----------
const notaBoa = o => (o.s === 'a' && o.r >= 4.7 && o.a >= 5) || (o.s === 'b' && o.r >= 8.5 && o.a >= 5);
const encurtar = u => (u || '').replace('https://a0.muscache.com/im/pictures/', '~').replace('https://cf.bstatic.com/xdata/images/hotel/', '^').replace('https://img.olx.com.br/images/', '!');
const ordemFonte = { a: 0, b: 1, o: 2 };
const saida = [];
for (const g of Object.values(grupos)) {
  g.sort((x, y) => ordemFonte[x.s] - ordemFonte[y.s]);
  const local = g.find(x => x.s === 'b') || g.find(x => x.s === 'a') || g[0];
  const prin = g.find(x => x.s === 'a') || g.find(x => x.s === 'b') || g[0];
  const ofertas = g.map(x => {
    const o = { s: x.s, id: x.k.slice(1) };
    if (x.total) o.p = x.total; if (x.diaria) o.d = x.diaria; if (x.nota != null) o.r = x.nota; if (x.aval) o.a = x.aval; if (x.extra) o.x = x.extra;
    if (x.s === 'o') o.u = x.url.replace('https://sp.olx.com.br/', '');
    if (g.length > 1 && x.nome !== prin.nome) o.n = x.nome;
    const an = antes(x.k); if (an) o.an = an;
    return o;
  }).sort((x, y) => (x.p || 9e9) - (y.p || 9e9));
  const det = g.map(x => x.det).find(d => d && d.quartos && d.quartos.length) || g.map(x => x.det).find(Boolean) || null;
  const fit = det && det.quartos.length ? avaliarCamas(det.quartos) : null;
  const km = kmCarnaval(local.c, local.lat, local.lng);
  const nt = g.map(x => CURADORIA[x.k]).find(Boolean);
  const im = {
    id: prin.k, c: local.c, lat: +local.lat.toFixed(5), lng: +local.lng.toFixed(5), n: prin.nome,
    t: (g.find(x => x.s === 'a') || g.find(x => x.tipo) || {}).tipo || '', b: g.map(x => x.bairro).find(Boolean) || '',
    q: prin.quartos || g.map(x => x.quartos).find(Boolean) || null,
    cm: g.map(x => x.camas).find(c => c && !/^acomoda/.test(c)) || g.map(x => x.camas).find(Boolean) || null,
    f: [...new Set(g.flatMap(x => x.fotos))].slice(0, 6).map(encurtar), o: ofertas, km,
  };
  const melhor = ofertas.find(o => o.p); if (melhor) im.p = melhor.p;
  if (local.aprox) im.ap = local.aprox;
  if (fit) im.fit = fit;
  else {
    const ct = g.map(x => x.det && x.det.camasTxt).find(c => c && c.length);
    if (ct) { const f = camasDoTexto(ct); if (f) { im.fit = f; im.ft = 1; } const util = ct.filter(t => !/^\d+ camas?$/.test(t) && !/^[^·]+ · [^·]+ · \d+ quartos?/.test(t)); if (util.length) im.ct = util.slice(0, 4); }
  }
  if (det && det.quartos.length) im.qs = det.quartos.map(q => [q.nome, q.camas]);
  if (g.some(x => x.seguro)) im.sg = 1;
  // ar: 2 = anuncio diz que tem em todos os quartos; 1 = tem ar no imovel; -1 = anuncio diz que nao e em todos
  const ars = g.map(x => x.ar).filter(Boolean);
  const arSim = ars.find(a => a.ok === true), arNao = ars.find(a => a.ok === false);
  im.ar = arNao ? -1 : arSim ? 2 : (ars.length || g.some(x => x.s === 'a')) ? 1 : 0;
  const arTxt = (arNao || arSim || ars.find(a => a.txt) || {}).txt; if (arTxt) im.at = arTxt.slice(0, 180);
  if (det && det.beiraMar) im.bm = 1;
  const nv = g.map(x => x.det && x.det.novo).find(Boolean); if (nv) im.nv = nv;
  if (g.some(x => x.arOlx)) im.ao = 1;
  const viz = local.aprox ? null : arredores(local.lat, local.lng);
  if (viz) { im.nb = viz.bares; im.nc = viz.comida; im.np = viz.pracas; if (viz.praia != null && viz.praia <= 5000) im.pm = viz.praia; im.nn = nivelNoite(viz); }
  if (nt) im.nt = nt;
  im._boa = ofertas.some(notaBoa);
  saida.push(im);
}

// ---------- 9. nota da familia (0 a 100) e top do dia ----------
// Preco 30 + noite (centrinho e carnaval a pe) 25 + praia 15 + conforto (camas, ar, apartamento) 20 + qualidade 10.
const ALVO = 3500;
const VERSAO_SITE = (() => { try { return fs.readFileSync(path.join(RAIZ, 'docs', 'versao.txt'), 'utf8').trim(); } catch { return ''; } })();
const entre = (x, pts) => { if (x <= pts[0][0]) return pts[0][1]; for (let k = 1; k < pts.length; k++) if (x <= pts[k][0]) { const [a, va] = pts[k - 1], [b, vb] = pts[k]; return va + (vb - va) * (x - a) / (b - a); } return pts[pts.length - 1][1]; };
function notaFamilia(i) {
  if (!i.p) return null;
  const cv = CARNAVAL[i.c] || { passeio: 3 };
  const preco = entre(i.p, [[2500, 30], [3500, 24], [4500, 13], [6500, 0]]);
  // noite: bares e lanchonetes a ate 500 m (OpenStreetMap) + distancia ate a festa
  const centro = i.nb == null ? 4 : Math.min(15, i.nb * 2.5 + (i.nc || 0) * 0.5);
  const festa = i.km == null ? 0 : i.km <= 0.5 ? 10 : i.km <= 1 ? 8 : i.km <= 2 ? 4 : i.km <= 3 ? 2 : 0;
  const noite = centro + festa;
  // praia: distancia + quanto a praia e gostosa (passeio da cidade)
  const dist = i.pm == null ? (i.ap ? 4 : 0) : entre(i.pm, [[150, 11], [300, 10], [500, 8], [800, 6], [1200, 3], [2000, 0]]);
  const praia = dist + (cv.passeio - 1);
  const camas = { otimo: 8, bom: 6, apertado: 1, nao: 0 }[i.fit] ?? 3;
  const ar = i.ar === 2 ? 7 : i.ar === -1 ? 0 : i.ar === 1 ? 3 : 1;
  const conforto = camas + ar + (i.sg ? 5 : /casa|sobrado|chal/i.test(i.t || '') ? 0 : 2);
  // qualidade: nota dos hospedes, preferido, anuncio que fala em reformado ou novo
  const o = i.o.filter(x => x.a >= 3).map(x => x.s === 'b' ? x.r / 2 : x.r).sort((a, b) => b - a)[0];
  let qual = o == null ? 3 : entre(o, [[4.5, 1], [4.6, 3], [4.7, 5], [4.8, 7], [4.85, 8], [4.9, 9], [4.95, 10]]);
  if (i.o.some(x => /Preferido/.test(x.x || ''))) qual += 1;
  if (i.nv) qual += 2;
  qual = Math.min(10, qual);
  // chuva: tira ate 2 pontos das praias que mais chovem no carnaval
  const cl = CLIMA[i.c]; const chuva = cl ? Math.max(0, Math.min(2, (cl.diasForte - 1.5) * 2)) : 0;
  const partes = [preco, noite, praia, conforto, qual].map(v => Math.round(v));
  return { total: Math.max(0, Math.round(preco + noite + praia + conforto + qual - chuva)), partes };
}
for (const i of saida) { const n = notaFamilia(i); if (n) { i.nf = n.total; i.np5 = n.partes; } }
// Requisitos da familia. Preco e o criterio numero 1: entre os que cumprem tudo, do mais barato para o mais caro.
//   tr 1 = cumpre tudo; tr 2 = nada contra, mas falta confirmar algo (camas, ar por quarto...); tr 3 = falha em algo
function requisitos(i) {
  const falta = [], nao = [];
  if (i.fit === 'apertado' || i.fit === 'nao') nao.push('camas'); else if (!i.fit) falta.push('camas');
  if (i.ar === -1) nao.push('ar'); else if (i.ar !== 2) falta.push('ar');
  if (i.pm == null) falta.push('praia'); else if (i.pm > 1200) nao.push('praia');
  // noite pesa na ordem; so reprova quem fica longe da festa e sem nada por perto
  if (i.km != null && i.km > 4 && (i.nb || 0) + (i.nc || 0) < 3) nao.push('noite');
  const avaliado = i.o.filter(o => o.a >= 5);
  if (!avaliado.length) falta.push('nota');
  else if (!avaliado.some(o => o.s === 'b' ? o.r >= 8 : o.r >= 4.6)) nao.push('nota');
  if (!i.sg) nao.push('apartamento');
  return { falta, nao };
}
for (const i of saida) {
  if (!i.p) { i.tr = 3; continue; }
  const r = requisitos(i);
  i.tr = r.nao.length ? 3 : r.falta.length ? 2 : 1;
  if (r.falta.length) i.fl = r.falta;
  if (r.nao.length) i.vi = r.nao;
  // preco ponderado: o que for muito melhor (noite, praia, conforto, qualidade) pode passar na frente de um ate 10% mais barato
  const q = i.np5 ? (i.np5[1] + i.np5[2] + i.np5[3] + i.np5[4]) / 70 : 0.5;
  // cada coisa a confirmar pesa como 6% a mais no preco; quem falha em algo vai para o fim
  i.pe = Math.round(i.p * (1.10 - 0.20 * q) * (1 + 0.06 * r.falta.length));
}
const ordemPreco = (a, b) => (a.tr === 3) - (b.tr === 3) || a.pe - b.pe;
// achado: nao falha em nada e cabe no bolso (ate o valor do Rio)
for (const i of saida) if (i.tr <= 2 && i.p <= ALVO) i.ac = 1;
const cumpre = saida.filter(i => i.tr === 1).sort(ordemPreco);
const servem = saida.filter(i => i.tr <= 2).sort(ordemPreco);
const top5 = servem.slice(0, 5);
top5.forEach((i, k) => { i.top = k + 1; });
const top3 = {};
for (const c of CIDADES) {
  const l = servem.filter(i => i.c === c.id).slice(0, 3);
  top3[c.id] = l.map(i => i.id); l.forEach((i, k) => { i.tc = k + 1; });
}
const serveTop = i => i.tr === 1;

// ---------- 10. candidatos para o detalhes.mjs ----------
// Airbnb nao mostra camas nem o texto do ar na busca: abrimos a pagina dos que podem entrar no top.
const candidatos = new Set(Object.keys(CURADORIA).filter(k => k[0] === 'a').map(k => k.slice(1)));
saida.filter(i => i.p && (i.p <= 4500 || (i.sg && i.p <= 5500)) && i.o.some(o => o.s === 'a'))
  .sort((a, b) => a.p - b.p)
  .forEach(i => i.o.filter(o => o.s === 'a').forEach(o => candidatos.add(o.id)));
fs.writeFileSync(path.join(DIR_DADOS, 'candidatos.json'), JSON.stringify([...candidatos]));

// ---------- 11. saida ----------
const mediana = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const DOCS = path.join(RAIZ, 'docs', 'dados');
fs.mkdirSync(DOCS, { recursive: true });
const limpo = i => { const { _boa, ...r } = i; return r; };
const cidades = CIDADES.map(c => {
  const l = saida.filter(x => x.c === c.id), p = l.filter(x => x.p).map(x => x.p);
  fs.writeFileSync(path.join(DOCS, c.id + '.json'), JSON.stringify(l.map(limpo)));
  return { id: c.id, nome: c.nome, lat: c.lat, lng: c.lng, zoom: c.zoom, n: l.length, min: p.length ? Math.min(...p) : null, med: mediana(p),
    ate6: p.filter(v => v <= 6000).length, ate35: l.filter(x => x.p && x.p <= ALVO && x.sg).length, carnaval: CARNAVAL[c.id] || null, clima: CLIMA[c.id] || null, achados: l.filter(x => x.ac).length, cumprem: l.filter(x => x.tr === 1).length, servem: l.filter(x => x.tr <= 2).length, top3: top3[c.id] };
});
const status = lerJSON(path.join(DIR_DADOS, fonte.a.dia || '', 'airbnb_status.json'), {});
fs.writeFileSync(path.join(DOCS, 'resumo.json'), JSON.stringify({
  gerado: new Date().toISOString(), viagem: VIAGEM, teto: TETO, fontes: { a: fonte.a.dia, b: fonte.b.dia, o: fonte.o.dia }, vencidos: { b: fonte.b.vencido || null, o: fonte.o.vencido || null }, airbnbQuando: status.quando || null,
  cidades, top5: top5.map(limpo),
  achados: servem.slice(5, 35).filter(i => i.p <= 4500).map(limpo),
  confirmar: [],
  versao: VERSAO_SITE,
}));
const antigo = path.join(RAIZ, 'docs', 'data.json'); if (fs.existsSync(antigo)) fs.unlinkSync(antigo);
const multi = saida.filter(x => new Set(x.o.map(o => o.s)).size > 1).length;
const fits = saida.reduce((m, i) => (m[i.fit || '?'] = (m[i.fit || '?'] || 0) + 1, m), {});
console.log(`imoveis ${saida.length}; em mais de um site: ${multi} (foto ${porFoto}, local ${porLocal}); camas ${JSON.stringify(fits)}; candidatos ${candidatos.size}`);
console.log('achados ate 3500:', saida.filter(i => i.ac).length, '| servem:', servem.length, '| cumprem tudo:', cumpre.length, '| falta confirmar:', saida.filter(i => i.tr === 2).length, '| ate 3500 cumprem:', cumpre.filter(i => i.p <= ALVO).length);
console.log('top 5:\n  ' + top5.map(i => `pe${i.pe} ${i.nf} [${i.np5}] ${i.c} R$${i.p} ${i.t} ar${i.ar} ${i.fit} (${i.nb}b/${i.nc}r) praia${i.pm}m festa${i.km}km ${i.n}`).join('\n  '));
console.log('achados:', saida.filter(i => i.ac).length, saida.filter(i => i.ac).sort((a, b) => b.nf - a.nf).slice(0, 12).map(i => `${i.nf} ${i.c} R$${i.p} ${i.t}`).join(' | '));
console.log('servem pro top:', saida.filter(serveTop).length, '| ate 3500:', saida.filter(i => serveTop(i) && i.p <= ALVO).length, '| ar confirmado:', saida.filter(i => i.ar === 2).length, '| apto ate 3500:', saida.filter(i => i.sg && i.p <= ALVO).length);
for (const c of cidades) console.log(c.id.padEnd(12), String(c.n).padStart(5), c.min, c.med, 'ate6k', c.ate6);
