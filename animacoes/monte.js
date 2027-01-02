/* Monte o seu condomínio: maquete em 3D desenhada na própria página (canvas), sem biblioteca.
   Só redesenha quando algo muda; parada, não gasta bateria. */
(function(){
  var mc=document.getElementById("mc");if(!mc)return;
  var q=function(s){return mc.querySelector(s)},f=q("form"),cena=q(".cena"),cv=q("canvas"),g=cv.getContext&&cv.getContext("2d"),puxa=q(".puxa"),luz=q(".luz"),
      calmo=matchMedia("(prefers-reduced-motion:reduce)").matches,total=q(".tot b"),frase=q(".tot span"),E=f.elements;
  if(!g)return;
  var INCL=27*Math.PI/180,sp=Math.sin(INCL),cp=Math.cos(INCL),AND=.95,LETRA="ABCDEF",
      andares=[12,9,12,12,12,12],sel=0,sobre=-1,noite=1,giroAlvo=-.62,larg=0,alt=0,dpr=1,pronto=false;
  /* V: valores que estão na tela agora; M: para onde vão */
  var V={giro:-1.5,esc:0,noite:1,W:20,D:20,mx:0,my:0,t:[],ar:{}},M={};
  function area(){return[].slice.call(f.querySelectorAll("[name=area]:checked")).map(function(x){return x.value})}
  function dados(){return{tipo:E.tipo.value,t:+E.torres.value,u:+E.porandar.value,areas:area()}}
  function pl(n,s,p){return n.toLocaleString("pt-BR")+" "+(n===1?s:p)}

  /* ---- planta: onde fica cada coisa no terreno ---- */
  var TAM={"piscina":[8.5,4.6],"quadra":[9,5],"salão de festas":[6.5,4.6],"playground":[6,4.6],"vagas":[9,4.6]};
  function planta(){
    var d=dados(),n=d.t,cols=n<4?n:n===4?2:3,lin=Math.ceil(n/cols),w=3.6+d.u*.42,p=4.4+d.u*.12,vao=3.4,
        W=cols*w+(cols-1)*vao,D=lin*p+(lin-1)*vao,frente=d.areas.slice(0,d.areas.length>3?3:2),fundo=d.areas.slice(frente.length),
        soma=function(l){return l.reduce(function(s,a){return s+TAM[a][0]},0)+Math.max(0,l.length-1)*1.6},
        WT=Math.max(W,soma(frente),soma(fundo))+4,fz=frente.length?6.6:0,bz=fundo.length?6.6:0,DT=D+fz+bz+4,z0=-DT/2+2+bz,ar={},t=[];
    function fila(l,z){var x=-soma(l)/2;l.forEach(function(a){ar[a]=[x+TAM[a][0]/2,z];x+=TAM[a][0]+1.6})}
    fila(frente,DT/2-2-2.5);fila(fundo,-DT/2+2+2.5);
    for(var i=0;i<6;i++){var k=Math.min(i,n-1),c=k%cols,r=Math.floor(k/cols),nl=r===lin-1?n-r*cols:cols;
      t.push({x:(c-(nl-1)/2)*(w+vao),z:z0+p/2+r*(p+vao),w:w,p:p,h:i<n?andares[i]:0})}
    var H=2.2;for(i=0;i<n;i++)H=Math.max(H,andares[i]*AND+1.6);
    var R=Math.hypot(WT,DT)/2,topo=larg<600?92:70,baixo=larg<600?64:58,e=Math.min(larg*.92/(2*R),(alt-topo-baixo)/(2*R*sp*.94+H*cp));
    M={giro:giroAlvo,esc:e,noite:noite,W:WT,D:DT,mx:larg/2,my:alt-baixo-R*sp*.94*e,t:t,ar:ar,d:d};
  }

  /* ---- movimento: cada valor anda até o alvo e para ---- */
  var quadro=0,antes=0;
  function pede(){if(!quadro){antes=0;quadro=requestAnimationFrame(passo)}}
  function passo(t){
    quadro=0;var dt=antes?Math.min(.05,(t-antes)/1000):.016,k=calmo?1:1-Math.exp(-dt*7.5),anda=false;antes=t;
    function vai(a,b,min){var r=b-a;if(Math.abs(r)<min)return b;anda=true;return a+r*k}
    V.giro=pegou==="gira"?M.giro:vai(V.giro,M.giro,.002);["esc","W","D"].forEach(function(n){V[n]=V[n]?vai(V[n],M[n],.01):M[n]});V.noite=vai(V.noite,M.noite,.01);V.mx=M.mx;V.my=V.my?vai(V.my,M.my,.2):M.my;
    M.t.forEach(function(m,i){var v=V.t[i]||(V.t[i]={x:m.x,z:m.z,w:m.w,p:m.p,h:0});["x","z","w","p","h"].forEach(function(n){v[n]=vai(v[n],m[n],.01)})});
    Object.keys(TAM).forEach(function(a){var m=M.ar[a],v=V.ar[a]||(V.ar[a]={x:0,z:0,s:0});if(m){if(v.s<.02){v.x=m[0];v.z=m[1]}v.x=vai(v.x,m[0],.01);v.z=vai(v.z,m[1],.01)}v.s=vai(v.s,m?1:0,.01)});
    desenha();if(anda)quadro=requestAnimationFrame(passo);else antes=0;
  }

  /* ---- desenho ---- */
  var sn,cs,S;
  function P(x,y,z){return[V.mx+S*(x*cs-z*sn),V.my+S*((x*sn+z*cs)*sp-y*cp)]}
  function mistura(a,b,k){return"rgb("+a.map(function(v,i){return Math.round(v+(b[i]-v)*k)}).join()+")"}
  /* cada cor: [de dia, de noite] */
  var COR={ceu:[[214,226,236],[16,58,92]],ceu2:[[241,245,248],[5,38,64]],chao:[[201,214,205],[13,52,82]],borda:[[150,170,160],[58,98,130]],
    claro:[[255,255,255],[52,108,147]],escuro:[[183,197,210],[17,62,95]],teto:[[233,238,242],[70,126,164]],vclaro:[[126,168,196],[44,104,145]],vescuro:[[78,122,153],[14,58,91]],
    apag:[[112,146,172],[9,41,66]],acesa:[[158,188,208],[236,199,128]],agua:[[74,158,194],[63,148,186]],deck:[[228,214,188],[121,116,101]],quadra:[[176,112,84],[126,86,76]],linha:[[255,255,255],[226,234,240]],ouro:[[186,142,62],[201,164,92]],folha:[[104,146,112],[38,98,98]],sombra:[[2,37,65],[0,14,26]]};
  function cor(n){return mistura(COR[n][0],COR[n][1],V.noite)}
  function entre(a,b,k){var x=COR[a],y=COR[b],n=V.noite;return mistura(x[0].map(function(v,i){return v+(x[1][i]-v)*n}),y[0].map(function(v,i){return v+(y[1][i]-v)*n}),k)}
  function poli(pts,c,tr,l){g.beginPath();pts.forEach(function(p,i){i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])});g.closePath();if(c){g.fillStyle=c;g.fill()}if(tr){g.strokeStyle=tr;g.lineWidth=l||1;g.stroke()}}
  function piso(x,z,w,p,y){return[P(x-w/2,y||0,z-p/2),P(x+w/2,y||0,z-p/2),P(x+w/2,y||0,z+p/2),P(x-w/2,y||0,z+p/2)]}
  /* uma parede: o desenho de dentro usa metros (u para o lado, v de cima para baixo) */
  function parede(x1,z1,x2,z2,y0,y1,lum,faz){
    var a=P(x1,y1,z1),b=P(x2,y1,z2),L=Math.hypot(x2-x1,z2-z1),H=y1-y0;if(H<=0)return;
    g.save();g.transform((b[0]-a[0])/L,(b[1]-a[1])/L,0,S*cp,a[0],a[1]);faz(L,H,lum);g.restore();
  }
  function caixa(x,z,w,p,y0,y1,faz,teto){
    var X=x+(sn>0?w/2:-w/2),Z=z+(cs>0?p/2:-p/2);
    parede(x-w/2,Z,x+w/2,Z,y0,y1,cs>0?.95:.25,function(L,H,l){faz(L,H,l,0)});
    parede(X,z-p/2,X,z+p/2,y0,y1,sn>0?.2:.62,function(L,H,l){faz(L,H,l,1)});
    poli(piso(x,z,w,p,y1),teto||cor("teto"));
  }
  function liso(L,H,l){g.fillStyle=entre("escuro","claro",l);g.fillRect(0,0,L,H)}
  function sorte(a,b,c,d){var n=(a*73856093^b*19349663^c*83492791^d*2654435)>>>0;n=(n^n>>>13)*1274126177>>>0;return(n>>>8)%1000/1000}
  function janelas(L,H,i,lado,loja,base){
    var vidro=loja,n=Math.max(2,Math.round(L/(vidro?.95:1.25))),pas=L/n,fl=Math.floor(H/AND+.02),on=new Path2D(),off=new Path2D(),c,r,y;
    for(r=0;r<fl;r++){y=H-(r+1)*AND;for(c=0;c<n;c++){
      var a=sorte(i+1,r+base,c,lado)<(vidro?.3:.4);
      (a?on:off).rect(c*pas+(vidro?.06:pas*.22),y+(vidro?.14:.24),vidro?pas-.12:pas*.56,vidro?AND-.24:AND*.52)}}
    g.fillStyle=cor("apag");g.fill(off);g.fillStyle=cor("acesa");g.fill(on);
    if(!vidro&&lado===0){g.fillStyle=cor("teto");for(r=0;r<fl;r++){y=H-(r+1)*AND;g.fillRect(L*.06,y+AND*.78,L*.38,.15);g.fillRect(L*.56,y+AND*.78,L*.38,.15)}}
  }
  function torre(i){
    var v=V.t[i],h=v.h*AND,tipo=M.d.tipo,com=tipo==="Comercial",misto=tipo==="Misto";if(h<.08)return;
    var loja=misto?Math.min(h,2*AND+.15):0,folga=.9;
    if(loja)caixa(v.x,v.z,v.w+folga*2,v.p+folga*2,0,loja,function(L,H,l,lado){g.fillStyle=entre("vescuro","vclaro",l);g.fillRect(0,0,L,H);janelas(L,H,i,lado,true,40);g.fillStyle=cor("ouro");g.fillRect(0,0,L,.16)});
    if(h>loja){
      caixa(v.x,v.z,v.w,v.p,loja,h+.35,function(L,H,l,lado){g.fillStyle=com?entre("vescuro","vclaro",l):entre("escuro","claro",l);g.fillRect(0,0,L,H);janelas(L,H-.35,i,lado,com,loja?2:0)
        ;},cor("teto"));
      if(v.h>1.5){caixa(v.x-v.w*.16,v.z,v.w*.34,v.p*.42,h+.35,h+1.25,liso);if(com){var a=P(v.x+v.w*.28,h+.35,v.z),b=P(v.x+v.w*.28,h+2.5,v.z);g.strokeStyle=cor("teto");g.lineWidth=Math.max(1,S*.09);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}}
      if(loja<.1){var fz=cs>0?1:-1,zz=v.z+fz*v.p/2;parede(v.x-.9,zz,v.x+.9,zz,0,Math.min(h,.85),1,function(L,H){g.fillStyle=cor("ouro");g.fillRect(0,0,L,H)})}
    }
    if(i===sobre||i===sel&&document.activeElement===puxa){var cx=casco(i,1);poli(cx,null,cor("ouro"),2)}
  }
  function casco(i,so){var v=V.t[i],fo=!so&&M.d.tipo==="Misto"?.9:0,h=v.h*AND+.35,pts=[];piso(v.x,v.z,v.w+fo*2,v.p+fo*2,0).concat(piso(v.x,v.z,v.w,v.p,h)).forEach(function(p){pts.push(p)});
    pts.sort(function(a,b){return a[0]-b[0]||a[1]-b[1]});function meia(l){var r=[];l.forEach(function(p){while(r.length>1){var a=r[r.length-2],b=r[r.length-1];if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>0)break;r.pop()}r.push(p)});r.pop();return r}
    return meia(pts).concat(meia(pts.slice().reverse()))}
  function dentro(p,l){var d=false;for(var i=0,j=l.length-1;i<l.length;j=i++)if((l[i][1]>p[1])!==(l[j][1]>p[1])&&p[0]<(l[j][0]-l[i][0])*(p[1]-l[i][1])/(l[j][1]-l[i][1])+l[i][0])d=!d;return d}
  function arvore(x,z,s){var a=P(x,0,z),b=P(x,1.5*s,z);g.strokeStyle=cor("borda");g.lineWidth=Math.max(1,S*.14);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke();g.fillStyle=cor("folha");g.beginPath();g.arc(b[0],b[1],S*.85*s,0,7);g.fill()}
  /* o que é plano fica no chão; o que tem altura entra na fila de profundidade */
  function chao(n,a){
    var s=a.s,w=TAM[n][0]*s,p=TAM[n][1]*s,x=a.x,z=a.z;if(s<.03)return;
    if(n==="piscina"){poli(piso(x,z,w,p,.02),cor("deck"));poli(piso(x,z,w*.8,p*.62,.02),cor("agua"));g.strokeStyle=cor("linha");g.globalAlpha=.55;g.lineWidth=1;[-.1,.1].forEach(function(k){var u=P(x-w*.36,.02,z+p*k),v=P(x+w*.36,.02,z+p*k);g.beginPath();g.moveTo(u[0],u[1]);g.lineTo(v[0],v[1]);g.stroke()});g.globalAlpha=1}
    if(n==="quadra"){poli(piso(x,z,w,p),cor("quadra"));poli(piso(x,z,w*.88,p*.82),null,cor("linha"),1.3);var u=P(x,0,z-p*.41),v=P(x,0,z+p*.41);g.beginPath();g.moveTo(u[0],u[1]);g.lineTo(v[0],v[1]);g.stroke();g.beginPath();for(var k=0;k<25;k++){var c=P(x+Math.cos(k/12*Math.PI)*p*.17,0,z+Math.sin(k/12*Math.PI)*p*.17);k?g.lineTo(c[0],c[1]):g.moveTo(c[0],c[1])}g.stroke()}
    if(n==="playground")poli(piso(x,z,w,p),cor("deck"));
    if(n==="vagas"){poli(piso(x,z,w,p),cor("borda"));g.strokeStyle=cor("linha");g.lineWidth=1.2;for(k=0;k<5;k++){u=P(x-w/2+w*k/4,0,z-p/2);v=P(x-w/2+w*k/4,0,z+p/2);g.beginPath();g.moveTo(u[0],u[1]);g.lineTo(v[0],v[1]);g.stroke()}}
  }
  function volume(n,a,fila){
    var s=a.s,x=a.x,z=a.z,w=TAM[n][0],p=TAM[n][1];if(s<.03)return;
    function poe(px,pz,fn){fila.push({d:px*sn+pz*cs,f:fn})}
    if(n==="salão de festas")poe(x,z,function(){caixa(x,z,w*s,p*s,0,1.7*s,function(L,H,l,lado){liso(L,H,l);g.fillStyle=cor("acesa");var k=lado?3:4;for(var c=0;c<k;c++)g.fillRect(L*(c+.15)/k,H*.3,L*.7/k,H*.7)});caixa(x,z,(w+.9)*s,(p+.9)*s,1.7*s,2*s,liso)});
    if(n==="vagas")[[0,"claro"],[1,"ouro"],[3,"escuro"]].forEach(function(c){var px=x+w*s*((c[0]+.5)/4-.5);poe(px,z,function(){var pinta=function(L,H){g.fillStyle=cor(c[1]);g.fillRect(0,0,L,H)};caixa(px,z,1.3*s,3*s,.12,.72*s,pinta,cor(c[1]));caixa(px,z,1.1*s,1.5*s,.72*s,1.15*s,function(L,H){g.fillStyle=cor("apag");g.fillRect(0,0,L,H)},cor(c[1]))})});
    if(n==="playground"){poe(x-1.5*s,z,function(){caixa(x-1.5*s,z,1.3*s,1.3*s,0,1.5*s,function(L,H){g.fillStyle=cor("ouro");g.fillRect(0,0,L,H)},cor("claro"));var q0=[P(x-.85*s,1.5*s,z-.45*s),P(x-.85*s,1.5*s,z+.45*s),P(x+1.3*s,0,z+.45*s),P(x+1.3*s,0,z-.45*s)];poli(q0,cor("agua"))});
      poe(x+2*s,z,function(){g.strokeStyle=cor("claro");g.lineWidth=Math.max(1.2,S*.1);[[-1,0],[1,0]].forEach(function(k){var a0=P(x+2*s,0,z+k[0]*1.3*s),b0=P(x+2*s,1.7*s,z+k[0]*1.3*s);g.beginPath();g.moveTo(a0[0],a0[1]);g.lineTo(b0[0],b0[1]);g.stroke()});var a1=P(x+2*s,1.7*s,z-1.3*s),b1=P(x+2*s,1.7*s,z+1.3*s);g.beginPath();g.moveTo(a1[0],a1[1]);g.lineTo(b1[0],b1[1]);[-.5,.5].forEach(function(k){var t=P(x+2*s,1.7*s,z+k*s),e=P(x+2*s,.5*s,z+k*s);g.moveTo(t[0],t[1]);g.lineTo(e[0],e[1])});g.stroke()})}
  }
  function desenha(){
    sn=Math.sin(V.giro);cs=Math.cos(V.giro);S=V.esc;
    g.setTransform(dpr,0,0,dpr,0,0);
    var ceu=g.createLinearGradient(0,0,0,alt);ceu.addColorStop(0,cor("ceu2"));ceu.addColorStop(1,cor("ceu"));g.fillStyle=ceu;g.fillRect(0,0,larg,alt);
    var W=V.W,D=V.D,i,k;
    /* terreno com espessura e a malha de planta */
    caixa(0,0,W+1.4,D+1.4,-.9,-.02,function(L,H,l){g.fillStyle=entre("borda","chao",l*.6);g.fillRect(0,0,L,H)},cor("borda"));poli(piso(0,0,W,D),cor("chao"));
    g.strokeStyle=cor("borda");g.globalAlpha=.35;g.lineWidth=1;g.beginPath();
    for(k=Math.ceil(-W/2/2.5)*2.5;k<W/2;k+=2.5){var a=P(k,0,-D/2),b=P(k,0,D/2);g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1])}
    for(k=Math.ceil(-D/2/2.5)*2.5;k<D/2;k+=2.5){a=P(-W/2,0,k);b=P(W/2,0,k);g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1])}g.stroke();
    /* sombras, presas ao terreno */
    g.save();g.beginPath();piso(0,0,W,D).forEach(function(p,i){i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])});g.closePath();g.clip();g.globalAlpha=.24;
    V.t.forEach(function(v){var h=v.h*AND*.42;if(h<.1)return;var w=v.w/2,p=v.p/2;poli([[-w,-p],[w,-p],[w+h,-p+h*.45],[w+h,p+h*.45],[-w+h,p+h*.45],[-w,p]].map(function(c){return P(v.x+c[0],0,v.z+c[1])}),cor("sombra"))});g.restore();
    g.globalAlpha=1;
    Object.keys(TAM).forEach(function(n){if(V.ar[n])chao(n,V.ar[n])});
    var fila=[];V.t.forEach(function(v,i){fila.push({d:v.x*sn+v.z*cs,f:function(){torre(i)}})});
    Object.keys(TAM).forEach(function(n){if(V.ar[n])volume(n,V.ar[n],fila)});
    [[-1,-1,1],[1,-1,.85],[1,1,1.1],[-1,1,.9],[-1,0,.8],[1,0,1]].forEach(function(c){var x=c[0]*(W/2-.9),z=c[1]*(D/2-.9);fila.push({d:x*sn+z*cs,f:function(){arvore(x,z,c[2])}})});
    fila.sort(function(a,b){return a.d-b.d}).forEach(function(o){o.f()});
    /* alça da torre escolhida */
    var v=V.t[sel];if(v&&v.h>.5){var p=P(v.x,v.h*AND+(v.h>1.5?1.25:.35),v.z),lw=puxa.offsetWidth/2;puxa.style.transform="translate("+Math.max(6,Math.min(larg-lw*2-6,p[0]-lw))+"px,"+Math.max(4,p[1]-52)+"px)"}
  }

  /* ---- controles ---- */
  var visto=96,anim=0;
  function conta(n){cancelAnimationFrame(anim);if(calmo||!pronto){total.textContent=(visto=n).toLocaleString("pt-BR");return}var de=visto,t0=performance.now();(function r(t){var k=Math.max(0,Math.min(1,(t-t0)/420));visto=Math.round(de+(n-de)*(1-Math.pow(1-k,3)));total.textContent=visto.toLocaleString("pt-BR");if(k<1)anim=requestAnimationFrame(r)})(t0)}
  function resumo(){var d=dados(),l=andares.slice(0,d.t),a=Math.min.apply(0,l),b=Math.max.apply(0,l);return{d:d,min:a,max:b,n:l.reduce(function(s,x){return s+x},0)*d.u,alt:a===b?pl(a,"andar","andares"):a+" a "+b+" andares"}}
  function muda(){
    var r=resumo(),d=r.d;if(sel>=d.t)sel=d.t-1;
    [["torres",d.t],["andares",r.min===r.max?r.min:r.min+" a "+r.max],["porandar",d.u]].forEach(function(n){var c=E[n[0]];c.style.setProperty("--v",(c.value-c.min)/(c.max-c.min)*100+"%");f.querySelector('output[for="'+c.id+'"]').textContent=n[1]});
    frase.textContent=(r.n===1?"unidade":"unidades")+" em "+pl(d.t,"torre","torres");conta(r.n);
    var nome=d.t>1?"Torre "+LETRA[sel]:"Torre";puxa.querySelector("span").textContent=nome+": "+pl(andares[sel],"andar","andares");puxa.setAttribute("aria-label",nome+", andares");puxa.setAttribute("aria-valuenow",andares[sel]);puxa.setAttribute("aria-valuetext",pl(andares[sel],"andar","andares"));
    if(larg){planta();if(pronto)pede()}
  }
  function altura(i,n){n=Math.max(1,Math.min(30,Math.round(n)));if(andares[i]===n)return;andares[i]=n;E.andares.value=Math.max.apply(0,andares.slice(0,+E.torres.value));muda()}
  function usou(){cena.classList.add("usou")}
  f.addEventListener("input",function(e){if(e.target.name==="andares")for(var i=0;i<6;i++)andares[i]=+E.andares.value;muda()});
  luz.addEventListener("click",function(){noite=noite?0:1;cena.classList.toggle("dia",!noite);luz.textContent=noite?"Ver de dia":"Ver de noite";muda()});

  /* girar, tocar e puxar */
  var pegou="",x0=0,y0=0,g0=0,andou=false,a0=0;
  function onde(e){var r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]}
  function qual(p){var l=V.t.map(function(v,i){return{i:i,d:v.x*sn+v.z*cs}}).filter(function(o){return V.t[o.i].h>.5&&o.i<+E.torres.value}).sort(function(a,b){return b.d-a.d});for(var k=0;k<l.length;k++)if(dentro(p,casco(l[k].i)))return l[k].i;return-1}
  cv.addEventListener("pointerdown",function(e){if(e.button)return;pegou="espera";andou=false;x0=e.clientX;y0=e.clientY;g0=V.giro;var i=qual(onde(e));if(e.pointerType==="mouse"&&i>=0){a0=andares[i];sobre=i}else sobre=e.pointerType==="mouse"?-1:sobre;cv.setPointerCapture(e.pointerId)});
  cv.addEventListener("pointermove",function(e){
    var dx=e.clientX-x0,dy=e.clientY-y0;
    if(!pegou){var i=qual(onde(e));if(i!==sobre){sobre=i;cv.classList.toggle("sobre",i>=0);pede()}return}
    if(pegou==="espera"){if(Math.hypot(dx,dy)<5)return;andou=true;usou();cv.classList.add("pega");if(e.pointerType==="mouse"&&sobre>=0&&Math.abs(dy)>Math.abs(dx)){pegou="puxa";sel=sobre}else pegou="gira"}
    if(pegou==="gira"){giroAlvo=M.giro=g0-dx*.009;pede()}else altura(sel,a0-dy/(S*AND*cp));
  });
  function solta(e){if(pegou&&!andou&&e.type==="pointerup"){var i=qual(onde(e));if(i>=0){sel=i;usou();muda()}}pegou="";cv.classList.remove("pega");if(e.pointerType!=="mouse")sobre=-1;pede()}
  cv.addEventListener("pointerup",solta);cv.addEventListener("pointercancel",solta);
  cv.addEventListener("pointerleave",function(){if(!pegou&&sobre>=0){sobre=-1;pede()}});
  var py=0,pa=0,pv=0,ativo=false;
  puxa.addEventListener("pointerdown",function(e){ativo=true;py=e.clientY;pa=andares[sel];pv=S*AND*cp;puxa.setPointerCapture(e.pointerId);usou()});
  puxa.addEventListener("pointermove",function(e){if(ativo)altura(sel,pa-(e.clientY-py)/pv)});
  ["pointerup","pointercancel"].forEach(function(n){puxa.addEventListener(n,function(){ativo=false})});
  puxa.addEventListener("keydown",function(e){var k={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:5,PageDown:-5}[e.key];if(k){e.preventDefault();altura(sel,andares[sel]+k)}});
  puxa.addEventListener("focus",pede);puxa.addEventListener("blur",pede);

  f.addEventListener("submit",function(e){
    e.preventDefault();var r=resumo(),d=r.d,lc=document.getElementById("lc"),l=d.areas;if(!lc)return;
    var txt=d.tipo+", "+pl(d.t,"torre","torres")+(r.min===r.max?", ":" de ")+r.alt+", "+pl(r.n,"unidade","unidades")+(l.length?", com "+(l.length>1?l.slice(0,-1).join(", ")+" e ":"")+l[l.length-1]:"");
    var antes=lc.value.replace(/\s*\((Residencial|Comercial|Misto), [^)]*\)\s*$/,"").trim();
    lc.value=antes+(antes?" ":"")+"("+txt+")";lc.classList.remove("recebeu");void lc.offsetWidth;lc.classList.add("recebeu");
    var ln=document.getElementById("ln"),alvo=!antes?lc:ln&&!ln.value?ln:document.getElementById("lt");
    document.getElementById("lead").scrollIntoView({behavior:calmo?"auto":"smooth",block:"center"});alvo.focus({preventScroll:true});if(alvo===lc)lc.setSelectionRange(0,0);
    q(".mcok").textContent="Pronto: os dados foram para o campo Condomínio do pedido. Falta só o nome do prédio e o seu contato.";
  });

  /* ---- começo: a maquete se monta quando aparece na tela ---- */
  function mede(){var w=cena.clientWidth,h=cena.clientHeight;if(!w||!h||w===larg&&h===alt)return;larg=w;alt=h;dpr=Math.min(2,window.devicePixelRatio||1);cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);planta();V.esc=M.esc;V.my=M.my;V.mx=M.mx;if(pronto)pede();else{V.W=M.W;V.D=M.D;desenha()}}
  andares[1]=9;muda();mede();
  if(window.ResizeObserver)new ResizeObserver(mede).observe(cena);else addEventListener("resize",mede);
  function monta(){pronto=true;puxa.hidden=false;muda();pede()}
  if(calmo||!window.IntersectionObserver)monta();else{var o=new IntersectionObserver(function(e){if(e.some(function(x){return x.isIntersecting})){o.disconnect();monta()}},{threshold:.35});o.observe(cena)}
})();
