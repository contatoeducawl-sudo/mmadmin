<?php
declare(strict_types=1);
/* Conversa livre, igual no site e no WhatsApp: a pessoa escreve do jeito dela; daqui saem nome, condomínio, apartamento e pedido.
   Só pergunta o que faltar, numa frase. O que já se sabe (o "estado") volta na próxima mensagem. */
const C_RUIDO = ['ola','oi','oie','opa','bom','boa','dia','tarde','noite','tudo','bem','gente','pessoal','amigos','equipe','mm','prezados','senhores','por','favor'];
const C_NAO_NOME = ['morador','moradora','inquilino','inquilina','proprietario','proprietaria','condomino','condomina','dono','dona','sindico','sindica','zelador','porteiro','visitante','visita','novo','nova','cliente','sou','eu','sim','nao','certo','ok','isso','agora','ainda','urgente','socorro','ajuda','problema','problemas','pergunta','boleto','segunda','via','taxa','multa','juros','divida','debito','acordo','reserva','reservar','aluguel','alugar','salao','festa','festas','churrasqueira','piscina','academia','garagem','vaga','obra','obras','reforma','mudanca','barulho','silencio','horario','horarios','animais','animal','cachorro','gato','pet','vazamento','agua','luz','gas','incendio','fogo','elevador','portao','portaria','tag','chave','controle','biometria','cadastro','assembleia','ata','regimento','regulamento','convencao','documento','documentos','encomenda','correspondencia','limpeza','lixo','quebrado','quebrou','informacoes','manutencao','interfone','camera','cameras','entrega','declaracao','comprovante','edificio','residencial','torneira','chuveiro','pia','porta','janela','corredor','hall','vizinho','vizinha','mercado','carro','moto','bicicleta'];
const C_NOMES = ' adriana adriano alessandra alex alexandre alice aline amanda ana anderson andre andrea andreia angela antonia antonio ariane arthur artur beatriz benedito bernardo bianca breno bruna bruno caio camila carla carlos carolina caroline cassia catarina cecilia celia celso cesar cintia claudia claudio clara cleber cristiane cristina daiane daniel daniela danilo david davi debora denise diana diego douglas edson eduarda eduardo elaine eliana eliane elias elisa elisangela elizabeth emerson enzo erica eric erika fabiana fabiano fabio fabricio felipe fernanda fernando flavia flavio francisca francisco gabriel gabriela geraldo giovana giovanna gisele giulia gloria guilherme gustavo heitor helena helio henrique hugo igor ines ingrid irene isabel isabela isabella isadora ivan jair jaqueline jean jefferson jessica joana joao joaquim jonas jorge jose josefa juliana juliano julia julio karen karina katia kelly lais larissa laura leandro leila leonardo leticia lia lilian livia lorena lucas lucia luciana luciano luis luiz luiza luisa manuela marcela marcelo marcia marcio marcos marcus maria mariana marina mario marta mateus matheus mauricio mauro melissa michele miguel milena mirella monica murilo natalia nathalia nelson neusa nicolas nicole olivia orlando osvaldo otavio pamela patricia paula paulo pedro priscila rafael rafaela raimundo raquel regina renan renata renato ricardo rita roberta roberto rodolfo rodrigo rogerio ronaldo rosa rosana rosangela rose ruth samuel sandra sebastiao sergio silvana silvia simone solange sofia sonia sophia stella sueli suzana tatiana tania telma tereza teresa thais thiago tiago ursula valeria vanessa vera veronica victor vitor vinicius vitoria viviane wagner wellington wesley william wilson yara yasmin yuri zeca ze ';
const C_GENERICO = ['home','office','walk','spot','hello','grand','vista','bela','belas','artes','mariana','merit','paulista','studios','reference','consolacao','moura','gentil','marques','madalena','klabin','attitude'];   // soltos no meio da frase não bastam para dizer o prédio

