'use strict';
/* Telas do monitoramento da limpeza. Os dados vêm de nuvem.js (banco do portal) ou de demo.js (demonstração). */
/* ---------- utilidades ---------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>iso(new Date());
const addD=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return iso(d)};
const diffD=(a,b)=>Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/864e5);
const br=s=>s?s.slice(0,10).split('-').reverse().join('/'):'—';
const hm=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};
const uid=()=>Math.random().toString(36).slice(2,10);
const dow=s=>new Date(s+'T12:00').getDay();
const DOW=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const DOWL=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const ini=n=>String(n||'?').split(/\s+/).filter(w=>/^[A-ZÀ-Ú]/.test(w)).slice(0,2).map(w=>w[0]).join('')||'?';
const first=n=>String(n||'').split(/[\s·]+/)[0];
const lst=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' e '+a[a.length-1];
const longDate=s=>new Date(s+'T12:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
const BASE=()=>location.origin+location.pathname;
const qrURL=a=>BASE()+'#qr/'+NV.prefixo()+a.id;
const RIMG=p=>NV.foto(p);

/* ---------- categorias, status ---------- */
const CAT={
 limp:{n:'Limpeza diária',c:'#1f5fa8',ex:['Varrer, aspirar e passar pano','Tirar o pó de móveis e balcões','Esvaziar as lixeiras do ambiente','Higienizar maçanetas e botoeiras']},
 lav:{n:'Lavagem e pisos',c:'#0e7c86',ex:['Lavagem de pisos e calçadas','Lavagem da garagem','Enceramento e polimento','Remoção de manchas']},
 vid:{n:'Vidros e espelhos',c:'#5a5a9a',ex:['Portas e janelas de vidro','Espelhos de elevadores e academia','Esquadrias e corrimãos','Vidros altos (empresa contratada)']},
 san:{n:'Banheiros e vestiários',c:'#7a3f8f',ex:['Lavar vasos, pias e mictórios','Repor papel e sabonete','Desinfetar pisos e paredes','Conferir mau cheiro']},
 hig:{n:'Higienização',c:'#2b7238',ex:['Aparelhos da academia','Mesas de jogos e brinquedos','Bancos da sauna','Espreguiçadeiras da piscina']}
};
const ST={pend:['Pendente',''],atr:['Atrasado','red'],nf:['Não feito','red'],conf:['Aguardando conferência','blue'],ok:['Conferido','ok'],ress:['Conferido com ressalva','warn'],ref:['Refazer','red']};
const SCORE={ok:1,ress:.8,conf:.7,ref:.2,nf:0,atr:0};
const chip=(t,k)=>`<span class="chip ${k||''}">${esc(t)}</span>`;
const QCF='Quem confere: o zelador ou a administração';
const stChip=s=>chip(ST[s][0],ST[s][1]);
const lvl=v=>v==null?'':v>=90?'ok':v>=75?'warn':'red';
const lvlT=v=>v==null?'sem dados':v>=90?'Ótimo':v>=75?'Regular':'Crítico';

/* ---------- modelos de área ---------- */
const D=(...h)=>({t:'dia',horas:h});
const W=(dias,...h)=>({t:'sem',dias,horas:h});
const M=(dia,h)=>({t:'mes',dia,horas:[h]});
const P=cada=>({t:'per',cada});
const GRP=[['circ','Circulação e acesso'],['lazer','Lazer e convivência'],['ext','Áreas externas']];
const MODELOS=[
 {n:'Hall de entrada',g:'circ',img:'img/hall.jpg',rots:[['Limpeza do hall','limp',D('08:00','14:00'),['Varrer e passar pano úmido no piso','Tirar o pó do balcão, móveis e quadros','Esvaziar as lixeiras','Higienizar maçanetas e interfone']],['Vidros da entrada','vid',W([2,5],'15:00'),['Limpar portas de vidro por dentro e por fora','Limpar espelhos','Tirar marcas de mão']]]},
 {n:'Elevadores',g:'circ',img:'img/elevador.jpg',rots:[['Limpeza dos elevadores','limp',D('09:00','16:00'),['Limpar espelhos e painéis de inox','Higienizar botoeiras da cabine e dos andares','Passar pano no piso da cabine','Aspirar o trilho da porta']]]},
 {n:'Escadas e corredores',g:'circ',img:'img/escada.jpg',rots:[['Varrição e pano úmido','limp',W([1,4],'16:00'),['Varrer todos os lances','Passar pano úmido','Limpar corrimãos','Tirar teias e pó dos rodapés']],['Janelas das escadas','vid',M(20,'15:00'),['Limpar vidros das janelas','Limpar esquadrias e peitoris']]]},
 {n:'Portaria e guarita',g:'circ',img:'img/portaria.jpg',rots:[['Limpeza da portaria','limp',D('07:00'),['Varrer e passar pano','Limpar o balcão','Esvaziar a lixeira']],['Vidros da guarita','vid',W([5],'15:00'),['Limpar os vidros por dentro e por fora','Limpar o portão de pedestres']]]},
 {n:'Banheiros comuns',g:'circ',img:'img/banheiro.jpg',rots:[['Limpeza e reposição','san',D('10:00','17:00'),['Lavar vasos, mictórios e pias','Repor papel higiênico, papel toalha e sabonete','Limpar espelhos','Passar pano no piso com desinfetante','Esvaziar as lixeiras','Conferir mau cheiro e vazamentos']],['Lavagem completa','lav',W([3],'14:00'),['Lavar piso e paredes azulejadas','Limpar ralos','Limpar portas e divisórias']]]},
 {n:'Garagem',g:'circ',img:'img/garagem.jpg',rots:[['Varrição da garagem','limp',W([2,4],'11:00'),['Varrer vagas e rampas','Recolher papéis e folhas','Limpar grelhas de ralo']],['Lavagem do piso da garagem','lav',M(10,'17:00'),['Avisar os moradores com antecedência','Lavar o piso com máquina','Remover manchas de óleo','Secar as rampas']]]},
 {n:'Piscina',g:'lazer',img:'img/piscina.jpg',rots:[['Limpeza do deck e espreguiçadeiras','limp',D('09:00'),['Varrer e lavar o deck','Higienizar espreguiçadeiras e mesas','Limpar o chuveiro e o lava-pés','Esvaziar as lixeiras','Recolher objetos esquecidos']]]},
 {n:'Sauna',g:'lazer',img:'img/sauna.jpg',rots:[['Higienização da sauna','hig',W([1,3,5],'10:00'),['Lavar bancos e encostos de madeira','Lavar o piso com desinfetante','Limpar a ducha e o vidro da porta','Deixar a porta aberta para ventilar']]]},
 {n:'Academia',g:'lazer',img:'img/academia.jpg',rots:[['Higienização dos aparelhos','hig',D('08:30'),['Higienizar bancos, pegadores e halteres','Limpar esteiras e bicicletas','Passar pano no piso','Repor álcool em gel e papel']],['Espelhos da academia','vid',W([1,4],'09:00'),['Limpar espelhos','Limpar vidros e janelas']]]},
 {n:'Salão de festas',g:'lazer',img:'img/salao.jpg',rots:[['Limpeza pós-evento','limp',W([1],'12:00'),['Recolher o lixo do evento','Lavar o piso','Limpar a copa, a pia e a geladeira','Limpar os banheiros do salão','Avisar o zelador de algum dano']]]},
 {n:'Salão de jogos',g:'lazer',img:'img/jogos.jpg',rots:[['Limpeza do salão de jogos','limp',W([1,3,5],'11:00'),['Aspirar e passar pano no piso','Limpar mesas de sinuca, pingue-pongue e pebolim','Higienizar controles e joysticks','Tirar o pó de poltronas e prateleiras','Esvaziar as lixeiras']]]},
 {n:'Brinquedoteca',g:'lazer',img:'img/brinquedoteca.jpg',rots:[['Higienização da brinquedoteca','hig',D('10:30'),['Higienizar brinquedos','Limpar tapetes e almofadas','Passar pano no piso','Organizar os brinquedos']]]},
 {n:'Churrasqueira e espaço gourmet',g:'lazer',img:'img/gourmet.jpg',rots:[['Limpeza do espaço gourmet','limp',W([1],'13:00'),['Retirar cinzas e lavar grelhas','Desengordurar bancada e pia','Lavar o piso','Esvaziar as lixeiras']]]},
 {n:'Playground',g:'lazer',img:'img/playground.jpg',rots:[['Limpeza dos brinquedos','hig',W([1,4],'10:00'),['Higienizar brinquedos','Recolher lixo e objetos cortantes','Varrer o piso emborrachado']]]},
 {n:'Quadra esportiva',g:'lazer',img:'img/quadra.jpg',rots:[['Limpeza da quadra','lav',W([2],'08:00'),['Varrer a quadra','Lavar o piso','Limpar arquibancada e bancos']]]},
 {n:'Vestiários',g:'lazer',img:'img/banheiro.jpg',rots:[['Limpeza dos vestiários','san',D('11:00'),['Lavar chuveiros, pias e vasos','Repor papel e sabonete','Desinfetar o piso','Limpar armários e bancos']]]},
 {n:'Espaço pet',g:'lazer',img:'img/pet.jpg',rots:[['Limpeza do espaço pet','hig',D('09:30'),['Recolher dejetos','Lavar e desinfetar o piso','Repor saquinhos','Limpar bebedouros']]]},
 {n:'Coworking e sala de estudos',g:'lazer',img:'img/coworking.jpg',rots:[['Limpeza do coworking','limp',D('08:00'),['Tirar o pó de mesas e cadeiras','Higienizar teclados de uso comum','Aspirar o piso','Esvaziar as lixeiras']]]},
 {n:'Calçada e entrada',g:'ext',img:'img/portaria.jpg',rots:[['Varrição da calçada','limp',D('07:30'),['Varrer a calçada e a entrada','Recolher folhas e papéis','Limpar a lixeira da calçada']],['Lavagem da calçada','lav',W([6],'10:00'),['Lavar a calçada e a entrada de pedestres','Limpar o portão e a grade']]]},
 {n:'Jardins e caminhos',g:'ext',img:'img/jardim.jpg',rots:[['Limpeza dos caminhos','limp',W([1,3,5],'08:00'),['Varrer caminhos e passeios','Recolher folhas e papéis','Limpar bancos e pergolados']]]}
];
const mkRot=([nome,cat,f,itens],resp)=>({id:uid(),nome,cat,f:JSON.parse(JSON.stringify(f)),itens:itens.slice(),resp:resp||'',fa:cat==='lav',fd:true,cert:false,desde:today(),dh:hm()});

/* ---------- estado ---------- */
let S=null,ui={ex:null,cf:null,flt:null},snap=null,EX=new Map();
/* Limpa dados vindos de fora (backup importado ou armazenamento local) antes de usar.
   Campos de identificação, horários, datas e fotos só aceitam o formato esperado,
   para que um arquivo adulterado não consiga injetar código na página. */
const BAD_KEYS=new Set(['__proto__','constructor','prototype']);
const ID_KEYS=new Set(['id','area','rot','resp','sess']);
const TIME_KEYS=new Set(['ini','fim','hora','prazo','dh']);
const DATE_KEYS=new Set(['data','inicio','seedDay','ult','desde']);
const ENUM_KEYS=new Set(['st','papel','cat','t']);
const IMG_LIST_KEYS=new Set(['antes','depois','fotos']);
const okImg=v=>typeof v==='string'&&(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)||/^img\/[\w-]+\.(jpg|jpeg|png|webp)$/.test(v)||/^fotos\/[0-9a-f]{32}\.(jpg|png|webp)$/.test(v));
function clean(v,key,depth=0){
 if(depth>12)return null;
 if(Array.isArray(v)){if(IMG_LIST_KEYS.has(key))return v.filter(okImg).slice(0,8);if(key==='horas')return v.map(x=>String(x).replace(/[^\d:]/g,'').slice(0,5));return v.slice(0,50000).map(x=>clean(x,'',depth+1))}
 if(v&&typeof v==='object'){const o={};for(const k of Object.keys(v)){if(BAD_KEYS.has(k))continue;o[k]=clean(v[k],k,depth+1)}return o}
 if(typeof v==='string'){
  if(ID_KEYS.has(key)||key==='k')return v.replace(/[^\w|.:-]/g,'').slice(0,80);
  if(TIME_KEYS.has(key))return v.replace(/[^\d:]/g,'').slice(0,5);
  if(DATE_KEYS.has(key))return v.replace(/[^\d-]/g,'').slice(0,10);
  if(ENUM_KEYS.has(key))return v.replace(/\W/g,'').slice(0,20);
  if(key==='img')return okImg(v)?v:'img/hall.jpg';
  return v.slice(0,5000)}
 if(typeof v==='number')return Number.isFinite(v)?v:0;
 if(typeof v==='boolean'||v==null)return v;
 return null}
function validState(s){return s&&typeof s==='object'&&s.v===2&&Array.isArray(s.areas)&&Array.isArray(s.pessoas)&&Array.isArray(s.ex)&&Array.isArray(s.oc)&&s.cond&&typeof s.cond==='object'&&s.areas.every(a=>a&&Array.isArray(a.rots)&&a.rots.every(r=>r&&r.f&&Array.isArray(r.itens)))}
function save(){NV.guardar();NV.salvar()}
function commit(){S.touched=true;save();render()}
function idx(){EX=new Map();for(const e of S.ex){const l=EX.get(e.k);if(!l||e.ts>l.ts)EX.set(e.k,e)}}
const me=()=>NV.pessoa||(S.sess&&S.pessoas.find(p=>p.id===S.sess));
const pN=id=>{const p=S.pessoas.find(x=>x.id===id);return p?p.nome:NV.nome(id)||(id?'Pessoa removida':'—')};
const areaOf=id=>S.areas.find(a=>a.id===id)||(S.off||[]).find(a=>a.id===id);
const rotOf=id=>{for(const a of S.areas.concat(S.off||[])){const r=a.rots.find(x=>x.id===id);if(r)return [a,r]}return [null,null]};

/* ---------- agenda ---------- */
function dueOn(r,d){const f=r.f;if(f.t==='dia')return true;if(f.t==='sem')return f.dias.includes(dow(d));if(f.t==='mes')return +d.slice(8)===+f.dia;return false}
function freqT(f){if(f.t==='dia')return `Todo dia, até ${lst(f.horas)}`;if(f.t==='sem')return `${lst(f.dias.slice().sort().map(d=>DOW[d]))}, até ${lst(f.horas)}`;if(f.t==='mes')return `Todo dia ${f.dia} do mês, até ${f.horas[0]}`;return `A cada ${f.cada} dias`}
/* Só conta o que já foi carregado (NV.desde) e a partir do dia em que o serviço foi cadastrado. */
function daySlots(d,filter){const out=[];if(NV.desde&&d<NV.desde)return out;S.areas.forEach(a=>a.rots.forEach(r=>{if(r.f.t==='per'||!dueOn(r,d)||(r.desde&&d<r.desde))return;if(filter&&!filter(a,r))return;r.f.horas.forEach((h,i)=>{const k=`${r.id}|${d}|${i}`;if(d===r.desde&&r.dh&&h<=r.dh&&!EX.has(k))return;out.push({a,r,d,i,h,k})})}));return out.sort((x,y)=>x.h<y.h?-1:x.h>y.h?1:0)}
function slotSt(s){const e=EX.get(s.k);if(!e){if(s.d<today())return 'nf';if(s.d===today()&&hm()>s.h)return 'atr';return 'pend'}return e.st}
function rangeIdx(from,to,filter){if(S.inicio&&from<S.inicio)from=S.inicio;let n=0,t=0;for(let d=from;d<=to;d=addD(d,1)){for(const s of daySlots(d,filter)){const st=slotSt(s);if(st==='pend')continue;n++;t+=SCORE[st]}}return n?Math.round(t/n*100):null}
function perInfo(r){let last=null;for(const e of S.ex)if(e.rot===r.id&&e.st!=='ref'&&(!last||e.data>last.data))last=e;if(r.ult&&!(last&&last.data>=r.ult))last={data:r.ult};const base=last?last.data:null;const next=base?addD(base,r.f.cada):today();const left=diffD(today(),next);return {last,next,left,st:left<0?'red':left<=Math.max(3,Math.round(r.f.cada*.1))?'warn':'ok',txt:!last?'Nunca registrado':left<0?`Vencido há ${-left} dia(s)`:left===0?'Vence hoje':`Vence em ${left} dia(s)`}}
function perList(filter){const out=[];S.areas.forEach(a=>a.rots.forEach(r=>{if(r.f.t==='per'&&(!filter||filter(a,r)))out.push({a,r,...perInfo(r)})}));return out.sort((x,y)=>x.left-y.left)}
function counts(sl){const c={tot:sl.length,ok:0,ress:0,conf:0,ref:0,atr:0,nf:0,pend:0};sl.forEach(s=>c[slotSt(s)]++);return c}
function areaSt(a,d){const sl=daySlots(d,x=>x===a);const c=counts(sl);const k=c.ref||c.atr||c.nf?'red':c.conf?'blue':c.ress?'warn':c.ok&&!c.pend?'ok':c.ok?'ok':'';return {sl,c,k}}

