-- Only the server can read submissions. Editorial approval is separate from opt-in.
create table public.curator_requests (
  id uuid primary key,
  created_at timestamptz not null default now(),
  name text not null check (length(name) between 2 and 80),
  email text not null check (length(email) <= 254),
  topic text not null check (length(topic) between 5 and 240),
  photo text check (length(photo) <= 180000),
  consent_at timestamptz,
  slot timestamptz,
  booking_state text not null default 'interest',
  check (consent_at is null or photo is not null)
);
create table public.curator_credits (
  request_id uuid references public.curator_requests(id) on delete cascade,
  story_slug text references public.stories(slug) on update cascade on delete cascade,
  approved boolean not null default false,
  primary key (request_id, story_slug)
);
alter table public.curator_requests enable row level security;
alter table public.curator_credits enable row level security;
revoke all on public.curator_requests, public.curator_credits from public, anon, authenticated;
grant select, insert, update, delete on public.curator_requests, public.curator_credits to service_role;

create view public.approved_curators with (security_invoker=true) as
  select r.name, r.topic, r.photo, s.slug, s.title
  from public.curator_requests r
  join public.curator_credits c on c.request_id = r.id
  join public.stories s on s.slug = c.story_slug
  where r.consent_at is not null and c.approved and s.published;
revoke all on public.approved_curators from public, anon, authenticated;
grant select on public.approved_curators to service_role;
