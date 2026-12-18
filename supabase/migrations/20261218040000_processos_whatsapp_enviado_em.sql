-- Registra quando o resumo do processo foi mandado pro advogado pelo botão
-- "Enviar por WhatsApp" — guarda só o último envio, não um histórico.
alter table processos add column if not exists whatsapp_enviado_em timestamptz;
