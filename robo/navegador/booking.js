// Roda na pagina de busca do Booking aberta no navegador normal (3+ quartos, lugar inteiro, com ar, do mais barato):
// /searchresults.pt-br.html?ss=CIDADE&checkin=...&group_adults=6&order=price&nflt=entire_place_bedroom_count%3D3%3Bprivacy_type%3D3%3Broomfacility%3D11
// Rola a pagina ate carregar todos os resultados, guardando as respostas que a propria pagina recebe,
// e le de cada imovel: preco total, local, foto, nota e camas de cada quarto. Acumula em localStorage.v2_bk.
// Uso: await new Function('CIDADE', localStorage.getItem('v2_src'))('bertioga')
return (async (cidade) => {
  const esp = ms => new Promise(r => setTimeout(r, ms));
  for (let k = 0; k < 30 && !document.querySelector('[data-testid="property-card"]'); k++) await esp(500);
  if (!window.__bk) {
    window.__bk = [];
    const original = window.fetch;
    window.fetch = async function (...a) {
      const r = await original.apply(this, a);
      try { if (/graphql/.test(String((a[0] && a[0].url) || a[0]))) r.clone().text().then(t => { if (t.includes('basicPropertyData')) window.__bk.push(t); }); } catch (e) {}
      return r;
    };
  }
  const h1 = (document.querySelector('h1') || {}).innerText || '';
  const total = +((h1.match(/([\d.]+)\s+acomoda/) || [])[1] || '0').replace(/\./g, '');
  const cards = () => document.querySelectorAll('[data-testid="property-card"]').length;
  let parado = 0, antes = cards();
  while (cards() < total && parado < 5) {
    window.scrollTo(0, document.body.scrollHeight); await esp(1800);
    const b = [...document.querySelectorAll('button')].find(x => /Carregar mais resultados|Ver mais resultados/i.test(x.innerText)); if (b) { b.click(); await esp(1500); }
    if (cards() > antes) { antes = cards(); parado = 0; } else parado++;
  }
  await esp(1000);
  const found = [];
  const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 40) return; if (o.basicPropertyData && o.basicPropertyData.location) { found.push(o); return; } for (const k in o) walk(o[k], d + 1); };
  const s = [...document.querySelectorAll('script[type="application/json"]')].sort((a, b) => b.textContent.length - a.textContent.length)[0];
  if (s) walk(JSON.parse(s.textContent), 0);
  for (const t of window.__bk) { try { walk(JSON.parse(t), 0); } catch (e) {} }
  const txt = {};
  for (const c of document.querySelectorAll('[data-testid="property-card"]')) { const a = c.querySelector('a[data-testid="title-link"]'); if (a) txt[new URL(a.href).pathname.split('/').pop().replace(/\..*$/, '')] = c.innerText; }
  const TIPO = { 1: 'cama de solteiro', 2: 'cama de casal', 3: 'cama de casal grande', 4: 'cama de casal king', 5: 'beliche', 6: 'sofá-cama', 7: 'futon' };
  const num = t => { const m = (t || '').match(/R\$\s*([\d.]+)/); return m ? +m[1].replace(/\./g, '') : 0; };
  const all = JSON.parse(localStorage.getItem('v2_bk') || '{}'); let n = 0;
  for (const f of found) {
    const b = f.basicPropertyData, p = f.priceDisplayInfoIrene || {}, mu = f.matchingUnitConfigurations || {}, u = mu.commonConfiguration || {};
    const un = (mu.unitConfigurations || [])[0] || {}, salas = {};
    for (const r of un.apartmentRooms || []) { const c = r.config || {}; if (!c.count) continue; (salas[c.id] = salas[c.id] || { tipo: c.roomType, camas: [] }).camas.push(c.count + ' ' + (TIPO[c.bedTypeId] || 'cama') + (c.count > 1 ? 's' : '')); }
    let nq = 0;
    const quartosCamas = Object.values(salas).map(x => ({ nome: x.tipo === 'Bedroom' ? 'Quarto ' + (++nq) : x.tipo === 'Living Room' ? 'Sala de estar' : x.tipo, camas: x.camas.join(', ').replace(/cama de (\w+)s\b/g, 'camas de $1') }));
    const ph = (((b.photos || {}).main || {}).highResUrl || {}).relativeUrl || '';
    const tot = p.displayPrice && p.displayPrice.amountPerStay ? p.displayPrice.amountPerStay.amountUnformatted : null;
    if (!all[b.pageName]) n++;
    const tipo = ((u.unitTypeNames || [])[0] || {}).translation || '';
    all[b.pageName] = { id: b.pageName, cidade, tipo, ar: 1, nome: f.displayName && f.displayName.text, lat: b.location.latitude, lng: b.location.longitude, end: b.location.address,
      foto: ph ? 'https://cf.bstatic.com' + ph : null, total: tot != null ? Math.round(tot + num(p.chargesInfo && p.chargesInfo.translation)) : null,
      quartos: u.nbBedrooms, camas: u.nbAllBeds, banheiros: u.nbBathrooms, nota: b.reviews && b.reviews.totalScore, aval: b.reviews && b.reviews.reviewsCount,
      cancela: /Cancelamento grátis/i.test(txt[b.pageName] || '') ? 1 : 0, quartosCamas };
  }
  localStorage.setItem('v2_bk', JSON.stringify(all));
  return { cidade, total, cards: cards(), lidos: found.length, novos: n, guardados: Object.keys(all).length };
})(CIDADE);
