<?php
declare(strict_types=1);
/* Motor do atendimento: o mesmo para o "Resolva agora" do site e para o WhatsApp (BotConversa). */
const W_COMUNS = ['condominio','edificio','residencial','predio','one','my','nex','next','alto','vila','de','do','da','dos','das','e','by','you','sp','sao','paulo'];
const W_VAZIAS = ['para','como','qual','quais','quando','onde','quem','que','porque','pode','posso','podem','tem','temos','ter','fazer','faco','quero','queria','gostaria','preciso','saber','sobre','meu','minha','meus','minhas','seu','sua','uma','uns','umas','com','sem','por','favor','bom','boa','dia','tarde','noite','ola','oi','obrigado','obrigada','voces','voce','aqui','isso','esse','essa','este','esta','dos','das','nos','nas','ate','mais','muito','algum','alguma','ser','sao','foi','esta','estou','condominio','predio','apartamento','apto','unidade','informacao','duvida','funciona','manda','mande','mandem','permitido','morador','moradora'];
const W_SINONIMOS = ['cachorro'=>'animais','cachorra'=>'animais','gato'=>'animais','pet'=>'animais','pets'=>'animais','animal'=>'animais','barulho'=>'silencio','som'=>'silencio','reforma'=>'obras','reformar'=>'obras','obra'=>'obras','festa'=>'salao','vaga'=>'garagem','carro'=>'garagem','academia'=>'academia','horarios'=>'horario'];