/* ---------- fotos ---------- */
const PHC=new Map();const ph=src=>PHC.get(src)||src;
async function prepPh(list){await Promise.all([...new Set(list)].filter(x=>x&&!String(x).startsWith('data:')&&!PHC.has(x)).map(src=>new Promise(ok=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas'),k=Math.min(1,1000/im.width);c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);PHC.set(src,c.toDataURL('image/jpeg',.8))}catch(e){}ok()};im.onerror=()=>ok();NV.fotoParaPdf(src).then(u=>{im.src=u},()=>ok())})))}
/* A foto é reduzida no aparelho para caber em 100 KB: usa o maior tamanho e a melhor qualidade que cabem. */
const FOTO_MAX=1e5,FOTO_LADOS=[1600,1280,1024,800],FOTO_QUAL=[.86,.8,.74,.68,.62];
function stampPhoto(file,label){return new Promise((ok,no)=>{const u=URL.createObjectURL(file);const im=new Image();im.onload=()=>{let r='';try{for(const lado of FOTO_LADOS){const c=stampCanvas(im,lado,label);for(const q of FOTO_QUAL){r=c.toDataURL('image/jpeg',q);if((r.length-23)*.75<=FOTO_MAX)break}if((r.length-23)*.75<=FOTO_MAX)break}}catch(e){}URL.revokeObjectURL(u);r?ok(r):no()};im.onerror=()=>{URL.revokeObjectURL(u);no()};im.src=u})}
function stampCanvas(im,lado,label){const k=Math.min(1,lado/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,c.width,c.height);
  const fs=Math.max(14,Math.round(c.width/38));const h=fs*2.9;g.fillStyle='rgba(13,34,54,.82)';g.fillRect(0,c.height-h,c.width,h);g.fillStyle='#e0bd76';g.fillRect(0,c.height-h,c.width,Math.max(3,fs/5));
  g.font=`700 ${fs}px system-ui,sans-serif`;g.fillStyle='#fff';g.textBaseline='middle';g.fillText(label[0],fs*.7,c.height-h*.62,c.width-fs*1.4);g.font=`${Math.round(fs*.8)}px system-ui,sans-serif`;g.fillStyle='#cfe0f0';g.fillText(label[1],fs*.7,c.height-h*.25,c.width-fs*1.4);
  return c}
const stampTxt=a=>{const d=new Date();return [`${S.cond.nome} · ${a?a.nome:''}`,`${d.toLocaleDateString('pt-BR')} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} · ${me()?me().nome:'Morador'}`]};
const thumbs=(l,lg)=>l&&l.length?`<div class="thumbs${lg?' lg':''}">${l.map(s=>`<img src="${esc(RIMG(s))}" alt="Foto do serviço" data-act="zoom" data-id="${esc(s.startsWith('data:')?'':s)}" loading="lazy">`).join('')}</div>`:'';
function phPicker(key,list,label,req){return `<div class="phs">${list.map((s,i)=>`<div class="p"><img src="${esc(s)}" alt="Foto ${i+1}"><button type="button" data-act="ph-del" data-id="${esc(key)}:${i}" aria-label="Remover foto">×</button></div>`).join('')}${list.length<4?`<label class="add"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>${esc(label)}${req?'<small>obrigatória</small>':''}<input type="file" accept="image/*" capture="environment" data-ph="${key}"></label>`:''}</div>`}

/* ---------- interface base ---------- */
function toast(m,undo){const t=$('toast');t.innerHTML=esc(m)+(undo?' <button type="button" data-act="undo">Desfazer</button>':'');t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,undo?7000:3800)}
let onSave=null;
function modal(title,html){$('mt').textContent=title;$('mb').innerHTML=html;$('ov').hidden=false;const f=$('mb').querySelector('input:not([type=hidden]),select,textarea');if(f&&!('ontouchstart' in window))f.focus()}
function close(){$('ov').hidden=true;$('mb').innerHTML='';onSave=null;stopCam()}
function fld(f,v){const val=v[f.k]??f.d??'';const w=f.w?' w':'';const sh=f.when?` data-when="${f.when.join(',')}"`:'';const lab=`${esc(f.l)}${f.req?' *':''}${f.h?` <small class="mut">${esc(f.h)}</small>`:''}`;
 if(f.t==='checks')return `<fieldset class="w"${sh}><legend>${lab}</legend>${f.o.map(([k,l])=>`<label><input type="checkbox" name="${f.k}" value="${esc(k)}"${(val||[]).map(String).includes(String(k))?' checked':''}>${esc(l)}</label>`).join('')}</fieldset>`;
 if(f.t==='bool')return `<fieldset class="w"${sh}><label><input type="checkbox" name="${f.k}"${val?' checked':''}>${esc(f.l)}</label></fieldset>`;
 if(f.t==='sel')return `<label class="f${w}"${sh}>${lab}<select name="${f.k}"${f.req?' required':''}>${f.o.map(([k,l])=>`<option value="${esc(k)}"${String(k)===String(val)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
 if(f.t==='area')return `<label class="f w"${sh}>${lab}<textarea name="${f.k}" rows="${f.rows||4}"${f.req?' required':''}>${esc(val)}</textarea></label>`;
 return `<label class="f${w}"${sh}>${lab}<input name="${f.k}" type="${f.t||'text'}" value="${esc(val)}"${f.req?' required':''}${f.min!=null?` min="${f.min}"`:''}${f.ph?` placeholder="${esc(f.ph)}"`:''}></label>`}
function form(title,fields,v,cb,pre='',okl='Salvar'){modal(title,`${pre}<form id="mf" novalidate>${fields.map(f=>fld(f,v||{})).join('')}</form><p class="mut" id="mferr" style="color:var(--red)" hidden></p><div class="acts"><button type="button" class="btn ghost" data-act="close">Cancelar</button><button type="button" class="btn pri" data-act="msave">${esc(okl)}</button></div>`);onSave=()=>{const fm=$('mf');const o={};for(const f of fields){if(f.t==='checks')o[f.k]=[...fm.querySelectorAll(`[name="${f.k}"]:checked`)].map(x=>x.value);else if(f.t==='bool')o[f.k]=fm.querySelector(`[name="${f.k}"]`).checked;else{const el=fm.querySelector(`[name="${f.k}"]`);o[f.k]=el?el.value.trim():''}
  const hid=f.when&&!f.when.includes(fm.querySelector('[name="t"]')?.value);if(f.req&&!hid&&!o[f.k]){$('mferr').hidden=false;$('mferr').textContent=`Preencha: ${f.l}`;return}}
 const r=cb(o);if(r===false)return;close();commit()};whenUpd()}
function whenUpd(){const fm=$('mf');if(!fm)return;const t=fm.querySelector('[name="t"]');if(!t)return;fm.querySelectorAll('[data-when]').forEach(el=>el.hidden=!el.dataset.when.split(',').includes(t.value))}
function del(msg,fn){snap=JSON.stringify(S);fn();commit();toast(msg,true)}

/* ---------- login ---------- */
const PAP={admin:'Síndico / administração',zelador:'Zelador',equipe:'Equipe de limpeza'};
const MODE_PAP={adm:'admin',eq:'equipe',zl:'zelador'};
const MODE_HOME={adm:'#adm',eq:'#eq/hoje',zl:'#zl/conf'};
function loginCard(mode,next){if(NV.kind!=='demo')return `<div class="qp"><div class="card"><h2>Esta parte não é do seu acesso</h2><p>O seu acesso é de ${esc(PAP[me()?me().papel:'']||'consulta')}.</p><a class="btn pri" href="${me()?MODE_HOME[{admin:'adm',zelador:'zl',equipe:'eq'}[me().papel]]:'#entrar'}">Voltar para o meu app</a></div></div>`;const pap=MODE_PAP[mode];const ps=S.pessoas.filter(p=>!pap||p.papel===pap);
 return `<div class="${mode==='adm'?'main':'zel'}" style="max-width:560px;margin:0 auto"><div class="card"><h2>Entrar como ${esc(PAP[pap]||'')}</h2><p class="mut">Nesta demonstração não há senha. Escolha quem vai usar.</p><div class="lgpick">${ps.map(p=>`<button type="button" data-act="login" data-id="${esc(p.id)}" data-next="${esc(next||MODE_HOME[mode])}"><span class="av">${esc(ini(p.nome))}</span><span style="flex:1"><b>${esc(p.nome)}</b><small>${esc(p.func||PAP[p.papel])}</small></span></button>`).join('')||'<p class="empty">Ninguém cadastrado com essa função.</p>'}</div></div></div>`}
function whoHTML(){const p=me();return p?`<span class="av" style="width:30px;height:30px;font-size:12px">${esc(ini(p.nome))}</span><span style="max-width:14em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(first(p.nome))}</span><button type="button" class="lk" data-act="logout">Sair</button>`:''}

/* ---------- SVGs ---------- */
const IC={hoje:'<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',qr:'<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2"/>',oc:'<path d="M12 3l9 16H3zM12 10v4M12 17v.5"/>',hist:'<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2"/>',conf:'<path d="M5 12l4 4l10-10"/>',rel:'<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3"/>',area:'<path d="M3 21V8l9-5l9 5v13M9 21v-6h6v6"/>'};
const QRI='<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="10" fill="#022541"/><path d="M10 10h11v11H10zM27 10h11v11H27zM10 27h11v11H10z" fill="none" stroke="#e0bd76" stroke-width="3"/><path d="M14 14h3v3h-3zM31 14h3v3h-3zM14 31h3v3h-3zM27 27h4v4h-4zM34 27h4v4h-4zM27 34h4v4h-4zM34 34h4v4h-4z" fill="#e0bd76"/></svg>';
function gauge(v,label){const p=v==null?0:v/100;const a=Math.PI*(1-p);const x=60+48*Math.cos(a),y=62-48*Math.sin(a);const col=v==null?'#999':v>=90?'var(--ok)':v>=75?'var(--warn)':'var(--red)';
 return `<div class="gauge"><svg viewBox="0 0 120 72" role="img" aria-label="Índice de limpeza ${v??'sem dados'}"><path d="M12 62a48 48 0 0 1 96 0" fill="none" stroke="var(--pan)" stroke-width="12" stroke-linecap="round"/>${v?`<path d="M12 62A48 48 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round"/>`:''}<text x="60" y="58" text-anchor="middle" font-size="26" font-weight="600" fill="currentColor">${v??'—'}</text></svg><div><b style="font-size:20px;color:${col}">${lvlT(v)}</b><br><small>${esc(label||'')}</small></div></div>`}
function qrSVG(text){try{const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:4,margin:2,scalable:true})}catch(e){return '<p class="mut">QR indisponível</p>'}}

/* ---------- roteamento ---------- */
function route(){let h=location.hash.slice(1);try{h=decodeURIComponent(h)}catch(e){};const [m,...rest]=h.split('/');const q=m==='qr'&&/^([0-9a-f]{12})_(.+)$/.exec(rest[0]||'');return {m,v:q?q[2]:rest[0]||'',cod:q?q[1]:'',arg:rest.slice(1).join('/')}}
function render(){const r=route();if(NV.tela(r))return;idx();
 const mm=r.m==='qr'||r.m==='exec'?(me()?{admin:'adm',zelador:'zl',equipe:'eq'}[me().papel]:''):r.m==='conf'?'zl':r.m;
 topo(mm);let html='';
 if(r.m==='qr')html=qrPage(r.v);
 else if(r.m==='exec')html=need('equipe',location.hash)||execPage(r.v+(r.arg?'/'+r.arg:''));
 else if(r.m==='conf')html=need('zelador',location.hash)||confPage(r.v);
 else if(r.m==='adm')html=need('admin',location.hash,'adm')||admin(r.v,r.arg);
 else if(r.m==='eq')html=need('equipe',location.hash,'eq')||equipe(r.v||'hoje');
 else if(r.m==='zl')html=need('zelador',location.hash,'zl')||zelador(r.v||'conf');
 $('app').innerHTML=html;
 document.title=`${{adm:'Painel',eq:'Equipe',zl:'Zelador',qr:'Ambiente',exec:'Registrar serviço',conf:'Conferir serviço'}[r.m]||''} · Limpeza · MM Administração`}
function topo(mm){const p=me();$('modes').hidden=!(NV.kind==='demo'||(p&&p.papel==='admin'));document.querySelectorAll('.modes a').forEach(a=>{a.classList.toggle('on',a.dataset.m===mm);a.hidden=NV.kind!=='demo'&&a.dataset.m==='eq'});$('who').innerHTML=whoHTML()}
function need(pap,next,mode){const p=me();if(p&&(p.papel===pap||(pap==='zelador'&&p.papel==='admin')))return '';const md=mode||{equipe:'eq',zelador:'zl',admin:'adm'}[pap];return loginCard(md,next)}

/* ---------- site v2 ---------- */
const ICAT={limp:'<path d="M12 3c.6 3.8 2 5.2 5.8 5.8C14 9.4 12.6 10.8 12 14.6c-.6-3.8-2-5.2-5.8-5.8C10 8.2 11.4 6.8 12 3zM18.5 14c.3 1.8 1 2.5 2.8 2.8c-1.8.3-2.5 1-2.8 2.8c-.3-1.8-1-2.5-2.8-2.8c1.8-.3 2.5-1 2.8-2.8zM6 15.5c.25 1.4.8 1.95 2.2 2.2c-1.4.25-1.95.8-2.2 2.2c-.25-1.4-.8-1.95-2.2-2.2c1.4-.25 1.95-.8 2.2-2.2z"/>',
 lav:'<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
 vid:'<path d="M4 4h16v16H4zM12 4v16M4 12h16M7 7l3 3"/>',
 san:'<path d="M6 4h5v7H6zM4 11h14a1 1 0 0 1 1 1a7 7 0 0 1-7 7H9a5 5 0 0 1-5-5zM9 19l-1 2M15 19l1 2"/>',
 hig:'<path d="M9 3h4v3H9zM8 6h6l1 3v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9zM15 4h3M17 6l2-1M17 2l2 1"/>'};
const ciHTML=(k,sm)=>`<span class="ci${sm?' sm':''}" style="background:${CAT[k].c}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICAT[k]}</svg></span>`;
function gauge2(v,label){const segs=[[0,60,'#c9403a'],[60,75,'#e88a2e'],[75,85,'#e5b92a'],[85,92,'#86b84a'],[92,100,'#2f9e5a']];const cx=150,cy=150,R=110;const pt=(p,r)=>{const a=Math.PI*(1-p/100);return [cx+r*Math.cos(a),cy-r*Math.sin(a)]};
 const arcs=segs.map(([a,b,c])=>{const [x1,y1]=pt(a+.8,R),[x2,y2]=pt(b-.8,R);return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${c}" stroke-width="26" fill="none"/>`}).join('');
 const [nx,ny]=pt(v??0,84);const col=v==null?'#999':(segs.find(s=>v>=s[0]&&v<=s[1])||segs[0])[2];
 return `<div class="gauge2"><svg viewBox="0 0 300 170" role="img" aria-label="Índice de limpeza ${v??'sem dados'}">${arcs}${v!=null?`<line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--nv)" stroke-width="5" stroke-linecap="round"/>`:''}<circle cx="${cx}" cy="${cy}" r="10" fill="var(--nv)"/><text x="40" y="168" font-size="12" fill="currentColor" opacity=".6" text-anchor="middle">0</text><text x="260" y="168" font-size="12" fill="currentColor" opacity=".6" text-anchor="middle">100</text></svg><div class="v">${v??'—'}</div><small class="mut">de 100 pontos${label?' · '+esc(label):''}</small><div class="lb"><i style="background:${col}"></i>${v==null?'Sem dados':'Limpeza '+{Ótimo:'ótima',Regular:'regular',Crítico:'crítica'}[lvlT(v)]}</div></div>`}
/* ---------- ADMINISTRAÇÃO ---------- */
const SI={amb:'<path d="M4 7h10M4 17h6M18 7h2M14 17h6"/><circle cx="16" cy="7" r="2.5"/><circle cx="12" cy="17" r="2.5"/>',painel:'<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>',areas:'<path d="M3 21V8l9-5l9 5v13M9 21v-6h6v6"/>',equipe:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',registros:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',ocorr:'<path d="M12 3l9 16H3zM12 10v4M12 17v.5"/>',relat:'<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3"/>',etiq:'<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2"/>',config:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'};
const AN=[['HOJE'],['painel','Visão geral'],['ocorr','Ocorrências'],['registros','Registros e fotos'],['LIMPEZA'],['amb','Ambientes'],['areas','Áreas e QR Codes'],['equipe','Equipe'],['etiq','Etiquetas QR'],['GESTÃO'],['relat','Relatórios'],['config','Configurações']];
// menu do celular: #adm mostra os blocos, #adm/menu/<n> mostra os itens do bloco (no computador vale o menu do lado)
function admMenu(v,arg,on,nOc){const G=[];AN.forEach(([k,l])=>l?G[G.length-1].i.push([k,l]):G.push({n:k[0]+k.slice(1).toLowerCase(),i:[]}));
 const svg=p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`,num=n=>n?`<span class="mnum">${n}</span>`:'',seta=svg('<path d="M15 5l-7 7 7 7"/>'),grade=svg('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>'),ic=['painel','amb','relat'];
 if(v&&v!=='menu'){const p=G.findIndex(g=>g.i.some(([k])=>k===on));return {ini:false,html:`<div class="mbar"><a href="#adm/menu/${p}">${seta}${G[p].n}</a><b>${G[p].i.find(([k])=>k===on)[1]}</b></div>`}}
 const g=v==='menu'&&/^\d$/.test(arg)&&G[+arg];
 return {ini:true,html:`<nav class="mini" aria-label="Menu da limpeza">${g?`<div class="mbar"><a href="#adm">${grade}Menu</a><b>${g.n}</b></div><div class="mgrid">${g.i.map(([k,l])=>`<a class="mtile" href="#adm/${k}"><i>${svg(SI[k])}</i>${l}${k==='ocorr'?num(nOc):''}</a>`).join('')}</div>`
  :`<div class="mhero"><h1>Limpeza</h1><p>${esc(S.cond.nome)}</p></div><div class="mup"><div class="mgrid">${G.map((g,i)=>`<a class="mblk" href="#adm/menu/${i}">${svg(SI[ic[i]])}${i===0?num(nOc):''}<b>${g.n}</b><small>${g.i.map(([,l])=>l).join(', ')}</small></a>`).join('')}${NV.trocar?`<a class="mblk" href="#mm">${svg('<path d="M7 7h12l-3-3M17 17H5l3 3"/>')}<b>Trocar de condomínio</b></a>`:''}</div></div>`}</nav>`}}
function admin(v,arg){const nOc=S.oc.filter(o=>o.st==='aberta').length;const V={painel,areas:admAreas,amb:admAmb,area:()=>admArea(arg),equipe:admEquipe,registros:admReg,ocorr:()=>ocList(true),relat:admRel,etiq:admEtiq,config:admCfg}[v]||painel;const on=v==='area'?'areas':AN.some(([k,l])=>l&&k===v)?v:'painel';
 const M=admMenu(v,arg,on,nOc);
 return `<div class="adm${M.ini?' ini':''}">${M.html}<nav class="side" aria-label="Painel"><div class="cond"><b>${esc(S.cond.nome)}</b>${esc(S.cond.end)}</div>${AN.map(([k,l])=>l?`<a href="#adm/${k}"${k===on?' class="on" aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${SI[k]}</svg>${l}${k==='ocorr'&&nOc?chip(nOc,'red'):''}</a>`:`<div class="gl">${k}</div>`).join('')}${NV.trocar?`<div class="gl">MM</div><a href="#mm"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h12l-3-3M17 17H5l3 3"/></svg>Trocar de condomínio</a>`:''}</nav><div class="main">${V()}</div></div>`}
function painel(){const T=today();const sl=daySlots(T);const c=counts(sl);const v7=rangeIdx(addD(T,-6),T),v30=rangeIdx(addD(T,-29),T);
 const days=[...Array(14)].map((_,i)=>addD(T,i-13));const bars=days.map(d=>[d,rangeIdx(d,d)]);
 const late=sl.filter(s=>['atr','ref'].includes(slotSt(s)));const per=perList().filter(p=>p.st!=='ok');const oc=S.oc.filter(o=>o.st==='aberta');
 const cfs=S.ex.filter(e=>e.st==='conf'&&EX.get(e.k)===e).sort((a,b)=>a.ts-b.ts);
 const catRows=Object.entries(CAT).map(([k,c])=>[c.n,rangeIdx(addD(T,-6),T,(a,r)=>r.cat===k),k]).filter(x=>x[1]!=null);
 return `<div class="phd"><div><small>${esc(longDate(T))}</small><h1>Limpeza de hoje</h1></div><div class="row"><button class="btn pri" data-act="pdf-dia" data-id="${esc(T)}">Relatório do dia em PDF</button></div></div>
 ${S.areas.length?'':'<div class="infb"><b>Comece pelos ambientes.</b> Em <a href="#adm/amb">Ambientes</a>, ligue o que este condomínio tem. Depois cadastre a <a href="#adm/equipe">equipe</a> e escolha quem cuida de cada serviço.</div>'}<div class="kpis">${[['',c.tot,'serviços previstos hoje',IC.hoje],['ok',c.ok+c.ress,'conferidos e aprovados',IC.conf],['blue',c.conf,'aguardando conferência',IC.hist],[c.atr?'red':'',c.atr,'atrasados',IC.oc],[c.ref?'red':'',c.ref,'mandados refazer','<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/>']].map(([k,n,l,ic])=>`<a class="kpi ${k}" href="${k==='blue'?'#zl/conf':'#adm/registros'}"><span class="ki"><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg></span><b>${n}</b>${l}</a>`).join('')}</div>
 <div class="card"><h2>Situação por área</h2><p class="mut">Cada quadrado é um serviço previsto para hoje. Toque na área para ver a página do QR Code.</p><div class="xr">${S.areas.map(a=>{const x=areaSt(a,T);const per=a.rots.filter(r=>r.f.t==='per').map(r=>perInfo(r));
  return `<a class="xt ${x.k||(per.some(p=>p.st==='red')?'red':per.some(p=>p.st==='warn')?'warn':'')}" href="#qr/${esc(a.id)}"><span class="hd">${ciHTML((a.rots[0]||{cat:'limp'}).cat,1)}<b>${esc(a.nome)}</b></span><small>${x.sl.length?`${x.c.ok+x.c.ress+x.c.conf} de ${x.sl.length} feitos`:per.length?esc(per[0].txt):'nada previsto hoje'}</small><span class="sl">${x.sl.map(s=>{const st=slotSt(s);return `<i class="sq ${ST[st][1]}" title="${esc(s.r.nome+' até '+s.h+': '+ST[st][0])}"></i>`}).join('')}</span></a>`}).join('')}</div>
  <div class="legend"><span><i class="sq ok"></i>Conferido</span><span><i class="sq warn"></i>Com ressalva</span><span><i class="sq blue"></i>Aguardando conferência</span><span><i class="sq red"></i>Atrasado ou refazer</span><span><i class="sq"></i>Ainda no prazo</span></div></div>
 <div class="g3"><div class="card"><div class="phd" style="margin:0"><div><h2 style="margin:0">Índice de limpeza</h2><p class="mut" style="margin:4px 0 0;font-size:15px">Nota de 0 a 100 dos últimos 7 dias. Nos últimos 30 dias: <b>${v30??'—'}</b>.</p></div><button class="btn sm ghost" data-act="pdf-per">Relatório em PDF</button></div><div class="g2" style="align-items:center;margin-top:8px"><div>${gauge2(v7)}</div><div>${catRows.map(([n,v,k])=>`<div class="pbar"><div class="r"><span style="display:flex;gap:8px;align-items:center">${ciHTML(k,1)}${esc(n)}</span><b>${v}%</b></div><div class="t"><i style="width:${v}%;background:${v>=90?'#2f9e5a':v>=75?'#e5b92a':'#c9403a'}"></i></div></div>`).join('')}</div></div>
  <h3 style="margin-top:22px">Índice dia a dia, últimos 14 dias</h3><div class="bars" aria-label="Índice dos últimos 14 dias">${bars.map(([d,v])=>`<div title="${br(d)}: ${v??'sem dados'}"><small>${v??''}</small><i class="${lvl(v)}" style="height:${v||2}%"></i><small>${d.slice(8)}</small></div>`).join('')}</div>
  </div>
  <div><div class="card"><h2>Aguardando conferência</h2><p class="mut" style="font-size:15px">O zelador confere pelo aplicativo dele. A administração confere aqui ou pelo aplicativo da administração.</p><ul class="al">${cfs.slice(0,8).map(e=>{const [a,r]=rotOf(e.rot);return a?`<li class="blue"><a href="#conf/${esc(e.id)}">${esc(a.nome)} · ${esc(r.nome)}</a><small>${esc(first(pN(e.por)))} terminou às ${esc(e.fim)}${e.data!==T?' de '+br(e.data):''}. Toque para conferir</small></li>`:''}).join('')}</ul>${cfs.length?(cfs.length>8?`<p><a href="#zl/conf">Ver todos (${cfs.length})</a></p>`:''):'<p class="empty">Nada esperando conferência.</p>'}</div><div class="card"><h2>Precisa de atenção agora</h2><ul class="al">${late.map(s=>`<li class="red"><a href="#qr/${esc(s.a.id)}">${esc(s.a.nome)} · ${esc(s.r.nome)}</a><small>${slotSt(s)==='ref'?'Mandado refazer: '+esc((EX.get(s.k).conf||{}).motivo||''):'Prazo era '+s.h+' · '+esc(pN(s.r.resp))}</small></li>`).join('')}${per.map(p=>`<li class="${p.st}"><a href="#qr/${esc(p.a.id)}">${esc(p.r.nome)}</a><small>${esc(p.txt)} · ${esc(pN(p.r.resp))}</small></li>`).join('')}</ul>${!late.length&&!per.length?'<p class="empty">Tudo em dia.</p>':''}</div>
  <div class="card"><h2>Ocorrências abertas</h2><ul class="al">${oc.map(o=>`<li class="red"><a href="#adm/ocorr">${esc(o.tipo)} · ${esc((areaOf(o.area)||{}).nome||'')}</a><small>${esc(o.desc)}</small></li>`).join('')}</ul>${oc.length?'':'<p class="empty">Nenhuma ocorrência aberta.</p>'}</div></div></div>`}
const ambOn=n=>S.areas.some(a=>a.mod===n);
function admAmb(){return `<div class="phd"><div><h1>Ambientes do condomínio</h1><p class="mut" style="margin:0">Ligue só o que o condomínio tem. O que está desligado não aparece no app, no painel nem nos relatórios.</p></div><a class="btn" href="#adm/areas">Ver áreas e QR Codes</a></div>
 ${GRP.map(([g,gl])=>`<div class="card"><h2>${esc(gl)}</h2><div class="amb2">${MODELOS.filter(m=>m.g===g).map(m=>{const on=ambOn(m.n);const n=S.areas.filter(a=>a.mod===m.n).length;return `<label class="${on?'on':''}"><img src="${esc(RIMG(m.img))}" alt=""><span>${esc(m.n)}<small>${on?(n>1?n+' áreas ligadas':'Ligado'):m.rots.length+' rotina'+(m.rots.length>1?'s':'')+' de limpeza'}</small></span><input type="checkbox" class="sw" data-amb="${esc(m.n)}"${on?' checked':''} aria-label="${esc(m.n)}"></label>`}).join('')}</div></div>`).join('')}`}
function ambToggle(n,on){S.off=S.off||[];if(!on){const l=S.areas.filter(a=>a.mod===n);S.off.push(...l);S.areas=S.areas.filter(a=>a.mod!==n);toast(`${n} desligado`)}
 else{const l=S.off.filter(a=>a.mod===n);if(l.length){S.off=S.off.filter(a=>a.mod!==n);l.forEach(a=>a.rots.forEach(r=>{r.desde=today();r.dh=hm()}));S.areas.push(...l)}else{const md=MODELOS.find(m=>m.n===n);S.areas.push({id:'a-'+uid(),nome:n,local:'',mod:n,img:md.img,rots:md.rots.map(r=>mkRot(r,''))})}toast(`${n} ligado. Defina o responsável em Áreas e QR Codes.`)}commit()}
function admAreas(){return `<div class="phd"><div><h1>Áreas e QR Codes</h1><p class="mut" style="margin:0">${S.areas.length} áreas · ${S.areas.reduce((n,a)=>n+a.rots.length,0)} serviços cadastrados</p></div><div class="row"><button class="btn pri" data-act="area-new">Nova área</button><a class="btn" href="#adm/etiq">Imprimir etiquetas</a></div></div>
 <div class="ac">${S.areas.map(a=>{const x=areaSt(a,today());return `<article><div class="im" style="background-image:url('${esc(RIMG(a.img))}')">${x.sl.length?chip(`${x.c.ok+x.c.ress+x.c.conf}/${x.sl.length} hoje`,x.k):''}</div><div class="bd"><h3 style="margin:0">${esc(a.nome)}</h3><small>${esc(a.local)}</small><ul>${a.rots.map(r=>`<li>${esc(r.nome)} · ${esc(freqT(r.f))} · ${esc(first(pN(r.resp)))}</li>`).join('')}</ul><div class="row" style="margin-top:auto;padding-top:8px"><a class="btn sm dk" href="#adm/area/${esc(a.id)}">Abrir</a><a class="btn sm ghost" href="#qr/${esc(a.id)}">Página do QR</a></div></div></article>`}).join('')}</div>`}
function admArea(id){const a=areaOf(id);if(!a)return '<p>Área não encontrada. <a href="#adm/areas">Voltar</a></p>';
 return `<p><a href="#adm/areas">← Áreas</a></p><div class="phd"><div><h1>${esc(a.nome)}</h1><p class="mut" style="margin:0">${esc(a.local)}</p></div><div class="row"><button class="btn ghost sm" data-act="area-ed" data-id="${esc(a.id)}">Editar área</button><button class="lk red" data-act="area-del" data-id="${esc(a.id)}">Excluir área</button></div></div>
 <div class="g3"><div><div class="phd" style="margin:0 0 10px"><h2 style="margin:0">Serviços desta área</h2><button class="btn sm pri" data-act="rot-new" data-id="${esc(a.id)}">Novo serviço</button></div>
 ${a.rots.map(r=>{const pi=r.f.t==='per'?perInfo(r):null;return `<div class="rt"><h3>${ciHTML(r.cat,1)}${esc(r.nome)} ${chip(CAT[r.cat].n)}</h3><small>${esc(freqT(r.f))} · responsável: <b>${esc(pN(r.resp))}</b>${r.fa?' · foto de antes':''}${r.fd?' · foto de depois':''}${r.cert?' · pede certificado':''}</small>${pi?`<div style="margin-top:6px">${chip(pi.txt,pi.st)}</div>`:''}<ol>${r.itens.map(i=>`<li>${esc(i)}</li>`).join('')}</ol><div class="row" style="margin-top:8px"><button class="btn sm ghost" data-act="rot-ed" data-id="${esc(r.id)}">Editar</button><button class="lk red" data-act="rot-del" data-id="${esc(r.id)}">Excluir</button></div></div>`}).join('')||'<p class="empty">Nenhum serviço ainda.</p>'}</div>
 <div class="card"><h2>QR Code da área</h2><p class="mut">Imprima e cole no local. Ele abre a página desta área.</p><div class="qrbox">${qrSVG(qrURL(a))}</div><div class="row" style="margin-top:12px"><button class="btn sm pri" data-act="pdf-etq" data-id="${esc(a.id)}">Etiqueta em PDF</button><a class="btn sm ghost" href="#qr/${esc(a.id)}">Abrir a página</a><button class="btn sm ghost" data-act="copy" data-id="${esc(qrURL(a))}">Copiar link</button></div></div></div>`}
function pStats(p,from,to){const f=(a,r)=>r.resp===p.id;return {idx:rangeIdx(from,to,f),hoje:counts(daySlots(today(),f))}}
function admEquipe(){const T=today();return `<div class="phd"><div><h1>Equipe</h1><p class="mut" style="margin:0">Quem trabalha no <b>${esc(S.cond.nome)}</b>: funcionários, zelador e empresas terceirizadas. Cada condomínio tem a sua própria lista.</p></div><button class="btn pri" data-act="p-new">Nova pessoa</button></div>
 <div class="card"><table class="stack"><thead><tr><th>Nome</th><th>Função</th><th>Serviços</th><th>Hoje</th><th>Índice 30 dias</th><th></th></tr></thead><tbody>${S.pessoas.map(p=>{const n=S.areas.reduce((k,a)=>k+a.rots.filter(r=>r.resp===p.id).length,0);const st=pStats(p,addD(T,-29),T);
  return `<tr><td><b>${esc(p.nome)}</b>${p.terc?' '+chip('terceirizada','blue'):''}</td><td>${esc(p.func||'')}<br><small>${esc(PAP[p.papel])}</small></td><td>${n||'—'}</td><td>${st.hoje.tot?`${st.hoje.ok+st.hoje.ress+st.hoje.conf} de ${st.hoje.tot}`:'—'}</td><td>${st.idx!=null?chip(st.idx+' · '+lvlT(st.idx),lvl(st.idx)):'—'}</td><td><button class="btn sm ghost" data-act="p-ed" data-id="${esc(p.id)}">Editar</button>${NV.podeLink?` <button class="btn sm" data-act="nv-link" data-id="${esc(p.id)}">Link de acesso</button>`:''}</td></tr>`}).join('')}</tbody></table>${S.pessoas.length?'':`<p class="mut" style="margin:14px 0 0">Ninguém cadastrado no ${esc(S.cond.nome)} ainda. Quem foi cadastrado em outro condomínio não aparece aqui. Toque em Nova pessoa.</p>`}</div>`}
function exRows(list){return list.map(e=>{const [a,r]=rotOf(e.rot);if(!a)return '';return `<tr><td>${br(e.data)}<br><small>${esc(e.ini)} às ${esc(e.fim)}</small></td><td><b>${esc(a.nome)}</b><br><small>${esc(r.nome)}${r.f.t!=='per'?' · prazo '+esc(e.prazo):''}</small></td><td>${esc(pN(e.por))}<br><small>${e.viaQR?'QR lido no local':'registrado sem QR'}</small></td><td>${stChip(e.st)}${e.conf&&e.conf.motivo?`<br><small>${esc(e.conf.motivo)}</small>`:''}${e.conf&&e.conf.nota?`<br><small>${esc(e.conf.nota)}</small>`:''}</td><td>${thumbs([...(e.antes||[]),...(e.depois||[])].slice(0,3))}</td><td><button class="btn sm ghost" data-act="ex-view" data-id="${esc(e.id)}">Detalhes</button></td></tr>`}).join('')}
function admReg(){const f=ui.flt||(ui.flt={de:addD(today(),-6),ate:today(),area:'',p:'',st:''});
 const list=S.ex.filter(e=>e.data>=f.de&&e.data<=f.ate&&(!f.area||e.area===f.area)&&(!f.p||e.por===f.p)&&(!f.st||e.st===f.st)).sort((a,b)=>b.ts-a.ts);
 const sel=(k,o)=>`<select data-flt="${k}">${o.map(([v,l])=>`<option value="${esc(v)}"${f[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
 return `<div class="phd"><div><h1>Registros e fotos</h1><p class="mut" style="margin:0">${list.length} registro(s) no filtro</p></div><div class="row"><button class="btn sm ghost" data-act="csv">Exportar planilha (CSV)</button><button class="btn sm pri" data-act="pdf-per">Relatório do período em PDF</button></div></div>
 <div class="flt"><label>De<input type="date" data-flt="de" value="${f.de}"></label><label>Até<input type="date" data-flt="ate" value="${f.ate}"></label><label>Área${sel('area',[['','Todas'],...S.areas.map(a=>[a.id,a.nome])])}</label><label>Pessoa${sel('p',[['','Todas'],...S.pessoas.filter(p=>p.papel==='equipe').map(p=>[p.id,p.nome])])}</label><label>Situação${sel('st',[['','Todas'],['conf','Aguardando conferência'],['ok','Conferido'],['ress','Com ressalva'],['ref','Refazer']])}</label></div>
 <div class="card"><table class="stack"><thead><tr><th>Quando</th><th>Área e serviço</th><th>Quem fez</th><th>Situação</th><th>Fotos</th><th></th></tr></thead><tbody>${exRows(list.slice(0,200))}</tbody></table>${list.length?'':'<p class="empty">Nada neste filtro.</p>'}${list.length>200?'<p class="mut">Mostrando os 200 mais recentes. Use o filtro ou exporte a planilha.</p>':''}</div>`}
function exDetail(e){const [a,r]=rotOf(e.rot);const c=e.conf;return `<dl style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 16px;margin:0 0 12px">${[['Área',a.nome],['Serviço',r.nome],['Feito por',pN(e.por)],['Data',br(e.data)+' · '+e.ini+' às '+e.fim],['Prazo',r.f.t==='per'?freqT(r.f):'até '+e.prazo],['Local',e.viaQR?'QR Code lido no local':'Registrado sem ler o QR']].concat(e.cert?[['Certificado',e.cert]]:[]).map(([k,v])=>`<div><dt><small>${k}</small></dt><dd style="margin:0;font-weight:500">${esc(v)}</dd></div>`).join('')}</dl>
 <div>${stChip(e.st)}</div>${c?`<div class="${e.st==='ref'?'redb2':e.st==='ress'?'warnb':'okb2'}">Conferido por <b>${esc(pN(c.por))}</b> em ${br(c.data)} às ${esc(c.hora)}${c.viaQR?' (no local, pelo QR)':''}.${c.motivo?' Motivo: '+esc(c.motivo):''}${c.nota?' '+esc(c.nota):''}</div>${thumbs(c.fotos,1)}`:''}
 <p class="sec">Checklist</p><ul class="al">${r.itens.map((t,i)=>`<li class="${e.itens[i]?'ok':'red'}">${esc(t)}<small>${e.itens[i]?'feito':'não foi feito'}</small></li>`).join('')}</ul>
 ${e.obs?`<p class="sec">Observação</p><p>${esc(e.obs)}</p>`:''}${(e.antes||[]).length?`<p class="sec">Antes</p>${thumbs(e.antes,1)}`:''}${(e.depois||[]).length?`<p class="sec">Depois</p>${thumbs(e.depois,1)}`:''}
 <div class="acts"><button class="btn pri" data-act="pdf-ex" data-id="${esc(e.id)}">Comprovante em PDF</button>${me()&&me().papel!=='equipe'&&e.st==='conf'?`<a class="btn dk" href="#conf/${esc(e.id)}" data-act="close-go">Conferir</a>`:''}</div>`}
const OCT=['Falta de material','Precisa de manutenção','Descarte irregular','Reclamação de morador','Sujeira fora do horário','Outro'];
function ocList(adm){const ab=S.oc.filter(o=>o.st==='aberta').sort((a,b)=>(b.data+b.hora).localeCompare(a.data+a.hora)),rs=S.oc.filter(o=>o.st!=='aberta').sort((a,b)=>(b.data+b.hora).localeCompare(a.data+a.hora));
 const it=o=>`<div class="zi ${o.st==='aberta'?'bad':'okd'}"><div class="zr"><div><b>${esc(o.tipo)} · ${esc((areaOf(o.area)||{}).nome||'Área removida')}</b><small>${br(o.data)} ${esc(o.hora)} · ${esc(o.por)}</small></div>${o.st==='aberta'?chip('Aberta','red'):chip('Resolvida','ok')}</div><p style="margin:8px 0">${esc(o.desc)}</p>${thumbs(o.fotos)}${o.res?`<small>Resolvida por ${esc(o.res.por)} em ${br(o.res.data)}${o.res.nota?': '+esc(o.res.nota):''}</small>`:''}${o.st==='aberta'&&me()&&me().papel!=='equipe'?`<div class="row" style="margin-top:8px"><button class="btn sm okb" data-act="oc-res" data-id="${esc(o.id)}">Marcar como resolvida</button></div>`:''}</div>`;
 return `${adm?`<div class="phd"><div><h1>Ocorrências</h1><p class="mut" style="margin:0">Falta de material, consertos, descarte irregular e avisos de moradores.</p></div><button class="btn pri" data-act="oc-new">Nova ocorrência</button></div>`:`<button class="btn pri wide" data-act="oc-new" style="margin-bottom:14px">Registrar ocorrência</button>`}
 <h2 style="font-size:20px">Abertas (${ab.length})</h2>${ab.map(it).join('')||'<p class="empty">Nenhuma ocorrência aberta.</p>'}<h2 style="font-size:20px;margin-top:22px">Resolvidas</h2>${rs.slice(0,30).map(it).join('')||'<p class="empty">Nenhuma ainda.</p>'}`}
function admRel(){const T=today();return `<h1>Relatórios</h1><div class="g2"><div class="card"><h2>Relatório do dia</h2><p class="mut">Tudo o que estava previsto no dia, quem fez, a conferência e as fotos.</p><label class="mut" style="font-size:14px">Data<input type="date" id="rd" value="${T}"></label><div class="row" style="margin-top:12px"><button class="btn pri" data-act="pdf-dia">Gerar PDF</button></div></div>
 <div class="card"><h2>Relatório do período</h2><p class="mut">Índice de limpeza, desempenho por área e por pessoa, serviços refeitos, ocorrências e serviços periódicos. Bom para a assembleia ou para cobrar a terceirizada.</p><div class="row"><label class="mut" style="font-size:14px;flex:1">De<input type="date" id="rp1" value="${addD(T,-29)}"></label><label class="mut" style="font-size:14px;flex:1">Até<input type="date" id="rp2" value="${T}"></label></div><div class="row" style="margin-top:12px"><button class="btn pri" data-act="pdf-per" data-id="form">Gerar PDF</button></div></div></div>
 <div class="g2"><div class="card"><h2>Planilha dos registros</h2><p class="mut">Todos os registros em CSV, para abrir no Excel ou no Google Planilhas.</p><button class="btn" data-act="csv" data-id="all">Baixar CSV</button></div><div class="card"><h2>Serviços periódicos</h2><ul class="al">${perList().map(p=>`<li class="${p.st}"><b>${esc(p.r.nome)}</b><small>${esc(p.a.nome)} · ${esc(p.txt)}${p.last?' · último em '+br(p.last.data):''}</small></li>`).join('')}</ul></div></div>`}
function labelHTML(a){return `<div class="label"><div class="lt">MM ADMINISTRAÇÃO · LIMPEZA</div><div class="lb"><small>${esc(S.cond.nome)}</small><b>${esc(a.nome)}</b><div class="qrb">${qrSVG(qrURL(a))}</div><small>Aponte a câmera para ver o checklist, o responsável e a última limpeza.</small></div></div>`}
function admEtiq(){return `<div class="phd"><div><h1>Etiquetas QR</h1><p class="mut" style="margin:0">Uma etiqueta por área. Imprima, plastifique e cole em local visível.</p></div><div class="row noprint"><button class="btn pri" data-act="pdf-etq" data-id="all">Todas em PDF</button><button class="btn" data-act="print">Imprimir esta página</button></div></div>
 <div class="infb noprint">O QR Code aponta para o endereço onde este sistema está publicado (${esc(BASE())}). Gere as etiquetas a partir do endereço definitivo do condomínio.</div><div class="lbls">${S.areas.map(labelHTML).join('')}</div>`}
function admCfg(){return `<h1>Configurações</h1><div class="g2"><div class="card"><h2>Condomínio</h2><p><b>${esc(S.cond.nome)}</b><br><span class="mut">${esc(S.cond.end)}</span></p><p class="mut">O nome e o endereço vêm do cadastro de condomínios do portal.</p></div>
 <div class="card"><h2>Regras</h2><label class="ck${S.cfg.reqQR?' on':''}"><input type="checkbox" data-act="reqqr"${S.cfg.reqQR?' checked':''}><span><b>Exigir leitura do QR Code</b><br><small>A equipe só consegue registrar o serviço lendo o QR do local.</small></span></label></div></div>
 <div class="card"><h2>Planilha dos registros</h2><p class="mut">Baixa todos os registros deste condomínio, para abrir no Excel ou no Google Planilhas.</p><button class="btn sm" data-act="csv" data-id="all">Baixar planilha</button></div>`}

/* ---------- APPS: equipe e zelador ---------- */
const ET=[['hoje','Hoje',IC.hoje],['ler','Ler QR',IC.qr],['ocorr','Ocorrência',IC.oc],['hist','Histórico',IC.hist]];
const ICR='<path d="M4 5h16v11H10l-5 4v-4H4zM12 8v3M12 13.5v.5"/>',ZTR=()=>NV.minhas&&!NV.pessoa?[...ZT,['recl','Reclamações',ICR]]:ZT;
const ZT=[['conf','Conferir',IC.conf],['hoje','Limpeza do dia',IC.area],['ler','Ler QR',IC.qr],['ocorr','Ocorrências',IC.oc]];
function shell(tabs,base,v,body,badge){const p=me();return `<div class="zel">${body}</div><nav class="ztabs" style="grid-template-columns:repeat(${tabs.length},1fr)" aria-label="App">${tabs.map(([k,l,ic])=>`<a href="#${base}/${k}"${tabs.length>4?' style="font-size:11px"':''}${k===v?' class="on" aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg>${l}${badge&&badge[k]?`<em>${badge[k]}</em>`:''}</a>`).join('')}</nav>`}
function myTasks(pid){const T=today();const sl=daySlots(T,(a,r)=>r.resp===pid);const per=perList((a,r)=>r.resp===pid).filter(p=>p.left<=7);return {sl,per}}
function taskCard(s){const st=slotSt(s);const e=EX.get(s.k);const open=['pend','atr','ref'].includes(st);
 return `<${open?'a':'div'} class="zi ${st==='ref'||st==='atr'?'bad':st==='ok'||st==='ress'?'okd':st==='conf'?'inf':''}"${open?` href="#exec/${encodeURIComponent(s.k)}"`:''}><div class="zr"><div style="display:flex;gap:10px;align-items:flex-start">${ciHTML(s.r.cat)}<div><b>${esc(s.a.nome)}</b><small>${esc(s.r.nome)} · até ${s.h}</small></div></div>${stChip(st)}</div>${st==='ref'&&e&&e.conf?`<div class="redb2" style="margin-bottom:0">${esc(first(pN(e.conf.por)))} pediu para refazer: ${esc(e.conf.motivo)}</div>`:''}${e&&!open?`<small>Feito às ${esc(e.fim)}${e.conf?' · conferido por '+esc(first(pN(e.conf.por))):''}${st==='conf'?'. '+QCF:''}</small>`:''}${open?`<small style="margin-top:6px;font-weight:600;color:var(--ink)">${st==='ref'?'Refazer agora':'Fazer agora'} →</small>`:''}</${open?'a':'div'}>`}
function equipe(v){const p=me();const {sl,per}=myTasks(p.id);const c=counts(sl);const nRef=c.ref;let body='';
 if(v==='hoje'){const open=sl.filter(s=>['pend','atr','ref'].includes(slotSt(s))).sort((a,b)=>{const o={ref:0,atr:1,pend:2};return o[slotSt(a)]-o[slotSt(b)]});const done=sl.filter(s=>!['pend','atr','ref'].includes(slotSt(s)));
  body=`<div class="zh"><small>${esc(S.cond.nome)} · ${esc(longDate(today()))}</small><h1>Olá, ${esc(first(p.nome))}</h1><div class="zs"><span><b>${c.ok+c.ress+c.conf}</b>feitos</span><span><b>${c.pend+c.atr}</b>a fazer</span>${nRef?`<span style="background:#b8251a"><b>${nRef}</b>refazer</span>`:''}</div></div>
  <button class="zqr" data-act="scan">${QRI}<span><b>Ler QR Code do local</b><small>Chegou na área? Leia o QR para registrar o serviço.</small></span></button>
  ${S.cfg.reqQR?'':''}<p class="sec">A fazer</p>${open.map(taskCard).join('')||'<div class="okb2">Tudo feito por enquanto. Bom trabalho!</div>'}
  ${per.length?`<p class="sec">Serviços periódicos</p>${per.map(x=>`<a class="zi ${x.st==='red'?'bad':''}" href="#exec/${encodeURIComponent(x.r.id+'|'+today()+'|0')}"><div class="zr"><div><b>${esc(x.r.nome)}</b><small>${esc(x.a.nome)} · ${esc(freqT(x.r.f))}</small></div>${chip(x.txt,x.st)}</div></a>`).join('')}`:''}
  ${done.length?`<p class="sec">Feitos hoje</p>${done.map(taskCard).join('')}`:''}`}
 else if(v==='ler')body=scanPanel();
 else if(v==='ocorr')body=`<h1 style="font-size:28px">Ocorrências</h1><p class="mut">Avise o zelador: falta de material, algo quebrado, lixo jogado fora do horário.</p>${ocList(false)}`;
 else{const l=S.ex.filter(e=>e.por===p.id).sort((a,b)=>b.ts-a.ts).slice(0,40);body=`<h1 style="font-size:28px">Meu histórico</h1>${l.map(e=>{const [a,r]=rotOf(e.rot);return a?`<button class="zi" data-act="ex-view" data-id="${esc(e.id)}"><div class="zr"><div><b>${esc(a.nome)}</b><small>${esc(r.nome)} · ${br(e.data)} às ${esc(e.fim)}</small></div>${stChip(e.st)}</div></button>`:''}).join('')||'<p class="empty">Nenhum registro ainda.</p>'}`}
 return shell(ET,'eq',v,body,{hoje:nRef})}
function zelador(v){const p=me();const T=today();const pend=S.ex.filter(e=>e.st==='conf'&&EX.get(e.k)===e).sort((a,b)=>a.ts-b.ts);let body='';
 if(v==='conf'){const sl=daySlots(T);const c=counts(sl);body=`<div class="zh"><small>${esc(S.cond.nome)} · ${esc(longDate(T))}</small><h1>Olá, ${esc(first(p.nome))}</h1><div class="zs"><span><b>${pend.length}</b>para conferir</span><span><b>${c.atr}</b>atrasados</span><span><b>${c.ref}</b>refazer</span></div></div>
  <button class="zqr" data-act="scan">${QRI}<span><b>Ler QR Code do local</b><small>Confira o serviço no próprio local. Fica registrado no relatório.</small></span></button>
  <p class="sec">Esperando a sua conferência</p>${pend.map(e=>{const [a,r]=rotOf(e.rot);return `<a class="zi inf" href="#conf/${esc(e.id)}"><div class="zr"><div><b>${esc(a.nome)}</b><small>${esc(r.nome)} · ${esc(first(pN(e.por)))} terminou às ${esc(e.fim)}${e.data!==T?' de '+br(e.data):''}</small></div>${thumbs((e.depois||[]).slice(0,1))}</div><small style="margin-top:6px;font-weight:600;color:var(--ink)">Conferir →</small></a>`}).join('')||'<div class="okb2">Nada esperando conferência.</div>'}
  <p class="sec">Relatório</p><button class="btn pri wide" data-act="pdf-dia" data-id="${esc(T)}">Enviar relatório de hoje (PDF)</button>`}
 else if(v==='hoje'){const sl=daySlots(T);const late=sl.filter(s=>['atr','ref'].includes(slotSt(s)));body=`<h1 style="font-size:28px">Limpeza do dia</h1><p class="mut">${esc(longDate(T))}</p>${late.length?`<p class="sec">Atrasados ou para refazer</p>${late.map(s=>`<a class="zi bad" href="#qr/${esc(s.a.id)}"><div class="zr"><div><b>${esc(s.a.nome)}</b><small>${esc(s.r.nome)} · até ${s.h} · ${esc(first(pN(s.r.resp)))}</small></div>${stChip(slotSt(s))}</div></a>`).join('')}`:''}
  <p class="sec">Todas as áreas</p>${S.areas.map(a=>{const x=areaSt(a,T);const pr=a.rots.filter(r=>r.f.t==='per').map(perInfo);return `<a class="zi" href="#qr/${esc(a.id)}"><div class="zr"><div><b>${esc(a.nome)}</b><small>${x.sl.length?`${x.c.ok+x.c.ress+x.c.conf} de ${x.sl.length} feitos hoje`:pr.length?esc(pr[0].txt):'nada previsto hoje'}</small></div><span class="sl" style="display:flex;gap:3px;flex-wrap:wrap;max-width:45%;justify-content:flex-end">${x.sl.map(s=>`<i class="sq ${ST[slotSt(s)][1]}"></i>`).join('')}</span></div></a>`}).join('')}`}
 else if(v==='ler')body=scanPanel();
 else if(v==='recl'&&ZTR()!==ZT)body=`<h1 style="font-size:28px">Reclamações</h1><p class="mut">Vão direto para a administração da MM. A resposta aparece aqui.</p><button class="btn pri wide" data-act="recl">Fazer uma reclamação</button>${NV.minhas()}`;
 else body=`<h1 style="font-size:28px">Ocorrências</h1>${ocList(false)}`;
 return shell(ZTR(),'zl',v,body,{conf:pend.length,ocorr:S.oc.filter(o=>o.st==='aberta').length})}
function scanPanel(){return `<h1 style="font-size:28px">Ler QR Code</h1><p class="mut">Aponte para a etiqueta do local. Se preferir, use a câmera do próprio celular: ela abre a página da área.</p><button class="zqr" data-act="scan">${QRI}<span><b>Abrir a câmera</b><small>Leitura dentro do app</small></span></button><p class="sec">Sem etiqueta por perto?</p><p class="mut" style="font-size:14px">Escolha a área. O registro fica marcado como feito sem ler o QR.</p>${S.areas.map(a=>`<a class="zi" href="#qr/${esc(a.id)}" data-act="noqr"><b>${esc(a.nome)}</b><small>${esc(a.local)}</small></a>`).join('')}`}

/* Morador: o que aconteceu em cada um dos dias anteriores (com hoje, são os últimos 7 dias). */
const SEMT={ok:['Limpeza aprovada','ok'],ress:['Aprovada com ressalva','warn'],conf:['Feita, falta conferir','blue'],ref:['Não ficou boa','red'],nf:['Não foi feita','red']};
function semana(a){const T=today();let h='';for(let i=1;i<7;i++){const d=addD(T,-i);if(S.inicio&&d<S.inicio)break;
  const l=daySlots(d).map(s=>({r:s.r,h:s.h,st:slotSt(s),e:EX.get(s.k),refeito:S.ex.some(e=>e.k===s.k&&e.st==='ref'&&e!==EX.get(s.k))})).concat(S.ex.filter(e=>e.data===d).map(e=>({e,r:a.rots.find(r=>r.id===e.rot&&r.f.t==='per'),st:e.st,h:''})).filter(x=>x.r));
  h+=`<div class="zi" style="cursor:default"><b>${esc(longDate(d).replace(/^./,c=>c.toUpperCase()))}</b>${l.map(x=>`<div class="zr" style="margin-top:8px"><div style="flex:1">${esc(x.r.nome)}<small>${x.e?`Feito às ${esc(x.e.fim)} por ${esc(pN(x.e.por))}${x.refeito?'. Foi refeito depois da conferência':''}${x.st==='conf'?'. '+QCF:''}`:`Estava previsto até ${esc(x.h)}`}</small></div>${chip(SEMT[x.st][0],SEMT[x.st][1])}</div>`).join('')||'<small>Sem limpeza prevista neste dia.</small>'}</div>`}
 return `<p class="sec">Dias anteriores</p>${h||'<p class="mut">O acompanhamento deste lugar começou hoje.</p>'}`}

/* ---------- página pública do QR ---------- */
function qrPage(id){const a=areaOf(id);if(!a)return `<div class="qp"><div class="card"><h2>Área não encontrada</h2><p>Este QR Code não corresponde a nenhuma área cadastrada.</p></div></div>`;
 const T=today();const p=me();const viaQR=ui.viaQR===a.id;
 const rows=a.rots.map(r=>{let body='';
  if(r.f.t==='per'){const pi=perInfo(r);body=`<div class="row" style="margin-top:6px">${chip(pi.txt,pi.st)}${pi.last?`<small>Último: ${br(pi.last.data)} · ${esc(pN(pi.last.por))}</small>`:''}</div>`;
   if(p&&p.papel==='equipe')body+=`<a class="btn sm pri" style="margin-top:8px" href="#exec/${encodeURIComponent(r.id+'|'+T+'|0')}">Registrar este serviço</a>`}
  else if(dueOn(r,T)){body=r.f.horas.map((h,i)=>{const s={a,r,d:T,i,h,k:`${r.id}|${T}|${i}`};const st=slotSt(s);const e=EX.get(s.k);const open=['pend','atr','ref'].includes(st);
   return `<div class="zi ${st==='ok'||st==='ress'?'okd':st==='ref'||st==='atr'?'bad':st==='conf'?'inf':''}" style="margin:8px 0 0"><div class="zr"><div><b>Até ${h}</b><small>${e?`Feito às ${esc(e.fim)} por ${esc(pN(e.por))}${e.conf?' · conferido por '+esc(first(pN(e.conf.por))):''}${st==='conf'?'. '+QCF:''}`:'Ainda não registrado'}</small></div>${stChip(st)}</div>
   ${p&&p.papel==='equipe'&&open?`<a class="btn sm pri" style="margin-top:8px" href="#exec/${encodeURIComponent(s.k)}">${st==='ref'?'Refazer':'Registrar'} este serviço</a>`:''}${p&&p.papel!=='equipe'&&st==='conf'?`<a class="btn sm dk" style="margin-top:8px" href="#conf/${esc(e.id)}">Conferir agora</a>`:''}</div>`}).join('')}
  else body=`<small>Não previsto para hoje (${esc(DOWL[dow(T)])}).</small>`;
  return `<div class="card"><h3 style="display:flex;gap:10px;align-items:center;margin:0">${ciHTML(r.cat)}${esc(r.nome)}</h3><small>${esc(freqT(r.f))} · responsável: <b>${esc(pN(r.resp))}</b></small>${body}<details style="margin-top:10px"><summary style="cursor:pointer;font-size:15px">O que é feito (${r.itens.length} itens)</summary><ol style="margin:8px 0 0;padding-left:20px">${r.itens.map(i=>`<li>${esc(i)}</li>`).join('')}</ol></details></div>`}).join('');
 return `<div class="qp"><div class="qh"><div class="im" style="background-image:url('${esc(RIMG(a.img))}')"></div><div class="tx"><small>${esc(S.cond.nome)}</small><h1>${esc(a.nome)}</h1><small>${esc(a.local)}</small></div></div>
 ${viaQR&&p?'<div class="okb2">QR Code lido no local. O registro vai sair com essa confirmação.</div>':''}
 ${!p&&!NV.morador?`<div class="card"><b>É da equipe ou o zelador?</b><p class="mut" style="font-size:15px;margin:4px 0 10px">Entre para registrar ou conferir o serviço deste local.</p><div class="row"><button class="btn sm pri" data-act="qr-login" data-id="equipe">Sou da equipe</button><button class="btn sm" data-act="qr-login" data-id="zelador">Sou o zelador</button></div></div>`:''}
 ${p?'':'<p class="mut" style="margin:0">Limpeza dos últimos 7 dias</p>'}<p class="sec">Serviços de hoje</p>${rows}${p?'':semana(a)}
 <div class="card"><b>Encontrou algum problema aqui?</b><p class="mut" style="font-size:15px;margin:4px 0 10px">Sujeira, falta de papel, algo quebrado. O zelador e a MM recebem o aviso.</p><button class="btn sm" data-act="oc-new" data-id="${esc(a.id)}">Avisar um problema</button></div>
 ${!p&&NV.reclamar?`<div class="card"><b>Quer fazer uma reclamação?</b><p class="mut" style="font-size:15px;margin:4px 0 10px">Ela vai direto para a administração da MM, e a resposta aparece nesta página.</p><button class="btn sm pri" data-act="recl">Fazer uma reclamação</button></div>${NV.minhas()}${NV.morador?'<p><a href="#inicio">← Ler outro QR Code</a></p>':'<p class="mut">Quer abrir com um toque? <a href="?app=morador#app">Crie o atalho do morador na tela do celular</a>.</p>'}`:''}
 ${p?`<p><a href="${p.papel==='admin'?'#adm':p.papel==='zelador'?'#zl/conf':'#eq/hoje'}">← Voltar para o app</a></p>`:''}</div>`}

/* ---------- registrar serviço (equipe) ---------- */
function execPage(k){const [rid,d,si]=k.split('|');const [a,r]=rotOf(rid);if(!a)return '<div class="zel"><p>Serviço não encontrado.</p></div>';
 const i=+si||0;const h=r.f.t==='per'?'':r.f.horas[i];const viaQR=ui.viaQR===a.id;
 if(S.cfg.reqQR&&!viaQR)return `<div class="zel"><div class="zh"><small>${esc(r.nome)}</small><h1>${esc(a.nome)}</h1></div><div class="warnb">Neste condomínio o serviço só pode ser registrado lendo o QR Code do local.</div><button class="zqr" data-act="scan">${QRI}<span><b>Ler QR Code</b><small>A etiqueta fica em ${esc(a.local)}</small></span></button><a class="btn ghost wide" href="#eq/hoje">Voltar</a></div>`;
 if(!ui.ex||ui.ex.k!==k)ui.ex={k,ini:hm(),itens:r.itens.map(()=>false),antes:[],depois:[],obs:'',cert:'',viaQR};
 if(viaQR)ui.ex.viaQR=true;const x=ui.ex;const prev=EX.get(k);const done=x.itens.filter(Boolean).length;
 return `<div class="zel"><div class="zh"><small>${esc(CAT[r.cat].n)} · ${h?'prazo até '+h:esc(freqT(r.f))}</small><h1>${esc(a.nome)}</h1><small>${esc(r.nome)} · início às ${esc(x.ini)}</small></div>
 ${x.viaQR?'<div class="okb2">QR Code lido no local.</div>':`<div class="warnb">Você abriu pela lista. Para o relatório mostrar que você estava no local, leia o QR. <button class="lk" data-act="scan">Ler agora</button></div>`}
 ${prev&&prev.st==='ref'?`<div class="redb2"><b>Refazer.</b> ${esc(prev.conf.motivo)}</div>${thumbs(prev.conf.fotos)}`:''}
 ${r.fa?`<p class="sec">Foto de antes</p>${phPicker('antes',x.antes,'Tirar foto de antes')}`:''}
 <p class="sec">Checklist · ${done} de ${x.itens.length}</p><div class="prog"><i style="width:${x.itens.length?done/x.itens.length*100:0}%"></i></div>
 ${r.itens.map((t,j)=>`<label class="ck${x.itens[j]?' on':''}"><input type="checkbox" data-ck="${j}"${x.itens[j]?' checked':''}><span>${esc(t)}</span></label>`).join('')}
 <button class="lk" data-act="ck-all">Marcar todos</button>
 <p class="sec">Foto de como ficou</p>${phPicker('depois',x.depois,'Tirar foto',r.fd)}
 ${r.cert?`<p class="sec">Certificado ou comprovante</p><input id="xcert" value="${esc(x.cert)}" placeholder="Número do certificado">`:''}
 <p class="sec">Observação</p><textarea id="xobs" rows="3" placeholder="Algo que quem vai conferir precise saber? Ex.: acabou o desinfetante.">${esc(x.obs)}</textarea>
 <div style="margin-top:18px"><button class="btn pri wide" data-act="ex-save" style="min-height:52px;font-size:17px">Concluir e enviar para conferência</button></div><a class="btn ghost wide" href="#eq/hoje" data-act="ex-cancel">Cancelar</a></div>`}

/* ---------- conferir (zelador) ---------- */
function confPage(id){const e=S.ex.find(x=>x.id===id);if(!e)return '<div class="zel"><p>Registro não encontrado.</p></div>';const [a,r]=rotOf(e.rot);
 const viaQR=ui.viaQR===a.id;if(!ui.cf||ui.cf.id!==id)ui.cf={id,fotos:[],motivo:''};
 return `<div class="zel"><div class="zh"><small>Conferência · ${esc(r.nome)}</small><h1>${esc(a.nome)}</h1><small>${esc(pN(e.por))} · ${br(e.data)} das ${esc(e.ini)} às ${esc(e.fim)}${e.prazo&&r.f.t!=='per'?' · prazo '+esc(e.prazo):''}</small></div>
 ${viaQR?'<div class="okb2">Você está no local (QR lido).</div>':'<div class="infb">Dica: confira no local lendo o QR. O relatório mostra a conferência presencial.</div>'}
 ${e.viaQR?'':'<div class="warnb">O funcionário registrou sem ler o QR do local.</div>'}${e.fim>e.prazo&&r.f.t!=='per'?`<div class="warnb">Terminado depois do prazo (${esc(e.prazo)}).</div>`:''}
 ${(e.antes||[]).length?`<p class="sec">Antes</p>${thumbs(e.antes,1)}`:''}<p class="sec">Depois</p>${thumbs(e.depois,1)||'<p class="empty">Sem foto.</p>'}
 <p class="sec">Checklist</p><ul class="al">${r.itens.map((t,i)=>`<li class="${e.itens[i]?'ok':'red'}">${esc(t)}<small>${e.itens[i]?'marcado como feito':'não marcado'}</small></li>`).join('')}</ul>
 ${e.obs?`<p class="sec">Observação do funcionário</p><p>${esc(e.obs)}</p>`:''}${e.cert?`<p><b>Certificado:</b> ${esc(e.cert)}</p>`:''}
 <p class="sec">Sua conferência</p><textarea id="cfm" rows="3" placeholder="Motivo para refazer ou observação (obrigatório para refazer ou ressalva)">${esc(ui.cf.motivo)}</textarea>${phPicker('cf',ui.cf.fotos,'Foto do que precisa melhorar')}
 <div class="row" style="margin-top:12px"><button class="btn okb" style="flex:1;min-height:52px" data-act="cf" data-id="ok">Aprovar</button><button class="btn" style="flex:1;min-height:52px;border-color:var(--warn)" data-act="cf" data-id="ress">Com ressalva</button><button class="btn redb" style="flex:1;min-height:52px" data-act="cf" data-id="ref">Refazer</button></div>
 <a class="btn ghost wide" style="margin-top:10px" href="#zl/conf">Voltar</a></div>`}

/* ---------- câmera ---------- */
let camS=null,camT=null;
function stopCam(){if(camT)cancelAnimationFrame(camT);camT=null;if(camS)camS.getTracks().forEach(t=>t.stop());camS=null}
function loadJsQR(){return window.jsQR?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='../vendor/jsQR.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)})}
async function scan(){const mor=NV.morador;modal('Ler QR Code',`<div class="cam"><video id="cv" playsinline muted></video><div class="fr"></div></div><p class="mut" id="cmsg" style="margin-top:10px">Abrindo a câmera...</p>${mor?'':`<p class="sec">Sem câmera?</p><p class="mut" style="font-size:14px">Escolha a área. O registro fica marcado como feito sem ler o QR.</p><select id="cman"><option value="">Escolha a área</option>${S.areas.map(a=>`<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('')}</select>`}`);
 if(!mor)$('cman').onchange=e=>{if(e.target.value){const id=e.target.value;ui.viaQR=null;close();location.hash='#qr/'+id}};
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){$('cmsg').textContent='Este navegador não libera a câmera aqui. Use a câmera do celular para ler a etiqueta'+(mor?'.':' ou escolha a área abaixo.');return}
 try{camS=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})}catch(e){$('cmsg').textContent='Não foi possível abrir a câmera. Autorize o acesso ou use a câmera do celular para ler a etiqueta.';return}
 const v=$('cv');if(!v){stopCam();return}v.srcObject=camS;await v.play().catch(()=>{});$('cmsg').textContent='Aponte para o QR Code da etiqueta.';
 let det=null;if('BarcodeDetector' in window){try{det=new BarcodeDetector({formats:['qr_code']})}catch(e){}}if(!det){try{await loadJsQR()}catch(e){}}
 const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});
 const tick=async()=>{if(!camS)return;let txt=null;try{if(v.readyState>=2){if(det){const r=await det.detect(v);if(r[0])txt=r[0].rawValue}else if(window.jsQR){const w=Math.min(640,v.videoWidth),h=Math.round(v.videoHeight*w/v.videoWidth);c.width=w;c.height=h;g.drawImage(v,0,0,w,h);const r=jsQR(g.getImageData(0,0,w,h).data,w,h);if(r)txt=r.data}}}catch(e){}
  if(txt){const m=txt.match(/#qr\/(?:([0-9a-f]{12})_)?([\w-]+)/);if(mor){if(m&&m[1]){const h='#qr/'+m[1]+'_'+m[2];close();if(location.hash===h)render();else location.hash=h;return}$('cmsg').textContent='Esse não é um QR Code da limpeza da MM.'}else if(m&&(m[1]||'')===NV.prefixo().slice(0,-1)&&areaOf(m[2])){ui.viaQR=m[2];close();location.hash='#qr/'+m[2];toast('QR Code lido: '+areaOf(m[2]).nome);return}else $('cmsg').textContent='Esse QR Code não é de uma área deste condomínio.'}
  camT=requestAnimationFrame(tick)};tick()}

/* ---------- PDF ---------- */
function pdfDoc(){const J=window.jspdf&&window.jspdf.jsPDF;if(!J){toast('O gerador de PDF não carregou.');return null}return new J({unit:'mm',format:'a4'})}
const PC={nav:[2,37,65],yel:[201,164,92],ok:[47,140,80],red:[190,50,40],warn:[200,125,20],blue:[40,100,180],gray:[96,104,114],lt:[244,245,247],ln:[218,222,227]};
const PST={ok:'CONFERIDO',ress:'COM RESSALVA',conf:'A CONFERIR',ref:'REFAZER',nf:'NÃO FEITO',atr:'ATRASADO',pend:'NO PRAZO'};
const STC={ok:'ok',ress:'warn',conf:'blue',ref:'red',nf:'red',atr:'red',pend:'gray'};
function pdfKit(d,titulo){const Wd=210,m=16,CW=Wd-2*m;let y=0;const fill=c=>d.setFillColor(...c),tc=c=>d.setTextColor(...c),dc=c=>d.setDrawColor(...c);
 const head=()=>{fill(PC.nav);d.rect(0,0,Wd,18,'F');fill(PC.yel);d.rect(0,18,Wd,1.2,'F');d.setFont('helvetica','bold');d.setFontSize(11);tc(PC.yel);d.text('MM ADMINISTRAÇÃO',m,9.5);d.setFont('helvetica','normal');d.setFontSize(7.5);tc([200,210,220]);d.text('Limpeza e conservação do condomínio',m,13.5);d.setFontSize(9);tc([255,255,255]);d.setFont('helvetica','bold');d.text(String(S.cond.nome),Wd-m,9.5,{align:'right'});d.setFont('helvetica','normal');d.setFontSize(7.5);tc([200,210,220]);d.text(String(titulo),Wd-m,13.5,{align:'right'});tc([25,30,36]);y=28};
 head();const need=h=>{if(y+h>278){d.addPage();head()}};
 const K={
 title(t){d.setFont('helvetica','bold');d.setFontSize(17);tc(PC.nav);const l=d.splitTextToSize(String(t),CW);need(l.length*7.2+4);d.text(l,m,y+1);y+=l.length*7.2+3;d.setFont('helvetica','normal');tc([25,30,36])},
 h(t){need(16);y+=4;fill(PC.yel);d.rect(m,y-4,2.2,5.6,'F');d.setFont('helvetica','bold');d.setFontSize(11.5);tc(PC.nav);d.text(String(t).toUpperCase(),m+5,y);d.setFont('helvetica','normal');dc(PC.ln);d.setLineWidth(.3);d.line(m,y+2.6,Wd-m,y+2.6);y+=8.5;tc([25,30,36])},
 p(t){d.setFontSize(10);tc([35,40,46]);const L=d.splitTextToSize(String(t),CW);L.forEach(l=>{need(5);d.text(l,m,y);y+=4.8});y+=2},
 kv(rows){const cw=CW/2,rh=12.5;rows.forEach((r,i)=>{const x=m+(i%2)*cw;if(i%2===0){need(rh+1);fill(PC.lt);d.rect(m,y-4,CW,rh,'F')}d.setFontSize(7.5);tc(PC.gray);d.text(String(r[0]).toUpperCase(),x+3,y);d.setFontSize(10);tc([25,30,36]);d.setFont('helvetica','bold');d.text(d.splitTextToSize(String(r[1]??'—'),cw-6)[0]||'—',x+3,y+5);d.setFont('helvetica','normal');if(i%2===1||i===rows.length-1)y+=rh+.6});y+=3},
 cards(list){const n=list.length,g=3,w=(CW-g*(n-1))/n,h=19;need(h+4);list.forEach(([v,l,c],i)=>{const x=m+i*(w+g);const col=PC[c]||PC.nav;fill(PC.lt);d.roundedRect(x,y,w,h,2,2,'F');fill(col);d.rect(x,y,1.6,h,'F');d.setFont('helvetica','bold');d.setFontSize(15);tc(col);d.text(String(v),x+5,y+9);d.setFont('helvetica','normal');d.setFontSize(7.6);tc(PC.gray);d.text(d.splitTextToSize(String(l),w-7).slice(0,2),x+5,y+14)});y+=h+6;tc([25,30,36])},
 badge(t,c,x,yy){const col=PC[c]||PC.gray;d.setFontSize(7);d.setFont('helvetica','bold');const w=d.getTextWidth(String(t))+4;fill(col);d.roundedRect(x,yy-3.4,w,4.8,1.1,1.1,'F');tc([255,255,255]);d.text(String(t),x+2,yy);d.setFont('helvetica','normal');tc([25,30,36]);return w},
 item(c,lab,text,sub,photos){const col=PC[c]||PC.gray;d.setFontSize(10);const tl=d.splitTextToSize(String(text),CW-40);d.setFontSize(8.4);const sl=sub?d.splitTextToSize(String(sub),CW-40):[];const h=Math.max(10,4+tl.length*4.6+sl.length*3.8+2);need(h+2);
  fill(c==='red'?[252,236,234]:c==='warn'?[253,244,226]:[250,251,252]);d.rect(m,y,CW,h,'F');fill(col);d.rect(m,y,1.8,h,'F');K.badge(lab,c,m+4,y+6.2);
  d.setFontSize(10);d.setFont('helvetica','bold');tc([25,30,36]);d.text(tl,m+38,y+6);d.setFont('helvetica','normal');if(sl.length){d.setFontSize(8.4);tc(PC.gray);d.text(sl,m+38,y+6+tl.length*4.6)}tc([25,30,36]);y+=h+1.6;if(photos&&photos.length){K.photos(photos,4,38);y+=1}},
 note(t,c){d.setFontSize(9);const L=d.splitTextToSize(String(t),CW-10);const h=L.length*4.2+6;need(h+2);const col=PC[c]||PC.blue;fill(c==='red'?[252,236,234]:c==='warn'?[253,244,226]:c==='ok'?[236,246,238]:[234,242,252]);d.rect(m,y,CW,h,'F');fill(col);d.rect(m,y,1.6,h,'F');tc([40,46,54]);d.text(L,m+5,y+5);y+=h+3;tc([25,30,36])},
 photos(list,cols=2,ind=0){const g=4,w=(CW-ind-g*(cols-1))/cols;let col=0,rowH=0;list.forEach(src=>{src=ph(src);if(!String(src).startsWith('data:'))return;let h=w*.75;try{const pr=d.getImageProperties(src);h=Math.min(w*pr.height/pr.width,w*1.1)}catch(e){}if(col===0)need(h+4);const x=m+ind+col*(w+g);try{d.addImage(src,'JPEG',x,y,w,h);dc(PC.ln);d.setLineWidth(.2);d.rect(x,y,w,h)}catch(e){}rowH=Math.max(rowH,h);col++;if(col===cols){col=0;y+=rowH+g;rowH=0}});if(col)y+=rowH+g},
 sign(names){need(26);y+=14;const w=(CW-10)/names.length;names.forEach((n,i)=>{const x=m+i*(w+10);dc([120,120,120]);d.setLineWidth(.3);d.line(x,y,x+w-6,y);d.setFontSize(8.5);tc(PC.gray);d.text(String(n),x,y+4.5)});y+=10;tc([25,30,36])},
 foot(){const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);dc(PC.ln);d.setLineWidth(.3);d.line(m,284,Wd-m,284);d.setFontSize(7.4);tc([110,116,124]);d.text(`MM Administração · ${S.cond.nome} · gerado em ${br(today())} às ${hm()}`,m,289);d.text(`Página ${i} de ${n}`,Wd-m,289,{align:'right'})}}};
 d.setFontSize(8.5);d.setFont('helvetica','bold');tc(PC.gray);d.text(String(titulo).toUpperCase(),m,y);d.setFont('helvetica','normal');y+=6;tc([25,30,36]);return K}
const fname=s=>s.replace(/[\\/:*?"<>|]/g,'').slice(0,90)+'.pdf';
function saveFile(name,blob){ui.pdf={name,blob};modal('PDF pronto',`<p class="mut">${esc(name)}</p><p>Baixe o arquivo ou envie direto por WhatsApp, e-mail ou outro aplicativo.</p><div class="acts" style="justify-content:flex-start"><button type="button" class="btn pri" data-act="pdf-share">Enviar PDF</button><button type="button" class="btn ghost" data-act="pdf-dl">Baixar PDF</button></div>`)}
function dlBlob(name,blob){const u=URL.createObjectURL(blob),l=document.createElement('a');l.href=u;l.download=name;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
async function pdfShare(){const p=ui.pdf;if(!p)return;let f=null;try{f=new File([p.blob],p.name,{type:'application/pdf'})}catch(e){}
 if(f&&navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:p.name.replace(/\.pdf$/,'')});close();toast('PDF enviado');return}catch(e){if(e&&e.name==='AbortError')return}}
 dlBlob(p.name,p.blob);toast('Este aparelho não permite enviar direto daqui. O PDF foi baixado: anexe no WhatsApp ou no e-mail.')}
const exPhotos=e=>[...(e.antes||[]),...(e.depois||[]),...((e.conf&&e.conf.fotos)||[])];
async function pdfEx(id){const e=S.ex.find(x=>x.id===id);if(!e)return;await prepPh(exPhotos(e));const d=pdfDoc();if(!d)return;const [a,r]=rotOf(e.rot);const K=pdfKit(d,'Comprovante de serviço');
 K.title(`${a.nome} · ${r.nome}`);K.kv([['Área',a.nome],['Serviço',r.nome],['Tipo',CAT[r.cat].n],['Feito por',pN(e.por)],['Data',br(e.data)],['Horário',`${e.ini} às ${e.fim}`],['Prazo',r.f.t==='per'?freqT(r.f):'até '+e.prazo],['Local confirmado',e.viaQR?'Sim, QR Code lido no local':'Não, registrado sem QR'],['Situação',ST[e.st][0]],['Conferido por',e.conf?`${pN(e.conf.por)} em ${br(e.conf.data)} ${e.conf.hora}`:'—']].concat(e.cert?[['Certificado',e.cert]]:[]));
 if(e.conf&&(e.conf.motivo||e.conf.nota))K.note(`Conferência: ${e.conf.motivo||e.conf.nota}`,e.st==='ref'?'red':'warn');
 K.h('Checklist');r.itens.forEach((t,i)=>K.item(e.itens[i]?'ok':'red',e.itens[i]?'FEITO':'NÃO FEITO',t,''));if(e.obs){K.h('Observação');K.p(e.obs)}
 if((e.antes||[]).length){K.h('Fotos de antes');K.photos(e.antes)}if((e.depois||[]).length){K.h('Fotos de depois');K.photos(e.depois)}if(e.conf&&(e.conf.fotos||[]).length){K.h('Fotos da conferência');K.photos(e.conf.fotos)}
 K.h('Assinaturas');K.sign(['Responsável pelo serviço','Zelador']);K.foot();saveFile(fname(`Comprovante ${a.nome} ${r.nome} ${e.data}`),d.output('blob'))}
async function pdfDia(dt){dt=dt||($('rd')&&$('rd').value)||today();if(!await NV.ampliar(dt))return;const sl=daySlots(dt);await prepPh(sl.map(s=>EX.get(s.k)).filter(Boolean).flatMap(e=>(e.depois||[]).slice(0,2)));const d=pdfDoc();if(!d)return;const K=pdfKit(d,'Relatório do dia');const c=counts(sl);const v=rangeIdx(dt,dt);
 K.title(`Relatório de limpeza · ${br(dt)}`);K.kv([['Condomínio',S.cond.nome],['Data',longDate(dt)],['Índice do dia',v==null?'—':`${v} (${lvlT(v)})`],['Emitido por',me()?me().nome:'—']]);
 K.cards([[c.tot,'serviços previstos','nav'],[c.ok+c.ress,'conferidos','ok'],[c.conf,'aguardando conferência','blue'],[c.atr+c.nf,'atrasados ou não feitos',c.atr+c.nf?'red':'ok'],[c.ref,'para refazer',c.ref?'red':'ok']]);
 S.areas.forEach(a=>{const ss=sl.filter(s=>s.a===a);if(!ss.length)return;K.h(a.nome);ss.forEach(s=>{const st=slotSt(s);const e=EX.get(s.k);K.item(STC[st],PST[st],`${s.r.nome} · até ${s.h}`,e?[`Feito por ${pN(e.por)} das ${e.ini} às ${e.fim}`,e.viaQR?'QR lido no local':'sem QR',e.conf?`conferido por ${pN(e.conf.por)} às ${e.conf.hora}`:'',e.conf&&e.conf.motivo?'Motivo: '+e.conf.motivo:'',e.obs?'Obs.: '+e.obs:''].filter(Boolean).join(' · '):`Responsável: ${pN(s.r.resp)}`,e?(e.depois||[]).slice(0,2):[])})});
 const oc=S.oc.filter(o=>o.data===dt);if(oc.length){K.h('Ocorrências do dia');oc.forEach(o=>K.item(o.st==='aberta'?'red':'ok',o.st==='aberta'?'ABERTA':'RESOLVIDA',`${o.tipo} · ${(areaOf(o.area)||{}).nome||''}`,`${o.hora} · ${o.por} · ${o.desc}`))}
 const per=perList().filter(p=>p.st!=='ok');if(per.length){K.h('Serviços periódicos que pedem atenção');per.forEach(p=>K.item(p.st,p.st==='red'?'VENCIDO':'VENCENDO',p.r.nome,`${p.a.nome} · ${p.txt} · ${pN(p.r.resp)}`))}
 K.h('Assinaturas');K.sign(['Zelador','Síndico ou administração']);K.foot();saveFile(fname(`Relatório de limpeza ${dt} ${S.cond.nome}`),d.output('blob'))}
async function pdfPer(d1,d2){if(!d1){d1=$('rp1')?$('rp1').value:ui.flt?ui.flt.de:addD(today(),-29);d2=$('rp2')?$('rp2').value:ui.flt?ui.flt.ate:today()}if(d1>d2)[d1,d2]=[d2,d1];if(!await NV.ampliar(d1))return;const d=pdfDoc();if(!d)return;const K=pdfKit(d,'Relatório do período');
 const d0=S.inicio&&d1<S.inicio?S.inicio:d1;let all=[];for(let x=d0;x<=d2;x=addD(x,1))all=all.concat(daySlots(x));const c=counts(all);const v=rangeIdx(d1,d2);const oc=S.oc.filter(o=>o.data>=d1&&o.data<=d2);const exs=S.ex.filter(e=>e.data>=d1&&e.data<=d2);
 K.title(`Relatório de limpeza · ${br(d1)} a ${br(d2)}`);K.kv([['Condomínio',S.cond.nome],['Período',`${br(d1)} a ${br(d2)} (${diffD(d1,d2)+1} dias)`],['Índice de limpeza',v==null?'—':`${v} de 100 (${lvlT(v)})`],['Registros sem QR',`${exs.filter(e=>!e.viaQR).length} de ${exs.length}`]]);
 K.cards([[v??'—','índice de limpeza',lvl(v)||'nav'],[c.tot,'serviços previstos','nav'],[c.ok+c.ress,'conferidos','ok'],[c.nf+c.atr,'não feitos',c.nf+c.atr?'red':'ok'],[exs.filter(e=>e.st==='ref').length,'mandados refazer','warn']]);
 if(d0>d1)K.note(`O acompanhamento começou em ${br(d0)}. Os números contam a partir dessa data.`,'blue');if(v!=null)K.note(v>=90?'A limpeza do condomínio está ótima no período.':v>=75?'A limpeza está regular. Veja abaixo as áreas e as pessoas com índice mais baixo.':'A limpeza está crítica no período. Vale conversar com a equipe ou com a empresa contratada.',lvl(v));
 K.h('Por área');S.areas.map(a=>[a,rangeIdx(d1,d2,x=>x===a)]).filter(x=>x[1]!=null).sort((x,y)=>x[1]-y[1]).forEach(([a,iv])=>{let n=0,f=0;for(let x=d0;x<=d2;x=addD(x,1))daySlots(x,z=>z===a).forEach(s=>{n++;if(['ok','ress','conf'].includes(slotSt(s)))f++});K.item(lvl(iv),`ÍNDICE ${iv}`,a.nome,`${f} de ${n} serviços feitos · ${a.rots.map(r=>r.nome).join(', ')}`)});
 K.h('Por pessoa');S.pessoas.filter(p=>p.papel==='equipe').forEach(p=>{const iv=rangeIdx(d1,d2,(a,r)=>r.resp===p.id);const n=exs.filter(e=>e.por===p.id);if(iv==null&&!n.length)return;K.item(lvl(iv)||'blue',iv==null?'PERIÓDICO':`ÍNDICE ${iv}`,p.nome,`${p.func||''} · ${n.length} registro(s) · ${n.filter(e=>e.st==='ref').length} refeito(s) · ${n.filter(e=>!e.viaQR).length} sem QR`)});
 const refs=exs.filter(e=>e.st==='ref');if(refs.length){K.h('Serviços mandados refazer');refs.slice(0,40).forEach(e=>{const [a,r]=rotOf(e.rot);if(a)K.item('red','REFAZER',`${a.nome} · ${r.nome}`,`${br(e.data)} · ${pN(e.por)} · ${(e.conf||{}).motivo||''}`)})}
 K.h('Ocorrências');if(oc.length)oc.forEach(o=>K.item(o.st==='aberta'?'red':'ok',o.st==='aberta'?'ABERTA':'RESOLVIDA',`${o.tipo} · ${(areaOf(o.area)||{}).nome||''}`,`${br(o.data)} · ${o.por} · ${o.desc}`));else K.p('Nenhuma ocorrência no período.');
 K.h('Serviços periódicos');perList().forEach(p=>K.item(p.st,p.st==='red'?'VENCIDO':p.st==='warn'?'VENCENDO':'EM DIA',p.r.nome,`${p.a.nome} · ${p.txt}${p.last?' · último em '+br(p.last.data):''}${p.last&&p.last.cert?' · certificado '+p.last.cert:''} · ${pN(p.r.resp)}`));
 K.h('Assinaturas');K.sign(['Zelador','Síndico ou administração']);K.foot();saveFile(fname(`Relatório de limpeza ${d1} a ${d2}`),d.output('blob'))}
function pdfEtq(id){const list=id==='all'?S.areas:[areaOf(id)].filter(Boolean);if(!list.length||typeof qrcode==='undefined')return toast('Não foi possível gerar as etiquetas.');const d=pdfDoc();if(!d)return;
 list.forEach((a,i)=>{if(i&&i%2===0)d.addPage();const y0=i%2?148.5:0;const m=18,Wd=210;
  d.setDrawColor(190);d.setLineDashPattern([1.5,1.5],0);if(i%2)d.line(0,148.5,Wd,148.5);d.setLineDashPattern([],0);
  d.setFillColor(2,37,65);d.roundedRect(m,y0+10,Wd-2*m,18,3,3,'F');d.setFillColor(201,164,92);d.rect(m,y0+26,Wd-2*m,2,'F');d.setFont('helvetica','bold');d.setFontSize(15);d.setTextColor(226,196,134);d.text('MM ADMINISTRAÇÃO',m+6,y0+21);d.setFontSize(9);d.setTextColor(255,255,255);d.setFont('helvetica','normal');d.text(S.cond.nome,Wd-m-6,y0+21,{align:'right'});
  const q=qrcode(0,'M');q.addData(qrURL(a));q.make();const n=q.getModuleCount(),sz=78,cs=sz/n,qx=m+4,qy=y0+38;d.setFillColor(0,0,0);for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))d.rect(qx+c*cs,qy+r*cs,cs+.02,cs+.02,'F');
  const tx=qx+sz+10,tw=Wd-m-tx;d.setTextColor(13,34,54);d.setFont('helvetica','bold');d.setFontSize(20);const tl=d.splitTextToSize(a.nome,tw);d.text(tl,tx,y0+46);let yy=y0+46+tl.length*8;d.setFont('helvetica','normal');d.setFontSize(9.5);d.setTextColor(90,96,104);d.text(a.local||'',tx,yy);yy+=8;
  d.setTextColor(25,30,36);a.rots.slice(0,5).forEach(r=>{d.setFont('helvetica','bold');d.setFontSize(9.5);const l1=d.splitTextToSize(r.nome,tw);d.text(l1,tx,yy);yy+=l1.length*4.3;d.setFont('helvetica','normal');d.setFontSize(8.5);d.setTextColor(90,96,104);const l2=d.splitTextToSize(`${freqT(r.f)} · ${pN(r.resp)}`,tw);d.text(l2,tx,yy);yy+=l2.length*3.9+2.5;d.setTextColor(25,30,36)});
  d.setFontSize(10.5);d.setFont('helvetica','bold');d.setTextColor(13,34,54);d.text('Aponte a câmera do celular para o QR Code',m+4,y0+128);d.setFont('helvetica','normal');d.setFontSize(9);d.setTextColor(90,96,104);d.text('Veja o checklist, o responsável e a última limpeza. Encontrou um problema? Avise por ali.',m+4,y0+134)});
 saveFile(fname(id==='all'?`Etiquetas QR ${S.cond.nome}`:`Etiqueta QR ${list[0].nome}`),d.output('blob'))}
