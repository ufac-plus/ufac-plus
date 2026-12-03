-- Métricas anônimas de uso (issue #25). Só contadores por dia: nenhuma linha por pessoa,
-- sem IP, sem horário exato, sem identificador. Aplicar com:
--   npx wrangler d1 migrations apply ufac-plus-metricas --remote
CREATE TABLE IF NOT EXISTS contagem (
  dia TEXT NOT NULL,      -- AAAA-MM-DD no fuso do Acre
  tipo TEXT NOT NULL,     -- 'dia' (usou o app no dia) ou 'login' (primeiro login da instalação)
  dimensao TEXT NOT NULL, -- total, plataforma, versao, perfil, curso, curso_periodo, area
  valor TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, tipo, dimensao, valor)
);