function w_norm(string $s): string {
  $s = mb_strtolower($s); $s = strtr($s, ['á'=>'a','à'=>'a','â'=>'a','ã'=>'a','ä'=>'a','é'=>'e','ê'=>'e','è'=>'e','í'=>'i','ì'=>'i','ó'=>'o','ô'=>'o','õ'=>'o','ö'=>'o','ú'=>'u','ü'=>'u','ç'=>'c','ñ'=>'n']);
  return trim((string)preg_replace('/[^a-z0-9]+/', ' ', $s));
}
function w_igual(string $a, string $b): bool {   // aceita erro pequeno de digitação
  if ($a === $b) return true; $n = min(strlen($a), strlen($b));
  return $n >= 5 && levenshtein($a, $b) <= ($n >= 8 ? 2 : 1);
}
/* condomínios que estão no atendimento: a chave "No atendimento" do painel grava dados.fluxo = false para tirar */
function w_ativo(array $c): bool { return (json_decode($c['dados'] ?? '{}')->fluxo ?? true) !== false; }
function w_condominios(): array { return linhas('SELECT id, nome, bairro, dados FROM condominios ORDER BY nome'); }
/* só devolve um condomínio quando não há dúvida de qual é. Procura em todos, para um prédio desativado nunca virar outro parecido */
function w_achar(string $dito): ?array {
  $p = array_values(array_unique(array_filter(explode(' ', w_norm($dito))))); if (!$p) return null;
  $cs = w_condominios(); $nota = [];
  foreach ($cs as $i => $c) {
    if (w_norm($c['nome']) === implode(' ', $p)) return $c;
    $n = 0.0; $forte = false;
    foreach ($p as $w) foreach (array_unique(explode(' ', w_norm($c['nome'] . ' ' . $c['bairro']))) as $t) if (w_igual($w, $t)) { $comum = in_array($t, W_COMUNS, true); $n += $comum ? .3 : 1; $forte = $forte || !$comum; break; }
    if ($forte) $nota[$i] = $n;
  }
  if (!$nota) return null;
  arsort($nota); $k = array_keys($nota); if (count($k) > 1 && $nota[$k[0]] - $nota[$k[1]] < .25) return null;
  return $cs[$k[0]];
}
function w_termos(string $q): array {
  $t = []; foreach (explode(' ', w_norm($q)) as $w) { $w = W_SINONIMOS[$w] ?? $w; if (strlen($w) > 3 && !in_array($w, W_VAZIAS, true)) $t[substr($w, 0, 6)] = true; }
  return array_map('strval', array_keys($t));
}
/* trecho do documento do próprio condomínio: precisa bater em duas palavras da pergunta, contando o título */
function w_documento(string $cond, string $q): ?array {
  return w_trecho(linhas('SELECT titulo, texto FROM documentos WHERE condominio_id = ? ORDER BY ordem, id', [$cond]), $q, 1, .3, true);
}
/* parágrafo com dado de pessoa (CPF, telefone, e-mail, número de unidade, nome e sobrenome) não sai em resposta automática: vai para a equipe */
function w_pessoal(string $t): bool {
  if (preg_match('/\d{3}\.?\d{3}\.?\d{3}-\d{2}|[\w.+-]+@[\w-]+\.\w|\(?\b\d{2}\)?\s?9?\d{4}[-\s]\d{4}\b|\b(?:apto|apartamento|unidade|ap)\.?\s*(?:n[º°o.]*\s*)?\d/iu', $t)) return true;
  preg_match_all('/(?<!São )(?<!\p{L})(\p{Lu}\p{Ll}+)\s+(?:d[aeo]s?\s+)?\p{Lu}\p{Ll}+/u', $t, $x);
  foreach ($x[1] as $n) if (str_contains(C_NOMES, ' ' . w_norm($n) . ' ')) return true;
  return false;
}
/* perguntas frequentes do site (contratação, gestão, atendimento): o texto é o da própria página, então muda lá e muda aqui */
function w_frequente(string $q): ?array {
  // a lista do painel decide primeiro: assunto de um prédio não vira resposta sobre a MM, e dúvida geral sai da lista mesmo sem condomínio
  if ($x = w_pronta($q, '', '')) { if (!$x[1] && $x[2] !== 'Comercial') return null; if ($x[1] && $x[2] === 'Atendimento geral') return ['titulo' => '', 'texto' => $x[0]]; }
  preg_match_all('~<details data-cat="\w"><summary>(.*?)</summary><div class="fa"><p>(.*?)</p>~s', (string)@file_get_contents(__DIR__ . '/../index.html'), $x, PREG_SET_ORDER); if (!$x) return null;
  $l = array_map(fn($p) => rtrim(html_entity_decode(strip_tags($p[1])), '? ') . ': ' . html_entity_decode(strip_tags($p[2])), $x);
  $ts = w_termos($q); $l = array_filter($l, fn($x) => array_filter($ts, fn($t) => str_contains(' ' . w_norm(strstr($x, ':', true)), ' ' . $t)));   // o assunto precisa estar na pergunta, não só na resposta
  return ($d = w_trecho([['titulo' => 'Perguntas frequentes', 'texto' => implode("\n", $l)]], $q, 1, .51)) ? ['titulo' => $d['titulo'], 'texto' => trim((string)preg_replace('/^[^:]*:/u', '', $d['texto']))] : null;
}
function w_trecho(array $docs, string $q, int $min = 1, float $parte = .3, bool $proteger = false): ?array {
  $ts = w_termos($q); if (!$ts) return null; $melhor = null; $nota = 0.0;
  foreach ($docs as $d)
    foreach (preg_split('/\R+/', $d['texto']) as $par) {
      $par = trim($par); if (mb_strlen($par) < 25) continue;
      $n = ' ' . w_norm($par); $cab = preg_match('/^([^:.]{3,60}):/u', $par, $x) ? ' ' . w_norm($x[1]) : ''; $s = 0; $dif = 0;
      foreach ($ts as $t) { if (str_contains($n, ' ' . $t)) { $s++; $dif++; } if ($cab !== '' && str_contains($cab, ' ' . $t)) $s++; }   // o assunto no começo do parágrafo vale em dobro
      if ($s >= 2 && $dif >= $min && $dif / count($ts) >= $parte && $s > $nota && !($proteger && w_pessoal($par))) { $nota = $s; $melhor = ['titulo' => $d['titulo'], 'texto' => mb_strlen($par) > 900 ? mb_substr($par, 0, 900) . '...' : $par]; }
    }
  return $melhor;
}
/* Respostas prontas do painel: as salvas pela administração ou, até a primeira mudança, as de respostas/iniciais.js. Devolve [texto, segue no automático?, assunto].
   m: auto = responde e segue; equipe (ou vazio) = responde e passa para a equipe; manual = só a equipe usa. Ganha quem bate mais palavras. */