function csv(){const f=ui.flt;const list=S.ex.filter(e=>!f||(e.data>=f.de&&e.data<=f.ate)).sort((a,b)=>a.ts-b.ts);const q=v=>{v=String(v??'');if(/^[=+\-@\t]/.test(v))v="'"+v;return `"${v.replace(/"/g,'""')}"`};
 const rows=[['Data','Área','Serviço','Tipo','Prazo','Início','Fim','Feito por','QR lido','Itens feitos','Situação','Conferido por','Conferido em','Motivo/observação da conferência','Observação','Certificado','Fotos']].concat(list.map(e=>{const [a,r]=rotOf(e.rot);if(!a)return null;return [br(e.data),a.nome,r.nome,CAT[r.cat].n,e.prazo||'',e.ini,e.fim,pN(e.por),e.viaQR?'Sim':'Não',`${e.itens.filter(Boolean).length}/${e.itens.length}`,ST[e.st][0],e.conf?pN(e.conf.por):'',e.conf?br(e.conf.data)+' '+e.conf.hora:'',e.conf?(e.conf.motivo||e.conf.nota):'',e.obs,e.cert,exPhotos(e).length]}).filter(Boolean));
 dlBlob(`Registros de limpeza ${S.cond.nome}.csv`,new Blob(['﻿'+rows.map(r=>r.map(q).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));toast('Planilha baixada')}

/* ---------- formulários de cadastro ---------- */
const respO=()=>[['','Sem responsável'],...S.pessoas.filter(p=>p.papel==='equipe').map(p=>[p.id,p.nome])];
const normH=s=>String(s).split(/[,;\s]+/).map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^(\d{1,2})(?::?(\d{2}))?h?$/);return m?pad(Math.min(23,+m[1]))+':'+(m[2]||'00'):null}).filter(Boolean).sort();
function rotForm(a,r){const v=r?{nome:r.nome,cat:r.cat,resp:r.resp,t:r.f.t,horas:(r.f.horas||[]).join(', '),dias:(r.f.dias||[]).map(String),dia:r.f.dia||1,cada:r.f.cada||30,itens:r.itens.join('\n'),fa:r.fa,fd:r.fd,cert:r.cert}:{cat:'limp',t:'dia',horas:'08:00',dias:[],dia:1,cada:30,fd:true};
 form(r?'Editar serviço':'Novo serviço em '+a.nome,[{k:'nome',l:'Nome do serviço',req:1,w:1,ph:'Ex.: Limpeza e reposição'},{k:'cat',l:'Tipo',t:'sel',o:Object.entries(CAT).map(([k,c])=>[k,c.n])},{k:'resp',l:'Responsável',t:'sel',o:respO()},
  {k:'t',l:'Frequência',t:'sel',o:[['dia','Todo dia'],['sem','Dias da semana'],['mes','Uma vez por mês'],['per','A cada tantos dias']]},{k:'horas',l:'Prazo (horário)',h:'Vários separados por vírgula',ph:'08:00, 14:00',when:['dia','sem','mes']},
  {k:'dias',l:'Dias da semana',t:'checks',o:DOW.map((d,i)=>[String(i),d]),when:['sem']},{k:'dia',l:'Dia do mês',t:'number',min:1,when:['mes']},{k:'cada',l:'A cada quantos dias',t:'number',min:1,when:['per']},
  {k:'itens',l:'Checklist',h:'Um item por linha',t:'area',rows:6,req:1},{k:'fa',l:'Pedir foto de antes',t:'bool'},{k:'fd',l:'Foto de depois obrigatória',t:'bool'}],v,o=>{
  const f={t:o.t};if(o.t!=='per'){f.horas=normH(o.horas);if(!f.horas.length){$('mferr').hidden=false;$('mferr').textContent='Informe pelo menos um horário, por exemplo 08:00.';return false}if(o.t==='mes')f.horas=f.horas.slice(0,1)}
  if(o.t==='sem'){f.dias=o.dias.map(Number);if(!f.dias.length){$('mferr').hidden=false;$('mferr').textContent='Escolha pelo menos um dia da semana.';return false}}if(o.t==='mes')f.dia=Math.min(28,Math.max(1,+o.dia||1));if(o.t==='per')f.cada=Math.max(1,+o.cada||30);
  const d={nome:o.nome,cat:o.cat,resp:o.resp,f,itens:o.itens.split('\n').map(s=>s.trim()).filter(Boolean),fa:o.fa,fd:o.fd,cert:o.cert};if(r)Object.assign(r,d);else a.rots.push({id:uid(),...d,desde:today(),dh:hm()});toast(r?'Serviço atualizado':'Serviço criado')})}
