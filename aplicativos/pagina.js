'use strict';
/* Android baixa o arquivo do aplicativo. iPhone coloca o ícone pela página (a Apple só aceita arquivo pela App Store). */
(()=>{const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1),and=/Android/.test(navigator.userAgent);
const bt=a=>`<a class="bt" href="baixar/mm-${a.k}.apk" download>${and?'Baixar o aplicativo':'Baixar para Android'}</a>`,web=(a,t,c)=>`<a class="${c}" href="../${a.u}">${t}</a>`;
document.getElementById('lista').innerHTML=MM_APPS.map(a=>`<article id="${a.k}"><img src="icones/${a.k}-192.png" width="84" height="84" alt=""><div><h2>${a.n}</h2><p class="q">${a.q}</p><p>${a.p}</p><p class="at">${a.a}</p><div class="bs">${ios?web(a,'Instalar no iPhone','bt'):bt(a)+web(a,and?'Usar sem baixar':'Instalar no iPhone','b2')}</div></div></article>`).join('');
if(ios)document.getElementById('passos').hidden=true;
const e=document.getElementById(location.hash.slice(1));if(e&&e.tagName==='ARTICLE')e.scrollIntoView()})();
