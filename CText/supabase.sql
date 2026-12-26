-- CloudClipboard 数据库初始化
-- 在 Supabase Dashboard -> SQL Editor 中整段执行。
-- 先把下面 board_id / access_key 替换成你自己生成的值，
-- 再把相同的值填入 js/config.js。
--
-- 生成随机 access_key 的一种方法：
-- 在浏览器开发者工具 Console 执行：
-- Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,'0')).join('')
--
-- 下面示例值仅用于演示，正式使用前必须替换！

create extension if not exists pgcrypto;

create table if not exists public.cc_boards (
  id uuid primary key,
  access_key text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.cc_records (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.cc_boards(id) on delete cascade,
  title text not null default '',
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists cc_records_board_created_idx
  on public.cc_records (board_id, created_at desc);

alter table public.cc_boards enable row level security;
alter table public.cc_records enable row level security;

-- 客户端不允许直接读写表，只能调用下面经过共享密钥检查的 RPC。
revoke all on public.cc_boards from anon, authenticated;
revoke all on public.cc_records from anon, authenticated;

-- 创建共享空间。把两个示例值替换成你自己的随机值。
insert into public.cc_boards (id, access_key)
values (
  'efdb9630-f2b1-44db-bdab-543977982d10',
  'bf753b94fc7804ab7d043e62b6ab72ece8f041dd4736f6077022018b9f2b46cc'
)
on conflict (id) do update
set access_key = excluded.access_key;

create or replace function public.cc_check_access(p_board_id uuid, p_access_key text)
returns boolean
language sql
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.cc_boards b
    where b.id = p_board_id and b.access_key = p_access_key
  );
$$;

create or replace function public.cc_list(p_board_id uuid, p_access_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare result jsonb;
begin
  if not public.cc_check_access(p_board_id, p_access_key) then
    raise exception 'Invalid shared space credentials';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'title', r.title,
        'content', r.content,
        'created_at', r.created_at
      ) order by r.created_at desc
    ), '[]'::jsonb
  )
  into result
  from public.cc_records r
  where r.board_id = p_board_id;

  return result;
end;
$$;

create or replace function public.cc_add(
  p_board_id uuid,
  p_access_key text,
  p_title text,
  p_content text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare new_record public.cc_records;
begin
  if not public.cc_check_access(p_board_id, p_access_key) then
    raise exception 'Invalid shared space credentials';
  end if;
  if p_content is null or length(trim(p_content)) = 0 then
    raise exception 'Text content cannot be empty';
  end if;
  if length(p_content) > 20000 then
    raise exception 'Text is too long (maximum 20000 characters)';
  end if;
  if length(coalesce(p_title, '')) > 100 then
    raise exception 'Title is too long (maximum 100 characters)';
  end if;

  insert into public.cc_records (board_id, title, content)
  values (p_board_id, coalesce(p_title, ''), p_content)
  returning * into new_record;

  return jsonb_build_object(
    'id', new_record.id,
    'title', new_record.title,
    'content', new_record.content,
    'created_at', new_record.created_at
  );
end;
$$;

create or replace function public.cc_delete(
  p_board_id uuid,
  p_access_key text,
  p_record_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.cc_check_access(p_board_id, p_access_key) then
    raise exception 'Invalid shared space credentials';
  end if;

  delete from public.cc_records
  where id = p_record_id and board_id = p_board_id;

  return found;
end;
$$;

create or replace function public.cc_clear(p_board_id uuid, p_access_key text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare deleted_count integer;
begin
  if not public.cc_check_access(p_board_id, p_access_key) then
    raise exception 'Invalid shared space credentials';
  end if;

  delete from public.cc_records where board_id = p_board_id;
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

-- 只允许匿名前端调用这四个业务 RPC。
revoke all on function public.cc_check_access(uuid, text) from public, anon, authenticated;
revoke all on function public.cc_list(uuid, text) from public, anon, authenticated;
revoke all on function public.cc_add(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.cc_delete(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.cc_clear(uuid, text) from public, anon, authenticated;

grant execute on function public.cc_list(uuid, text) to anon, authenticated;
grant execute on function public.cc_add(uuid, text, text, text) to anon, authenticated;
grant execute on function public.cc_delete(uuid, text, uuid) to anon, authenticated;
grant execute on function public.cc_clear(uuid, text) to anon, authenticated;
