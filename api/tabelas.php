<?php
declare(strict_types=1);
/* Tabelas que a tela pode ler e gravar direto, com a regra de cada uma.
   Tipos: s texto · i inteiro · n valor em reais · b sim/não · j json · d data · t data e hora.
   ver: [condição SQL, valores] ou false. inserir/alterar/apagar: recebem a linha (vetor) e devolvem sim ou não. */
const COLS = [
  'equipe' => ['user_id'=>'s','nome'=>'s','email'=>'s','papel'=>'s','setor'=>'s','trocar_senha'=>'b','foto'=>'s','whatsapp'=>'s','criado_em'=>'t'],
  'condominios' => ['id'=>'s','nome'=>'s','bairro'=>'s','endereco'=>'s','cnpj'=>'s','gestor'=>'s','responsavel'=>'s','mostrar_no_site'=>'b','foto_url'=>'s','dados'=>'j','atualizado_em'=>'t'],
  'moradores' => ['id'=>'i','condominio_id'=>'s','torre'=>'s','unidade'=>'s','nome'=>'s','tipo'=>'s','telefone'=>'s','email'=>'s','dados'=>'j','atualizado_em'=>'t'],
  'documentos' => ['id'=>'i','condominio_id'=>'s','titulo'=>'s','texto'=>'s','ordem'=>'i','criado_em'=>'t'],
  'ordens_servico' => ['numero'=>'i','titulo'=>'s','setor'=>'s','responsavel'=>'s','status'=>'s','prioridade'=>'s','condominio_id'=>'s','unidade'=>'s','origem'=>'s','prazo'=>'d','comentarios'=>'j','historico'=>'j','extra'=>'j','criado_em'=>'t','atualizado_em'=>'t'],
  'conversas' => ['id'=>'s','nome'=>'s','condominio'=>'s','unidade'=>'s','status'=>'s','setor'=>'s','os_numero'=>'i','mensagens'=>'j','rascunho'=>'j','atualizado_em'=>'t'],
  'config' => ['chave'=>'s','valor'=>'j'],
  'historico' => ['id'=>'i','tabela'=>'s','operacao'=>'s','antes'=>'j','quem'=>'s','quem_email'=>'s','quando'=>'t'],
  'relatorios' => ['id'=>'i','gerado_em'=>'t','origem'=>'s','dados'=>'j','manter'=>'b'],
  'fin_config' => ['id'=>'i','dados'=>'j'],
  'fin_condominios' => ['condominio_id'=>'s','valor_mensal'=>'n','dia_vencimento'=>'i','descricao'=>'s','forma'=>'s','emails_reembolso'=>'j','emails_cobranca'=>'j','ativo'=>'b','asaas_cliente'=>'s','entrada'=>'d','indice'=>'s','indice_pct'=>'n','reajuste_em'=>'d','dias_envio'=>'i','divisao'=>'j','atualizado_em'=>'t'],
  'fin_reajustes' => ['id'=>'i','condominio_id'=>'s','de'=>'n','para'=>'n','pct'=>'n','indice'=>'s','vale_de'=>'d','quem'=>'s','quando'=>'t'],
  'fin_acessos' => ['id'=>'i','user_id'=>'s','tipo'=>'s','condominio_id'=>'s','nome'=>'s','email'=>'s','ativo'=>'b','criado_em'=>'t'],
  'compras' => ['id'=>'i','condominio_id'=>'s','descricao'=>'s','categoria'=>'s','fornecedor'=>'s','nota_numero'=>'s','valor'=>'n','data_compra'=>'d','forma_pagamento'=>'s','observacao'=>'s','status'=>'s','solicitado_em'=>'t','visto_em'=>'t','email_em'=>'t','email_para'=>'s','email_erro'=>'s','contestacao'=>'s','devolvido_motivo'=>'s','reembolso_forma'=>'s','reembolso_data'=>'d','reembolso_obs'=>'s','informado_em'=>'t','baixa_em'=>'t','baixa_por'=>'s','criado_por'=>'s','criado_por_id'=>'s','criado_em'=>'t'],
  'fin_anexos' => ['id'=>'i','compra_id'=>'i','tipo'=>'s','caminho'=>'s','nome'=>'s','mime'=>'s','tamanho'=>'i','criado_em'=>'t'],
  'cobrancas' => ['id'=>'i','condominio_id'=>'s','competencia'=>'d','mensal'=>'b','descricao'=>'s','valor'=>'n','vencimento'=>'d','forma'=>'s','status'=>'s','email_em'=>'t','email_para'=>'s','email_erro'=>'s','asaas_id'=>'s','link'=>'s','boleto_url'=>'s','asaas_erro'=>'s','pago_em'=>'d','valor_pago'=>'n','pago_forma'=>'s','recibo_numero'=>'i','recibo_email_em'=>'t','nf_id'=>'s','nf_status'=>'s','nf_numero'=>'s','nf_pdf'=>'s','nf_xml'=>'s','nf_erro'=>'s','nf_email_em'=>'t','lembretes'=>'b','ambiente'=>'s','parte'=>'i','criado_por'=>'s','criado_em'=>'t'],
  'fin_relatorios' => ['id'=>'i','condominio_id'=>'s','titulo'=>'s','competencia'=>'d','caminho'=>'s','nome'=>'s','mime'=>'s','tamanho'=>'i','criado_por'=>'s','criado_em'=>'t'],
  'fin_eventos' => ['id'=>'i','compra_id'=>'i','cobranca_id'=>'i','texto'=>'s','quem'=>'s','quando'=>'t'],
  'limpeza_condominios' => ['condominio_id'=>'s','cod'=>'s','versao'=>'i','criado_em'=>'t'],
  'limpeza_dados' => ['condominio_id'=>'s','tipo'=>'s','id'=>'s','json'=>'j','dia'=>'d','versao'=>'i','apagado'=>'b','criado_em'=>'t'],
  'reclamacoes' => ['id'=>'i','cod'=>'s','condominio_id'=>'s','origem'=>'s','user_id'=>'s','autor'=>'s','nome'=>'s','contato'=>'s','area_id'=>'s','local'=>'s','assunto'=>'s','texto'=>'s','status'=>'s','resposta'=>'s','respondido_por'=>'s','respondido_em'=>'t','criado_em'=>'t'],
];
const CHAVE = ['equipe'=>['user_id'],'ordens_servico'=>['numero'],'config'=>['chave'],'fin_condominios'=>['condominio_id'],'limpeza_condominios'=>['condominio_id'],'limpeza_dados'=>['condominio_id','tipo','id']];   // as outras: id
const AUTOID = ['moradores','documentos','compras','fin_anexos','cobrancas','fin_relatorios','fin_acessos','fin_eventos','reclamacoes','relatorios','historico','fin_reajustes'];
const COM_HIST = ['condominios','moradores','documentos','ordens_servico','equipe','config','fin_config','fin_condominios','fin_acessos','compras','cobrancas','limpeza_dados','reclamacoes'];
const PADRAO = ['condominios'=>['dados'=>'{}'],'moradores'=>['dados'=>'{}'],'ordens_servico'=>['comentarios'=>'[]','historico'=>'[]','extra'=>'{}'],'conversas'=>['mensagens'=>'[]']];

