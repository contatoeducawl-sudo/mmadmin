-- Banco do portal MM na Hostinger (MySQL/MariaDB). Datas e horas sempre em UTC.
-- As permissões ficam na API (pasta api/): ninguém fala com o banco direto do navegador.
SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE usuarios (
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  ultimo_login DATETIME(3) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE sessoes (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  aal2 TINYINT(1) NOT NULL DEFAULT 0,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  visto_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  vence_em DATETIME(3) NOT NULL,
  KEY sessoes_user (user_id), KEY sessoes_vence (vence_em),
  CONSTRAINT sessoes_u FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE fatores (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  nome VARCHAR(80) NOT NULL DEFAULT '',
  segredo VARCHAR(255) NOT NULL,
  verificado TINYINT(1) NOT NULL DEFAULT 0,
  ultimo_passo BIGINT NOT NULL DEFAULT 0,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY fatores_user (user_id),
  CONSTRAINT fatores_u FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- senhas erradas (trava quem tenta adivinhar) e entradas certas (relatório de acessos)
CREATE TABLE tentativas (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  chave CHAR(64) NOT NULL,
  quando DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY tentativas_chave (chave, quando), KEY tentativas_quando (quando)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE entradas (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  quando DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY entradas_quando (quando),
  CONSTRAINT entradas_u FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- contador por tabela: a tela pergunta "mudou algo?" sem ler os dados
CREATE TABLE mudancas (tabela VARCHAR(40) NOT NULL PRIMARY KEY, versao BIGINT NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE equipe (
  user_id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  papel VARCHAR(10) NOT NULL CHECK (papel IN ('admin','gestor','atend','fin','man')),
  setor VARCHAR(80) NOT NULL DEFAULT 'Administrativo',
  trocar_senha TINYINT(1) NOT NULL DEFAULT 1,
  foto MEDIUMTEXT NULL,
  whatsapp VARCHAR(40) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT equipe_u FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE condominios (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  bairro TEXT NULL, endereco TEXT NULL, cnpj TEXT NULL, gestor TEXT NULL, responsavel TEXT NULL,
  mostrar_no_site TINYINT(1) NULL DEFAULT 0,
  foto_url TEXT NULL,
  dados LONGTEXT NULL CHECK (dados IS NULL OR JSON_VALID(dados)),
  atualizado_em DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY condominios_nome (nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE moradores (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  condominio_id VARCHAR(80) NULL,
  torre VARCHAR(120) NULL, unidade VARCHAR(120) NOT NULL,
  nome TEXT NULL, tipo TEXT NULL, telefone TEXT NULL, email TEXT NULL,
  dados LONGTEXT NULL CHECK (dados IS NULL OR JSON_VALID(dados)),
  atualizado_em DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY moradores_un (condominio_id, torre, unidade),
  CONSTRAINT moradores_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE documentos (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  condominio_id VARCHAR(80) NULL,
  titulo TEXT NOT NULL, texto LONGTEXT NOT NULL,
  ordem INT NULL DEFAULT 0,
  criado_em DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY documentos_cond (condominio_id, ordem),
  CONSTRAINT documentos_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE ordens_servico (
  numero BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  titulo TEXT NOT NULL,
  setor VARCHAR(80) NOT NULL,
  responsavel TEXT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'Aberta',
  prioridade VARCHAR(10) NOT NULL DEFAULT 'Média' CHECK (prioridade IN ('Baixa','Média','Alta','Urgente')),
  condominio_id VARCHAR(80) NULL,
  unidade TEXT NULL, origem VARCHAR(40) NULL DEFAULT 'Interna', prazo DATE NULL,
  comentarios LONGTEXT NULL CHECK (comentarios IS NULL OR JSON_VALID(comentarios)),
  historico LONGTEXT NULL CHECK (historico IS NULL OR JSON_VALID(historico)),
  extra LONGTEXT NOT NULL CHECK (JSON_VALID(extra)),
  criado_em DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3), atualizado_em DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY os_setor (setor), KEY os_criado (criado_em),
  CONSTRAINT os_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=1001 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE conversas (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  nome TEXT NULL, condominio TEXT NULL, unidade TEXT NULL,
  status VARCHAR(40) NULL DEFAULT 'IA', setor VARCHAR(80) NULL,
  os_numero BIGINT NULL,
  mensagens LONGTEXT NULL CHECK (mensagens IS NULL OR JSON_VALID(mensagens)),
  rascunho LONGTEXT NULL CHECK (rascunho IS NULL OR JSON_VALID(rascunho)),
  atualizado_em DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY conversas_atual (atualizado_em),
  CONSTRAINT conversas_os FOREIGN KEY (os_numero) REFERENCES ordens_servico(numero) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE config (
  chave VARCHAR(80) NOT NULL PRIMARY KEY,
  valor LONGTEXT NOT NULL CHECK (JSON_VALID(valor))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- lixeira: a versão anterior de tudo o que muda ou é apagado (180 dias)
CREATE TABLE historico (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tabela VARCHAR(40) NOT NULL, operacao VARCHAR(10) NOT NULL,
  antes LONGTEXT NOT NULL,
  quem CHAR(36) NULL, quem_email VARCHAR(190) NULL,
  quando DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY historico_quando (quando)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE relatorios (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gerado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  origem VARCHAR(40) NOT NULL DEFAULT 'automático',
  dados LONGTEXT NOT NULL CHECK (JSON_VALID(dados)),
  manter TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- financeiro -------------------------------------------------------------
CREATE TABLE fin_config (
  id INT NOT NULL PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  dados LONGTEXT NOT NULL CHECK (JSON_VALID(dados))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
INSERT INTO fin_config (id, dados) VALUES (1, '{}');

CREATE TABLE fin_condominios (
  condominio_id VARCHAR(80) NOT NULL PRIMARY KEY,
  valor_mensal DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (valor_mensal >= 0),
  dia_vencimento INT NOT NULL DEFAULT 10 CHECK (dia_vencimento BETWEEN 1 AND 28),
  descricao TEXT NOT NULL DEFAULT 'Administração, zeladoria e limpeza',
  forma VARCHAR(10) NOT NULL DEFAULT 'UNDEFINED' CHECK (forma IN ('UNDEFINED','BOLETO','PIX')),
  emails_reembolso TEXT NOT NULL DEFAULT '[]' CHECK (JSON_VALID(emails_reembolso)),
  emails_cobranca TEXT NOT NULL DEFAULT '[]' CHECK (JSON_VALID(emails_cobranca)),
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  asaas_cliente TEXT NULL,
  atualizado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fin_cond_c FOREIGN KEY (condominio_id) REFERENCES condominios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE fin_acessos (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  tipo VARCHAR(15) NOT NULL CHECK (tipo IN ('condominio','contabilidade')),
  condominio_id VARCHAR(80) NULL,
  nome VARCHAR(200) NOT NULL, email VARCHAR(190) NOT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  cond_un VARCHAR(80) AS (IFNULL(condominio_id,'')) PERSISTENT,
  UNIQUE KEY fin_acessos_un (user_id, cond_un),
  CONSTRAINT fin_ac_tipo CHECK ((tipo = 'condominio') = (condominio_id IS NOT NULL)),
  CONSTRAINT fin_ac_u FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fin_ac_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE compras (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  condominio_id VARCHAR(80) NULL,
  descricao VARCHAR(300) NOT NULL CHECK (CHAR_LENGTH(descricao) >= 1),
  categoria VARCHAR(80) NOT NULL DEFAULT 'Material',
  fornecedor TEXT NULL, nota_numero TEXT NULL,
  valor DECIMAL(12,2) NOT NULL CHECK (valor > 0),
  data_compra DATE NOT NULL DEFAULT CURRENT_DATE,
  forma_pagamento TEXT NULL, observacao TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','propria','solicitado','contestado','em_conferencia','reembolsado','cancelado')),
  solicitado_em DATETIME(3) NULL, visto_em DATETIME(3) NULL,
  email_em DATETIME(3) NULL, email_para TEXT NULL, email_erro TEXT NULL,
  contestacao TEXT NULL, devolvido_motivo TEXT NULL,
  reembolso_forma VARCHAR(40) NULL, reembolso_data DATE NULL, reembolso_obs TEXT NULL, informado_em DATETIME(3) NULL,
  baixa_em DATETIME(3) NULL, baixa_por TEXT NULL,
  criado_por TEXT NULL, criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY compras_cond (condominio_id, status),
  CONSTRAINT compras_sem CHECK (condominio_id IS NOT NULL OR status IN ('rascunho','propria','cancelado')),
  CONSTRAINT compras_com CHECK (condominio_id IS NULL OR status <> 'propria'),
  CONSTRAINT compras_c FOREIGN KEY (condominio_id) REFERENCES condominios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE fin_anexos (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  compra_id BIGINT NOT NULL,
  tipo VARCHAR(15) NOT NULL CHECK (tipo IN ('nota','solicitacao','comprovante')),
  caminho VARCHAR(300) NOT NULL, nome TEXT NOT NULL, mime VARCHAR(80) NULL, tamanho BIGINT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY fin_anexos_caminho (caminho),
  CONSTRAINT fin_an_c FOREIGN KEY (compra_id) REFERENCES compras(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE cobrancas (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  condominio_id VARCHAR(80) NOT NULL,
  competencia DATE NOT NULL CHECK (DAYOFMONTH(competencia) = 1),
  mensal TINYINT(1) NOT NULL DEFAULT 1,
  descricao TEXT NOT NULL,
  valor DECIMAL(12,2) NOT NULL CHECK (valor > 0),
  vencimento DATE NOT NULL,
  forma VARCHAR(10) NOT NULL DEFAULT 'UNDEFINED' CHECK (forma IN ('UNDEFINED','BOLETO','PIX')),
  status VARCHAR(10) NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','paga','cancelada','estornada')),
  email_em DATETIME(3) NULL, email_para TEXT NULL, email_erro TEXT NULL,
  asaas_id VARCHAR(80) NULL UNIQUE, link TEXT NULL, boleto_url TEXT NULL, asaas_erro TEXT NULL,
  pago_em DATE NULL, valor_pago DECIMAL(12,2) NULL, pago_forma VARCHAR(40) NULL, recibo_numero BIGINT NULL UNIQUE,
  recibo_email_em DATETIME(3) NULL,
  nf_id VARCHAR(80) NULL UNIQUE, nf_status VARCHAR(40) NULL, nf_numero TEXT NULL, nf_pdf TEXT NULL, nf_xml TEXT NULL, nf_erro TEXT NULL, nf_email_em DATETIME(3) NULL,
  criado_por TEXT NULL, criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  mes_un VARCHAR(100) AS (IF(mensal = 1 AND status <> 'cancelada', CONCAT(condominio_id,'|',competencia), NULL)) PERSISTENT,
  UNIQUE KEY cobrancas_mes (mes_un),
  CONSTRAINT cobrancas_c FOREIGN KEY (condominio_id) REFERENCES condominios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE fin_relatorios (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  condominio_id VARCHAR(80) NOT NULL,
  titulo TEXT NOT NULL, competencia DATE NOT NULL,
  caminho VARCHAR(300) NOT NULL, nome TEXT NOT NULL, mime VARCHAR(80) NULL, tamanho BIGINT NULL,
  criado_por TEXT NULL, criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY fin_rel_caminho (caminho),
  CONSTRAINT fin_rel_c FOREIGN KEY (condominio_id) REFERENCES condominios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE fin_eventos (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  compra_id BIGINT NULL, cobranca_id BIGINT NULL,
  texto TEXT NOT NULL, quem VARCHAR(200) NOT NULL DEFAULT 'Sistema',
  quando DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fin_ev_c FOREIGN KEY (compra_id) REFERENCES compras(id) ON DELETE CASCADE,
  CONSTRAINT fin_ev_b FOREIGN KEY (cobranca_id) REFERENCES cobrancas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE contadores (nome VARCHAR(40) NOT NULL PRIMARY KEY, valor BIGINT NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
INSERT INTO contadores (nome, valor) VALUES ('recibo', 0);

-- limpeza ------------------------------------------------------------------
CREATE TABLE limpeza_condominios (
  condominio_id VARCHAR(80) NOT NULL PRIMARY KEY,
  cod VARCHAR(40) NOT NULL UNIQUE,             -- vai impresso nas etiquetas de QR Code: nunca muda
  versao BIGINT NOT NULL DEFAULT 0,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT limp_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- rot, st, area e k repetem o que está no json, para a busca ser rápida
CREATE TABLE limpeza_dados (
  condominio_id VARCHAR(80) NOT NULL,
  tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('geral','pessoa','area','off','ex','oc')),
  id VARCHAR(80) NOT NULL,
  json LONGTEXT NOT NULL CHECK (JSON_VALID(json)),
  dia DATE NULL,
  versao BIGINT NOT NULL,
  apagado TINYINT(1) NOT NULL DEFAULT 0,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  rot VARCHAR(190) NULL, st VARCHAR(20) NULL, area VARCHAR(190) NULL, k VARCHAR(190) NULL, ts BIGINT NULL,
  PRIMARY KEY (condominio_id, tipo, id),
  KEY limp_versao (condominio_id, versao), KEY limp_dia (condominio_id, tipo, dia), KEY limp_rot (condominio_id, tipo, rot, dia),
  CONSTRAINT limp_d FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE limpeza_acessos (
  user_id CHAR(36) NOT NULL PRIMARY KEY,
  condominio_id VARCHAR(80) NOT NULL,
  pessoa_id VARCHAR(80) NOT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY limp_ac_pessoa (condominio_id, pessoa_id),
  CONSTRAINT limp_ac_u FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT limp_ac_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE reclamacoes (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cod CHAR(32) NOT NULL UNIQUE,
  condominio_id VARCHAR(80) NOT NULL,
  origem VARCHAR(12) NOT NULL CHECK (origem IN ('morador','zelador','condominio')),
  user_id CHAR(36) NULL, autor VARCHAR(80) NULL,
  nome VARCHAR(80) NOT NULL DEFAULT '', contato VARCHAR(80) NOT NULL DEFAULT '',
  area_id VARCHAR(80) NULL, local VARCHAR(120) NOT NULL DEFAULT '',
  assunto VARCHAR(60) NOT NULL, texto TEXT NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','andamento','resolvida')),
  resposta TEXT NOT NULL DEFAULT '',
  respondido_por VARCHAR(200) NULL, respondido_em DATETIME(3) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY recl_cond (condominio_id, criado_em),
  CONSTRAINT recl_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE CASCADE,
  CONSTRAINT recl_u FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
