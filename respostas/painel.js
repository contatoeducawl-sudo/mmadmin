'use strict';
/* Respostas prontas do painel (dentro de Conversas). Ficam na tabela config, chave "respostas": toda a equipe usa, só a Administração geral muda. */
window.RESP=(()=>{
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
 const ASS=['Atendimento geral','Financeiro','Manutenção','Áreas comuns','Obras e mudanças','Convivência','Comercial'];
 /* lista de fábrica (respostas/iniciais.js): vale até a administração salvar a primeira mudança */
 const INICIAIS=window.RESP_INICIAIS||[];
 const MODOS={auto:'Responde na hora',equipe:'Responde e passa para a equipe',manual:'Só a equipe usa'},modo=r=>MODOS[r.m]?r.m:'equipe';
 const S=()=>window.__S,eu=()=>window.__pw&&window.__pw.ME(),admin=()=>{const u=eu();return !!u&&u.p==='admin'};
 const lista=()=>{const r=S().st.respostas;return Array.isArray(r)?r:INICIAIS}
 /* quem já tinha lista própria recebe as perguntas da MM por um botão, sem perder as suas */
 const faltam=()=>lista().some(r=>/^g\d+$/.test(r.id))?[]:INICIAIS.filter(r=>/^g\d+$/.test(r.id));
 const salvar=l=>{S().st.respostas=l;window.__pw.save()};
 const toast=t=>S().toast(t);
 let aberta=false,busca='',ass='',modoF='',para='',tel='',apagar='';
 const dlg=document.createElement('dialog');dlg.className='fd';document.body.appendChild(dlg);
 const P1=n=>String(n||'').trim().split(/\s+/)[0]||'';
 /* troca {nome}, {condominio} e {atendente}; sem nome, a vírgula some junto */
 function preencher(x,c){const n=P1(c&&c.nome),u=eu();let r=String(x);
  r=n?r.replace(/\{nome\}/gi,()=>n):r.replace(/^\s*\{nome\}\s*,\s*(\S)/i,(_,l)=>l.toUpperCase()).replace(/,?\s*\{nome\}/gi,'');
  return r.replace(/\{condom[ií]nio\}/gi,()=>(c&&c.cond)||'seu condomínio').replace(/\{atendente\}/gi,()=>P1(u&&u.n)||'a equipe').trim()}
 const fone=t=>{let f=String(t||'').replace(/\D/g,'').replace(/^0+/,'');if(f.length===10||f.length===11)f='55'+f;return /^55\d{10,11}$/.test(f)?f:''};
 const zap=(x,t)=>window.open('https://wa.me/'+fone(t)+'?text='+encodeURIComponent(x),'_blank','noopener');
 /* telefone do cadastro, só quando condomínio, apartamento e nome batem com um único morador */
 function foneDe(c){if(!c||!c.nome)return '';const st=S().st,cd=st.condos.find(x=>x.nome===c.cond),ap=(/apto\s*(\d+)/i.exec(c.un||'')||[])[1];if(!cd||!ap)return '';
  const m=Object.entries(st.mor||{}).filter(([k,v])=>{const[i,,a]=k.split('|');return i===cd.id&&a===ap&&v&&v.tel&&P1(norm(v.nome))===P1(norm(c.nome))});return m.length===1?m[0][1].tel:''}
 const termos=r=>String(r.p||'').split(',').map(norm).filter(Boolean);
 function ordenar(c){const m=c&&[...c.msgs].reverse().find(m=>m.f==='me'),q=' '+norm(m&&m.x)+' ';
  const l=lista().map((r,i)=>({r,i,s:m?termos(r).filter(t=>q.includes(' '+t+' ')||q.includes(' '+t+'s ')).reduce((n,t)=>n+t.split(' ').length,0):0}));return l.sort((a,b)=>b.s-a.s||a.i-b.i)}
 const chip=(r,s)=>`<button class="sm rpc${s?' rps':''}" type="button" data-respusar="${esc(r.id)}" title="${esc(r.x)}">${esc(r.t)}</button>`;
 function chips(c){const l=ordenar(c),su=l.filter(x=>x.s).slice(0,3),ou=l.filter(x=>!su.includes(x));
  return `<div class="rpz">${su.length?`<p class="note"><b>Sugeridas para a última mensagem</b></p><div class="row">${su.map(x=>chip(x.r,1)).join('')}</div>`:''}${ou.length?`<details class="rpm"><summary>${su.length?'Ver as outras':'Ver as'} ${ou.length} respostas prontas</summary><div class="row rpo">${ou.map(x=>chip(x.r)).join('')}</div></details>`:''}<p class="note">${l.length?'Toque numa resposta para colocá-la no campo. Você pode mudar o texto antes de enviar.':'Nenhuma resposta pronta cadastrada.'}</p></div>`}
 const abas=()=>`<div class="tabs2" role="group" aria-label="Seções de Conversas"><button type="button" data-respaba="" aria-pressed="${!aberta}">Conversas</button><button type="button" data-respaba="1" aria-pressed="${aberta}">Respostas prontas</button></div>`;
 const destino=()=>({nome:para,cond:''});
 function cartoes(){const q=norm(busca),l=lista().filter(r=>(!ass||r.a===ass)&&(!q||norm([r.t,r.a,r.p,r.x,r.f].join(' ')).includes(q))&&(!modoF||modo(r)===modoF));
  return l.length?l.map(r=>`<div class="card rpk"><div class="row" style="justify-content:space-between"><h3>${esc(r.t)}</h3><span class="pill">${esc(r.a)}</span></div><p>${esc(preencher(r.x,destino())).replace(/\n/g,'<br>')}</p><p class="note"><b>${MODOS[modo(r)]}</b>${r.f?`<br>Anotação: ${esc(r.f)}`:''}</p><div class="row"><button type="button" class="sm pri" data-respzap="${esc(r.id)}">Abrir no WhatsApp</button><button type="button" class="sm" data-respcop="${esc(r.id)}">Copiar</button>${admin()?`<button type="button" class="sm" data-respedit="${esc(r.id)}">Editar</button><button type="button" class="sm" data-respdel="${esc(r.id)}">${apagar===r.id?'Confirmar: apagar':'Apagar'}</button>`:''}</div></div>`).join(''):'<p class="note">Nenhuma resposta encontrada.</p>'}
 const pinta=()=>{const e=document.getElementById('rpl');if(e)e.innerHTML=cartoes()};
 function view(){const as=[...new Set([...ASS,...lista().map(r=>r.a)])].filter(a=>lista().some(r=>r.a===a));if(ass&&!as.includes(ass))ass='';
  return abas()+`<div class="row" style="justify-content:space-between;margin-bottom:12px"><p class="note" style="margin:0;flex:1 1 280px">Escreva uma vez e use sempre. As respostas também aparecem embaixo de cada conversa.${admin()?'':' Só a Administração geral cadastra e muda os textos.'}</p>${admin()?'<button type="button" class="pri" data-respedit="">Nova resposta</button>':''}</div>${admin()&&faltam().length?`<div class="card" style="margin-bottom:12px"><p style="margin:0 0 10px">As ${faltam().length} perguntas e respostas da MM ainda não estão nesta lista. As suas continuam como estão.</p><button type="button" class="pri" data-resptrazer="1">Colocar na lista</button></div>`:''}
  <div class="filters"><div><label for="rpb">Buscar resposta</label><input id="rpb" type="search" value="${esc(busca)}" placeholder="Boleto, obra, salão"></div><div><label for="rpa">Assunto</label><select id="rpa"><option value="">Todos</option>${as.map(a=>`<option${a===ass?' selected':''}>${esc(a)}</option>`).join('')}</select></div><div><label for="rpm">No atendimento automático</label><select id="rpm"><option value="">Todas</option>${Object.entries(MODOS).map(([k,n])=>`<option value="${k}"${k===modoF?' selected':''}>${n}</option>`).join('')}</select></div><div><label for="rpn">Nome do morador (opcional)</label><input id="rpn" value="${esc(para)}" autocomplete="off"></div><div><label for="rpt">WhatsApp do morador (opcional)</label><input id="rpt" type="tel" value="${esc(tel)}" autocomplete="off" placeholder="(11) 90000-0000"></div></div>
  <div class="rpg" id="rpl">${cartoes()}</div>`}
 function editar(id){if(!admin())return;const r=lista().find(r=>r.id===id)||{id:'',t:'',a:ASS[0],p:'',x:'',m:'equipe'};
  dlg.innerHTML=`<form class="fdc" data-respform="${esc(r.id)}"><div class="fdt"><h2>${r.id?'Editar resposta':'Nova resposta'}</h2><button type="button" class="sm" data-respfecha>Fechar</button></div>
  <div><label for="rft">Pergunta ou título</label><input id="rft" name="t" maxlength="90" required value="${esc(r.t)}" placeholder="Qual é o horário da academia?"></div>
  <div><label for="rfa">Assunto</label><select id="rfa" name="a">${[...new Set([...ASS,r.a])].map(a=>`<option${a===r.a?' selected':''}>${esc(a)}</option>`).join('')}</select></div>
  <div><label for="rfx">Texto da resposta</label><textarea id="rfx" name="x" rows="6" maxlength="1500" required>${esc(r.x)}</textarea><div class="row" style="margin-top:6px">${['nome','condominio','atendente'].map(v=>`<button type="button" class="sm" data-respvar="{${v}}">{${v}}</button>`).join('')}</div><p class="note">O painel troca {nome}, {condominio} e {atendente} pelos dados da conversa.</p></div>
  <div><label for="rfm">No atendimento automático</label><select id="rfm" name="m">${Object.entries(MODOS).map(([k,n])=>`<option value="${k}"${k===modo(r)?' selected':''}>${n}</option>`).join('')}</select><p class="note">Use "${MODOS.auto}" só quando a resposta já resolve. Se alguém precisa fazer algo, como reservar ou consertar, passe para a equipe.</p></div>
  <div><label for="rfp">Palavras que o morador costuma escrever</label><input id="rfp" name="p" maxlength="300" value="${esc(r.p)}" placeholder="academia, esteira, musculação"><p class="note">Separe por vírgula. Prefira frases, como "horário da piscina". O atendimento escolhe a resposta com mais palavras iguais às da mensagem.</p></div>
  <div><label for="rff">Anotação da equipe (opcional)</label><input id="rff" name="f" maxlength="300" value="${esc(r.f)}" placeholder="O que falta confirmar"><p class="note">O morador não vê.</p></div>
  <div class="row"><button class="pri" type="submit">Salvar resposta</button></div></form>`;dlg.showModal()}
 async function copiar(x){try{await navigator.clipboard.writeText(x);toast('Resposta copiada')}catch(e){toast('Este aparelho não deixou copiar. Use "Abrir no WhatsApp".')}}
 const campo=()=>document.querySelector('form[data-form=reply] textarea');
 let conversa=null;
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button');if(!b)return;const d=b.dataset,k=Object.keys(d).find(k=>/^resp/.test(k));if(!k)return;
  e.stopPropagation();const r=lista().find(r=>r.id===d[k]);if(k!=='respdel')apagar='';
  if(k==='respaba'){aberta=!!d.respaba;S().renderPainel()}
  else if(k==='respfecha')dlg.close();
  else if(k==='resptrazer'&&admin()){salvar([...faltam(),...lista()]);S().renderPainel();toast('Perguntas e respostas colocadas na lista')}
  else if(k==='respedit')editar(d.respedit);
  else if(k==='respvar'){const t=document.getElementById('rfx');t.setRangeText(d.respvar,t.selectionStart,t.selectionEnd,'end');t.focus()}
  else if(k==='respusar'&&r){const t=campo();if(t){t.value=preencher(r.x,conversa);t.focus()}}
  else if(k==='respenvzap'){const t=campo(),x=t&&t.value.trim();if(!x){toast('Escreva a resposta ou toque numa resposta pronta.');t&&t.focus()}else zap(x,foneDe(conversa))}
  else if(k==='respcop'&&r)copiar(preencher(r.x,destino()));
  else if(k==='respzap'&&r){if(tel.trim()&&!fone(tel))return toast('Confira o WhatsApp do morador: use DDD e número.');zap(preencher(r.x,destino()),tel)}
  else if(k==='respdel'&&r&&admin()){if(apagar===r.id){apagar='';salvar(lista().filter(x=>x.id!==r.id));S().renderPainel();toast('Resposta apagada')}else{apagar=r.id;pinta()}}
 },true);
 document.addEventListener('submit',e=>{const f=e.target;if(!f.dataset||f.dataset.respform===undefined)return;e.preventDefault();e.stopPropagation();if(!admin())return;
  const v=n=>f.elements.namedItem(n).value.trim(),id=f.dataset.respform,n={id:id||'r'+Date.now().toString(36),t:v('t'),a:v('a'),p:v('p'),x:v('x'),m:v('m'),...(v('f')?{f:v('f')}:{})};if(!n.t||!n.x)return toast('Preencha o título e o texto.');
  const l=lista().slice(),i=l.findIndex(r=>r.id===id);if(id&&i>=0)l[i]=n;else l.push(n);salvar(l);dlg.close();S().renderPainel();toast('Resposta salva')},true);
 document.addEventListener('input',e=>{const t=e.target;if(t.id==='rpb')busca=t.value;else if(t.id==='rpn')para=t.value;else if(t.id==='rpt'){tel=t.value;return}else return;pinta()});
 document.addEventListener('change',e=>{if(e.target.id==='rpa'){ass=e.target.value;pinta()}else if(e.target.id==='rpm'){modoF=e.target.value;pinta()}});
 return{abas,view,chips:c=>{conversa=c;return chips(c)},aberta:()=>aberta,fechar:()=>{aberta=false},preencher,fone}})();
