'use strict';
/* Liga o monitoramento da limpeza ao banco do portal (Supabase). Todas as leituras e gravações passam pelas
   funções limpeza_* do banco (supabase/v13-limpeza.sql), que conferem o que cada pessoa pode fazer.
   Entram aqui: a equipe da MM, com o mesmo login do portal; o zelador e a equipe de limpeza, por link; e o morador, pelo QR Code. */
const NV=(()=>{
 const URL_='https://owkrmspsecirmoovuzeo.supabase.co',KEY_='sb_publishable_sJZC2ygD0_LiVXUp1n_nRA_Dmd7LiED';
 const biblio=window.supabase,sbMM=biblio&&biblio.createClient(URL_,KEY_),                                   // sessão do portal
  sbLink=biblio&&biblio.createClient(URL_,KEY_,{auth:{storageKey:'mm-limpeza-acesso'}});                     // sessão de quem entrou por link
 let sb=sbMM,eu=null,ver='',kind='',cod='',versao=0,desde='',mm={},app=null,pub=null,pubK='',pubErro='',carregando=true,abrindo=false,erroIni='';
 const base=new Map(),fila=new Map();let enviando=false,avisou=false,espera=null,cheio=false;
 try{ver=sessionStorage.getItem('mm-limpeza.ver')||''}catch(e){}
 const FK=()=>'mm-limpeza.fila.'+ver+'.'+((eu&&eu.id)||'');

 async function rpc(nome,p,c){let r;try{r=await (c||sb).rpc(nome,p)}catch(e){r={error:{message:''}}}
  if(!r.error)return r.data;const e=r.error,k=String(e.code||'');
  if(k==='P0001'||k==='42501')throw Object.assign(new Error(k==='42501'&&/permission denied/.test(e.message)?'Entre de novo para continuar.':e.message),{status:k==='42501'?401:400});
  if(/^PGRST30/.test(k))throw Object.assign(new Error('Entre de novo para continuar.'),{status:401});
  if(k==='PGRST202')throw Object.assign(new Error('A área de limpeza ainda não foi ligada no banco de dados.'),{status:400});
  if(/^(22|23)/.test(k))throw Object.assign(new Error('Dados em formato inválido.'),{status:400});
  throw Object.assign(new Error('Sem conexão com o servidor. Tente de novo em instantes.'),{status:0})}

 /* ---- fotos: espaço fechado do banco, uma pasta por condomínio ---- */
 const FU=new Map(),falta=new Set(),VAZIA='data:image/gif;base64,R0lGODlhAQABAIAAAMzMzAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';let ft=null;
 const nomeF=p=>ver+'/'+p.slice(6);
 function foto(p){p=String(p||'');if(!p.startsWith('fotos/'))return p;const u=FU.get(p);if(u&&u.ate>Date.now())return u.url;falta.add(p);clearTimeout(ft);ft=setTimeout(buscarFotos,60);return VAZIA}
 async function buscarFotos(){const l=[...falta].slice(0,100);l.forEach(p=>falta.delete(p));if(!l.length)return;
  try{const r=await sb.storage.from('limpeza').createSignedUrls(l.map(nomeF),3600);if(r.error)throw r.error;
   r.data.forEach((x,i)=>{if(x.signedUrl)FU.set(l[i],{url:x.signedUrl,ate:Date.now()+33e5})});
   document.querySelectorAll('img[data-id^="fotos/"]').forEach(im=>{const u=FU.get(im.dataset.id);if(u&&im.src!==u.url)im.src=u.url})}catch(e){console.warn('[limpeza] fotos',e)}
  if(falta.size)buscarFotos()}
 async function fotoParaPdf(p){if(!p.startsWith('fotos/'))return p;const u=FU.get(p);if(u&&u.url.startsWith('data:'))return u.url;const r=await sb.storage.from('limpeza').download(nomeF(p));if(r.error)throw r.error;return URL.createObjectURL(r.data)}
 async function subirUma(d){const b=await (await fetch(d)).blob(),h=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join(''),p=`fotos/${h}.jpg`;
  const r=await sb.storage.from('limpeza').upload(nomeF(p),b,{contentType:'image/jpeg'});
  if(r.error){const s=+(r.error.statusCode||r.error.status||0);throw Object.assign(new Error('Não foi possível guardar a foto.'),{status:s>=400&&s<500&&s!==408&&s!==429?400:0})}
  FU.set(p,{url:d,ate:Infinity});return p}
 async function subirFotos(j){for(const o of [j,j.conf])if(o&&typeof o==='object')for(const k of ['antes','depois','fotos'])if(Array.isArray(o[k]))for(let i=0;i<o[k].length;i++)if(String(o[k][i]).startsWith('data:'))o[k][i]=await subirUma(o[k][i])}

 /* ---- dados do condomínio aberto ---- */
 const LISTA={pessoa:'pessoas',area:'areas',off:'off',ex:'ex',oc:'oc'};
 const vazio=()=>({v:2,off:[],inicio:today(),cond:{nome:'',end:'',sind:''},cfg:{reqQR:false},pessoas:[],areas:[],ex:[],oc:[],sess:null});
 const geral=s=>({cfg:s.cfg,inicio:s.inicio});
 function linhas(s){const m=new Map([['geral:geral',geral(s)]]);for(const t in LISTA)for(const o of s[LISTA[t]])m.set(t+':'+o.id,o);return m}
 function por(s,t,id,j){const k=t+':'+id;
  if(t==='geral'){if(j){s.cfg=j.cfg||{reqQR:false};s.inicio=j.inicio||today();base.set(k,JSON.stringify(geral(s)))}return}
  const l=s[LISTA[t]];if(!l)return;const i=l.findIndex(o=>o.id===id);
  if(!j){if(i>=0)l.splice(i,1);base.delete(k);return}
  if(i>=0)l[i]=j;else l.push(j);base.set(k,JSON.stringify(j))}
 function aplicar(itens){let n=0;for(const x of itens){if(fila.has(x.t+':'+x.id))continue;const j=x.x?null:clean(x.j);if(!x.x&&base.get(x.t+':'+x.id)===JSON.stringify(j))continue;por(app,x.t,x.id,j);n++}return n}
 const CHEIO='Este aparelho está sem espaço para guardar mais fotos. Deixe esta página aberta até a internet voltar.';
 function guardarFila(){try{cheio=false;if(fila.size)localStorage.setItem(FK(),JSON.stringify([...fila.values()]));else localStorage.removeItem(FK())}catch(e){cheio=fila.size>0;if(cheio)toast(CHEIO)}}
 const DIAS=45;
 async function abrir(){const r=await rpc('limpeza_ler',{p_cond:ver,p_desde:0,p_dias:DIAS});cod=r.cod;desde=r.desde;mm=r.mm||{};eu={...eu,...r.eu};base.clear();fila.clear();
  app=vazio();app.cond={nome:r.cond.nome,end:r.cond.end,sind:'MM Administração'};app.sess=eu.id;aplicar(r.itens);versao=r.versao;
  if(eu.papel!=='admin')base.set('geral:geral',JSON.stringify(geral(app)));
  try{for(const x of JSON.parse(localStorage.getItem(FK())||'[]')){const j=x.x?null:clean(x.j);por(app,x.t,x.id,j);fila.set(x.t+':'+x.id,x.x?x:{t:x.t,id:x.id,j})}}catch(e){}
  if(eu.papel==='admin'&&!base.has('geral:geral')){usar('app');salvar()}else if(fila.size)enviar()}
 function salvar(){
  if(kind==='pub'){const o=pub.oc.pop();if(o){const [c,a]=pubK.split('_');rpc('limpeza_aviso',{p_cod:c,p_area:o.area||a,p:{tipo:o.tipo,desc:o.desc,por:(/^Morador \((.*)\)$/.exec(o.por)||[])[1]||''}}).then(()=>toast('Aviso enviado. Obrigado!'),e=>toast(e.message))}return}
  if(!app)return;const at=linhas(app);
  for(const [k,o] of at){const s=JSON.stringify(o);if(base.get(k)!==s){const i=k.indexOf(':');fila.set(k,{t:k.slice(0,i),id:k.slice(i+1),j:JSON.parse(s)});base.set(k,s)}}
  for(const k of [...base.keys()])if(!at.has(k)){const i=k.indexOf(':');fila.set(k,{t:k.slice(0,i),id:k.slice(i+1),x:1});base.delete(k)}
  guardarFila();enviar()}
 async function enviar(){if(enviando||!fila.size||!eu||!app)return;enviando=true;clearTimeout(espera);const c=ver,lote=[...fila.values()].slice(0,50);
  try{for(const x of lote)if(x.j)await subirFotos(x.j);
   const r=await rpc('limpeza_gravar',{p_cond:c,p_muda:lote});if(c!==ver){enviando=false;return}
   for(const x of lote){const k=x.t+':'+x.id;if(fila.get(k)===x)fila.delete(k)}aplicar(r.itens);guardarFila();avisou=false;enviando=false;if(fila.size)enviar();else if(kind==='app'&&$('ov').hidden&&!ui.ex&&!ui.cf)redesenhar()}
  catch(e){enviando=false;if(c!==ver)return;
   if(e.status===401){guardarFila();toast('O seu acesso terminou neste aparelho. Entre de novo.');return recomecar()}
   if(!e.status){if(!avisou){toast(cheio?CHEIO:'Sem conexão. O registro está guardado neste aparelho e será enviado sozinho.');avisou=true}espera=setTimeout(enviar,15000);return}
   for(const x of lote)fila.delete(x.t+':'+x.id);guardarFila();toast(e.message);await abrir().catch(()=>{});usar('app');render()}}
 function redesenhar(){if(/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement||{}).tagName||''))return;const y=scrollY;render();scrollTo(0,y)}
 async function puxar(){if(!app||!eu||enviando||document.hidden)return;const c=ver;
  try{const r=await rpc('limpeza_ler',{p_cond:c,p_desde:versao});if(c!==ver||enviando)return;const n=aplicar(r.itens);versao=r.versao;mm=r.mm||mm;if(n&&kind==='app'){snap=null;if($('ov').hidden&&!ui.ex&&!ui.cf)redesenhar()}}
  catch(e){if(e.status===401)recomecar()}}
 /* Traz os registros mais antigos quando a pessoa pede um período anterior ao que já foi carregado. */
 async function ampliar(d){if(kind!=='app'||!d||d>=desde||!app.inicio||app.inicio>=desde)return true;const alvo=d<app.inicio?app.inicio:d;toast('Buscando os registros mais antigos...');
  try{const r=await rpc('limpeza_ler',{p_cond:ver,p_desde:0,p_dias:diffD(alvo,today())+1});aplicar(r.itens);desde=r.desde;idx();$('toast').hidden=true;return true}catch(e){toast(e.message);return false}}

 /* ---- entrada ---- */
 async function situar(){erroIni='';eu=null;if(!biblio)throw new Error('Não foi possível carregar a página. Recarregue.');
  for(const c of [sbLink,sbMM]){const {data}=await c.auth.getSession();if(!data||!data.session)continue;const r=await rpc('limpeza_eu',{},c);if(r){sb=c;eu=r;if(r.cond)escolher(r.cond);return}if(c===sbLink)await c.auth.signOut({scope:'local'}).catch(()=>{})}}
 function escolher(c){if(c===ver&&app)return;ver=c;app=null;abrindo=false;versao=0;desde='';base.clear();fila.clear();FU.clear();ui.ex=ui.cf=ui.flt=null;snap=null;try{sessionStorage.setItem('mm-limpeza.ver',c)}catch(e){}}
 async function recomecar(){app=null;abrindo=false;try{await situar()}catch(e){erroIni=e.message}render()}
 async function sair(){if(fila.size)await enviar();if(fila.size){toast('Há registros esperando conexão para enviar. Tente sair de novo quando a internet voltar.');return}
  await sb.auth.signOut({scope:'local'}).catch(()=>{});eu=null;escolher('');if(location.hash==='#entrar')render();else location.hash='#entrar'}
 const casa=()=>!eu?'#entrar':eu.mm&&!ver?'#mm':{admin:'#adm/painel',zelador:'#zl/conf',equipe:'#eq/hoje'}[eu.papel];
 let usado='';
 async function porLink(t){const m=/^([0-9a-f]{20})\.([A-Za-z0-9]{24})$/.exec(t);history.replaceState(null,'',location.pathname+'#entrar');
  if(!m){erroIni='Este link está incompleto. Peça um novo à administração.';return}
  await sbLink.auth.signOut({scope:'local'}).catch(()=>{});const r=await sbLink.auth.signInWithPassword({email:`limpeza-${m[1]}@mmadministracao.com.br`,password:m[2]});
  if(r.error){erroIni=/invalid/i.test(r.error.message)?'Este link não vale mais. Peça um novo à administração.':'Não deu para entrar agora. Toque no link de novo em instantes.';return}
  escolher('');await situar();if(!eu||eu.mm)erroIni='Este link não vale mais. Peça um novo à administração.'}

 /* ---- link de acesso do zelador e da equipe ---- */
 const sorteia=(n,abc)=>{let s='';while(s.length<n)for(const b of crypto.getRandomValues(new Uint8Array(n*2)))if(b<abc.length*Math.floor(256/abc.length)&&s.length<n)s+=abc[b%abc.length];return s};
 async function link(id){const p=S.pessoas.find(x=>x.id===id);if(!p)return;
  try{if(fila.size)await enviar();if(fila.size)throw new Error('Espere a conexão voltar para gerar o link.');toast('Gerando o link...');
   const u=sorteia(20,'0123456789abcdef'),s=sorteia(24,'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789');
   const novo=biblio.createClient(URL_,KEY_,{auth:{persistSession:false,autoRefreshToken:false,storageKey:'mm-limpeza-novo'}});
   const r=await novo.auth.signUp({email:`limpeza-${u}@mmadministracao.com.br`,password:s});if(r.error||!r.data.user)throw new Error('Não deu para gerar o link agora. Tente de novo em alguns minutos.');
   await rpc('limpeza_acesso',{p_cond:ver,p_pessoa:id,p_user:r.data.user.id});$('toast').hidden=true;mostrarLink(p,`${BASE()}#entrar/${u}.${s}`)}catch(e){toast(e.message)}}
 function mostrarLink(p,l){const t=`Olá, ${first(p.nome)}! Este é o seu acesso ao controle de limpeza do ${S.cond.nome}. Abra no seu celular: ${l}`;
  modal('Link de acesso de '+p.nome,`<p>Envie este link só para ${esc(first(p.nome))}. Quem tiver o link entra no lugar dessa pessoa. Um link novo faz o anterior parar de funcionar.</p><p style="overflow-wrap:anywhere"><b>${esc(l)}</b></p><div class="acts"><button type="button" class="btn" data-act="copy" data-id="${esc(l)}">Copiar</button><a class="btn pri" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(t)}">Enviar no WhatsApp</a></div>`)}

 /* ---- qual tela mostrar. Devolve true quando a tela já foi desenhada aqui. ---- */
 const APP=['adm','eq','zl','exec','conf','qr'];
 function voltar(){$('volta').hidden=!(eu&&eu.mm);$('vcond').textContent=app?app.cond.nome:''} // atalhos de quem é da MM para o painel do portal
 function usar(k){kind=k;voltar();S=k==='app'?app:k==='pub'?pub:null;if(S)idx()}
 function aviso(t,p,extra){usar('');$('modes').hidden=true;$('who').innerHTML=eu?`<span>${esc(first(eu.nome))}</span><button type="button" class="lk" data-act="logout">Sair</button>`:'';$('app').innerHTML=`<div class="qp"><div class="card"><h2>${t}</h2><p>${p}</p>${extra||''}</div></div>`;document.title=t+' · Limpeza · MM Administração';return true}
 const espere=()=>aviso('Carregando','Um instante.');
 function tela(r){
  if(r.m==='entrar'&&r.v&&usado!==r.v){usado=r.v;carregando=true;espere();porLink(r.v).catch(e=>{erroIni=e.message}).then(()=>{carregando=false;render()});return true}
  if(r.m==='qr'&&r.cod&&!(eu&&app&&cod===r.cod)){ // QR Code: enquanto não se sabe se a pessoa é deste condomínio, mostra a página pública
   if(carregando)return espere();
   if(!(eu&&ver&&!app)){const k=r.cod+'_'+r.v;
    if(pubK!==k){pubK=k;pub=null;pubErro='';espere();rpc('limpeza_publico',{p_cod:r.cod,p_area:r.v}).then(x=>{if(pubK!==k)return;const s=clean(x);if(!validState(s))throw new Error('Não foi possível abrir este ambiente.');pub=s;render()}).catch(e=>{if(pubK===k){pubErro=e.message;render()}});return true}
    if(pub){usar('pub');return false}
    return pubErro?aviso('Não deu para abrir',esc(pubErro),'<button class="btn" data-act="nv-tentar">Tentar de novo</button>'):espere()}}
  if(carregando)return espere();
  if(!eu)return aviso(erroIni?'Não deu para entrar':'Entrar',erroIni?esc(erroIni):'Zelador e equipe de limpeza entram pelo link que a MM envia no WhatsApp. É só tocar no link uma vez neste celular.','<p>É da equipe da MM? Entre com o seu e-mail e senha do portal e abra a aba Limpeza.</p><a class="btn pri" href="../#painel-limpeza">Entrar pelo portal</a>');
  if(r.m==='mm'){if(!eu.mm){location.replace(casa());return true}if(r.v){escolher(r.v);location.replace(casa());return true}escolha();return true}
  if(eu.mm&&!ver){location.replace('#mm');return espere()}
  if(!app){espere();if(!abrindo){abrindo=true;const c=ver;abrir().then(()=>{if(c===ver)render()},e=>{if(c!==ver)return;abrindo=false;app=null;
    if(e.status===401)return recomecar();if(eu.mm&&e.status){const m=e.message;escolher('');aviso('Não deu para abrir',esc(m),'<a class="btn" href="#mm">Escolher o condomínio</a>');return}
    aviso('Não deu para abrir',esc(e.message),'<button class="btn" data-act="nv-tentar">Tentar de novo</button>')})}return true}
  if(!APP.includes(r.m)){usar('app');if(location.hash!==casa()){location.replace(casa());return true}}
  usar('app');return false}
 function escolha(){aviso('Limpeza dos condomínios','Carregando.');rpc('limpeza_resumo',{}).then(l=>{if(route().m!=='mm')return;
  $('app').innerHTML=`<div class="main" style="max-width:1100px;margin:0 auto"><div class="phd"><h1>Limpeza dos condomínios</h1></div><div class="cds">${l.map(c=>`<a href="#mm/${esc(encodeURIComponent(c.id))}"><b>${esc(c.nome)}</b><small>${c.areas?`${c.areas} ${c.areas===1?'ambiente':'ambientes'} · ${c.hoje} ${c.hoje===1?'serviço feito':'serviços feitos'} hoje`:'Ainda sem ambientes'}</small></a>`).join('')}</div></div>`}).catch(e=>aviso('Não deu para abrir',esc(e.message),'<button class="btn" data-act="nv-tentar">Tentar de novo</button>'))}

 function iniciar(){try{if(localStorage.getItem('mm-tema')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}
  const r=route(),etiqueta=()=>{const x=route();if(x.m==='qr'&&x.cod)ui.viaQR=x.v};etiqueta(); // só o endereço da etiqueta leva o código do condomínio: prova que a pessoa leu o QR Code
  render();if(!(r.m==='entrar'&&r.v))situar().catch(e=>{eu=null;erroIni=e.message}).then(()=>{carregando=false;render()});
  setInterval(puxar,30000);addEventListener('online',enviar);addEventListener('hashchange',etiqueta,true);addEventListener('hashchange',()=>puxar());document.addEventListener('visibilitychange',()=>{if(!document.hidden){enviar();puxar()}})}
 return {iniciar,tela,salvar,sair,link,mostrarLink,foto,fotoParaPdf,ampliar,guardar(){if(kind==='app')app=S},nome:id=>mm[id]||'',prefixo:()=>kind==='app'?cod+'_':'',
  get kind(){return kind},get desde(){return kind==='app'?desde:''},get pessoa(){return kind==='app'&&eu&&eu.mm?eu:null},get podeLink(){return !!(eu&&eu.mm&&eu.papel==='admin')},get trocar(){return !!(eu&&eu.mm)}}
})();
