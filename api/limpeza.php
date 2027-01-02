<?php
declare(strict_types=1);
/* Limpeza por ambiente e reclamações */
const SEM_COND = 'O seu acesso não abre este condomínio.';

/* quem é a pessoa neste condomínio: equipe da MM, ou quem entrou por link */
function limpeza_quem(string $cond): ?array {
  if (!Eu::etapas()) return null;
  if ($e = Eu::equipe()) { $p = ['admin' => 'admin', 'gestor' => 'admin', 'atend' => 'zelador', 'man' => 'zelador'][$e['papel']] ?? null; return $p ? ['id' => 'mm-' . Eu::id(), 'nome' => $e['nome'], 'papel' => $p, 'mm' => true] : null; }
  $j = valor("SELECT d.json FROM limpeza_acessos a JOIN limpeza_dados d ON d.condominio_id = a.condominio_id AND d.tipo = 'pessoa' AND d.id = a.pessoa_id AND d.apagado = 0 WHERE a.user_id = ? AND a.condominio_id = ?", [Eu::id(), $cond]);
  if ($j === null) return null; $p = json_decode($j);
  return ['id' => tx($p, 'id'), 'nome' => tx($p, 'nome'), 'papel' => tx($p, 'papel'), 'mm' => false];
}
function f_limpeza_eu(): ?array {
  if (Eu::equipe()) return limpeza_quem('');
  $c = valor('SELECT condominio_id FROM limpeza_acessos WHERE user_id = ?', [Eu::id()]); if ($c === null) return null;
  $q = limpeza_quem($c); return $q ? $q + ['cond' => $c] : null;
}
function f_limpeza_resumo(): array {
  $q = limpeza_quem(''); if (!$q || !$q['mm']) throw new Recusa('O seu acesso não abre esta área.'); $h = hojeSP();
  $x = array_column(linhas("SELECT condominio_id, SUM(tipo='area') areas, COUNT(DISTINCT IF(tipo='ex' AND dia=?, k, NULL)) hoje, SUM(tipo='ex' AND st<=>'conf') conferir,
      SUM(tipo='ex' AND dia=? AND st<=>'ref' AND NOT EXISTS (SELECT 1 FROM limpeza_dados n WHERE n.condominio_id=d.condominio_id AND n.tipo='ex' AND n.apagado=0 AND n.dia=? AND n.k=d.k AND n.ts>d.ts)) refazer,
      SUM(tipo='oc' AND st<=>'aberta') oc, MAX(IF(tipo='ex', dia, NULL)) ultimo
    FROM limpeza_dados d WHERE apagado=0 AND (tipo IN ('area','oc') OR (tipo='ex' AND dia>?)) GROUP BY condominio_id", [$h, $h, $h, diaSP(-45)]), null, 'condominio_id');
  return array_map(function ($c) use ($x) { $y = $x[$c['id']] ?? []; return ['id' => $c['id'], 'nome' => $c['nome'], 'bairro' => $c['bairro'], 'areas' => (int)($y['areas'] ?? 0), 'hoje' => (int)($y['hoje'] ?? 0), 'conferir' => (int)($y['conferir'] ?? 0), 'refazer' => (int)($y['refazer'] ?? 0), 'ocorrencias' => (int)($y['oc'] ?? 0), 'ultimo' => $y['ultimo'] ?? null]; },
    linhas('SELECT id, nome, bairro FROM condominios ORDER BY nome COLLATE utf8mb4_unicode_ci'));
}
function limpeza_abre(string $c): void { q('INSERT IGNORE INTO limpeza_condominios (condominio_id, cod) SELECT id, ? FROM condominios WHERE id = ?', [substr(bin2hex(random_bytes(8)), 0, 12), $c]); }
const ULTIMA = "(d.st <> 'ref' AND NOT EXISTS (SELECT 1 FROM limpeza_dados n WHERE n.condominio_id = d.condominio_id AND n.tipo = 'ex' AND n.apagado = 0 AND n.rot = d.rot AND n.st <> 'ref' AND (n.dia > d.dia OR (n.dia = d.dia AND n.id > d.id))))";
function f_limpeza_ler(object $a): array {
  $c = (string)($a->p_cond ?? ''); $desde = (int)($a->p_desde ?? 0); $q = limpeza_quem($c); if (!$q) throw new Recusa(SEM_COND, '42501');
  $k = uma('SELECT nome, endereco, bairro FROM condominios WHERE id = ?', [$c]); if (!$k) throw new Recusa('Condomínio não encontrado.');
  return junto(function () use ($a, $c, $desde, $q, $k) {   // mesma fotografia do banco para a versão e os dados
    if (valor('SELECT 1 FROM limpeza_condominios WHERE condominio_id = ?', [$c]) === null) limpeza_abre($c);
    $l = uma('SELECT cod, versao FROM limpeza_condominios WHERE condominio_id = ?', [$c]); $corte = diaSP(-min(max((int)($a->p_dias ?? 45), 1), 800));
    $r = $desde > 0 ? linhas('SELECT tipo, id, json, apagado FROM limpeza_dados WHERE condominio_id = ? AND versao <= ? AND versao > ? ORDER BY criado_em, id', [$c, $l['versao'], $desde])
      : linhas("SELECT d.tipo, d.id, d.json, d.apagado FROM limpeza_dados d WHERE d.condominio_id = ? AND d.versao <= ? AND d.apagado = 0 AND (d.tipo NOT IN ('ex','oc') OR d.dia >= ? OR (d.tipo = 'oc' AND d.st <=> 'aberta') OR (d.tipo = 'ex' AND " . ULTIMA . ')) ORDER BY d.criado_em, d.id', [$c, $l['versao'], $corte]);
    $mm = new stdClass; foreach (linhas('SELECT user_id, nome FROM equipe') as $e) $mm->{'mm-' . $e['user_id']} = $e['nome'];
    return ['versao' => (int)$l['versao'], 'cod' => $l['cod'], 'desde' => $corte, 'eu' => $q, 'cond' => ['nome' => $k['nome'], 'end' => implode(', ', array_filter([$k['endereco'], $k['bairro']], fn($x) => (string)$x !== ''))], 'mm' => $mm,
      'itens' => array_map(fn($d) => $d['apagado'] ? ['t' => $d['tipo'], 'id' => $d['id'], 'x' => 1] : ['t' => $d['tipo'], 'id' => $d['id'], 'j' => json_decode($d['json'])], $r)];
  });
}
/* confere o que cada perfil pode fazer e devolve como o registro fica (null = apagar) */
function limpeza_regra(array $q, string $t, string $id, ?object $novo, ?object $velho): ?object {
  $p = $q['papel']; $h = hojeSP(); $nao = 'O seu acesso não permite essa mudança.'; $inv = 'Dados em formato inválido.';
  $mais = function (object $o, array $m): object { $o = clone $o; foreach ($m as $k => $v) $o->$k = $v; return $o; };
  if ($t === 'ex') {
    if (!$novo) throw new Recusa($nao);
    if (!$velho) {
      if ($p !== 'equipe') throw new Recusa('Só a equipe de limpeza registra o serviço.');
      $d = tx($novo, 'data'); if (!dataOk($d) || $d > $h || $d < diaSP(-7)) throw new Recusa('Data do registro inválida.');
      if (!preg_match('/^[A-Za-z0-9_.|:-]{1,120}$/D', tx($novo, 'k') ?? '') || !is_array($novo->itens ?? null) || !is_array($novo->antes ?? null) || !is_array($novo->depois ?? null)) throw new Recusa($inv);
      $n = clone $novo; unset($n->conf); $ag = (int)floor(microtime(true) * 1000); $ts = tx($novo, 'ts') ?? '';
      return $mais($n, ['id' => $id, 'por' => $q['id'], 'st' => 'conf', 'ts' => preg_match('/^\d{12,14}$/D', $ts) ? min((int)$ts, $ag) : $ag]);
    }
    if ($p === 'equipe') { if (tx($velho, 'por') === $q['id']) return $velho; throw new Recusa($nao); }   // reenvio do próprio registro não muda nada
    $st = tx($novo, 'st'); if (!in_array($st, ['ok', 'ress', 'ref'], true) || !is_object($novo->conf ?? null)) throw new Recusa($nao);
    return $mais($velho, ['st' => $st, 'conf' => $mais($novo->conf, ['por' => tx($velho, 'st') === $st && is_object($velho->conf ?? null) ? tx($velho->conf, 'por') : $q['id']])]);
  }
  if ($t === 'oc') {
    if (!$novo) throw new Recusa($nao);
    if (!$velho) { $n = clone $novo; unset($n->res); return $mais($n, ['id' => $id, 'por' => $q['nome'], 'st' => 'aberta', 'data' => $h]); }
    if ($p === 'equipe') throw new Recusa($nao);
    $st = tx($novo, 'st'); if (!in_array($st, ['aberta', 'resolvida'], true)) throw new Recusa($inv);
    return $mais($velho, ['st' => $st] + (is_object($novo->res ?? null) ? ['res' => $mais($novo->res, ['por' => $q['nome']])] : []));
  }
  if ($p !== 'admin') throw new Recusa($nao);
  if ($t === 'geral') { if (!$novo || $id !== 'geral' || !is_object($novo->cfg ?? null)) throw new Recusa($nao); return $novo; }
  if (!$novo) return null;
  if ((tx($novo, 'nome') ?? '') === '') throw new Recusa('Falta o nome.');
  if ($t === 'pessoa' && !in_array(tx($novo, 'papel'), ['admin', 'zelador', 'equipe'], true)) throw new Recusa('Escolha o acesso da pessoa.');
  if (($t === 'area' || $t === 'off') && !is_array($novo->rots ?? null)) throw new Recusa($inv);
  return $mais($novo, ['id' => $id]);
}
function limpeza_versao(string $c): int {     // um gravador por vez em cada condomínio
  q('UPDATE limpeza_condominios SET versao = versao + 1 WHERE condominio_id = ?', [$c]); return (int)valor('SELECT versao FROM limpeza_condominios WHERE condominio_id = ? FOR UPDATE', [$c]);
}
function f_limpeza_gravar(object $a): array {
  $c = (string)($a->p_cond ?? ''); $muda = $a->p_muda ?? null; $q = limpeza_quem($c); if (!$q) throw new Recusa(SEM_COND, '42501');
  if (!is_array($muda) || !$muda || count($muda) > 200) throw new Recusa('Pedido inválido.');
  return junto(function () use ($c, $muda, $q) {
    limpeza_abre($c); $v = limpeza_versao($c); if (!$v) throw new Recusa('Condomínio não encontrado.'); $itens = [];
    foreach ($muda as $m) {
      $t = tx($m, 't') ?? ''; $i = tx($m, 'id') ?? ''; $novo = is_object($m) && !property_exists($m, 'x') ? ($m->j ?? null) : null;
      if (!in_array($t, ['geral', 'pessoa', 'area', 'off', 'ex', 'oc'], true) || !preg_match('/^[A-Za-z0-9_.-]{1,80}$/D', $i)) throw new Recusa('Pedido inválido.');
      if ($novo !== null && !is_object($novo)) throw new Recusa('Dados em formato inválido.');
      if ($novo) { $s = js($novo); if (mb_strlen($s) > 60000 || str_contains($s, 'data:image')) throw new Recusa('Dados grandes demais.'); }
      $l = uma('SELECT * FROM limpeza_dados WHERE condominio_id = ? AND tipo = ? AND id = ?', [$c, $t, $i]); $velho = $l && !$l['apagado'] ? json_decode($l['json']) : null;
      if ($t === 'ex' && !$velho && $novo && valor("SELECT 1 FROM limpeza_dados WHERE condominio_id = ? AND tipo IN ('area','off') AND id = ? LIMIT 1", [$c, tx($novo, 'area') ?? '']) === null) throw new Recusa('Este ambiente não existe mais.');
      $fim = limpeza_regra($q, $t, $i, $novo, $velho);
      if (!$fim) {
        if ($l) altera('limpeza_dados', $l, ['apagado' => 1, 'versao' => $v]);
        if ($t === 'pessoa') tirarAcesso($c, $i);
        $itens[] = ['t' => $t, 'id' => $i, 'x' => 1];
      } else {
        $dia = in_array($t, ['ex', 'oc'], true) ? tx($fim, 'data') : null; if ($dia !== null && !dataOk($dia)) throw new Recusa('Dados em formato inválido.');
        $n = ['json' => js($fim), 'dia' => $dia, 'versao' => $v, 'apagado' => 0];
        if ($l) altera('limpeza_dados', $l, $n); else nova('limpeza_dados', ['condominio_id' => $c, 'tipo' => $t, 'id' => $i] + $n);
        $itens[] = ['t' => $t, 'id' => $i, 'j' => $fim];
      }
    }
    return ['versao' => $v, 'itens' => $itens];
  });
}
function tirarAcesso(string $c, string $pessoa): void {   // o link antigo para de funcionar na hora
  foreach (linhas('SELECT a.user_id, u.email FROM limpeza_acessos a JOIN usuarios u ON u.id = a.user_id WHERE a.condominio_id = ? AND a.pessoa_id = ?', [$c, $pessoa]) as $x) {
    q('DELETE FROM limpeza_acessos WHERE user_id = ?', [$x['user_id']]);
    if (preg_match(RE_LIMPEZA, $x['email'])) q('DELETE FROM usuarios WHERE id = ?', [$x['user_id']]);
  }
}
function f_limpeza_acesso(object $a): void {
  if (!Eu::papel('admin', 'gestor')) throw new Recusa('Só a administração da MM gera o acesso.');
  $c = (string)($a->p_cond ?? ''); $p = (string)($a->p_pessoa ?? ''); $u = (string)($a->p_user ?? '');
  junto(function () use ($c, $p, $u) {
    if (valor("SELECT 1 FROM limpeza_dados WHERE condominio_id = ? AND tipo = 'pessoa' AND id = ? AND apagado = 0", [$c, $p]) === null) throw new Recusa('Pessoa não encontrada.');
    $em = valor('SELECT email FROM usuarios WHERE id = ?', [$u]);
    if ($em === null || !preg_match(RE_LIMPEZA, $em) || valor('SELECT 1 FROM equipe WHERE user_id = ?', [$u]) || valor('SELECT 1 FROM limpeza_acessos WHERE user_id = ?', [$u])) throw new Recusa('Acesso inválido.');
    tirarAcesso($c, $p); q('INSERT INTO limpeza_acessos (user_id, condominio_id, pessoa_id) VALUES (?,?,?)', [$u, $c, $p]);
  });
}
/* página do QR Code: 7 dias do ambiente, sem fotos, observações nem sobrenomes */
function f_limpeza_publico(object $a): array {
  $erro = 'Este QR Code não corresponde a nenhuma área cadastrada.'; $area = (string)($a->p_area ?? '');
  $c = uma('SELECT k.id, k.nome FROM limpeza_condominios l JOIN condominios k ON k.id = l.condominio_id WHERE l.cod = ?', [(string)($a->p_cod ?? '')]); if (!$c) throw new Recusa($erro);
  $pega = fn($t, $i) => valor('SELECT json FROM limpeza_dados WHERE condominio_id = ? AND tipo = ? AND id = ? AND apagado = 0', [$c['id'], $t, $i]);
  $ar = $pega('area', $area); if ($ar === null) throw new Recusa($erro); $ar = json_decode($ar); $g = json_decode($pega('geral', 'geral') ?? '{}'); $quem = [];
  foreach ($ar->rots ?? [] as $r) $quem[] = tx($r, 'resp');
  $ex = array_map(function ($d) use (&$quem) {
    $j = json_decode($d['json']); $r = ['id' => $d['id']]; foreach (['k', 'area', 'rot', 'data', 'slot', 'prazo', 'por', 'ini', 'fim', 'ts'] as $k) $r[$k] = $j->$k ?? null;
    $r += ['itens' => [], 'antes' => [], 'depois' => [], 'obs' => '', 'st' => $j->st ?? null]; $quem[] = tx($j, 'por');
    if (isset($j->conf)) { $r['conf'] = ['por' => $j->conf->por ?? null, 'motivo' => '', 'nota' => '', 'fotos' => []]; $quem[] = tx($j->conf, 'por'); }
    return $r;
  }, linhas("SELECT d.id, d.json FROM limpeza_dados d WHERE d.condominio_id = ? AND d.tipo = 'ex' AND d.apagado = 0 AND d.area = ? AND (d.dia >= ? OR " . ULTIMA . ') ORDER BY d.criado_em, d.id', [$c['id'], $area, diaSP(-6)]));
  $quem = array_values(array_unique(array_filter($quem, 'is_string')));
  $ps = $quem ? array_map(function ($d) { $j = json_decode($d['json']); return ['id' => $d['id'], 'nome' => tx($j, 'terc') === 'true' ? tx($j, 'nome') : explode(' ', tx($j, 'nome') ?? '')[0], 'papel' => $j->papel ?? null, 'func' => '']; },
    linhas("SELECT id, json FROM limpeza_dados WHERE condominio_id = ? AND tipo = 'pessoa' AND apagado = 0 AND id IN (" . em($quem) . ')', [$c['id'], ...$quem])) : [];
  return ['v' => 2, 'off' => [], 'inicio' => $g->inicio ?? null, 'cond' => ['nome' => $c['nome'], 'end' => '', 'sind' => ''], 'cfg' => ['reqQR' => false], 'pessoas' => $ps, 'areas' => [$ar], 'ex' => $ex, 'oc' => [], 'sess' => null];
}
function f_limpeza_aviso(object $a): void {
  $p = $a->p ?? null; $n = limpo(tx($p, 'por'), 80); $d = limpo(tx($p, 'desc'), 1000); $area = (string)($a->p_area ?? ''); if ($d === '') throw new Recusa('Conte o que aconteceu.');
  junto(function () use ($a, $p, $n, $d, $area) {
    $c = valor('SELECT condominio_id FROM limpeza_condominios WHERE cod = ?', [(string)($a->p_cod ?? '')]);
    if ($c === null || valor("SELECT 1 FROM limpeza_dados WHERE condominio_id = ? AND tipo = 'area' AND id = ? AND apagado = 0", [$c, $area]) === null) throw new Recusa('Área não encontrada.');
    $v = limpeza_versao($c);
    if ((int)valor("SELECT COUNT(*) FROM limpeza_dados WHERE condominio_id = ? AND tipo = 'oc' AND JSON_VALUE(json,'$.por') LIKE 'Morador%' AND criado_em > UTC_TIMESTAMP(3) - INTERVAL 10 MINUTE", [$c]) >= 15) throw new Recusa('Muitos avisos agora. Tente de novo em alguns minutos.');
    $i = 'oc-' . substr(bin2hex(random_bytes(8)), 0, 12); $tp = corta(tx($p, 'tipo') ?? '', 60);
    nova('limpeza_dados', ['condominio_id' => $c, 'tipo' => 'oc', 'id' => $i, 'dia' => hojeSP(), 'versao' => $v, 'json' => js(['id' => $i, 'data' => hojeSP(), 'hora' => hojeSP('H:i'), 'area' => $area, 'tipo' => $tp === '' ? 'Reclamação de morador' : $tp, 'desc' => $d, 'fotos' => [], 'st' => 'aberta', 'por' => $n === '' ? 'Morador' : "Morador ($n)"])]);
  });
}

/* ---- reclamações ---- */
function recl_criar(string $c, string $origem, ?string $autor, ?string $nome, ?string $area, mixed $p): string {
  $t = limpo(tx($p, 'texto'), 1500); $as = limpo(tx($p, 'assunto'), 60); if (mb_strlen($t) < 3) throw new Recusa('Conte o que aconteceu.');
  return junto(function () use ($c, $origem, $autor, $nome, $area, $p, $t, $as) {
    valor('SELECT id FROM condominios WHERE id = ? FOR UPDATE', [$c]);
    foreach ([[10, 15], [1440, 150]] as [$min, $max]) if ((int)valor('SELECT COUNT(*) FROM reclamacoes WHERE condominio_id = ? AND origem = ? AND criado_em > UTC_TIMESTAMP(3) - INTERVAL ? MINUTE', [$c, $origem, $min]) >= $max) throw new Recusa('Muitas reclamações agora. Tente de novo mais tarde.');
    $l = '';
    if ($area !== null) { $j = valor("SELECT json FROM limpeza_dados WHERE condominio_id = ? AND tipo = 'area' AND id = ? AND apagado = 0", [$c, $area]); if ($j === null) throw new Recusa('Este lugar não está mais cadastrado.'); $l = corta(tx(json_decode($j), 'nome') ?? '', 120); }
    $cod = bin2hex(random_bytes(16));
    nova('reclamacoes', ['cod' => $cod, 'condominio_id' => $c, 'origem' => $origem, 'user_id' => $origem === 'morador' ? null : Eu::id(), 'autor' => $autor, 'nome' => limpo($nome, 80), 'contato' => limpo(tx($p, 'contato'), 80), 'area_id' => $area, 'local' => $l, 'assunto' => $as === '' ? 'Outro' : $as, 'texto' => $t]);
    return $cod;
  });
}
function recl_lista(string $onde, array $v): array {
  return array_map(fn($r) => ['cod' => $r['cod'], 'cond' => $r['cond'], 'local' => $r['local'], 'assunto' => $r['assunto'], 'texto' => $r['texto'], 'status' => $r['status'], 'resposta' => $r['resposta'], 'criado_em' => iso($r['criado_em']), 'respondido_em' => iso($r['respondido_em'])],
    linhas("SELECT r.*, c.nome AS cond FROM reclamacoes r JOIN condominios c ON c.id = r.condominio_id WHERE $onde ORDER BY r.criado_em DESC LIMIT 50", $v));
}
function f_reclamacao_morador(object $a): string {
  $c = valor('SELECT condominio_id FROM limpeza_condominios WHERE cod = ?', [(string)($a->p_cod ?? '')]); $ar = tx($a, 'p_area'); if ($c === null || $ar === null) throw new Recusa('Este QR Code não corresponde a nenhuma área cadastrada.');
  return recl_criar($c, 'morador', null, tx($a->p ?? null, 'nome'), $ar, $a->p ?? null);
}
function f_reclamacao_morador_ver(object $a): array { $l = array_slice(array_values(array_filter((array)($a->p_cods ?? []), 'is_string')), 0, 20); return $l ? recl_lista("r.origem = 'morador' AND r.cod IN (" . em($l) . ')', $l) : []; }
function zelador(string $c): ?array { $q = limpeza_quem($c); return $q && $q['papel'] === 'zelador' && !$q['mm'] ? $q : null; }
function f_reclamacao_enviar(object $a): string {
  $c = (string)($a->p_cond ?? ''); $p = $a->p ?? null;
  if ($z = zelador($c)) { $ar = tx($p, 'area'); return recl_criar($c, 'zelador', $z['id'], $z['nome'], $ar === '' ? null : $ar, $p); }
  if (Eu::meuCond($c)) return recl_criar($c, 'condominio', null, valor("SELECT nome FROM fin_acessos WHERE user_id = ? AND tipo = 'condominio' AND ativo = 1 AND condominio_id = ? LIMIT 1", [Eu::id(), $c]), null, $p);
  negar('O seu acesso não permite enviar reclamação.');
}
function f_reclamacao_minhas(object $a): array {
  $c = (string)($a->p_cond ?? ''); $z = zelador($c);
  if ($z) return recl_lista("r.condominio_id = ? AND r.origem = 'zelador' AND r.autor = ?", [$c, $z['id']]);
  if (Eu::meuCond($c)) return recl_lista("r.condominio_id = ? AND r.origem = 'condominio'", [$c]);
  negar('O seu acesso não abre esta área.');
}
function f_reclamacao_responder(object $a): void {
  if (!Eu::papel('admin', 'gestor', 'atend')) negar('O seu acesso não permite responder.');
  if (!in_array($a->p_status ?? null, ['aberta', 'andamento', 'resolvida'], true)) throw new Recusa('Escolha a situação.');
  junto(function () use ($a) { $r = uma('SELECT * FROM reclamacoes WHERE id = ? FOR UPDATE', [(int)($a->p_id ?? 0)]); if (!$r) throw new Recusa('Reclamação não encontrada.'); altera('reclamacoes', $r, ['status' => $a->p_status, 'resposta' => limpo(tx($a, 'p_resposta'), 1500), 'respondido_por' => Eu::equipe()['nome'], 'respondido_em' => agora()]); });
}
