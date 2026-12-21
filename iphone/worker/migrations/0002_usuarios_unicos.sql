-- Métricas por usuário único (1 por conta UFAC), sem cruzar dimensões entre si.
-- Cada dimensão recebe um pseudônimo HMAC-SHA256 diferente (chave secreta só no Worker).
CREATE TABLE IF NOT EXISTS usuario_dimensao (
  dimensao TEXT NOT NULL,     -- total, plataforma, versao, perfil, curso, curso_periodo
  selo TEXT NOT NULL,         -- HMAC-SHA256(METRICAS_SEGREDO, 'maisufac:v1:u:' || dimensao || ':' || conta)
  valor TEXT NOT NULL,        -- valor atual da conta nessa dimensão (atualizado se mudar de versão/período)
  primeiro_dia TEXT NOT NULL, -- AAAA-MM-DD (Rio Branco) da 1ª vez que a conta apareceu
  legado INTEGER NOT NULL DEFAULT 0, -- 1 se já havia enviado 'login' antes desta migração, 0 se conta nova
  PRIMARY KEY (dimensao, selo)
);

CREATE INDEX IF NOT EXISTS idx_usuario_dim_dia ON usuario_dimensao (dimensao, legado, primeiro_dia);

CREATE TABLE IF NOT EXISTS presenca_dimensao (
  dia TEXT NOT NULL,          -- AAAA-MM-DD no fuso do Acre
  dimensao TEXT NOT NULL,     -- total, plataforma, versao, perfil, curso, curso_periodo, area
  valor TEXT NOT NULL,
  selo TEXT NOT NULL,         -- HMAC-SHA256 separado por dimensão (e por área)
  PRIMARY KEY (dia, dimensao, valor, selo)
);

CREATE INDEX IF NOT EXISTS idx_presenca_dia_dim ON presenca_dimensao (dia, dimensao);
