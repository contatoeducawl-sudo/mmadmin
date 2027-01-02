<?php
declare(strict_types=1);
/* Conversa livre, igual no site e no WhatsApp: a pessoa escreve do jeito dela; daqui saem nome, condomínio, apartamento e pedido.
   Só pergunta o que faltar, numa frase. O que já se sabe (o "estado") volta na próxima mensagem. */
const C_RUIDO = ['ola','oi','oie','opa','bom','boa','dia','tarde','noite','tudo','bem','gente','pessoal','amigos','equipe','mm','prezados','senhores','por','favor'];
const C_NAO_NOME = ['morador','moradora','inquilino','inquilina','proprietario','proprietaria','condomino','condomina','dono','dona','sindico','sindica','zelador','porteiro','visitante','visita','novo','nova','cliente','sou','eu','sim','nao','certo','ok','isso','agora','ainda','urgente','socorro','ajuda','problema','problemas','pergunta','boleto','segunda','via','taxa','multa','juros','divida','debito','acordo','reserva','reservar','aluguel','alugar','salao','festa','festas','churrasqueira','piscina','academia','garagem','vaga','obra','obras','reforma','mudanca','barulho','silencio','horario','horarios','animais','animal','cachorro','gato','pet','vazamento','agua','luz','gas','incendio','fogo','elevador','portao','portaria','tag','chave','controle','biometria','cadastro','assembleia','ata','regimento','regulamento','convencao','documento','documentos','encomenda','correspondencia','limpeza','lixo','quebrado','quebrou','informacoes','manutencao','interfone','camera','cameras','entrega','declaracao','comprovante','edificio','residencial','torneira','chuveiro','pia','porta','janela','corredor','hall','vizinho','vizinha','mercado','carro','moto','bicicleta'];
const C_NOMES = ' adriana adriano alessandra alex alexandre alice aline amanda ana anderson andre andrea andreia angela antonia antonio ariane arthur artur beatriz benedito bernardo bianca breno bruna bruno caio camila carla carlos carolina caroline cassia catarina cecilia celia celso cesar cintia claudia claudio clara cleber cristiane cristina daiane daniel daniela danilo david davi debora denise diana diego douglas edson eduarda eduardo elaine eliana eliane elias elisa elisangela elizabeth emerson enzo erica eric erika fabiana fabiano fabio fabricio felipe fernanda fernando flavia flavio francisca francisco gabriel gabriela geraldo giovana giovanna gisele giulia gloria guilherme gustavo heitor helena helio henrique hugo igor ines ingrid irene isabel isabela isabella isadora ivan jair jaqueline jean jefferson jessica joana joao joaquim jonas jorge jose josefa juliana juliano julia julio karen karina katia kelly lais larissa laura leandro leila leonardo leticia lia lilian livia lorena lucas lucia luciana luciano luis luiz luiza luisa manuela marcela marcelo marcia marcio marcos marcus maria mariana marina mario marta mateus matheus mauricio mauro melissa michele miguel milena mirella monica murilo natalia nathalia nelson neusa nicolas nicole olivia orlando osvaldo otavio pamela patricia paula paulo pedro priscila rafael rafaela raimundo raquel regina renan renata renato ricardo rita roberta roberto rodolfo rodrigo rogerio ronaldo rosa rosana rosangela rose ruth samuel sandra sebastiao sergio silvana silvia simone solange sofia sonia sophia stella sueli suzana tatiana tania telma tereza teresa thais thiago tiago ursula valeria vanessa vera veronica victor vitor vinicius vitoria viviane wagner wellington wesley william wilson yara yasmin yuri zeca ze ';
const C_GENERICO = ['home','office','walk','spot','hello','grand','vista','bela','belas','artes','mariana','merit','paulista','studios','reference','consolacao','moura','gentil','marques','madalena','klabin','attitude'];   // soltos no meio da frase não bastam para dizer o prédio

const C_ABERTURA = 'Oi! Aqui é a Equipe MM. Me conta numa mensagem só, do seu jeito: seu nome, o condomínio, o apartamento e o que você precisa.';

