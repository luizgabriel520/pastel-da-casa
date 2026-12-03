import {CONFIG,R} from './data.js';

/* ===== Cálculo automático de taxa de entrega (sem chave de API) =====
   Endereço → coordenadas: OpenStreetMap Nominatim
   Distância por rua:      OSRM (se falhar, usa linha reta × fator)       */

const E=()=>CONFIG.entrega||{};
export const autoAtivo=()=>{const L=E().loja||{};return !!((L.lat&&L.lng)||L.endereco)};

const get=(u,ms=9000)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  return fetch(u,{signal:c.signal,headers:{Accept:'application/json'}}).finally(()=>clearTimeout(t))};

export const hav=(a,b)=>{const r=d=>d*Math.PI/180,dl=r(b.lat-a.lat),dg=r(b.lng-a.lng),
  x=Math.sin(dl/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dg/2)**2;return 12742*Math.asin(Math.sqrt(x))};

async function geocode(q,near){
  let u='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&accept-language=pt-BR&q='+encodeURIComponent(q);
  if(near){const d=.35;u+=`&viewbox=${near.lng-d},${near.lat+d},${near.lng+d},${near.lat-d}&bounded=1`}
  const r=await get(u);if(!r.ok)throw new Error('geo');
  const j=await r.json();return j[0]?{lat:+j[0].lat,lng:+j[0].lon}:null;
}

let lojaCache=null;
export async function lojaPos(){
  const L=E().loja||{};
  if(L.lat&&L.lng)return{lat:L.lat,lng:L.lng};
  if(lojaCache)return lojaCache;
  if(!L.endereco)return null;
  return lojaCache=await geocode(L.endereco+', '+E().cidade);
}

/* tenta endereço completo → rua sem número → centro do bairro (aproximado) */
export async function achar(rua,bairro,loja){
  const c=E().cidade||'',semNum=rua.replace(/[,\s-]*(n[ºo°.]?\s*)?\d+.*$/i,'').trim();
  const tent=[[`${rua}, ${bairro}, ${c}`,false],[`${semNum}, ${bairro}, ${c}`,false],[`${semNum}, ${c}`,false],[`${bairro}, ${c}`,true]];
  const vistos=new Set();
  for(const[q,aprox]of tent){
    if(vistos.has(q)||q.startsWith(','))continue;vistos.add(q);
    const p=await geocode(q,loja);
    if(p)return{p,aprox:aprox||!semNum};
    await new Promise(r=>setTimeout(r,1100)); // respeita 1 req/s do Nominatim
  }
  return null;
}

export async function distanciaKm(a,b){
  try{
    const r=await get(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`);
    const j=await r.json();
    if(j.code==='Ok'&&j.routes&&j.routes[0])return j.routes[0].distance/1000;
  }catch(e){}
  return hav(a,b)*(E().fator||1.3);
}

export function taxaPorKm(km){
  const e=E();
  if(e.maxKm&&km>e.maxKm)return{fora:true};
  if(e.gratisAteKm&&km<=e.gratisAteKm)return{v:0};
  let v=Math.max(e.minimo||0,(e.base||0)+(e.porKm||0)*km);
  return{v:Math.ceil(v*2)/2}; // arredonda p/ cima de 50 em 50 centavos
}

/* ===== Comanda para o WhatsApp ===== */
const lim=s=>(s||'').replace(/[*_~`]/g,'').trim();
const km1=k=>k.toFixed(1).replace('.',',');
export function comanda({itens,sub,modo,taxa,geo,nome,rua,bairro,ref,pg,troco,obs,total}){
  const agora=new Date(),tz={timeZone:'America/Campo_Grande'};
  const d=agora.toLocaleDateString('pt-BR',{...tz,day:'2-digit',month:'2-digit',year:'numeric'});
  const h=agora.toLocaleTimeString('pt-BR',{...tz,hour:'2-digit',minute:'2-digit'});
  const num=d.slice(0,2)+h.replace(':','');
  const L=[];
  L.push(`🥟 *${(CONFIG.nome||'Pastel da Casa').toUpperCase()}*`,`🧾 *COMANDA #${num}*`,`📅 ${d} às ${h}`,'──────────────────','',`👤 *Cliente:* ${lim(nome)}`,'','*ITENS*');
  itens.forEach(i=>L.push(`• ${i.q}x Pastel de ${i.n} — ${R(i.t)}`));
  L.push('','──────────────────',`Subtotal: ${R(sub)}`);
  if(modo==='retirada')L.push('Entrega: *retirada no local* (sem taxa)');
  else L.push(`Taxa de entrega${geo&&geo.km?` (${km1(geo.km)} km)`:''}: ${taxa==null?'*a confirmar*':taxa===0?'grátis':R(taxa)}`);
  L.push(`💰 *TOTAL: ${total}*`,'──────────────────','');
  if(modo==='retirada')L.push('🏪 *RETIRADA NO BALCÃO*');
  else{
    L.push('🛵 *ENTREGA*',`📍 ${lim(rua)} — ${lim(bairro)}`);
    if(ref)L.push(`🏠 Ref.: ${lim(ref)}`);
    if(geo&&geo.lat)L.push(`🗺️ ${geo.gps?'Localização exata':'Localização aproximada'}: https://www.google.com/maps?q=${geo.lat.toFixed(6)},${geo.lng.toFixed(6)}`);
    else L.push(`🗺️ Mapa: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lim(rua)}, ${lim(bairro)}, ${E().cidade||''}`)}`);
  }
  L.push('',`💳 *Pagamento:* ${pg}`);
  if(troco)L.push(`💵 Troco para: ${troco}`);
  if(obs)L.push('',`📝 *Obs.:* ${lim(obs)}`);
  return L.join('\n');
}
