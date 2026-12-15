-- Adiciona prioridade ordenável às requisições existentes.
-- Aplicar somente no banco local da aplicação, nunca no ERP.
ALTER TABLE public.requisicoes
    ADD COLUMN IF NOT EXISTS prioridade smallint NOT NULL DEFAULT 2;

UPDATE public.requisicoes
SET prioridade = 2
WHERE prioridade IS NULL OR prioridade NOT BETWEEN 1 AND 4;

ALTER TABLE public.requisicoes
    DROP CONSTRAINT IF EXISTS ck_requisicoes_prioridade;
ALTER TABLE public.requisicoes
    ADD CONSTRAINT ck_requisicoes_prioridade CHECK (prioridade BETWEEN 1 AND 4);

CREATE INDEX IF NOT EXISTS ix_requisicoes_prioridade_status
    ON public.requisicoes (prioridade ASC, status, criado_em DESC);
