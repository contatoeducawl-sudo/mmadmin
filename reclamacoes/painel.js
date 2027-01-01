'use strict';
/* Aba "Reclamações" do painel: o que o morador, o zelador e o condomínio mandaram para a administração (supabase/v15-morador-reclamacoes.sql). */
window.RECL=(()=>{
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const PODE=['admin','gestor','atend'],DE={morador:'Morador',zelador:'Zelador',condominio:'Condomínio'},SIT={aberta:['Nova','Alta'],andamento:['Em andamento','Media'],resolvida:['Resolvida','Baixa']};
 const quando=d=>new Date(d).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
 const predio=id=>((window.__S&&window.__S.st.condos.find(c=>c.id===id))||{}).nome||id;
 let lista=null,erro='',hora=0,lendo=false,dono='',ver='abertas',cond='';
 const dlg=document.createElement('dialog');dlg.className='fd';document.body.appendChild(dlg);
 const redesenha=()=>{if(window.__S&&!dlg.open&&!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||''))window.__S.renderPainel()};
 async function ler(){const db=window.__db;if(lendo||!db||!db.on())return;lendo=true;
  try{const r=await db.sb.from('reclamacoes').select('*').order('criado_em',{ascending:false}).limit(1000);if(r.error)throw r.error;lista=r.data||[];erro=''}
  catch(e){erro='Não consegui carregar as reclamações agora.'}
  hora=Date.now();lendo=false;redesenha()}
 function atual(){const db=window.__db,u=db&&db.on()&&window.__pw&&window.__pw.ME(),id=u&&PODE.includes(u.p)?u.id||u.n:'';if(id!==dono){dono=id;lista=null;erro='';hora=0}if(id&&Date.now()-hora>60000)setTimeout(ler,0);return lista||[]}
 const contagem=()=>atual().filter(r=>r.status==='aberta').length;
 const quem=r=>`${DE[r.origem]}${r.nome?': '+r.nome:''}`;
 const sit=r=>`<span class="prb prb-${SIT[r.status][1]}">${SIT[r.status][0]}</span>`;
 function cartao(r){return `<div class="card"><div style="display:flex;gap:10px;justify-content:space-between;align-items:start"><h3>${esc(r.assunto)}</h3>${sit(r)}</div><p class="note" style="margin:4px 0 10px"><b>${esc(predio(r.condominio_id))}</b>${r.local?' · '+esc(r.local):''}<br>${esc(quem(r))} · ${quando(r.criado_em)}</p><p style="margin:0 0 10px;overflow-wrap:anywhere">${esc(r.texto)}</p>${r.resposta?`<p class="note" style="margin:0 0 10px"><b>Resposta${r.respondido_por?' de '+esc(r.respondido_por):''}:</b> ${esc(r.resposta)}</p>`:''}<button type="button" class="sm" data-recl="${Number(r.id)}">${r.status==='resolvida'?'Ver ou reabrir':'Responder'}</button></div>`}
 function view(){const db=window.__db,l=atual();if(!db||!db.on())return '<p class="note">As reclamações aparecem aqui quando o portal está ligado ao banco de dados.</p>';
  if(erro&&!lista)return `<p class="note">${erro}</p>`;if(!lista)return '<p class="note">Carregando as reclamações.</p>';
  const ab=l.filter(r=>r.status!=='resolvida'),rs=l.filter(r=>r.status==='resolvida'),cs=[...new Set(l.map(r=>r.condominio_id))].sort((a,b)=>predio(a).localeCompare(predio(b)));if(cond&&!cs.includes(cond))cond='';
  const m=(ver==='abertas'?ab:rs).filter(r=>!cond||r.condominio_id===cond),b=(k,t)=>`<button type="button" class="sm" data-reclver="${k}" aria-pressed="${ver===k}"${ver===k?' style="background:#022541;color:#fff"':''}>${t}</button>`;
  return `<p class="note" style="margin:0 0 14px">O morador reclama pelo QR Code do lugar, o zelador pelo aplicativo e o condomínio pela área dele. Quem reclamou vê a sua resposta.</p>
  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">${b('abertas',`Em aberto (${ab.length})`)}${b('resolvidas',`Resolvidas (${rs.length})`)}${cs.length>1?`<select data-reclcond aria-label="Condomínio" style="width:auto;max-width:100%"><option value="">Todos os condomínios</option>${cs.map(c=>`<option value="${esc(c)}"${c===cond?' selected':''}>${esc(predio(c))}</option>`).join('')}</select>`:''}</div>
  ${m.length?`<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))">${m.map(cartao).join('')}</div>`:`<p class="note">${ver==='abertas'?'Nenhuma reclamação em aberto.':'Nenhuma reclamação resolvida ainda.'}</p>`}`}
 function abrir(id){const r=(lista||[]).find(x=>x.id===id);if(!r)return;let f=String(r.contato||'').replace(/\D/g,'');if(f.length===10||f.length===11)f='55'+f;
  dlg.innerHTML=`<div class="fdc"><div class="fdt"><h2>${esc(r.assunto)}</h2><button type="button" class="sm" data-reclfecha>Fechar</button></div><p class="note"><b>${esc(predio(r.condominio_id))}</b>${r.local?' · '+esc(r.local):''}<br>${esc(quem(r))} · ${quando(r.criado_em)}${r.contato?`<br>Contato: ${/^55\d{10,11}$/.test(f)?`<a target="_blank" rel="noopener" href="https://wa.me/${f}">${esc(r.contato)}</a>`:esc(r.contato)}`:''}</p><p style="overflow-wrap:anywhere">${esc(r.texto)}</p>
  <form data-reclform="${Number(r.id)}" style="display:grid;gap:12px"><div><label for="rcs">Situação</label><select id="rcs" name="status">${[['aberta','Nova'],['andamento','Em andamento'],['resolvida','Resolvida']].map(([k,n])=>`<option value="${k}"${k===(r.status==='aberta'?'andamento':r.status)?' selected':''}>${n}</option>`).join('')}</select></div><div><label for="rct">Resposta para quem reclamou</label><textarea id="rct" name="resposta" rows="4" maxlength="1500">${esc(r.resposta)}</textarea></div><p class="ferr" role="alert" style="margin:0"></p><div><button type="submit" class="pri">Salvar</button></div></form></div>`;if(!dlg.open)dlg.showModal()}
 dlg.addEventListener('close',()=>{dlg.innerHTML=''});
 document.addEventListener('click',e=>{const c=e.target.closest&&e.target.closest('[data-recl],[data-reclver],[data-reclfecha],[data-reclir]');if(!c)return;e.stopPropagation();const d=c.dataset;
  if('reclfecha' in d)dlg.close();else if('reclir' in d)location.hash='#painel-reclamacoes';else if(d.reclver){ver=d.reclver;window.__S.renderPainel()}else abrir(+d.recl)},true);
 document.addEventListener('change',e=>{if('reclcond' in e.target.dataset){cond=e.target.value;window.__S.renderPainel()}});
 document.addEventListener('submit',async e=>{const f=e.target;if(!f.dataset||!f.dataset.reclform)return;e.preventDefault();e.stopPropagation();const b=f.querySelector('[type=submit]'),er=f.querySelector('.ferr');b.disabled=true;er.textContent='';
  const r=await window.__db.sb.rpc('reclamacao_responder',{p_id:+f.dataset.reclform,p_status:f.elements.status.value,p_resposta:f.elements.resposta.value});
  if(r.error){b.disabled=false;er.textContent=r.error.code==='P0001'?r.error.message:'Não consegui salvar agora. Tente de novo.';return}dlg.close();window.__S.toast('Reclamação atualizada');lendo=false;await ler()},true);
 const alertas=()=>{const n=contagem();return n?[[n===1?'1 reclamação nova para responder':n+' reclamações novas para responder','data-reclir','Abrir']]:[]};
 async function copia(){const o=[];for(let i=0;;i+=1000){const r=await window.__db.sb.from('reclamacoes').select('*').order('id').range(i,i+999);if(r.error)throw r.error;o.push(...r.data);if(r.data.length<1000)break}return {reclamacoes:o}}
 return {view,contagem,alertas,copia}
})();
