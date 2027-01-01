<?php
declare(strict_types=1);
/* Fotos, notas e comprovantes: ficam fora da pasta pública e só saem por endereço assinado, com prazo */
const BALDES = [
  'financeiro' => ['max' => 10485760, 're' => '#^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,79}/(notas|solicitacoes|comprovantes|relatorios)/[A-Za-z0-9_-]{1,80}\.(pdf|jpg|png|webp|heic|xml)$#D'],
  'limpeza' => ['max' => 400000, 're' => '#^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,79}/[0-9a-f]{32}\.jpg$#D'],
];
const MIMES = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'heic' => 'image/heic', 'xml' => 'application/xml'];
function caminho(string $b, string $p): string { if (!isset(BALDES[$b]) || !preg_match(BALDES[$b]['re'], $p)) throw new Recusa('Arquivo inválido.'); return privado() . "/arquivos/$b/$p"; }
function veArquivo(string $b, string $p): bool {
  $c = explode('/', $p)[0];
  if ($b === 'limpeza') return limpeza_quem($c) !== null;
  if (Eu::admin()) return true;
  if ($v = vCompras('c.')) if (valor('SELECT 1 FROM fin_anexos a JOIN compras c ON c.id = a.compra_id WHERE a.caminho = ? AND ' . $v[0] . ' LIMIT 1', [$p, ...$v[1]]) !== null) return true;
  $cs = Eu::conds(); return $cs && valor('SELECT 1 FROM fin_relatorios WHERE caminho = ? AND condominio_id IN (' . em($cs) . ') LIMIT 1', [$p, ...$cs]) !== null;
}
function assina(string $b, string $p, int $ate): string { return hash_hmac('sha256', "$b|$p|$ate", (string)cfg('chave')); }
function arq_assinar(object $p): array {
  exigeSessao(); $b = (string)($p->balde ?? ''); $ate = time() + min(max((int)($p->segundos ?? 300), 30), 7200); $r = [];
  foreach (array_slice((array)($p->caminhos ?? []), 0, 200) as $c) {
    $c = (string)$c; $ok = is_file(caminho($b, $c)) && veArquivo($b, $c);
    $r[] = ['path' => $c, 'signedUrl' => $ok ? 'arquivo.php?' . http_build_query(['b' => $b, 'p' => $c, 'ate' => $ate, 's' => assina($b, $c, $ate)]) : null, 'error' => $ok ? null : 'Não encontrado'];
  }
  return $r;
}
function arq_enviar(string $b, string $p): array {
  exigeSessao(); $f = caminho($b, $p); [$c, $pasta] = explode('/', $p);
  if (!($b === 'limpeza' ? limpeza_quem($c) !== null : Eu::admin() || (Eu::papel() && in_array($pasta, ['notas', 'solicitacoes'], true)) || ($pasta === 'comprovantes' && Eu::meuCond($c)))) negar();
  $max = BALDES[$b]['max']; if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $max) throw new Recusa('Arquivo grande demais.', '413', 413);
  $d = file_get_contents('php://input', false, null, 0, $max + 1); if ($d === false || $d === '') throw new Recusa('Arquivo vazio.'); if (strlen($d) > $max) throw new Recusa('Arquivo grande demais.', '413', 413);
  // confere o conteúdo de verdade, não só o nome
  $ext = pathinfo($p, PATHINFO_EXTENSION); $m = (new finfo(FILEINFO_MIME_TYPE))->buffer($d);
  $ok = match ($ext) { 'xml' => in_array($m, ['text/xml', 'application/xml', 'text/plain'], true) && str_starts_with(ltrim($d, "\xEF\xBB\xBF \r\n\t"), '<') && stripos(substr($d, 0, 2000), '<html') === false, 'heic' => (bool)preg_match('/^....ftyp(heic|heix|hevc|mif1|msf1|heim|heis)/s', $d), default => $m === MIMES[$ext] };
  if (!$ok) throw new Recusa('Use PDF, foto ou XML.', '415', 415);
  if (is_file($f)) throw new Recusa('Este arquivo já existe.', '409', 409);
  if (!is_dir(dirname($f)) && !mkdir(dirname($f), 0700, true) && !is_dir(dirname($f))) throw new RuntimeException('pasta');
  $tmp = $f . '.' . bin2hex(random_bytes(4)) . '.tmp'; if (file_put_contents($tmp, $d) !== strlen($d) || !rename($tmp, $f)) { @unlink($tmp); throw new RuntimeException('disco'); }
  @chmod($f, 0600); return ['path' => $p];
}
function arq_apagar(object $p): array { if (($p->balde ?? '') !== 'financeiro' || !Eu::papel()) negar(); $r = []; foreach (array_slice((array)($p->caminhos ?? []), 0, 200) as $c) { $f = caminho('financeiro', (string)$c);
  // a equipe só apaga nota ou solicitação que já saiu do cadastro
  if (!Eu::admin() && (!preg_match('#/(notas|solicitacoes)/#', (string)$c) || valor('SELECT 1 FROM fin_anexos WHERE caminho = ? LIMIT 1', [$c]) !== null)) continue;
  if (is_file($f) && unlink($f)) $r[] = ['name' => $c]; } return $r; }
