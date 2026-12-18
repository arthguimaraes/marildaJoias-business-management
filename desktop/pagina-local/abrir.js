// Confere a conexão antes de abrir o sistema. O endereço vem da casca (window.__LOJA_ENDERECO__).
(function () {
  var destino = window.__LOJA_ENDERECO__;
  var abrindo = document.getElementById('abrindo');
  var semInternet = document.getElementById('sem-internet');
  var botao = document.getElementById('tentar');

  function tentar() {
    abrindo.hidden = false;
    semInternet.hidden = true;
    botao.disabled = true;
    var controle = new AbortController();
    var limite = setTimeout(function () { controle.abort(); }, 8000);
    fetch(destino, { mode: 'no-cors', cache: 'no-store', signal: controle.signal })
      .then(function () { clearTimeout(limite); window.location.replace(destino); })
      .catch(function () {
        clearTimeout(limite);
        abrindo.hidden = true;
        semInternet.hidden = false;
        botao.disabled = false;
        botao.focus();
      });
  }

  botao.addEventListener('click', tentar);
  window.addEventListener('online', function () { if (!semInternet.hidden) tentar(); });
  tentar();
})();
