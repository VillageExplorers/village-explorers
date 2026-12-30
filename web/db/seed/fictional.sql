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
  ('00000000-0000-4000-8000-0000000000b7', 'jordan.fernhollow@test.invalid', now()),
  ('00000000-0000-4000-8000-0000000000a3', 'tech@test.villageexplorers.invalid', now()),
  -- Individual team accounts for the private preview. Real addresses never go in this file.
  ('00000000-0000-4000-8000-0000000000a4', 'bianca@test.villageexplorers.invalid', now()),
  ('00000000-0000-4000-8000-0000000000a5', 'alex@test.villageexplorers.invalid', now()),
  ('00000000-0000-4000-8000-0000000000a6', 'jet@test.villageexplorers.invalid', now());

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
  ('00000000-0000-4000-8000-0000000000b7', 'Jordan Fernhollow'),
  ('00000000-0000-4000-8000-0000000000a3', 'Test Technical Admin'),
  ('00000000-0000-4000-8000-0000000000a4', 'Bianca (preview)'),
  ('00000000-0000-4000-8000-0000000000a5', 'Alex (preview)'),
  ('00000000-0000-4000-8000-0000000000a6', 'Jet (preview)');

insert into staff_members (user_id, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin'),
  ('00000000-0000-4000-8000-0000000000a2', 'educator'),
  ('00000000-0000-4000-8000-0000000000a4', 'owner'),
  ('00000000-0000-4000-8000-0000000000a5', 'owner');
-- Technical administration only: infrastructure and support requests, no families assigned.
insert into staff_members (user_id, role, technical) values
  ('00000000-0000-4000-8000-0000000000a3', 'educator', true),
  ('00000000-0000-4000-8000-0000000000a6', 'educator', true);

-- Membership catalogue: the proposed $9 / $29 / $99 tiers. NOT confirmed.
-- Names and entitlement numbers are test placeholders until Bianca and Alex decide.
insert into membership_plans (code, name, price_cents, confirmed, entitlements) values
  ('tier_9',  'Proposed tier ($9)',  900,  false, '{"max_children": 1, "max_caregivers": 2, "weekly_plans": true, "printables": false, "personal_adaptations": false, "family_resources": false}'),
  ('tier_29', 'Proposed tier ($29)', 2900, false, '{"max_children": 3, "max_caregivers": 5, "weekly_plans": true, "printables": true, "personal_adaptations": false, "family_resources": true}'),
  ('tier_99', 'Proposed tier ($99)', 9900, false, '{"max_children": 6, "max_caregivers": 12, "weekly_plans": true, "printables": true, "personal_adaptations": true, "family_resources": true}');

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

-- Family resources: SAMPLE content ---------------------------------------------
-- Written to exercise the software, NOT reviewed or approved by Bianca and Alex.
-- sample = true makes the portal label every one of these "Sample". Bianca and
-- Alex replace or approve them from Admin > Family resources.
insert into master_resources (id, kind, collection, sample, title, theme, age_min, age_max, minutes, status, published_at, position, summary, tags, body) values
  ('00000000-0000-4000-8000-000000000801', 'activity', 'around_the_table', true, 'Wish we''d seen it', 'Everyday', 1, 8, 5, 'published', now(), 1, '',
   '{everyday}', '{"card": "topic", "prompt": "What''s one thing from today you wish we''d been there to see?", "toddler": "Point to something from your day, or act it out."}'),
  ('00000000-0000-4000-8000-000000000802', 'activity', 'around_the_table', true, 'Rainy day remix', 'Weather', 1, 8, 5, 'published', now(), 2, '',
   '{weather}', '{"card": "topic", "prompt": "If it rained something other than water, what should it rain?", "toddler": "Make a rain sound with your fingers on the table."}'),
  ('00000000-0000-4000-8000-000000000803', 'activity', 'around_the_table', true, 'Best bite', 'Food', 1, 8, 5, 'published', now(), 3, '',
   '{food}', '{"card": "topic", "prompt": "Which bite on your plate would you save for last, and why?", "toddler": "Hold up the food you like best."}'),
  ('00000000-0000-4000-8000-000000000804', 'activity', 'around_the_table', true, 'Family story', 'Family', 2, 8, 5, 'published', now(), 4, '',
   '{family stories}', '{"card": "topic", "prompt": "Grown-ups: tell one true thing you liked to do when you were little.", "toddler": "Show how big you were when you were a baby."}'),
  ('00000000-0000-4000-8000-000000000805', 'activity', 'around_the_table', true, 'Silly swap', 'Silly', 2, 8, 5, 'published', now(), 5, '',
   '{silly}', '{"card": "topic", "prompt": "If a toy could talk at dinner, what would it ask for?", "toddler": "Make the toy''s sound."}'),
  ('00000000-0000-4000-8000-000000000811', 'activity', 'around_the_table', true, 'I spy at the table', 'Everyday', 1, 8, 5, 'published', now(), 11, '',
   '{game}', '{"card": "game", "prompt": "I spy something on the table that is... (a colour or a shape).", "steps": ["One person picks something they can see", "They say its colour or shape", "Everyone guesses in turn"], "toddler": "Point to anything that colour."}'),
  ('00000000-0000-4000-8000-000000000812', 'activity', 'around_the_table', true, 'Pass the sound', 'Silly', 1, 8, 5, 'published', now(), 12, '',
   '{game}', '{"card": "game", "prompt": "Make a sound and pass it around the table.", "steps": ["Someone makes a sound", "The next person copies it and adds a new one", "See how long the chain gets"], "toddler": "Copy the first sound only."}'),
  ('00000000-0000-4000-8000-000000000813', 'activity', 'around_the_table', true, 'Two truths and a carrot', 'Food', 3, 8, 5, 'published', now(), 13, '',
   '{game,food}', '{"card": "game", "prompt": "Say two true things about your day and one silly thing. Can everyone find the silly one?", "steps": ["Take turns", "The silly one has to be about food"], "toddler": "Nod or shake your head: is it true?"}'),
  ('00000000-0000-4000-8000-000000000821', 'activity', 'on_the_go', true, 'Waiting room colour hunt', 'Waiting', 2, 6, 5, 'published', now(), 1,
   'Sample idea for a waiting room or a queue.', '{waiting}', '{"setting": "waiting", "steps": ["Pick a colour together", "Find three things that colour without leaving your seats", "Swap: the child picks the next colour"], "toddler": "Point to one thing the colour you name."}'),
  ('00000000-0000-4000-8000-000000000822', 'activity', 'on_the_go', true, 'Car window counting', 'Rides', 2, 6, 10, 'published', now(), 2,
   'Sample idea for a ride.', '{ride}', '{"setting": "ride", "steps": ["Choose something to count: red cars, trees, dogs", "Count out loud together", "Stop at five and pick something new"], "toddler": "Clap each time you see one."}'),
  ('00000000-0000-4000-8000-000000000823', 'activity', 'on_the_go', true, 'Shop shape spotting', 'Outings', 3, 6, 10, 'published', now(), 3,
   'Sample idea for an errand.', '{outing}', '{"setting": "outing", "steps": ["Look for circles on the way in", "Squares in the aisles", "Triangles on the way out"]}'),
  ('00000000-0000-4000-8000-000000000831', 'printable', 'coloring', true, 'Leaf and sun', 'Outdoor', 2, 6, null, 'published', now(), 1,
   'Sample coloring sheet (placeholder drawing).', '{outdoor,leaves}', '{}'),
  ('00000000-0000-4000-8000-000000000832', 'printable', 'coloring', true, 'Three hills', 'Outdoor', 2, 6, null, 'published', now(), 2,
   'Sample coloring sheet (placeholder drawing).', '{outdoor}', '{}'),
  ('00000000-0000-4000-8000-000000000841', 'caregiver_guide', 'picky_eater', true, 'Serve it in parts', 'Mealtimes', 1, 8, null, 'published', now(), 1,
   'Sample tips based on the mockup''s examples.', '{tip}', '{"tips": ["Serve dishes in separate parts so each food can be tried on its own.", "Offer one familiar side next to something new.", "Invite children to wash or stir ingredients if they want to."]}'),
  ('00000000-0000-4000-8000-000000000842', 'recipe', 'picky_eater', true, 'Make-your-own yogurt bowl', 'Mealtimes', 1, 8, 10, 'published', now(), 2,
   'Sample recipe card based on the mockup''s example.', '{recipe,breakfast}', '{"prep_minutes": 10, "serves": "4", "ingredients": ["2 cups plain yogurt", "1 cup chopped soft fruit", "1/2 cup oat clusters or granola"], "steps": ["Put each ingredient in its own bowl", "Let everyone build their own bowl", "Talk about the colours and textures"], "vary": "Serve the fruit whole, chopped or mashed; keep crunchy toppings separate.", "season": "Any season"}'),
  ('00000000-0000-4000-8000-000000000851', 'activity', 'adapted', true, 'Colour hunt with picture choices', 'Colours', 2, 8, 10, 'published', now(), 1,
   'Sample adapted activity based on the mockup''s example.', '{visual routine,communication}', '{"goal": "Choose and find a colour in a way that works for the child", "materials": ["two picture cards of coloured objects"], "steps": ["Show two picture choices", "Let the child point, gesture or use their usual communication tool to choose", "Find something that colour together"], "support": "communication"}'),
  ('00000000-0000-4000-8000-000000000852', 'activity', 'adapted', true, 'Quiet-start sensory tray', 'Sensory', 2, 6, 10, 'published', now(), 2,
   'Sample sensory alternative.', '{sensory}', '{"goal": "A calm way into an activity", "materials": ["a tray", "dry pasta", "two cups"], "steps": ["Start with hands in the tray for a minute", "Pour from cup to cup", "Move on when the child is ready"], "support": "sensory"}'),
  ('00000000-0000-4000-8000-000000000861', 'video', 'training', true, 'Leading a leaf rubbing', 'Activity guides', 2, 6, 4, 'published', now(), 1,
   'Sample guide: what to gather, how to set up and one way to adapt it.', '{activity guide}', '{"category": "activity_guides", "video_url": "", "transcript": "Sample transcript. Gather leaves, crayons and paper. Lay the leaf under the paper and rub gently with the side of the crayon. For a shorter version, do one leaf together.", "captions": "WEBVTT\n\n00:00.000 --> 00:04.000\nGather leaves, crayons and paper."}'),
  ('00000000-0000-4000-8000-000000000862', 'video', 'training', true, 'Pausing for a response', 'Understanding child language', 1, 6, 3, 'published', now(), 2,
   'Sample guide to waiting for a child to communicate, then adding a word.', '{language}', '{"category": "child_language", "video_url": "", "transcript": "Sample transcript. Pause and count to five in your head. When the child communicates with a sound, gesture or word, add one word to it."}'),
  ('00000000-0000-4000-8000-000000000863', 'video', 'training', true, 'Redirecting a toddler', 'Positive discipline', 1, 3, 3, 'published', now(), 3,
   'Sample everyday example for toddlers.', '{discipline,toddlers}', '{"category": "positive_discipline", "age_band": "toddlers", "video_url": "", "transcript": "Sample transcript. Name what you see, offer something they can do instead, and stay close."}'),
  ('00000000-0000-4000-8000-000000000864', 'video', 'training', true, 'Counting steps on the stairs', 'Everyday learning', 2, 6, 2, 'published', now(), 4,
   'Sample: early maths in a routine.', '{maths,routines}', '{"category": "everyday_learning", "video_url": "", "transcript": "Sample transcript. Count each step out loud together, then count back down."}');

-- Coloring sheet files (placeholder drawings written by the seed scripts).
insert into library_files (id, master_id, storage_path, filename, content_type, uploaded_by) values
  ('00000000-0000-4000-8000-000000000871', '00000000-0000-4000-8000-000000000831', 'library/00000000-0000-4000-8000-000000000831/00000000-0000-4000-8000-000000000871.png', 'leaf-and-sun.png', 'image/png', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-000000000872', '00000000-0000-4000-8000-000000000832', 'library/00000000-0000-4000-8000-000000000832/00000000-0000-4000-8000-000000000872.png', 'three-hills.png', 'image/png', '00000000-0000-4000-8000-0000000000a1');

-- The leaf activity: Try It Another Way, and links to related resources.
update master_resources set
  body = body || '{"another_way": {"shorter": "Do one leaf together and stop there.", "swaps": "No crayons? Use the side of a pencil, or press the leaf into play dough.", "siblings": "An older child finds the leaves; a younger one does the rubbing."}}'::jsonb,
  related = '{00000000-0000-4000-8000-000000000831,00000000-0000-4000-8000-000000000861,00000000-0000-4000-8000-000000000851}'
where id = '00000000-0000-4000-8000-000000000101';
update weekly_plans set featured_card = '00000000-0000-4000-8000-000000000802',
  weekend_note = 'Sample note: next week is about water. Gather a tray, two cups and a towel.'
where id = '00000000-0000-4000-8000-000000000301';

-- Everything above that a family would read (library activities and form
-- templates) was written for testing: mark it sample so Content review lists
-- it for Bianca and Alex, and production refuses it.
update master_resources set sample = true where id in ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102');
update form_templates set sample = true;
