<?php
declare(strict_types=1);
/* Porta do WhatsApp, chamada pelo BotConversa (bloco Integração, POST em JSON, até 10 s). A chave vem no cabeçalho X-MM-Chave e fica só em mm-privado/whatsapp-chave.
   {acao:"condominio", telefone, condominio} devolve {achou:"sim"|"nao", condominio: nome certo}. Condomínio desativado no painel não é achado.
   {telefone, nome, condominio, unidade, setor (número do menu), pergunta} devolve {situacao:"respondido"|"equipe", resposta, condominio} e guarda a conversa no painel. */
require __DIR__ . '/nucleo.php'; require __DIR__ . '/tabelas.php'; require __DIR__ . '/atendimento.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');

function w_sai(array $d, int $http = 200): never { http_response_code($http); echo js($d); exit; }

try {
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') w_sai(['erro' => 'Pedido inválido.'], 405);
  $chave = trim((string)@file_get_contents(privado() . '/whatsapp-chave'));
  if (strlen($chave) < 32 || !hash_equals($chave, (string)($_SERVER['HTTP_X_MM_CHAVE'] ?? ''))) w_sai(['erro' => 'Chave recusada.'], 403);
  $p = json_decode((string)file_get_contents('php://input', false, null, 0, 20000), false, 16, JSON_THROW_ON_ERROR);
  $fone = (string)preg_replace('/\D/', '', tx($p, 'telefone') ?? ''); $q = limpo(tx($p, 'pergunta'), 2000); $acao = tx($p, 'acao') ?? 'pergunta';
  if (!preg_match('/^\d{10,15}$/D', $fone) || ($q === '' && $acao !== 'condominio')) w_sai(['erro' => 'Faltou o telefone ou a pergunta.'], 400);
  $nome = limpo(tx($p, 'nome'), 80); $dito = limpo(tx($p, 'condominio'), 160); $un = limpo(tx($p, 'unidade'), 80);
  $c = w_condominio($dito); $cond = $c['nome'] ?? $dito;
  if ($acao === 'condominio') w_sai(['achou' => $c ? 'sim' : 'nao', 'condominio' => $cond]);
  $pn = explode(' ', $nome)[0]; $a = w_responder($c, $q, $pn); $sit = $a['situacao'];
  // tom de conversa, assinado como equipe
  $r = $a['fonte'] === '' ? $a['resposta'] : ($pn !== '' ? "$pn, consultei" : 'Consultei') . ' aqui para você (' . $a['fonte'] . "):\n\n" . $a['resposta'] . "\n\nSe ficou alguma dúvida, é só me escrever.\nEquipe MM";
  $h = (new DateTime('now', new DateTimeZone('America/Sao_Paulo')))->format('d/m, H:i');
  w_guardar($fone, $nome, $cond, $un, $sit, [['f' => 'me', 'x' => $q, 't' => $h, 'canal' => 'WhatsApp'], ['f' => 'bot', 'x' => $r, 't' => $h, 'canal' => 'WhatsApp']], w_setor(tx($p, 'setor') ?? ''));
  w_sai(['situacao' => $sit, 'resposta' => $r, 'condominio' => $cond]);
} catch (JsonException) { w_sai(['erro' => 'Dados em formato inválido.'], 400);
} catch (Throwable $e) { error_log('[mm-whatsapp] ' . $e->getMessage()); w_sai(['situacao' => 'equipe', 'resposta' => 'Vou passar a sua mensagem para a nossa equipe.', 'condominio' => ''], 200); }
