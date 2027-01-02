<?php
declare(strict_types=1);
/* Cobrança: e-mails do financeiro, nota fiscal e pedido de pagamento pelo Asaas, lembretes até pagar e baixa.
   Ordem de cada mês: gera a fatura, emite boleto/Pix, pede a nota fiscal e, com a nota pronta, manda as duas juntas.
   Tudo nasce DESLIGADO. Modos: desligado · teste (Asaas de testes, todo e-mail vai só para o e-mail de teste) · real.
   As chaves ficam em mm-privado/cobranca.json, fora da pasta pública; a tela grava, mas nunca lê de volta. */
const COB_PADRAO = ['modo' => 'desligado', 'auto' => false, 'auto_reemb' => true, 'antes' => 3, 'cada' => 2, 'email_servico' => 'mailersend', 'email_chave' => '', 'ms_locatario' => '', 'ms_aplicativo' => '', 'ms_segredo' => '', 'remetente' => '', 'email_teste' => '',
  'asaas_teste' => '', 'asaas_real' => '', 'webhook_teste' => '', 'webhook_real' => '', 'aviso_teste' => false, 'aviso_real' => false, 'site' => 'https://www.mmadministracao.com.br'];
const COB_DESLIGADO = 'O envio automático ainda não está ligado';
const COB_ERA_TESTE = 'Este pedido foi feito no modo de teste. Envie de novo para valer';
const COB_ESPERA = 'A nota fiscal foi pedida. O e-mail sai sozinho quando ela for liberada';
const COB_PAGO = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'];

function cob_cfg(bool $reler = false): array { static $c = null; if ($c === null || $reler) { $f = privado() . '/cobranca.json'; $c = array_merge(COB_PADRAO, is_file($f) ? (json_decode((string)file_get_contents($f), true) ?: []) : []); } return $c; }
function cob_grava(array $m): void {
  $c = array_merge(cob_cfg(true), $m); $f = privado() . '/cobranca.json'; $t = $f . '.' . bin2hex(random_bytes(4)); $s = js($c);
  $u = umask(0077); $ok = file_put_contents($t, $s) === strlen($s) && rename($t, $f); umask($u); if (!$ok) { @unlink($t); throw new RuntimeException('não gravou cobranca.json'); } cob_cfg(true);
}
function cob_amb(): string { return cob_cfg()['modo'] === 'real' ? 'real' : 'teste'; }
function cob_chave(): string { $c = cob_cfg(); return $c['modo'] === 'desligado' ? '' : (string)$c['asaas_' . cob_amb()]; }
function cob_tranca(string $n, int $seg, callable $f): mixed {   // um de cada vez
  $n = 'mm-' . md5((string)cfg('banco')) . '-' . $n; if ((int)valor('SELECT GET_LOCK(?, ?)', [$n, $seg]) !== 1) throw new Recusa('Já há um envio em andamento. Tente de novo em instantes.');
  try { return $f(); } finally { valor('SELECT RELEASE_LOCK(?)', [$n]); }
}

/* ---- texto ---- */
function h(mixed $s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function reais(mixed $v): string { return 'R$ ' . number_format((float)$v, 2, ',', '.'); }
function br(?string $d): string { return $d ? implode('/', array_reverse(explode('-', substr($d, 0, 10)))) : ''; }
function link_ok(mixed $u): string { return is_string($u) && preg_match('#^https://[^\s"<>]+$#D', $u) ? $u : ''; }
function emails_ok(mixed $l): array { $r = []; foreach ((array)$l as $x) foreach (preg_split('/[\s,;]+/', (string)(is_scalar($x) ? $x : '')) as $e) { $e = mb_strtolower($e); if (filter_var($e, FILTER_VALIDATE_EMAIL)) $r[$e] = $e; } return array_values($r); }
/* $botoes: [[texto, endereço], ...] */
function pagina(string $titulo, string $corpo, array $botoes = []): string {
  $b = ''; foreach (array_values(array_filter($botoes, fn($x) => link_ok($x[1]) !== '')) as $i => [$t, $u]) $b .= '<a href="' . h($u) . '" style="' . ($i ? 'color:#013a5e;border:1px solid #013a5e' : 'background:#013a5e;color:#fff;border:1px solid #013a5e') . ';text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block;margin:0 8px 8px 0"><b>' . h($t) . '</b></a>';
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f5f6f7;font:16px/1.55 Arial,sans-serif;color:#022541"><div style="max-width:600px;margin:0 auto;padding:24px 16px"><div style="background:#022541;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0;font-size:18px"><b>MM Administração</b><br><span style="font-size:13px;color:#c3cfdb">Gestão condominial · Síndico profissional</span></div><div style="background:#fff;padding:22px;border:1px solid #d9dcdf;border-top:0;border-radius:0 0 12px 12px"><h1 style="font-size:21px;margin:0 0 12px">' . h($titulo) . '</h1>' . $corpo . ($b ? '<p style="margin:22px 0 0">' . $b . '</p>' : '') . '</div></div></body></html>';
}
function quadro(array $l): string {
  $r = ''; foreach ($l as [$k, $v]) if ((string)$v !== '') $r .= '<tr><td style="padding:7px 8px 7px 0;border-bottom:1px solid #e6e8ea;color:#45505c">' . h($k) . '</td><td style="padding:7px 0;border-bottom:1px solid #e6e8ea"><b>' . h($v) . '</b></td></tr>';
  return '<table style="width:100%;border-collapse:collapse;margin:14px 0">' . $r . '</table>';
}

/* ---- internet ---- */
function cob_http(string $metodo, string $url, array $cab, mixed $corpo = null, int $seg = 20): array {
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $seg, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_HTTPHEADER => [...$cab, 'Content-Type: ' . (is_string($corpo) ? 'application/x-www-form-urlencoded' : 'application/json'), 'Accept: application/json']] + ($corpo === null ? [] : [CURLOPT_POSTFIELDS => is_string($corpo) ? $corpo : js($corpo)]));
  $r = curl_exec($c); return [(int)curl_getinfo($c, CURLINFO_RESPONSE_CODE), $r === false ? '' : (string)$r];
}
/* o serviço escolhido tem tudo o que precisa? */
function cob_email_ok(array $c): bool { return $c['remetente'] !== '' && ($c['email_servico'] === 'microsoft' ? $c['ms_locatario'] !== '' && $c['ms_aplicativo'] !== '' && $c['ms_segredo'] !== '' : $c['email_chave'] !== ''); }
/* Microsoft 365: o portal entra como aplicativo (sem senha de caixa) e pede um passe que vale cerca de uma hora */
function ms_passe(array $c): ?string {
  static $p = []; $k = hash('sha256', js([$c['ms_locatario'], $c['ms_aplicativo'], $c['ms_segredo']])); if (($p[$k][1] ?? 0) > time()) return $p[$k][0];
  [$s, $r] = cob_http('POST', (getenv('MM_MS_LOGIN') ?: 'https://login.microsoftonline.com') . '/' . rawurlencode($c['ms_locatario']) . '/oauth2/v2.0/token', [], http_build_query(['client_id' => $c['ms_aplicativo'], 'client_secret' => $c['ms_segredo'], 'scope' => 'https://graph.microsoft.com/.default', 'grant_type' => 'client_credentials']));
  $j = json_decode($r); if ($s !== 200 || !is_string($j->access_token ?? null)) { error_log('[mm] microsoft passe ' . $s . ' ' . substr((string)($j->error ?? ''), 0, 80) . ' ' . js($j->error_codes ?? [])); return null; }
  $p[$k] = [$j->access_token, time() + max(0, (int)($j->expires_in ?? 0) - 120)]; return $j->access_token;
}
function ms_envia(array $c, string $de, array $para, string $resp, string $assunto, string $html, array $an): array {
  if (($t = ms_passe($c)) === null) return [401, ''];
  $e = fn(string $x) => ['emailAddress' => ['address' => $x]];
  return cob_http('POST', (getenv('MM_MS_GRAPH') ?: 'https://graph.microsoft.com/v1.0') . '/users/' . rawurlencode($de) . '/sendMail', ['Authorization: Bearer ' . $t], ['message' => ['subject' => $assunto, 'body' => ['contentType' => 'HTML', 'content' => $html], 'toRecipients' => array_map($e, $para), 'replyTo' => [$e($resp)]]
    + ($an ? ['attachments' => array_map(fn($a) => ['@odata.type' => '#microsoft.graph.fileAttachment', 'name' => $a['filename'], 'contentType' => 'application/octet-stream', 'contentBytes' => $a['content']], $an)] : []), 'saveToSentItems' => true], 60);
}
/* manda o e-mail; devolve nulo se saiu ou o motivo de não ter saído. Anexos: [nome, conteúdo].
   $quem = [nome, e-mail] da pessoa da equipe: sai com o endereço dela (se for do domínio da MM) e as respostas voltam para ela. */
