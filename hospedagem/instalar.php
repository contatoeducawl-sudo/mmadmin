<?php
declare(strict_types=1);
/* Roda no servidor, só pela tarefa agendada (linha de comando), nunca pela internet.
   Prepara a pasta privada (fora da pública), a chave de assinatura e as tabelas do banco. Pode rodar de novo sem estragar nada. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$p = getenv('MM_PRIVADO') ?: dirname(__DIR__, 2) . '/mm-privado';
foreach (['', '/arquivos', '/arquivos/financeiro', '/arquivos/limpeza'] as $d) { if (!is_dir($p . $d)) mkdir($p . $d, 0700, true); chmod($p . $d, 0700); }
if (!is_file("$p/chave")) { file_put_contents("$p/chave", bin2hex(random_bytes(32))); chmod("$p/chave", 0600); }
if (!is_file("$p/migra")) { file_put_contents("$p/migra", bin2hex(random_bytes(32))); chmod("$p/migra", 0600); }
if (!is_file("$p/whatsapp-chave")) { file_put_contents("$p/whatsapp-chave", bin2hex(random_bytes(32))); chmod("$p/whatsapp-chave", 0600); }
echo 'pasta pronta; resumo do código da cópia: ', hash('sha256', file_get_contents("$p/migra")), "\n";
if (!is_file("$p/config.php")) { echo "falta o config.php\n"; exit; }
chmod("$p/config.php", 0600);
require dirname(__DIR__) . '/api/nucleo.php';
bd()->setAttribute(PDO::ATTR_EMULATE_PREPARES, true);
$roda = function (string $arq): void { $sql = preg_replace('/^\s*--.*$/m', '', file_get_contents(__DIR__ . "/$arq")); foreach (preg_split('/;\s*$/m', $sql) as $c) if (trim($c) !== '') bd()->exec($c); };
$ja = (bool)linhas("SHOW TABLES LIKE 'usuarios'"); if (!$ja) $roda('banco.sql');
$roda('banco-cobranca.sql');        // acréscimos que podem rodar de novo
echo $ja ? 'banco já criado: ' : 'banco criado: ', count(linhas('SHOW TABLES')), ' tabelas, versão ', valor('SELECT VERSION()'), "\n";
