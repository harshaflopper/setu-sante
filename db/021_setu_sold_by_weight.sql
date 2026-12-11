-- Metal vessel shops sell some pieces by weight: the piece is weighed and billed at rate-per-kg x weight
-- (copper handa Rs 1450/kg, aluminium degchi Rs 600/kg). Count stays in pieces; these two columns add the rate.
alter table public.ss_stock add column if not exists per_kg numeric check (per_kg is null or per_kg > 0);
alter table public.ss_stock add column if not exists piece_kg numeric check (piece_kg is null or piece_kg > 0);
comment on column public.ss_stock.per_kg is 'Sold by weight: selling rate per kg (copper, brass, aluminium vessels). The piece is weighed and billed at per_kg x weight.';
comment on column public.ss_stock.piece_kg is 'Sold by weight: usual weight of one piece in kg, used to show an approximate piece price.';