function email(array $para, string $assunto, string $html, array $anexos = [], ?array $quem = null): ?string {
  $c = cob_cfg(); if ($c['modo'] === 'desligado') return COB_DESLIGADO;
  $para = emails_ok($para); if (!$para) return 'Sem e-mail cadastrado para este condomínio';
  if ($c['modo'] === 'teste') {          // em teste, nenhum condomínio recebe nada
    $html = preg_replace('/<h1 /', '<p style="background:#fff4e5;padding:10px;border-radius:8px;margin-top:0"><b>Teste.</b> Quando estiver valendo, este e-mail vai para: ' . h(implode(', ', $para)) . '</p><h1 ', $html, 1);
    $assunto = '[TESTE] ' . $assunto; $para = emails_ok($c['email_teste']); if (!$para) return 'Falta o e-mail que recebe os testes';
  }
  $de = emails_ok($c['remetente'])[0] ?? ''; if (!cob_email_ok($c)) return 'O serviço de e-mail ainda não foi configurado'; $ms = $c['email_servico'] === 'microsoft';
  if ($ms && array_sum(array_map(fn($a) => strlen($a[1]), $anexos)) > COB_MAX_MS) return 'Os anexos passam do limite de envio do Microsoft 365 (cerca de 2,8 MB por e-mail). Anexe um arquivo menor';
  $assunto = mb_substr(preg_replace('/\s+/u', ' ', $assunto), 0, 200); $an = array_map(fn($a) => ['filename' => $a[0], 'content' => base64_encode($a[1])], $anexos);
  $alt = getenv('MM_EMAIL_URL') ?: null; $cab = ['Authorization: Bearer ' . $c['email_chave']]; $dom = fn(string $e) => strtolower(substr((string)strrchr($e, '@'), 1));
  $pe = $quem ? (emails_ok($quem[1])[0] ?? null) : null; $resp = $pe ?? $de; $nome = $pe ? trim(preg_replace('/[<>"\x00-\x1f]+/', ' ', (string)$quem[0])) . ' – MM Administração' : 'MM Administração';
  $manda = fn(string $de) => $ms ? ms_envia($c, $de, $para, $resp, $assunto, $html, $an) : ($c['email_servico'] === 'resend'
    ? cob_http('POST', $alt ?? 'https://api.resend.com/emails', $cab, ['from' => "\"$nome\" <$de>", 'to' => $para, 'reply_to' => $resp, 'subject' => $assunto, 'html' => $html] + ($an ? ['attachments' => $an] : []))
    : cob_http('POST', $alt ?? 'https://api.mailersend.com/v1/email', $cab, ['from' => ['email' => $de, 'name' => $nome], 'to' => array_map(fn($e) => ['email' => $e], $para), 'reply_to' => ['email' => $resp], 'subject' => $assunto, 'html' => $html] + ($an ? ['attachments' => array_map(fn($a) => $a + ['disposition' => 'attachment'], $an)] : [])));
  $proprio = $pe !== null && $pe !== $de && $dom($pe) === $dom($de); [$s, $r] = $manda($proprio ? $pe : $de);
  if ($proprio && in_array($s, $ms ? [403, 404] : [400, 403, 422], true)) { error_log('[mm] remetente da equipe recusado: ' . $s . ' ' . substr($r, 0, 300)); [$s, $r] = $manda($de); }   // sai pelo endereço geral; a resposta continua indo para a pessoa
  if ($s >= 200 && $s < 300) return null;
  error_log('[mm] e-mail ' . $s . ' ' . substr($r, 0, 300)); if ($ms && $s === 401) return 'O Microsoft 365 não aceitou os códigos do portal. Confira se foram copiados certo ou se venceram'; if ($ms && in_array($s, [403, 404], true)) return "O Microsoft 365 não deixou enviar por $de. Confira a autorização dessa caixa"; return $s ? "O serviço de e-mail recusou o envio (código $s)" : 'Não consegui falar com o serviço de e-mail';
}
class AsaasErro extends Exception { public function __construct(string $m, public int $http) { parent::__construct($m); } }
function asaas(string $metodo, string $cam, ?array $corpo = null): object {
  $k = cob_chave(); if ($k === '') throw new AsaasErro('O Asaas ainda não está ligado', 0);
  $u = getenv('MM_ASAAS_URL') ?: (cob_amb() === 'real' ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3');
  [$s, $r] = cob_http($metodo, $u . $cam, ['access_token: ' . $k, 'User-Agent: PortalCondominial/1.0'], $corpo); $j = json_decode($r);
  if ($s < 200 || $s > 299 || !is_object($j)) { $m = []; foreach ((is_object($j) && is_array($j->errors ?? null)) ? $j->errors : [] as $e) $m[] = (string)($e->description ?? ''); throw new AsaasErro(mb_substr(implode('; ', array_filter($m)), 0, 400) ?: ($s === 401 ? 'O Asaas não aceitou a chave' : ($s ? "O Asaas respondeu com o código $s" : 'Não consegui falar com o Asaas')), $s); }
  return $j;
}

/* ---- dados ---- */
function cob_fin(): object { return json_decode(valor('SELECT dados FROM fin_config WHERE id = 1') ?? '{}') ?: new stdClass; }
function cob_linha(int $id): ?array { return uma('SELECT * FROM cobrancas WHERE id = ?', [$id]); }
function cob_muda(string $t, int $id, array $m): array { return junto(function () use ($t, $id, $m) { $v = uma("SELECT * FROM `$t` WHERE id = ? FOR UPDATE", [$id]) ?? throw new Recusa('Cobrança não encontrada.'); return altera($t, $v, $m); }); }
/* cadastro do condomínio, com o que a cobrança e a nota fiscal usam */
function cob_cond(string $id): array {
  $c = uma('SELECT id, nome, cnpj, endereco, bairro, dados FROM condominios WHERE id = ?', [$id]) ?? throw new Recusa('Condomínio não encontrado.'); $d = json_decode($c['dados'] ?? '{}') ?: new stdClass; unset($c['dados']);
  if (($r = trim(tx($d, 'ruanf') ?? '')) !== '') { $c['endereco'] = $r; $c['bairro'] = trim(tx($d, 'bairronf') ?? '') ?: $c['bairro']; }   // na Receita o endereço pode ser outro; o do site não muda
  return $c + ['razao' => trim(tx($d, 'razao') ?? '') ?: $c['nome'], 'cep' => preg_replace('/\D/', '', tx($d, 'cep') ?? ''), 'numero' => trim(tx($d, 'numero') ?? ''), 'd' => $d];
}
/* a rua sem o número, que vai em campo próprio: "Rua X, 88, Centro" com número 88 vira "Rua X" */
function cob_rua(array $c): string { $r = trim((string)$c['endereco']); return $c['numero'] === '' ? $r : (trim((string)preg_replace('~(?:\s*,\s*(?:n\.?\s*[º°o]?\.?\s*)?|\s+n\.?\s*[º°o]\.?\s*)' . preg_quote($c['numero'], '~') . '(?![\w]).*$~iu', '', $r), " ,") ?: $r); }
/* quem recebe. Cobrança e nota: só os responsáveis cadastrados para isso; sem ninguém, ficam seguradas (os outros e-mails do cadastro podem ser de gente de fora).
   Reembolso: sem responsável, vale o e-mail já conhecido do condomínio */
function cob_emails(string $cond, string $tipo): array {
  $d = cob_cond($cond)['d']; $l = is_array($d->receb ?? null) ? $d->receb : []; $le = fn(array $x) => emails_ok(array_map(fn($r) => tx($r, 'email') ?? '', $x)); $resp = $le($l); $fin = $le(array_filter($l, fn($r) => !empty($r->fin)));   // fin: responsável financeiro
  $f = uma('SELECT emails_reembolso, emails_cobranca FROM fin_condominios WHERE condominio_id = ?', [$cond]); $de = fn(string $c) => $f ? emails_ok(json_decode($f[$c])) : [];
  if ($tipo === 'cobranca') return $resp ?: $de('emails_cobranca');
  return $fin ?: $de('emails_reembolso') ?: $resp ?: emails_ok(tx($d, 'emailc') ?? '') ?: emails_ok($d->emCond ?? []) ?: emails_ok($d->email ?? '');
}
function cob_recebedor(object $c): array { return [['Chave Pix', tx($c, 'pix')], ['Favorecido', tx($c, 'favorecido') ?: tx($c, 'razao')], ['CNPJ', tx($c, 'cnpj')], ['Banco', tx($c, 'banco')]]; }

/* ---- boleto e Pix ---- */
function cob_cliente(array $c, array $para): string {
  $doc = preg_replace('/[^0-9A-Za-z]/', '', (string)$c['cnpj']); if ($doc === '') throw new AsaasErro('Falta o CNPJ no cadastro do condomínio', 0);
  $id = valor('SELECT cliente FROM asaas_clientes WHERE condominio_id = ? AND ambiente = ?', [$c['id'], cob_amb()]);
  if (!$id) foreach (asaas('GET', '/customers?cpfCnpj=' . rawurlencode($doc))->data ?? [] as $x) if (empty($x->deleted)) { $id = $x->id; break; }
  // os avisos saem só pelo portal: os do próprio Asaas (que são cobrados) ficam desligados. E o Asaas manda a nota sozinho ao e-mail do cliente: por isso vai o da MM, e o condomínio recebe só pelo portal
  if (cob_amb() === 'real' && !emails_ok(cob_cfg()['remetente'])) throw new AsaasErro('Informe o e-mail do remetente em Ligações automáticas', 0);
  $l = ['name' => $c['razao'], 'cpfCnpj' => $doc, 'email' => emails_ok(cob_cfg()[cob_amb() === 'real' ? 'remetente' : 'email_teste'])[0] ?? null, 'externalReference' => $c['id'], 'notificationDisabled' => true]
    + (strlen($c['cep']) === 8 ? ['postalCode' => $c['cep'], 'address' => mb_substr(cob_rua($c), 0, 200), 'addressNumber' => $c['numero'] ?: 'S/N', 'province' => (string)$c['bairro']] : []);
  $id = asaas($id ? 'PUT' : 'POST', '/customers' . ($id ? '/' . rawurlencode($id) : ''), $l)->id;
  q('INSERT INTO asaas_clientes (condominio_id, ambiente, cliente) VALUES (?,?,?) ON DUPLICATE KEY UPDATE cliente = VALUES(cliente)', [$c['id'], cob_amb(), $id]); return $id;
}
function cob_emitir(array $b): array {
  if (cob_chave() === '' || ($b['asaas_id'] !== null && $b['ambiente'] === cob_amb())) return $b;
  return cob_tranca('emitir-' . $b['id'], 20, function () use ($b) {
    $b = cob_linha((int)$b['id']); if ($b['status'] !== 'aberta' || $b['asaas_id'] !== null) return $b;
    try {
      $cli = cob_cliente(cob_cond($b['condominio_id']), cob_emails($b['condominio_id'], 'cobranca')); $ref = 'cob-' . $b['id'] . '-' . preg_replace('/\D/', '', $b['criado_em']); $p = null;
      foreach (asaas('GET', '/payments?externalReference=' . $ref)->data ?? [] as $x) if (empty($x->deleted)) { $p = $x; break; }   // já tinha saído, mas a resposta se perdeu
      $p ??= asaas('POST', '/payments', ['customer' => $cli, 'billingType' => $b['forma'], 'value' => (float)$b['valor'], 'dueDate' => $b['vencimento'], 'description' => mb_substr($b['descricao'], 0, 500), 'externalReference' => $ref,
        'interest' => ['value' => 0], 'fine' => ['value' => 0, 'type' => 'PERCENTAGE']]
        + ($b['forma'] === 'PIX' ? [] : ['daysAfterDueDateToRegistrationCancellation' => 90]));   // sem juros e sem multa, mesmo que a conta do Asaas tenha um padrão; dá para pagar até 90 dias depois do vencimento, pelo mesmo valor
      if ((float)($p->interest->value ?? 0) > 0 || (float)($p->fine->value ?? 0) > 0) { asaas('DELETE', '/payments/' . rawurlencode($p->id)); throw new AsaasErro('O Asaas colocou juros ou multa nesta cobrança. Ela foi cancelada lá e não foi enviada: confira o padrão da conta em Juros e Desconto', 0); }
      return cob_muda('cobrancas', (int)$b['id'], ['asaas_id' => $p->id, 'ambiente' => cob_amb(), 'link' => link_ok($p->invoiceUrl ?? null) ?: null, 'boleto_url' => link_ok($p->bankSlipUrl ?? null) ?: null, 'asaas_erro' => null]);
    } catch (AsaasErro $e) { cob_muda('cobrancas', (int)$b['id'], ['asaas_erro' => $e->getMessage()]); throw $e; }
  });
}
/* confere no Asaas a situação de verdade */
function cob_sincroniza(array $b): array {
  $p = asaas('GET', '/payments/' . rawurlencode((string)$b['asaas_id'])); $s = (string)($p->status ?? ''); $id = (int)$b['id'];
  if (!empty($p->deleted)) return $b['status'] === 'aberta' ? cob_muda('cobrancas', $id, ['status' => 'cancelada']) : $b;
  if (in_array($s, COB_PAGO, true) && $b['status'] === 'aberta') {
    $d = tx($p, 'clientPaymentDate') ?? tx($p, 'paymentDate') ?? tx($p, 'confirmedDate');
    cob_baixa($id, dataOk($d) ? $d : hojeSP(), (float)$p->value, ['BOLETO' => 'Boleto', 'PIX' => 'Pix', 'CREDIT_CARD' => 'Cartão'][$p->billingType ?? ''] ?? 'Asaas');
  } elseif ($s === 'REFUNDED' && $b['status'] === 'paga') cob_muda('cobrancas', $id, ['status' => 'estornada']);
  return cob_linha($id);
}
function cob_dias(string $de, string $ate): int { return (int)round((strtotime("$ate UTC") - strtotime("$de UTC")) / 86400); }
/* Lembrar hoje? Antes: todo dia a partir de $antes dias; depois do vencimento: a cada $cada dias, até pagar. */
function cob_lembrar(string $venc, string $hoje, ?string $ultimo, int $antes, int $cada): bool {
  if ($ultimo !== null && $ultimo >= $hoje) return false;
  $d = cob_dias($hoje, $venc); if ($d >= 0) return $d <= $antes;
  return $ultimo === null || $ultimo < $venc || cob_dias($ultimo, $hoje) >= $cada;
}
/* manda a fatura (com a nota fiscal, se já saiu) ou o lembrete */
function cob_manda(int $id, bool $lembrete, bool $denovo = false): array {
  return cob_tranca("fatura-$id", 20, function () use ($id, $lembrete, $denovo) {
    $b = cob_linha($id); if (!$b || $b['status'] !== 'aberta' || (!$lembrete && !$denovo && $b['email_em'])) return ['erro' => null, 'pulou' => true];
    if ($lembrete && q('INSERT IGNORE INTO cob_avisos (cobranca_id, dia) VALUES (?,?)', [$id, hojeSP()])->rowCount() === 0) return ['erro' => null, 'pulou' => true];
    $c = cob_cond($b['condominio_id']); $para = cob_emails($b['condominio_id'], 'cobranca'); $d = cob_dias(hojeSP(), $b['vencimento']); $nota = $b['nf_status'] === 'emitida'; $junto = $nota && !$b['nf_email_em'];
    $quando = match (true) { $d > 1 => "vence em $d dias", $d === 1 => 'vence amanhã', $d === 0 => 'vence hoje', $d === -1 => 'venceu ontem', default => 'venceu há ' . -$d . ' dias' }; $pagar = link_ok($b['link']);
    $tit = !$lembrete ? ($nota ? 'Nota fiscal e pedido de pagamento' : 'Pedido de pagamento') : ($d >= 0 ? "O pagamento $quando" : 'Pagamento em aberto');
    $corpo = '<p>Olá! ' . (!$lembrete ? 'Segue ' . ($nota ? 'a nota fiscal e ' : '') . 'o pedido de pagamento' : ($d >= 0 ? "Lembramos que $quando o pagamento" : "Ainda não identificamos o pagamento, que $quando,")) . ' dos serviços prestados ao condomínio <b>' . h($c['nome']) . '</b>.</p>'
      . quadro([['Referente a', $b['descricao']], ['Vencimento', br($b['vencimento'])], ['Valor', reais($b['valor'])], ['Nota fiscal nº', $nota ? $b['nf_numero'] : null], ['Cobrança nº', $b['id']]]) . ($pagar ? '' : quadro(cob_recebedor(cob_fin())))
      . ($lembrete ? '<p style="color:#45505c;font-size:14px">Se o pagamento já foi feito, desconsidere este aviso. A confirmação do banco pode levar até 1 dia útil.</p>' : '');
    // depois do vencimento o PDF antigo pode não valer mais; a página do Asaas mostra o boleto atualizado e o Pix
    $bot = $pagar ? [['Pagar: ver boleto ou Pix', $pagar]] : []; if ($pagar && $d >= 0 && $b['boleto_url']) $bot[] = ['Baixar o boleto', $b['boleto_url']]; if ($nota) $bot[] = ['Ver a nota fiscal', $b['nf_pdf']];
    $an = $junto || (!$lembrete && $nota) ? cob_pdf_nota($b) : []; $ass = ($lembrete ? ($d >= 0 ? "Lembrete: pagamento $quando" : "Pagamento em aberto: $quando") . ($b['parte'] > 0 ? " – {$b['descricao']}" : '') : ($nota ? 'Nota fiscal e pedido de pagamento' : 'Pedido de pagamento') . " – {$b['descricao']}") . " – {$c['nome']}";
    try { $erro = email($para, $ass, pagina($tit, $corpo, $bot), $an); } catch (Throwable $e) { if ($lembrete) q('DELETE FROM cob_avisos WHERE cobranca_id = ? AND dia = ?', [$id, hojeSP()]); throw $e; }
    cob_muda('cobrancas', $id, $erro ? ['email_erro' => $erro] : ['email_em' => agora(), 'email_para' => implode(', ', $para), 'email_erro' => null] + ($junto ? ['nf_email_em' => agora()] : []));
    if ($erro) { if ($lembrete) q('DELETE FROM cob_avisos WHERE cobranca_id = ? AND dia = ?', [$id, hojeSP()]); }
    else { q('INSERT IGNORE INTO cob_avisos (cobranca_id, dia) VALUES (?,?)', [$id, hojeSP()]); evento(null, $id, $lembrete ? "Lembrete enviado ($quando)" : ($nota ? 'Nota fiscal e pedido de pagamento enviados' : 'Pedido de pagamento enviado')); }
    return ['condominio' => $c['nome'], 'para' => $para, 'erro' => $erro];
  });
}
/* emite boleto/Pix, pede a nota e manda. Com a nota ligada, o e-mail espera a prefeitura liberar (ou $ja, sem esperar). */
const COB_SEM_QUEM = 'Cobrança segurada: falta cadastrar quem recebe neste condomínio';
function cob_despacha(array $b, bool $ja = false, bool $denovo = false): array {
  if (!cob_emails($b['condominio_id'], 'cobranca')) { if ($b['email_erro'] !== COB_SEM_QUEM) cob_muda('cobrancas', (int)$b['id'], ['email_erro' => COB_SEM_QUEM]); return ['condominio' => cob_cond($b['condominio_id'])['nome'], 'erro' => COB_SEM_QUEM]; }
  $b = cob_emitir($b); $id = (int)$b['id']; $nota = !empty(cob_fin()->nf->ativa) && cob_chave() !== '';
  if ($nota && !$ja) { if ($b['nf_status'] !== 'emitida' && $b['nf_status'] !== 'agendada' && ($e = cob_pedir_nota($id))) return ['condominio' => cob_cond($b['condominio_id'])['nome'], 'erro' => "A nota fiscal não foi pedida: $e"]; $b = cob_linha($id); if ($b['nf_status'] !== 'emitida') return ['erro' => null, 'espera' => true]; }
  return cob_manda($id, false, $denovo);
}
function cob_cobrar(array $ids, bool $ja): array {
  $r = [];
  foreach (array_slice($ids, 0, 100) as $id) {
    $b = cob_linha($id); if (!$b || $b['status'] !== 'aberta') continue;
    try { $r[] = cob_despacha($b, $ja, true); } catch (AsaasErro $e) { $r[] = ['condominio' => cob_cond($b['condominio_id'])['nome'], 'erro' => 'Asaas: ' . $e->getMessage()]; }
  }
  return $r;
}

/* ---- depois de pagar ---- */
/* marcada como paga na mão: tira o boleto do Asaas, para o condomínio não pagar duas vezes */
function cob_tira_boleto(int $id): void {
  $b = cob_linha($id); if (!$b || $b['status'] !== 'paga' || !$b['asaas_id'] || $b['ambiente'] !== cob_amb() || cob_chave() === '') return;
  $p = asaas('GET', '/payments/' . rawurlencode($b['asaas_id'])); if (in_array($p->status ?? '', COB_PAGO, true)) return;
  if (empty($p->deleted)) asaas('DELETE', '/payments/' . rawurlencode($b['asaas_id']));
  cob_muda('cobrancas', $id, ['asaas_id' => null, 'link' => null, 'boleto_url' => null]); evento(null, $id, 'Boleto cancelado no Asaas (pagamento recebido por fora)');
}
function cob_cancelar(int $id): ?string {
  $b = cob_linha($id); if (!$b || $b['status'] !== 'aberta') throw new Recusa('Só dá para cancelar cobrança em aberto');
  if ($b['asaas_id']) {
    if ($b['ambiente'] !== cob_amb() || cob_chave() === '') throw new Recusa('Esta fatura tem boleto no Asaas, que está desligado. Ligue o Asaas para cancelar.');
    $b = cob_sincroniza($b); if ($b['status'] === 'paga') throw new Recusa('O condomínio acabou de pagar esta fatura. Atualize a página.');
    if ($b['status'] === 'aberta') asaas('DELETE', '/payments/' . rawurlencode($b['asaas_id']));
  }
  if ($b['status'] === 'aberta') cob_muda('cobrancas', $id, ['status' => 'cancelada']);
  // a nota fiscal já pedida também precisa ser cancelada; se a prefeitura não aceitar, fica o aviso
  if ($b['nf_id'] && in_array($b['nf_status'], ['agendada', 'emitida'], true)) try { asaas('POST', '/invoices/' . rawurlencode($b['nf_id']) . '/cancel', []); } catch (AsaasErro $e) { cob_muda('cobrancas', $id, ['nf_erro' => 'A fatura foi cancelada, mas a nota não. Cancele a nota no Asaas: ' . $e->getMessage()]); return 'Fatura cancelada, mas a nota fiscal não. Cancele a nota no Asaas.'; }
  return null;
}

/* ---- nota fiscal: sai antes do pagamento, junto com o pedido (desligada até o contador passar os dados) ---- */
/* o que vai escrito na nota; a prévia da tela usa esta mesma conta */
function cob_previa_nota(array $b): array {
  $c = cob_cond($b['condominio_id']); $n = cob_fin()->nf ?? new stdClass; [$a, $m] = explode('-', $b['competencia']); if (preg_match('~–\s+(\d\d)/(\d{4})$~u', trim((string)$b['descricao']), $x)) [, $m, $a] = $x;   // a mensal traz no fim o mês do serviço
  $d = preg_replace('~\s+–\s+\d\d/\d{4}$~u', '', rtrim(trim((string)$b['descricao']), '. '));
  $mes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][(int)$m - 1] . " de $a";
  $falta = []; if (preg_replace('/[^0-9A-Za-z]/', '', (string)$c['cnpj']) === '') $falta[] = 'o CNPJ'; if (strlen($c['cep']) !== 8) $falta[] = 'o CEP'; if ($c['numero'] === '') $falta[] = 'o número do endereço'; if (!cob_emails($b['condominio_id'], 'cobranca')) $falta[] = 'quem recebe a cobrança';
  return ['texto' => $d . (preg_match('/\breferente\b/iu', $d) ? ', mês de ' : ', referente a ') . "$mes. Vencimento: " . br($b['vencimento']) . '.', 'mes' => "$m/$a", 'tomador' => $c['razao'], 'cnpj' => $c['cnpj'],
    'endereco' => implode(', ', array_filter([cob_rua($c), $c['numero'], (string)$c['bairro'], strlen($c['cep']) === 8 ? 'CEP ' . substr($c['cep'], 0, 5) . '-' . substr($c['cep'], 5) : ''])), 'valor' => (float)$b['valor'],
    'servico' => trim((tx($n, 'servico_codigo') ?? '') . ' ' . (tx($n, 'servico_nome') ?? '')), 'ligada' => !empty($n->ativa), 'falta' => $falta];
}
function cob_pedir_nota(int $id): ?string {
  return cob_tranca("nota-$id", 20, function () use ($id) {
    $b = cob_linha($id); $n = cob_fin()->nf ?? new stdClass;
    if (empty($n->ativa) || cob_chave() === '') return 'A nota fiscal automática ainda não foi ligada';
    if (!$b || !in_array($b['status'], ['aberta', 'paga'], true)) return 'Esta fatura foi cancelada'; if ($b['nf_id'] && in_array($b['nf_status'], ['agendada', 'emitida'], true)) return 'A nota desta fatura já foi pedida';
    if (cob_amb() === 'teste' && $b['ambiente'] !== 'teste') return 'No modo de teste, a nota só sai de fatura criada no teste';
    $pc = fn(string $k) => (float)(tx($n, $k) ?: 0);
    try {
      $c = cob_cond($b['condominio_id']); $pv = cob_previa_nota($b); if ($pv['falta']) throw new AsaasErro('falta ' . implode(', ', $pv['falta']) . ' no cadastro do condomínio', 0);
      $cli = cob_cliente($c, cob_emails($b['condominio_id'], 'cobranca'));
      $r = asaas('POST', '/invoices', ($b['asaas_id'] ? ['payment' => $b['asaas_id']] : ['customer' => $cli]) + ['serviceDescription' => $pv['texto'], 'observations' => 'Mês do serviço: ' . $pv['mes'], 'externalReference' => "cob-$id", 'value' => (float)$b['valor'], 'deductions' => 0, 'effectiveDate' => hojeSP()]
        + (tx($n, 'servico_id') ? ['municipalServiceId' => tx($n, 'servico_id')] : ['municipalServiceCode' => tx($n, 'servico_codigo')]) + ['municipalServiceName' => tx($n, 'servico_nome'), 'taxes' => ['retainIss' => !empty($n->reter_iss), 'iss' => $pc('iss'), 'pis' => $pc('pis'), 'cofins' => $pc('cofins'), 'csll' => $pc('csll'), 'inss' => $pc('inss'), 'ir' => $pc('ir')]]);
      cob_muda('cobrancas', $id, ['nf_id' => $r->id, 'nf_status' => 'agendada', 'nf_erro' => null, 'ambiente' => cob_amb()]);
      try { asaas('POST', '/invoices/' . rawurlencode($r->id) . '/authorize', []); } catch (AsaasErro) {}    // pede para sair já; se não der, sai no horário do Asaas
      return null;
    } catch (AsaasErro $e) { cob_muda('cobrancas', $id, ['nf_status' => 'erro', 'nf_erro' => $e->getMessage()]); return $e->getMessage(); }
  });
}
/* confere no Asaas se a nota saiu e, quando sai, manda com o pedido de pagamento */
function cob_nota(array $b): array {
  $id = (int)$b['id']; $n = asaas('GET', '/invoices/' . rawurlencode((string)$b['nf_id']));
  switch ((string)($n->status ?? '')) {
    case 'ERROR': if ($b['nf_status'] !== 'erro') cob_muda('cobrancas', $id, ['nf_status' => 'erro', 'nf_erro' => corta(tx($n, 'statusDescription') ?: 'A prefeitura recusou a nota', 500)]); break;
    case 'CANCELED': if ($b['nf_status'] !== 'cancelada') cob_muda('cobrancas', $id, ['nf_status' => 'cancelada']); break;
    case 'AUTHORIZED': $b = cob_muda('cobrancas', $id, ['nf_status' => 'emitida', 'nf_numero' => tx($n, 'number'), 'nf_pdf' => link_ok($n->pdfUrl ?? null) ?: null, 'nf_xml' => link_ok($n->xmlUrl ?? null) ?: null, 'nf_erro' => null]); if (!$b['nf_email_em']) cob_entrega_nota($b);
  }
  return cob_linha($id);
}
function cob_entrega_nota(array $b): ?string {
  if ($b['status'] === 'aberta' && !$b['email_em']) return cob_manda((int)$b['id'], false)['erro'];
  if (!in_array($b['status'], ['aberta', 'paga'], true)) return null;      // o pedido já tinha ido sem a nota: manda só a nota
  return cob_tranca("fatura-{$b['id']}", 20, function () use ($b) {
    $b = cob_linha((int)$b['id']); if ($b['nf_email_em']) return null; $c = cob_cond($b['condominio_id']);
    $erro = email(cob_emails($b['condominio_id'], 'cobranca'), 'Nota fiscal' . ($b['nf_numero'] ? " nº {$b['nf_numero']}" : '') . " – {$b['descricao']} – {$c['nome']}", pagina('Nota fiscal', '<p>Segue a nota fiscal dos serviços prestados ao condomínio <b>' . h($c['nome']) . '</b>.</p>' . quadro([['Nota fiscal nº', $b['nf_numero']], ['Referente a', $b['descricao']], ['Valor', reais($b['valor'])]]), [['Ver a nota fiscal', $b['nf_pdf']]]), cob_pdf_nota($b));
    cob_muda('cobrancas', (int)$b['id'], $erro ? ['nf_erro' => "Nota emitida, mas o e-mail não saiu: $erro"] : ['nf_email_em' => agora(), 'nf_erro' => null]); return $erro;
  });
}
/* baixa o PDF da nota para ir anexo; se não der, o e-mail vai com o link */
function cob_pdf_nota(array $b): array {
  $u = (string)$b['nf_pdf']; $host = (string)parse_url($u, PHP_URL_HOST); if (!preg_match('/(^|\.)asaas\.com$/D', $host) || link_ok($u) === '') return [];
  $c = curl_init($u); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_MAXFILESIZE => 6000000]); $r = curl_exec($c);
  return is_string($r) && str_starts_with($r, '%PDF') ? [['nota-fiscal-' . preg_replace('/\W/', '', (string)$b['nf_numero'] ?: (string)$b['id']) . '.pdf', $r]] : [];
}