function areaForm(a){const imgs=[...new Map(MODELOS.map(m=>[m.img,m.n])).entries()];
 if(a)return form('Editar área',[{k:'nome',l:'Nome',req:1,w:1},{k:'local',l:'Onde fica',w:1},{k:'img',l:'Imagem de capa',t:'sel',o:imgs,w:1}],a,o=>{Object.assign(a,o)});
 form('Nova área',[{k:'mod',l:'Começar de um modelo',t:'sel',w:1,o:[['','Área em branco'],...MODELOS.map((m,i)=>[String(i),`${m.n} (${m.rots.length} serviço${m.rots.length>1?'s':''})`])]},{k:'nome',l:'Nome da área',w:1,ph:'Ex.: Hall de entrada · Torre C',h:'Se ficar vazio, usa o nome do modelo'},{k:'local',l:'Onde fica',w:1,ph:'Ex.: Térreo, Torre C'},{k:'resp',l:'Responsável pelos serviços',t:'sel',o:respO(),w:1}],{},o=>{
  const md=o.mod!==''?MODELOS[+o.mod]:null;const nome=o.nome||(md&&md.n);if(!nome){$('mferr').hidden=false;$('mferr').textContent='Dê um nome para a área ou escolha um modelo.';return false}
  const a2={id:'a-'+uid(),nome,local:o.local,mod:md?md.n:'',img:md?md.img:'img/hall.jpg',rots:md?md.rots.map(r=>mkRot(r,o.resp)):[]};S.areas.push(a2);setTimeout(()=>location.hash='#adm/area/'+a2.id);toast('Área criada. Ajuste os serviços se precisar.')})}
