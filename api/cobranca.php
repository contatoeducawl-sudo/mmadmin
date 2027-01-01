<?php
declare(strict_types=1);
/* Cobrança: e-mails do financeiro, boleto/Pix no Asaas, lembretes até pagar, recibo e nota fiscal.
   Tudo nasce DESLIGADO. Modos: desligado · teste (Asaas de testes, todo e-mail vai só para o e-mail de teste) · real.
   As chaves ficam em mm-privado/cobranca.json, fora da pasta pública; a tela grava, mas nunca lê de volta. */
require_once __DIR__ . '/recibo.php';
const COB_PADRAO = ['modo' => 'desligado', 'auto' => false, 'antes' => 3, 'cada' => 2, 'gerar' => 10, 'email_servico' => 'mailersend', 'email_chave' => '', 'remetente' => '', 'email_teste' => '',
  'asaas_teste' => '', 'asaas_real' => '', 'webhook_teste' => '', 'webhook_real' => '', 'aviso_teste' => false, 'aviso_real' => false, 'site' => 'https://www.mmadministracao.com.br'];
const COB_DESLIGADO = 'O envio automático ainda não está ligado';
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
  curl_setopt_array($c, [CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $seg, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_HTTPHEADER => [...$cab, 'Content-Type: application/json', 'Accept: application/json']] + ($corpo === null ? [] : [CURLOPT_POSTFIELDS => js($corpo)]));
  $r = curl_exec($c); return [(int)curl_getinfo($c, CURLINFO_RESPONSE_CODE), $r === false ? '' : (string)$r];
}
/* manda o e-mail; devolve nulo se saiu ou o motivo de não ter saído. Anexos: [nome, conteúdo] */
function email(array $para, string $assunto, string $html, array $anexos = []): ?string {
  $c = cob_cfg(); if ($c['modo'] === 'desligado') return COB_DESLIGADO;
  $para = emails_ok($para); if (!$para) return 'Sem e-mail cadastrado para este condomínio';
  if ($c['modo'] === 'teste') {          // em teste, nenhum condomínio recebe nada
    $html = preg_replace('/<h1 /', '<p style="background:#fff4e5;padding:10px;border-radius:8px;margin-top:0"><b>Teste.</b> Quando estiver valendo, este e-mail vai para: ' . h(implode(', ', $para)) . '</p><h1 ', $html, 1);
    $assunto = '[TESTE] ' . $assunto; $para = emails_ok($c['email_teste']); if (!$para) return 'Falta o e-mail que recebe os testes';
  }
  $de = emails_ok($c['remetente'])[0] ?? ''; if ($de === '' || $c['email_chave'] === '') return 'O serviço de e-mail ainda não foi configurado';
  $assunto = mb_substr(preg_replace('/\s+/u', ' ', $assunto), 0, 200); $an = array_map(fn($a) => ['filename' => $a[0], 'content' => base64_encode($a[1])], $anexos);
  $alt = getenv('MM_EMAIL_URL') ?: null; $cab = ['Authorization: Bearer ' . $c['email_chave']];
  [$s, $r] = $c['email_servico'] === 'resend'
    ? cob_http('POST', $alt ?? 'https://api.resend.com/emails', $cab, ['from' => "MM Administração <$de>", 'to' => $para, 'reply_to' => $de, 'subject' => $assunto, 'html' => $html] + ($an ? ['attachments' => $an] : []))
    : cob_http('POST', $alt ?? 'https://api.mailersend.com/v1/email', $cab, ['from' => ['email' => $de, 'name' => 'MM Administração'], 'to' => array_map(fn($e) => ['email' => $e], $para), 'reply_to' => ['email' => $de], 'subject' => $assunto, 'html' => $html] + ($an ? ['attachments' => array_map(fn($a) => $a + ['disposition' => 'attachment'], $an)] : []));
  if ($s >= 200 && $s < 300) return null;
  error_log('[mm] e-mail ' . $s . ' ' . substr($r, 0, 300)); return $s ? "O serviço de e-mail recusou o envio (código $s)" : 'Não consegui falar com o serviço de e-mail';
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
function cob_cond(string $id): array { return uma('SELECT id, nome, cnpj FROM condominios WHERE id = ?', [$id]) ?? throw new Recusa('Condomínio não encontrado.'); }
function cob_emails(string $cond, string $tipo): array {
  $f = uma('SELECT emails_reembolso, emails_cobranca FROM fin_condominios WHERE condominio_id = ?', [$cond]);
  if ($f) foreach ($tipo === 'cobranca' ? ['emails_cobranca', 'emails_reembolso'] : ['emails_reembolso'] as $c) if ($l = emails_ok(json_decode($f[$c]))) return $l;
  $d = json_decode(valor('SELECT dados FROM condominios WHERE id = ?', [$cond]) ?? '{}'); return emails_ok($d->emCond ?? []) ?: emails_ok($d->email ?? '');
}
function cob_recebedor(object $c): array { return [['Chave Pix', tx($c, 'pix')], ['Favorecido', tx($c, 'favorecido') ?: tx($c, 'razao')], ['CNPJ', tx($c, 'cnpj')], ['Banco', tx($c, 'banco')]]; }

/* ---- boleto e Pix ---- */
function cob_cliente(array $c, array $para): string {
  $id = valor('SELECT cliente FROM asaas_clientes WHERE condominio_id = ? AND ambiente = ?', [$c['id'], cob_amb()]); if ($id) return $id;
  $doc = preg_replace('/[^0-9A-Za-z]/', '', (string)$c['cnpj']); if ($doc === '') throw new AsaasErro('Falta o CNPJ no cadastro do condomínio', 0);
  $ja = asaas('GET', '/customers?cpfCnpj=' . rawurlencode($doc)); $id = null; foreach ($ja->data ?? [] as $x) if (empty($x->deleted)) { $id = $x->id; break; }
  // os avisos saem só pelo portal: os do próprio Asaas (que são cobrados) ficam desligados
  if ($id) asaas('PUT', '/customers/' . rawurlencode($id), ['notificationDisabled' => true]);
  else $id = asaas('POST', '/customers', ['name' => $c['nome'], 'cpfCnpj' => $doc, 'email' => cob_amb() === 'real' ? ($para[0] ?? null) : (emails_ok(cob_cfg()['email_teste'])[0] ?? null), 'externalReference' => $c['id'], 'notificationDisabled' => true])->id;
  q('INSERT INTO asaas_clientes (condominio_id, ambiente, cliente) VALUES (?,?,?) ON DUPLICATE KEY UPDATE cliente = VALUES(cliente)', [$c['id'], cob_amb(), $id]); return $id;
}
function cob_emitir(array $b): array {
  if (cob_chave() === '' || ($b['asaas_id'] !== null && $b['ambiente'] === cob_amb())) return $b;
  return cob_tranca('emitir-' . $b['id'], 20, function () use ($b) {
    $b = cob_linha((int)$b['id']); if ($b['status'] !== 'aberta' || $b['asaas_id'] !== null) return $b;
    try {
      $cli = cob_cliente(cob_cond($b['condominio_id']), cob_emails($b['condominio_id'], 'cobranca')); $ref = 'cob-' . $b['id'] . '-' . preg_replace('/\D/', '', $b['criado_em']); $p = null;
      foreach (asaas('GET', '/payments?externalReference=' . $ref)->data ?? [] as $x) if (empty($x->deleted)) { $p = $x; break; }   // já tinha saído, mas a resposta se perdeu
      $p ??= asaas('POST', '/payments', ['customer' => $cli, 'billingType' => $b['forma'], 'value' => (float)$b['valor'], 'dueDate' => $b['vencimento'], 'description' => mb_substr($b['descricao'], 0, 500), 'externalReference' => $ref]);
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
/* manda a fatura ou o lembrete */
function cob_manda(array $b, bool $lembrete): array {
  $c = cob_cond($b['condominio_id']); $para = cob_emails($b['condominio_id'], 'cobranca'); $f = cob_fin(); $d = cob_dias(hojeSP(), $b['vencimento']); $id = (int)$b['id'];
  $quando = match (true) { $d > 1 => "vence em $d dias", $d === 1 => 'vence amanhã', $d === 0 => 'vence hoje', $d === -1 => 'venceu ontem', default => 'venceu há ' . -$d . ' dias' };
  $tit = !$lembrete ? 'Fatura de serviços' : ($d >= 0 ? "Sua fatura $quando" : 'Fatura em aberto'); $pagar = link_ok($b['link']);
  $corpo = '<p>Olá! ' . (!$lembrete ? 'Segue a fatura' : ($d >= 0 ? "Lembramos que $quando a fatura" : "Ainda não identificamos o pagamento da fatura que $quando,")) . ' dos serviços prestados ao condomínio <b>' . h($c['nome']) . '</b>.</p>'
    . quadro([['Fatura nº', $b['id']], ['Referente a', $b['descricao']], ['Vencimento', br($b['vencimento'])], ['Valor', reais($b['valor'])]]) . ($pagar ? '' : quadro(cob_recebedor($f)))
    . '<p>Assim que o pagamento for confirmado, enviamos o recibo.</p>' . ($lembrete ? '<p style="color:#45505c;font-size:14px">Se o pagamento já foi feito, desconsidere este aviso. A confirmação do banco pode levar até 1 dia útil.</p>' : '');
  // depois do vencimento o PDF antigo pode não valer mais; a página do Asaas mostra o boleto atualizado e o Pix
  $bot = $pagar ? [['Pagar: ver boleto ou Pix', $pagar]] : []; if ($pagar && $d >= 0 && $b['boleto_url']) $bot[] = ['Baixar o boleto', $b['boleto_url']];
  $erro = email($para, $lembrete ? ($d >= 0 ? "Lembrete: fatura $quando" : "Fatura em aberto: $quando") . ' – ' . $c['nome'] : "Fatura {$b['descricao']} – {$c['nome']}", pagina($tit, $corpo, $bot));
  $b = cob_muda('cobrancas', $id, $erro ? ['email_erro' => $erro] : ['email_em' => agora(), 'email_para' => implode(', ', $para), 'email_erro' => null]);
  if (!$erro) { q('INSERT IGNORE INTO cob_avisos (cobranca_id, dia) VALUES (?,?)', [$id, hojeSP()]); evento(null, $id, $lembrete ? "Lembrete enviado ($quando)" : 'Fatura enviada por e-mail'); }
  return ['condominio' => $c['nome'], 'para' => $para, 'erro' => $erro];
}
function cob_cobrar(array $ids): array {
  $r = [];
  foreach (array_slice($ids, 0, 100) as $id) {
    $b = cob_linha($id); if (!$b || $b['status'] !== 'aberta') continue;
    try { $b = cob_emitir($b); $r[] = cob_manda($b, false); } catch (AsaasErro $e) { $r[] = ['condominio' => cob_cond($b['condominio_id'])['nome'], 'erro' => 'Asaas: ' . $e->getMessage()]; }
  }
  return $r;
}

/* ---- depois de pagar ---- */
function cob_recibo(array $b, array $c, object $f): string {
  return recibo_pdf('Recibo de pagamento', (string)$b['recibo_numero'], reais($b['valor_pago']), "Recebemos do condomínio {$c['nome']}" . ($c['cnpj'] ? ", CNPJ {$c['cnpj']}" : '') . ', a quantia de ' . reais($b['valor_pago']) . ' (' . extenso((float)$b['valor_pago']) . "), referente a {$b['descricao']}.",
    [['Situação', 'Paga'], ['Fatura nº', $b['id']], ['Vencimento', br($b['vencimento'])], ['Pago em', br($b['pago_em'])], ['Forma', $b['pago_forma']], ['Recebido por', tx($f, 'razao') ?: 'MM Administração'], ['CNPJ', tx($f, 'cnpj')]]);
}
function cob_depois(int $id): array {
  return cob_tranca("recibo-$id", 15, function () use ($id) {
    $b = cob_linha($id); if (!$b || $b['status'] !== 'paga') return [];
    $f = cob_fin(); $nota = !empty($f->nf->ativa); $nf = $nota && !$b['nf_id'] && $b['nf_status'] !== 'erro' ? cob_pedir_nota($id) : null; if ($b['recibo_email_em']) return [['nf' => $nf]];
    $c = cob_cond($b['condominio_id']); $para = cob_emails($b['condominio_id'], 'cobranca');
    $erro = email($para, "Pagamento confirmado: recibo nº {$b['recibo_numero']} – {$c['nome']}", pagina('Pagamento confirmado', '<p>Recebemos do condomínio <b>' . h($c['nome']) . '</b> o valor de <b>' . reais($b['valor_pago']) . '</b>, referente a ' . h($b['descricao']) . '. Obrigado!</p>'
      . quadro([['Recibo nº', $b['recibo_numero']], ['Fatura nº', $b['id']], ['Pago em', br($b['pago_em'])], ['Forma', $b['pago_forma']], ['Recebido por', tx($f, 'razao') ?: 'MM Administração'], ['CNPJ', tx($f, 'cnpj')]]) . '<p>O recibo em PDF está anexo.' . ($nota ? ' A nota fiscal chega em seguida, neste mesmo e-mail.' : '') . '</p>'),
      [["recibo-{$b['recibo_numero']}.pdf", cob_recibo($b, $c, $f)]]);
    if (!$erro) { cob_muda('cobrancas', $id, ['recibo_email_em' => agora()]); evento(null, $id, 'Recibo enviado por e-mail'); }
    return [['para' => $para, 'erro' => $erro, 'nf' => $nf]];
  });
}
/* marcada como paga na mão: tira o boleto do Asaas, para o condomínio não pagar duas vezes */
function cob_tira_boleto(int $id): void {
  $b = cob_linha($id); if (!$b || $b['status'] !== 'paga' || !$b['asaas_id'] || $b['ambiente'] !== cob_amb() || cob_chave() === '') return;
  $p = asaas('GET', '/payments/' . rawurlencode($b['asaas_id'])); if (in_array($p->status ?? '', COB_PAGO, true)) return;
  if (empty($p->deleted)) asaas('DELETE', '/payments/' . rawurlencode($b['asaas_id']));
  cob_muda('cobrancas', $id, ['asaas_id' => null, 'link' => null, 'boleto_url' => null]); evento(null, $id, 'Boleto cancelado no Asaas (pagamento recebido por fora)');
}
function cob_cancelar(int $id): void {
  $b = cob_linha($id); if (!$b || $b['status'] !== 'aberta') throw new Recusa('Só dá para cancelar cobrança em aberto');
  if ($b['asaas_id']) {
    if ($b['ambiente'] !== cob_amb() || cob_chave() === '') throw new Recusa('Esta fatura tem boleto no Asaas, que está desligado. Ligue o Asaas para cancelar.');
    $b = cob_sincroniza($b); if ($b['status'] === 'paga') throw new Recusa('O condomínio acabou de pagar esta fatura. Atualize a página.');
    if ($b['status'] === 'aberta') asaas('DELETE', '/payments/' . rawurlencode($b['asaas_id']));
  }
  if ($b['status'] === 'aberta') cob_muda('cobrancas', $id, ['status' => 'cancelada']);
}

/* ---- nota fiscal (desligada até o contador passar os dados) ---- */
function cob_pedir_nota(int $id): ?string {
  $b = cob_linha($id); $n = cob_fin()->nf ?? new stdClass;
  if (empty($n->ativa) || cob_chave() === '') return 'A nota fiscal automática ainda não foi ligada';
  if (!$b || $b['status'] !== 'paga') return 'A nota sai depois do pagamento'; if ($b['nf_id'] && $b['nf_status'] !== 'erro') return 'A nota desta cobrança já foi pedida';
  $pc = fn(string $k) => (float)(tx($n, $k) ?: 0);
  try {
    $r = asaas('POST', '/invoices', ($b['asaas_id'] ? ['payment' => $b['asaas_id']] : ['customer' => cob_cliente(cob_cond($b['condominio_id']), cob_emails($b['condominio_id'], 'cobranca'))]) + ['serviceDescription' => $b['descricao'], 'observations' => "Recibo nº {$b['recibo_numero']}", 'externalReference' => "cob-$id", 'value' => (float)$b['valor'], 'deductions' => 0, 'effectiveDate' => hojeSP()]
      + (tx($n, 'servico_id') ? ['municipalServiceId' => tx($n, 'servico_id')] : ['municipalServiceCode' => tx($n, 'servico_codigo')]) + ['municipalServiceName' => tx($n, 'servico_nome'), 'taxes' => ['retainIss' => !empty($n->reter_iss), 'iss' => $pc('iss'), 'pis' => $pc('pis'), 'cofins' => $pc('cofins'), 'csll' => $pc('csll'), 'inss' => $pc('inss'), 'ir' => $pc('ir')]]);
    cob_muda('cobrancas', $id, ['nf_id' => $r->id, 'nf_status' => 'agendada', 'nf_erro' => null]); return null;
  } catch (AsaasErro $e) { cob_muda('cobrancas', $id, ['nf_status' => 'erro', 'nf_erro' => $e->getMessage()]); return $e->getMessage(); }
}
function cob_nota(string $t, object $n, string $amb): void {
  $b = uma('SELECT * FROM cobrancas WHERE nf_id = ? AND (ambiente = ? OR ambiente IS NULL)', [tx($n, 'id') ?? '', $amb]) ?? uma('SELECT * FROM cobrancas WHERE asaas_id = ? AND ambiente = ?', [tx($n, 'payment') ?? '', $amb]); if (!$b) return; $id = (int)$b['id'];
  if ($t === 'INVOICE_ERROR') { cob_muda('cobrancas', $id, ['nf_id' => $n->id, 'nf_status' => 'erro', 'nf_erro' => corta(tx($n, 'statusDescription') ?? 'a prefeitura recusou a nota', 500)]); return; }
  if ($t === 'INVOICE_CANCELED') { cob_muda('cobrancas', $id, ['nf_status' => 'cancelada']); return; }
  if ($t !== 'INVOICE_AUTHORIZED') return;
  cob_muda('cobrancas', $id, ['nf_id' => $n->id, 'nf_status' => 'emitida', 'nf_numero' => tx($n, 'number'), 'nf_pdf' => link_ok($n->pdfUrl ?? null) ?: null, 'nf_xml' => link_ok($n->xmlUrl ?? null) ?: null, 'nf_erro' => null]); if ($b['nf_email_em']) return;
  $c = cob_cond($b['condominio_id']); $erro = email(cob_emails($b['condominio_id'], 'cobranca'), 'Nota fiscal' . (tx($n, 'number') ? " nº {$n->number}" : '') . " – {$b['descricao']}", pagina('Nota fiscal emitida', '<p>A nota fiscal dos serviços prestados ao condomínio <b>' . h($c['nome']) . '</b> já está disponível.</p>' . quadro([['Nota fiscal nº', tx($n, 'number')], ['Referente a', $b['descricao']], ['Valor', reais($b['valor'])], ['Recibo nº', $b['recibo_numero']]]), [['Baixar a nota fiscal', $n->pdfUrl ?? '']]));
  cob_muda('cobrancas', $id, $erro ? ['nf_erro' => "Nota emitida, mas o e-mail não saiu: $erro"] : ['nf_email_em' => agora()]);
}

/* ---- reembolsos ---- */
function cob_compras(array $ids, callable $f): array { return $ids ? array_values(array_filter(linhas('SELECT * FROM compras WHERE id IN (' . em($ids) . ') ORDER BY id', $ids), $f)) : []; }
function cob_lista(array $cs): string { return implode('', array_map(fn($c) => quadro([['Reembolso nº', $c['id']], ['O que foi comprado', $c['descricao']], ['Fornecedor', $c['fornecedor']], ['Nota fiscal', $c['nota_numero']], ['Data da compra', br($c['data_compra'])], ['Valor', reais($c['valor'])]]), $cs)); }
function cob_total(array $cs): string { return reais(array_sum(array_map(fn($c) => (int)round((float)$c['valor'] * 100), $cs)) / 100); }
function cob_reembolso(array $ids): array {
  $g = []; foreach (cob_compras($ids, fn($c) => $c['status'] === 'solicitado') as $c) $g[$c['condominio_id']][] = $c; $r = []; $f = cob_fin(); $area = cob_cfg()['site'] . '/condominio/';
  foreach ($g as $cid => $cs) {
    $c = cob_cond((string)$cid); $para = cob_emails((string)$cid, 'reembolso'); $dev = ''; foreach ($cs as $x) $dev = $dev ?: (string)$x['devolvido_motivo']; $an = []; $tam = 0; $ii = array_column($cs, 'id');
    foreach (linhas("SELECT caminho, nome FROM fin_anexos WHERE tipo IN ('nota','solicitacao') AND compra_id IN (" . em($ii) . ') ORDER BY id', $ii) as $a) { $p = caminho('financeiro', $a['caminho']); if (!is_file($p) || $tam + filesize($p) > 12000000) continue; $tam += filesize($p); $an[] = [$a['nome'], (string)file_get_contents($p)]; }
    $erro = email($para, "Solicitação de reembolso – {$c['nome']} – " . cob_total($cs), pagina('Solicitação de reembolso', '<p>Olá! A MM Administração pagou ' . (count($cs) > 1 ? 'as despesas abaixo' : 'a despesa abaixo') . ' em nome do condomínio <b>' . h($c['nome']) . '</b> e solicita o reembolso.</p>' . ($dev !== '' ? '<p style="background:#fff4e5;padding:10px;border-radius:8px"><b>Sobre o comprovante anterior:</b> ' . h($dev) . '</p>' : '')
      . cob_lista($cs) . '<p style="font-size:18px">Total: <b>' . cob_total($cs) . '</b></p>' . quadro(cob_recebedor($f)) . '<p>Depois de pagar, entre na área do condomínio e anexe o comprovante. A nota fiscal segue anexa e também fica guardada lá.</p>', [['Abrir a área do condomínio', $area]]), $an);
    foreach ($cs as $x) cob_muda('compras', (int)$x['id'], $erro ? ['email_erro' => $erro] : ['email_em' => agora(), 'email_para' => implode(', ', $para), 'email_erro' => null]);
    $r[] = ['condominio' => $c['nome'], 'para' => $para, 'erro' => $erro];
  }
  return $r;
}
function cob_devolutiva(array $ids): array {
  $cs = cob_compras($ids, fn($c) => Eu::meuCond($c['condominio_id']) && in_array($c['status'], ['em_conferencia', 'contestado'], true)); if (!$cs) return [];
  $c = cob_cond($cs[0]['condominio_id']); $rev = $cs[0]['status'] === 'contestado';
  $erro = email(emails_ok(cob_fin()->email_avisos ?? []), $rev ? "Condomínio pediu revisão – {$c['nome']}" : "Devolutiva de reembolso – {$c['nome']} – " . cob_total($cs), pagina($rev ? 'O condomínio pediu revisão' : 'Pagamento informado: falta conferir', '<p><b>' . h($c['nome']) . '</b> ' . ($rev ? 'pediu revisão desta despesa: ' . h($cs[0]['contestacao']) : 'informou o pagamento e anexou o comprovante.') . '</p>' . cob_lista($cs) . '<p>Total: <b>' . cob_total($cs) . '</b></p>', [['Conferir no painel', cob_cfg()['site'] . '/#painel-financeiro']]));
  return [['erro' => $erro]];
}
function cob_aviso_baixa(int $id): array {
  $c = uma("SELECT * FROM compras WHERE id = ? AND status = 'reembolsado'", [$id]); if (!$c) return []; $k = cob_cond($c['condominio_id']); $para = cob_emails($k['id'], 'reembolso');
  return [['para' => $para, 'erro' => email($para, "Reembolso confirmado – {$k['nome']} – " . reais($c['valor']), pagina('Reembolso confirmado', '<p>Recebemos o reembolso do condomínio <b>' . h($k['nome']) . '</b>. Obrigado!</p>' . cob_lista([$c]), [['Ver na área do condomínio', cob_cfg()['site'] . '/condominio/']]))]];
}

/* ---- ajustes (só Administração geral) ---- */
function cob_estado(): array {
  $c = cob_cfg(); $a = cob_amb();
  return ['ok' => true, 'email' => $c['modo'] !== 'desligado' && $c['email_chave'] !== '' && $c['remetente'] !== '', 'asaas' => cob_chave() !== '', 'teste' => $a === 'teste', 'webhook' => (bool)$c["aviso_$a"],
    'tem' => ['email' => $c['email_chave'] !== '', 'asaas_teste' => $c['asaas_teste'] !== '', 'asaas_real' => $c['asaas_real'] !== '']] + array_intersect_key($c, array_flip(['modo', 'auto', 'antes', 'cada', 'gerar', 'email_servico', 'remetente', 'email_teste']));
}
function cob_ajustar(object $p): array {
  if (!Eu::admin()) negar(); $v = cob_cfg(); $m = []; $t = fn(string $k) => trim((string)(tx($p, $k) ?? ''));
  foreach (['antes' => [1, 15], 'cada' => [1, 30], 'gerar' => [3, 25]] as $k => [$a, $b]) if (isset($p->$k)) { $n = (int)$t($k); if ($n < $a || $n > $b) throw new Recusa('Confira os dias dos lembretes.'); $m[$k] = $n; }
  foreach (['remetente' => 'do remetente', 'email_teste' => 'dos testes'] as $k => $n) if (isset($p->$k)) { $e = emails_ok($t($k)); if ($t($k) !== '' && count($e) !== 1) throw new Recusa("Confira o e-mail $n."); $m[$k] = $e[0] ?? ''; }
  if (isset($p->email_servico)) $m['email_servico'] = $t('email_servico') === 'resend' ? 'resend' : 'mailersend'; if (isset($p->auto)) $m['auto'] = $p->auto === true;
  foreach (['teste' => '$aact_hmlg_', 'real' => '$aact_prod_'] as $a => $ini) if ($t("asaas_$a") !== '') { if (!str_starts_with($t("asaas_$a"), $ini) || !preg_match('/^[\x21-\x7e]{20,400}$/D', $t("asaas_$a"))) throw new Recusa($a === 'real' ? 'Esta não é uma chave da conta real do Asaas.' : 'Esta não é uma chave do ambiente de testes do Asaas.'); $m["asaas_$a"] = $t("asaas_$a"); if ($m["asaas_$a"] !== $v["asaas_$a"]) $m["aviso_$a"] = false; }
  if ($t('email_chave') !== '') { if (!preg_match('/^[\x21-\x7e]{10,400}$/D', $t('email_chave'))) throw new Recusa('Confira a chave do serviço de e-mail.'); $m['email_chave'] = $t('email_chave'); }
  if (isset($p->modo)) { if (!in_array($t('modo'), ['desligado', 'teste', 'real'], true)) throw new Recusa('Pedido inválido.'); $m['modo'] = $t('modo'); }
  $n = array_merge($v, $m);
  if ($n['modo'] !== 'desligado' && ($n['email_chave'] === '' || $n['remetente'] === '')) throw new Recusa('Para ligar, falta a chave do serviço de e-mail e o e-mail do remetente.');
  if ($n['modo'] === 'teste' && $n['email_teste'] === '') throw new Recusa('Informe o e-mail que recebe os testes.');
  if ($n['auto'] && $n['modo'] !== 'desligado' && $n['asaas_' . ($n['modo'] === 'real' ? 'real' : 'teste')] === '') throw new Recusa('Para a cobrança automática, falta a chave do Asaas' . ($n['modo'] === 'teste' ? ' de testes.' : '.'));
  $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? '')); if (preg_match('/^((www\.)?mmadministracao\.com\.br|[a-z0-9-]+\.hostingersite\.com)$/D', $host)) $m['site'] = 'https://' . ($host === 'mmadministracao.com.br' ? 'www.' . $host : $host);
  cob_grava($m); $mudou = []; foreach ($m as $k => $x) if ($x !== $v[$k]) $mudou[$k] = preg_match('/^(email_chave|asaas_|webhook_)/', $k) ? '(chave trocada)' : $v[$k];
  if ($mudou) q("INSERT INTO historico (tabela, operacao, antes, quem, quem_email) VALUES ('cobranca', 'UPDATE', ?, ?, ?)", [js($mudou), Eu::id(), Eu::equipe()['email']]);
  if ($v['modo'] === 'teste' && $n['modo'] === 'real')      // as faturas de teste não se misturam com as de verdade
    foreach (linhas("SELECT id FROM cobrancas WHERE ambiente = 'teste' AND status IN ('aberta','paga','estornada')") as $x) { cob_muda('cobrancas', (int)$x['id'], ['status' => 'cancelada']); evento(null, (int)$x['id'], 'Fatura de teste encerrada'); }
  $av = null; if (cob_chave() !== '' && !cob_cfg()['aviso_' . cob_amb()]) try { cob_ligar_aviso(); } catch (AsaasErro $e) { $av = 'Ajustes salvos, mas o Asaas respondeu: ' . $e->getMessage(); }
  return cob_estado() + ['aviso' => $av];
}
/* cadastra no Asaas o endereço que recebe o aviso de pagamento */
function cob_ligar_aviso(): void {
  $a = cob_amb(); $c = cob_cfg(); $url = $c['site'] . '/api/asaas.php'; $tk = bin2hex(random_bytes(32)); $id = null;
  foreach (asaas('GET', '/webhooks')->data ?? [] as $w) if (($w->url ?? '') === $url) $id = $w->id;
  $corpo = ['name' => 'Portal MM', 'url' => $url, 'email' => emails_ok(cob_fin()->email_avisos ?? [])[0] ?? $c['remetente'], 'enabled' => true, 'interrupted' => false, 'apiVersion' => 3, 'authToken' => $tk, 'sendType' => 'SEQUENTIALLY',
    'events' => ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_REFUNDED', 'PAYMENT_DELETED', 'INVOICE_AUTHORIZED', 'INVOICE_ERROR', 'INVOICE_CANCELED']];
  cob_grava(["webhook_$a" => $tk]); asaas($id ? 'PUT' : 'POST', '/webhooks' . ($id ? '/' . rawurlencode($id) : ''), $corpo); cob_grava(["aviso_$a" => true]);
}

/* ---- o que a tela pode pedir ---- */
function cob_acao(object $p): array {
  exigeSessao(); $a = (string)($p->acao ?? ''); $ids = array_slice(ids($p->ids ?? []), 0, 200); $id = ids([$p->id ?? 0])[0];
  if ($a === 'avisar_devolutiva') return ['ok' => true, 'envios' => cob_devolutiva($ids)];
  if (!Eu::fin()) negar('sem permissão');
  if ($a === 'estado') return cob_estado(); if ($a === 'ajustar') return cob_ajustar($p);
  if ($a === 'nova_senha') {
    if (!Eu::admin()) negar('sem permissão'); $u = (string)($p->user_id ?? ''); $s = (string)($p->senha ?? '');
    if (valor('SELECT 1 FROM fin_acessos WHERE user_id = ? LIMIT 1', [$u]) === null || valor('SELECT 1 FROM equipe WHERE user_id = ?', [$u]) !== null) throw new Recusa('Acesso não encontrado');
    if (mb_strlen($s) < 8 || strlen($s) > 72) throw new Recusa('A senha precisa ter de 8 a 72 caracteres');
    q('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [password_hash($s, PASSWORD_BCRYPT, ['cost' => 11]), $u]); q('DELETE FROM sessoes WHERE user_id = ?', [$u]); return ['ok' => true];
  }
  if ($a === 'cancelar_cobranca') { cob_cancelar($id); return ['ok' => true]; }
  if (cob_cfg()['modo'] === 'desligado') return ['erro' => COB_DESLIGADO];
  set_time_limit(280);
  switch ($a) {
    case 'enviar_reembolso': return ['ok' => true, 'envios' => cob_reembolso($ids)];
    case 'avisar_baixa': return ['ok' => true, 'envios' => cob_aviso_baixa($id)];
    case 'cobrar': return ['ok' => true, 'envios' => cob_cobrar($ids)];
    case 'pagou': $av = null; try { cob_tira_boleto($id); } catch (AsaasErro $e) { $av = 'O boleto não foi cancelado no Asaas: ' . $e->getMessage(); } return ['ok' => true, 'envios' => cob_depois($id), 'aviso' => $av];
    case 'nf': $e = cob_pedir_nota($id); return ['ok' => !$e, 'erro' => $e];
    case 'testar_email': if (!Eu::admin()) negar('sem permissão'); $e = email([cob_cfg()['email_teste'] ?: (string)Eu::equipe()['email']], 'Teste de envio do portal', pagina('O envio está funcionando', '<p>Este é um teste do financeiro do portal da MM Administração.</p>')); return ['ok' => !$e, 'erro' => $e];
  }
  throw new Recusa('Pedido inválido.');
}

/* ---- rotina (tarefa agendada): gera, emite, lembra e manda recibo ---- */
function cob_rotina(): string {
  $c = cob_cfg(true); if ($c['modo'] === 'desligado' || !$c['auto'] || cob_chave() === '') return 'cobrança automática desligada';
  $hora = (int)hojeSP('G'); if ($hora < 8 || $hora > 19) return 'fora do horário de envio'; $hoje = hojeSP(); $amb = cob_amb();
  return cob_tranca('rotina', 0, function () use ($c, $hoje, $amb) {
    $n = ['geradas' => 0, 'emitidas' => 0, 'lembretes' => 0, 'pagas' => 0, 'recibos' => 0, 'problemas' => 0];
    $vez = function (int $id, callable $f) use (&$n) { try { $f(); } catch (Throwable $e) { $n['problemas']++; if (!$e instanceof AsaasErro) error_log("[mm] cobrança $id: " . $e->getMessage()); } };
    foreach (linhas('SELECT * FROM fin_condominios WHERE ativo = 1 AND valor_mensal > 0') as $f) $vez(0, function () use ($f, $hoje, $c, &$n) {
      $v = substr($hoje, 0, 8) . sprintf('%02d', $f['dia_vencimento']); if ($v < $hoje) $v = (new DateTime(substr($hoje, 0, 8) . '01'))->modify('+1 month')->format('Y-m-') . sprintf('%02d', $f['dia_vencimento']);
      // se alguém cancelou a fatura do mês, ela não volta sozinha (as de teste não contam)
      if (cob_dias($hoje, $v) > $c['gerar'] || valor("SELECT 1 FROM cobrancas WHERE condominio_id = ? AND competencia = ? AND mensal = 1 AND NOT (status = 'cancelada' AND ambiente <=> 'teste') LIMIT 1", [$f['condominio_id'], substr($v, 0, 7) . '-01'])) return;
      junto(fn() => nova('cobrancas', ['condominio_id' => $f['condominio_id'], 'competencia' => substr($v, 0, 7) . '-01', 'mensal' => 1, 'descricao' => $f['descricao'] . ' – ' . substr($v, 5, 2) . '/' . substr($v, 0, 4), 'valor' => $f['valor_mensal'], 'vencimento' => $v, 'forma' => $f['forma']])); $n['geradas']++;
    });
    // quem já recebeu a fatura por outro caminho (sem Asaas) não recebe boleto de novo
    foreach (linhas("SELECT * FROM cobrancas WHERE status = 'aberta' AND mensal = 1 AND asaas_id IS NULL AND email_em IS NULL AND vencimento BETWEEN ? AND ?", [$hoje, diaSP($c['gerar'])]) as $b) $vez((int)$b['id'], function () use ($b, &$n) { if (cob_emitir($b)['asaas_id']) $n['emitidas']++; });
    foreach (linhas("SELECT b.*, (SELECT MAX(dia) FROM cob_avisos a WHERE a.cobranca_id = b.id) AS ultimo FROM cobrancas b WHERE b.status = 'aberta' AND b.ambiente = ? AND b.asaas_id IS NOT NULL AND b.vencimento <= ? ORDER BY b.vencimento, b.id", [$amb, diaSP($c['antes'])]) as $b) $vez((int)$b['id'], function () use ($b, $hoje, $c, &$n) {
      if (!cob_lembrar($b['vencimento'], $hoje, $b['ultimo'], $c['antes'], $c['cada'])) return;
      $b = cob_sincroniza($b); if ($b['status'] === 'paga') { $n['pagas']++; return; } if ($b['status'] !== 'aberta' || !$b['lembretes']) return;   // nunca cobra quem acabou de pagar
      cob_manda($b, true)['erro'] ? $n['problemas']++ : $n['lembretes']++;
    });
    foreach (linhas("SELECT id FROM cobrancas WHERE status = 'paga' AND ambiente = ? AND asaas_id IS NOT NULL AND recibo_email_em IS NULL AND pago_em >= ?", [$amb, diaSP(-15)]) as $b) $vez((int)$b['id'], function () use ($b, &$n) { (cob_depois((int)$b['id'])[0]['erro'] ?? null) ? $n['problemas']++ : $n['recibos']++; });
    q('DELETE FROM asaas_avisos WHERE quando < UTC_TIMESTAMP(3) - INTERVAL 60 DAY');
    return 'cobrança: ' . implode(', ', array_map(fn($k) => "$n[$k] $k", array_keys($n)));
  });
}