function regras(string $t): array {
  $sim = fn() => true; $tudo = ['1=1', []];
  $at = Eu::papel('admin','gestor','atend'); $eq = Eu::papel(); $ad = Eu::admin(); $fin = Eu::fin();
  $setor = fn($l) => $at || ($eq && ($l['setor'] ?? null) === Eu::equipe()['setor']);
  $vSetor = $at ? $tudo : ($eq ? ['setor = ?', [Eu::equipe()['setor']]] : false);
  $conds = Eu::conds(); $cond = fn($c = 'condominio_id') => $conds ? ["$c IN (" . em($conds) . ')', $conds] : false;
  switch ($t) {
    case 'equipe': return ['ver'=>$eq ? $tudo : false, 'inserir'=>fn()=>$ad, 'alterar'=>fn()=>$ad, 'apagar'=>fn()=>$ad];
    case 'condominios': $g = Eu::papel('admin','gestor'); return ['ver'=>$eq ? $tudo : false, 'inserir'=>fn()=>$g, 'alterar'=>fn()=>$g, 'apagar'=>fn()=>$ad];
    case 'moradores': case 'documentos': return ['ver'=>$eq ? $tudo : false, 'inserir'=>fn()=>$at, 'alterar'=>fn()=>$at, 'apagar'=>fn()=>$at];
    case 'ordens_servico': return ['ver'=>$vSetor, 'inserir'=>fn()=>$eq, 'alterar'=>$setor, 'fica'=>$setor, 'apagar'=>fn()=>$ad];
    case 'conversas': return ['ver'=>$vSetor, 'inserir'=>fn()=>$eq, 'alterar'=>$setor, 'apagar'=>$setor];
    case 'config': return ['ver'=>$eq ? $tudo : ["chave IN ('servicos','voz')", []], 'inserir'=>fn()=>$ad, 'alterar'=>fn()=>$ad, 'apagar'=>fn()=>$ad];
    case 'historico': case 'relatorios': case 'limpeza_condominios': case 'limpeza_dados': return ['ver'=>$ad ? $tudo : false];
    case 'reclamacoes': return ['ver'=>$at ? $tudo : false];
    case 'fin_config': return ['ver'=>$ad ? $tudo : false, 'alterar'=>fn()=>$ad];
    case 'fin_condominios': return ['ver'=>$ad ? $tudo : false, 'inserir'=>fn()=>$ad, 'alterar'=>fn()=>$ad];   // valores: só a Administração geral
    case 'fin_reajustes': return ['ver'=>$ad ? $tudo : false];
    case 'fin_acessos': return ['ver'=>$ad ? $tudo : false, 'inserir'=>fn()=>$ad, 'alterar'=>fn()=>$ad, 'apagar'=>fn()=>$ad];
    case 'compras': return ['ver'=>vCompras(), 'inserir'=>fn($l)=>$ad || ($eq && compraNova($l)), 'alterar'=>fn($l)=>$fin || minhaCompra($l), 'fica'=>fn($n, $v)=>$n['criado_por_id'] === $v['criado_por_id'] && $n['criado_por'] === $v['criado_por'] && ($ad || ($n['status'] !== 'propria' && $n['condominio_id'] !== null && ($fin || compraPode($n, $v)))),
      'apagar'=>fn($l)=>$fin || (minhaCompra($l) && $l['status'] === 'rascunho')];
    case 'fin_anexos': $v = vCompras('c.'); return ['ver'=>$ad ? $tudo : ($v ? ['EXISTS (SELECT 1 FROM compras c WHERE c.id = fin_anexos.compra_id AND ' . $v[0] . ')', $v[1]] : false), 'inserir'=>fn($l)=>$ad || ($eq && anexoPode($l, true)), 'apagar'=>fn($l)=>$ad || ($eq && anexoPode($l, false))];
    case 'cobrancas': return ['ver'=>$ad || Eu::contador() ? $tudo : false, 'inserir'=>fn()=>$ad, 'alterar'=>fn()=>$ad];
    case 'fin_relatorios': return ['ver'=>$ad ? $tudo : $cond(), 'inserir'=>fn()=>$ad, 'apagar'=>fn()=>$ad];
    case 'fin_eventos': $v = $eq ? vCompras('c.') : false; return ['ver'=>$ad ? $tudo : ($v ? ['EXISTS (SELECT 1 FROM compras c WHERE c.id = fin_eventos.compra_id AND ' . $v[0] . ')', $v[1]] : false)];
  }
  throw new Recusa('Pedido inválido.', 'PGRST205', 404);
}
function vCompras(string $p = ''): array|false {
  if (Eu::admin()) return ['1=1', []];
  if (Eu::fin()) return ["{$p}status <> 'propria'", []];     // despesa da própria MM: só a Administração geral
  if (Eu::papel()) return ["({$p}status NOT IN ('propria','rascunho') OR ({$p}status = 'rascunho' AND {$p}criado_por_id = ?))", [Eu::id()]];
  $o = []; $v = []; $c = Eu::conds();
  if ($c) { $o[] = "({$p}status NOT IN ('rascunho','cancelado') AND {$p}condominio_id IN (" . em($c) . '))'; $v = $c; }
  if (Eu::contador()) $o[] = "({$p}status <> 'rascunho')";
  return $o ? ['(' . implode(' OR ', $o) . ')', $v] : false;
}
/* reembolso feito pela equipe: cada pessoa mexe só no que ela mesma pediu, e só enquanto o condomínio não pagou */
const COMPRA_EQUIPE = ['condominio_id','descricao','categoria','fornecedor','nota_numero','valor','data_compra','forma_pagamento','observacao','status'];
function minhaCompra(array $l): bool { return Eu::papel() && ($l['criado_por_id'] ?? null) === Eu::id() && in_array($l['status'], ['rascunho','solicitado','contestado'], true); }
function compraNova(array $l): bool { return !empty($l['condominio_id']) && ($l['status'] ?? 'rascunho') === 'rascunho' && !array_diff(array_keys($l), COMPRA_EQUIPE); }
function compraPode(array $n, array $v): bool {
  foreach ($v as $c => $x) if (!in_array($c, COMPRA_EQUIPE, true) && $n[$c] !== $x && !($n[$c] === null && in_array($c, ['contestacao','email_erro'], true))) return false;
  if ($n['status'] === $v['status'] || $n['status'] === 'cancelado') return true;
  if ($n['status'] !== 'solicitado') return false;
  if (valor("SELECT 1 FROM fin_anexos WHERE compra_id = ? AND tipo = 'nota' LIMIT 1", [$v['id']]) === null) throw new Recusa('Compra sem nota fiscal. Anexe a nota antes de pedir o reembolso.');
  return true;
}
function anexoPode(array $a, bool $novo): bool {
  if (!in_array($a['tipo'] ?? '', ['nota','solicitacao'], true)) return false;
  $c = uma('SELECT * FROM compras WHERE id = ?', [$a['compra_id'] ?? 0]); if (!$c || $c['status'] === 'propria' || !(Eu::fin() || minhaCompra($c))) return false;
  $p = (string)($a['caminho'] ?? ''); return !$novo || (str_starts_with($p, $c['condominio_id'] . ($a['tipo'] === 'nota' ? '/notas/' : '/solicitacoes/')) && is_file(caminho('financeiro', $p)));
}
function chave(string $t): array { return CHAVE[$t] ?? ['id']; }

