// Roda na pagina de busca do Booking (navegador normal). Le o JSON embutido da pagina.
// Uso: definir CIDADE antes. Acumula em localStorage.v2_bk.
(async (cidade) => {
  for (let k = 0; k < 30 && !document.querySelector('[data-testid="property-card"]'); k++) await new Promise(r => setTimeout(r, 500));
  await new Promise(r => setTimeout(r, 800));
  const s = [...document.querySelectorAll('script[type="application/json"]')].sort((a, b) => b.textContent.length - a.textContent.length)[0];
  const j = JSON.parse(s.textContent), found = [];
  const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 30) return; if (o.basicPropertyData && o.basicPropertyData.location) { found.push(o); return } for (const k in o) walk(o[k], d + 1) }; walk(j, 0);
  const txt = {}; for (const c of document.querySelectorAll('[data-testid="property-card"]')) { const a = c.querySelector('a[data-testid="title-link"]'); if (a) txt[new URL(a.href).pathname.split('/').pop().replace(/\..*$/, '')] = c.innerText; }
  const num = t => { const m = (t || '').match(/R\$\s*([\d.]+)/); return m ? +m[1].replace(/\./g, '') : 0 };
  const out = found.map(f => { const b = f.basicPropertyData, p = f.priceDisplayInfoIrene || {}, u = (f.matchingUnitConfigurations || {}).commonConfiguration || {};
    const ph = (((b.photos || {}).main || {}).highResUrl || {}).relativeUrl || '';
    const tot = p.displayPrice && p.displayPrice.amountPerStay ? p.displayPrice.amountPerStay.amountUnformatted : null;
    return { id: b.pageName, cidade, nome: f.displayName && f.displayName.text, lat: b.location.latitude, lng: b.location.longitude, end: b.location.address,
      foto: ph ? 'https://cf.bstatic.com' + ph : null, total: tot != null ? Math.round(tot + num(p.chargesInfo && p.chargesInfo.translation)) : null,
      quartos: u.nbBedrooms, camas: u.nbAllBeds, banheiros: u.nbBathrooms, nota: b.reviews && b.reviews.totalScore, aval: b.reviews && b.reviews.reviewsCount,
      cancela: /Cancelamento grátis/i.test(txt[b.pageName] || '') ? 1 : 0 } });
  const all = JSON.parse(localStorage.getItem('v2_bk') || '{}'); for (const o of out) all[o.id] = o; localStorage.setItem('v2_bk', JSON.stringify(all));
  return { cidade, n: out.length, total: Object.keys(all).length };
})(CIDADE)