const C_ABERTURA = 'Oi! Que bom falar com você. Aqui é a Equipe MM. Me conta, como posso te ajudar?';
/* urgências: vêm antes de tudo, com a orientação de segurança. [o que a pessoa escreve (sem acento), resposta, setor] */
const C_URGENTE = [
  ['(pres[oa]s?|trancad[oa]s?) (aqui )?(n[oa]s?|dentro d[oe])( \w+)? ?elevador(es)?|(fiquei|estou|to|ficou|ficamos|estamos) pres[oa]s? .{0,25}elevador|elevador .{0,25}(pres[oa]s?|trancad[oa]s?)( |$)|elevador .{0,40}(gente|alguem|pessoa|crianca) (dentro|presa)', 'Calma, vamos te ajudar. Não tente abrir a porta nem sair por conta própria. Aperte o botão de alarme ou o interfone da cabine e avise a portaria. Se alguém passar mal, ligue 193 (Bombeiros).'],
  ['(cheiro|cheirando|vazamento|vazando|escapando)( muito| forte| a| de| o)* gas|gas (vazando|escapando)', 'Isso é urgente. Não acenda a luz nem fogo, abra as janelas, feche o registro do gás se der e saia do local. Depois ligue 193 (Bombeiros) e avise a portaria.'],
  ['incendio|pegando fogo|fogo|fumaca|explosao|explodiu|curto circuito|fio (pegando|soltando)', 'Isso é urgente. Saia do local pela escada, sem usar o elevador, e ligue agora para o 193 (Bombeiros). Avise também a portaria.'],
  ['desmaiou|desmaiad[oa]|infarto|passando mal|convulsao|sem respirar|socorro|caiu da (escada|janela|sacada)', 'Isso é urgente. Ligue agora para o 192 (SAMU) ou 193 (Bombeiros) e peça ajuda na portaria.'],
  ['assalto|assaltando|assaltaram|invadiram|invadindo|invasao|agredindo|agressao|arma|armad[oa]', 'Sua segurança vem primeiro. Fique em um lugar seguro e ligue agora para o 190 (Polícia). Se puder, avise a portaria.'],
  ['desabamento|desabou|desabando|(teto|laje|muro|parede) (caiu|caindo|cedeu|cedendo)', 'Isso é urgente. Saia de perto do local, não deixe ninguém passar por ali e ligue 193 (Bombeiros). Avise também a portaria.'],
  ['(cano|tubo|tubulacao|registro) .{0,15}(estourou|estourad[oa]|rompeu|rompid[oa])|alagou|alagando|alagad[oa]|inundou|inundando|inundacao|jorrando|agua .{0,20}(por todo|descendo pel[oa]|caindo pel[oa]|na escada|no elevador)|vazamento (muito )?(forte|grande|enorme)|vazando (muito|muita|demais)', 'Vamos tratar isso na frente. Feche o registro de água se conseguir, fique longe de tomadas e fios molhados e avise a portaria.'],
];
function c_urgente(string $q): ?string {
  $n = (string)preg_replace(['/\b(extintor(es)?|brigada|seguro|vistoria|laudo|curso|treinamento|porta|projeto) (de |contra |corta )(incendio|fogo)\b/', '/\bfumaca (de|do) (cigarro|maconha|churrasco|narguile)\b/', '/\bfogos? de artificio\b/'], ' ', w_norm($q));
  foreach (C_URGENTE as [$re, $r]) if (preg_match("/\\b(?:$re)\\b/", $n)) return $r; return null; }