/* do navegador para o banco */
function paraBanco(string $t, string $c, mixed $v): mixed {
  $tipo = COLS[$t][$c] ?? throw new Recusa('Campo desconhecido: ' . $c, 'PGRST204');
  if ($tipo === 'j') return $v === null ? ($t === 'config' ? 'null' : null) : js($v);
  if ($v === null) return null;
  if (!is_scalar($v)) throw new Recusa('Dados em formato inválido.', '22P02');
  $mau = fn() => throw new Recusa('Dados em formato inválido.', '22P02');
  switch ($tipo) {
    case 'i': return is_int($v) || preg_match('/^-?\d{1,18}$/D', (string)$v) ? (int)$v : $mau();
    case 'n': return is_numeric($v) ? number_format((float)$v, 2, '.', '') : $mau();
    case 'b': return is_bool($v) ? (int)$v : (in_array($v, ['true', 1, '1'], true) ? 1 : (in_array($v, ['false', 0, '0'], true) ? 0 : $mau()));
    case 'd': return dataOk($v) ? $v : $mau();
    case 't': try { return (new DateTime((string)$v))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.v'); } catch (Exception) { $mau(); }
  }
  return is_bool($v) ? ($v ? 'true' : 'false') : (string)$v;
}
/* do banco para o navegador */
function paraTela(string $t, array $l): array {
  $r = [];
  foreach ($l as $c => $v) {
    $tipo = COLS[$t][$c] ?? null; if ($tipo === null) continue;
    $r[$c] = $v === null ? null : match ($tipo) { 'i' => (int)$v, 'n' => (float)$v, 'b' => (bool)$v, 'j' => json_decode($v), 't' => iso($v), default => (string)$v };
  }
  return $r;
}
function historico(string $t, string $op, array $antes): void {
  if (!in_array($t, COM_HIST, true) && !($t === 'conversas' && $op === 'DELETE')) return;
  q('INSERT INTO historico (tabela, operacao, antes, quem, quem_email) VALUES (?,?,?,?,?)', [$t, $op, js(paraTela($t, $antes)), Eu::id(), Eu::id() ? valor('SELECT email FROM equipe WHERE user_id = ?', [Eu::id()]) : null]);
}

/* ---- gravação de uma linha, com as regras automáticas ---- */
function porChave(string $t, array $l, bool $trava = false): ?array {
  $k = chave($t); return uma("SELECT * FROM `$t` WHERE " . implode(' AND ', array_map(fn($c) => "`$c` = ?", $k)) . ($trava ? ' FOR UPDATE' : ''), array_map(fn($c) => $l[$c], $k));
}
function nova(string $t, array $l): array {
  if ($t === 'compras' || $t === 'cobrancas') $l['criado_por'] = Eu::quem(); if ($t === 'compras') $l['criado_por_id'] = Eu::id();
  if ($t === 'compras' && ($l['status'] ?? '') === 'solicitado' && empty($l['solicitado_em'])) $l['solicitado_em'] = agora();
  foreach (PADRAO[$t] ?? [] as $c => $v) $l[$c] ??= $v;
  if ($t === 'limpeza_dados') $l += indice($l);
  $c = array_keys($l);
  q("INSERT INTO `$t` (" . implode(',', array_map(fn($x) => "`$x`", $c)) . ') VALUES (' . em($c) . ')', array_values($l));
  $id = bd()->lastInsertId();
  if (in_array($t, AUTOID, true)) $l['id'] = (int)$id; elseif ($t === 'ordens_servico' && empty($l['numero'])) $l['numero'] = (int)$id;
  $r = porChave($t, $l); depois($t, null, $r); mudou($t); return $r;
}
function indice(array $l): array {          // colunas de busca da limpeza
  $j = json_decode($l['json']); $ts = tx($j, 'ts');
  return ['rot' => corta(tx($j, 'rot'), 190), 'st' => corta(tx($j, 'st'), 20), 'area' => corta(tx($j, 'area'), 190), 'k' => corta(tx($j, 'k'), 190), 'ts' => $ts !== null && preg_match('/^\d{1,18}$/D', $ts) ? (int)$ts : null];
}
function altera(string $t, array $velho, array $m): array {
  $novo = array_merge($velho, $m); $dif = fn(string ...$c) => (bool)array_filter($c, fn($x) => (string)$novo[$x] !== (string)$velho[$x]);
  if ($t === 'equipe' && $velho['papel'] === 'admin' && $novo['papel'] !== 'admin') umAdmin($velho['user_id']);
  if ($t === 'compras') {
    if (in_array($velho['status'], ['em_conferencia','reembolsado'], true) && $dif('valor','condominio_id')) throw new Recusa('Compra já paga pelo condomínio não pode mudar de valor nem de condomínio');
    if ($novo['status'] === 'solicitado' && !$novo['solicitado_em']) $m['solicitado_em'] = agora();
  }
  if ($t === 'cobrancas' && ($velho['asaas_id'] !== null || $velho['status'] === 'paga') && $dif('valor','vencimento','condominio_id')) throw new Recusa('Cobrança já emitida não pode mudar; cancele e gere outra');
  if ($t === 'limpeza_dados' && isset($m['json'])) $m += indice($m);
  $m = array_filter($m, fn($v, $c) => !array_key_exists($c, $velho) || $v === null || $velho[$c] === null ? $v !== ($velho[$c] ?? null) : (string)$v !== (string)$velho[$c], ARRAY_FILTER_USE_BOTH);
  if (!$m) return $velho;
  $k = chave($t);
  q("UPDATE `$t` SET " . implode(', ', array_map(fn($c) => "`$c` = ?", array_keys($m))) . ' WHERE ' . implode(' AND ', array_map(fn($c) => "`$c` = ?", $k)), [...array_values($m), ...array_map(fn($c) => $velho[$c], $k)]);
  historico($t, 'UPDATE', $velho); $r = porChave($t, array_merge($velho, $m)); depois($t, $velho, $r); mudou($t); return $r;
}
function apaga(string $t, array $l): void {
  if ($t === 'equipe' && $l['papel'] === 'admin') umAdmin($l['user_id']);
  if ($t === 'compras' && !in_array($l['status'], ['rascunho','propria'], true)) throw new Recusa('Compra já enviada não pode ser apagada; use Cancelar');
  if ($t === 'condominios') foreach (['moradores','documentos','fin_acessos','limpeza_dados','reclamacoes'] as $f)   // o que vai junto também fica na lixeira
    foreach (linhas("SELECT * FROM `$f` WHERE condominio_id = ?", [$l['id']]) as $x) { historico($f, 'DELETE', $x); if ($f === 'fin_acessos') q('DELETE FROM fin_acessos WHERE id = ?', [$x['id']]); }
  $k = chave($t);
  q("DELETE FROM `$t` WHERE " . implode(' AND ', array_map(fn($c) => "`$c` = ?", $k)), array_map(fn($c) => $l[$c], $k));
  historico($t, 'DELETE', $l); mudou($t);
}
function umAdmin(string $menos): void {
  if (!linhas("SELECT user_id FROM equipe WHERE papel = 'admin' AND user_id <> ? FOR UPDATE", [$menos])) throw new Recusa('Precisa ficar pelo menos uma pessoa com Administração geral');
}
function evento(?int $compra, ?int $cob, string $txt): void { q('INSERT INTO fin_eventos (compra_id, cobranca_id, texto, quem) VALUES (?,?,?,?)', [$compra, $cob, $txt, Eu::quem()]); }
function depois(string $t, ?array $v, array $n): void {
  if ($t === 'compras') {
    $id = (int)$n['id']; $s = $n['status'];
    if (!$v) evento($id, null, 'Compra lançada');
    if (!$v ? $s !== 'solicitado' : $s === $v['status']) return;
    evento($id, null, match ($s) {
      'solicitado' => $v && $v['status'] === 'em_conferencia' ? 'Pagamento devolvido ao condomínio: ' . $n['devolvido_motivo'] : 'Reembolso solicitado ao condomínio',
      'contestado' => 'Condomínio pediu revisão: ' . $n['contestacao'], 'em_conferencia' => 'Condomínio informou o pagamento e anexou o comprovante',
      'reembolsado' => 'Reembolso conferido e baixado', 'cancelado' => 'Compra cancelada', 'propria' => 'Marcada como despesa da MM', default => 'Voltou para rascunho' });
  }
  if ($t === 'cobrancas') {
    $id = (int)$n['id'];
    if (!$v) { evento(null, $id, 'Cobrança gerada'); return; }
    if ($n['status'] !== $v['status']) evento(null, $id, match ($n['status']) { 'paga' => 'Pagamento confirmado, recibo nº ' . $n['recibo_numero'], 'cancelada' => 'Cobrança cancelada', 'estornada' => 'Pagamento estornado', default => 'Cobrança reaberta' });
    if ($n['asaas_id'] !== $v['asaas_id'] && $n['asaas_id'] !== null) evento(null, $id, 'Boleto/Pix emitido no Asaas');
    if ($n['nf_status'] !== $v['nf_status'] && $n['nf_status'] !== null) evento(null, $id, match ($n['nf_status']) { 'agendada' => 'Nota fiscal pedida', 'emitida' => 'Nota fiscal emitida' . ($n['nf_numero'] ? ' nº ' . $n['nf_numero'] : ''), 'cancelada' => 'Nota fiscal cancelada', default => 'Nota fiscal com erro: ' . $n['nf_erro'] });
  }
}

/* ---- pedidos da tela: ler, inserir, gravar, alterar, apagar ---- */
function onde(string $t, object $p): array {
  $w = []; $v = [];
  foreach ($p->filtros ?? [] as $f) {
    if (!is_array($f) || count($f) !== 3 || !isset(COLS[$t][$f[1]])) throw new Recusa('Pedido inválido.');
    [$op, $c, $x] = $f;
    if ($op === 'eq') { if ($x === null) $w[] = '0=1'; else { $w[] = "`$t`.`$c` = ?"; $v[] = paraBanco($t, $c, $x); } }
    elseif ($op === 'in' && is_array($x)) { if (!$x) $w[] = '0=1'; else { $w[] = "`$t`.`$c` IN (" . em($x) . ')'; foreach ($x as $y) $v[] = paraBanco($t, $c, $y); } }
    else throw new Recusa('Pedido inválido.');
  }
  return [$w ? implode(' AND ', $w) : '1=1', $v, count($w)];
}
function tabela(object $p): mixed {
  $t = (string)($p->t ?? ''); if (!isset(COLS[$t])) throw new Recusa('Pedido inválido.', 'PGRST205', 404);
  $r = regras($t); [$w, $v, $n] = onde($t, $p); $acao = $p->acao ?? 'ler'; $volta = !empty($p->volta);
  $cols = ($p->cols ?? '*') === '*' ? array_keys(COLS[$t]) : array_map('trim', explode(',', (string)$p->cols));
  foreach ($cols as $c) if (!isset(COLS[$t][$c])) throw new Recusa('Campo desconhecido: ' . $c, 'PGRST204');
  if ($acao === 'ler') {
    if (!$r['ver']) { if (!Eu::id() && $t !== 'config') throw new Recusa('Entre de novo para continuar.', 'PGRST301', 401); return []; }
    $sql = 'SELECT ' . implode(',', array_map(fn($c) => "`$t`.`$c`", $cols)) . " FROM `$t` WHERE ($w) AND (" . $r['ver'][0] . ')'; $o = [];
    foreach ($p->ordem ?? [] as $x) { if (!is_array($x) || !isset(COLS[$t][$x[0] ?? ''])) throw new Recusa('Pedido inválido.'); $o[] = "`$t`.`{$x[0]}`" . (($x[1] ?? true) ? '' : ' DESC'); }
    if ($o) $sql .= ' ORDER BY ' . implode(',', $o);
    if (isset($p->de, $p->ate)) $sql .= ' LIMIT ' . max(0, (int)$p->ate - (int)$p->de + 1) . ' OFFSET ' . max(0, (int)$p->de);
    return array_map(fn($l) => paraTela($t, $l), linhas($sql, [...$v, ...$r['ver'][1]]));
  }
  if (!Eu::id()) throw new Recusa('Entre de novo para continuar.', 'PGRST301', 401);
  $sai = junto(function () use ($p, $t, $r, $w, $v, $n, $acao) {
    $sai = [];
    if ($acao === 'inserir' || $acao === 'gravar') {
      if (!isset($r['inserir'])) negar();
      $ls = is_array($p->linhas ?? null) ? $p->linhas : [$p->linhas ?? null]; if (count($ls) > 2000) throw new Recusa('Pedido grande demais.');
      $conf = chave($t); if (!empty($p->conflito)) { $conf = array_map('trim', explode(',', $p->conflito)); if ($conf !== chave($t) && !($t === 'moradores' && $conf === ['condominio_id','torre','unidade'])) throw new Recusa('Pedido inválido.'); }
      foreach ($ls as $o) {
        if (!is_object($o)) throw new Recusa('Dados em formato inválido.', '22P02');
        $l = []; foreach (get_object_vars($o) as $c => $x) $l[$c] = paraBanco($t, (string)$c, $x);
        if (in_array($t, AUTOID, true) && array_key_exists('id', $l)) throw new Recusa('Dados em formato inválido.', '428C9');
        if (!$r['inserir']($l)) negar();
        $velho = null;
        if ($acao === 'gravar' && !array_filter($conf, fn($c) => !isset($l[$c]))) $velho = uma("SELECT * FROM `$t` WHERE " . implode(' AND ', array_map(fn($c) => "`$c` = ?", $conf)) . ' FOR UPDATE', array_map(fn($c) => $l[$c], $conf));
        if ($velho) { if (!isset($r['alterar']) || !$r['alterar']($velho) || (isset($r['fica']) && !$r['fica'](array_merge($velho, $l), $velho))) negar(); $sai[] = altera($t, $velho, $l); }
        else $sai[] = nova($t, $l);
      }
      return $sai;
    }
    if (!$n) throw new Recusa('Pedido sem filtro.');       // nunca mexe na tabela inteira
    if (!in_array($acao, ['alterar','apagar'], true)) throw new Recusa('Pedido inválido.');
    if (!isset($r[$acao])) negar();
    if (!$r['ver']) return [];
    $ls = array_filter(linhas("SELECT `$t`.* FROM `$t` WHERE ($w) AND (" . $r['ver'][0] . ') FOR UPDATE', [...$v, ...$r['ver'][1]]), $r[$acao]);
    if ($acao === 'apagar') { foreach ($ls as $l) { apaga($t, $l); $sai[] = $l; } return $sai; }
    $m = []; foreach (get_object_vars($p->linhas ?? new stdClass) as $c => $x) { if (in_array($c, chave($t), true)) throw new Recusa('Pedido inválido.'); $m[$c] = paraBanco($t, (string)$c, $x); }
    foreach ($ls as $l) { if (isset($r['fica']) && !$r['fica'](array_merge($l, $m), $l)) negar(); $sai[] = altera($t, $l, $m); }
    return $sai;
  });
  return $volta ? array_map(fn($l) => array_intersect_key(paraTela($t, $l), array_flip($cols)), $sai) : null;
}
