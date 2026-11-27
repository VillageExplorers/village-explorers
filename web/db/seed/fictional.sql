-- FICTIONAL TEST DATA ONLY. Every person and child here is invented.
-- Run as the database owner (bypasses RLS), the way a migration or the
-- payment webhook would. Fixed ids keep tests readable.

-- People --------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@test.villageexplorers.invalid', now()),
  ('00000000-0000-4000-8000-0000000000a2', 'educator@test.villageexplorers.invalid', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'morgan.fernhollow@test.invalid', now()),
  ('00000000-0000-4000-8000-0000000000b2', 'riley.fernhollow@test.invalid', now()),
  ('00000000-0000-4000-8000-0000000000b3', 'sam.nanny@test.invalid', now()),
  ('00000000-0000-4000-8000-0000000000b4', 'ada.grandparent@test.invalid', now()),
  ('00000000-0000-4000-8000-0000000000b5', 'pat.sitter@test.invalid', now()),
  ('00000000-0000-4000-8000-0000000000b6', 'casey.newcaregiver@test.invalid', now()),
  ('00000000-0000-4000-8000-0000000000d1', 'dana.brookside@test.invalid', now()),
  ('00000000-0000-4000-8000-0000000000b7', 'jordan.fernhollow@test.invalid', now());

insert into profiles (id, display_name) values
  ('00000000-0000-4000-8000-0000000000a1', 'Test Admin'),
  ('00000000-0000-4000-8000-0000000000a2', 'Test Educator'),
  ('00000000-0000-4000-8000-0000000000b1', 'Morgan Fernhollow'),
  ('00000000-0000-4000-8000-0000000000b2', 'Riley Fernhollow'),
  ('00000000-0000-4000-8000-0000000000b3', 'Sam (nanny)'),
  ('00000000-0000-4000-8000-0000000000b4', 'Grandma Ada'),
  ('00000000-0000-4000-8000-0000000000b5', 'Pat (former sitter)'),
  ('00000000-0000-4000-8000-0000000000b6', 'Casey (new caregiver)'),
  ('00000000-0000-4000-8000-0000000000d1', 'Dana Brookside'),
  ('00000000-0000-4000-8000-0000000000b7', 'Jordan Fernhollow');

insert into staff_members (user_id, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin'),
  ('00000000-0000-4000-8000-0000000000a2', 'educator');

-- Membership catalogue: the proposed $9 / $29 / $99 tiers. NOT confirmed.
-- Names and entitlement numbers are test placeholders until Bianca and Alex decide.
insert into membership_plans (code, name, price_cents, confirmed, entitlements) values
  ('tier_9',  'Proposed tier ($9)',  900,  false, '{"max_children": 1, "max_caregivers": 2, "weekly_plans": true, "printables": false, "personal_adaptations": false}'),
  ('tier_29', 'Proposed tier ($29)', 2900, false, '{"max_children": 3, "max_caregivers": 5, "weekly_plans": true, "printables": true, "personal_adaptations": false}'),
  ('tier_99', 'Proposed tier ($99)', 9900, false, '{"max_children": 6, "max_caregivers": 12, "weekly_plans": true, "printables": true, "personal_adaptations": true}');

-- Fernhollow: two guardians in separate households, two children ----------
insert into families (id, name) values ('00000000-0000-4000-8000-0000000000f1', 'Fernhollow family');
insert into households (id, family_id, name) values
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000f1', 'Maple Lane'),
  ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000f1', 'Riverside flat');
insert into family_members (family_id, user_id, role, household_id) values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000b1', 'account_holder', '00000000-0000-4000-8000-0000000000e1'),
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000b2', 'co_guardian', '00000000-0000-4000-8000-0000000000e2'),
  -- Jordan: Riley's partner at the Riverside flat, parent of Bramble only (blended family).
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000b7', 'co_guardian', '00000000-0000-4000-8000-0000000000e2');
-- Staff work only with families they are assigned to. Neither is assigned to Brookside.
insert into staff_assignments (staff_id, family_id, reason, assigned_by) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f1', 'Seed: lead educator for Fernhollow', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000f1', 'Seed: weekly plans for Fernhollow', '00000000-0000-4000-8000-0000000000a1');
insert into family_memberships (family_id, plan_code, status, current_period_end) values
  ('00000000-0000-4000-8000-0000000000f1', 'tier_29', 'active', now() + interval '20 days');

insert into children (id, family_id, first_name, birth_month) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000f1', 'Juniper', '2022-03-01'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000f1', 'Wren', '2024-01-01'),
  ('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-0000000000f1', 'Bramble', '2020-06-01');

