<?php
declare(strict_types=1);
/* Base da API do portal MM: configuração, banco, sessão e permissões.
   A senha do banco e os arquivos ficam FORA da pasta pública, em mm-privado/ (ao lado de public_html). */
mb_internal_encoding('UTF-8');
date_default_timezone_set('UTC');
ini_set('display_errors', '0');

class Recusa extends Exception {            // erro que a pessoa pode ler
  public function __construct(string $m, public string $cod = 'P0001', public int $http = 400) { parent::__construct($m); }
}
function negar(string $m = 'O seu acesso não permite essa mudança.'): never { throw new Recusa($m, '42501', 403); }

function privado(): string {
  static $p = null;
  return $p ??= (getenv('MM_PRIVADO') ?: dirname(__DIR__, 2) . '/mm-privado');
}
function cfg(string $k): mixed {
  static $c = null;
  if ($c === null) { $c = require privado() . '/config.php'; }
  return $c[$k] ?? null;
}
function bd(): PDO {
  static $b = null;
  if (!$b) {
    // a hospedagem aceita 20 conexões novas por segundo: num pico, espera um instante e tenta de novo
    for ($n = 0; !$b; $n++) {
      try {
        $b = new PDO('mysql:host=' . cfg('host') . ';dbname=' . cfg('banco') . ';charset=utf8mb4', cfg('usuario'), cfg('senha'),
          [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
      } catch (PDOException $e) { if ($n >= 7 || !in_array((int)$e->getCode(), [2002, 2006, 1040, 1203, 1226], true)) throw $e; usleep(random_int(150, 500) * 1000); }
    }
    $b->exec("SET time_zone='+00:00', NAMES utf8mb4 COLLATE utf8mb4_bin, SESSION sql_mode='STRICT_ALL_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO'");
  }
  return $b;
}
function q(string $sql, array $p = []): PDOStatement { $s = bd()->prepare($sql); $s->execute(array_map(fn($v) => is_bool($v) ? (int)$v : $v, $p)); return $s; }
function linhas(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function uma(string $sql, array $p = []): ?array { $r = q($sql, $p)->fetch(); return $r ?: null; }
function valor(string $sql, array $p = []): mixed { $r = q($sql, $p)->fetch(PDO::FETCH_NUM); return $r ? $r[0] : null; }
function junto(callable $f): mixed {        // tudo ou nada
  if (bd()->inTransaction()) return $f();
  for ($n = 0; ; $n++) {
    bd()->beginTransaction();
    try { $r = $f(); bd()->commit(); return $r; }
    catch (Throwable $e) {
      if (bd()->inTransaction()) bd()->rollBack();
      if ($e instanceof PDOException && in_array((int)($e->errorInfo[1] ?? 0), [1205, 1213], true) && $n < 2) { usleep(50000 * ($n + 1)); continue; }
      throw $e;
    }
  }
}
function em(array $l): string { return implode(',', array_fill(0, count($l), '?')); }
function js(mixed $v): string { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR); }
function uuid(): string { $b = random_bytes(16); $b[6] = chr(ord($b[6]) & 15 | 64); $b[8] = chr(ord($b[8]) & 63 | 128); return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4)); }
function agora(): string { return (new DateTime('now'))->format('Y-m-d H:i:s.v'); }
function hojeSP(string $f = 'Y-m-d'): string { return (new DateTime('now', new DateTimeZone('America/Sao_Paulo')))->format($f); }
function diaSP(int $n): string { return (new DateTime(hojeSP()))->modify(($n >= 0 ? '+' : '') . $n . ' days')->format('Y-m-d'); }
function iso(?string $d): ?string { return $d === null ? null : str_replace(' ', 'T', $d) . 'Z'; }
function dataOk(mixed $d): bool { return is_string($d) && preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $d, $m) && checkdate((int)$m[2], (int)$m[3], (int)$m[1]); }
/* texto de um campo do objeto recebido (como ->> do Postgres): nulo se não existir */
function tx(mixed $o, string $k): ?string {
  $v = is_object($o) ? ($o->$k ?? null) : null;
  if ($v === null) return null;
  return is_string($v) ? $v : (is_bool($v) ? ($v ? 'true' : 'false') : (is_scalar($v) ? (string)$v : js($v)));
}
function corta(?string $s, int $n): ?string { return $s === null ? null : mb_substr($s, 0, $n); }
function limpo(?string $s, int $n): string { return mb_substr(trim((string)$s), 0, $n); }
function mudou(string $t): void { q('INSERT INTO mudancas (tabela, versao) VALUES (?, 1) ON DUPLICATE KEY UPDATE versao = versao + 1', [$t]); }

/* ---- quem está chamando ---- */
final class Eu {
  public static ?array $s = null;            // sessão
  private static ?array $pessoa = null; private static bool $leu = false;
  public static function ler(string $token): void {
    if (!preg_match('/^[0-9a-f]{64}$/D', $token)) return;
    $h = hash('sha256', $token);
    $s = uma('SELECT s.token_hash, s.user_id, s.aal2, s.visto_em, u.email, EXISTS(SELECT 1 FROM fatores f WHERE f.user_id = s.user_id AND f.verificado = 1) AS tem2
      FROM sessoes s JOIN usuarios u ON u.id = s.user_id WHERE s.token_hash = ? AND s.vence_em > UTC_TIMESTAMP(3)', [$h]);
    if (!$s) return;
    self::$s = $s;
    if (strtotime($s['visto_em'] . ' UTC') < time() - 300) q('UPDATE sessoes SET visto_em = UTC_TIMESTAMP(3), vence_em = UTC_TIMESTAMP(3) + INTERVAL 180 DAY WHERE token_hash = ?', [$h]);
  }
  public static function id(): ?string { return self::$s['user_id'] ?? null; }
  /* quem ativou a verificação em duas etapas só vê dados depois do código */
  public static function etapas(): bool { return self::$s && (self::$s['aal2'] || !self::$s['tem2']); }
  public static function equipe(): ?array {
    if (!self::$leu) { self::$leu = true; self::$pessoa = self::etapas() ? uma('SELECT nome, email, papel, setor FROM equipe WHERE user_id = ?', [self::id()]) : null; }
    return self::$pessoa;
  }
  public static function papel(string ...$p): bool { $e = self::equipe(); return $e !== null && (!$p || in_array($e['papel'], $p, true)); }
  public static function admin(): bool { return self::papel('admin'); }
  public static function fin(): bool { return self::papel('admin', 'fin'); }
  public static function contador(): bool { static $v = null; return $v ??= self::etapas() && valor("SELECT 1 FROM fin_acessos WHERE user_id = ? AND tipo = 'contabilidade' AND ativo = 1 LIMIT 1", [self::id()]) !== null; }
  public static function conds(): array {    // condomínios de quem entra pela área do condomínio
    static $v = null;
    return $v ??= self::etapas() ? array_column(linhas("SELECT condominio_id FROM fin_acessos WHERE user_id = ? AND tipo = 'condominio' AND ativo = 1", [self::id()]), 'condominio_id') : [];
  }
  public static function meuCond(?string $c): bool { return $c !== null && in_array($c, self::conds(), true); }
  public static function quem(): string {
    return self::id() === null ? 'Sistema' : (string)(valor('SELECT nome FROM equipe WHERE user_id = ?', [self::id()]) ?? valor('SELECT nome FROM fin_acessos WHERE user_id = ? ORDER BY id LIMIT 1', [self::id()]) ?? 'Sistema');
  }
}
function ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? ''); }