/* o assunto do pedido: [o que a pessoa escreve, como reagir, o que ajuda a equipe a resolver mais rápido] */
const C_ASSUNTO = [
  ['elevador', 'Poxa, sinto muito. Elevador com problema atrapalha mesmo o dia a dia.', 'Se souber, me diz qual elevador e em que andar ele está.'],
  ['vazament|vazando|infiltra|goteira|entupi|sem agua|torneira|cano', 'Poxa, que transtorno. Vamos cuidar disso com prioridade.', 'Se puder, manda uma foto ou vídeo e diz de onde vem a água.'],
  ['sem luz|energia|lampada|tomada', 'Poxa, que incômodo. Vamos cuidar disso.', 'Se puder, diz o andar e o local exato.'],
  ['barulho|som alto|musica alta|gritaria|festa do vizinho|obra do vizinho|latindo|latido', 'Sinto muito, sei como isso cansa.', 'Se puder, diz de onde vem o barulho e em que horário acontece.'],
  ['boleto|segunda via|2a via|taxa|pagamento|pagar|paguei|acordo|debito|divida|multa|juros', 'Claro, vamos ver isso para você.', 'Se for boleto, me diz de qual mês.'],
  ['reserv|salao|churrasqueira|festa', 'Que bom, vamos ver a sua reserva!', 'Me diz o espaço e a data que você quer.'],
  ['obra|reforma|pedreiro', 'Claro, te ajudo com a obra.', 'Se puder, diz o que vai ser feito e quando pretende começar.'],
  ['mudanca|mudar|caminhao', 'Claro, te ajudo com a mudança.', 'Me diz o dia e o horário que você pretende.'],
  ['portao|interfone|camera|tag|controle|biometria|chave|acesso', 'Poxa, entendo o transtorno. Vamos cuidar disso.', 'Se puder, diz qual entrada ou aparelho está com problema.'],
  ['cachorro|gato|pet|animal|animais', 'Claro, te ajudo com isso.', ''],
  ['barata|inseto|formiga|cupi[mn]|mosquito|pernilongo|escorpi|ratos?\\b|ratazana|pragas?\\b|dedetiz', 'Poxa, que desagradável. Obrigado por avisar.', 'Se puder, manda uma foto e diz o local.'],
  ['limpeza|suj[oa]|lixo', 'Obrigado por avisar, ajuda muito.', 'Se puder, manda uma foto e diz o local.'],
  ['quebr|consert|manutenc|estragad|defeito', 'Obrigado por avisar, ajuda muito.', 'Se puder, manda uma foto e diz o local.'],
  ['encomenda|entrega|correspondencia', 'Claro, vamos ver a sua encomenda.', ''],
];
function c_assunto(string $q): array { $n = w_norm($q); foreach (C_ASSUNTO as [$re, $a, $d]) if (preg_match("/\\b(?:$re)/", $n)) return [$a, $d]; return ['', '']; }
/* mesma ideia com palavras diferentes, para a conversa não parecer repetida */
function c_varia(string $base, array $l): string { return $l[crc32($base) % count($l)]; }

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
  foreach ($tent as $t) if ($c = w_achar($t)) {   // só as palavras do prédio: "apartamento 12 do aimbere" não pode levar o 12 junto
    $w = explode(' ', $t); $n = array_diff(c_palavras($c['nome']), ['de', 'do', 'da']); $e = fn($x) => (bool)array_filter($n, fn($y) => w_igual($x, $y)); $i = 0; $j = count($w);
    while ($i < $j && !$e($w[$i])) $i++; while ($j > $i && !$e($w[$j - 1])) $j--;
    return [$c, $j > $i ? implode(' ', array_slice($w, $i, $j - $i)) : $t, []]; }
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
  $r = trim((string)preg_replace('/^(?:\s*\b(?:' . implode('|', ['olá','ola','oi+e?','opa','bom dia','boa tarde','boa noite','tudo bem','tudo bom','pessoal','equipe','por favor']) . ')\b[\s,.!?]*)+/iu', '', $resto)); if ($perguntei) $r = ltrim($r, '§ ,.;');
  if (preg_match('/^([^,;.\n\d!?§]{2,50})(?=[,;.\n\d§]|$)/u', $r, $x)) { $n = $ok($x[1]); $q = count(array_filter(c_palavras($x[1]), fn($w) => !in_array($w, ['do','da','de','no','na','e','sou'], true)));
    if ($n !== '' && count(array_filter(explode(' ', $n), fn($w) => !in_array($w, ['de','da','do','dos','das'], true))) === $q && $q <= 4 && ($perguntei || $r !== $x[1])) return [$n, $x[1]]; }
  return ['', ''];
}
function c_lista(array $l): string { $u = array_pop($l); return $l ? implode(', ', $l) . ' e ' . $u : (string)$u; }
function c_setor(string $q): string {
  $n = ' ' . w_norm($q);
  if (preg_match('/ (boleto|segunda via|2a via|taxa|multa|juros|divida|debito|acordo|negociar|pagamento|pagar|paguei|cobranca|reembolso|nota fiscal)/', $n)) return 'Financeiro';
  if (preg_match('/ (vazament|vazando|infiltrac|goteira|elevador|portao|interfone|lampada|quebr|consert|entupi|sem agua|sem luz|energia|gas |incendio|fogo|manutenc|camera|barata|inseto|formiga|cupi[mn]|mosquito|pernilongo|escorpi|ratos? |ratazana|pragas? |dedetiz)/', $n . ' ')) return 'Manutenção';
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
  $pn = function () use (&$e) { return explode(' ', $e['nome'])[0]; }; $sai = function (string $sit, string $r, string $f = '', bool $urg = false) use (&$e) {
    if ($sit !== 'perguntar') { $q = $e['pergunta']; $e['pergunta'] = ''; $e['falta'] = []; $e['vezes'] = 0; }
    return ['situacao' => $sit, 'resposta' => $r, 'fonte' => $f, 'estado' => $e, 'setor' => $sit === 'equipe' ? ($urg ? 'Manutenção' : c_setor($q)) : '', 'pedido' => $q ?? '', 'urgente' => $urg]; };
  $msg = trim((string)preg_replace('/[ \t]+/u', ' ', $msg));
  if ($msg === '') { $e['falta'] = ['pedido']; $e['vezes'] = 0; $e['pergunta'] = ''; return $sai('perguntar', $e['nome'] !== '' && $e['condominio'] !== ''
    ? 'Oi, ' . $pn() . '! Que bom falar com você de novo. Como posso te ajudar?'
    : C_ABERTURA); }
  $f = $e['falta']; $sabia = $e['nome'] . $e['unidade']; $antes = $e['condominio']; $resto = $msg;
  $p = c_predio($msg, in_array('condominio', $f, true), $antes !== ''); $parecidos = [];
  if ($p) { [$c, $dito, $parecidos] = $p;
    if ($c) { if ($antes !== '' && $c['nome'] !== $antes) $e['unidade'] = ''; $e['condominio'] = $c['nome']; $parecidos = []; }
    elseif ($antes !== '') $parecidos = [];
    // tira o nome do prédio do texto, para não confundir com a pergunta
    $re = '/(?:\b(?:(?:eu )?(?:moro|falo)|sou(?: morador[a]?)?|condom[ií]nio|pr[eé]dio|edif[ií]cio|residencial|aqui|é|no|na|do|da|o|a)\s+)*\b' . implode('[^\p{L}\d]+', array_map(fn($w) => implode('', array_map(fn($l) => strtr($l, ['a'=>'[aáàâã]','e'=>'[eéê]','i'=>'[ií]','o'=>'[oóôõ]','u'=>'[uú]','c'=>'[cç]']), str_split($w))), explode(' ', $dito))) . '\b/iu';
    if ($c || $parecidos) $resto = (string)preg_replace($re, '§', $resto, 1); }
  [$un, $uso] = c_unidade((string)preg_replace('/\b\d{1,2}\s*(?:º|°|ª|o)?\s*andar\b/iu', '§', $resto), in_array('unidade', $f, true)); if ($un !== '') { $e['unidade'] = $un; foreach ($uso as $u) $resto = preg_replace('/' . preg_quote($u, '/') . '/u', '§', $resto, 1); }
  if ($e['nome'] === '' || preg_match('/meu nome|me chamo/iu', $msg)) { [$n, $u] = c_nome($resto, in_array('nome', $f, true), $resto); if ($n !== '') { $e['nome'] = $n; $resto = preg_replace('/' . preg_quote($u, '/') . '/u', '§', $resto, 1); } }
  // sobrou pedido? senão vale o que já tinha sido guardado
  $q = trim((string)preg_replace(['/\s*§[\s,;.§]*/u', '/^[\s,;.!-]+/u'], [' ', ''], $resto)); $extra = ['sou','moro','morador','moradora','nome','chamo','falando','tudo','torre','bloco','ajuda','ajudar','pergunta','duvidas','informacoes','numero','obrigado'];
  $util = array_filter(c_palavras($q), fn($w) => strlen($w) > 2 && !in_array($w, W_VAZIAS, true) && !in_array($w, C_RUIDO, true) && !in_array($w, $extra, true));
  $gente = w_irritado($msg) || w_quer_gente($msg); $tchau = (bool)preg_match('/\b(obrigad[oa]|valeu|agradeço)\b/iu', $msg) && !$util;
  $errado = !$gente && !$tchau && $e['condominio'] === '' && ($p || in_array('condominio', $f, true) || preg_match('/\b(condominio|edificio|predio|residencial|moro (no|na|em)|sou (do|da))\b/', w_norm($msg))) && count($util) <= 4 && !c_tem_pedido($q);
  if (($util && !$errado) || $gente || $tchau) $e['pergunta'] = trim($e['pergunta'] . ($e['pergunta'] !== '' ? "\n" : '') . ($q !== '' ? $q : $msg));
  $c = null; foreach (w_condominios() as $x) if ($x['nome'] === $e['condominio']) $c = $x;
  $oi = $e['nome'] !== '' ? $pn() . ', ' : ''; $mai = fn(string $t) => mb_strtoupper(mb_substr($t, 0, 1)) . mb_substr($t, 1); $com = fn(string $t) => $mai($oi . $t);
  $ola = preg_match('/\b(bom dia|boa tarde|boa noite)\b/iu', $msg, $mm) ? $mai(mb_strtolower($mm[1])) . mb_substr(C_ABERTURA, 2) : C_ABERTURA;   // devolve o mesmo cumprimento
  // 1. urgência: orienta, passa para a equipe na hora e pede só o que falta para achar o lugar
  if ($u = c_urgente($msg)) { if ($e['pergunta'] === '') $e['pergunta'] = $msg; $onde = array_keys(array_filter(['o condomínio' => !$c, 'o apartamento ou andar' => $e['unidade'] === '' && !preg_match('/\bandar\b/iu', $msg)]));
    return $sai('equipe', $u . "\n\n" . 'Já estou passando para a nossa equipe com urgência.' . ($onde ? ' Escreve aqui ' . c_lista($onde) . ', por favor.' : ''), '', true); }
  if ($gente) { $a = w_responder($c, $msg, $pn()); return $sai('equipe', $a['resposta']); }
  if ($tchau && $e['pergunta'] === trim($q !== '' ? $q : $msg)) return $sai('respondido', c_varia($msg, [$e['nome'] !== '' ? 'Por nada, ' . $pn() . '!' : 'Por nada!', $e['nome'] !== '' ? 'Imagina, ' . $pn() . '!' : 'Imagina!']) . ' Quando precisar, é só chamar.');
  if ($c && !w_ativo($c)) return $sai('equipe', $com('vou chamar a nossa equipe, que continua com você por aqui.'));
  // pergunta sobre a MM (contratar, mandato, contas): responde já, sem pedir dados do morador
  if (!$c && $util && !$p && w_frequente($q)) { $a = w_responder(null, $q, $pn()); return $sai($a['situacao'], $a['resposta']); }
  $perg = function (string $o, string $r) use (&$e, $f, $sai) { $e['vezes']++; $e['falta'] = array_values(array_unique([...$f, ...explode(',', $o)])); return $sai('perguntar', $r); };
  // 2. o pedido vem primeiro. Uma palavra solta que não diz nada ganha uma segunda chance
  $vago = $util && !$errado && in_array('pedido', $f, true) && !in_array('pedido2', $f, true) && !in_array('condominio', $f, true) && $e['pergunta'] === $q && count($util) === 1 && !c_tem_pedido($q) && c_assunto($q)[0] === '';
  if ($vago) { $e['pergunta'] = ''; return $perg('pedido,pedido2', $com('me conta um pouquinho mais, por favor? Quero entender direitinho para te ajudar.')); }
  if ($e['pergunta'] === '') {
    if ($errado && $util) { if (!in_array('predio', $f, true)) return $perg('condominio,predio', $com('desculpa, não encontrei esse condomínio. Pode me escrever o nome completo dele, por favor?')); }
    elseif ($parecidos) return $perg('condominio', $com('temos ' . c_lista($parecidos) . '. Qual deles é o seu?'));
    if (in_array('pedido2', $f, true)) return $sai('equipe', $com('vou chamar a nossa equipe para continuar com você por aqui.'));
    $novo = $e['nome'] . $e['condominio'] . $e['unidade'] !== $sabia . $antes;
    return $perg(in_array('pedido', $f, true) && !$novo ? 'pedido,pedido2' : 'pedido', !$novo ? (in_array('pedido', $f, true) ? $com('fica à vontade para me contar o que você precisa.') : ($e['nome'] !== '' ? 'Oi, ' . $pn() . '! Como posso te ajudar?' : $ola))
      : ($sabia . $antes === '' && !$c && $e['unidade'] === '' ? 'Oi, ' . $pn() . ', é um prazer falar com você! Como posso te ajudar?' : ($e['nome'] !== '' ? 'Obrigado, ' . $pn() . '!' : 'Obrigado!') . ' E como posso te ajudar?')); }
  // 3. com o pedido na mão, reage a ele uma vez e pergunta só o que falta, um passo de cada vez
  $reage = $util && !$errado && $e['pergunta'] === $q ? (c_assunto($q)[0] ?: c_varia($q, ['Entendi, vamos ver isso juntos.', 'Entendi, pode deixar.', 'Obrigado por me contar.'])) : '';
  $junta = fn(string $t) => $reage !== '' ? $reage . ' ' . $mai($t) : c_varia($msg, ['Obrigado', 'Perfeito', 'Anotado']) . ($oi !== '' ? ', ' . $pn() : '') . '! ' . $mai($t);
  if (!$c && in_array('condominio', $f, true) && preg_match('/\b(nao (sei|lembro|tenho certeza)|esqueci)\b/', w_norm($msg))) return $sai('equipe', $com('sem problema! A nossa equipe localiza o condomínio para você e já vai com o seu pedido anotado.'));
  if (!$c && !in_array('predio', $f, true)) {
    if ($parecidos && count($parecidos) <= 4) return $perg('condominio,predio', $com('temos ' . c_lista($parecidos) . '. Qual deles é o seu?'));
    if ($p || $errado || in_array('condominio', $f, true) && $e['nome'] . $e['unidade'] === $sabia) return $perg('condominio,predio', $com('desculpa, não encontrei esse condomínio. Pode me escrever o nome completo dele, por favor?'));
    if ($e['vezes'] < 6) return $perg('condominio', $junta(c_varia($msg, ['me diz, por favor, qual é o seu condomínio?', 'em qual condomínio você mora?']))); }
  $fu = $e['unidade'] === '' && !in_array('unidade', $f, true); $fn = $e['nome'] === '' && !in_array('nome', $f, true);
  // perguntou as duas coisas e veio só uma: pede a outra uma vez
  if (!array_diff(['unidade', 'nome'], $f) && !in_array('resto', $f, true) && ($e['unidade'] === '') !== ($e['nome'] === '')) { $f[] = 'resto'; $fu = $e['unidade'] === ''; $fn = !$fu; }
  if ($c && ($fu || $fn) && $e['vezes'] < 6) return $perg(implode(',', array_keys(array_filter(['unidade' => $fu, 'nome' => $fn]))), $junta($fu && $fn ? 'me diz, por favor, o seu nome e o número do apartamento?' : ($fu ? 'e o número do seu apartamento?' : 'e qual é o seu nome?')));
  // 4. responde, ou passa para a equipe dizendo o que anotou
  if (!$c) return $sai('equipe', $com('não encontrei o seu condomínio por aqui, mas não se preocupe: já anotei o seu pedido e a nossa equipe vai te ajudar.'));
  $a = w_responder($c, $e['pergunta'], $pn()); $r = $a['resposta'];
  if ($a['fonte'] !== '') $r = $com(c_varia($msg, ['encontrei aqui', 'consultei para você', 'olha o que diz o documento'])) . ' (' . $a['fonte'] . "):\n\n$r\n\n" . c_varia($r, ['Ajudou? Se ficou dúvida, é só escrever.', 'Se quiser saber mais alguma coisa, é só me escrever.', 'Ficou alguma dúvida? Estou por aqui.']);
  elseif ($a['situacao'] === 'equipe' && str_ends_with(mb_strtolower($r), 'vou verificar isso com a nossa equipe, que continua com você por aqui.')) { [, $dica] = c_assunto($e['pergunta']);
    $r = ($reage !== '' && c_assunto($q)[0] !== '' ? $reage . ' Já' : $com('já')) . ' anotei o seu pedido (' . $c['nome'] . ($e['unidade'] !== '' ? ', ' . (ctype_digit($e['unidade'][0]) ? 'apartamento ' : '') . $e['unidade'] : '') . ') e vou passar para a nossa equipe.' . ($dica !== '' ? " $dica" : ''); }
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
  $e['falta'] = array_values(array_intersect(['nome', 'condominio', 'unidade', 'predio', 'pedido', 'pedido2', 'resto'], is_array($s->falta ?? null) ? $s->falta : [])); $e['vezes'] = max(0, min(9, (int)($s->vezes ?? 0)));
  return c_conversa($e, limpo(tx($a, 'p_mensagem'), 2000));
}
