#!/bin/bash
# Só ANTES de o portal entrar no ar. Roda uma vez no servidor, pela tarefa agendada: esvazia o banco novo, testa a API com dados
# inventados, esvazia de novo e traz outra vez a cópia dos dados do banco anterior (migrar.php).
# Uso: testar.sh <endereço da api/> <número da rodada>     Cada número roda uma vez só.
aqui="$(cd "$(dirname "$0")" && pwd)"; cd "$aqui/../../mm-privado" || exit 1
[ -e no-ar ] && { echo "portal no ar: teste recusado"; exit 1; }
mkdir "teste-feito-${2:-1}" 2>/dev/null || { cat teste-saida.txt; exit 0; }
zera() { /usr/bin/php -r 'require "../public_html/api/nucleo.php"; bd()->exec("SET FOREIGN_KEY_CHECKS=0"); foreach(linhas("SHOW TABLES") as $t) bd()->exec("DROP TABLE `".reset($t)."`");'
  rm -rf arquivos/financeiro arquivos/limpeza; /usr/bin/php "$aqui/instalar.php" | tail -1; }
{ zera
/usr/bin/php -r 'require "../public_html/api/nucleo.php"; $s=bin2hex(random_bytes(12)); file_put_contents("senhateste",$s); $u="11111111-1111-4111-8111-111111111111"; q("INSERT INTO usuarios (id,email,senha_hash) VALUES (?,?,?)",[$u,"adm@x.test",password_hash($s,PASSWORD_BCRYPT)]); q("INSERT INTO equipe (user_id,nome,email,papel,setor) VALUES (?,?,?,?,?)",[$u,"Teste","adm@x.test","admin","Administrativo"]);'
timeout 200 python3 "$aqui/teste-api.py" "$1" senhateste 2>&1 | tail -30
rm -f senhateste teste.php
zera; /usr/bin/php "$aqui/migrar.php" | tail -3; } > teste-saida.txt 2>&1
cat teste-saida.txt
