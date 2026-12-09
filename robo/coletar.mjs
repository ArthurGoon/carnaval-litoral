// Robo diario: coleta o Airbnb com o Chrome instalado (modo invisivel, sem disfarce).
// Se o site bloquear ou nao responder, a cidade fica sem dados novos e o site usa a ultima coleta boa.
// Busca no mapa de cada cidade, dividindo em faixas de preco ate caber tudo (o Airbnb mostra no maximo 15 paginas por busca).
// Uso: node robo/coletar.mjs [--cidades guaruja,maresias]
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import { CIDADES, VIAGEM, DIR_DADOS, TETO, hoje } from './config.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? a.concat([[x.slice(2), arr[i + 1]]]) : a), []));
const alvo = args.cidades ? CIDADES.filter(c => args.cidades.split(',').includes(c.id)) : CIDADES;
const dentroDoLitoral = (lat, lng) => lat < -23.2 && lat > -24.6 && lng > -47.3 && lng < -44.6;

function linhaAirbnb(r, cidade) {
  const d = r.demandStayListing || {};
  let id = null;
  try { id = Buffer.from(d.id || '', 'base64').toString().split(':')[1]; } catch {}
  const c = (d.location || {}).coordinate || {};
  const pl = (r.structuredDisplayPrice || {}).primaryLine || {};
  const txtPreco = pl.discountedPrice || pl.price || '';
  const total = +(txtPreco.replace(/[^\d]/g, '')) || null;
  const expl = JSON.stringify(r.structuredDisplayPrice || {});
  const noites = (expl.match(/(\d+) noites?/) || [])[1];
  const sc = JSON.stringify(r.structuredContent || {});
  const nota = (r.avgRatingLocalized || '').match(/([\d,]+)\s*\((\d+)\)/);
  return {
    id, cidade, lat: c.latitude, lng: c.longitude,
    tipo: (r.title || '').split(' ⋅ ')[0], bairro: (r.title || '').split(' ⋅ ')[1] || '',
    nome: (r.nameLocalized || {}).localizedStringWithTranslationPreference || r.subtitle || '',
    total, noites: noites ? +noites : null,
    quartos: +((sc.match(/(\d+) quartos?/) || [])[1]) || null,
    camas: (sc.match(/(\d+ camas?(?: de casal)?)/) || [])[1] || null,
    nota: nota ? +nota[1].replace(',', '.') : null, aval: nota ? +nota[2] : null,
    preferido: /GUEST_FAVORITE|Preferido dos hóspedes/i.test(JSON.stringify(r.badges || [])) ? 1 : 0,
    fotos: (r.contextualPictures || []).slice(0, 6).map(p => p.picture),
  };
}

// Uma busca no mapa da cidade, numa faixa de preco (total das 7 noites), numa pagina.
async function buscar(page, cidade, lo, hi, pg) {
  const [sla, slo, nla, nlo] = cidade.caixa;
  const cursor = Buffer.from(JSON.stringify({ section_offset: 0, items_offset: pg * 18, version: 1 })).toString('base64');
  const url = `https://www.airbnb.com.br/s/${encodeURIComponent(cidade.airbnb)}/homes?adults=${VIAGEM.adultos}&checkin=${VIAGEM.checkin}&checkout=${VIAGEM.checkout}` +
    `&min_bedrooms=${VIAGEM.quartos}&amenities%5B%5D=5&room_types%5B%5D=Entire%20home%2Fapt` +
    `&search_by_map=true&search_type=user_map_move&ne_lat=${nla}&ne_lng=${nlo}&sw_lat=${sla}&sw_lng=${slo}&zoom_level=13` +
    `&price_filter_input_type=2&price_filter_num_nights=${VIAGEM.noites}&price_min=${lo}&price_max=${hi}` +
    (pg ? `&pagination_search=true&cursor=${encodeURIComponent(cursor)}` : '');
  const capturas = [];
  const ouvir = async resp => { if (resp.url().includes('/api/v3/StaysSearch')) { try { capturas.push(await resp.json()); } catch {} } };
  page.on('response', ouvir);
  const dentro = l => l.lat > sla - 0.03 && l.lat < nla + 0.03 && l.lng > slo - 0.03 && l.lng < nlo + 0.03;
  const linhas = {}; let paginas = 0;
  try {
    try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }); }
    catch { await page.waitForTimeout(5000); await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {}); }
    for (let t = 0; t < 40; t++) {
      await page.waitForTimeout(300);
      const ssr = await page.evaluate(() => { try { return JSON.parse(document.getElementById('data-deferred-state-0').textContent).niobeClientData.map(x => x[1]); } catch { return []; } });
      for (const f of [...capturas, ...ssr]) {
        const res = (((f || {}).data || {}).presentation || {}).staysSearch;
        const lista = ((res || {}).results || {}).searchResults || [];
        let bons = 0;
        for (const r of lista) {
          const l = linhaAirbnb(r, cidade.id);
          if (!l.id || !l.total || !dentroDoLitoral(l.lat, l.lng) || !dentro(l)) continue;
          if (l.noites && l.noites !== VIAGEM.noites) continue; // preco de outras datas
          linhas[l.id] = l; bons++;
        }
        if (bons) paginas = Math.max(paginas, (((res.results || {}).paginationInfo || {}).pageCursors || []).length);
      }
      if (Object.keys(linhas).length && t > 3) break;
    }
  } finally { page.off('response', ouvir); }
  return { linhas: Object.values(linhas), paginas };
}

