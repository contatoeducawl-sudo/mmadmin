#!/bin/bash
# Roda uma vez no servidor, pela tarefa agendada: testa a API com dados inventados, depois apaga o que criou e deixa o banco vazio.
# Uso: testar.sh <endereço da api/>     (precisa de mm-privado/senhateste e da conta adm@x.test)
aqui="$(cd "$(dirname "$0")" && pwd)"; cd "$aqui/../../mm-privado" || exit 1
[ -e no-ar ] && { echo "portal no ar: teste recusado"; exit 1; }
mkdir teste-feito 2>/dev/null || { cat teste-saida.txt; exit 0; }
{ timeout 150 python3 "$aqui/teste-api.py" "$1" senhateste 2>&1 | tail -30
/usr/bin/php -r 'require "../public_html/api/nucleo.php"; if (valor("SELECT COUNT(*) FROM usuarios WHERE email NOT LIKE ? AND email NOT LIKE ?",["%@x.test","limpeza-%"])) exit("ha contas reais, nada apagado\n"); bd()->exec("SET FOREIGN_KEY_CHECKS=0"); foreach(linhas("SHOW TABLES") as $t) bd()->exec("DROP TABLE `".reset($t)."`"); foreach(glob("arquivos/*/c1/{*,*/*}",GLOB_BRACE) as $f) if(is_file($f)) unlink($f); echo "dados de teste apagados\n";'
rm -f senhateste teste.php
/usr/bin/php "$aqui/instalar.php" | tail -1; } > teste-saida.txt 2>&1
cat teste-saida.txt