-- Guardianship is explicit per child. Morgan manages caregivers for Juniper and
-- Wren; Riley can see them but not manage caregivers; only Jordan guards Bramble.
insert into child_guardians (child_id, user_id, relationship, can_manage_caregivers) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b1', 'parent', true),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000b1', 'parent', true),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b2', 'parent', false),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000b2', 'parent', false),
  ('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-0000000000b7', 'parent', true);

-- Sam: nanny at Maple Lane, Juniper only, no support-needs detail; may message the team.
insert into child_caregivers (child_id, user_id, relationship, household_id, can_view_plan, can_log_observations, can_view_photos, can_upload_photos, can_message_team) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b3', 'nanny', '00000000-0000-4000-8000-0000000000e1', true, true, true, true, true);
-- Ada: grandparent at the Riverside flat, both children, photos only.
insert into child_caregivers (child_id, user_id, relationship, household_id, can_view_plan, can_view_photos) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b4', 'grandparent', '00000000-0000-4000-8000-0000000000e2', false, true),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000b4', 'grandparent', '00000000-0000-4000-8000-0000000000e2', false, true);
-- Pat: former sitter, access revoked.
insert into child_caregivers (child_id, user_id, relationship, status, revoked_at, can_view_plan, can_log_observations) values
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000b5', 'sitter', 'revoked', now() - interval '3 days', true, true);

insert into consent_records (family_id, child_id, type, granted, policy_version, recorded_by) values
  ('00000000-0000-4000-8000-0000000000f1', null, 'data_processing', true, 'draft-0.1', '00000000-0000-4000-8000-0000000000b1'),
  ('00000000-0000-4000-8000-0000000000f1', null, 'photo_storage', true, 'draft-0.1', '00000000-0000-4000-8000-0000000000b1'),
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 'photo_sharing_with_caregivers', true, 'draft-0.1', '00000000-0000-4000-8000-0000000000b1');

insert into learning_profiles (child_id, interests, goals, preferences) values
  ('00000000-0000-4000-8000-0000000000c1', '{tide pools,diggers,drawing maps}', '{retell a short story in order}', '{learns while moving,picture cues}'),
  ('00000000-0000-4000-8000-0000000000c2', '{water play,stacking}', '{}', '{}');
insert into child_support_needs (child_id, needs, communication, caregiver_guidance) values
  ('00000000-0000-4000-8000-0000000000c1', '{needs a quiet start,choice of two}', 'picture cards', 'Start with five quiet minutes and offer a choice of two.');

-- Brookside: a separate family that must never see Fernhollow ---------------
insert into families (id, name) values ('00000000-0000-4000-8000-0000000000f2', 'Brookside family');
insert into family_members (family_id, user_id, role) values
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000d1', 'account_holder');
insert into family_memberships (family_id, plan_code, status) values ('00000000-0000-4000-8000-0000000000f2', 'tier_9', 'trialing');
insert into children (id, family_id, first_name, birth_month) values
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000f2', 'Otis', '2021-09-01');
insert into child_guardians (child_id, user_id, relationship, can_manage_caregivers) values
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000d1', 'parent', true);

-- Library ------------------------------------------------------------------
insert into master_resources (id, kind, title, theme, age_min, age_max, minutes, status, body) values
  ('00000000-0000-4000-8000-000000000101', 'activity', 'Leaf Rubbing Treasure Map', 'Outdoor', 2, 6, 15, 'published',
   '{"goal": "Notice patterns in leaves", "materials": ["leaves", "crayons", "paper"], "ask": "Which leaf has the most lines?"}'),
  ('00000000-0000-4000-8000-000000000102', 'lesson', 'Ocean Week', 'Ocean', 2, 6, 20, 'draft',
   '{"goal": "Notice how ocean creatures move and where they live"}');
insert into resource_adaptations (id, master_id, label, status, changes) values
  ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', 'Ages 4-5', 'published', '{"steps": ["Find five leaves", "Draw a path", "Rub each stop", "Count the lines"]}'),
  ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000101', 'Ages 2-3', 'published', '{"steps": ["Collect three leaves", "Tape them down", "Rub", "Name the shapes"]}');

-- Weekly plans: Juniper's is published, Wren's is still a draft -------------
insert into weekly_plans (id, child_id, week_start, status, published_at) values
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-0000000000c1', '2026-11-30', 'published', now()),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-0000000000c2', '2026-11-30', 'draft', null);
insert into plan_items (id, plan_id, master_id, adaptation_id, position, personal_note) values
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', 1, 'Swap the printable for a floor map.'),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000202', 1, null);

insert into observations (child_id, author_id, plan_item_id, body) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-000000000401',
   'Sorted the leaves by size before we started. Lost interest in the printable after two minutes.');

insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, share_with_caregivers) values
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 'photo', '00000000-0000-4000-8000-0000000000f1/00000000-0000-4000-8000-0000000000c1/00000000-0000-4000-8000-000000000501.png', 'leaf-map.jpg', 'image/png', '00000000-0000-4000-8000-0000000000b3', true),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c2', 'photo', '00000000-0000-4000-8000-0000000000f1/00000000-0000-4000-8000-0000000000c2/00000000-0000-4000-8000-000000000502.png', 'water-tray.jpg', 'image/png', '00000000-0000-4000-8000-0000000000b1', true),
  ('00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-0000000000f1', null, 'consent_form', '00000000-0000-4000-8000-0000000000f1/family/00000000-0000-4000-8000-000000000503.pdf', 'consent.pdf', 'application/pdf', '00000000-0000-4000-8000-0000000000b1', false),
  ('00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 'photo', '00000000-0000-4000-8000-0000000000f1/00000000-0000-4000-8000-0000000000c1/00000000-0000-4000-8000-000000000504.png', 'bath-time.jpg', 'image/png', '00000000-0000-4000-8000-0000000000b1', false);

insert into message_threads (id, family_id, child_id, subject, created_by) values
  ('00000000-0000-4000-8000-000000000601', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 'Juniper and the floor map', '00000000-0000-4000-8000-0000000000b1');
insert into messages (thread_id, author_id, body) values
  ('00000000-0000-4000-8000-000000000601', '00000000-0000-4000-8000-0000000000b1', 'Could next week use something she can walk on?');

-- Messages -------------------------------------------------------------------
-- Juniper's circle thread (Morgan, Riley, Sam and the team see it) and a
-- private one Morgan started (guardians and the team only, not Sam or Ada).
insert into message_threads (id, family_id, child_id, subject, created_by, audience) values
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1',
   'Leaf map week', '00000000-0000-4000-8000-0000000000a1', 'circle'),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1',
   'Quiet starts at home', '00000000-0000-4000-8000-0000000000b1', 'private');
insert into messages (thread_id, author_id, body) values
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-0000000000a1', 'This week is all about leaves. A floor map works as well as the printable.'),
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-0000000000b3', 'Juniper wants to map the park next. We will try Thursday.'),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-0000000000b1', 'Could we talk about how the quiet start is going? Mornings are tricky.');

-- Forms ----------------------------------------------------------------------
insert into form_templates (id, title, description, scope, fields, requires_signature, status, created_by) values
  ('00000000-0000-4000-8000-000000000601', 'Emergency contacts and pickup',
   'Who we can reach if we can''t reach you, and who may collect your children from an outing.', 'family',
   '[{"key": "contact_name", "label": "Emergency contact name", "type": "text", "required": true},
     {"key": "contact_phone", "label": "Emergency contact phone", "type": "text", "required": true},
     {"key": "pickup", "label": "Adults who may collect the children", "type": "long_text", "required": false}]',
   true, 'published', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-000000000602', 'Allergies and care notes',
   'Anything the team should know to keep this child safe and comfortable.', 'child',
   '[{"key": "allergies", "label": "Allergies", "type": "long_text", "required": true},
     {"key": "medication", "label": "Does this child need medication during activities?", "type": "yes_no", "required": true},
     {"key": "reviewed_on", "label": "Date a doctor last reviewed this", "type": "date", "required": false}]',
   true, 'published', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-000000000603', 'Field trip permission (draft)',
   'Permission for an outdoor outing.', 'child',
   '[{"key": "ok", "label": "May this child join the outing?", "type": "yes_no", "required": true}]',
   true, 'draft', '00000000-0000-4000-8000-0000000000a1');
insert into form_requests (id, template_id, template_version, family_id, child_id, title, description, fields, requires_signature, requested_by, due_on)
select '00000000-0000-4000-8000-000000000701', t.id, t.version, '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1',
       t.title, t.description, t.fields, t.requires_signature, '00000000-0000-4000-8000-0000000000a1', '2026-12-11'
from form_templates t where t.id = '00000000-0000-4000-8000-000000000602';

-- Inquiries from the website (fictional) --------------------------------------
insert into inquiries (parent_name, email, children_summary, interests, message, how_heard, contact_consent) values
  ('Quinn', 'quinn.meadowbank@test.invalid', 'Ages: 3, 5', 'A few minutes most days', 'Looking for outdoor ideas we can do after nursery.', 'A friend', true),
  ('Avery', 'avery.stonebridge@test.invalid', 'Ages: 4', 'Mostly weekends', '', '', true);
