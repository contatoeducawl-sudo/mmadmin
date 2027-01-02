/* Liga as telas do portal à API própria (pasta api/, PHP + MySQL).
   Mantém o mesmo jeito de chamar que as telas já usavam: window.supabase.createClient(...) */
(()=>{'use strict';
const API=new URL('../api/',document.currentScript.src).href,PADRAO='mm-sessao',ERRO_REDE={message:'Sem conexão com o servidor.',code:'rede',status:0,statusCode:0};
const ler=k=>{try{const s=JSON.parse(localStorage.getItem(k)||'null');return s&&s.token&&s.user?s:null}catch(e){return null}};
async function pedir(url,corpo,token){
 let r,j;
 try{const c=new AbortController(),t=setTimeout(()=>c.abort(),60000),bin=corpo instanceof Blob;
  try{r=await fetch(url,{method:'POST',cache:'no-store',credentials:'omit',signal:c.signal,headers:{'Content-Type':bin?'application/octet-stream':'application/json',...(token?{'X-MM-Sessao':token}:{})},body:bin?corpo:JSON.stringify(corpo)});j=await r.json()}finally{clearTimeout(t)}
 }catch(e){return{data:null,error:{...ERRO_REDE,status:r&&!r.ok?r.status:0}}}
 if(j&&j.error)return{data:null,error:{...j.error,statusCode:j.error.status}};
 return r.ok&&j&&'data'in j?{data:j.data,error:null}:{data:null,error:{...ERRO_REDE,status:r.status}}}
function createClient(_u,_k,op={}){
 const au=op.auth||{},guarda=au.persistSession!==false,CH=au.storageKey||PADRAO;
 let mem=null,conferida=!guarda;
 const sess=()=>guarda?ler(CH):mem,por=s=>{if(!guarda){mem=s;return}try{s?localStorage.setItem(CH,JSON.stringify(s)):localStorage.removeItem(CH)}catch(e){}};
 const chama=(o,p={})=>{const s=sess();return pedir(API,{op:o,...p},s&&s.token)};
 const publica=s=>s?{access_token:s.token,user:s.user}:null;

 function from(t){
  const p={op:'tabela',t,acao:'ler',filtros:[],ordem:[]};let um=0,ja=null;
  const grava=(a,l,x)=>{p.acao=a;p.linhas=l;if(x&&x.onConflict)p.conflito=x.onConflict;return b};
  const vai=async()=>{const s=sess(),r=await pedir(API,p,s&&s.token);if(r.error||!um)return r;const l=r.data||[];
   if(l.length===1||(um===2&&!l.length))return{data:l[0]||null,error:null};return{data:null,error:{code:'PGRST116',message:'Registro não encontrado.',status:406}}};
  const b={select(c){p.cols=c||'*';if(p.acao!=='ler')p.volta=true;return b},
   insert:l=>grava('inserir',l),upsert:(l,x)=>grava('gravar',l,x),update:l=>grava('alterar',l),delete:()=>grava('apagar'),
   eq(c,v){p.filtros.push(['eq',c,v]);return b},in(c,v){p.filtros.push(['in',c,[...v]]);return b},
   order(c,o){p.ordem.push([c,!o||o.ascending!==false]);return b},range(d,a){p.de=d;p.ate=a;return b},limit(n){p.de=0;p.ate=n-1;return b},
   single(){um=1;return b},maybeSingle(){um=2;return b},
   then(f,g){return(ja=ja||vai()).then(f,g)},catch(g){return b.then(undefined,g)},finally(f){return b.then().finally(f)}};
  return b}

 const auth={
  async signInWithPassword({email,password}){const r=await chama('entrar',{email,senha:password});if(r.error)return{data:{user:null,session:null},error:r.error};
   const s={token:r.data.token,user:r.data.user};por(s);conferida=true;return{data:{user:s.user,session:publica(s)},error:null}},
  // conta nova: quem autoriza é a pessoa da administração que está com o painel aberto
  async signUp({email,password}){const s=ler(PADRAO),r=await pedir(API,{op:'criar',email,senha:password},s&&s.token);return{data:{user:r.data&&r.data.user,session:null},error:r.error}},
  async signOut(){const s=sess();por(null);if(s)await pedir(API,{op:'sair'},s.token);return{error:null}},
  async getSession(){const s=sess();if(s&&!conferida){const r=await chama('sessao');if(!r.error){conferida=true;const a=sess();if(!r.data.user&&a&&a.token===s.token)por(null)}}return{data:{session:publica(sess())},error:null}},
  async updateUser({password}){const r=await chama('senha',{senha:password});return{data:{user:r.data&&r.data.user},error:r.error}},
  mfa:{
   async getAuthenticatorAssuranceLevel(){const r=await chama('fatores');return r.error?r:{data:{currentLevel:r.data.nivel,nextLevel:r.data.proximo},error:null}},
   async listFactors(){const r=await chama('fatores');return r.error?r:{data:{all:r.data.lista,totp:r.data.lista.filter(f=>f.status==='verified')},error:null}},
   async enroll({friendlyName}){const r=await chama('fator_novo',{nome:friendlyName});if(r.error)return r;
    let qr='';try{const q=qrcode(0,'M');q.addData(unescape(encodeURIComponent(r.data.uri)));q.make();qr=q.createDataURL(5,10)}catch(e){console.warn('[banco] qr',e)}
    return{data:{id:r.data.id,type:'totp',totp:{qr_code:qr,secret:r.data.secret,uri:r.data.uri}},error:null}},
   challengeAndVerify:({factorId,code})=>chama('fator_codigo',{fator:factorId,codigo:code}),
   unenroll:({factorId})=>chama('fator_tirar',{fator:factorId})}};

 const storage={from:balde=>{
  const assinar=async(l,seg)=>{const r=await chama('assinar',{balde,caminhos:l,segundos:seg});if(r.data)r.data.forEach(x=>{if(x.signedUrl)x.signedUrl=new URL(x.signedUrl,API).href});return r};
  const um=async(c,seg)=>{const r=await assinar([c],seg);return r.error?r:r.data[0]&&r.data[0].signedUrl?{data:r.data[0],error:null}:{data:null,error:{message:'Arquivo não encontrado.',code:'404',status:404,statusCode:404}}};
  return{createSignedUrls:assinar,createSignedUrl:um,
   async upload(c,f){const s=sess();return pedir(API+'?'+new URLSearchParams({enviar:balde,p:c}),f instanceof Blob?f:new Blob([f]),s&&s.token)},
   async download(c){const r=await um(c,300);if(r.error)return r;try{const f=await fetch(r.data.signedUrl);if(!f.ok)throw 0;return{data:await f.blob(),error:null}}catch(e){return{data:null,error:ERRO_REDE}}},
   remove:l=>chama('apagar_arquivos',{balde,caminhos:l})}}};

 /* tela que se atualiza sozinha: a cada poucos segundos pergunta quais tabelas mudaram */
 const canais=new Set();let relogio=null,vistas=null,vendo=false;
 async function olhar(){if(vendo||document.hidden||!sess())return;vendo=true;
  try{const r=await chama('mudancas');if(r.error||!canais.size)return;const a=vistas;vistas=r.data;
   if(a)for(const c of canais)for(const[t,f]of c.ouve)if((r.data[t]||0)!==(a[t]||0))f({table:t})}finally{vendo=false}}
 const channel=()=>{const c={ouve:[],on(_e,o,f){c.ouve.push([o.table,f]);return c},
  subscribe(f){canais.add(c);if(!relogio){vistas=null;olhar();relogio=setInterval(olhar,8000)}if(f)setTimeout(()=>f('SUBSCRIBED'),0);return c},unsubscribe:()=>removeChannel(c)};return c};
 const removeChannel=async c=>{canais.delete(c);if(!canais.size){clearInterval(relogio);relogio=vistas=null}return'ok'};

 return{from,rpc:(nome,args)=>chama('rpc',{nome,args:args||{}}),auth,storage,channel,removeChannel,
  functions:{invoke:async(_n,o)=>{const r=await chama('cobranca',(o&&o.body)||{});return r.error?{data:null,error:{message:r.error.message,context:{json:async()=>({erro:r.error.message})}}}:{data:r.data,error:null}}}}}
window.supabase={createClient};
})();