function c_palavras(string $s): array { $n = w_norm($s); return $n === '' ? [] : explode(' ', $n); }
/* prédio citado: devolve [quem é (ou null), texto citado, condomínios parecidos] */
function c_predio(string $msg, bool $perguntei, bool $conhecido): ?array {
  $ws = c_palavras($msg); $cs = w_condominios(); $tent = [];
  // 1. duas ou mais palavras seguidas do nome do prédio
  $melhor = null; $mn = 1;
  foreach ($cs as $c) { $n = c_palavras($c['nome']);
    for ($i = 0; $i < count($ws); $i++) for ($j = 0; $j < count($n); $j++) { $k = 0; while (isset($ws[$i + $k], $n[$j + $k]) && w_igual($ws[$i + $k], $n[$j + $k])) $k++;
      $uteis = count(array_filter(array_slice($n, $j, $k), fn($w) => !in_array($w, ['de','do','da'], true)));
      if ($uteis > $mn) { $mn = $uteis; $melhor = [$i, $k]; } } }
  if ($melhor) $tent[] = implode(' ', array_slice($ws, $melhor[0], $melhor[1]));
  // 2. depois de "condomínio", "prédio", "moro no"...
  if (preg_match('/\b(?:condominio|predio|edificio|residencial|moro (?:no|na|em)|sou (?:do|da)|falo (?:do|da)|aqui (?:do|da|no|na))(?: (?:e|eh|se chama))?(?: (?:o|a|do|da|no|na))? ((?:[a-z]+ ?){1,5})/', implode(' ', $ws), $x)) $tent[] = trim($x[1]);
  if (!$conhecido || $perguntei) {
    // 3. pedaço curto entre vírgulas ou linhas, e palavra que só um prédio tem
    $ps = preg_split('/[,;.\n|\/]+|\s-\s/u', $msg) ?: []; foreach ($ps as $i => $p) { $n = c_palavras($p); if (count($n) <= 5 && ($i > 0 || ($perguntei && count($ps) === 1))) $tent[] = implode(' ', $n); }
    foreach ($ws as $w) if (strlen($w) >= 5 && !in_array($w, W_COMUNS, true) && ($perguntei || !in_array($w, C_GENERICO, true))) foreach ($cs as $c) if (in_array($w, c_palavras($c['nome']), true)) $tent[] = $w;
  }
  foreach ($tent as $t) if ($c = w_achar($t)) return [$c, $t, []];
  if ($melhor) {   // serve para mais de um: mostra os parecidos
    $par = array_values(array_filter($cs, fn($c) => w_ativo($c) && !array_filter(explode(' ', $tent[0]), fn($w) => !array_filter(c_palavras($c['nome']), fn($t) => w_igual($w, $t) || (strlen($w) >= 3 && str_starts_with($t, $w)) || (strlen($t) >= 3 && str_starts_with($w, $t))))));
    if (count($par) === 1) return [$par[0], $tent[0], []];
    return [null, $tent[0], array_column($par, 'nome')];
  }
  return null;
}
function c_unidade(string $msg, bool $perguntei): array {   // [texto, pedaços usados]
  $un = []; $uso = [];
  if (preg_match('/\b(?:apartamento|apto|apt|ap|unidade|conjunto|cj|sala|casa)\b\.?\s*(?:n[ºo°.]*\s*)?(?:é\s*)?(\d{1,5}\s?-?[a-z]?)\b/iu', $msg, $x)) { $un[] = trim($x[1]); $uso[] = $x[0]; }
  elseif (preg_match('/(?:^|[,;.\n§]|\s-)\s*(\d{1,5}(?:\s?-?[a-z])?)\b\s*(?=$|[,;.\n]|\s-)/iu', $msg, $x) || preg_match('/(?<![\d:])\b(\d{1,5}[a-z]?)\s*(?=§)/iu', $msg, $x) || preg_match('/§\s*(\d{1,5}[a-z]?)\b(?!\s*(?:h|hs|horas|dias|reais)\b)/iu', $msg, $x) || ($perguntei && preg_match('/\b(\d{1,5}[a-z]?)\b(?!\s*(?:h|hs|horas|dias|reais)\b)/iu', $msg, $x))) { $un[] = trim($x[1]); $uso[] = $x[1]; }
  if (preg_match('/\b(torre|bloco|bl)\b\.?\s*([a-z]|\d{1,2})\b/iu', $msg, $x)) { $un[] = (mb_strtolower($x[1]) === 'torre' ? 'Torre ' : 'Bloco ') . mb_strtoupper($x[2]); $uso[] = $x[0]; }
  return [implode(', ', $un), $uso];
}
function c_nome(string $msg, bool $perguntei, string $resto): array {   // [nome, pedaço usado]
  $ok = function (string $s) use ($msg): string {
    $f = []; foreach (preg_split('/\s+/u', trim($s)) ?: [] as $w) { $n = w_norm($w); if ($n === '') break;
      if (in_array($n, ['de','da','do','dos','das'], true) && $f) { $f[] = $n; continue; }
      if (!preg_match('/^\p{L}{2,20}$/u', $w) || in_array($n, W_VAZIAS, true) || in_array($n, C_RUIDO, true) || in_array($n, C_NAO_NOME, true)) break; $f[] = mb_convert_case($w, MB_CASE_TITLE); if (count($f) >= 5) break; }
    while ($f && in_array(end($f), ['de','da','do','dos','das'], true)) array_pop($f);
    return implode(' ', $f); };
  if (preg_match('/(?:meu nome (?:é|e|eh)|me chamo|aqui (?:é|e|eh) (?:o|a)?\b|aqui quem fala (?:é|e|eh)|quem fala (?:é|e|eh)|\bsou (?:o|a)?\b|\bnome:)\s*([^,;.\n\d!?§]{2,60})/iu', $msg, $x) && ($n = $ok($x[1])) !== '' && preg_match('/^.*?' . str_replace(' ', '\s+', preg_quote($n, '/')) . '/iu', $x[0], $y)) return [$n, $y[0]];
  if (preg_match('/^([^,;.\n\d!?]{2,40}?)\s+(?:falando|aqui)\b/iu', trim($resto), $x) && ($n = $ok($x[1])) !== '' && count(explode(' ', $n)) === count(preg_split('/\s+/u', trim($x[1])))) return [$n, $x[0]];
  // pedaço entre vírgulas que começa com um nome conhecido, ou a mensagem inteira
  foreach (preg_split('/[,;.\n!?§]+/u', $resto) ?: [] as $p) { $p = trim($p); if ($p === '') continue; $n = $ok($p);
    if ($n !== '' && mb_strlen($n) === mb_strlen($p) && str_contains(C_NOMES, ' ' . c_palavras($n)[0] . ' ')) return [$n, $p]; }
  // começo da mensagem: "Ana Souza, Spot, 52". Precisa vir sozinho antes da vírgula, do prédio ou do apartamento
  $r = trim((string)preg_replace('/^(?:\s*\b(?:' . implode('|', ['olá','ola','oi+e?','opa','bom dia','boa tarde','boa noite','tudo bem','tudo bom','pessoal','equipe','por favor']) . ')\b[\s,.!?]*)+/iu', '', $resto));
  if (preg_match('/^([^,;.\n\d!?§]{2,50})(?=[,;.\n\d§]|$)/u', $r, $x)) { $n = $ok($x[1]); $q = count(array_filter(c_palavras($x[1]), fn($w) => !in_array($w, ['do','da','de','no','na','e','sou'], true)));
    if ($n !== '' && count(array_filter(explode(' ', $n), fn($w) => !in_array($w, ['de','da','do','dos','das'], true))) === $q && $q <= 4 && ($perguntei || $r !== $x[1])) return [$n, $x[1]]; }
  return ['', ''];
}
function c_lista(array $l): string { $u = array_pop($l); return $l ? implode(', ', $l) . ' e ' . $u : (string)$u; }
function c_setor(string $q): string {
  $n = ' ' . w_norm($q);
  if (preg_match('/ (boleto|segunda via|2a via|taxa|multa|juros|divida|debito|acordo|negociar|pagamento|pagar|paguei|cobranca|reembolso|nota fiscal)/', $n)) return 'Financeiro';
  if (preg_match('/ (vazament|vazando|infiltrac|goteira|elevador|portao|interfone|lampada|quebr|consert|entupi|sem agua|sem luz|energia|gas |incendio|fogo|manutenc|camera)/', $n)) return 'Manutenção';
  if (preg_match('/ (advogad|processo|judicial|juridic|notificac)/', $n)) return 'Jurídico';
  return 'Administrativo';
}
/* resposta curta que não traz pedido nenhum: depois de perguntar o condomínio, é um nome de prédio que não achamos ("flores") */
function c_tem_pedido(string $q): bool {
  $n = w_norm($q); $ws = c_palavras($q); $i = array_search('urgente', C_NAO_NOME, true);
  return str_contains($q, '?') || c_setor($q) !== 'Administrativo' || array_intersect($ws, array_diff(array_slice(C_NAO_NOME, $i), ['edificio', 'residencial']))
    || (bool)preg_match('/\b(quero|queria|quer|preciso|precisa|precisando|gostaria|como|qual|quais|quando|onde|quanto|posso|pode|podem|estou|esta|nao|falar|saber|reclam\w*|solicit\w*|receb\w*|inform\w*|avis\w*|pedir|pedido|ver|tirar|trocar|fazer)\b/', $n);
}
/* $e: nome, condominio, unidade, pergunta (guardada enquanto falta algo), falta (o que foi perguntado), vezes (perguntas seguidas) */
function c_conversa(array $e, string $msg): array {
  $e += ['nome' => '', 'condominio' => '', 'unidade' => '', 'pergunta' => '', 'falta' => [], 'vezes' => 0];
  $pn = function () use (&$e) { return explode(' ', $e['nome'])[0]; }; $sai = function (string $sit, string $r, string $f = '') use (&$e) {
    if ($sit !== 'perguntar') { $q = $e['pergunta']; $e['pergunta'] = ''; $e['falta'] = []; $e['vezes'] = 0; }
    return ['situacao' => $sit, 'resposta' => $r, 'fonte' => $f, 'estado' => $e, 'setor' => $sit === 'equipe' ? c_setor($q) : '', 'pedido' => $q ?? '']; };
  $msg = trim((string)preg_replace('/[ \t]+/u', ' ', $msg));
  if ($msg === '') return $sai('perguntar', $e['nome'] !== '' && $e['condominio'] !== ''
    ? 'Oi, ' . $pn() . '! Aqui é a Equipe MM, que bom falar com você de novo. Como posso te ajudar?'
    : C_ABERTURA);
  $f = $e['falta']; $sabia = $e['nome'] . $e['unidade']; $antes = $e['condominio']; $resto = $msg;
  $p = c_predio($msg, in_array('condominio', $f, true), $antes !== ''); $parecidos = [];
  if ($p) { [$c, $dito, $parecidos] = $p;
    if ($c) { if ($antes !== '' && $c['nome'] !== $antes) $e['unidade'] = ''; $e['condominio'] = $c['nome']; $parecidos = []; }
    elseif ($antes !== '') $parecidos = [];
    // tira o nome do prédio do texto, para não confundir com a pergunta
    $re = '/(?:\b(?:(?:eu )?(?:moro|falo)|sou(?: morador[a]?)?|condom[ií]nio|pr[eé]dio|edif[ií]cio|residencial|aqui|é|no|na|do|da|o|a)\s+)*\b' . implode('[^\p{L}\d]+', array_map(fn($w) => implode('', array_map(fn($l) => strtr($l, ['a'=>'[aáàâã]','e'=>'[eéê]','i'=>'[ií]','o'=>'[oóôõ]','u'=>'[uú]','c'=>'[cç]']), str_split($w))), explode(' ', $dito))) . '\b/iu';
    if ($c || $parecidos) $resto = (string)preg_replace($re, '§', $resto, 1); }
  [$un, $uso] = c_unidade($resto, in_array('unidade', $f, true)); if ($un !== '') { $e['unidade'] = $un; foreach ($uso as $u) $resto = preg_replace('/' . preg_quote($u, '/') . '/u', '§', $resto, 1); }
  if ($e['nome'] === '' || preg_match('/meu nome|me chamo/iu', $msg)) { [$n, $u] = c_nome($resto, in_array('nome', $f, true), $resto); if ($n !== '') { $e['nome'] = $n; $resto = preg_replace('/' . preg_quote($u, '/') . '/u', '§', $resto, 1); } }
  // sobrou pedido? senão vale o que já tinha sido guardado
  $q = trim((string)preg_replace(['/\s*§[\s,;.§]*/u', '/^[\s,;.!-]+/u'], [' ', ''], $resto)); $extra = ['sou','moro','morador','moradora','nome','chamo','falando','tudo','torre','bloco','ajuda','ajudar','pergunta','duvidas','informacoes','numero','obrigado'];
  $util = array_filter(c_palavras($q), fn($w) => strlen($w) > 2 && !in_array($w, W_VAZIAS, true) && !in_array($w, C_RUIDO, true) && !in_array($w, $extra, true));
  $gente = w_irritado($msg) || w_quer_gente($msg); $tchau = (bool)preg_match('/\b(obrigad[oa]|valeu|agradeço)\b/iu', $msg) && !$util;
  $errado = !$gente && !$tchau && $e['condominio'] === '' && ($p || in_array('condominio', $f, true) || preg_match('/\b(condominio|edificio|predio|residencial|moro (no|na|em)|sou (do|da))\b/', w_norm($msg))) && count($util) <= 4 && !c_tem_pedido($q);
  if (($util && !$errado) || $gente || $tchau) $e['pergunta'] = trim($e['pergunta'] . ($e['pergunta'] !== '' ? "\n" : '') . ($q !== '' ? $q : $msg));
  $c = null; foreach (w_condominios() as $x) if ($x['nome'] === $e['condominio']) $c = $x;
  if ($gente || preg_match('/ (incendio|fogo|fumaca|cheiro de gas|vazamento de gas|socorro|desabamento|desmaiou|infarto)( |$)|pres[oa] no elevador/', ' ' . w_norm($msg))) { $a = w_responder($c, $msg, $pn()); return $sai('equipe', $a['resposta']); }
  if ($tchau && $e['pergunta'] === trim($q !== '' ? $q : $msg)) return $sai('respondido', ($e['nome'] !== '' ? 'Por nada, ' . $pn() . '!' : 'Por nada!') . ' Quando precisar, é só chamar.');
  if ($c && !w_ativo($c)) return $sai('equipe', ($e['nome'] !== '' ? $pn() . ', vou' : 'Vou') . ' chamar a nossa equipe, que continua com você por aqui.');
  // pergunta sobre a MM (contratar, mandato, contas): responde já, sem pedir dados do morador
  if (!$c && $util && !$p && w_frequente($q)) { $a = w_responder(null, $q, $pn()); return $sai($a['situacao'], $a['resposta']); }
  // o que falta, tudo numa frase. Uma pergunta curta para achar o prédio; se não resolver, equipe
  $nada = $e['nome'] . $e['condominio'] . $e['unidade'] . $e['pergunta'] === ''; $sem = $e['condominio'] === '';
  $falta = array_keys(array_filter(['nome' => $e['nome'] === '' && ($sem || !in_array('nome', $f, true)), 'condominio' => $sem, 'unidade' => $e['unidade'] === '' && ($sem || !in_array('unidade', $f, true))]));
  if ($falta && $e['vezes'] < 3 && !($sem && in_array('predio', $f, true))) { $e['vezes']++; $e['falta'] = array_values(array_unique([...$f, ...$falta]));
    if ($nada && !($errado && $util)) return $sai('perguntar', C_ABERTURA);
    $oi = $e['nome'] !== '' ? $pn() . ', ' : ''; $rot = fn($l) => c_lista(array_map(fn($x) => ['nome' => 'o seu nome', 'condominio' => 'o condomínio', 'unidade' => 'o número do apartamento', 'pedido' => 'o que você precisa'][$x], array_values($l)));
    if ($sem && ($p || $errado && $util || in_array('condominio', $f, true) && $e['nome'] . $e['unidade'] === $sabia && count(c_palavras($q)) <= 4)) { $e['falta'][] = 'predio'; $outros = [...array_diff($falta, ['condominio']), ...($e['pergunta'] === '' ? ['pedido'] : [])];
      return $sai('perguntar', ($parecidos && count($parecidos) <= 4 ? ($oi !== '' ? $oi . 'temos ' : 'Temos ') . c_lista($parecidos) . '. Qual deles é o seu?' : ($oi !== '' ? $oi . 'não' : 'Não') . ' consegui localizar o condomínio. Pode me escrever o nome completo dele?') . ($outros ? ' E me diz também ' . $rot($outros) . ', por favor.' : '')); }
    return $sai('perguntar', $e['pergunta'] !== '' ? ($oi !== '' ? $oi . 'já' : 'Certo! Já') . ' vejo isso para você. Só me diz ' . $rot($falta) . ', por favor.' : ($oi !== '' ? $oi . 'me' : 'Me') . ' diz ' . $rot([...$falta, 'pedido']) . ', por favor.');
  }
  if (!$c && $e['pergunta'] === '' && !in_array('pedido', $f, true)) { $e['vezes']++; $e['falta'] = [...$f, 'pedido'];
    return $sai('perguntar', ($e['nome'] !== '' ? 'Tudo bem, ' . $pn() . '.' : 'Tudo bem.') . ' A nossa equipe localiza o condomínio para você. Me conta o que você precisa?'); }
  if (!$c) return $sai('equipe', ($e['nome'] !== '' ? $pn() . ', não' : 'Não') . ' consegui localizar o seu condomínio por aqui. Vou passar para a nossa equipe, que continua com você.');
  if ($e['pergunta'] === '') { if (++$e['vezes'] > 4 && in_array('pedido', $f, true)) return $sai('equipe', 'Vou chamar a nossa equipe para continuar com você por aqui.'); $e['falta'] = ['pedido'];
    return $sai('perguntar', ($e['vezes'] > 1 ? 'Certo' : 'Oi') . ($e['nome'] !== '' ? ', ' . $pn() : '') . '! Como posso te ajudar?'); }
  $a = w_responder($c, $e['pergunta'], $pn()); $r = $a['resposta'];
  if ($a['fonte'] !== '') $r = ($e['nome'] !== '' ? $pn() . ', consultei' : 'Consultei') . ' aqui para você (' . $a['fonte'] . "):\n\n$r\n\nSe ficou alguma dúvida, é só me escrever.";
  return $sai($a['situacao'], $r, $a['fonte']);
}
/* chave que liga o BotConversa ao painel: só a Administração geral vê, para colar no bloco Integração */
function f_whatsapp_chave(): string {
  if (!Eu::admin()) throw new Recusa('sem permissão');
  return trim((string)@file_get_contents(privado() . '/whatsapp-chave')) ?: throw new Recusa('A chave ainda não foi criada.');
}
/* "Resolva agora" do site: o estado vai e volta com o navegador */
function f_atendimento_conversa(object $a): array {
  $s = is_object($a->p_estado ?? null) ? $a->p_estado : (object)[]; $e = [];
  foreach (['nome' => 80, 'condominio' => 160, 'unidade' => 80, 'pergunta' => 2000] as $k => $n) $e[$k] = limpo(tx($s, $k), $n);
  $e['falta'] = array_values(array_intersect(['nome', 'condominio', 'unidade', 'predio', 'pedido'], is_array($s->falta ?? null) ? $s->falta : [])); $e['vezes'] = max(0, min(9, (int)($s->vezes ?? 0)));
  return c_conversa($e, limpo(tx($a, 'p_mensagem'), 2000));
}
