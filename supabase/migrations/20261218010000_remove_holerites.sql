-- Holerites nunca pegou uso de verdade (a aba nem ficava visível pra
-- ninguém além da gestão) — remove tabelas, bucket, policies e a flag,
-- sem nenhum registro real pra migrar (checado antes: 0 linhas, 0 arquivos).

drop policy if exists "holerites storage: colaborador baixa o proprio, gerencia de holerites baixa tudo" on storage.objects;
drop policy if exists "holerites storage: so quem gerencia holerites sobe arquivo" on storage.objects;
drop policy if exists "holerites storage: so quem gerencia holerites substitui" on storage.objects;
drop policy if exists "holerites storage: so quem gerencia holerites apaga" on storage.objects;

delete from storage.objects where bucket_id = 'holerites';
delete from storage.buckets where id = 'holerites';

drop table if exists holerite_eventos;
drop table if exists holerites;

drop function if exists prevent_holerite_tampering();
drop function if exists pode_gerenciar_holerites();

alter table profiles drop column if exists gerencia_holerites;
