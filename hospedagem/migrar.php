<?php
declare(strict_types=1);
/* Cópia dos dados do banco anterior (Supabase) para o novo. Roda só pela linha de comando, no servidor.
   Apaga o que houver no banco NOVO e traz tudo de novo; por isso se recusa depois que o portal estiver no ar (arquivo mm-privado/no-ar).
   No banco anterior só lê, pela função temporária de supabase/v16-copia.sql. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/api/nucleo.php'; require dirname(__DIR__) . '/api/tabelas.php'; require dirname(__DIR__) . '/api/conta.php'; require dirname(__DIR__) . '/api/limpeza.php'; require dirname(__DIR__) . '/api/arquivos.php';
const SB = 'https://owkrmspsecirmoovuzeo.supabase.co'; const SBK = 'sb_publishable_sJZC2ygD0_LiVXUp1n_nRA_Dmd7LiED';
if (is_file(privado() . '/no-ar')) { echo "o portal novo já está no ar: cópia recusada\n"; exit(1); }
$cod = trim((string)file_get_contents(privado() . '/migra'));
function puxa(string $url, ?string $corpo, string $cod): array {
  $c = curl_init($url); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 120, CURLOPT_HTTPHEADER => ['apikey: ' . SBK, 'x-migra: ' . $cod, 'Content-Type: application/json']] + ($corpo === null ? [] : [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $corpo]));
  $r = curl_exec($c); return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), $r === false ? curl_error($c) : $r];
}
$arq = $argv[1] ?? '';
[$h, $r] = $arq !== '' ? [200, file_get_contents($arq)] : puxa(SB . '/rest/v1/rpc/migra_exportar', json_encode(['p_codigo' => $cod]), $cod);
if ($h !== 200) { echo "não consegui ler o banco anterior ($h)\n"; exit(1); }
$d = json_decode($r, false, 512, JSON_THROW_ON_ERROR); unset($r);
if (!is_object($d) || empty($d->usuarios) || empty($d->equipe)) { echo "cópia vazia: nada foi mudado\n"; exit(1); }

/* ordem em que uma tabela depende da outra */
$ordem = ['equipe','condominios','moradores','documentos','ordens_servico','conversas','config','historico','relatorios','fin_config','fin_condominios','fin_acessos','compras','fin_anexos','cobrancas','fin_relatorios','fin_eventos','limpeza_condominios','limpeza_dados','limpeza_acessos','reclamacoes'];
$t0 = fn(?string $v) => $v === null ? null : (new DateTime($v))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.v');
$b32 = function (string $s): string { $b = ''; foreach (str_split(strtoupper(rtrim($s, '='))) as $c) $b .= str_pad(decbin(strpos(B32, $c)), 5, '0', STR_PAD_LEFT); $r = ''; foreach (str_split($b, 8) as $x) if (strlen($x) === 8) $r .= chr(bindec($x)); return $r; };
$por = function (string $t, array $l): void { $c = array_keys($l); q("INSERT INTO `$t` (" . implode(',', array_map(fn($x) => "`$x`", $c)) . ') VALUES (' . em($c) . ')', array_values($l)); };
bd()->beginTransaction();
try {
  foreach ([...array_reverse($ordem), 'entradas', 'tentativas', 'fatores', 'sessoes', 'usuarios'] as $t) q("DELETE FROM `$t`");
  foreach ($d->usuarios as $u) $por('usuarios', ['id' => $u->id, 'email' => mb_strtolower($u->email), 'senha_hash' => $u->senha ?: '!', 'ultimo_login' => $t0($u->ultimo_login), 'criado_em' => $t0($u->criado_em)]);
  foreach ($d->fatores ?? [] as $f) $por('fatores', ['id' => $f->id, 'user_id' => $f->user_id, 'nome' => mb_substr((string)$f->nome, 0, 80), 'segredo' => guardaSeg($b32($f->segredo)), 'verificado' => 1]);
  foreach ($ordem as $t) {
    $n = 0; $fora = [];
    foreach ($d->$t ?? [] as $o) {
      $l = [];
      foreach (get_object_vars($o) as $c => $v) { if ($t === 'limpeza_acessos') { $l[$c] = $c === 'criado_em' ? $t0($v) : $v; } elseif (isset(COLS[$t][$c])) $l[$c] = paraBanco($t, $c, $v); else $fora[$c] = 1; }
      if ($t === 'limpeza_dados') $l += indice($l);
      $por($t, $l); $n++;
    }
    if (!is_array($d->$t ?? null)) throw new RuntimeException("faltou a tabela $t");
    if ((int)valor("SELECT COUNT(*) FROM `$t`") !== $n) throw new RuntimeException("contagem de $t");
    echo "$t: $n", $fora ? ' (campos não trazidos: ' . implode(',', array_keys($fora)) . ')' : '', "\n"; mudou($t);
  }
  q("UPDATE contadores SET valor = ? WHERE nome = 'recibo'", [max((int)($d->recibo ?? 0), (int)valor('SELECT COALESCE(MAX(recibo_numero),0) FROM cobrancas'))]);
  bd()->commit();
} catch (Throwable $e) { bd()->rollBack(); echo 'PAROU, nada foi mudado: ', $e->getMessage(), "\n"; exit(1); }
echo 'usuarios: ', count($d->usuarios), ', duas etapas: ', count($d->fatores ?? []), "\n";
$ok = $ja = 0; $ruim = [];
foreach ($d->arquivos ?? [] as $a) {
  try { $f = caminho($a->balde, $a->nome); } catch (Recusa) { $ruim[] = 'nome'; continue; }
  if (is_file($f) && filesize($f) === (int)$a->tamanho) { $ja++; continue; }
  [$h, $r] = puxa(SB . '/storage/v1/object/' . $a->balde . '/' . implode('/', array_map('rawurlencode', explode('/', $a->nome))), null, $cod);
  if ($h !== 200 || strlen($r) !== (int)$a->tamanho) { $ruim[] = $h; continue; }
  if (!is_dir(dirname($f))) mkdir(dirname($f), 0700, true); file_put_contents($f, $r); chmod($f, 0600); $ok++;
}
echo 'arquivos trazidos: ', $ok, ', já estavam: ', $ja, ', com problema: ', count($ruim), $ruim ? ' (' . implode(',', array_unique($ruim)) . ')' : '', "\nfim\n";
