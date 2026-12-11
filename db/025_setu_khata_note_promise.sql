-- What the shopkeeper keeps in his head about a khata person: which Guru (a nickname or place: "bus stand", "teacher")
-- and the day they said they would pay. Both come from his voice; nothing is typed.
alter table public.ss_customers add column if not exists note text;
alter table public.ss_customers add column if not exists promise_on date;
