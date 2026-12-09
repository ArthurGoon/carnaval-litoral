// Abre a pagina dos melhores candidatos do Airbnb e guarda as camas de cada quarto
// ("Onde voce vai dormir") e se a descricao fala em ar em todos os quartos.
// Guarda em dados/detalhes.json e so busca o que ainda nao tem (ou tem ha mais de 30 dias).
// Uso: node robo/detalhes.mjs [--max 400] [--minutos 40]
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import { VIAGEM, DIR_DADOS } from './config.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? a.concat([[x.slice(2), arr[i + 1]]]) : a), []));
const MAX = +(args.max || 400), MINUTOS = +(args.minutos || 40);
const ARQ = path.join(DIR_DADOS, 'detalhes.json');
const ARQ_FILA = path.join(DIR_DADOS, 'candidatos.json'); // escrito pelo juntar.mjs
const det = (() => { try { return JSON.parse(fs.readFileSync(ARQ)); } catch { return {}; } })();
const fila = (() => { try { return JSON.parse(fs.readFileSync(ARQ_FILA)); } catch { return []; } })();
const velho = d => !d || !d.arTrechos || !('novo' in d) || (d.semSecao && !d.camasTrechos) || (Date.now() - new Date(d.quando).getTime()) > 30 * 864e5;
const faltam = fila.filter(id => velho(det[id])).slice(0, MAX);
console.log('candidatos', fila.length, '| sem detalhe', faltam.length);
if (!faltam.length) process.exit(0);

function ler() {
  const txt = document.body.innerText;
  const out = { quartos: [], semSecao: false, arTodos: null, arTrecho: null, beiraMar: /à beira-mar|pé na areia/i.test(txt), novo: null };
  const k = txt.indexOf('Onde você vai dormir');
  if (k < 0) out.semSecao = true;
  else {
    const fim = txt.indexOf('O que esse lugar oferece', k);
    const linhas = txt.slice(k + 20, fim > k ? fim : k + 1500).split('\n').map(s => s.trim()).filter(s => s && !/páginas?$|^\d+ \/ \d+$/.test(s));
    for (let i = 0; i < linhas.length - 1; i++) {
      if (/cama|sofá|beliche|colchão|berço|rede|futon/i.test(linhas[i + 1]) && !/cama|sofá|beliche|colchão/i.test(linhas[i])) {
        out.quartos.push({ nome: linhas[i], camas: linhas[i + 1] }); i++;
      }
    }
  }
  // descricao completa fica no JSON da pagina
  let fonte = txt;
  try { fonte += ' ' + document.getElementById('data-deferred-state-0').textContent.replace(/\\n/g, ' '); } catch {}
  const re = /[^.!\n"]{0,60}(ar[- ]?condicionado|ar[- ]?cond\.?|split|climatizad[oa]s?)[^.!\n"]{0,80}/gi;
  const trechos = [...fonte.matchAll(re)].map(m => m[0].trim());
  const forte = /((\d|tr[eê]s|quatro|todos os|todas as|cada|nos|os)\s*(\d\s*)?(quartos|dormit[oó]rios|su[ií]tes)\s*(s[aã]o\s*)?(com|possuem|t[eê]m|tem|climatizad)[^.]{0,20}(ar|split))|((ar[- ]?condicionado|ar[- ]?cond\.?|splits?)\s*(\([^)]*\)\s*)?(em|nos|para)\s*(todos|todas|cada|os\s*\d|os\s*tr[eê]s|\d|tr[eê]s)\s*(os\s*)?(\d\s*)?(quartos|dormit[oó]rios|su[ií]tes|c[oô]modos))|quartos\s*(todos\s*)?climatizados/i;
  const todos = trechos.find(t => forte.test(t));
  { const m = fonte.match(/[^.!\n"]{0,50}(rec[eé]m[- ]reformad\w*|reformad[oa]s?|rec[eé]m[- ]constru[ií]d\w*|totalmente nov[oa]|tudo novo|novinh[oa]|m[oó]veis novos|pr[eé]dio novo)[^.!\n"]{0,50}/i); out.novo = m ? m[0].trim().slice(0, 140) : ''; }
  // camas citadas na descricao (para quando a pagina nao tem a secao Onde voce vai dormir)
  out.camasTrechos = [...new Set([...fonte.matchAll(/[^.!\n"]{0,70}(camas?\b|beliches?|sof[aá][- ]?camas?|bicamas?|colch[aã]o|colch[oõ]es|treliche)[^.!\n"]{0,70}/gi)].map(m => m[0].trim().slice(0, 170)))].slice(0, 8);
  out.arTrechos = [...new Set(trechos.map(t => t.slice(0, 200)))].slice(0, 10);
  if (todos) { out.arTodos = true; out.arTrecho = todos.slice(0, 160); }
  else { const q = trechos.find(t => /(quarto|dormit|su[ií]te)/i.test(t)); if (q) out.arTrecho = q.slice(0, 160); }
  return out;
}

const ctx = await chromium.launchPersistentContext(path.join(process.env.HOME, '.cache/carnaval-litoral/chrome-detalhes'), {
  channel: 'chrome', headless: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: { width: 1366, height: 900 },
});
const inicio = Date.now(); let feitos = 0, semSecao = 0;
async function trabalhador() {
  const page = await ctx.newPage();
  while (faltam.length && Date.now() - inicio < MINUTOS * 60e3) {
    const id = faltam.shift();
    try {
      await page.goto(`https://www.airbnb.com.br/rooms/${id}?adults=${VIAGEM.adultos}&check_in=${VIAGEM.checkin}&check_out=${VIAGEM.checkout}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      let viuResto = 0;
      for (let t = 0; t < 40; t++) {
        await page.waitForTimeout(300);
        const [dormir, resto] = await page.evaluate(() => [document.body.innerText.includes('Onde você vai dormir'), document.body.innerText.includes('O que esse lugar oferece')]);
        if (dormir) break;
        if (resto && ++viuResto > 8) break; // pagina carregou e nao tem a secao de camas
      }
      await page.waitForTimeout(300);
      const r = await page.evaluate(ler);
      det[id] = { ...r, quando: new Date().toISOString() };
      if (r.semSecao) semSecao++;
    } catch (e) { /* tenta de novo amanha */ }
    if (++feitos % 20 === 0) { fs.writeFileSync(ARQ, JSON.stringify(det)); console.log('  detalhes', feitos); }
  }
  await page.close();
}
await Promise.all([trabalhador(), trabalhador()]);
await ctx.close();
fs.writeFileSync(ARQ, JSON.stringify(det));
console.log('feitos', feitos, '| sem secao de camas', semSecao, '| total guardado', Object.keys(det).length);
