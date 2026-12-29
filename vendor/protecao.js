/* Proteções do site da MM Administração (vale para todas as páginas) */
(function(){
  /* 1) Não deixa outro site abrir estas páginas "por dentro" (golpe de clique disfarçado) */
  if (window.top !== window.self) {
    try { window.top.location = window.self.location.href; }
    catch (e) { document.documentElement.style.display = "none"; }
  }
  /* 2) Fotos e logos: sem menu de "salvar imagem" e sem arrastar */
  var foto = function (el) { return el && el.closest && el.closest("img,picture,svg,.ph,.pban,[style*='background-image']"); };
  document.addEventListener("contextmenu", function (e) { if (foto(e.target)) e.preventDefault(); });
  document.addEventListener("dragstart", function (e) { if (foto(e.target)) e.preventDefault(); });
  /* 3) Quem copiar um trecho grande do site leva junto a fonte e o aviso de direitos */
  document.addEventListener("copy", function (e) {
    var t = String(document.getSelection() || "");
    var campo = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (!campo && t.length > 300 && e.clipboardData) {
      e.clipboardData.setData("text/plain", t + "\n\nFonte: " + location.origin + " · © MM Administração. Todos os direitos reservados. Reprodução proibida sem autorização.");
      e.preventDefault();
    }
  });
})();