/* ---- valor mensal e reajuste anual (só Administração geral) ---- */
function f_fin_indice(object $a): array {       // acumulado em 12 meses até o mês do aniversário (p_mes, aaaamm); se ele ainda não saiu, até o último publicado
  $q = preg_match('/^\d{6}$/D', (string)($a->p_mes ?? '')) ? (string)$a->p_mes : '';
  if (!Eu::admin()) negar(); $i = (string)($a->p_indice ?? ''); $mes = fn(string $m) => substr($m, 4, 2) . '/' . substr($m, 0, 4); $nao = fn() => throw new Recusa('Não consegui consultar o índice agora. Digite a porcentagem.');
  if ($i === 'IPCA' || $i === 'INPC') {
    $le = function (string $per) use ($i): array { [$s, $r] = cob_http('GET', 'https://servicodados.ibge.gov.br/api/v3/agregados/' . ($i === 'IPCA' ? "1737/periodos/$per/variaveis/2265" : "1736/periodos/$per/variaveis/2292") . '?localidades=N1[all]', []); return $s === 200 ? (array)(json_decode($r)[0]->resultados[0]->series[0]->serie ?? []) : []; };
    $l = $le('-1'); $m = (string)array_key_first($l); if ($q !== '' && $q < $m) { $l = $le($q); $m = $q; }
    if (!preg_match('/^\d{6}$/D', $m) || !is_numeric($l[$m] ?? null)) $nao(); return ['pct' => round((float)$l[$m], 2), 'ate' => $mes($m), 'fonte' => 'IBGE'];
  }
  if ($i === 'IGPM') {
    $le = function (string $x): array { [$s, $r] = cob_http('GET', "https://api.bcb.gov.br/dados/serie/bcdata.sgs.189/dados$x", []); $l = json_decode($r); return $s === 200 && is_array($l) && count($l) === 12 ? $l : []; };
    $l = $le('/ultimos/12?formato=json'); if (!$l) $nao(); $u = explode('/', (string)$l[11]->data);
    if ($q !== '' && $q < $u[2] . $u[1]) { $f1 = new DateTime(substr($q, 0, 4) . '-' . substr($q, 4) . '-01'); $l = $le('?formato=json&dataInicial=' . (clone $f1)->modify('-11 months')->format('d/m/Y') . '&dataFinal=' . $f1->format('d/m/Y')); if (!$l) $nao(); }
    $f = 1.0; foreach ($l as $x) { if (!is_numeric($x->valor ?? null)) $nao(); $f *= 1 + (float)$x->valor / 100; } return ['pct' => round(($f - 1) * 100, 2), 'ate' => substr((string)$l[11]->data, 3), 'fonte' => 'Banco Central'];
  }
  throw new Recusa('Escolha o índice.');
}
function f_fin_reajustar(object $a): array {
  if (!Eu::admin()) negar(); $pct = is_numeric($a->p_pct ?? null) ? round((float)$a->p_pct, 2) : 0.0; if ($pct === 0.0 || $pct < -50 || $pct > 100) throw new Recusa('Confira a porcentagem do reajuste.');
  return junto(function () use ($a, $pct) {
    $f = uma('SELECT * FROM fin_condominios WHERE condominio_id = ? FOR UPDATE', [(string)($a->p_cond ?? '')]); if (!$f || (float)$f['valor_mensal'] <= 0) throw new Recusa('Cadastre o valor mensal primeiro.');
    if (number_format((float)($a->p_de ?? 0), 2, '.', '') !== $f['valor_mensal']) throw new Recusa('O valor mudou enquanto a tela estava aberta. Atualize a página.');
    $sobe = fn(float $v) => round($v * (1 + $pct / 100), 2); $div = []; foreach (cob_partes($f) as $n => [$t, $v]) if ($n) $div[] = ['texto' => $t, 'valor' => $sobe($v)];     // dividida: cada parte sobe, e o total é a soma
    $para = number_format($div ? array_sum(array_column($div, 'valor')) : $sobe((float)$f['valor_mensal']), 2, '.', ''); $hoje = hojeSP();
    // guarda o aniversário do contrato, mesmo que o reajuste seja aplicado uns dias antes ou depois
    $quando = $hoje; if ($b = $f['reajuste_em'] ?? $f['entrada']) { $mais = fn(string $d) => (new DateTime($d))->modify('+1 year')->format('Y-m-d'); $p = $mais($b); while ($mais($p) <= $hoje) $p = $mais($p); if (cob_dias($hoje, $p) <= 45) $quando = $p; }
    nova('fin_reajustes', ['condominio_id' => $f['condominio_id'], 'de' => $f['valor_mensal'], 'para' => $para, 'pct' => number_format($pct, 2, '.', ''), 'indice' => $f['indice'], 'vale_de' => $quando, 'quem' => Eu::quem()]);
    return paraTela('fin_condominios', altera('fin_condominios', $f, ['valor_mensal' => $para, 'reajuste_em' => $quando] + ($div ? ['divisao' => json_encode($div, JSON_UNESCAPED_UNICODE)] : [])));
  });
}

