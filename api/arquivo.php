<?php
declare(strict_types=1);
require __DIR__ . '/nucleo.php'; require __DIR__ . '/arquivos.php';
try {
  $b = (string)($_GET['b'] ?? ''); $p = (string)($_GET['p'] ?? ''); $ate = (int)($_GET['ate'] ?? 0); $f = caminho($b, $p);
  if ($ate < time() || !hash_equals(assina($b, $p, $ate), (string)($_GET['s'] ?? '')) || !is_file($f)) throw new Recusa('');
} catch (Throwable) { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); exit('Este endereço venceu ou não existe. Volte ao portal e abra de novo.'); }
$ext = pathinfo($f, PATHINFO_EXTENSION);
header('Content-Type: ' . MIMES[$ext]); header('Content-Length: ' . filesize($f)); header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'" . ($ext === 'pdf' ? '' : '; sandbox')); header('Cache-Control: private, max-age=' . max(0, $ate - time()));
header('Content-Disposition: ' . ($ext === 'xml' || $ext === 'heic' ? 'attachment' : 'inline') . '; filename="' . basename($f) . '"');
readfile($f);
