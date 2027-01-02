<?php
declare(strict_types=1);
/* Ações do portal e do financeiro. As que estão em SEM_LOGIN funcionam para o visitante. */
const SEM_LOGIN = ['atendimento_condominios','site_condominios','atendimento_salvar','atendimento_conversa','atendimento_os','gerar_relatorio','limpeza_publico','limpeza_aviso','reclamacao_morador','reclamacao_morador_ver'];

/* ---- site e atendimento ---- */
function f_atendimento_condominios(): array {
  $docs = []; foreach (linhas('SELECT condominio_id, titulo, texto FROM documentos ORDER BY ordem, id') as $d) $docs[$d['condominio_id']][] = ['t' => $d['titulo'], 'x' => $d['texto']];
  return array_map(function ($c) use ($docs) { $d = json_decode($c['dados'] ?? '{}'); return ['id' => $c['id'], 'nome' => $c['nome'], 'bairro' => $c['bairro'], 'end' => $c['endereco'], 'torres' => $d->torres ?? [], 'fluxo' => ($d->fluxo ?? true) !== false, 'docs' => $docs[$c['id']] ?? []]; },
    linhas('SELECT id, nome, bairro, endereco, dados FROM condominios ORDER BY nome COLLATE utf8mb4_unicode_ci'));
}
function f_site_condominios(): array {
  return array_map(fn($c) => ['id' => $c['id'], 'dados' => ['foto' => json_decode($c['dados'] ?? '{}')->foto ?? null]], linhas('SELECT id, dados FROM condominios WHERE mostrar_no_site = 1'));
}
function f_atendimento_salvar(object $a): void {
  $p = $a->p ?? null; $id = tx($p, 'id') ?? ''; $novas = $p->novas ?? [];
  if (!preg_match('/^c[0-9]{13}[a-z0-9]{1,8}$/D', $id)) throw new Recusa('id inválido');
  if (!is_array($novas) || count($novas) > 30) throw new Recusa('mensagens inválidas');
  foreach ($novas as $m) if (!is_object($m) || !in_array($m->f ?? '', ['me', 'bot'], true) || mb_strlen(tx($m, 'x') ?? '') > 4000 || mb_strlen(js($m)) > 6000) throw new Recusa('mensagem inválida');
  junto(function () use ($p, $id, $novas) {
    if ((int)valor('SELECT COUNT(*) FROM conversas WHERE atualizado_em > UTC_TIMESTAMP(3) - INTERVAL 1 MINUTE') > 120) throw new Recusa('muitas mensagens agora, tente em instantes');
    $os = preg_match('/^[0-9]{1,9}$/D', tx($p, 'os') ?? '') ? (int)$p->os : null; if ($os !== null && valor('SELECT 1 FROM ordens_servico WHERE numero = ?', [$os]) === null) $os = null;
    $v = uma('SELECT * FROM conversas WHERE id = ? FOR UPDATE', [$id]);
    $n = ['nome' => corta(tx($p, 'nome'), 80), 'condominio' => corta(tx($p, 'cond'), 160), 'unidade' => corta(tx($p, 'un'), 80), 'setor' => corta(tx($p, 'setor'), 40), 'os_numero' => $os];
    if (!$v) { nova('conversas', ['id' => $id, 'status' => 'IA', 'mensagens' => js($novas), 'atualizado_em' => agora()] + $n); return; }
    $ja = json_decode($v['mensagens'] ?? '[]') ?: []; if (count($ja) + count($novas) > 600) throw new Recusa('conversa longa demais');
    $m = ['mensagens' => js([...$ja, ...$novas]), 'atualizado_em' => agora()];
    foreach (['nome', 'condominio', 'unidade'] as $c) if ((string)$n[$c] !== '') $m[$c] = $n[$c];
    if ($n['setor'] !== null) $m['setor'] = $n['setor'];
    if ($v['os_numero'] === null && $os !== null) $m['os_numero'] = $os;
    altera('conversas', $v, $m);
  });
}
function f_atendimento_os(object $a): int {
  $p = $a->p ?? null; $o = in_array(tx($p, 'o'), ['Site', 'WhatsApp'], true) ? $p->o : 'Site';
  return junto(function () use ($p, $o) {
    if ((int)valor("SELECT COUNT(*) FROM ordens_servico WHERE origem IN ('Site','WhatsApp') AND criado_em > UTC_TIMESTAMP(3) - INTERVAL 10 MINUTE") >= 20) throw new Recusa('muitas OS agora, tente em instantes');
    $r = nova('ordens_servico', ['titulo' => corta(tx($p, 't'), 300) ?? throw new Recusa('Escreva o pedido.'), 'setor' => corta(tx($p, 's'), 40) ?? 'Administrativo', 'status' => 'Aberta', 'prioridade' => tx($p, 'pr') === 'Urgente' ? 'Urgente' : 'Média',
      'condominio_id' => valor('SELECT id FROM condominios WHERE nome = ? LIMIT 1', [tx($p, 'c') ?? '']), 'unidade' => corta(tx($p, 'un'), 80), 'origem' => $o, 'comentarios' => '[]',
      'historico' => js([['t' => hojeSP('d/m H:i'), 'x' => 'OS aberta via ' . $o]]), 'extra' => js(['c' => corta(tx($p, 'c'), 160), 'r' => corta(tx($p, 'r'), 80)])]);
    return (int)$r['numero'];
  });
}
function f_os_maximo(): int { return Eu::papel() ? (int)valor('SELECT COALESCE(MAX(numero),1000) FROM ordens_servico') : 1000; }

