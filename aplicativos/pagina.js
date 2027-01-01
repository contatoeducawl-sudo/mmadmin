'use strict';
document.getElementById('lista').innerHTML=MM_APPS.map(a=>`<article id="${a.k}"><img src="icones/${a.k}-192.png" width="84" height="84" alt=""><div><h2>${a.n}</h2><p class="q">${a.q}</p><p>${a.p}</p><p class="at">${a.a}</p><a class="bt" href="../${a.u}">Baixar</a></div></article>`).join('');
