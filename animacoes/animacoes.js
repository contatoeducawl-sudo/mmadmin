/* Liga as animações do SVGator ao site: tocam quando aparecem na tela e de novo ao passar o mouse ou tocar.
   Os arquivos são SVG com CSS, guardados aqui: não dependem do SVGator nem de outro site. */
(function(){
  var calmo=matchMedia("(prefers-reduced-motion:reduce)"),base=(document.currentScript.src||"animacoes/").replace(/[^/]*$/,""),guarda={};
  function texto(nome){return guarda[nome]||(guarda[nome]=fetch(base+nome+".svg?v=2").then(function(r){if(!r.ok)throw 0;return r.text()}))}
  function monta(el){
    return texto(el.dataset.ani).then(function(t){
      var svg=new DOMParser().parseFromString(t,"image/svg+xml").documentElement;
      if(svg.nodeName!=="svg")throw 0;
      svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
      el.replaceChildren(document.importNode(svg,true));
      var A=el.getAnimations({subtree:true}).filter(function(a){return a.animationName}),fim=A.length?A[0].effect.getComputedTiming().duration:0,parar=0;
      var p=el.__ani={fim:fim,
        vai:function(ms){clearTimeout(parar);A.forEach(function(a){a.pause();a.currentTime=Math.min(ms,fim)})},
        toca:function(de,ate){if(calmo.matches)return p.vai(fim);p.vai(de||0);A.forEach(function(a){a.play()});if(ate&&ate<fim)parar=setTimeout(function(){p.vai(ate)},ate-(de||0))},
        tocando:function(){return A.some(function(a){return a.playState==="running"})}};
      p.vai(calmo.matches?fim:0);return p;
    });
  }
  function aoVer(el,f,parte){var o=new IntersectionObserver(function(e){if(e.some(function(x){return x.isIntersecting})){o.disconnect();f()}},{threshold:parte});o.observe(el)}
  document.querySelectorAll("[data-ani]").forEach(function(el){
    var dono=el.closest("li,.quick,.difs>div")||el,conversa=el.dataset.ani==="conversa";
    monta(el).then(function(p){
      var i=[].indexOf.call(dono.parentNode.children,dono),espera=dono===el||innerWidth<861?0:i*(el.closest(".tl")?450:140);
      aoVer(el,function(){setTimeout(function(){conversa?roteiro(el,p):p.toca()},espera)},.45);
      if(!conversa)["mouseenter","focusin","click"].forEach(function(ev){dono.addEventListener(ev,function(){if(!p.tocando())p.toca()})});
    }).catch(function(){el.hidden=true});
  });
  /* Conversa: cada um dos quatro textos acende no seu momento; passar o mouse ou tocar mostra só aquele momento */
  function roteiro(el,p){
    var S=[].slice.call(document.querySelectorAll("#atendimento .steps>div")),T=[0,1500,3000,4500,6000],t=[];
    function acende(k){S.forEach(function(s,i){s.classList.toggle("on",i===k)})}
    function limpa(){t.forEach(clearTimeout);t=[]}
    p.toca();
    if(!calmo.matches){S.forEach(function(s,i){t.push(setTimeout(function(){acende(i)},T[i]))});t.push(setTimeout(function(){acende(-1)},T[4]+600))}
    S.forEach(function(s,i){["mouseenter","click"].forEach(function(ev){s.addEventListener(ev,function(){if(s.classList.contains("on")&&ev==="click")return;limpa();acende(i);p.toca(T[i],T[i+1])})});
      s.addEventListener("mouseleave",function(){limpa();acende(-1);p.vai(p.fim)})});
  }
  /* Entrada suave das seções */
  if(!calmo.matches&&window.IntersectionObserver){
    var ver=new IntersectionObserver(function(e){e.forEach(function(x){if(!x.isIntersecting&&x.boundingClientRect.top>0)return;ver.unobserve(x.target);x.target.classList.add("visto");
      setTimeout(function(){x.target.classList.remove("surge","visto","foto");x.target.style.removeProperty("--d")},1700)})},{rootMargin:"0px 0px -8% 0px"});
    [].forEach.call(document.querySelectorAll("#site section.s h2,#site .band h2,.difs>div,.tl>li,#atendimento .steps>div,#morador .quick,#site .split>img,#site .split>div"),function(el){
      if(el.closest("[hidden]:not(#site)")||el.getBoundingClientRect().top<innerHeight)return;
      el.classList.add("surge");if(el.tagName==="IMG")el.classList.add("foto");
      if(!/^(H2|IMG)$/.test(el.tagName)&&innerWidth>860)el.style.setProperty("--d",Math.min([].indexOf.call(el.parentNode.children,el),4)*110+"ms");
      ver.observe(el);
    });
  }
  /* Formulário de proposta: visto animado junto do aviso */
  window.aniEnviado=function(aviso){var s=document.createElement("span");s.className="ani";s.dataset.ani="enviado";aviso.prepend(s);monta(s).then(function(p){p.toca()}).catch(function(){s.remove()})};
})();
