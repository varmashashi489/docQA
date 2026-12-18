create or replace function match_chunks(doc_id uuid, query_embedding vector(768), match_count int default 5)
returns table (page int, content text, similarity float)
language sql stable security invoker as $$
  select c.page, c.content, 1 - (c.embedding <=> query_embedding)
  from chunks c
  where c.document_id = doc_id
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
