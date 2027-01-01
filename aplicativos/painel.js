'use strict';
/* Aba "Aplicativos" do painel: manda o link de baixar para cada tipo de pessoa. */
window.APPS=(()=>{
 const base=()=>location.origin+location.pathname,lk=a=>base()+'aplicativos/#'+a.k;
 const zap=a=>`https://wa.me/?text=${encodeURIComponent(`Olá! Este é o ${a.n.toLowerCase()} da MM Administração. Abra este endereço no celular e toque em Criar atalho: ${lk(a)}`)}`;
 const view=()=>`<p class="note" style="margin:0 0 14px;font-size:14px">Mande o link para a pessoa criar o atalho na tela do celular, no Android ou no iPhone. O do morador funciona sem autorização: é só ler o QR Code do lugar. O aplicativo da limpeza e o do zelador só funcionam depois do link de autorização: abra <a href="#painel-limpeza">Limpeza</a>, entre no condomínio, vá em Equipe e toque em <b>Link de acesso</b>.</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))">${MM_APPS.map(a=>`<div class="card"><div style="display:flex;gap:14px;align-items:center;margin-bottom:10px"><img src="aplicativos/icones/${a.k}-192.png" width="64" height="64" alt="" style="border-radius:14px;flex:none"><div><h3>${a.n}</h3><span class="note">${a.q}</span></div></div><p style="margin:0 0 8px">${a.p}</p><p class="note">${a.a}</p><div class="row" style="flex-wrap:wrap;gap:8px;margin-top:12px"><a class="sm" style="${BT}background:#022541;color:#fff" target="_blank" rel="noopener" href="${zap(a)}">Enviar no WhatsApp</a><button type="button" class="sm" data-apcopia="${a.k}">Copiar link</button></div></div>`).join('')}</div>`;
 const BT='display:inline-flex;align-items:center;border-radius:10px;padding:8px 14px;text-decoration:none;font-weight:600;';
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-apcopia]');if(!b)return;e.stopPropagation();const l=lk(MM_APPS.find(a=>a.k===b.dataset.apcopia));navigator.clipboard.writeText(l).then(()=>window.__S.toast('Link copiado'),()=>window.__S.toast(l))},true);
 return {view}})();
