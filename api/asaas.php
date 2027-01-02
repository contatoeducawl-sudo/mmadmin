<?php
declare(strict_types=1);
/* Aviso do Asaas (pagamento, estorno, nota fiscal). A senha vem no cabeçalho asaas-access-token.
   O aviso só diz "algo mudou": a situação de verdade é sempre consultada no Asaas. */
require __DIR__ . '/nucleo.php'; require __DIR__ . '/tabelas.php'; require __DIR__ . '/conta.php'; require __DIR__ . '/funcoes.php'; require __DIR__ . '/arquivos.php'; require __DIR__ . '/cobranca.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
function fim(int $http, string $m): void { http_response_code($http); echo js(['resposta' => $m]); }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { fim(405, 'use POST'); exit; }
$id = null;
try {
  $c = cob_cfg(); $tk = (string)($_SERVER['HTTP_ASAAS_ACCESS_TOKEN'] ?? ''); $amb = null;
  foreach (['teste', 'real'] as $a) if (strlen((string)$c["webhook_$a"]) >= 32 && hash_equals($c["webhook_$a"], $tk)) $amb = $a;
  if (!$amb) { fim(401, 'não autorizado'); exit; }
  $ev = json_decode((string)file_get_contents('php://input', false, null, 0, 200000)); $t = is_object($ev) ? (string)($ev->event ?? '') : '';
  $novo = is_object($ev) ? corta(tx($ev, 'id'), 190) : null;
  if (!$novo || $c['modo'] === 'desligado' || $amb !== cob_amb()) { fim(200, 'ignorado'); exit; }
  if (q('INSERT IGNORE INTO asaas_avisos (id, evento) VALUES (?,?)', [$novo, corta($t, 80)])->rowCount() === 0) { fim(200, 'repetido'); exit; }
  $id = $novo; $nota = null;
  if (str_starts_with($t, 'PAYMENT_')) {
    $b = uma('SELECT * FROM cobrancas WHERE asaas_id = ? AND ambiente = ?', [tx($ev->payment ?? null, 'id') ?? '', $amb]);
    if ($b) cob_sincroniza($b);
  } elseif (str_starts_with($t, 'INVOICE_')) $nota = uma('SELECT * FROM cobrancas WHERE nf_id = ? AND ambiente = ?', [tx($ev->invoice ?? null, 'id') ?? '', $amb]);
  fim(200, 'ok');
  // responde logo ao Asaas e só depois manda a nota com o pedido de pagamento; se falhar, a rotina tenta de novo
  if (function_exists('litespeed_finish_request')) litespeed_finish_request(); elseif (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
  if ($nota) try { cob_nota($nota); } catch (Throwable $e) { error_log('[mm] nota: ' . $e->getMessage()); }
} catch (Throwable $e) {
  error_log('[mm] aviso do Asaas: ' . $e->getMessage());
  if ($id !== null) try { q('DELETE FROM asaas_avisos WHERE id = ?', [$id]); } catch (Throwable) {}
  fim(500, 'tente de novo');
}