/* ---- reembolsos ---- */
function cob_compras(array $ids, callable $f): array { return $ids ? array_values(array_filter(linhas('SELECT * FROM compras WHERE id IN (' . em($ids) . ') ORDER BY id', $ids), $f)) : []; }
function cob_lista(array $cs): string { return implode('', array_map(fn($c) => quadro([['Reembolso nº', $c['id']], ['O que foi comprado', $c['descricao']], ['Fornecedor', $c['fornecedor']], ['Nota fiscal', $c['nota_numero']], ['Data da compra', br($c['data_compra'])], ['Valor', reais($c['valor'])]]), $cs)); }
function cob_total(array $cs): string { return reais(array_sum(array_map(fn($c) => (int)round((float)$c['valor'] * 100), $cs)) / 100); }
/* um e-mail por condomínio e por pessoa que pediu, com todas as notas; $lembrete repete até pagar.
   Nota grande não fica de fora: o que passa do limite do serviço de e-mail vai em outro, numerado. */
const COB_MAX_ANEXOS = 17000000; const COB_MAX_MS = 2800000;
function cob_reembolso(array $ids, bool $lembrete = false): array {
  $g = []; foreach (cob_compras($ids, fn($c) => $c['status'] === 'solicitado') as $c) $g[$c['condominio_id'] . '|' . $c['criado_por_id']][] = $c; $r = []; @ini_set('memory_limit', '512M'); $f = cob_fin(); $area = cob_cfg()['site'] . '/condominio/';
  foreach ($g as $cs) {
    $cid = $cs[0]['condominio_id']; $quem = $cs[0]['criado_por_id'] ? uma('SELECT nome, email FROM equipe WHERE user_id = ?', [$cs[0]['criado_por_id']]) : null; $quem = $quem ? [$quem['nome'], $quem['email']] : null;
    $c = cob_cond((string)$cid); $para = cob_emails((string)$cid, 'reembolso'); $dev = ''; foreach ($cs as $x) $dev = $dev ?: (string)$x['devolvido_motivo']; $lotes = [[]]; $tam = 0; $falta = null; $ii = array_column($cs, 'id');
    foreach (linhas("SELECT caminho, nome FROM fin_anexos WHERE tipo IN ('nota','solicitacao') AND compra_id IN (" . em($ii) . ') ORDER BY id', $ii) as $a) { $p = caminho('financeiro', $a['caminho']); if (!is_file($p)) { $falta = $a['nome']; continue; } if ($tam && $tam + filesize($p) > (cob_cfg()['email_servico'] === 'microsoft' ? COB_MAX_MS : COB_MAX_ANEXOS)) { $lotes[] = []; $tam = 0; } $tam += filesize($p); $lotes[array_key_last($lotes)][] = [$a['nome'], $p]; }
    $an = fn(array $l) => array_map(fn($x) => [$x[0], (string)file_get_contents($x[1])], $l); $nl = count($lotes); $parte = fn(int $i) => $nl > 1 ? ' (' . ($i + 1) . " de $nl)" : '';
    $tit = $lembrete ? 'Lembrete: reembolso em aberto' : 'Solicitação de reembolso'; $q = count($cs) > 1 ? 'as despesas abaixo' : 'a despesa abaixo';
    $erro = $falta !== null ? "O arquivo \"$falta\" não foi encontrado. Anexe a nota de novo" : email($para, $ass = "$tit – {$c['nome']} – " . cob_total($cs) . $parte(0), pagina($tit, '<p>Olá! ' . ($lembrete ? 'Ainda não identificamos o reembolso d' . $q . ', que a MM Administração pagou em nome do condomínio <b>' . h($c['nome']) . '</b>.' : 'A MM Administração pagou ' . $q . ' em nome do condomínio <b>' . h($c['nome']) . '</b> e solicita o reembolso.') . '</p>' . ($dev !== '' ? '<p style="background:#fff4e5;padding:10px;border-radius:8px"><b>Sobre o comprovante anterior:</b> ' . h($dev) . '</p>' : '')
      . cob_lista($cs) . '<p style="font-size:18px">Total: <b>' . cob_total($cs) . '</b></p>' . quadro(cob_recebedor($f)) . '<p>Depois de pagar, entre na área do condomínio e anexe o comprovante. As notas fiscais seguem anexas' . ($nl > 1 ? ", divididas em $nl e-mails," : '') . ' e também ficam guardadas lá.</p>' . ($quem ? '<p>Pedido feito por <b>' . h($quem[0]) . '</b>, da MM Administração. Para falar com essa pessoa, é só responder este e-mail.</p>' : '') . ($lembrete ? '<p style="color:#45505c;font-size:14px">Se já pagou, envie o comprovante pela área do condomínio: os lembretes param assim que ele chega.</p>' : ''), [['Abrir a área do condomínio', $area]]), $an($lotes[0]), $quem);
    for ($i = 1; !$erro && $i < $nl; $i++) $erro = email($para, substr($ass, 0, -strlen($parte(0))) . $parte($i), pagina('Mais notas fiscais deste pedido', '<p>Continuação do pedido de reembolso do condomínio <b>' . h($c['nome']) . '</b>, total de <b>' . cob_total($cs) . '</b>. Seguem as outras notas fiscais.</p>'), $an($lotes[$i]), $quem);
    foreach ($cs as $x) cob_muda('compras', (int)$x['id'], $erro ? ['email_erro' => $erro] : ['email_em' => agora(), 'email_para' => (cob_cfg()['modo'] === 'teste' ? '[teste] ' : '') . implode(', ', $para), 'email_erro' => null]);
    if (!$erro) foreach ($cs as $x) evento((int)$x['id'], null, $lembrete ? 'Lembrete enviado ao condomínio' : 'E-mail enviado ao condomínio');
    $r[] = ['condominio' => $c['nome'], 'para' => $para, 'erro' => $erro];
  }
  return $r;
}
/* lembra a cada X dias, até o condomínio anexar o comprovante (em conferência) ou pedir revisão. Cada pessoa da equipe lembra dos próprios pedidos: um e-mail por dia, com tudo o que está em aberto. */
function cob_lembra_reembolsos(int $cada, int &$feitos, int &$problemas): void {
  $hoje = hojeSP(); $dia = fn(string $t) => (new DateTime($t, new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('America/Sao_Paulo'))->format('Y-m-d');
  foreach (array_column(linhas("SELECT DISTINCT condominio_id FROM compras WHERE status = 'solicitado'"), 'condominio_id') as $cid) foreach (array_column(linhas("SELECT DISTINCT criado_por_id FROM compras WHERE status = 'solicitado' AND condominio_id = ?", [$cid]), 'criado_por_id') as $pes) try {
    cob_tranca('reemb-' . md5($cid), 0, function () use ($cid, $pes, $cada, $hoje, $dia, &$feitos, &$problemas) {
      // entra quem já foi avisado e quem teve falha no envio; pedido feito com o envio desligado ou em teste espera alguém mandar
      $cs = array_filter(linhas("SELECT * FROM compras WHERE status = 'solicitado' AND condominio_id = ? AND criado_por_id <=> ?", [$cid, $pes]), fn($c) => $c['email_em'] !== null || ($c['email_erro'] !== null && !in_array($c['email_erro'], [COB_DESLIGADO, COB_ERA_TESTE], true)));
      $vence = false; $avisado = false;
      foreach ($cs as $c) { if ($c['email_em'] === null) { $vence = true; continue; } $d = $dia($c['email_em']); $avisado = true; if ($d >= $hoje) return; if (cob_dias($d, $hoje) >= $cada) $vence = true; }
      if ($vence) foreach (cob_reembolso(array_map(fn($c) => (int)$c['id'], array_values($cs)), $avisado) as $r) $r['erro'] ? $problemas++ : $feitos++;
    });
  } catch (Throwable $e) { $problemas++; error_log("[mm] reembolso $cid: " . $e->getMessage()); }
}
function cob_devolutiva(array $ids): array {
  $cs = cob_compras($ids, fn($c) => Eu::meuCond($c['condominio_id']) && in_array($c['status'], ['em_conferencia', 'contestado'], true)); if (!$cs) return [];
  $c = cob_cond($cs[0]['condominio_id']); $rev = $cs[0]['status'] === 'contestado';
  $quem = array_filter(array_unique(array_column($cs, 'criado_por_id'))); $quem = $quem ? array_column(linhas('SELECT email FROM equipe WHERE user_id IN (' . em($quem) . ')', array_values($quem)), 'email') : [];    // avisa também quem pediu
  $erro = email(emails_ok([...emails_ok(cob_fin()->email_avisos ?? []), ...$quem]), $rev ? "Condomínio pediu revisão – {$c['nome']}" : "Devolutiva de reembolso – {$c['nome']} – " . cob_total($cs), pagina($rev ? 'O condomínio pediu revisão' : 'Pagamento informado: falta conferir', '<p><b>' . h($c['nome']) . '</b> ' . ($rev ? 'pediu revisão desta despesa: ' . h($cs[0]['contestacao']) : 'informou o pagamento e anexou o comprovante.') . '</p>' . cob_lista($cs) . '<p>Total: <b>' . cob_total($cs) . '</b></p>', [['Conferir no painel', cob_cfg()['site'] . '/#painel-financeiro']]));
  return [['erro' => $erro]];
}
function cob_aviso_baixa(int $id): array {
  $c = uma("SELECT * FROM compras WHERE id = ? AND status = 'reembolsado'", [$id]); if (!$c) return []; $k = cob_cond($c['condominio_id']); $para = cob_emails($k['id'], 'reembolso');
  return [['para' => $para, 'erro' => email($para, "Reembolso confirmado – {$k['nome']} – " . reais($c['valor']), pagina('Reembolso confirmado', '<p>Recebemos o reembolso do condomínio <b>' . h($k['nome']) . '</b>. Obrigado!</p>' . cob_lista([$c]), [['Ver na área do condomínio', cob_cfg()['site'] . '/condominio/']]))]];
}

/* ---- ajustes (só Administração geral) ---- */
function cob_estado(): array {
  $c = cob_cfg(); $a = cob_amb();
  return ['ok' => true, 'email' => $c['modo'] !== 'desligado' && cob_email_ok($c), 'asaas' => cob_chave() !== '', 'teste' => $a === 'teste', 'webhook' => (bool)$c["aviso_$a"],
    'tem' => ['email' => $c['email_chave'] !== '', 'ms_segredo' => $c['ms_segredo'] !== '', 'asaas_teste' => $c['asaas_teste'] !== '', 'asaas_real' => $c['asaas_real'] !== '']] + array_intersect_key($c, array_flip(['modo', 'auto', 'auto_reemb', 'antes', 'cada', 'email_servico', 'ms_locatario', 'ms_aplicativo', 'remetente', 'email_teste']));
}
function cob_ajustar(object $p): array {
  if (!Eu::admin()) negar(); $v = cob_cfg(); $m = []; $t = fn(string $k) => trim((string)(tx($p, $k) ?? ''));
  foreach (['antes' => [1, 15], 'cada' => [1, 30]] as $k => [$a, $b]) if (isset($p->$k)) { $n = (int)$t($k); if ($n < $a || $n > $b) throw new Recusa('Confira os dias dos lembretes.'); $m[$k] = $n; }
  foreach (['remetente' => 'do remetente', 'email_teste' => 'dos testes'] as $k => $n) if (isset($p->$k)) { $e = emails_ok($t($k)); if ($t($k) !== '' && count($e) !== 1) throw new Recusa("Confira o e-mail $n."); $m[$k] = $e[0] ?? ''; }
  if (isset($p->email_servico)) $m['email_servico'] = in_array($t('email_servico'), ['microsoft', 'resend'], true) ? $t('email_servico') : 'mailersend'; foreach (['auto', 'auto_reemb'] as $k) if (isset($p->$k)) $m[$k] = $p->$k === true;
  foreach (['teste' => '$aact_hmlg_', 'real' => '$aact_prod_'] as $a => $ini) if ($t("asaas_$a") !== '') { if (!str_starts_with($t("asaas_$a"), $ini) || !preg_match('/^[\x21-\x7e]{20,400}$/D', $t("asaas_$a"))) throw new Recusa($a === 'real' ? 'Esta não é uma chave da conta real do Asaas.' : 'Esta não é uma chave do ambiente de testes do Asaas.'); $m["asaas_$a"] = $t("asaas_$a"); if ($m["asaas_$a"] !== $v["asaas_$a"]) $m["aviso_$a"] = false; }
  foreach (['ms_locatario' => 'do diretório (locatário)', 'ms_aplicativo' => 'do aplicativo (cliente)'] as $k => $n) if ($t($k) !== '') { if (!preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iD', $t($k))) throw new Recusa("Confira o código $n do Microsoft 365."); $m[$k] = strtolower($t($k)); }
  if ($t('ms_segredo') !== '') { if (preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iD', $t('ms_segredo'))) throw new Recusa('Esse é o número do segredo. Copie o que está na coluna "Valor".'); if (!preg_match('/^[\x21-\x7e]{20,200}$/D', $t('ms_segredo'))) throw new Recusa('Confira o segredo do Microsoft 365.'); $m['ms_segredo'] = $t('ms_segredo'); }
  if ($t('email_chave') !== '') { if (!preg_match('/^[\x21-\x7e]{10,400}$/D', $t('email_chave'))) throw new Recusa('Confira a chave do serviço de e-mail.'); $m['email_chave'] = $t('email_chave'); }
  if (isset($p->modo)) { if (!in_array($t('modo'), ['desligado', 'teste', 'real'], true)) throw new Recusa('Pedido inválido.'); $m['modo'] = $t('modo'); }
  // o segredo do Microsoft 365 colado no campo do outro serviço vai para o lugar certo (ele tem um formato próprio)
  $msg = fn(string $x) => (bool)preg_match('/^[A-Za-z0-9_.~-]{3}\dQ~[A-Za-z0-9_.~-]{30,40}$/D', $x); $ch = $m['email_chave'] ?? $v['email_chave'];
  if ($msg($ch)) { $m['email_chave'] = ''; if (!isset($m['ms_segredo'])) $m['ms_segredo'] = $ch; $m['email_servico'] = 'microsoft'; }
  $n = array_merge($v, $m);
  if (($n['modo'] === 'teste' || ($n['modo'] === 'real' && $n['auto'])) && !cob_email_ok($n)) throw new Recusa($n['email_servico'] === 'microsoft' ? 'Para ligar, faltam os códigos do Microsoft 365 ou o e-mail do remetente.' : 'Para ligar, falta a chave do serviço de e-mail e o e-mail do remetente.');
  if ($n['modo'] === 'teste' && $n['email_teste'] === '') throw new Recusa('Informe o e-mail que recebe os testes.');
  if ($n['auto'] && $n['modo'] !== 'desligado' && $n['asaas_' . ($n['modo'] === 'real' ? 'real' : 'teste')] === '') throw new Recusa('Para a cobrança automática, falta a chave do Asaas' . ($n['modo'] === 'teste' ? ' de testes.' : '.'));
  $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? '')); if (preg_match('/^((www\.)?mmadministracao\.com\.br|[a-z0-9-]+\.hostingersite\.com)$/D', $host)) $m['site'] = 'https://' . ($host === 'mmadministracao.com.br' ? 'www.' . $host : $host);
  if (isset($m['site']) && $m['site'] !== $v['site']) $m['aviso_teste'] = $m['aviso_real'] = false;      // o portal mudou de endereço: o Asaas precisa avisar no novo
  cob_grava($m); $mudou = []; foreach ($m as $k => $x) if ($x !== $v[$k]) $mudou[$k] = preg_match('/^(email_chave|ms_segredo|asaas_|webhook_)/', $k) ? '(chave trocada)' : $v[$k];
  if ($mudou) q("INSERT INTO historico (tabela, operacao, antes, quem, quem_email) VALUES ('cobranca', 'UPDATE', ?, ?, ?)", [js($mudou), Eu::id(), Eu::equipe()['email']]);
  if ($v['modo'] === 'teste') q("UPDATE compras SET email_em = NULL, email_para = NULL, email_erro = ? WHERE status = 'solicitado' AND email_para LIKE '[teste]%' AND ? <> 'teste'", [COB_ERA_TESTE, $n['modo']]);
  if ($v['modo'] === 'teste' && $n['modo'] === 'real')      // as faturas de teste não se misturam com as de verdade
    foreach (linhas("SELECT id FROM cobrancas WHERE ambiente = 'teste' AND status IN ('aberta','paga','estornada')") as $x) { cob_muda('cobrancas', (int)$x['id'], ['status' => 'cancelada']); evento(null, (int)$x['id'], 'Fatura de teste encerrada'); }
  $av = null; if (cob_chave() !== '' && !cob_cfg()['aviso_' . cob_amb()]) try { cob_ligar_aviso(); } catch (AsaasErro $e) { $av = 'Ajustes salvos, mas o Asaas respondeu: ' . $e->getMessage(); }
  return cob_estado() + ['aviso' => $av];
}
/* cadastra no Asaas o endereço que recebe o aviso de pagamento */
function cob_ligar_aviso(): void {
  $a = cob_amb(); $c = cob_cfg(); $url = $c['site'] . '/api/asaas.php'; $tk = bin2hex(random_bytes(32)); $id = null;
  foreach (asaas('GET', '/webhooks')->data ?? [] as $w) if (($w->url ?? '') === $url || ($w->name ?? '') === 'Portal MM') $id = $w->id;
  $corpo = ['name' => 'Portal MM', 'url' => $url, 'email' => emails_ok(cob_fin()->email_avisos ?? [])[0] ?? $c['remetente'], 'enabled' => true, 'interrupted' => false, 'apiVersion' => 3, 'authToken' => $tk, 'sendType' => 'SEQUENTIALLY',
    'events' => ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_REFUNDED', 'PAYMENT_DELETED', 'INVOICE_AUTHORIZED', 'INVOICE_ERROR', 'INVOICE_CANCELED']];
  cob_grava(["webhook_$a" => $tk]); asaas($id ? 'PUT' : 'POST', '/webhooks' . ($id ? '/' . rawurlencode($id) : ''), $corpo); cob_grava(["aviso_$a" => true]);
}

/* ---- o que a tela pode pedir ---- */
function cob_acao(object $p): array {
  exigeSessao(); $a = (string)($p->acao ?? ''); $ids = array_slice(ids($p->ids ?? []), 0, 200); $id = ids([$p->id ?? 0])[0];
  if ($a === 'avisar_devolutiva') return ['ok' => true, 'envios' => cob_devolutiva($ids)];
  if (!Eu::papel()) negar('sem permissão'); $ad = Eu::admin();
  if ($a === 'estado') return $ad ? cob_estado() : array_intersect_key(cob_estado(), array_flip(['ok', 'email', 'modo', 'cada', 'auto_reemb']));
  if ($a === 'enviar_reembolso') {      // a equipe manda só os próprios pedidos
    if (!Eu::fin()) $ids = array_map(fn($c) => (int)$c['id'], cob_compras($ids, fn($c) => $c['criado_por_id'] === Eu::id()));
    if (cob_cfg()['modo'] === 'desligado') { foreach (cob_compras($ids, fn($c) => $c['status'] === 'solicitado') as $c) cob_muda('compras', (int)$c['id'], ['email_erro' => COB_DESLIGADO]); return ['erro' => COB_DESLIGADO]; }
    set_time_limit(280); return ['ok' => true, 'envios' => cob_reembolso($ids)];
  }
  if ($a === 'avisar_baixa') { if (!Eu::fin()) negar('sem permissão'); return cob_cfg()['modo'] === 'desligado' ? ['erro' => COB_DESLIGADO] : ['ok' => true, 'envios' => cob_aviso_baixa($id)]; }
  if (!$ad) negar('sem permissão');
  if ($a === 'ajustar') return cob_ajustar($p);
  if ($a === 'nova_senha') {
    $u = (string)($p->user_id ?? ''); $s = (string)($p->senha ?? '');
    if (valor('SELECT 1 FROM fin_acessos WHERE user_id = ? LIMIT 1', [$u]) === null || valor('SELECT 1 FROM equipe WHERE user_id = ?', [$u]) !== null) throw new Recusa('Acesso não encontrado');
    if (mb_strlen($s) < 8 || strlen($s) > 72) throw new Recusa('A senha precisa ter de 8 a 72 caracteres');
    q('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [password_hash($s, PASSWORD_BCRYPT, ['cost' => 11]), $u]); q('DELETE FROM sessoes WHERE user_id = ?', [$u]); return ['ok' => true];
  }
  if ($a === 'previa_nota') return ['ok' => true] + cob_previa_nota(cob_linha($id) ?? throw new Recusa('Cobrança não encontrada.'));
  if ($a === 'cancelar_cobranca') return ['ok' => true, 'aviso' => cob_cancelar($id)];
  if (cob_cfg()['modo'] === 'desligado') return ['erro' => COB_DESLIGADO];
  set_time_limit(280);
  switch ($a) {
    case 'cobrar': return ['ok' => true, 'envios' => cob_cobrar($ids, ($p->ja ?? null) === true)];
    case 'pagou': try { cob_tira_boleto($id); return ['ok' => true]; } catch (AsaasErro $e) { return ['erro' => 'O boleto não foi cancelado no Asaas: ' . $e->getMessage()]; }
    case 'nf': $b = cob_linha($id); if ($b && $b['nf_id'] && in_array($b['nf_status'], ['agendada', 'emitida'], true)) { $b = cob_nota($b); return ['ok' => true, 'erro' => $b['nf_erro'], 'situacao' => $b['nf_status']]; } $e = cob_pedir_nota($id); return ['ok' => !$e, 'erro' => $e];
    case 'testar_email': $e = email([cob_cfg()['email_teste'] ?: (string)Eu::equipe()['email']], 'Teste de envio do portal', pagina('O envio está funcionando', '<p>Este é um teste do financeiro do portal da MM Administração.</p>')); return ['ok' => !$e, 'erro' => $e];
  }
  throw new Recusa('Pedido inválido.');
}

/* ---- rotina (tarefa agendada): gera, pede a nota, manda e lembra ---- */
function cob_rotina(): string {
  $c = cob_cfg(true); if ($c['modo'] === 'desligado') return 'envios automáticos desligados';
  $hora = (int)hojeSP('G'); if ($hora < 8 || $hora > 19) return 'fora do horário de envio'; $hoje = hojeSP(); $amb = cob_amb(); $fr = $pr = 0;
  if ($c['auto_reemb']) cob_lembra_reembolsos($c['cada'], $fr, $pr); $tr = "reembolsos: $fr lembretes, $pr problemas";
  if (!$c['auto'] || cob_chave() === '') return "$tr; cobrança automática desligada"; return "$tr; " .
  cob_tranca('rotina', 0, function () use ($c, $hoje, $amb) {
    $n = ['geradas' => 0, 'enviadas' => 0, 'notas' => 0, 'lembretes' => 0, 'pagas' => 0, 'problemas' => 0];
    $vez = function (int $id, callable $f) use (&$n) { try { $f(); } catch (Throwable $e) { $n['problemas']++; if (!$e instanceof AsaasErro) error_log("[mm] cobrança $id: " . $e->getMessage()); } };
    foreach (linhas('SELECT * FROM fin_condominios WHERE ativo = 1 AND valor_mensal > 0') as $f) $vez(0, function () use ($f, $hoje, $amb, &$n) {
      $v = substr($hoje, 0, 8) . sprintf('%02d', $f['dia_vencimento']); if ($v < $hoje) $v = (new DateTime(substr($hoje, 0, 8) . '01'))->modify('+1 month')->format('Y-m-') . sprintf('%02d', $f['dia_vencimento']);
      // se alguém cancelou a fatura do mês, ela não volta sozinha (as de teste não contam)
      if (cob_dias($hoje, $v) > $f['dias_envio'] || cob_antes_de_entrar($f, substr($v, 0, 7))) return;
      $n['geradas'] += count(junto(fn() => cob_do_mes($f, substr($v, 0, 7), $v, "NOT (status = 'cancelada' AND ambiente <=> 'teste' AND ? = 'real')", [$amb])));
    });
    // notas pedidas: confere se saíram (o aviso do Asaas pode ter se perdido) e entrega
    foreach (linhas("SELECT * FROM cobrancas WHERE nf_id IS NOT NULL AND ambiente = ? AND status IN ('aberta','paga') AND (nf_status = 'agendada' OR (nf_status = 'emitida' AND nf_email_em IS NULL)) AND criado_em > UTC_TIMESTAMP(3) - INTERVAL 90 DAY", [$amb]) as $b) $vez((int)$b['id'], function () use ($b, &$n) { if (cob_nota($b)['nf_email_em']) $n['notas']++; });
    // primeira vez: boleto, nota e e-mail. Quem já recebeu a fatura por outro caminho fica de fora; nota com erro espera alguém corrigir
    foreach (linhas("SELECT b.* FROM cobrancas b JOIN fin_condominios f ON f.condominio_id = b.condominio_id WHERE b.status = 'aberta' AND b.mensal = 1 AND b.email_em IS NULL AND b.lembretes = 1 AND b.nf_status IS NULL AND b.vencimento BETWEEN ? AND ? + INTERVAL f.dias_envio DAY ORDER BY b.id", [$hoje, $hoje]) as $b) $vez((int)$b['id'], function () use ($b, &$n) { $r = cob_despacha($b); if ($r['erro']) $n['problemas']++; elseif (empty($r['espera']) && empty($r['pulou'])) $n['enviadas']++; });
    foreach (linhas("SELECT b.*, (SELECT MAX(dia) FROM cob_avisos a WHERE a.cobranca_id = b.id) AS ultimo FROM cobrancas b WHERE b.status = 'aberta' AND b.ambiente = ? AND b.asaas_id IS NOT NULL AND b.vencimento <= ? ORDER BY b.vencimento, b.id", [$amb, diaSP($c['antes'])]) as $b) $vez((int)$b['id'], function () use ($b, $hoje, $c, &$n) {
      if (!cob_lembrar($b['vencimento'], $hoje, $b['ultimo'], $c['antes'], $c['cada'])) return;
      $b = cob_sincroniza($b); if ($b['status'] === 'paga') { $n['pagas']++; return; } if ($b['status'] !== 'aberta' || !$b['lembretes'] || !$b['email_em']) return;   // sem o primeiro pedido (esperando a nota, por exemplo) não há o que lembrar; e nunca cobra quem acabou de pagar
      cob_manda((int)$b['id'], true)['erro'] ? $n['problemas']++ : $n['lembretes']++;
    });
    q('DELETE FROM asaas_avisos WHERE quando < UTC_TIMESTAMP(3) - INTERVAL 60 DAY');
    return 'cobrança: ' . implode(', ', array_map(fn($k) => "$n[$k] $k", array_keys($n)));
  });
}
