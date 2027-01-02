-- Cobrança automática (Asaas e lembretes). Pode rodar de novo sem estragar nada.
ALTER TABLE cobrancas ADD COLUMN IF NOT EXISTS lembretes TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE cobrancas ADD COLUMN IF NOT EXISTS ambiente VARCHAR(5) NULL CHECK (ambiente IN ('teste','real'));

-- quem da equipe pediu o reembolso
ALTER TABLE compras ADD COLUMN IF NOT EXISTS criado_por_id VARCHAR(36) NULL;

-- cada condomínio: quando entrou, reajuste anual e quantos dias antes do vencimento a cobrança sai
ALTER TABLE fin_condominios ADD COLUMN IF NOT EXISTS entrada DATE NULL;
ALTER TABLE fin_condominios ADD COLUMN IF NOT EXISTS indice VARCHAR(4) NULL CHECK (indice IN ('IPCA','INPC','IGPM','FIXO'));
ALTER TABLE fin_condominios ADD COLUMN IF NOT EXISTS indice_pct DECIMAL(6,2) NULL;
ALTER TABLE fin_condominios ADD COLUMN IF NOT EXISTS reajuste_em DATE NULL;
ALTER TABLE fin_condominios ADD COLUMN IF NOT EXISTS dias_envio INT NOT NULL DEFAULT 10 CHECK (dias_envio BETWEEN 3 AND 25);

CREATE TABLE IF NOT EXISTS fin_reajustes (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  condominio_id VARCHAR(80) NOT NULL,
  de DECIMAL(12,2) NOT NULL, para DECIMAL(12,2) NOT NULL, pct DECIMAL(6,2) NOT NULL, indice VARCHAR(4) NULL,
  vale_de DATE NOT NULL, quem VARCHAR(200) NOT NULL, quando DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fin_reaj_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS cob_avisos (
  cobranca_id BIGINT NOT NULL, dia DATE NOT NULL,
  quando DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (cobranca_id, dia),              -- no máximo um e-mail por fatura por dia
  CONSTRAINT cob_av_c FOREIGN KEY (cobranca_id) REFERENCES cobrancas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS asaas_clientes (
  condominio_id VARCHAR(80) NOT NULL, ambiente VARCHAR(5) NOT NULL, cliente VARCHAR(80) NOT NULL,
  PRIMARY KEY (condominio_id, ambiente),
  CONSTRAINT asaas_cl_c FOREIGN KEY (condominio_id) REFERENCES condominios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- avisos já recebidos do Asaas, que pode mandar o mesmo mais de uma vez
CREATE TABLE IF NOT EXISTS asaas_avisos (
  id VARCHAR(190) NOT NULL PRIMARY KEY, evento VARCHAR(80) NOT NULL,
  quando DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY asaas_av_quando (quando)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- condomínio com mais de uma cobrança (e nota) por mês, como o que tem subcondomínios: [{"texto": "...", "valor": 0}]
ALTER TABLE fin_condominios ADD COLUMN IF NOT EXISTS divisao TEXT NOT NULL DEFAULT '[]' CHECK (JSON_VALID(divisao));
ALTER TABLE cobrancas ADD COLUMN IF NOT EXISTS parte INT NOT NULL DEFAULT 0;
-- a trava de uma cobrança por mês passa a valer para cada parte
ALTER TABLE cobrancas ADD COLUMN IF NOT EXISTS mes_parte VARCHAR(110) AS (IF(mensal = 1 AND status <> 'cancelada', CONCAT(condominio_id,'|',competencia,'|',parte), NULL)) PERSISTENT;
ALTER TABLE cobrancas ADD UNIQUE INDEX IF NOT EXISTS cobrancas_parte (mes_parte);
ALTER TABLE cobrancas DROP INDEX IF EXISTS cobrancas_mes;
ALTER TABLE cobrancas DROP COLUMN IF EXISTS mes_un;