function w_pronta(string $q, string $nome, string $cond): ?array {
  $l = json_decode((string)valor("SELECT valor FROM config WHERE chave = 'respostas'"));
  if (!is_array($l)) { $s = (string)@file_get_contents(__DIR__ . '/../respostas/iniciais.js'); $i = strpos($s, 'RESP_INICIAIS=['); $l = $i === false ? null : json_decode(substr($s, $i + 14, strrpos($s, ']') - $i - 13)); }
  if (!is_array($l)) return null;
  $n = ' ' . w_norm($q) . ' '; $m = null; $nota = 0; $segue = false; $as = '';
  foreach ($l as $r) { if (!is_object($r) || tx($r, 'm') === 'manual') continue; $s = 0;
    foreach (explode(',', tx($r, 'p') ?? '') as $t) { $t = w_norm($t); if ($t !== '' && (str_contains($n, " $t ") || str_contains($n, " {$t}s "))) $s += substr_count($t, ' ') + 1; }
    if ($s > $nota) { $nota = $s; $m = tx($r, 'x'); $segue = tx($r, 'm') === 'auto'; $as = tx($r, 'a') ?? ''; } }
  if ($m === null) return null;
  if ($nome !== '') $m = str_ireplace('{nome}', $nome, $m);
  else { $m = (string)preg_replace(['/^\s*\{nome\}\s*,\s*/iu', '/,?\s*\{nome\}/iu'], '', $m); $m = mb_strtoupper(mb_substr($m, 0, 1)) . mb_substr($m, 1); }
  return [trim(str_ireplace(['{condominio}', '{condomínio}', '{atendente}'], [$cond !== '' ? $cond : 'seu condomínio', $cond !== '' ? $cond : 'seu condomínio', 'a equipe'], $m)), $segue, $as];
}
/* regra da MM: pessoa irritada, ou que pede alguém, sai do automático e vai para a equipe */
function w_irritado(string $q): bool {
  $n = ' ' . w_norm($q) . ' ';
  if (preg_match('/ (absurd[oa]s?|palhacada|vergonh(a|os[oa])|descaso|ridicul[oa]|pessim[oa]|horrivel|inadmissivel|inaceitavel|revoltad[oa]|indignad[oa]|irritad[oa]|furios[oa]|um lixo|uma porcaria|merda|porra|caralho|que droga|que inferno|incompeten\w+|procon|processar|reclame aqui|falta de respeito|desrespeito|de saco cheio|nao aguento mais|(estou|to|ja) cansad[oa]|ja (falei|mandei|pedi|liguei|reclamei|avisei)|(segunda|terceira|quarta|quinta|decima|milesima) vez|ninguem (responde|resolve|atende|faz|aparece|liga)|nao (resolvem|respondem|atendem) |nada (foi |e )?(resolvido|feito)|ate quando) /', $n)) return true;
  $l = (string)preg_replace('/[^\p{L}]/u', '', $q); return mb_strlen($l) >= 15 && $l === mb_strtoupper($l) && str_contains($q, '!') || (bool)preg_match('/[!?]{3,}/', $q);
}
function w_quer_gente(string $q): bool { return (bool)preg_match('/ (robo|bot|com (uma )?maquina|inteligencia artificial|ia que|chatgpt|atendente|ser humano|humano|pessoa de verdade|falar com (alguem|uma pessoa|a equipe|o sindico|a sindica)|resposta automatica|mensagem automatica)( |$)/', ' ' . w_norm($q)); }

