-- Rótulo opcional de função só pra exibição na tela de Escalas (ex.:
-- "Guariba", quem roda entre as equipes como apoio) — não mexe em cargo nem
-- em permissão, é só texto livre mostrado do lado do nome.
alter table escalas_revezamento add column funcao text;