async function coletarCidade(page, cidade) {
  const todas = {}; let buscas = 0;
  async function faixa(lo, hi, nivel) {
    const r = await buscar(page, cidade, lo, hi, 0); buscas++;
    if (r.paginas >= 15 && hi - lo > 300 && nivel < 6) {
      const meio = Math.round((lo + hi) / 2 / 50) * 50;
      await faixa(lo, meio, nivel + 1); await faixa(meio, hi, nivel + 1); return;
    }
    for (const l of r.linhas) todas[l.id] = l;
    for (let pg = 1; pg < Math.min(r.paginas, 15); pg++) {
      const r2 = await buscar(page, cidade, lo, hi, pg); buscas++;
      let novos = 0; for (const l of r2.linhas) { if (!todas[l.id]) novos++; todas[l.id] = l; }
      if (!r2.linhas.length) break;
    }
  }
  await faixa(0, TETO, 0);
  return { linhas: Object.values(todas), ok: Object.keys(todas).length > 0, buscas };
}

const ctx = await chromium.launchPersistentContext(path.join(process.env.HOME, '.cache/carnaval-litoral/chrome'), {
  channel: 'chrome', headless: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: { width: 1366, height: 900 },
});
const page = await ctx.newPage();
const pasta = path.join(DIR_DADOS, hoje());
fs.mkdirSync(pasta, { recursive: true });
const tudo = [], status = {};
for (const c of alvo) {
  try {
    const r = await coletarCidade(page, c);
    tudo.push(...r.linhas);
    status[c.id] = r.ok ? r.linhas.length : 0;
    console.log(c.id, r.linhas.length, 'imoveis em', r.buscas, 'paginas');
  } catch (e) {
    status[c.id] = 0;
    console.log(c.id, 'erro', e.message.split('\n')[0]);
  }
}
await ctx.close();
const arq = path.join(pasta, 'airbnb.json');
let anterior = [];
if (args.cidades && fs.existsSync(arq)) anterior = JSON.parse(fs.readFileSync(arq)).filter(l => !alvo.some(c => c.id === l.cidade));
// cidade que veio vazia hoje: reaproveita a ultima coleta boa dela
const vazias = alvo.filter(c => !status[c.id]).map(c => c.id);
const herdado = [];
if (vazias.length) {
  const dias = fs.readdirSync(DIR_DADOS).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < hoje()).sort().reverse();
  for (const id of vazias) {
    for (const d of dias) {
      let linhas = [];
      try { linhas = JSON.parse(fs.readFileSync(path.join(DIR_DADOS, d, 'airbnb.json'))).filter(l => l.cidade === id && !l.herdado); } catch {}
      if (linhas.length) { herdado.push(...linhas.map(l => ({ ...l, herdado: d }))); console.log(id, 'sem dados hoje, usando', d); break; }
    }
  }
}
fs.writeFileSync(arq, JSON.stringify([...anterior, ...tudo, ...herdado]));
fs.writeFileSync(path.join(pasta, 'airbnb_status.json'), JSON.stringify({ quando: new Date().toISOString(), status }));
console.log('total', tudo.length, '->', arq);
