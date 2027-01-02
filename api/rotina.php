<?php
declare(strict_types=1);
/* Tarefa agendada da hospedagem (pode rodar de hora em hora; cada parte confere se já foi feita): relatório de acessos a cada 3 dias e limpeza do que venceu */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/nucleo.php'; require __DIR__ . '/tabelas.php'; require __DIR__ . '/conta.php'; require __DIR__ . '/funcoes.php'; require __DIR__ . '/arquivos.php'; require __DIR__ . '/cobranca.php';
if (!valor('SELECT 1 FROM relatorios WHERE gerado_em > UTC_TIMESTAMP(3) - INTERVAL 70 HOUR LIMIT 1')) echo f_gerar_relatorio(), "\n";
q('DELETE FROM historico WHERE quando < UTC_TIMESTAMP(3) - INTERVAL 180 DAY');
q('DELETE FROM sessoes WHERE vence_em < UTC_TIMESTAMP(3)');
q('DELETE FROM tentativas WHERE quando < UTC_TIMESTAMP(3) - INTERVAL 1 DAY');
q('DELETE FROM entradas WHERE quando < UTC_TIMESTAMP(3) - INTERVAL 180 DAY');
q("DELETE FROM fatores WHERE verificado = 0 AND criado_em < UTC_TIMESTAMP(3) - INTERVAL 1 DAY");
try { echo cob_rotina(), "\n"; } catch (Throwable $e) { error_log('[mm] cobrança: ' . $e->getMessage()); echo "cobrança: não terminou\n"; }
echo "ok\n";
