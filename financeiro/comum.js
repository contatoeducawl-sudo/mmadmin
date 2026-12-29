/* Financeiro: o que o painel, a área do condomínio e a área da contabilidade usam em comum */
window.FC=(()=>{
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const real=v=>"R$ "+Number(v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const br=d=>d?String(d).slice(0,10).split("-").reverse().join("/"):"";
const quando=d=>d?new Date(d).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}):"";
const p2=n=>String(n).padStart(2,"0");
const hoje=()=>{const d=new Date();return`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`};
const MES=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const mesNome=m=>m?MES[+m.slice(5,7)-1]+" de "+m.slice(0,4):"";
const meses=(antes=12,depois=1)=>{const d=new Date(),r=[];for(let i=depois;i>=-antes;i--){const x=new Date(d.getFullYear(),d.getMonth()+i,1);r.push(`${x.getFullYear()}-${p2(x.getMonth()+1)}`)}return r};
const soma=(l,k="valor")=>Math.round(l.reduce((a,x)=>a+Number(x[k]||0)*100,0))/100;
/* aceita 1.234,56 · 1234,56 · 1234.56 · R$ 1.500 */
const lerValor=t=>{let s=String(t||"").replace(/[^\d.,]/g,"");if(s.includes(","))s=s.replace(/\./g,"").replace(",",".");else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,"");const n=Number(s);return s&&isFinite(n)&&n>0?Math.round(n*100)/100:0};
const ST={rascunho:["Rascunho",""],propria:["Despesa da MM",""],solicitado:["Aguardando reembolso","az"],contestado:["Revisão pedida","vm"],em_conferencia:["Conferir pagamento","am"],reembolsado:["Reembolsado","vd"],cancelado:["Cancelado",""]};
const pill=(t,c)=>`<span class="fp ${c?"fp-"+c:""}">${esc(t)}</span>`;
const stPill=s=>pill(...(ST[s]||[s,""]));
const CATS=["Material","Ferramentas","Limpeza","Elétrica","Hidráulica","Pintura","Serviço","Outros"];

/* valor por extenso (recibos) */
const U=["","um","dois","três","quatro","cinco","seis","sete","oito","nove","dez","onze","doze","treze","quatorze","quinze","dezesseis","dezessete","dezoito","dezenove"],D=["","","vinte","trinta","quarenta","cinquenta","sessenta","setenta","oitenta","noventa"],C=["","cento","duzentos","trezentos","quatrocentos","quinhentos","seiscentos","setecentos","oitocentos","novecentos"];
const cem=n=>{if(n===100)return"cem";const r=[];if(n>=100){r.push(C[Math.floor(n/100)]);n%=100}if(n>=20){r.push(D[Math.floor(n/10)]);n%=10}if(n)r.push(U[n]);return r.join(" e ")};
function extenso(v){let c=Math.round(Number(v)*100);const ct=c%100;let n=Math.floor(c/100);const mi=Math.floor(n/1e6),ml=Math.floor(n%1e6/1e3),un=n%1e3,p=[];
 if(mi)p.push(cem(mi)+(mi>1?" milhões":" milhão"));if(ml)p.push(ml===1?"mil":cem(ml)+" mil");if(un)p.push(cem(un));
 let t="";p.forEach((x,i)=>{t+=i?(i===p.length-1&&(un===0||un<=100||un%100===0)?" e ":" ")+x:x});
 if(n)t+=(mi&&!ml&&!un?" de":"")+(n===1?" real":" reais");if(ct)t+=(n?" e ":"")+cem(ct)+(ct===1?" centavo":" centavos");return t||"zero real"}

/* arquivos */
const EXT={"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/heic":"heic","application/xml":"xml","text/xml":"xml"};
const TIPOS=".pdf,.xml,image/*";
const mimeDe=f=>f.type&&EXT[f.type]?f.type:({pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",heic:"image/heic",xml:"application/xml"}[(f.name||"").split(".").pop().toLowerCase()]||"");
async function encolher(f){if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size<1.5e6)return f;try{const b=await createImageBitmap(f),k=Math.min(1,2200/Math.max(b.width,b.height)),c=document.createElement("canvas");c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(b,0,0,c.width,c.height);const o=await new Promise(r=>c.toBlob(r,"image/jpeg",.85));return o&&o.size<f.size?new File([o],f.name.replace(/\.\w+$/,"")+".jpg",{type:"image/jpeg"}):f}catch(e){return f}}
async function subir(sb,pasta,f){f=await encolher(f);const mime=mimeDe(f);if(!mime)throw new Error("Use PDF, foto ou XML");if(f.size>10485760)throw new Error("O arquivo "+f.name+" passa de 10 MB");
 const id=crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2),caminho=pasta+"/"+id+"."+EXT[mime];
 const r=await sb.storage.from("financeiro").upload(caminho,f,{contentType:mime,upsert:false});if(r.error)throw new Error("Não consegui enviar o arquivo "+f.name);return{caminho,nome:f.name.slice(0,150),mime,tamanho:f.size}}