/* ---- equipe ---- */
function eu_altera(array $m): void { exigeSessao(); junto(function () use ($m) { $v = uma('SELECT * FROM equipe WHERE user_id = ? FOR UPDATE', [Eu::id()]); if ($v) altera('equipe', $v, $m); }); }
function f_senha_trocada(): void { eu_altera(['trocar_senha' => 0]); }
function f_meus_dados(object $a): void {
  $p = $a->p ?? new stdClass; $m = [];
  if (property_exists($p, 'foto')) { $f = tx($p, 'foto') ?? ''; if (strlen($f) > 250000) throw new Recusa('foto grande demais'); if ($f !== '' && !preg_match('#^data:image/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$#D', $f)) throw new Recusa('foto inválida'); $m['foto'] = $f === '' ? null : $f; }
  if (property_exists($p, 'whatsapp')) { $w = tx($p, 'whatsapp') ?? ''; $m['whatsapp'] = $w === '' ? null : mb_substr($w, 0, 40); }
  if ($m) eu_altera($m);
}
function f_documentos_salvar(object $a): void {
  if (!Eu::papel('admin', 'gestor', 'atend')) throw new Recusa('sem permissão');
  $d = $a->p_docs ?? []; if (!is_array($d)) throw new Recusa('Dados em formato inválido.', '22P02'); $c = (string)($a->p_cond ?? '');
  junto(function () use ($d, $c) {
    foreach (linhas('SELECT * FROM documentos WHERE condominio_id = ? FOR UPDATE', [$c]) as $v) apaga('documentos', $v);
    foreach (array_values($d) as $i => $x) nova('documentos', ['condominio_id' => $c, 'titulo' => (tx($x, 't') ?? '') !== '' ? $x->t : 'Documento', 'texto' => tx($x, 'x') ?? '', 'ordem' => $i]);
    mudou('documentos');
  });
}

