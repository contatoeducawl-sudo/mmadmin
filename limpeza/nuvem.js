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

 /* ---- aplicativo no celular: ícone na tela inicial que já abre na área da pessoa ----
    Android: o ícone usa a mesma entrada guardada no navegador. iPhone: o ícone tem memória própria, separada do Safari,
    por isso ele guarda o endereço com o link pessoal (fica só depois do #, que não é enviado ao servidor). */
 const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1),CEL=IOS||/Android/.test(navigator.userAgent);
 const PAC=(()=>{let p=(/^android-app:\/\/br\.com\.mmadministracao\.(\w+)/.exec(document.referrer)||[])[1]||'';try{p?sessionStorage.setItem('mm-app',p):p=sessionStorage.getItem('mm-app')||''}catch(e){}return p})(); // aberto pelo aplicativo Android baixado
 const noApp=()=>!!PAC||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 let convite=null,instalou=false;
 const QUAL=(/[?&]app=(zelador|morador)\b/.exec(location.search)||[,PAC==='morador'||PAC==='zelador'?PAC:'limpeza'])[1],MOR=QUAL==='morador',NOMEAP={limpeza:'Limpeza MM',zelador:'Zelador MM',morador:'Morador MM'}[QUAL],DOAP={limpeza:'da limpeza',zelador:'do zelador',morador:'do morador'}[QUAL],AQUI=location.pathname+location.search;
 document.getElementById('icoap').href=`../aplicativos/icones/${QUAL}-180.png`;document.getElementById('nomeap').content=NOMEAP;
 if(!IOS||MOR){const l=document.createElement('link');l.rel='manifest';l.href=`../aplicativos/${QUAL}.webmanifest`;document.head.appendChild(l)} // no iPhone, o manifesto dos outros trocaria o endereço com o link pessoal
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();convite=e;if(['instalar','app'].includes(route().m))render()});
 addEventListener('appinstalled',()=>{instalou=true;convite=null;if(['instalar','app'].includes(route().m))render();else faixa()});
 const TK='mm-limpeza-link',tkLer=()=>{try{return localStorage.getItem(TK)||''}catch(e){return ''}},tkPor=t=>{try{t?localStorage.setItem(TK,t):localStorage.removeItem(TK)}catch(e){}};
 const podeInstalar=()=>CEL&&!noApp()&&!instalou&&(MOR||(!!eu&&!eu.mm));
 function faixa(){const v=kind==='pub'&&!MOR,[s,a]=$('insta').children; // quem leu o QR Code sem ter o aplicativo vê tudo e recebe o convite
  s.textContent=v?'Mora aqui? Crie um atalho na tela do celular.':'Tenha um atalho na tela do celular.';a.textContent='Criar atalho';a.href=v?'?app=morador#app':'#instalar';
  $('insta').hidden=v?!(CEL&&!noApp()&&!instalou):!((kind==='app'||(MOR&&kind==='pub'))&&podeInstalar())}
 function telaInstalar(){const t=tkLer();
  if(instalou)return aviso('Atalho criado',`Procure o ícone <b>${NOMEAP}</b> na tela do celular. ${eu?'É só tocar nele para abrir a sua área.':MOR?'Abra o ícone e leia o QR Code do lugar.':'Abra o ícone e cole o link de autorização que a MM mandou no WhatsApp.'}`,eu||MOR?'<a class="btn pri" href="#inicio">Continuar por aqui</a>':'');
  const passos=l=>`<ol class="passos">${l.map(x=>`<li>${x}</li>`).join('')}</ol>`,depois=eu?`<p>Depois é só tocar no ícone <b>${NOMEAP}</b>. Ele já abre na sua área, sem senha.</p>`:MOR?`<p>Depois, abra o ícone <b>${NOMEAP}</b> e leia o QR Code do lugar. Não precisa de cadastro nem senha.</p>`:`<p>Depois, abra o ícone <b>${NOMEAP}</b> e cole o link de autorização que a MM mandou no WhatsApp.</p>`,agora=eu||MOR?'<a class="btn" href="#inicio">Agora não, abrir por aqui</a>'+(IOS&&t&&!MOR?'<p style="margin-top:16px">Já colocou o ícone e ele pediu o link? <button type="button" class="lk" data-act="copy" data-id="'+esc(BASE()+'#entrar/'+t)+'">Copiar o meu link</button></p>':''):'';
  if(IOS&&eu&&!t)return aviso('Crie o atalho no iPhone','Abra de novo o link que a MM mandou no WhatsApp e siga os passos que aparecem. Se não achar o link, peça um novo.',agora);
  if(IOS&&eu)history.replaceState(null,'',AQUI+'#entrar/'+t);
  const corpo=IOS?passos(['Toque no botão <b>Compartilhar</b> <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 6.5L12 3l4 3.5M7 10H5v11h14V10h-2"/></svg> do navegador. Se ele não aparecer, toque antes nos três pontinhos.','Escolha <b>Adicionar à Tela de Início</b>.','Toque em <b>Adicionar</b>.'])
   :(convite?'<button type="button" class="btn pri wide" data-act="nv-instalar">Criar o atalho</button>':passos(['Toque nos <b>três pontinhos</b> do navegador, no alto da tela.','Escolha <b>Adicionar à tela inicial</b> ou <b>Instalar aplicativo</b>.','Confirme em <b>Instalar</b> ou <b>Adicionar</b>.']))
   +`<details style="margin:14px 0"><summary style="cursor:pointer">Prefere baixar o arquivo do aplicativo?</summary><p style="margin-top:8px"><a href="../aplicativos/baixar/mm-${QUAL}.apk" download>Baixar o arquivo</a>. Depois abra o arquivo e toque em <b>Instalar</b>. Na primeira vez, o celular pede para permitir: toque em <b>Configurações</b> e ligue <b>Permitir desta fonte</b>.</p></details>`;
  return aviso(eu?'Crie o atalho no celular':'Aplicativo '+DOAP,eu?`Olá, ${esc(first(eu.nome))}! Falta só um passo.`:MOR?'Crie um atalho na tela do celular para abrir sempre com um toque.':'Primeiro, crie o atalho na tela do celular.',corpo+depois+agora)}
 async function instalar(){if(!convite)return;const c=convite;convite=null;await c.prompt();const r=await c.userChoice.catch(()=>({}));if(r.outcome==='accepted')instalou=true;render()}
 const campo=`<label class="f" style="margin:14px 0">Link de autorização<input id="lkc" placeholder="Cole aqui o link que você recebeu" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="button" class="btn pri wide" data-act="nv-colar">Ativar o aplicativo</button>`;
 const ativar=()=>aviso('Ative o aplicativo '+DOAP,erroIni?esc(erroIni):'No WhatsApp, copie o link de autorização que a MM mandou. Depois volte aqui e toque em ativar.',campo+'<p style="margin-top:16px">Não recebeu o link? Peça para a administração da MM. É só uma vez: depois o aplicativo abre direto.</p>');
 async function colar(){let v=($('lkc')||{}).value||'';if(!v.trim())try{v=await navigator.clipboard.readText()}catch(e){}const m=/([0-9a-f]{20}\.[A-Za-z0-9]{24})/.exec(v);if(!m)return toast('Segure o dedo no campo, escolha Colar e ponha o link inteiro que a MM mandou no WhatsApp.');usado='';if(location.hash==='#entrar/'+m[1])render();else location.hash='#entrar/'+m[1]}

 /* ---- entrada ---- */
 async function situar(){erroIni='';eu=null;if(!biblio)throw new Error('Não foi possível carregar a página. Recarregue.');
  const t=tkLer();if(t&&!(await sessao()))await entrarCom(t); // a entrada guardada se perdeu: entra de novo com o link desta pessoa
  for(const c of [sbLink,sbMM]){const {data}=await c.auth.getSession();if(!data||!data.session)continue;const r=await rpc('limpeza_eu',{},c);if(r){sb=c;eu=r;if(r.cond)escolher(r.cond);return}if(c===sbLink)await c.auth.signOut({scope:'local'}).catch(()=>{})}}
 function escolher(c){if(c===ver&&app)return;ver=c;app=null;abrindo=false;versao=0;desde='';base.clear();fila.clear();FU.clear();ui.ex=ui.cf=ui.flt=null;snap=null;try{sessionStorage.setItem('mm-limpeza.ver',c)}catch(e){}}
 async function recomecar(){app=null;abrindo=false;try{await situar()}catch(e){erroIni=e.message}render()}
 async function sair(){if(fila.size)await enviar();if(fila.size){toast('Há registros esperando conexão para enviar. Tente sair de novo quando a internet voltar.');return}
  if(sb===sbLink)tkPor('');await sb.auth.signOut({scope:'local'}).catch(()=>{});eu=null;escolher('');if(location.hash==='#entrar')render();else location.hash='#entrar'}
 const casa=()=>!eu?'#entrar':eu.mm&&!ver?'#mm':{admin:'#adm/painel',zelador:'#zl/conf',equipe:'#eq/hoje'}[eu.papel];
 let usado='';
 const NAOVALE='Este link não vale mais. Peça um novo à administração.',FORM=/^([0-9a-f]{20})\.([A-Za-z0-9]{24})$/,mailDe=t=>`limpeza-${t.slice(0,20)}@mmadministracao.com.br`;
 const sessao=async()=>{const {data}=await sbLink.auth.getSession();return data&&data.session};
 async function entrarCom(t){const r=await sbLink.auth.signInWithPassword({email:mailDe(t),password:t.slice(21)});if(!r.error)return '';
  if(/invalid/i.test(r.error.message)){tkPor('');return NAOVALE}return 'Sem conexão agora. Tente de novo em instantes.'}
 async function porLink(t){const limpa=h=>history.replaceState(null,'',AQUI+h);
  if(!FORM.test(t)){limpa('#entrar');erroIni='Este link está incompleto. Peça um novo à administração.';return}
  const s=await sessao();
  if(!(s&&s.user&&s.user.email===mailDe(t))){if(s)await sbLink.auth.signOut({scope:'local'}).catch(()=>{});tkPor('');escolher('');const e=await entrarCom(t);if(e){if(e===NAOVALE)limpa('#entrar');erroIni=e;return}}
  tkPor(t);await situar();
  if(!eu||eu.mm){tkPor('');eu=null;limpa('#entrar');erroIni=NAOVALE;return}
  limpa(CEL&&!noApp()?'#instalar':'#entrar')}

 /* ---- link de acesso do zelador e da equipe ---- */
 const sorteia=(n,abc)=>{let s='';while(s.length<n)for(const b of crypto.getRandomValues(new Uint8Array(n*2)))if(b<abc.length*Math.floor(256/abc.length)&&s.length<n)s+=abc[b%abc.length];return s};
 async function link(id){const p=S.pessoas.find(x=>x.id===id);if(!p)return;
  try{if(fila.size)await enviar();if(fila.size)throw new Error('Espere a conexão voltar para gerar o link.');toast('Gerando o link...');
   const u=sorteia(20,'0123456789abcdef'),s=sorteia(24,'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789');
   const novo=biblio.createClient(URL_,KEY_,{auth:{persistSession:false,autoRefreshToken:false,storageKey:'mm-limpeza-novo'}});
   const r=await novo.auth.signUp({email:`limpeza-${u}@mmadministracao.com.br`,password:s});if(r.error||!r.data.user)throw new Error('Não deu para gerar o link agora. Tente de novo em alguns minutos.');
   await rpc('limpeza_acesso',{p_cond:ver,p_pessoa:id,p_user:r.data.user.id});$('toast').hidden=true;mostrarLink(p,`${BASE()}?app=${p.papel==='zelador'?'zelador':'limpeza'}#entrar/${u}.${s}`)}catch(e){toast(e.message)}}
 function mostrarLink(p,l){const t=`Olá, ${first(p.nome)}! Este é o seu link de autorização do aplicativo ${p.papel==='zelador'?'do zelador':'da limpeza'} (${S.cond.nome}).\n\nToque no link no seu celular e siga os passos para colocar o aplicativo na tela. Se você já baixou o aplicativo, copie o link, abra o aplicativo e toque em Ativar.\n\n${l}\n\nO link é só seu: não passe para ninguém.`;
  modal('Link de acesso de '+p.nome,`<p>Envie este link só para ${esc(first(p.nome))}. Ao tocar, o celular mostra como colocar o aplicativo na tela inicial, e ele já abre na área dessa pessoa. Quem tiver o link entra no lugar dela. Um link novo faz o anterior parar de funcionar.</p><p style="overflow-wrap:anywhere"><b>${esc(l)}</b></p><div class="acts"><button type="button" class="btn" data-act="copy" data-id="${esc(l)}">Copiar</button><a class="btn pri" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(t)}">Enviar no WhatsApp</a></div>`)}

 /* ---- aplicativo do morador: sem entrada. Lê o QR Code do lugar e vê os últimos 7 dias. Guarda neste aparelho só os lugares lidos e os números das reclamações. ---- */
 const guarda=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'[]');localStorage.setItem(k,JSON.stringify(v))}catch(e){}return []},LUG='mm-morador-lugares',REC='mm-morador-reclamacoes';
 function lembrar(){const h=pubK,a=pub.areas[0];if(a&&h)guarda(LUG,[{h,n:a.nome,c:pub.cond.nome},...guarda(LUG).filter(x=>x.h!==h)].slice(0,8))}
 function inicioMorador(){usar('');faixaMor();$('modes').hidden=true;$('who').innerHTML='';const l=guarda(LUG).filter(x=>/^[0-9a-f]{12}_[\w-]+$/.test(x.h));
  $('app').innerHTML=`<div class="zel"><div class="zh"><small>MM Administração</small><h1>A limpeza do seu condomínio</h1></div><button class="zqr" data-act="scan">${QRI}<span><b>Ler o QR Code do lugar</b><small>Veja a limpeza dos últimos 7 dias e quem fez.</small></span></button>
  ${l.length?`<p class="sec">Lugares que você já leu</p>${l.map(x=>`<a class="zi" href="#qr/${esc(x.h)}"><b>${esc(x.n)}</b><small>${esc(x.c)}</small></a>`).join('')}`:'<p class="mut">A etiqueta com o QR Code fica no hall, no elevador, no salão e nos outros lugares do condomínio.</p>'}${minhas()}</div>`;document.title='Morador · MM Administração';return true}
 const faixaMor=()=>{faixa();$('insta').hidden=!podeInstalar()};

 /* ---- reclamações para a administração: morador (pelo QR Code), zelador (pelo link) ---- */
 let recl=null,reclK='',reclQ=0,reclE='';
 const SIT={aberta:['Enviada','blue'],andamento:['Em andamento','warn'],resolvida:['Resolvida','ok']},quandoR=d=>new Date(d).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
 async function lerRecl(k){reclK=k;reclQ=Date.now();try{const r=kind==='app'?await rpc('reclamacao_minhas',{p_cond:ver}):await rpc('reclamacao_morador_ver',{p_cods:guarda(REC).slice(0,20)},sbMM);if(reclK!==k)return;recl=r||[];reclE=''}catch(e){if(reclK!==k)return;reclE=e.message}if($('ov').hidden)redesenhar()}
 function minhas(){const z=kind==='app',k=z?'z'+ver:'m';if(!z&&!guarda(REC).length)return '';if(reclK!==k){recl=null;reclE='';reclQ=0}if(Date.now()-reclQ>60000)setTimeout(lerRecl,0,k);
  return `<p class="sec">Minhas reclamações</p>${recl?recl.map(r=>{const s=SIT[r.status]||SIT.aberta;return `<div class="zi"><div class="zr"><div><b>${esc(r.assunto)}${r.local?' · '+esc(r.local):''}</b><small>${quandoR(r.criado_em)}${z?'':' · '+esc(r.cond)}</small></div>${chip(s[0],s[1])}</div><p style="margin:8px 0">${esc(r.texto)}</p>${r.resposta?`<div class="infb" style="margin:0"><b>Resposta da administração:</b> ${esc(r.resposta)}</div>`:''}</div>`}).join('')||'<p class="mut">Nenhuma ainda.</p>':`<p class="mut">${reclE?esc(reclE):'Carregando.'}</p>`}`}
 async function reclamar(o){const p={assunto:o.assunto,texto:o.texto,nome:o.nome||'',contato:o.contato||''};
  if(kind==='app')await rpc('reclamacao_enviar',{p_cond:ver,p:{...p,area:o.area||''}});
  else{const [c]=pubK.split('_'),cod=await rpc('reclamacao_morador',{p_cod:c,p_area:pub.areas[0].id,p},sbMM);guarda(REC,[cod,...guarda(REC)].slice(0,20))}
  reclQ=0}

 /* ---- qual tela mostrar. Devolve true quando a tela já foi desenhada aqui. ---- */
 const APP=['adm','eq','zl','exec','conf','qr'];
 function voltar(){$('volta').hidden=!(eu&&eu.mm);$('vcond').textContent=app?app.cond.nome:''} // atalhos de quem é da MM para o painel do portal
 function usar(k){kind=k;voltar();faixa();S=k==='app'?app:k==='pub'?pub:null;if(S)idx()}
 function aviso(t,p,extra){usar('');$('modes').hidden=true;$('who').innerHTML=eu?`<span>${esc(first(eu.nome))}</span><button type="button" class="lk" data-act="logout">Sair</button>`:'';$('app').innerHTML=`<div class="qp"><div class="card"><h2>${t}</h2><p>${p}</p>${extra||''}</div></div>`;document.title=t+' · Limpeza · MM Administração';return true}
 const espere=()=>aviso('Carregando','Um instante.');
 function tela(r){
  if(MOR&&!(r.m==='qr'&&r.cod))return (r.m==='app'&&CEL&&!noApp())||r.m==='instalar'&&(podeInstalar()||instalou)?telaInstalar():inicioMorador();
  if(r.m==='entrar'&&r.v&&usado!==r.v){usado=r.v;carregando=true;espere();porLink(r.v).catch(e=>{erroIni=e.message}).then(()=>{carregando=false;render()});return true}
  if(r.m==='entrar'&&r.v&&!carregando&&eu&&podeInstalar())return telaInstalar(); // iPhone: o endereço fica com o link enquanto a pessoa adiciona o ícone
  if(r.m==='qr'&&r.cod&&!(eu&&app&&cod===r.cod)){ // QR Code: enquanto não se sabe se a pessoa é deste condomínio, mostra a página pública
   if(carregando)return espere();
   if(!(eu&&ver&&!app)){const k=r.cod+'_'+r.v;
    if(pubK!==k){pubK=k;pub=null;pubErro='';espere();rpc('limpeza_publico',{p_cod:r.cod,p_area:r.v}).then(x=>{if(pubK!==k)return;const s=clean(x);if(!validState(s))throw new Error('Não foi possível abrir este ambiente.');pub=s;lembrar();render()}).catch(e=>{if(pubK===k){pubErro=e.message;render()}});return true}
    if(pub){usar('pub');return false}
    return pubErro?aviso('Não deu para abrir',esc(pubErro),'<button class="btn" data-act="nv-tentar">Tentar de novo</button>'+(MOR?' <a class="btn pri" href="#inicio">Ler outro QR Code</a>':'')):espere()}}
  if(carregando)return espere();
  if(!eu&&(noApp()||r.m==='app'))return noApp()||erroIni||!CEL?ativar():telaInstalar(); // aplicativo instalado e ainda sem autorização
  if(!eu)return aviso(erroIni?'Não deu para entrar':'Entrar',erroIni?esc(erroIni):'Zelador e equipe de limpeza entram pelo link que a MM envia no WhatsApp. É só tocar no link uma vez neste celular.',(erroIni?'<button class="btn" data-act="nv-tentar">Tentar de novo</button>':'')+campo.replace('Ativar o aplicativo','Entrar com o link')+'<p style="margin-top:18px">É da equipe da MM? Entre com o seu e-mail e senha do portal e abra a aba Limpeza.</p><a class="btn pri" href="../#painel-limpeza">Entrar pelo portal</a>');
  if(r.m==='instalar'){if(podeInstalar()||instalou)return telaInstalar();location.replace(casa());return true}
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
  const r=route(),etiqueta=()=>{const x=route();if(x.m==='qr'&&x.cod)ui.viaQR=x.v};etiqueta();if(MOR)carregando=false; // só o endereço da etiqueta leva o código do condomínio: prova que a pessoa leu o QR Code
  render();if(!MOR&&!(r.m==='entrar'&&r.v))situar().catch(e=>{eu=null;erroIni=e.message}).then(()=>{carregando=false;render()});
  setInterval(puxar,30000);addEventListener('online',enviar);addEventListener('hashchange',etiqueta,true);addEventListener('hashchange',()=>puxar());document.addEventListener('visibilitychange',()=>{if(!document.hidden){enviar();puxar()}})}
 return {iniciar,tela,instalar,colar,reclamar,minhas,get morador(){return MOR},salvar,sair,link,mostrarLink,foto,fotoParaPdf,ampliar,guardar(){if(kind==='app')app=S},nome:id=>mm[id]||'',prefixo:()=>kind==='app'?cod+'_':'',
  get kind(){return kind},get desde(){return kind==='app'?desde:''},get pessoa(){return kind==='app'&&eu&&eu.mm?eu:null},get podeLink(){return !!(eu&&eu.mm&&eu.papel==='admin')},get trocar(){return !!(eu&&eu.mm)}}
})();