/* abre numa aba nova; a aba é criada no clique para o navegador não bloquear */
async function abrir(sb,caminho){const w=window.open("","_blank");const r=await sb.storage.from("financeiro").createSignedUrl(caminho,300);if(r.error||!r.data){if(w)w.close();throw new Error("Não consegui abrir o arquivo")}if(w){w.opener=null;w.location=r.data.signedUrl}else location.href=r.data.signedUrl}
const baixar=(blob,nome)=>{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)};
/* lê a tabela inteira, de 1000 em 1000 */
async function tudo(q){const r=[];for(let i=0;;i+=1000){const x=await q().order("id").range(i,i+999);if(x.error)throw x.error;r.push(...x.data);if(x.data.length<1000)return r}}
/* chama a função do servidor (e-mails, Asaas) */
async function chamar(sb,acao,dados={}){try{const r=await sb.functions.invoke("financeiro",{body:{acao,...dados}});if(!r.error)return r.data||{};let e="";try{e=(await r.error.context.json()).erro}catch(x){}return{erro:e||"O envio automático ainda não está ligado"}}catch(e){return{erro:"O envio automático ainda não está ligado"}}}
const falha=r=>r.erro||((r.envios||[]).find(x=>x.erro)||{}).erro||null;

/* planilha (abre no Excel) e pacote .zip */
const csv=ls=>new Blob(["\ufeff"+ls.map(l=>l.map(x=>{let s=typeof x==="number"?x.toFixed(2).replace(".",","):String(x??"");if(typeof x!=="number"&&/^[=+\-@\t\r]/.test(s))s="'"+s;return/[;"\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
const CT=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc=b=>{let c=0xffffffff;for(const x of b)c=CT[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0};
function zip(fs){const te=new TextEncoder(),P=[],Q=[];let o=0;for(const f of fs){const n=te.encode(f.nome),c=crc(f.b);const h=(cd)=>{const a=new DataView(new ArrayBuffer(cd?46:30));let i=0;const w=(v,s)=>{s===4?a.setUint32(i,v,true):a.setUint16(i,v,true);i+=s};w(cd?0x02014b50:0x04034b50,4);if(cd)w(20,2);w(20,2);w(0x800,2);w(0,2);w(0,2);w(0x5c21,2);w(c,4);w(f.b.length,4);w(f.b.length,4);w(n.length,2);w(0,2);if(cd){w(0,2);w(0,2);w(0,2);w(0,4);w(o,4)}return new Uint8Array(a.buffer)};
 Q.push(h(true),n);P.push(h(false),n,f.b);o+=30+n.length+f.b.length}
 const s=Q.reduce((a,x)=>a+x.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,fs.length,true);e.setUint16(10,fs.length,true);e.setUint32(12,s,true);e.setUint32(16,o,true);return new Blob([...P,...Q,new Uint8Array(e.buffer)],{type:"application/zip"})}

/* PDF */
const RAIZ=(document.currentScript.src||"").replace(/financeiro\/comum\.js.*$/,"");
let lib=null;const jspdf=()=>lib||(lib=new Promise((ok,no)=>{if(window.jspdf)return ok(window.jspdf);const s=document.createElement("script");s.src=RAIZ+"vendor/jspdf.umd.min.js";s.onload=()=>ok(window.jspdf);s.onerror=()=>{lib=null;no(new Error("Não consegui gerar o PDF"))};document.head.appendChild(s)}));
let logo;const carregaLogo=async()=>{if(logo!==undefined)return logo;try{const b=await(await fetch(RAIZ+"img/logo-mm-claro.png")).blob();logo=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)})}catch(e){logo=null}return logo};
async function pdf({titulo,numero,blocos,rodape}){const{jsPDF}=await jspdf(),d=new jsPDF({unit:"pt",format:"a4"}),L=48,W=499;let y=0;
 const folha=()=>{if(y>770){d.addPage();y=56}},txt=(t,o={})=>{d.setFont("helvetica",o.b?"bold":"normal");d.setFontSize(o.s||10.5);d.setTextColor(...(o.c||[2,37,65]));for(const x of d.splitTextToSize(String(t),o.w||W)){folha();d.text(x,o.x||L,y,o.r?{align:"right"}:{});y+=(o.s||10.5)*1.45}};
 d.setFillColor(2,37,65);d.rect(0,0,595,92,"F");const lg=await carregaLogo();if(lg)try{d.addImage(lg,"PNG",L,20,79,52)}catch(e){}
 y=42;txt("MM ADMINISTRAÇÃO",{b:1,s:14,c:[255,255,255],x:L+94});y=60;txt("Gestão condominial · Síndico profissional",{s:9,c:[195,207,219],x:L+94});
 y=128;txt(titulo,{b:1,s:18});if(numero){d.setFontSize(11);d.text(numero,L+W,127,{align:"right"})}y+=6;
 for(const b of blocos){if(b.t){y+=8;txt(b.t,{b:1,s:12});y+=2}
  if(b.grande){y+=6;txt(b.grande,{b:1,s:15})}
  if(b.p)txt(b.p);
  if(b.kv)for(const[k,v]of b.kv.filter(x=>x[1])){folha();const y0=y;d.setFont("helvetica","normal");d.setFontSize(10);d.setTextColor(69,80,92);d.text(k,L,y);txt(v,{b:1,x:L+130,w:W-130});if(y<y0+16)y=y0+16}
  if(b.tab){const X=b.larg.reduce((a,w)=>(a.push(a[a.length-1]+w),a),[L]),dir=b.dir||[];const ln=(c,bb)=>{d.setFont("helvetica",bb?"bold":"normal");d.setFontSize(9);d.setTextColor(2,37,65);const ls=c.map((x,i)=>d.splitTextToSize(String(x??""),b.larg[i]-8)),h=Math.max(...ls.map(l=>l.length))*11.5+7;if(y+h>790){d.addPage();y=56}ls.forEach((l,i)=>d.text(l,dir.includes(i)?X[i+1]-4:X[i],y+4,dir.includes(i)?{align:"right"}:{}));y+=h;d.setDrawColor(217,220,223);d.line(L,y-5,L+W,y-5);y+=4};ln(b.cab,1);b.tab.forEach(l=>ln(l));if(b.total)ln(b.total,1)}
  y+=6}
 if(rodape){y+=6;txt(rodape,{s:9,c:[69,80,92]})}
 const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);d.setFont("helvetica","normal");d.setFontSize(8);d.setTextColor(120,128,136);d.text("Emitido em "+quando(new Date())+(n>1?` · página ${i} de ${n}`:""),L,822)}
 return d.output("blob")}
const kvCond=c=>[["Condomínio",c.nome],["CNPJ",c.cnpj],["Endereço",c.end]],kvRec=r=>[["Favorecido",r.favorecido||r.razao||"MM Administração"],["CNPJ",r.cnpj],["Chave Pix",r.pix],["Banco",r.banco]];
const pdfSolicitacao=(x,c,r)=>pdf({titulo:"Solicitação de reembolso",numero:"Nº "+x.id,blocos:[{kv:kvCond(c)},{t:"Despesa paga pela MM em nome do condomínio",kv:[["O que foi comprado",x.descricao],["Categoria",x.categoria],["Fornecedor",x.fornecedor],["Nota fiscal nº",x.nota_numero],["Data da compra",br(x.data_compra)],["Observação",x.observacao]]},{grande:"Valor a reembolsar: "+real(x.valor),p:"("+extenso(x.valor)+")"},{t:"Dados para o pagamento",kv:kvRec(r)}],rodape:"Este documento pede a devolução de valor adiantado para compra em nome do condomínio, conforme a nota fiscal anexa. Não é nota fiscal de serviço."});
const pdfFatura=(b,c,r)=>pdf({titulo:"Fatura de serviços",numero:"Nº "+b.id,blocos:[{kv:kvCond(c)},{t:"Serviços",kv:[["Referente a",b.descricao],["Vencimento",br(b.vencimento)]]},{grande:"Valor: "+real(b.valor),p:"("+extenso(b.valor)+")"},{t:"Dados para o pagamento",kv:b.link?[["Boleto ou Pix",b.link]]:kvRec(r)}],rodape:"Depois da confirmação do pagamento, o recibo é enviado por e-mail. Esta fatura não substitui a nota fiscal."});
const pdfRecibo=(b,c,r)=>pdf({titulo:"Recibo",numero:"Nº "+b.recibo_numero,blocos:[{grande:real(b.valor_pago)},{p:`Recebemos de ${c.nome}${c.cnpj?", CNPJ "+c.cnpj:""}, a quantia de ${real(b.valor_pago)} (${extenso(b.valor_pago)}), referente a ${b.descricao}.`},{kv:[["Pago em",br(b.pago_em)],["Forma",b.pago_forma],["Fatura nº",b.id],["Nota fiscal nº",b.nf_numero],["Recebido por",r.razao||r.favorecido||"MM Administração"],["CNPJ",r.cnpj]]}]});

/* caminho do dinheiro: tudo o que entrou e saiu no mês */
function extrato(compras,cobrancas,mes,cond){const r=[],no=d=>d&&(!mes||d.slice(0,7)===mes);
 compras.forEach(c=>{if(["rascunho","cancelado"].includes(c.status)||(cond&&c.condominio_id!==cond))return;
  if(no(c.data_compra))r.push({data:c.data_compra,k:"compra",tipo:c.condominio_id?"Compra para o condomínio":"Despesa da MM",cond:c.condominio_id,texto:c.descricao,det:[c.fornecedor,c.nota_numero&&"NF "+c.nota_numero].filter(Boolean).join(" · "),saida:+c.valor,entrada:0,compra:c,anexos:["nota","solicitacao"],sit:c.condominio_id?ST[c.status][0]:"Paga"});
  if(c.status==="reembolsado"&&no(c.reembolso_data))r.push({data:c.reembolso_data,k:"reembolso",tipo:"Reembolso recebido",cond:c.condominio_id,texto:c.descricao,det:"Reembolso nº "+c.id+(c.reembolso_forma?" · "+c.reembolso_forma:""),saida:0,entrada:+c.valor,compra:c,anexos:["comprovante"],sit:"Conferido"})});
 cobrancas.forEach(b=>{if(cond&&b.condominio_id!==cond)return;if(b.status==="paga"&&no(b.pago_em))r.push({data:b.pago_em,k:"servico",tipo:"Serviço recebido",cond:b.condominio_id,texto:b.descricao,det:"Recibo nº "+b.recibo_numero+(b.nf_numero?" · NF "+b.nf_numero:""),saida:0,entrada:+b.valor_pago,cobranca:b,anexos:[],sit:b.nf_status==="emitida"?"Nota emitida":"Sem nota fiscal"})});
 return r.sort((a,b)=>a.data<b.data?-1:a.data>b.data?1:0)}
const nomeZip=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9._-]+/g,"-").slice(0,60);
/* tela do caminho do dinheiro (painel e contabilidade usam a mesma) */
function extratoHTML(ex,D,f){const N=id=>(D.conds.find(c=>c.id===id)||{}).nome||"MM Administração",e=soma(ex,"entrada"),s=soma(ex,"saida"),pend=D.compras.filter(c=>["solicitado","contestado","em_conferencia"].includes(c.status)&&(!f.cond||c.condominio_id===f.cond));
 const semNota=ex.filter(x=>x.k==="compra"&&!D.anexos.some(a=>a.compra_id===x.compra.id&&a.tipo==="nota")).length;
 return`<div class="fk"><div><b>${real(e)}</b><span>entrou no período</span></div><div><b>${real(s)}</b><span>saiu em compras</span></div><div><b>${real(e-s)}</b><span>entrou menos saiu</span></div><div><b>${real(soma(pend))}</b><span>a receber de reembolsos (total hoje)</span></div></div>
 <div class="ff"><div><label for="fxm">Mês</label><select id="fxm" data-fc="mes"><option value="">Todos</option>${meses(24,0).map(m=>`<option value="${m}" ${m===f.mes?"selected":""}>${mesNome(m)}</option>`).join("")}</select></div><div><label for="fxc">Condomínio</label><select id="fxc" data-fc="xcond"><option value="">Todos</option>${D.conds.map(c=>`<option value="${esc(c.id)}" ${c.id===f.cond?"selected":""}>${esc(c.nome)}</option>`).join("")}</select></div>
 <div class="fbt"><button type="button" class="pri" data-fa="planilha" ${ex.length?"":"disabled"}>Baixar planilha</button><button type="button" data-fa="pacote" ${ex.length?"":"disabled"}>Baixar notas e comprovantes</button></div></div>
 ${semNota?`<p class="fav">${semNota} compra${semNota>1?"s":""} deste período ainda ${semNota>1?"estão":"está"} sem nota anexada.</p>`:""}
 <div class="card scroll"><table class="stack"><thead><tr><th>Data</th><th>Movimento</th><th>Condomínio</th><th>Entrou</th><th>Saiu</th><th>Documentos</th></tr></thead><tbody>${ex.map(x=>`<tr><td data-l="Data">${br(x.data)}</td><td data-l="Movimento"><b>${esc(x.tipo)}</b><br>${esc(x.texto)}${x.det?`<br><span class="note">${esc(x.det)}</span>`:""}</td><td data-l="Condomínio">${esc(N(x.cond))}</td><td data-l="Entrou" class="fe">${x.entrada?real(x.entrada):""}</td><td data-l="Saiu" class="fs">${x.saida?real(x.saida):""}</td><td data-l="Documentos">${docs(x,D)}<span class="note">${esc(x.sit)}</span></td></tr>`).join("")||'<tr><td colspan="6" class="note" data-l="">Nenhum movimento neste período.</td></tr>'}</tbody></table></div>`}
