-- Central 26 — contas dos barbeiros ligadas ao Booknetic: cada conta guarda o id do barbeiro (staff) no Booknetic.
alter table public.perfis add column if not exists booknetic_staff_id int;
create unique index if not exists perfis_booknetic_staff on public.perfis (booknetic_staff_id) where booknetic_staff_id is not null;
comment on column public.perfis.booknetic_staff_id is 'Id do barbeiro (staff) no Booknetic do site; liga a conta às marcações desse barbeiro.';
