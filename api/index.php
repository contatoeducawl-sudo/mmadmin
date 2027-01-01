<?php
declare(strict_types=1);
/* Porta única da API do portal MM. Recebe {op, ...} em JSON; a sessão vem no cabeçalho X-MM-Sessao. */
require __DIR__ . '/nucleo.php'; require __DIR__ . '/tabelas.php'; require __DIR__ . '/conta.php'; require __DIR__ . '/funcoes.php'; require __DIR__ . '/atendimento.php'; require __DIR__ . '/conversa.php'; require __DIR__ . '/limpeza.php'; require __DIR__ . '/arquivos.php'; require __DIR__ . '/cobranca.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
function responder(mixed $d, int $http = 200): never { http_response_code($http); echo js($d); exit; }
try {
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') throw new Recusa('Pedido inválido.', 'metodo', 405);
  Eu::ler((string)($_SERVER['HTTP_X_MM_SESSAO'] ?? ''));
  if (isset($_GET['enviar'])) responder(['data' => arq_enviar((string)$_GET['enviar'], (string)($_GET['p'] ?? ''))]);
  $p = json_decode((string)file_get_contents('php://input'), false, 128, JSON_THROW_ON_ERROR); if (!is_object($p)) throw new Recusa('Pedido inválido.');
  $op = (string)($p->op ?? '');
  $r = match ($op) {
    'tabela' => tabela($p),
    'rpc' => (function () use ($p) {
      $f = (string)($p->nome ?? ''); $a = $p->args ?? new stdClass; if (!is_object($a)) $a = new stdClass;
      if (!preg_match('/^[a-z_]{3,40}$/D', $f) || !function_exists('f_' . $f)) throw new Recusa('Função não encontrada.', 'PGRST202', 404);
      if (!in_array($f, SEM_LOGIN, true)) exigeSessao(false);
      return ('f_' . $f)($a);
    })(),
    'entrar' => conta_entrar($p), 'sessao' => conta_sessao(), 'sair' => conta_sair(), 'criar' => conta_criar($p), 'senha' => conta_senha($p),
    'fatores' => conta_fatores(), 'fator_novo' => conta_fator_novo($p), 'fator_codigo' => conta_fator_codigo($p), 'fator_tirar' => conta_fator_tirar($p),
    'assinar' => arq_assinar($p), 'apagar_arquivos' => arq_apagar($p),
    'cobranca' => cob_acao($p),
    'mudancas' => Eu::papel() ? (object)array_column(linhas('SELECT tabela, versao FROM mudancas'), 'versao', 'tabela') : new stdClass,
    default => throw new Recusa('Pedido inválido.'),
  };
  responder(['data' => $r]);
} catch (Recusa $e) { responder(['error' => ['code' => $e->cod, 'message' => $e->getMessage(), 'status' => $e->http]], $e->http);
} catch (AsaasErro $e) { responder(['error' => ['code' => 'asaas', 'message' => 'Asaas: ' . $e->getMessage(), 'status' => 502]], 502);
} catch (JsonException $e) { responder(['error' => ['code' => '22P02', 'message' => 'Dados em formato inválido.', 'status' => 400]], 400);
} catch (PDOException $e) {
  $s = (string)($e->errorInfo[0] ?? ''); $n = (int)($e->errorInfo[1] ?? 0);
  if (preg_match('/^2[23]/', $s)) responder(['error' => ['code' => $n === 1062 ? '23505' : ($n === 1451 || $n === 1452 ? '23503' : ($s[1] === '2' ? '22000' : '23514')), 'message' => $n === 1062 ? 'Este cadastro já existe.' : 'O banco não aceitou estes dados.', 'status' => 409]], 409);
  error_log('[mm] ' . $e->getMessage()); responder(['error' => ['code' => 'banco', 'message' => 'O servidor está ocupado. Tente de novo.', 'status' => 500]], 500);
} catch (Throwable $e) { error_log('[mm] ' . $e->getMessage() . ' em ' . basename($e->getFile()) . ':' . $e->getLine()); responder(['error' => ['code' => 'servidor', 'message' => 'O servidor está ocupado. Tente de novo.', 'status' => 500]], 500); }
