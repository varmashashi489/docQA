create extension if not exists vector;

create table documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  path text not null,
  created_at timestamptz default now()
);

create table chunks (
  id bigint generated always as identity primary key,
  document_id uuid not null references documents on delete cascade,
  page int not null,
  content text not null,
  embedding vector(768)
);

alter table documents enable row level security;
alter table chunks enable row level security;

create policy "own documents" on documents for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own chunks" on chunks for all to authenticated
  using (exists (select 1 from documents d where d.id = document_id and d.user_id = auth.uid()))
  with check (exists (select 1 from documents d where d.id = document_id and d.user_id = auth.uid()));

insert into storage.buckets (id, name, public) values ('pdfs', 'pdfs', false);

create policy "own pdf files" on storage.objects for all to authenticated
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