/* a mesma resposta para o site e para o WhatsApp: emergência, pessoa irritada, documentos do prédio, regra geral, resposta pronta, equipe */
function w_responder(?array $c, string $q, string $nome): array {
  $eq = fn(string $r) => ['situacao' => 'equipe', 'resposta' => $r, 'fonte' => ''];
  if (preg_match('/ (incendio|fogo|fumaca|gas|socorro|desabamento|desmaiou|infarto)( |$)|pres[oa] no elevador/', ' ' . w_norm($q)))
    return $eq('Se houver risco para alguém, ligue agora para os Bombeiros (193) ou para o SAMU (192) e avise a portaria. Já estou passando a sua mensagem para a nossa equipe.');
  $oi = $nome !== '' ? "$nome, " : '';
  if (w_irritado($q)) return $eq(($nome !== '' ? "$nome, entendo" : 'Entendo') . ' a sua insatisfação e sinto muito pelo transtorno. Vou passar a conversa agora para a nossa equipe cuidar disso com você.');
  if (w_quer_gente($q)) return $eq(($oi !== '' ? $oi . 'vou' : 'Vou') . ' chamar alguém da nossa equipe para continuar com você por aqui.');
  if ($c && ($d = w_documento($c['id'], $q))) return ['situacao' => 'respondido', 'resposta' => $d['texto'], 'fonte' => $d['titulo'] . ', ' . $c['nome']];
  if ($x = w_pronta($q, $nome, $c['nome'] ?? '')) return $x[1] ? ['situacao' => 'respondido', 'resposta' => $x[0], 'fonte' => ''] : $eq($x[0]);
  if ($d = w_frequente($q)) return ['situacao' => 'respondido', 'resposta' => $oi !== '' ? $oi . mb_strtolower(mb_substr($d['texto'], 0, 1)) . mb_substr($d['texto'], 1) : $d['texto'], 'fonte' => ''];
  if (preg_match('/^ ?(muito |ok |ta |certo |entendi |perfeito |show |beleza |era so isso |so isso |nao )*(obrigad[oa]|valeu|agradeco|ok|entendi|perfeito|beleza|era so isso|so isso)( mesmo| muito| viu| pela (ajuda|atencao))* ?$/', w_norm($q))) return ['situacao' => 'respondido', 'resposta' => ($nome !== '' ? "Por nada, $nome!" : 'Por nada!') . ' Quando precisar, é só chamar.', 'fonte' => ''];
  if (!$c) return $eq(($oi !== '' ? $oi . 'para' : 'Para') . ' responder com certeza eu preciso confirmar o seu condomínio. Vou passar para a nossa equipe, que continua com você por aqui.');   // regra da MM: sem condomínio identificado, não responde
  $g = array_map(fn($b) => ['titulo' => $b['t'], 'texto' => $b['x']], json_decode((string)file_get_contents(__DIR__ . '/base-geral.json'), true));
  if ($d = w_trecho([$g[0]], $q, 2)) return ['situacao' => 'respondido', 'resposta' => 'Pela regra geral da lei: ' . $d['texto'] . ' O regulamento do seu prédio pode trazer detalhes.', 'fonte' => $d['titulo']];
  return $eq(($nome !== '' ? "$nome, vou" : 'Vou') . ' verificar isso com a nossa equipe, que continua com você por aqui.');
}
function w_guardar(string $fone, string $nome, string $cond, string $un, string $sit, array $novas, string $setor = ''): void {
  $id = 'w' . $fone . '-' . hojeSP('Ym');      // uma conversa por telefone e mês; este formato não aceita mensagens pelo site
  junto(function () use ($id, $nome, $cond, $un, $sit, $novas, $setor) {
    $v = uma('SELECT * FROM conversas WHERE id = ? FOR UPDATE', [$id]);
    if (!$v) { nova('conversas', ['id' => $id, 'nome' => $nome, 'condominio' => $cond, 'unidade' => $un, 'status' => $sit === 'equipe' ? 'Equipe' : 'IA', 'mensagens' => js($novas), 'atualizado_em' => agora()] + ($setor !== '' ? ['setor' => $setor] : [])); return; }
    $m = ['mensagens' => js([...(json_decode($v['mensagens'] ?? '[]') ?: []), ...$novas]), 'atualizado_em' => agora()];
    foreach (['nome' => $nome, 'condominio' => $cond, 'unidade' => $un, 'setor' => $setor] as $c => $x) if ($x !== '') $m[$c] = $x;
    if ($sit === 'equipe') $m['status'] = 'Equipe';
    altera('conversas', $v, $m);
  });
}
