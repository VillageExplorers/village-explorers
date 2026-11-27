-- Village Explorers core schema.
--
-- The child is the centre: plans, observations, profiles, photos and most
-- documents attach to a child. Adults reach a child through one of two doors:
--   1. family_members  - guardians of the family account (account holder,
--                        co-guardian). They can see every child in the family.
--   2. child_caregivers - one row per adult per child, with its own permission
--                        flags. A nanny can see one child's plan but not the
--                        other child's, or not the support needs.
-- Households let caregivers belong to separate homes (two parents who live
-- apart, a grandparent's house) without changing what they can see.

-- ---------- People ----------
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);

create type staff_role as enum ('owner', 'admin', 'educator');

-- Village Explorers team. Separate from families so a staff account is never
-- accidentally a guardian, and vice versa.
create table staff_members (
  user_id uuid primary key references profiles (id) on delete cascade,
  role staff_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Families, households, children ----------
create table families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table households (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  name text not null
);

create type guardian_role as enum ('account_holder', 'co_guardian');

create table family_members (
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  role guardian_role not null,
  household_id uuid references households (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
-- Exactly one account holder per family (billing, caregiver management).
create unique index one_account_holder on family_members (family_id) where role = 'account_holder';

create table children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  first_name text not null,
  birth_month date, -- month precision only; never a full date of birth
  created_at timestamptz not null default now()
);

create type caregiver_status as enum ('active', 'revoked');

-- One adult's access to one child. Permissions are per child, never assumed.
create table child_caregivers (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references children (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  relationship text not null, -- 'nanny', 'grandparent', 'sitter' ...
  household_id uuid references households (id) on delete set null,
  status caregiver_status not null default 'active',
  can_view_plan boolean not null default true,
  can_log_observations boolean not null default false,
  can_view_photos boolean not null default false,
  can_upload_photos boolean not null default false,
  can_view_support_needs boolean not null default false,
  can_view_documents boolean not null default false,
  can_message_team boolean not null default false,
  invited_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (child_id, user_id)
);

-- ---------- Invitations ----------
create table invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  email text not null,
  kind text not null check (kind in ('co_guardian', 'caregiver')),
  relationship text,
  household_id uuid references households (id) on delete set null,
  permissions jsonb not null default '{}'::jsonb, -- proposed caregiver flags
  token_hash text not null unique, -- sha256 of the emailed token; the token itself is never stored
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references profiles (id),
  revoked_at timestamptz,
  created_by uuid not null references profiles (id),
  created_at timestamptz not null default now()
);

create table invitation_children (
  invitation_id uuid not null references invitations (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  primary key (invitation_id, child_id)
);

-- ---------- My Explorer ----------
create table learning_profiles (
  child_id uuid primary key references children (id) on delete cascade,
  interests text[] not null default '{}',
  goals text[] not null default '{}',
  preferences text[] not null default '{}',
  routines jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references profiles (id)
);

-- Kept apart from the learning profile so it can carry a stricter policy.
create table child_support_needs (
  child_id uuid primary key references children (id) on delete cascade,
  needs text[] not null default '{}',
  communication text,
  caregiver_guidance text, -- shareable summary for caregivers without full access
  updated_at timestamptz not null default now(),
  updated_by uuid references profiles (id)
);

-- ---------- Learning library ----------
create type resource_kind as enum ('lesson', 'activity', 'printable', 'recipe', 'video', 'caregiver_guide');
create type publish_status as enum ('draft', 'published', 'archived');

-- Master content: written once by staff, reused everywhere.
create table master_resources (
  id uuid primary key default gen_random_uuid(),
  kind resource_kind not null,
  title text not null,
  theme text,
  age_min int not null check (age_min between 0 and 12),
  age_max int not null check (age_max >= age_min),
  minutes int,
  body jsonb not null default '{}'::jsonb, -- goal, steps, materials, ask
  status publish_status not null default 'draft',
  duplicated_from uuid references master_resources (id),
  created_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Reusable versions of a master: by age band or participation style.
create table resource_adaptations (
  id uuid primary key default gen_random_uuid(),
  master_id uuid not null references master_resources (id) on delete cascade,
  label text not null, -- 'Ages 2-3', 'Siblings together', 'Alternative participation'
  changes jsonb not null default '{}'::jsonb, -- steps, materials, caregiver tip overrides
  status publish_status not null default 'draft',
  created_by uuid references profiles (id),
  created_at timestamptz not null default now()
);

-- ---------- Weekly plans ----------
create table weekly_plans (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references children (id) on delete cascade,
  week_start date not null,
  status publish_status not null default 'draft',
  published_at timestamptz,
  note text,
  created_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  unique (child_id, week_start)
);

create table plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references weekly_plans (id) on delete cascade,
  master_id uuid not null references master_resources (id),
  adaptation_id uuid references resource_adaptations (id),
  position int not null default 0,
  personal_note text -- child-specific tweak written by staff
);

-- ---------- Observations (the feedback loop) ----------
create table observations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references children (id) on delete cascade,
  author_id uuid not null references profiles (id),
  plan_item_id uuid references plan_items (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------- Documents and photos ----------
create type document_kind as enum ('photo', 'consent_form', 'learning_packet', 'family_document');

-- Metadata for files in private object storage. The file itself is only ever
-- served through a short-lived signed URL issued after this row's policy passes.
create table documents (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  child_id uuid references children (id) on delete cascade,
  kind document_kind not null,
  storage_path text not null unique,
  filename text not null,
  content_type text not null,
  uploaded_by uuid not null references profiles (id),
  -- Mockup: the uploader chooses "Bianca only" (false) or "Bianca and approved caregivers" (true).
  share_with_caregivers boolean not null default false,
  created_at timestamptz not null default now(),
  check (kind <> 'photo' or child_id is not null)
);

-- ---------- Messages ----------
create table message_threads (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  child_id uuid references children (id) on delete cascade,
  subject text not null,
  created_by uuid not null references profiles (id),
  created_at timestamptz not null default now()
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references message_threads (id) on delete cascade,
  author_id uuid not null references profiles (id),
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------- Memberships ----------
create table membership_plans (
  code text primary key,
  name text not null,
  price_cents int not null,
  interval text not null default 'month',
  confirmed boolean not null default false, -- false until Bianca and Alex approve
  entitlements jsonb not null -- max_children, max_caregivers, weekly_plans, printables, personal_adaptations
);

create type membership_status as enum ('trialing', 'active', 'past_due', 'canceled');

create table family_memberships (
  family_id uuid primary key references families (id) on delete cascade,
  plan_code text not null references membership_plans (code),
  status membership_status not null,
  current_period_end timestamptz,
  provider_customer_ref text, -- payment provider id; no card data is ever stored here
  updated_at timestamptz not null default now()
);

-- ---------- Consent ----------
create type consent_type as enum ('data_processing', 'photo_storage', 'photo_sharing_with_caregivers', 'communications');

-- Append-only: withdrawing consent inserts a new row with granted = false.
create table consent_records (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  child_id uuid references children (id) on delete cascade,
  type consent_type not null,
  granted boolean not null,
  policy_version text not null,
  recorded_by uuid not null references profiles (id),
  recorded_at timestamptz not null default now()
);

-- ---------- Audit history ----------
create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  family_id uuid,
  details jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

create index on children (family_id);
create index on child_caregivers (user_id) where status = 'active';
create index on weekly_plans (child_id, week_start);
create index on observations (child_id, created_at desc);
create index on documents (family_id, child_id);
create index on consent_records (family_id, child_id, type, recorded_at desc);
create index on audit_log (family_id, at desc);
