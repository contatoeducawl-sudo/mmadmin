-- Cobrança automática (Asaas e lembretes). Pode rodar de novo sem estragar nada.
ALTER TABLE cobrancas ADD COLUMN IF NOT EXISTS lembretes TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE cobrancas ADD COLUMN IF NOT EXISTS ambiente VARCHAR(5) NULL CHECK (ambiente IN ('teste','real'));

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
