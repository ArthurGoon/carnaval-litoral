// Roda na pagina https://www.olx.com.br/imoveis/temporada/estado-sp?ros=3&o=N (navegador normal).
// Le os anuncios do payload embutido (self.__next_f). Acumula em localStorage.v2_olx. Nao guarda nome do vendedor.
// Uso: await new Function('PG', localStorage.getItem('v2_src'))(1)
return (async (pg) => {
  await new Promise(r => setTimeout(r, 1500));
  const S=[...document.querySelectorAll('script')].map(s=>s.textContent).filter(t=>t.startsWith('self.__next_f.push([1,')).map(t=>{try{return JSON.parse(t.slice(22,t.lastIndexOf(']')))}catch(e){return ''}}).join('');
  const idx=[]; let p=-1; while((p=S.indexOf('"ads":[',p+1))>=0) idx.push(p);
  const grab=i=>{let d=0,j=i+6,str=false; for(;j<S.length;j++){const c=S[j]; if(str){if(c==='\\')j++; else if(c==='"')str=false; continue} if(c==='"')str=true; else if(c==='['||c==='{')d++; else if(c===']'||c==='}'){d--; if(!d)break}} return S.slice(i+6,j+1)};
  let ads=[]; for(const i of idx){try{const a=JSON.parse(grab(i)); if(a.length>ads.length)ads=a}catch(e){}}
  const prop=(a,n)=>((a.properties||[]).find(x=>x.name===n)||{}).value||'';
  const out=ads.filter(a=>a.listId).map(a=>({id:String(a.listId), nome:a.subject, preco:+(String(a.priceValue||a.price||'').replace(/[^\d]/g,''))||null,
    cidade:(a.locationDetails||{}).municipality||'', bairro:(a.locationDetails||{}).neighbourhood||'', tipo:prop(a,'real_estate_type'), quartos:+prop(a,'rooms')||null, acomoda:+prop(a,'beds')||null,
    ar:/ar condicionado/i.test(prop(a,'season_features'))?1:0, piscina:/piscina/i.test(prop(a,'season_features'))?1:0, profissional:a.professionalAd?1:0,
    fotos:(a.images||[]).slice(0,5).map(x=>x.originalWebp||x.original), url:a.url, data:a.date, pagina:pg}));
  const all=JSON.parse(localStorage.getItem('v2_olx')||'{}'); for(const o of out) all[o.id]=o; localStorage.setItem('v2_olx',JSON.stringify(all));
  return {pg, n:out.length, total:Object.keys(all).length};
})(PG);