function pForm(p){form(p?'Editar pessoa':'Nova pessoa',[{k:'nome',l:'Nome',req:1,w:1},{k:'func',l:'Função',w:1,ph:'Ex.: Auxiliar de limpeza · Torre C'},{k:'papel',l:'Acesso',t:'sel',o:Object.entries(PAP)},{k:'terc',l:'Empresa ou profissional terceirizado',t:'bool'}],p||{papel:'equipe'},o=>{if(p)Object.assign(p,o);else S.pessoas.push({id:'p-'+uid(),...o});toast(`${o.nome}: cadastro salvo no ${S.cond.nome}`)},p&&p.id!==S.sess?'':'',)
 if(p&&p.id!==S.sess&&!['adm'].includes(p.id)){const b=document.createElement('button');b.type='button';b.className='lk red';b.textContent='Excluir pessoa';b.dataset.act='p-del';b.dataset.id=p.id;$('mb').querySelector('.acts').prepend(b)}}

/* ---------- ações ---------- */
const A={
 close,undo(){if(snap){S=JSON.parse(snap);snap=null;save();render();toast('Desfeito')}},
 msave(){onSave&&onSave()},
 login(id,el){S.sess=id;save();close();const n=el.dataset.next;if(n&&location.hash!==n)location.hash=n;else render()},
 logout(){NV.sair()},
 'qr-login'(pap){if(NV.kind==='pub'){location.hash='#entrar';return}const ps=S.pessoas.filter(p=>p.papel===pap);modal('Entrar como '+PAP[pap],`<div class="lgpick">${ps.map(p=>`<button type="button" data-act="login" data-id="${esc(p.id)}" data-next="${esc(location.hash)}"><span class="av">${esc(ini(p.nome))}</span><span style="flex:1"><b>${esc(p.nome)}</b><small>${esc(p.func||'')}</small></span></button>`).join('')}</div>`)},
 scan,noqr(){ui.viaQR=null},
 zoom(src,el){modal('Foto',`<img class="big" src="${esc(el.getAttribute('src'))}" alt="Foto ampliada">`)},
 copy(t){navigator.clipboard&&navigator.clipboard.writeText(t).then(()=>toast('Link copiado'),()=>toast(t))},
 print(){window.print()},
 'ph-del'(v){const [k,i]=v.split(':');const l=k==='cf'?ui.cf.fotos:ui.ex[k];l.splice(+i,1);render()},
 'ck-all'(){ui.ex.itens=ui.ex.itens.map(()=>true);render()},
 'ex-cancel'(){ui.ex=null},
 'ex-save'(){const x=ui.ex;const [rid,d,si]=x.k.split('|');const [a,r]=rotOf(rid);x.obs=($('xobs')||{}).value||'';if($('xcert'))x.cert=$('xcert').value.trim();
  if(r.fd&&!x.depois.length)return toast('Tire a foto de como ficou antes de concluir.');if(r.fa&&!x.antes.length)return toast('Falta a foto de antes.');if(r.cert&&!x.cert)return toast('Anote o número do certificado.');
  const falt=x.itens.filter(v=>!v).length;if(falt&&!x.obs.trim())return toast(`Faltam ${falt} item(ns) do checklist. Marque ou explique na observação.`);
  const fim=hm();S.ex.push({id:uid(),k:x.k,area:a.id,rot:r.id,data:d,slot:+si||0,prazo:r.f.t==='per'?'':r.f.horas[+si||0],por:me().id,ini:x.ini,fim,ts:Date.now(),itens:x.itens,antes:x.antes,depois:x.depois,obs:x.obs,viaQR:!!x.viaQR,st:'conf',cert:x.cert});
  ui.ex=null;ui.viaQR=null;location.hash='#eq/hoje';toast('Serviço enviado. O zelador ou a administração vai conferir.');commit()},
 cf(st){const c=ui.cf;const e=S.ex.find(x=>x.id===c.id);const [a]=rotOf(e.rot);const txt=($('cfm')||{}).value.trim();if((st==='ref'||st==='ress')&&!txt)return toast(st==='ref'?'Escreva o que precisa ser refeito.':'Escreva a ressalva.');
  e.st=st;e.conf={por:me().id,data:today(),hora:hm(),viaQR:ui.viaQR===a.id,motivo:st==='ref'?txt:'',nota:st!=='ref'?txt:'',fotos:c.fotos};ui.cf=null;ui.viaQR=null;location.hash='#zl/conf';toast(st==='ok'?'Serviço aprovado':st==='ress'?'Aprovado com ressalva':'Devolvido para refazer. A equipe vê o aviso no app.');commit()},
 'ex-view'(id){const e=S.ex.find(x=>x.id===id);if(e)modal('Registro do serviço',exDetail(e))},
 'close-go'(){$('ov').hidden=true},
 'pdf-ex':pdfEx,'pdf-dia'(id){pdfDia(id)},'pdf-per'(id){pdfPer()},'pdf-etq':pdfEtq,
 'pdf-share':pdfShare,'pdf-dl'(){const p=ui.pdf;if(p){dlBlob(p.name,p.blob);toast('PDF baixado')}},
 async csv(id){if(id==='all'){ui.flt=null;if(!await NV.ampliar(S.inicio))return}csv()},
 'nv-link'(id){NV.link(id)},'nv-tentar'(){location.reload()},'nv-instalar'(){NV.instalar()},'nv-colar'(){NV.colar()},
 'oc-new'(aid){const p=me();form('Avisar um problema',[{k:'area',l:'Local',t:'sel',o:S.areas.map(a=>[a.id,a.nome]),w:1},{k:'tipo',l:'Tipo',t:'sel',o:OCT.map(t=>[t,t]),w:1},{k:'desc',l:'O que aconteceu',t:'area',req:1,rows:3},...(p?[]:[{k:'por',l:'Seu nome e apartamento',w:1,h:'opcional',ph:'Ex.: Ana, apto 52A'}])],{area:aid||(S.areas[0]||{}).id,tipo:p?'Falta de material':'Reclamação de morador'},o=>{S.oc.push({id:uid(),data:today(),hora:hm(),area:o.area,por:p?p.nome:(o.por?'Morador ('+o.por+')':'Morador'),tipo:o.tipo,desc:o.desc,fotos:ui.ocf||[],st:'aberta'});ui.ocf=null;toast('Aviso enviado ao zelador. Obrigado!')},'',`Enviar aviso`);
  ui.ocf=[];const fm=$('mf');const box=document.createElement('div');box.className='w';box.id='ocph';fm.appendChild(box);if(NV.kind==='pub')return;const upd=()=>{box.innerHTML=`<span style="font-size:14px;font-weight:500">Foto (opcional)</span>${phPicker('oc',ui.ocf,'Tirar foto')}`};upd();box._upd=upd},
 recl(){const z=NV.kind==='app';form('Fazer uma reclamação',[{k:'assunto',l:'Assunto',t:'sel',o:['Limpeza não foi feita','Limpeza não ficou boa','Atendimento','Barulho','Manutenção','Outro'].map(t=>[t,t]),w:1},...(z?[{k:'area',l:'Local',t:'sel',o:[['','Nenhum em especial'],...S.areas.map(a=>[a.id,a.nome])],w:1}]:[]),{k:'texto',l:'O que aconteceu',t:'area',req:1,rows:4},...(z?[]:[{k:'nome',l:'Seu nome e apartamento',w:1,h:'opcional'},{k:'contato',l:'Seu WhatsApp',w:1,h:'opcional',t:'tel'}])],{},o=>{
  const b=document.querySelector('#mb [data-act=msave]');if(b.disabled)return false;b.disabled=true;b.textContent='Enviando';NV.reclamar(o).then(()=>{close();render();toast('Reclamação enviada para a administração.')},e=>{b.disabled=false;b.textContent='Enviar';const m=$('mferr');if(m){m.hidden=false;m.textContent=e.message}});return false},'','Enviar')},
 'oc-res'(id){const o=S.oc.find(x=>x.id===id);form('Resolver ocorrência',[{k:'nota',l:'O que foi feito',t:'area',rows:3}],{},v=>{o.st='resolvida';o.res={por:me().nome,data:today(),nota:v.nota};toast('Ocorrência resolvida')},`<p>${esc(o.tipo)}: ${esc(o.desc)}</p>`)},
 'area-new'(){areaForm()},'area-ed'(id){areaForm(areaOf(id))},
 'area-del'(id){const a=areaOf(id);location.hash='#adm/areas';del(`Área "${a.nome}" excluída`,()=>{S.areas=S.areas.filter(x=>x!==a)})},
 'rot-new'(aid){rotForm(areaOf(aid))},'rot-ed'(id){const [a,r]=rotOf(id);rotForm(a,r)},
 'rot-del'(id){const [a,r]=rotOf(id);del(`Serviço "${r.nome}" excluído`,()=>{a.rots=a.rots.filter(x=>x!==r)})},
 'p-new'(){pForm()},'p-ed'(id){pForm(S.pessoas.find(p=>p.id===id))},
 'p-del'(id){const p=S.pessoas.find(x=>x.id===id);close();del(`${p.nome} removido(a)`,()=>{S.pessoas=S.pessoas.filter(x=>x!==p);S.areas.forEach(a=>a.rots.forEach(r=>{if(r.resp===id)r.resp=''}))})},
 reqqr(v,el){S.cfg.reqQR=el.checked;commit()},
};

