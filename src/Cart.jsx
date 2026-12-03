import {useEffect,useRef,useState} from 'react';
import {CONFIG,R,nz,waUrl} from './data.js';
import {Icon} from './ui.jsx';
import {autoAtivo,lojaPos,achar,distanciaKm,taxaPorKm,comanda} from './delivery.js';
const PG={pix:'Pix',dinheiro:'Dinheiro',cartao:'Cartão (maquininha na entrega)'};
const IDLE={s:'idle'};
export default function Cart({cart,setCart,open,setOpen,bump}){
  const fixa=CONFIG.entrega&&CONFIG.entrega.taxaFixa!=null,auto=!fixa&&autoAtivo();
  const[modo,setModo]=useState('entrega'),[rua,setRua]=useState(''),[bairro,setBairro]=useState(''),[ref,setRef]=useState(''),[nm,setNm]=useState(''),
    [pg,setPg]=useState('pix'),[troco,setTroco]=useState(''),[obs,setObs]=useState(''),[g,setG]=useState(IDLE),xr=useRef(),fb=useRef(),was=useRef(false);
  const ks=Object.keys(cart).filter(k=>cart[k]>0&&CONFIG.sabores[k]&&CONFIG.sabores[k].p),qt=ks.reduce((a,k)=>a+cart[k],0),sub=ks.reduce((a,k)=>a+cart[k]*CONFIG.sabores[k].p,0);
  const ent=modo==='entrega',b=bairro.trim(),t=b?CONFIG.taxas.find(x=>nz(x.r)===nz(b)):null;
  /* taxa: retirada=0 · cálculo automático · tabela de bairros · senão "a confirmar" */
  const tx=!ent?0:fixa?CONFIG.entrega.taxaFixa:g.s==='ok'?g.fee:(!auto||g.s==='err'||g.s==='out')&&t?t.v:null;
  const tot=R(sub+(tx||0))+(ent&&tx==null?' + taxa':'');
  const endOk=!!(rua.trim()&&b),calcPend=ent&&auto&&endOk&&(g.s==='idle'),ok=qt>0&&!!nm.trim()&&(!ent||endOk)&&g.s!=='load'&&!calcPend;
  const num=v=>{const n=parseFloat(String(v).replace(/[^\d,.]/g,'').replace(',','.'));return isFinite(n)&&n>0?R(n):''};
  const href=ok?waUrl(comanda({itens:ks.map(k=>({q:cart[k],n:CONFIG.sabores[k].n,t:CONFIG.sabores[k].p*cart[k]})),sub,modo,taxa:tx,geo:ent&&g.s==='ok'?g:null,nome:nm,rua,bairro,ref:ref.trim(),pg:PG[pg],troco:pg==='dinheiro'?num(troco):'',obs:obs.trim(),total:tot})):undefined;
  const chg=(k,d)=>setCart(c=>{const n={...c,[k]:Math.max(0,Math.min(99,(c[k]||0)+d))};if(!n[k])delete n[k];return n});
  const edit=f=>e=>{f(e.target.value);if(!g.gps)setG(IDLE)};
  async function calcular(pos){
    setG({s:'load'});
    try{
      const loja=await lojaPos();if(!loja)throw new Error('loja');
      let p=pos,aprox=false;
      if(!p){const r=await achar(rua.trim(),b,loja);if(!r){setG({s:'err'});return}p=r.p;aprox=r.aprox}
      const km=await distanciaKm(loja,p),f=taxaPorKm(km);
      setG(f.fora?{s:'out',km}:{s:'ok',km,fee:f.v,lat:p.lat,lng:p.lng,aprox,gps:!!pos});
    }catch(e){setG({s:'err',net:1})}
  }
  const usarGps=()=>{
    if(!navigator.geolocation){setG({s:'err',msg:'Seu aparelho não permite localização.'});return}
    setG({s:'load'});
    navigator.geolocation.getCurrentPosition(p=>calcular({lat:p.coords.latitude,lng:p.coords.longitude}),()=>setG({s:'err',msg:'Não consegui acessar sua localização. Digite o endereço.'}),{enableHighAccuracy:true,timeout:12000});
  };
  useEffect(()=>{try{const o=JSON.parse(localStorage.getItem('pdc_cli')||'{}');o.nm&&setNm(o.nm);o.rua&&setRua(o.rua);o.b&&setBairro(o.b);o.ref&&setRef(o.ref)}catch(e){}},[]);
  useEffect(()=>{try{localStorage.setItem('pdc_cli',JSON.stringify({nm,rua,b:bairro,ref}))}catch(e){}},[nm,rua,bairro,ref]);
  useEffect(()=>{if(open){was.current=true;xr.current&&xr.current.focus()}else if(was.current)fb.current&&fb.current.focus()},[open]);
  useEffect(()=>{const k=e=>{if(e.key==='Escape')setOpen(false)};addEventListener('keydown',k);return()=>removeEventListener('keydown',k)},[]);
  useEffect(()=>{document.body.classList.toggle('cart-open',open);return()=>document.body.classList.remove('cart-open')},[open]);
  const msg=g.s==='load'?'Calculando a entrega…':g.s==='ok'?`📍 Distância ≈ ${g.km.toFixed(1).replace('.',',')} km${g.aprox?' (localização aproximada, a taxa pode ser ajustada na confirmação)':''}`:g.s==='out'?`Seu endereço fica fora da área de entrega automática (${g.km.toFixed(1).replace('.',',')} km). Você pode enviar o pedido e a taxa é combinada no WhatsApp.`:g.s==='err'?(g.msg||(g.net?'Não consegui calcular agora. Você pode enviar o pedido e a taxa é confirmada no WhatsApp.':'Não encontrei esse endereço. Confira rua e bairro, ou use sua localização atual.')):'';
  return(<>
    <button ref={fb} className={`fab${bump?' bump':''}`} key={bump} id="fab" aria-label="Abrir carrinho de pedido" onClick={()=>setOpen(true)}>
      <svg className="i" viewBox="0 0 24 24"><path d="M6 8h12l-1 12H7zM9 8a3 3 0 0 1 6 0"/></svg>
      <span className="t">Meu pedido</span>
      <b className={qt?'has':''}>{qt}</b>
    </button>
    <div className={`shade${open?' open':''}`} onClick={()=>setOpen(false)} aria-hidden={!open}/>
    <aside className={`cart${open?' open':''}`} id="cart" role="dialog" aria-modal="true" aria-labelledby="cT">
      <div className="ch"><h3 id="cT">Seu pedido</h3><button ref={xr} aria-label="Fechar carrinho" onClick={()=>setOpen(false)}>✕</button></div>
      <ul id="cItems">{ks.length?ks.map((k,i)=>{const s=CONFIG.sabores[k];return(
        <li key={k} className="ci" style={{'--i':i}}>
          <div><b>{s.n}</b><small>{R(s.p)}</small></div>
          <div className="q">
            <button aria-label={`Diminuir ${s.n}`} onClick={()=>chg(k,-1)}>−</button>
            <span>{cart[k]}</span>
            <button aria-label={`Aumentar ${s.n}`} onClick={()=>chg(k,1)}>+</button>
          </div>
          <b>{R(s.p*cart[k])}</b>
        </li>
      )}):<li className="empty">Seu carrinho está vazio. Escolha seus pastéis no cardápio.</li>}</ul>
      <div className="cf">
        <label>Seu nome<input id="cNome" autoComplete="name" placeholder="Como podemos te chamar?" value={nm} onChange={e=>setNm(e.target.value)}/></label>
        <div className="seg" role="group" aria-label="Forma de recebimento">
          <button type="button" aria-pressed={ent} onClick={()=>{setModo('entrega')}}>🛵 Entrega</button>
          <button type="button" aria-pressed={!ent} onClick={()=>{setModo('retirada')}}>🏪 Retirar no local</button>
        </div>
        {ent&&<>
          <label>Rua e número<input id="cEnd" autoComplete="street-address" placeholder="Ex.: Rua das Flores, 123" value={rua} onChange={edit(setRua)}/></label>
          <label>Bairro<input id="cReg" list="cRegL" autoComplete="off" placeholder="Digite seu bairro" value={bairro} onChange={edit(setBairro)}/><datalist id="cRegL">{CONFIG.taxas.map(x=><option key={x.r} value={x.r}/>)}</datalist></label>
          <label>Complemento / ponto de referência (opcional)<input id="cRef" placeholder="Ex.: casa azul, portão preto" value={ref} onChange={e=>setRef(e.target.value)}/></label>
          {auto&&<button type="button" className="gb" onClick={usarGps} disabled={g.s==='load'}>📡 Usar minha localização atual (mais preciso)</button>}
          {msg&&<p className={`gs ${g.s}`} role="status" aria-live="polite">{msg}</p>}
        </>}
        <label>Forma de pagamento<select id="cPg" value={pg} onChange={e=>setPg(e.target.value)}>{Object.keys(PG).map(k=><option key={k} value={k}>{PG[k]}</option>)}</select></label>
        {pg==='dinheiro'&&<label>Troco para quanto? (opcional)<input id="cTroco" inputMode="decimal" placeholder="Ex.: 50" value={troco} onChange={e=>setTroco(e.target.value)}/></label>}
        <label>Observações (opcional)<input id="cObs" placeholder="Ex.: sem cebola, caprichar no queijo" value={obs} onChange={e=>setObs(e.target.value)}/></label>
        <div className="pin"><div className="tot"><div><span>Subtotal</span><span id="cSub">{R(sub)}</span></div><div><span>Taxa de entrega</span><span id="cTax">{!ent?'retirada (grátis)':tx!=null?(tx===0?'grátis':R(tx)):g.s==='load'?'calculando…':endOk?(auto&&g.s==='idle'?'calcule abaixo':'a confirmar'):'informe o endereço'}</span></div><div className="g"><span>Total</span><span id="cTot">{tot}</span></div></div>
          {calcPend?
            <button type="button" className="btn lg" id="cCalc" onClick={()=>calcular()} disabled={qt===0||!nm.trim()}>Calcular taxa de entrega</button>
          :<a className="btn lg" id="cSend" href={href} target="_blank" rel="noopener" aria-disabled={!ok} onClick={e=>{if(!ok)e.preventDefault()}}><Icon k="wa"/>{g.s==='load'?'Calculando…':'Enviar comanda pelo WhatsApp'}</a>}
          <p className="cn">A comanda completa vai pronta para o WhatsApp da pastelaria. Confirmação e pagamento são combinados por lá.</p></div>
      </div>
    </aside></>);
}
