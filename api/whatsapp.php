<?php
declare(strict_types=1);
/* Porta do WhatsApp, chamada pelo BotConversa (bloco Integração, POST em JSON, até 10 s). A chave vem no cabeçalho X-MM-Chave e fica só em mm-privado/whatsapp-chave.
   {telefone, mensagem} devolve {situacao: "respondido"|"perguntar"|"equipe", resposta} e guarda a conversa no painel. Mensagem vazia = começo da conversa: devolve a saudação.
   Nome, condomínio e apartamento ficam guardados por telefone, para não perguntar de novo a quem já falou. */
require __DIR__ . '/nucleo.php'; require __DIR__ . '/tabelas.php'; require __DIR__ . '/atendimento.php'; require __DIR__ . '/conversa.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');

/* depois desta mensagem o automático para: a pessoa precisa saber que agora é só esperar */
const W_ESPERA = "\n\nAgora uma pessoa da nossa equipe continua com você por aqui. Se for fora do horário de atendimento, ela te responde assim que voltar. Obrigado pela paciência!";
function w_sai(array $d, int $http = 200): never { http_response_code($http); echo js($d); exit; }

try {
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') w_sai(['erro' => 'Pedido inválido.'], 405);
  $chave = trim((string)@file_get_contents(privado() . '/whatsapp-chave'));
  if (strlen($chave) < 32 || !hash_equals($chave, (string)($_SERVER['HTTP_X_MM_CHAVE'] ?? ''))) w_sai(['erro' => 'Chave recusada.'], 403);
  $cru = (string)file_get_contents('php://input', false, null, 0, 20000); $p = json_decode($cru, false, 16);
  // aspas ou quebra de linha na mensagem do morador podem chegar sem tratamento e estragar o JSON: lê os dois campos assim mesmo
  // o telefone vale só na ponta do pedido, para ninguém se passar por outro número escrevendo "telefone" dentro da mensagem
  if (!is_object($p) && (preg_match('/^\s*\{\s*"mensagem"\s*:\s*"(?<m>.*)"\s*,\s*"telefone"\s*:\s*"(?<t>[^"]*)"\s*\}\s*$/su', $cru, $x) || preg_match('/^\s*\{\s*"telefone"\s*:\s*"(?<t>[^"]*)"\s*,\s*"mensagem"\s*:\s*"(?<m>.*)"\s*\}\s*$/su', $cru, $x))) $p = (object)['telefone' => $x['t'], 'mensagem' => $x['m']];
  if (!is_object($p)) w_sai(['erro' => 'Dados em formato inválido.'], 400);
  $fone = (string)preg_replace('/\D/', '', tx($p, 'telefone') ?? ''); $q = limpo(tx($p, 'mensagem'), 2000);
  if (!preg_match('/^\d{10,15}$/D', $fone)) w_sai(['erro' => 'Faltou o telefone.'], 400);
  if (preg_match('/^\{[^{}]*\}$/D', $q)) $q = '';   // campo ainda vazio no BotConversa chega como o próprio {nome do campo}
  $e = []; $v = uma("SELECT * FROM conversas WHERE id LIKE ? ORDER BY atualizado_em DESC LIMIT 1", ["w$fone-%"]);
  if ($v) {
    $e = ['nome' => $v['nome'] ?? '', 'condominio' => '', 'unidade' => $v['unidade'] ?? ''];
    foreach (w_condominios() as $x) if ($x['nome'] === $v['condominio']) $e['condominio'] = $x['nome'];
    $m = json_decode($v['mensagens'] ?? '[]', true) ?: []; $u = end($m);
    if ($q !== '' && is_array($u['estado'] ?? null) && strtotime($v['atualizado_em'] . ' UTC') > time() - 43200) $e = $u['estado'];   // continua de onde parou, se foi há menos de 12 horas
  }
  $a = c_conversa($e, $q); $n = $a['estado']; if ($a['situacao'] === 'equipe') $a['resposta'] .= $a['urgente'] ? "\n\nSe houver perigo, não espere a nossa resposta: ligue para a emergência." : W_ESPERA;
  if ($q !== '') {
    $h = (new DateTime('now', new DateTimeZone('America/Sao_Paulo')))->format('d/m, H:i');
    w_guardar($fone, $n['nome'], $n['condominio'], $n['unidade'], $a['situacao'], [['f' => 'me', 'x' => $q, 't' => $h, 'canal' => 'WhatsApp'], ['f' => 'bot', 'x' => $a['resposta'], 't' => $h, 'canal' => 'WhatsApp', 'estado' => $n]], $a['setor']);
  }
  w_sai(['situacao' => $a['situacao'], 'resposta' => $a['resposta']]);
} catch (Throwable $e) { error_log('[mm-whatsapp] ' . $e->getMessage()); w_sai(['situacao' => 'equipe', 'resposta' => 'Vou passar a sua mensagem para a nossa equipe.' . W_ESPERA], 200); }
