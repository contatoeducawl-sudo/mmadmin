'use strict';
/* O caminho principal é o atalho na tela, criado pelo navegador (Android e iPhone). No Android também dá para baixar o arquivo do aplicativo. */
(()=>{const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
document.getElementById('lista').innerHTML=MM_APPS.map(a=>`<article id="${a.k}"><img src="icones/${a.k}-192.png" width="84" height="84" alt=""><div><h2>${a.n}</h2><p class="q">${a.q}</p><p>${a.p}</p><p class="at">${a.a}</p><div class="bs"><a class="bt" href="../${a.u}">Criar atalho no celular</a>${ios?'':`<a class="b2" href="baixar/mm-${a.k}.apk" download>Baixar arquivo (Android)</a>`}</div></div></article>`).join('');
if(ios)document.getElementById('passos').hidden=true;
const e=document.getElementById(location.hash.slice(1));if(e&&e.tagName==='ARTICLE')e.scrollIntoView()})();
