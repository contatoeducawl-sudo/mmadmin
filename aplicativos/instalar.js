'use strict';
/* Permite colocar o painel e a área do condomínio como aplicativo na tela do celular.
   O convite só aparece para quem abre pelo endereço de instalação (?instalar=1), vindo da página Aplicativos. */
(()=>{
 const eu=document.currentScript,app=eu.dataset.app,raiz=eu.src.replace(/instalar\.js.*$/,''),nome=app==='administrador'?'Gestão MM':'Condomínio MM';
 const quer=/[?&]instalar=1\b/.test(location.search),site=app==='administrador'&&!quer&&!location.hash.startsWith('#painel');
 if(site)return; // quem só visita o site público não recebe convite de aplicativo
 const add=(t,a)=>{const e=document.createElement(t);Object.assign(e,a);document.head.appendChild(e)};
 add('link',{rel:'manifest',href:`${raiz}${app}.webmanifest`});document.querySelectorAll('link[rel="apple-touch-icon"]').forEach(x=>x.remove());add('link',{rel:'apple-touch-icon',href:`${raiz}icones/${app}-180.png`});
 add('meta',{name:'apple-mobile-web-app-capable',content:'yes'});add('meta',{name:'apple-mobile-web-app-title',content:nome});
 const dentro=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;if(!quer||dentro)return;
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
 let convite=null,feito=false;const d=document.createElement('div');d.setAttribute('role','dialog');d.setAttribute('aria-label','Instalar o aplicativo');
 d.style.cssText='position:fixed;inset:0;z-index:9999;background:#022541;color:#fff;overflow:auto;padding:28px 20px;font:17px/1.55 Inter,system-ui,sans-serif';
 const passos=l=>'<ol style="padding-left:1.3em;margin:0 0 18px">'+l.map(x=>`<li style="margin:0 0 12px">${x}</li>`).join('')+'</ol>';
 const b='min-height:50px;border-radius:8px;font:600 17px Inter,system-ui,sans-serif;padding:0 20px;width:100%;cursor:pointer;';
 function tela(){d.innerHTML=`<div style="max-width:460px;margin:0 auto"><img src="${raiz}icones/${app}-192.png" width="96" height="96" alt="" style="border-radius:20px;border:1px solid #35516b;display:block;margin:0 0 18px"><h2 style="color:#fff;font-size:28px;line-height:1.15;margin:0 0 12px">${feito?'Aplicativo instalado':'Coloque o aplicativo na tela'}</h2>${
  feito?`<p>Procure o ícone <b>${nome}</b> e entre com o mesmo e-mail e senha que você já usa.</p>`:
  (convite?`<button type="button" data-i style="${b}background:#c9a45c;color:#022541;border:0;margin:0 0 18px">Instalar o aplicativo</button>`:
   ios?passos(['Toque no botão <b>Compartilhar</b> do navegador. Se ele não aparecer, toque antes nos três pontinhos.','Escolha <b>Adicionar à Tela de Início</b>.','Toque em <b>Adicionar</b>.']):
   passos(['Abra o menu de <b>três pontinhos</b> do navegador.','Escolha <b>Adicionar à tela inicial</b> ou <b>Instalar aplicativo</b>.','Confirme em <b>Instalar</b> ou <b>Adicionar</b>.']))+`<p>Depois, abra o ícone <b>${nome}</b> e entre com o mesmo e-mail e senha que você já usa. É só na primeira vez.</p>`}<button type="button" data-f style="${b}background:transparent;color:#fff;border:1px solid #7f95aa">${feito?'Continuar por aqui':'Agora não, abrir por aqui'}</button></div>`}
 d.addEventListener('click',async e=>{e.stopPropagation();if(e.target.closest('[data-f]')){d.remove();const u=new URL(location.href);u.searchParams.delete('instalar');history.replaceState(null,'',u)}
  else if(e.target.closest('[data-i]')&&convite){const c=convite;convite=null;await c.prompt();const r=await c.userChoice.catch(()=>({}));if(r.outcome==='accepted')feito=true;tela()}});
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();convite=e;tela()});addEventListener('appinstalled',()=>{feito=true;tela()});
 tela();document.body.appendChild(d)})();