/* ---- relatórios de acesso ---- */
function f_gerar_relatorio(): string {
  return junto(function () {
    q("INSERT IGNORE INTO contadores (nome, valor) VALUES ('relatorio', 0)"); valor("SELECT valor FROM contadores WHERE nome = 'relatorio' FOR UPDATE");
    if (valor('SELECT 1 FROM relatorios WHERE gerado_em > UTC_TIMESTAMP(3) - INTERVAL 20 HOUR LIMIT 1')) return 'já gerado hoje';
    $desde = valor('SELECT MAX(gerado_em) FROM relatorios') ?? valor('SELECT UTC_TIMESTAMP(3) - INTERVAL 3 DAY');
    $ps = linhas('SELECT e.nome, e.email, e.papel, u.ultimo_login, GREATEST(COALESCE(u.ultimo_login, s.v), COALESCE(s.v, u.ultimo_login)) AS ativ, (SELECT COUNT(*) FROM entradas a WHERE a.user_id = e.user_id AND a.quando >= ?) AS n
      FROM equipe e JOIN usuarios u ON u.id = e.user_id LEFT JOIN (SELECT user_id, MAX(visto_em) v FROM sessoes GROUP BY user_id) s ON s.user_id = e.user_id ORDER BY e.nome COLLATE utf8mb4_unicode_ci', [$desde]);
    $en = linhas('SELECT e.nome, a.quando FROM entradas a JOIN equipe e ON e.user_id = a.user_id WHERE a.quando >= ? ORDER BY a.quando DESC LIMIT 300', [$desde]);
    nova('relatorios', ['dados' => js(['desde' => iso($desde), 'ate' => iso(agora()),
      'pessoas' => array_map(fn($p) => ['nome' => $p['nome'], 'email' => $p['email'], 'papel' => $p['papel'], 'ultimo_login' => iso($p['ultimo_login']), 'ultima_atividade' => iso($p['ativ']), 'entradas' => (int)$p['n']], $ps),
      'entradas' => array_map(fn($e) => ['nome' => $e['nome'], 'quando' => iso($e['quando'])], $en),
      'conversas_site' => (int)valor('SELECT COUNT(*) FROM conversas WHERE atualizado_em >= ?', [$desde]),
      'os_site' => (int)valor("SELECT COUNT(*) FROM ordens_servico WHERE origem IN ('Site','WhatsApp') AND criado_em >= ?", [$desde])])]);
    $fica = array_column(linhas('SELECT id FROM relatorios ORDER BY gerado_em DESC LIMIT 10'), 'id');
    q('DELETE FROM relatorios WHERE manter = 0 AND id NOT IN (' . em($fica) . ')', $fica);
    return 'ok';
  });
}
function f_painel_relatorios(): ?array { return Eu::admin() ? array_map(fn($r) => ['id' => (int)$r['id'], 'em' => iso($r['gerado_em']), 'manter' => (bool)$r['manter'], 'd' => json_decode($r['dados'])], linhas('SELECT * FROM relatorios ORDER BY gerado_em DESC')) : null; }
function f_relatorio_manter(object $a): void { if (!Eu::admin()) throw new Recusa('sem permissão'); q('UPDATE relatorios SET manter = ? WHERE id = ?', [!empty($a->p_manter), (int)($a->p_id ?? 0)]); }
function f_relatorio_apagar(object $a): void { if (!Eu::admin()) throw new Recusa('sem permissão'); q('DELETE FROM relatorios WHERE id = ?', [(int)($a->p_id ?? 0)]); }

/* ---- financeiro: condomínio e contabilidade ---- */
function f_fin_minha_area(): ?array {
  if (!Eu::etapas()) return null;
  $a = uma("SELECT tipo, nome, email FROM fin_acessos WHERE user_id = ? AND ativo = 1 ORDER BY (tipo = 'contabilidade') DESC, id LIMIT 1", [Eu::id()]); if (!$a) return null;
  $c = Eu::conds(); $cs = $a['tipo'] === 'contabilidade' ? linhas('SELECT id, nome, cnpj, endereco AS end FROM condominios ORDER BY nome COLLATE utf8mb4_unicode_ci') : ($c ? linhas('SELECT id, nome, cnpj, endereco AS end FROM condominios WHERE id IN (' . em($c) . ') ORDER BY nome COLLATE utf8mb4_unicode_ci', $c) : []);
  $d = json_decode(valor('SELECT dados FROM fin_config WHERE id = 1') ?? '{}'); $r = []; foreach (['razao', 'cnpj', 'pix', 'favorecido', 'banco'] as $k) $r[$k] = $d->$k ?? null;
  return $a + ['condominios' => $cs, 'recebedor' => $r];
}
function ids(mixed $l): array { if (!is_array($l)) return []; $r = []; foreach ($l as $x) { if (!is_int($x) && !(is_string($x) && ctype_digit($x))) throw new Recusa('Pedido inválido.'); $r[(int)$x] = (int)$x; } ksort($r); return array_values($r); }
function f_fin_visto(object $a): void {
  $i = array_slice(ids($a->p_ids ?? []), 0, 500); $c = Eu::conds(); if (!$i || !$c) return;
  junto(function () use ($i, $c) { foreach (linhas("SELECT * FROM compras WHERE id IN (" . em($i) . ") AND visto_em IS NULL AND status = 'solicitado' AND condominio_id IN (" . em($c) . ') ORDER BY id FOR UPDATE', [...$i, ...$c]) as $v) altera('compras', $v, ['visto_em' => agora()]); });
}
function f_fin_informar_pagamento(object $a): void {
  $p = $a->p ?? new stdClass; $i = ids($p->ids ?? []); if (!$i || count($i) > 200) throw new Recusa('Escolha pelo menos uma despesa');
  junto(function () use ($p, $i) {
    $l = array_filter(linhas('SELECT * FROM compras WHERE id IN (' . em($i) . ') ORDER BY id FOR UPDATE', $i), fn($c) => in_array($c['status'], ['solicitado', 'contestado'], true) && Eu::meuCond($c['condominio_id']));
    if (count($l) !== count($i)) throw new Recusa('Alguma despesa já foi paga ou não está mais disponível. Atualize a página.');
    $cs = array_unique(array_column($l, 'condominio_id')); if (count($cs) !== 1) throw new Recusa('Pague as despesas de um condomínio por vez');
    if (!dataOk($p->data ?? null)) throw new Recusa('Informe a data do pagamento');
    $an = $p->anexos ?? null; if (!is_array($an) || !$an || count($an) > 5) throw new Recusa('Anexe o comprovante');
    foreach ($an as $x) { $cam = tx($x, 'caminho') ?? ''; if (!str_starts_with($cam, reset($cs) . '/comprovantes/') || !is_file(caminho('financeiro', $cam))) throw new Recusa('Comprovante inválido'); }
    foreach ($l as $c) {
      foreach ($an as $x) { $tam = tx($x, 'tamanho'); nova('fin_anexos', ['compra_id' => $c['id'], 'tipo' => 'comprovante', 'caminho' => $x->caminho, 'nome' => corta(tx($x, 'nome') ?? 'comprovante', 160), 'mime' => corta(tx($x, 'mime'), 80), 'tamanho' => $tam !== null && ctype_digit($tam) ? (int)$tam : null]); }
      altera('compras', $c, ['status' => 'em_conferencia', 'reembolso_forma' => corta(tx($p, 'forma'), 40), 'reembolso_data' => $p->data, 'reembolso_obs' => corta(tx($p, 'obs'), 500), 'informado_em' => agora(), 'devolvido_motivo' => null]);
    }
  });
}
function f_fin_contestar(object $a): void {
  $m = limpo($a->p_motivo ?? '', 500); if (mb_strlen($m) < 3) throw new Recusa('Escreva o motivo');
  junto(function () use ($a, $m) {
    $c = uma('SELECT * FROM compras WHERE id = ? FOR UPDATE', [(int)($a->p_id ?? 0)]);
    if (!$c || $c['status'] !== 'solicitado' || !Eu::meuCond($c['condominio_id'])) throw new Recusa('Esta despesa não está mais disponível. Atualize a página.');
    altera('compras', $c, ['contestacao' => $m, 'status' => 'contestado']);
  });
}
/* ---- financeiro: equipe ---- */
/* só os dados para o condomínio pagar; o resto dos ajustes é da Administração geral */
function f_fin_recebedor(): array { if (!Eu::papel()) negar(); $d = cob_fin(); $r = []; foreach (['razao', 'cnpj', 'pix', 'favorecido', 'banco'] as $k) $r[$k] = tx($d, $k); return $r; }
function f_fin_conferir(object $a): void {
  if (!Eu::fin()) throw new Recusa('sem permissão'); $ok = ($a->p_ok ?? null) === true; $m = limpo($a->p_motivo ?? '', 500);
  if (!$ok && mb_strlen($m) < 3) throw new Recusa('Escreva o motivo');
  junto(function () use ($a, $ok, $m) {
    $c = uma('SELECT * FROM compras WHERE id = ? FOR UPDATE', [(int)($a->p_id ?? 0)]);
    if (!$c || !in_array($c['status'], $ok ? ['solicitado', 'contestado', 'em_conferencia'] : ['em_conferencia'], true)) throw new Recusa('Esta compra já mudou de situação. Atualize a página.');
    altera('compras', $c, $ok ? ['status' => 'reembolsado', 'baixa_em' => agora(), 'baixa_por' => Eu::quem(), 'reembolso_data' => $c['reembolso_data'] ?? hojeSP()]
      : ['status' => 'solicitado', 'devolvido_motivo' => $m, 'informado_em' => null, 'reembolso_data' => null, 'reembolso_forma' => null]);
  });
}
/* as cobranças do mês: uma só, ou uma por parte quando o valor é dividido (subcondomínios). Guarda o valor em centavos exatos. */
function cob_partes(array $f): array {
  $p = []; foreach ((array)json_decode((string)($f['divisao'] ?? '[]')) as $x) { $t = trim(tx($x, 'texto') ?? ''); $v = round((float)($x->valor ?? 0), 2); if ($t !== '' && $v > 0) $p[count($p) + 1] = [$t, $v]; }
  return $p ?: [0 => [$f['descricao'], (float)$f['valor_mensal']]];
}
/* a cobrança de um mês é sempre do serviço do mês anterior: a que vence em janeiro é de dezembro (aaaa-mm) */
function cob_servico(string $m): string { return (new DateTime("$m-01"))->modify('-1 month')->format('Y-m'); }
function cob_antes_de_entrar(array $f, string $m): bool { return $f['entrada'] && (new DateTime(cob_servico($m) . '-01'))->format('Y-m-t') < $f['entrada']; }
/* cria o que ainda não existe; $conta diz quais cobranças do mês já valem. Trocar entre inteira e dividida no meio do mês não cobra de novo. */
function cob_do_mes(array $f, string $m, string $venc, string $conta, array $arg = []): array {
  $tem = array_map('intval', array_column(linhas("SELECT parte FROM cobrancas WHERE condominio_id = ? AND competencia = ? AND mensal = 1 AND $conta", [$f['condominio_id'], "$m-01", ...$arg]), 'parte')); $r = []; $s = cob_servico($m);
  foreach (cob_partes($f) as $n => [$t, $v]) { if (in_array($n, $tem, true) || in_array(0, $tem, true) || ($n === 0 && $tem)) continue;
    $r[] = (int)nova('cobrancas', ['condominio_id' => $f['condominio_id'], 'competencia' => "$m-01", 'mensal' => 1, 'parte' => $n, 'descricao' => $t . ' – ' . substr($s, 5) . '/' . substr($s, 0, 4), 'valor' => number_format($v, 2, '.', ''), 'vencimento' => $venc, 'forma' => $f['forma']])['id']; }
  return $r;
}
function f_fin_gerar_mes(object $a): array {
  if (!Eu::admin()) throw new Recusa('sem permissão'); if (!dataOk($a->p_mes ?? null)) throw new Recusa('Escolha o mês.');
  $m = substr($a->p_mes, 0, 7); $r = [];
  return junto(function () use ($m, $r) {
    foreach (linhas('SELECT * FROM fin_condominios WHERE ativo = 1 AND valor_mensal > 0 ORDER BY condominio_id FOR UPDATE') as $f) {
      $v = $m . '-' . str_pad((string)$f['dia_vencimento'], 2, '0', STR_PAD_LEFT); if (cob_antes_de_entrar($f, $m)) continue; if ($v < hojeSP()) $v = diaSP(5);   // boleto não aceita vencimento no passado
      array_push($r, ...cob_do_mes($f, $m, $v, "status <> 'cancelada'"));
    }
    return $r;
  });
}
function f_fin_pagar_cobranca(object $a): array {
  if (!Eu::admin()) throw new Recusa('sem permissão'); if (!dataOk($a->p_data ?? null) || !is_numeric($a->p_valor ?? null)) throw new Recusa('Dados em formato inválido.', '22P02');
  $r = cob_baixa((int)($a->p_id ?? 0), $a->p_data, (float)$a->p_valor, tx($a, 'p_forma')); return $r ? [paraTela('cobrancas', $r)] : [];
}
/* dá baixa e numera o recibo; nulo se a fatura não estava mais em aberto */
function cob_baixa(int $id, string $data, float $valor, ?string $forma): ?array {
  return junto(function () use ($id, $data, $valor, $forma) {
    $c = uma('SELECT * FROM cobrancas WHERE id = ? FOR UPDATE', [$id]); if (!$c || $c['status'] !== 'aberta') return null;
    $n = (int)valor("SELECT valor FROM contadores WHERE nome = 'recibo' FOR UPDATE") + 1; q("UPDATE contadores SET valor = ? WHERE nome = 'recibo'", [$n]);
    return altera('cobrancas', $c, ['status' => 'paga', 'pago_em' => $data, 'valor_pago' => number_format($valor, 2, '.', ''), 'pago_forma' => corta($forma, 40), 'recibo_numero' => $n]);
  });
}
