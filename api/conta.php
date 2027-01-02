<?php
declare(strict_types=1);
/* Entrada, senha, contas novas e verificação em duas etapas */
const RE_LIMPEZA = '/^limpeza-[0-9a-f]{20}@mmadministracao\.com\.br$/D';

function travado(string $chave, int $max, int $min): bool { return (int)valor('SELECT COUNT(*) FROM tentativas WHERE chave = ? AND quando > UTC_TIMESTAMP(3) - INTERVAL ? MINUTE', [hash('sha256', $chave), $min]) >= $max; }
function errou(string ...$chaves): void { foreach ($chaves as $c) q('INSERT INTO tentativas (chave) VALUES (?)', [hash('sha256', $c)]); }
function pessoa(array $u): array { return ['id' => $u['id'], 'email' => $u['email'], 'identities' => [['provider' => 'email']]]; }
function abrirSessao(string $uid, bool $aal2): string {
  $t = bin2hex(random_bytes(32));
  q('INSERT INTO sessoes (token_hash, user_id, aal2, vence_em) VALUES (?,?,?, UTC_TIMESTAMP(3) + INTERVAL 180 DAY)', [hash('sha256', $t), $uid, $aal2]);
  return $t;
}
function conta_entrar(object $p): array {
  $em = mb_strtolower(trim((string)($p->email ?? ''))); $s = (string)($p->senha ?? '');
  $c1 = 'par|' . $em . '|' . ip(); $c2 = 'ip|' . ip(); $c3 = 'conta|' . $em;
  if (travado($c1, 10, 15) || travado($c2, 60, 15) || travado($c3, 50, 60)) throw new Recusa('Muitas tentativas. Espere alguns minutos e tente de novo.', 'over_request_rate_limit', 429);
  $u = uma('SELECT * FROM usuarios WHERE email = ?', [$em]);
  // confere uma senha qualquer mesmo sem conta, para o tempo de resposta não revelar quais e-mails existem
  $ok = password_verify($s, $u['senha_hash'] ?? '$2y$11$kK7/QkBlVV8XSrujxRearu6ILpFfxxm7u3PQCENA6ta2/tzOll28i');
  if (!$u || !$ok) { errou($c1, $c2, $c3); throw new Recusa('Invalid login credentials', 'invalid_credentials'); }
  q('DELETE FROM tentativas WHERE chave = ?', [hash('sha256', $c1)]);
  if (password_needs_rehash($u['senha_hash'], PASSWORD_BCRYPT, ['cost' => 11])) q('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [password_hash($s, PASSWORD_BCRYPT, ['cost' => 11]), $u['id']]);
  $aal2 = Eu::id() === $u['id'] && Eu::$s['aal2'];      // conferir a senha de novo não desfaz o código já digitado
  q('UPDATE usuarios SET ultimo_login = UTC_TIMESTAMP(3) WHERE id = ?', [$u['id']]); q('INSERT INTO entradas (user_id) VALUES (?)', [$u['id']]);
  if ($aal2 || Eu::id() === $u['id']) q('DELETE FROM sessoes WHERE token_hash = ?', [Eu::$s['token_hash']]);
  return ['token' => abrirSessao($u['id'], $aal2), 'user' => pessoa($u)];
}
function conta_sessao(): array { return ['user' => Eu::$s ? ['id' => Eu::id(), 'email' => Eu::$s['email']] : null]; }
function conta_sair(): void { if (Eu::$s) q('DELETE FROM sessoes WHERE token_hash = ?', [Eu::$s['token_hash']]); }
/* conta nova: só a administração cria (o gestor cria só os links da limpeza) */
function conta_criar(object $p): array {
  $em = mb_strtolower(trim((string)($p->email ?? ''))); $s = (string)($p->senha ?? ''); $limp = (bool)preg_match(RE_LIMPEZA, $em);
  if (!(Eu::admin() || ($limp && Eu::papel('gestor')))) negar('Só a Administração geral cadastra pessoas.');
  if (!filter_var($em, FILTER_VALIDATE_EMAIL) || strlen($em) > 190) throw new Recusa('Confira o e-mail.', 'validation_failed');
  if (mb_strlen($s) < 8 || strlen($s) > 72) throw new Recusa('A senha precisa ter de 8 a 72 caracteres.', 'weak_password');
  return junto(function () use ($em, $s) {
    $h = password_hash($s, PASSWORD_BCRYPT, ['cost' => 11]); $u = uma('SELECT * FROM usuarios WHERE email = ? FOR UPDATE', [$em]);
    if ($u) {
      foreach (['equipe', 'fin_acessos', 'limpeza_acessos'] as $t) if (valor("SELECT 1 FROM $t WHERE user_id = ? LIMIT 1", [$u['id']]) !== null) throw new Recusa('User already registered', 'user_already_exists', 422);
      // quem saiu e voltou: conta sem nenhum acesso, começa de novo com a senha provisória
      q('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [$h, $u['id']]); q('DELETE FROM sessoes WHERE user_id = ?', [$u['id']]); q('DELETE FROM fatores WHERE user_id = ?', [$u['id']]);
      return ['user' => pessoa($u)];
    }
    $id = uuid(); q('INSERT INTO usuarios (id, email, senha_hash) VALUES (?,?,?)', [$id, $em, $h]);
    return ['user' => pessoa(['id' => $id, 'email' => $em])];
  });
}
function exigeSessao(bool $codigo = true): void { if (!Eu::$s) throw new Recusa('Entre de novo para continuar.', 'PGRST301', 401); if ($codigo && !Eu::etapas()) negar('Digite o código do aplicativo para continuar.'); }
function conta_senha(object $p): array {
  exigeSessao(); $s = (string)($p->senha ?? '');
  if (mb_strlen($s) < 8 || strlen($s) > 72) throw new Recusa('A senha precisa ter de 8 a 72 caracteres.', 'weak_password');
  $h = valor('SELECT senha_hash FROM usuarios WHERE id = ?', [Eu::id()]);
  if (password_verify($s, $h)) throw new Recusa('New password should be different from the old password (same).', 'same_password', 422);
  q('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [password_hash($s, PASSWORD_BCRYPT, ['cost' => 11]), Eu::id()]);
  q('DELETE FROM sessoes WHERE user_id = ? AND token_hash <> ?', [Eu::id(), Eu::$s['token_hash']]);   // os outros aparelhos entram de novo
  return ['user' => ['id' => Eu::id(), 'email' => Eu::$s['email']]];
}

/* ---- verificação em duas etapas ---- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32(string $b): string { $r = ''; $bits = ''; foreach (str_split($b) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT); foreach (str_split($bits, 5) as $x) $r .= B32[bindec(str_pad($x, 5, '0'))]; return $r; }
function totp(string $seg, int $passo): string { $h = hash_hmac('sha1', pack('J', $passo), $seg, true); $o = ord($h[19]) & 15; return str_pad((string)((unpack('N', substr($h, $o, 4))[1] & 0x7fffffff) % 1000000), 6, '0', STR_PAD_LEFT); }
function guardaSeg(string $s): string { $iv = random_bytes(12); $x = openssl_encrypt($s, 'aes-256-gcm', hash('sha256', 'fator' . cfg('chave'), true), OPENSSL_RAW_DATA, $iv, $tag); return base64_encode($iv . $tag . $x); }
function abreSeg(string $s): string { $b = base64_decode($s); $r = openssl_decrypt(substr($b, 28), 'aes-256-gcm', hash('sha256', 'fator' . cfg('chave'), true), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16)); if ($r === false) throw new RuntimeException('fator'); return $r; }
function conta_fatores(): array {
  exigeSessao(false);
  $l = array_map(fn($f) => ['id' => $f['id'], 'friendly_name' => $f['nome'], 'factor_type' => 'totp', 'status' => $f['verificado'] ? 'verified' : 'unverified'], linhas('SELECT * FROM fatores WHERE user_id = ? ORDER BY criado_em', [Eu::id()]));
  return ['lista' => $l, 'nivel' => Eu::$s['aal2'] ? 'aal2' : 'aal1', 'proximo' => Eu::$s['tem2'] ? 'aal2' : 'aal1'];
}
function conta_fator_novo(object $p): array {
  exigeSessao(); if ((int)valor('SELECT COUNT(*) FROM fatores WHERE user_id = ?', [Eu::id()]) >= 10) throw new Recusa('Limite de aparelhos.');
  $s = random_bytes(20); $id = uuid(); q('INSERT INTO fatores (id, user_id, nome, segredo) VALUES (?,?,?,?)', [$id, Eu::id(), limpo((string)($p->nome ?? ''), 80), guardaSeg($s)]);
  return ['id' => $id, 'secret' => b32($s), 'uri' => 'otpauth://totp/' . rawurlencode('MM Administração:' . Eu::$s['email']) . '?secret=' . b32($s) . '&issuer=' . rawurlencode('MM Administração')];
}
function conta_fator_codigo(object $p): array {
  exigeSessao(false); $ch = '2f|' . Eu::id(); if (travado($ch, 8, 10)) throw new Recusa('Muitas tentativas. Espere alguns minutos.', 'over_request_rate_limit', 429);
  return (function () use ($p, $ch) {
    $ok = junto(function () use ($p) {
      $f = uma('SELECT * FROM fatores WHERE id = ? AND user_id = ? FOR UPDATE', [(string)($p->fator ?? ''), Eu::id()]); if (!$f) return false;
      if (!$f['verificado'] && !Eu::etapas()) return false;   // com uma verificação já ativa, não dá para entrar com um aparelho novo
      $c = preg_replace('/\D/', '', (string)($p->codigo ?? '')); $s = abreSeg($f['segredo']); $n = intdiv(time(), 30);
      foreach ([$n, $n - 1, $n + 1] as $i) if ($i > (int)$f['ultimo_passo'] && hash_equals(totp($s, $i), $c)) {
        q('UPDATE fatores SET verificado = 1, ultimo_passo = ? WHERE id = ?', [$i, $f['id']]); q('UPDATE sessoes SET aal2 = 1 WHERE token_hash = ?', [Eu::$s['token_hash']]);
        if (!$f['verificado']) q('DELETE FROM sessoes WHERE user_id = ? AND token_hash <> ?', [Eu::id(), Eu::$s['token_hash']]);
        return true;
      }
      return false;
    });
    if (!$ok) { errou($ch); throw new Recusa('Invalid TOTP code entered', 'mfa_verification_failed', 422); }
    return ['ok' => true];
  })();
}
function conta_fator_tirar(object $p): array { exigeSessao(); q('DELETE FROM fatores WHERE id = ? AND user_id = ?', [(string)($p->fator ?? ''), Eu::id()]); return ['ok' => true]; }