/* ---------- eventos ---------- */
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const f=A[el.dataset.act];if(!f)return;if(el.tagName==='BUTTON'||el.dataset.act==='zoom')e.preventDefault();if(el.tagName==='INPUT'&&el.type==='checkbox'){f(el.dataset.id,el);return}f(el.dataset.id,el)});
/* clicar fora fecha a janela, menos quando há um cadastro sendo preenchido, para não perder o que foi digitado */
$('ov').addEventListener('click',e=>{if(e.target.id==='ov'){if($('mf'))toast('Toque em Salvar para guardar ou em Cancelar para sair.');else close()}});
document.addEventListener('submit',e=>e.preventDefault());
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.type!=='checkbox'&&e.target.closest('#mf')){e.preventDefault();onSave&&onSave();return}if(e.key==='Escape'&&!$('ov').hidden)close()});
document.addEventListener('change',async e=>{const t=e.target;
 if(t.dataset.ck!=null){ui.ex.itens[+t.dataset.ck]=t.checked;ui.ex.obs=($('xobs')||{}).value||ui.ex.obs;const y=scrollY;render();scrollTo(0,y);return}
 if(t.dataset.amb){ambToggle(t.dataset.amb,t.checked);return}
 if(t.dataset.flt){ui.flt[t.dataset.flt]=t.value;if(t.dataset.flt==='de'&&t.value)await NV.ampliar(t.value);render();return}
 if(t.name==='t'&&t.closest('#mf')){whenUpd();return}
 if(t.dataset.ph&&t.files&&t.files[0]){const k=t.dataset.ph;const files=[...t.files].slice(0,4);let a=null;
  if(k==='cf'){const ex=S.ex.find(x=>x.id===ui.cf.id);a=areaOf(ex.area)}else if(k==='oc'){a=areaOf(($('mf').querySelector('[name=area]')||{}).value)}else a=areaOf(ui.ex.k&&rotOf(ui.ex.k.split('|')[0])[0].id);
  toast('Processando a foto...');for(const f of files){try{const u=await stampPhoto(f,stampTxt(a));(k==='cf'?ui.cf.fotos:k==='oc'?ui.ocf:ui.ex[k]).push(u)}catch(err){toast('Não foi possível ler essa foto.')}}
  if(k==='oc'){$('ocph')._upd()}else{if(ui.ex&&$('xobs'))ui.ex.obs=$('xobs').value;if(ui.cf&&$('cfm'))ui.cf.motivo=$('cfm').value;const y=scrollY;render();scrollTo(0,y)}$('toast').hidden=true;return}});
document.addEventListener('input',e=>{if(e.target.id==='xobs'&&ui.ex)ui.ex.obs=e.target.value;if(e.target.id==='cfm'&&ui.cf)ui.cf.motivo=e.target.value});
window.addEventListener('hashchange',()=>{close();render();scrollTo(0,0)});

/* ---------- início ---------- */
NV.iniciar();
setInterval(()=>{if(S&&$('ov').hidden&&!ui.ex&&!ui.cf&&!/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement||{}).tagName||''))render()},60000);