const DOC={nota:"Nota",solicitacao:"Solicitação",comprovante:"Comprovante"};
const arqs=(D,id,tipos)=>D.anexos.filter(a=>a.compra_id===id&&tipos.includes(a.tipo)).map(a=>`<button type="button" class="sm" data-fa="arq" data-p="${esc(a.caminho)}" title="${esc(a.nome)}">${DOC[a.tipo]}</button>`).join(" ");
const docs=(x,D)=>`<span class="fds">${x.compra?arqs(D,x.compra.id,x.anexos):`<button type="button" class="sm" data-fa="recibo" data-id="${x.cobranca.id}">Recibo</button> ${/^https:/.test(x.cobranca.nf_pdf||"")?`<a class="fl" href="${esc(x.cobranca.nf_pdf)}" target="_blank" rel="noopener">Nota fiscal</a>`:""}${/^https:/.test(x.cobranca.nf_xml||"")?` <a class="fl" href="${esc(x.cobranca.nf_xml)}" target="_blank" rel="noopener">XML</a>`:""}`}</span>`;
const planilha=(ex,D)=>csv([["Data","Movimento","Condomínio","CNPJ do condomínio","Descrição","Fornecedor","Nota da compra","Entrou","Saiu","Situação","Recibo","Nota fiscal de serviço"],...ex.map(x=>{const c=D.conds.find(c=>c.id===x.cond)||{};return[br(x.data),x.tipo,c.nome||"MM Administração",c.cnpj||"",x.texto,x.compra?x.compra.fornecedor:"",x.compra?x.compra.nota_numero:"",x.entrada,x.saida,x.sit,x.cobranca?String(x.cobranca.recibo_numero):"",x.cobranca?x.cobranca.nf_numero:""]})]);
async function pacote(sb,ex,D){const fs=[],vistos=new Set(),falhou=[];for(const x of ex){const c=D.conds.find(c=>c.id===x.cond)||{nome:"MM"};
  if(x.cobranca)fs.push({nome:`${x.data}_${nomeZip(c.nome)}_recibo-${x.cobranca.recibo_numero}.pdf`,b:new Uint8Array(await(await pdfRecibo(x.cobranca,c,D.rec||{})).arrayBuffer())});
  else for(const a of D.anexos.filter(a=>a.compra_id===x.compra.id&&x.anexos.includes(a.tipo))){if(vistos.has(a.id))continue;vistos.add(a.id);const r=await sb.storage.from("financeiro").download(a.caminho);if(r.error){falhou.push(a.nome);continue}fs.push({nome:`${x.data}_${nomeZip(c.nome)}_compra-${x.compra.id}_${a.tipo}-${a.id}.${a.caminho.split(".").pop()}`,b:new Uint8Array(await r.data.arrayBuffer())})}}
 return{blob:zip(fs),n:fs.length,falhou}}
return{esc,real,br,quando,hoje,mesNome,meses,soma,lerValor,ST,pill,stPill,CATS,extenso,TIPOS,subir,abrir,baixar,tudo,chamar,falha,csv,zip,pdf,pdfSolicitacao,pdfFatura,pdfRecibo,extrato,extratoHTML,planilha,pacote,arqs,DOC,nomeZip}
})();
