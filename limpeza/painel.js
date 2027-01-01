'use strict';
/* Aba "Limpeza" do painel do portal: a situação de hoje em cada condomínio e a entrada para o controle por ambiente (pasta limpeza/). */
window.LIMP=(()=>{
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pl=(n,um,mais)=>`${n} ${n===1?um:mais}`,br=d=>d?d.split('-').reverse().join('/'):'';
 const redesenha=()=>{const a=document.activeElement;if(!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.closest('#pv'))&&window.__S)window.__S.renderPainel()};
 let lista=null,erro='',quando=0,lendo=false,dono='';
 async function ler(){const db=window.__db;if(lendo||!db||!db.on())return;lendo=true;
  try{const r=await db.sb.rpc('limpeza_resumo');if(r.error)throw r.error;lista=r.data||[];erro=''}
  catch(e){erro=String(e.code)==='PGRST202'?'A área de limpeza ainda não foi ligada no banco de dados.':'Não consegui carregar a situação da limpeza agora.'}
  quando=Date.now();lendo=false;redesenha()}
 function atual(){const db=window.__db,u=db&&db.on()&&window.__pw&&window.__pw.ME(),id=u?u.id:'';if(id!==dono){dono=id;lista=null;erro='';quando=0}if(id&&Date.now()-quando>60000)ler();return lista||[]}
 const chip=(t,c)=>`<span class="prb prb-${c}">${t}</span>`;
 function cartao(c){const f=[c.refazer?chip(c.refazer+' para refazer','Alta'):'',c.ocorrencias?chip(pl(c.ocorrencias,'ocorrência aberta','ocorrências abertas'),'Alta'):'',c.conferir?chip(c.conferir+' para conferir','Media'):''].join('');
  return `<a class="card" style="display:block;text-decoration:none;color:inherit" href="limpeza/#mm/${encodeURIComponent(c.id)}"><h3 style="margin-bottom:4px">${esc(c.nome)}</h3><p class="note" style="margin:0">${c.areas?`${pl(c.areas,'ambiente','ambientes')} · ${pl(c.hoje,'serviço feito hoje','serviços feitos hoje')}${c.ultimo?`<br>Último registro em ${br(c.ultimo)}`:''}`:'Ainda sem ambientes. Abra para montar.'}</p>${f?`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">${f}</div>`:''}</a>`}
 const VOLTA='<p style="margin:0 0 14px"><a href="#painel" style="display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:inherit;font-weight:600;font-size:14px;text-decoration:none">← Painel geral</a></p>';
 const view=()=>VOLTA+corpo();
 function corpo(){const l=atual(),db=window.__db;
  if(!db||!db.on())return '<p class="note">A limpeza aparece aqui quando o portal está ligado ao banco de dados.</p>';
  if(erro)return `<p class="note">${erro}</p>`;
  if(!lista)return '<p class="note">Carregando a situação da limpeza.</p>';
  const s=k=>l.reduce((n,c)=>n+(c[k]||0),0),com=l.filter(c=>c.areas),sem=l.filter(c=>!c.areas);
  return `<div class="grid"><div class="card kpi"><b>${com.length}</b><span>${com.length===1?'condomínio acompanhado':'condomínios acompanhados'}</span></div><div class="card kpi"><b>${s('hoje')}</b><span>serviços feitos hoje</span></div><div class="card kpi"><b>${s('conferir')}</b><span>esperando conferência</span></div><div class="card kpi"><b>${s('refazer')+s('ocorrencias')}</b><span>para refazer ou resolver</span></div></div>
  ${com.length?`<h3 style="margin:24px 0 10px">Em acompanhamento</h3><div class="grid">${com.map(cartao).join('')}</div>`:''}
  ${sem.length?`<h3 style="margin:24px 0 10px">Ainda não começaram</h3><div class="grid">${sem.map(cartao).join('')}</div>`:''}`}
 const alertas=()=>atual().filter(c=>c.refazer||c.ocorrencias||c.conferir).map(c=>[`Limpeza no ${c.nome}: ${[c.conferir?pl(c.conferir,'serviço esperando a conferência','serviços esperando a conferência'):'',c.refazer?pl(c.refazer,'serviço para refazer','serviços para refazer'):'',c.ocorrencias?pl(c.ocorrencias,'ocorrência aberta','ocorrências abertas'):''].filter(Boolean).join(', ')}`,`data-golimp="${esc(c.id)}"`,'Abrir']);
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-golimp]');if(!b)return;e.stopPropagation();location.href='limpeza/#mm/'+encodeURIComponent(b.dataset.golimp)},true);
 /* cópia de segurança: o banco entrega no máximo mil linhas por vez */
 async function copia(){const sb=window.__db.sb,m={};
  for(const [t,o] of [['limpeza_condominios',['condominio_id']],['limpeza_dados',['condominio_id','tipo','id']]]){m[t]=[];for(let i=0;;i+=1000){let q=sb.from(t).select('*');o.forEach(k=>{q=q.order(k)});const r=await q.range(i,i+999);if(r.error)throw r.error;m[t].push(...r.data);if(r.data.length<1000)break}}
  return m}
 return {view,alertas,copia}
})();
