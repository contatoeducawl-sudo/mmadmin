/* Interações do site público: topo que acende, menu que acompanha, Raio-X do condomínio e Monte o seu condomínio.
   Sem biblioteca e sem nada de fora. Se este arquivo não carregar, o resto do site continua igual. */
(function(){
  var calmo=matchMedia("(prefers-reduced-motion:reduce)").matches,mouse=matchMedia("(hover:hover) and (pointer:fine)").matches,
      site=document.getElementById("site"),$=function(s,d){return(d||site).querySelector(s)},$$=function(s,d){return[].slice.call((d||site).querySelectorAll(s))};
  if(!site)return;
  function vez(f){var p=0;return function(e){if(!p)p=requestAnimationFrame(function(){p=0;f(e)})}}
  function aoVer(el,f,parte){if(!window.IntersectionObserver)return f();var o=new IntersectionObserver(function(e){if(e.some(function(x){return x.isIntersecting})){o.disconnect();f()}},{threshold:parte||.35});o.observe(el)}

  /* ---- topo e cartões seguem o mouse ---- */
  var topo=$("header.top");
  if(mouse&&!calmo&&topo){
    var farol=document.createElement("div");farol.className="farol";topo.prepend(farol);
    topo.addEventListener("pointermove",vez(function(e){var r=topo.getBoundingClientRect();farol.style.setProperty("--mx",e.clientX-r.left+"px");farol.style.setProperty("--my",e.clientY-r.top+"px");topo.classList.toggle("aceso",!e.target.closest||!e.target.closest(".nav"))}));
    topo.addEventListener("pointerleave",function(){requestAnimationFrame(function(){topo.classList.remove("aceso")})});
  }
  if(mouse)site.addEventListener("pointermove",vez(function(e){var c=e.target.closest&&e.target.closest("#morador .quick,#sobre .pcard,.ccard");if(!c)return;var r=c.getBoundingClientRect();c.style.setProperty("--mx",e.clientX-r.left+"px");c.style.setProperty("--my",e.clientY-r.top+"px")}));

  /* ---- números do topo ---- */
  if(!calmo)$$(".hfacts b").forEach(function(b){
    var t=b.textContent.trim();if(!/^\d+h?$/.test(t))return;
    var g=document.createElement("span"),lido=document.createElement("span");g.className="giro zero";g.setAttribute("aria-hidden","true");lido.className="so";lido.textContent=t;
    t.split("").forEach(function(c,k){var n=/\d/.test(c)?10+ +c:0,i=document.createElement("i");i.style.setProperty("--n",n);i.style.transitionDelay=k*110+"ms";for(var x=0;x<=n;x++){var u=document.createElement("u");u.textContent=n?x%10:c;i.append(u)}g.append(i)});
    b.replaceChildren(lido,g);aoVer(b,function(){setTimeout(function(){g.classList.remove("zero")},500)},.6);
  });

  /* ---- menu e linha das etapas acompanham a rolagem ---- */
  var nav=$(".nav"),tl=$("ol.tl"),barra=document.createElement("span");barra.className="lido";barra.setAttribute("aria-hidden","true");if(nav)nav.append(barra);
  var links=nav?$$('a[href^="#"]:not(.pill)',nav):[];
  var rola=vez(function(){
    if(site.hidden)return;var h=innerHeight;
    barra.style.setProperty("--lido",Math.min(1,scrollY/Math.max(1,document.documentElement.scrollHeight-h)));
    var atual=null,melhor=-1e9;links.forEach(function(a){var s=document.getElementById(a.hash.slice(1));if(!s||s.hidden)return;var y=s.getBoundingClientRect().top-h*.4;if(y<=0&&y>melhor){melhor=y;atual=a}});
    links.forEach(function(a){a.classList.toggle("aqui",a===atual);if(a===atual)a.setAttribute("aria-current","true");else a.removeAttribute("aria-current")});
    if(tl){var r=tl.getBoundingClientRect(),deitada=innerWidth>860,p=deitada?(h*.86-r.top)/(h*.5):(h*.62-r.top)/r.height;p=calmo?1:Math.max(0,Math.min(1,p));tl.style.setProperty("--p",p);
      $$("li",tl).forEach(function(li,i){li.classList.toggle("feito",p>0&&p>=(deitada?i/4:li.offsetTop/r.height))})}
  });
  addEventListener("scroll",rola,{passive:true});addEventListener("resize",rola);rola();

  /* ---- Raio-X do condomínio ---- */
  var AREAS=[
    {n:"Cobertura",m:[176,48,208,82],p:[384,62],e:0,t:"O que fica no alto do prédio costuma ser esquecido até dar problema.",l:["Limpeza das caixas d’água","Vistoria do para-raios","Calhas e impermeabilização antes da chuva"]},
    {n:"Fachada",m:[158,130,68,368],p:[158,210],e:3,t:"Revestimento, pintura e janelas que protegem quem mora e quem passa na calçada.",l:["Trincas e revestimento observados nas vistorias","Lavagem e pintura programadas","Obras grandes decididas em assembleia"]},
    {n:"Elevadores",m:[262,130,36,430],p:[280,300],e:5,t:"Uso diário, contrato próprio e pouca tolerância para falha.",l:["Empresa de manutenção com contrato acompanhado","Visitas e paradas registradas","Orçamentos comparados antes de trocar peças"]},
    {n:"Contra incêndio",m:[302,130,98,368],p:[402,250],e:7,t:"Equipamentos que precisam funcionar no dia em que alguém precisar.",l:["Extintores e hidrantes dentro do prazo","Luz de emergência e portas corta-fogo","Auto de vistoria dos bombeiros (AVCB) com o vencimento acompanhado"]},
    {n:"Portaria",m:[158,498,242,62],p:[158,530],e:11,t:"O primeiro contato de moradores, visitas e entregas com o condomínio.",l:["Câmeras, interfones e controle de acesso","Regras claras para visitas e entregas","Moradores avisados do que muda"]},
    {n:"Salão e lazer",m:[400,486,118,74],p:[500,486],e:11,t:"Espaço de todos, com regra igual para todos.",l:["Reservas conforme o regulamento","Vistoria com checklist","Limpeza acompanhada"]},
    {n:"Garagem e bombas",m:[60,562,458,62],p:[84,593],e:12,t:"No subsolo ficam portões, bombas e a maior parte das dúvidas sobre vagas.",l:["Portões e motores revisados","Bombas de água e de esgoto testadas","Uso das vagas conforme a convenção"]}];
  var rx=$("#rx");
  if(rx)(function(){
    var s="",y,x,k;
    /* cobertura */
    s+='<path class="l f" d="M200 130V92h66v38M314 130V76h52v54"/><path class="l" d="M200 104h66M290 130V50M282 58l8-10 8 10M322 90h36M322 100h36"/>';
    /* torre: 11 andares e térreo */
    s+='<rect class="l f" x="164" y="130" width="230" height="430"/>';
    for(k=0;k<11;k++){y=130+k*33.5;s+='<path class="l" opacity=".35" d="M164 '+(y+33.5)+'h230"/>';[176,202,228,310,336,362].forEach(function(x,c){s+='<rect class="j'+((k*7+c*5)%11<3?" ac":"")+'" x="'+x+'" y="'+(y+9)+'" width="18" height="17" rx="1.5"/>'})}
    /* elevador */
    s+='<path class="l" d="M264 130v430M296 130v430"/><path class="l" opacity=".4" d="M280 130v430"/>';
    s+='<g class="cab"><rect x="268" y="136" width="24" height="26" rx="2" fill="#c9a45c"/><path d="M280 138v22" stroke="#022541" stroke-width="1.5"/></g>';
    /* portaria, salão, árvore */
    s+='<path class="l" d="M178 560v-42h52v42M204 518v42M314 530h66M314 530v30M380 530v30M330 522h22v8h-22z"/>';
    s+='<path class="l f" d="M394 560v-52h112v52M388 508h124"/><path class="l" d="M410 560v-34h26v34M450 526h42v20h-42zM471 526v20"/>';
    s+='<path class="l" d="M110 560v-44M110 534l-12-10M110 528l11-9"/><circle class="l f" cx="110" cy="496" r="26"/>';
    /* garagem */
    s+='<path class="l f" d="M66 560h446v58H66z"/><path class="l" d="M20 560h520"/>';
    [[128,0],[206,1],[340,2]].forEach(function(c){x=c[0];s+='<path class="l" d="M'+x+' 606v-12l8-3 8-11h24l9 11 9 3v12zM'+(x+20)+' 580v11"/><circle class="l f" cx="'+(x+14)+'" cy="607" r="5"/><circle class="l f" cx="'+(x+44)+'" cy="607" r="5"/>'});
    s+='<path class="l" d="M436 610v-22h18v22M454 596h16v-36M478 610v-14h20v14zM488 596v-10"/>';
    var z="",pin="";AREAS.forEach(function(a,i){z+='<rect class="z" data-z="'+i+'" x="'+a.m[0]+'" y="'+a.m[1]+'" width="'+a.m[2]+'" height="'+a.m[3]+'"/>';pin+='<g class="pino" data-z="'+i+'" transform="translate('+a.p[0]+' '+a.p[1]+')"><circle r="15"/><text y="5.5">'+(i+1)+'</text></g>'});
    rx.innerHTML='<div><svg class="corte" viewBox="0 30 560 600" aria-hidden="true"><defs><linearGradient id="rxf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9a45c" stop-opacity="0"/><stop offset="1" stop-color="#c9a45c" stop-opacity=".55"/></linearGradient></defs><g class="predio">'+s+'</g><rect class="marca" rx="6"/>'+z+pin+'<rect class="feixe" x="20" y="20" width="520" height="54"/></svg></div>'
      +'<div class="rxd"><div class="rxt" role="tablist" aria-label="Partes do prédio">'+AREAS.map(function(a,i){return'<button type="button" role="tab" id="rxb'+i+'" aria-controls="rxp" data-z="'+i+'">'+a.n+'</button>'}).join("")+'</div><div class="rxp" id="rxp" role="tabpanel"></div><a class="rxl" href="#contato">Pedir uma visita de diagnóstico</a></div>';
    var marca=$(".marca",rx),cab=$(".cab",rx),painel=$("#rxp"),abas=$$("[role=tab]",rx),pinos=$$(".pino",rx),atual=-1,espera=0;
    function vai(i){
      if(i===atual)return;atual=i;var a=AREAS[i];
      ["x","y","width","height"].forEach(function(p,k){marca.style[p]=a.m[k]+"px";marca.setAttribute(p,a.m[k])});
      cab.style.transform="translateY("+(a.e>10?394:a.e*33.5)+"px)";
      abas.forEach(function(b,k){b.setAttribute("aria-selected",k===i);b.tabIndex=k===i?0:-1});pinos.forEach(function(p,k){p.classList.toggle("on",k===i)});
      painel.setAttribute("aria-labelledby","rxb"+i);var fila=abas[i].parentNode;fila.scrollTo({left:abas[i].offsetLeft-fila.offsetLeft-(fila.clientWidth-abas[i].offsetWidth)/2,behavior:calmo?"auto":"smooth"});
      painel.innerHTML="<h3>"+a.n+"</h3><p>"+a.t+"</p><ul>"+a.l.map(function(t,k){return'<li style="--i:'+k+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span>'+t+"</span></li>"}).join("")+"</ul>";
    }
    vai(4);
    rx.addEventListener("click",function(e){var b=e.target.closest("[data-z]");if(b){clearTimeout(espera);vai(+b.dataset.z)}});
    if(mouse)rx.addEventListener("pointerover",function(e){clearTimeout(espera);var b=e.target.closest("svg [data-z]");if(b)espera=setTimeout(function(){vai(+b.dataset.z)},140)});
    $(".rxt",rx).addEventListener("keydown",function(e){var d={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!d)return;e.preventDefault();vai((atual+d+AREAS.length)%AREAS.length);abas[atual].focus()});
    /* as janelas acendem por onde o mouse ou o dedo passa */
    var svg=$(".corte",rx),J=$$(".j",rx);
    svg.addEventListener("pointermove",vez(function(e){var m=svg.getScreenCTM();if(!m)return;var px=(e.clientX-m.e)/m.a,py=(e.clientY-m.f)/m.d;J.forEach(function(j){var dx=+j.getAttribute("x")+9-px,dy=+j.getAttribute("y")+8-py;if(dx*dx+dy*dy<1500&&!j.__t){j.classList.add("ac");j.__t=setTimeout(function(){j.classList.remove("ac");j.__t=0},900)}})}));
    if(!calmo&&rx.getBoundingClientRect().top>innerHeight){rx.classList.add("espera");aoVer(svg,function(){rx.classList.add("corre");rx.classList.remove("espera");setTimeout(function(){rx.classList.remove("corre")},2000)},.3)}
  })();

  /* ---- Monte o seu condomínio ---- */
  var mc=$("#mc");
  if(mc)(function(){
    var f=$("form",mc),cena=$(".cena",mc),B=340,A=8.6,t="";
    for(var i=0;i<6;i++)t+='<g class="t" data-t="'+i+'"><rect y="0" height="300" fill="'+(i%2?"#0d3a5d":"#114669")+'" stroke="#9fb3c6" stroke-width="1.2"/><rect class="w" x="4" y="4" height="290" fill="url(#mcj'+(i%2)+')"/></g>';
    function jan(id,l){var s="";for(var r=0;r<5;r++)for(var c=0;c<4;c++)s+='<rect x="'+(c*8+1.5)+'" y="'+(r*A+1.5)+'" width="5" height="5.2" fill="'+(l.indexOf(r*4+c)<0?"#2b5f86":"#e0bd78")+'"/>';return'<pattern id="'+id+'" width="32" height="'+5*A+'" patternUnits="userSpaceOnUse">'+s+"</pattern>"}
    cena.insertAdjacentHTML("beforeend",'<svg viewBox="0 0 560 400" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><defs>'+jan("mcj0",[1,6,11,12,19])+jan("mcj1",[2,5,8,15,17])+'<clipPath id="mcc"><path d="M-400 0h1400v'+B+'h-1400z"/></clipPath></defs><g class="zoom"><g clip-path="url(#mcc)">'+t+'</g></g><path d="M-400 '+B+'h1400v80h-1400z" fill="#022541"/><path d="M-400 '+B+'h1400" stroke="#9fb3c6" stroke-width="1.5"/></svg>');
    var T=$$(".t",cena),zoom=$(".zoom",cena),total=$(".tot b",mc),nome=$(".tot span",mc),visto=0,anim=0;
    function dados(){return{tipo:f.elements.tipo.value,t:+f.elements.torres.value,a:+f.elements.andares.value,u:+f.elements.porandar.value}}
    function pl(n,s,p){return n+" "+(n===1?s:p)}
    function conta(n){cancelAnimationFrame(anim);if(calmo){total.textContent=visto=n;return}var de=visto,t0=performance.now();(function q(t){var k=Math.max(0,Math.min(1,(t-t0)/450));visto=Math.round(de+(n-de)*(1-Math.pow(1-k,3)));total.textContent=visto.toLocaleString("pt-BR");if(k<1)anim=requestAnimationFrame(q)})(t0)}
    function desenha(){
      var d=dados(),w=d.u*8+8,g=14,larg=d.t*w+(d.t-1)*g,alto=d.a*A+5,z=Math.min(520/larg,(90+d.a*4.5)/alto,2.2);
      zoom.style.transform="translate("+280*(1-z)+"px,"+B*(1-z)+"px) scale("+z+")";
      T.forEach(function(el,i){var k=Math.min(i,d.t-1);el.style.transform="translate("+(280-larg/2+k*(w+g))+"px,"+(i<d.t?B-alto:B+4)+"px)";el.children[0].style.width=w+"px";el.children[1].style.width=w-8+"px"});
      ["torres","andares","porandar"].forEach(function(n){var c=f.elements[n];c.style.setProperty("--v",(c.value-c.min)/(c.max-c.min)*100+"%");$('output[for="'+c.id+'"]',f).textContent=c.value});
      var n=d.t*d.a*d.u;nome.textContent=n===1?"unidade":"unidades";conta(n);
    }
    f.addEventListener("input",desenha);
    f.addEventListener("submit",function(e){
      e.preventDefault();var d=dados(),lc=document.getElementById("lc"),txt=d.tipo+", "+pl(d.t,"torre","torres")+", "+pl(d.a,"andar","andares")+", "+pl(d.t*d.a*d.u,"unidade","unidades");
      if(!lc)return;var antes=lc.value.replace(/\s*\((Residencial|Comercial|Misto), [^)]*\)\s*$/,"").trim();
      lc.value=antes+(antes?" ":"")+"("+txt+")";lc.classList.remove("recebeu");void lc.offsetWidth;lc.classList.add("recebeu");
      var ln=document.getElementById("ln"),alvo=!antes?lc:ln&&!ln.value?ln:document.getElementById("lt");
      document.getElementById("lead").scrollIntoView({behavior:calmo?"auto":"smooth",block:"center"});alvo.focus({preventScroll:true});if(alvo===lc)lc.setSelectionRange(0,0);
      $(".mcok",mc).textContent="Pronto: os dados foram para o campo Condomínio do pedido. Falta só o nome do prédio e o seu contato.";
    });
    if(calmo)desenha();else{var v=f.elements.andares.value;f.elements.andares.value=1;desenha();f.elements.andares.value=v;aoVer(cena,desenha,.35)}
  })();
})();
