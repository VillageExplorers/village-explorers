-- FICTIONAL SAMPLE ACTIVITY ONLY. Every person, child and note is invented.
--
-- Loaded after fictional.sql on a developer's computer only, so each admin
-- department has a believable month of work to look at. The database tests
-- never load it. Dates are relative to the day it runs, so "this week" is
-- always this week.
begin;

-- Short, readable ids: pg_temp.u('1f1') -> 00000000-0000-4000-8000-0000000001f1
-- This file uses 1000 and above; fictional.sql stays below that.
create function pg_temp.u(s text) returns uuid language sql immutable as
  $$ select ('00000000-0000-4000-8000-' || lpad(s, 12, '0'))::uuid $$;
create function pg_temp.monday(n int) returns date language sql stable as
  $$ select date_trunc('week', current_date)::date + 7 * n $$;

-- People ----------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at)
select pg_temp.u(x.id), x.email, now() from (values
  ('1001', 'marlow.thistledown@test.invalid'), ('1002', 'bea.thistledown@test.invalid'),
  ('1003', 'imani.larkspur@test.invalid'), ('1004', 'noor.winterbourne@test.invalid'),
  ('1005', 'ellis.saltmarsh@test.invalid'), ('1006', 'priya.cedarwick@test.invalid'),
  ('1007', 'joss.sitter@test.invalid')) x(id, email);
insert into profiles (id, display_name)
select pg_temp.u(x.id), x.name from (values
  ('1001', 'Marlow Thistledown'), ('1002', 'Grandma Bea'), ('1003', 'Imani Larkspur'), ('1004', 'Noor Winterbourne'),
  ('1005', 'Ellis Saltmarsh'), ('1006', 'Priya Cedarwick'), ('1007', 'Joss (sitter)')) x(id, name);

-- Families: one in each membership state ----------------------------------------
insert into families (id, name, created_at)
select pg_temp.u(x.id), x.name, now() - x.age from (values
  ('1101', 'Thistledown family', interval '74 days'), ('1102', 'Larkspur family', interval '52 days'),
  ('1103', 'Winterbourne family', interval '96 days'), ('1104', 'Saltmarsh family', interval '61 days'),
  ('1105', 'Cedarwick family', interval '6 days')) x(id, name, age);
insert into family_members (family_id, user_id, role)
select pg_temp.u(x.f), pg_temp.u(x.p), 'account_holder' from (values
  ('1101', '1001'), ('1102', '1003'), ('1103', '1004'), ('1104', '1005'), ('1105', '1006')) x(f, p);
insert into family_memberships (family_id, plan_code, status, current_period_end)
select pg_temp.u(x.f), x.plan, x.st::membership_status, now() + x.ends from (values
  ('1101', 'tier_99', 'active', interval '12 days'), ('1102', 'tier_29', 'active', interval '23 days'),
  ('1103', 'tier_29', 'active', interval '9 days'), ('1104', 'tier_9', 'active', interval '2 days'),
  ('1105', 'tier_99', 'trialing', interval '8 days')) x(f, plan, st, ends);

-- The team works with every sample family: all owners and admins, and the test educator with two.
insert into staff_assignments (staff_id, family_id, reason, assigned_by)
select s.user_id, f.id, 'Seed: sample family', s.user_id
from staff_members s, families f
where s.active and s.role in ('owner', 'admin') and f.id in (select pg_temp.u(x) from unnest(array['1101','1102','1103','1104','1105']) x);
-- The founder tour opens Fernhollow, so owners need it too.
insert into staff_assignments (staff_id, family_id, reason, assigned_by)
select s.user_id, pg_temp.u('f1'), 'Seed: founder tour', s.user_id from staff_members s where s.active and s.role = 'owner';
insert into staff_assignments (staff_id, family_id, reason, assigned_by)
select pg_temp.u('a2'), pg_temp.u(x), 'Seed: sample family', pg_temp.u('a1') from unnest(array['1101','1102']) x;

-- Children, from babies to five ---------------------------------------------------
insert into children (id, family_id, first_name, birth_month)
select pg_temp.u(x.id), pg_temp.u(x.f), x.name, (date_trunc('month', now()) - x.age)::date from (values
  ('1201', '1101', 'Hazel', interval '53 months'), ('1202', '1101', 'Finch', interval '14 months'),
  ('1203', '1102', 'Pip', interval '40 months'), ('1204', '1103', 'Clover', interval '58 months'),
  ('1205', '1104', 'Moss', interval '29 months'), ('1206', '1105', 'Juno', interval '36 months')) x(id, f, name, age);
insert into child_guardians (child_id, user_id, relationship, can_manage_caregivers)
select pg_temp.u(x.c), pg_temp.u(x.p), 'parent', true from (values
  ('1201', '1001'), ('1202', '1001'), ('1203', '1003'), ('1204', '1004'), ('1205', '1005'), ('1206', '1006')) x(c, p);
insert into child_caregivers (child_id, user_id, relationship, can_view_plan, can_log_observations, can_view_photos, can_message_team) values
  (pg_temp.u('1201'), pg_temp.u('1002'), 'grandparent', true, true, true, true),
  (pg_temp.u('1202'), pg_temp.u('1002'), 'grandparent', true, true, true, false),
  (pg_temp.u('1203'), pg_temp.u('1007'), 'sitter', true, true, false, false);
insert into learning_profiles (child_id, interests, goals, preferences)
select pg_temp.u(x.c), x.i::text[], x.g::text[], x.p::text[] from (values
  ('1201', '{snails,building dens,maps}', '{telling a story in order}', '{short sessions,working outdoors}'),
  ('1202', '{water,pots and pans}', '{first words}', '{lots of repetition}'),
  ('1203', '{trains,songs}', '{counting to ten}', '{moving around}'),
  ('1204', '{painting,beetles}', '{writing own name}', '{choosing between two things}'),
  ('1205', '{mud,trucks}', '{taking turns}', '{a quiet start}'),
  ('1206', '{shadows,dancing}', '{naming colours}', '{music in the background}')) x(c, i, g, p);

-- Learning library ------------------------------------------------------------------
insert into master_resources (id, kind, title, theme, age_min, age_max, minutes, status, published_at, sample, body)
select pg_temp.u(x.id), 'activity', x.title, x.theme, x.lo, x.hi, x.mins, x.st::publish_status, case when x.st = 'published' then now() - interval '30 days' end, true, x.body::jsonb
from (values
  ('1301', 'Puddle Detectives', 'Weather', 2, 5, 15, 'published', '{"goal": "Notice how water moves", "materials": ["a stick", "a cup", "boots"], "steps": ["Find a puddle", "Guess how deep it is", "Test it with the stick", "Look again tomorrow"], "ask": "Where do you think the water goes?"}'),
  ('1302', 'Sock Match Market', 'Everyday maths', 2, 5, 10, 'published', '{"goal": "Match and sort", "materials": ["six pairs of socks", "a basket"], "steps": ["Tip out the socks", "Find two the same", "Sort by size or colour"], "ask": "How did you know they belong together?"}'),
  ('1303', 'Shadow Shapes', 'Light', 3, 5, 15, 'published', '{"goal": "Explore light and shape", "materials": ["a torch", "a white wall", "small toys"], "steps": ["Make the room dim", "Shine the torch behind a toy", "Move it closer and further"], "ask": "What made the shadow grow?"}'),
  ('1304', 'Kitchen Band', 'Music', 1, 4, 10, 'published', '{"goal": "Copy and make a rhythm", "materials": ["two pans", "wooden spoons"], "steps": ["Tap a slow beat", "Let the child copy", "Swap leaders"], "ask": "Can we play it very quietly?"}'),
  ('1305', 'Cushion Trail', 'Movement', 1, 5, 15, 'published', '{"goal": "Balance and follow a path", "materials": ["cushions", "a favourite toy"], "steps": ["Lay out a trail", "Cross without touching the floor", "Rescue the toy at the end"], "ask": "Which cushion was the wobbliest?"}'),
  ('1306', 'Cloud Stories', 'Outdoor', 3, 5, 10, 'draft', '{"goal": "Tell a short story", "materials": ["a blanket"], "steps": ["Lie back and look up", "Choose a cloud", "Say what happens to it next"], "ask": "Where is your cloud going?"}'))
  x(id, title, theme, lo, hi, mins, st, body);

-- Weekly plans: last week, this week and next. Clover's next week is a draft; Moss and Juno have none. --
insert into weekly_plans (id, child_id, week_start, status, published_at, created_by)
select pg_temp.u(x.id), pg_temp.u(x.c), pg_temp.monday(x.w), x.st::publish_status,
       case when x.st = 'published' then pg_temp.monday(x.w) - interval '3 days' end, pg_temp.u('a1')
from (values
  ('1401', '1201', -1, 'published'), ('1402', '1201', 0, 'published'), ('1403', '1201', 1, 'published'),
  ('1404', '1202', -1, 'published'), ('1405', '1202', 0, 'published'), ('1406', '1202', 1, 'draft'),
  ('1407', '1203', -1, 'published'), ('1408', '1203', 0, 'published'), ('1409', '1203', 1, 'published'),
  ('140a', '1204', -1, 'published'), ('140b', '1204', 0, 'published'), ('140c', '1204', 1, 'draft'),
  ('140d', '1205', 0, 'published'), ('140e', '1206', 0, 'draft'),
  ('140f', 'c1', 0, 'published'), ('1410', 'c1', 1, 'draft'), ('1411', 'c2', 0, 'published')) x(id, c, w, st);
-- Three activities a week, on Monday, Wednesday and Friday.
insert into plan_items (id, plan_id, master_id, position, scheduled_on)
select pg_temp.u(to_hex(5376 + (row_number() over (order by p.id, d.n))::int)), p.id,
       pg_temp.u('130' || (1 + (('x' || right(p.id::text, 2))::bit(8)::int + d.n) % 5)), d.n, p.week_start + (d.n - 1) * 2
from weekly_plans p cross join generate_series(1, 3) d(n)
where p.id between pg_temp.u('1401') and pg_temp.u('1411');

-- What families did and noticed --------------------------------------------------------
insert into observations (id, child_id, author_id, plan_item_id, body, interests, discoveries, created_at, reviewed_at, reviewed_by, staff_note)
select pg_temp.u(x.id), pg_temp.u(x.c), pg_temp.u(x.p), (select i.id from plan_items i where i.plan_id = pg_temp.u(x.plan) and i.position = 1),
       x.body, x.tags::text[], x.found, now() - x.ago, case when x.note is not null then now() - x.ago + interval '1 day' end,
       case when x.note is not null then pg_temp.u('a1') end, x.note
from (values
  ('1501', '1201', '1002', '1402', 'She drew a map to the puddle first, then insisted we follow it exactly.', '{maps,puddles}', 'Used "first" and "after that" without help.', interval '5 hours', null),
  ('1502', '1203', '1007', '1408', 'Counted seven socks out loud, then sang the rest to the tune of a train song.', '{counting,songs}', null, interval '20 hours', null),
  ('1503', '1204', '1004', '140b', 'Wanted to stop after two minutes. We tried again after lunch and it went much better.', '{}', null, interval '1 day 4 hours', null),
  ('1504', '1202', '1001', '1404', 'Banged both pans at once and laughed every single time.', '{music}', 'Waited for a turn, twice!', interval '7 days', 'What a lovely moment. Next week keeps the music and adds water.'),
  ('1505', '1201', '1001', '1401', 'Built a den at the end of the trail and told the snail to wait outside.', '{dens}', null, interval '8 days', 'We have added more building for her next week.')) x(id, c, p, plan, body, tags, found, ago, note);
insert into activity_completions (plan_item_id, child_id, completed_by, participation, observation_id, completed_at)
select o.plan_item_id, o.child_id, o.author_id, case when o.id = pg_temp.u('1503') then 'joined_some' else 'dove_in' end, o.id, o.created_at
from observations o where o.id between pg_temp.u('1501') and pg_temp.u('1505');
insert into weekly_checkins (child_id, week_start, author_id, mood, highlights, tricky, next_week, created_at, reviewed_at, reviewed_by, staff_note) values
  (pg_temp.u('1203'), pg_temp.monday(-1), pg_temp.u('1003'), 'sunny', 'Pip asked for the sock game at bedtime.', 'Getting started after nursery.', 'Something with trains, please!', now() - interval '3 days', null, null, null),
  (pg_temp.u('1204'), pg_temp.monday(-1), pg_temp.u('1004'), 'mixed', 'Beetle hunting was the best part.', 'Sitting activities were hard this week.', 'More time outside.', now() - interval '4 days', null, null, null),
  (pg_temp.u('1201'), pg_temp.monday(-1), pg_temp.u('1001'), 'sunny', 'She told the whole den story to Grandma Bea.', null, 'More maps.', now() - interval '6 days', now() - interval '5 days', pg_temp.u('a1'), 'Maps it is.');

-- Conversations ---------------------------------------------------------------------------
insert into message_threads (id, family_id, child_id, subject, created_by, audience, created_at)
select pg_temp.u(x.id), pg_temp.u(x.f), pg_temp.u(x.c), x.subj, pg_temp.u(x.p), x.aud, now() - x.ago from (values
  ('1601', '1101', '1201', 'Maps for the weekend', '1001', 'circle', interval '2 days'),
  ('1602', '1102', '1203', 'A train theme for Pip?', '1003', 'circle', interval '6 hours'),
  ('1603', '1103', '1204', 'Pausing our membership', '1004', 'private', interval '3 days'),
  ('1604', '1105', '1206', 'Welcome to Village Explorers', 'a1', 'private', interval '5 days')) x(id, f, c, subj, p, aud, ago);
insert into messages (thread_id, author_id, body, created_at)
select pg_temp.u(x.t), pg_temp.u(x.p), x.body, now() - x.ago from (values
  ('1601', '1001', 'Hazel wants to map the whole garden. Is there a way to stretch the activity over two days?', interval '2 days'),
  ('1601', 'a1', 'Yes! Draw the path on day one, and hide something to find on day two.', interval '1 day 20 hours'),
  ('1601', '1002', 'We did it with the washing line as the river. She was so proud.', interval '3 hours'),
  ('1602', '1003', 'Pip is all about trains at the moment. Could next week lean that way?', interval '6 hours'),
  ('1603', '1004', 'We are moving house next month, so we have stopped the renewal for now. Will our records still be here if we come back?', interval '3 days'),
  ('1603', 'a1', 'They will. Nothing is deleted when a membership ends, and you can start again any time.', interval '2 days 22 hours'),
  ('1604', 'a1', 'Welcome, Priya! Tell us a little about how Juno likes to play and we will plan the first week together.', interval '5 days'),
  ('1604', '1006', 'Thank you! Juno dances to everything and is fascinated by shadows.', interval '4 days')) x(t, p, body, ago) order by x.ago desc;

-- Forms at every step, and a few documents ---------------------------------------------------
insert into form_requests (id, template_id, template_version, family_id, child_id, title, description, fields, requires_signature, requested_by, requested_at, due_on, status, review_note, reviewed_by, reviewed_at)
select pg_temp.u(x.id), t.id, t.version, pg_temp.u(x.f), case when t.scope = 'child' then pg_temp.u(x.c) end, t.title, t.description, t.fields, t.requires_signature,
       pg_temp.u('a1'), now() - x.ago, current_date + x.due, x.st, x.note, case when x.st in ('accepted', 'returned') then pg_temp.u('a1') end,
       case when x.st in ('accepted', 'returned') then now() - x.ago + interval '4 days' end
from (values
  ('1701', '601', '1101', '1201', 'accepted', interval '40 days', -26, null),
  ('1702', '602', '1101', '1202', 'submitted', interval '9 days', 5, null),
  ('1703', '601', '1102', '1203', 'submitted', interval '7 days', 7, null),
  ('1704', '602', '1103', '1204', 'returned', interval '12 days', 3, 'Could you add when a doctor last reviewed this?'),
  ('1705', '601', '1104', '1205', 'open', interval '19 days', -5, null),
  ('1706', '602', '1105', '1206', 'open', interval '4 days', 10, null)) x(id, t, f, c, st, ago, due, note)
join form_templates t on t.id = pg_temp.u(x.t);
insert into form_responses (request_id, family_id, answers, signed_name, submitted_by, submitted_at)
select pg_temp.u(x.r), pg_temp.u(x.f), x.a::jsonb, x.name, pg_temp.u(x.p), now() - x.ago from (values
  ('1701', '1101', '{"contact_name": "Grandma Bea (fictional)", "contact_phone": "555 0101", "pickup": "Grandma Bea"}', 'Marlow Thistledown', '1001', interval '38 days'),
  ('1702', '1101', '{"allergies": "None known (fictional)", "medication": "no"}', 'Marlow Thistledown', '1001', interval '1 day'),
  ('1703', '1102', '{"contact_name": "Dev Larkspur (fictional)", "contact_phone": "555 0102"}', 'Imani Larkspur', '1003', interval '10 hours'),
  ('1704', '1103', '{"allergies": "Strawberries (fictional)", "medication": "no"}', 'Noor Winterbourne', '1004', interval '9 days')) x(r, f, a, name, p, ago);
insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, share_with_caregivers, created_at)
select pg_temp.u(x.id), pg_temp.u(x.f), pg_temp.u(x.c), x.k::document_kind,
       pg_temp.u(x.f) || '/' || coalesce(pg_temp.u(x.c)::text, 'family') || '/' || pg_temp.u(x.id) || '.pdf', x.name, 'application/pdf', pg_temp.u(x.p), x.share, now() - x.ago
from (values
  ('1801', '1101', '1201', 'learning_packet', 'hazel-map-making-packet.pdf', 'a1', true, interval '6 days'),
  ('1802', '1101', null, 'consent_form', 'thistledown-consent.pdf', '1001', false, interval '70 days'),
  ('1803', '1102', '1203', 'learning_packet', 'pip-songs-and-counting.pdf', 'a1', true, interval '13 days'),
  ('1804', '1103', null, 'family_document', 'winterbourne-routine-notes.pdf', '1004', false, interval '33 days'),
  ('1805', '1105', null, 'consent_form', 'cedarwick-consent.pdf', '1006', false, interval '5 days')) x(id, f, c, k, name, p, share, ago);

-- Inquiries from first hello to enrolled --------------------------------------------------------
insert into inquiries (parent_name, email, children_summary, interests, message, how_heard, contact_consent, status, notes, family_id, created_at, approved_by, approved_at, enrolled_at)
select x.name, x.email, x.kids, x.ints, x.msg, x.heard, true, x.st, x.notes, pg_temp.u(x.f), now() - x.ago,
       case when x.st in ('approved', 'invited', 'enrolled') then pg_temp.u('a1') end, case when x.st in ('approved', 'invited', 'enrolled') then now() - x.ago + interval '3 days' end,
       case when x.st = 'enrolled' then now() - x.ago + interval '8 days' end
from (values
  ('Rosalind', 'rosalind.fernley@test.invalid', 'Ages: 2', 'A few minutes most days', 'We share care with my mother and want everyone doing the same things.', 'Instagram', 'new', '', null, interval '4 hours'),
  ('Kit', 'kit.amberley@test.invalid', 'Ages: 4, 1', 'Mostly weekends', 'Two very different ages. Can one activity work for both?', 'A friend', 'contacted', 'Left a voicemail. Try again on Thursday.', null, interval '4 days'),
  ('Odette', 'odette.marsh@test.invalid', 'Ages: 3', 'A few minutes most days', '', 'Library notice board', 'contacted', 'Call booked for next week.', null, interval '6 days'),
  ('Bram', 'bram.holloway@test.invalid', 'Ages: 5', 'Longer sessions', 'He starts school next year and we would like some gentle preparation.', 'A friend', 'approved', 'Good fit. Set up the account.', null, interval '8 days'),
  ('Priya', 'priya.cedarwick@test.invalid', 'Ages: 3', 'A few minutes most days', 'Juno never stops dancing.', 'Instagram', 'enrolled', '', '1105', interval '14 days'),
  ('Imani', 'imani.larkspur@test.invalid', 'Ages: 3', 'A few minutes most days', '', 'A friend', 'enrolled', '', '1102', interval '60 days'),
  ('Lowen', 'lowen.pike@test.invalid', 'Ages: 7', '', 'Do you have anything for older children?', '', 'closed', 'Outside our age range. Replied kindly.', null, interval '21 days')) x(name, email, kids, ints, msg, heard, st, notes, f, ago);

-- Memberships: test billing only. No money, no card, no live provider. ----------------------------
insert into billing_events (family_id, kind, plan_code, amount_cents, description, test_mode, occurred_at)
select pg_temp.u(x.f), x.k, x.plan, x.c, 'Sample test event', true, now() - x.ago from (values
  ('1101', 'payment_succeeded', 'tier_99', 9900, interval '18 days'), ('1102', 'payment_succeeded', 'tier_29', 2900, interval '7 days'),
  ('1103', 'payment_succeeded', 'tier_29', 2900, interval '21 days'), ('1103', 'cancellation_requested', 'tier_29', null, interval '3 days'),
  ('1104', 'payment_failed', 'tier_9', 900, interval '2 days'), ('f1', 'payment_succeeded', 'tier_29', 2900, interval '10 days')) x(f, k, plan, c, ago);
update family_memberships set cancel_at_period_end = true where family_id = pg_temp.u('1103');
update family_memberships set status = 'past_due', grace_until = now() + interval '5 days' where family_id = pg_temp.u('1104');

-- The team's time, and technical help ---------------------------------------------------------------
insert into planning_time (staff_id, family_id, child_id, minutes, note, worked_on)
select pg_temp.u(x.s), pg_temp.u(x.f), pg_temp.u(x.c), x.m, x.note, current_date - x.d from (values
  ('a1', '1101', '1201', 45, 'Map-making week', 6), ('a2', '1101', '1202', 30, 'Water and music ideas', 5),
  ('a1', '1101', '1201', 25, 'Two-day version of the garden map', 2), ('a1', '1105', '1206', 40, 'First week for Juno', 3)) x(s, f, c, m, note, d);
insert into support_requests (requester_id, category, summary, details, status, staff_note, created_at, resolved_at) values
  (pg_temp.u('1005'), 'question', 'Where do I update our payment? (sample)', 'The message said a payment did not go through.', 'open', '', now() - interval '1 day', null),
  (pg_temp.u('1003'), 'access', 'Our sitter could not see the plan (sample)', '', 'resolved', 'Their invitation had expired. We sent a new one.', now() - interval '11 days', now() - interval '10 days');

-- A readable history: who did what over the last fortnight --------------------------------------------
insert into audit_log (actor_id, action, entity, family_id, at)
select pg_temp.u(x.a), x.act, x.e, pg_temp.u(x.f), now() - x.ago from (values
  ('a1', 'insert', 'staff_assignments', '1105', interval '6 days'), ('a1', 'convert', 'inquiries', '1105', interval '6 days'),
  ('1006', 'accepted', 'invitations', '1105', interval '5 days 20 hours'), ('a1', 'send', 'form_request', '1105', interval '4 days'),
  ('1004', 'cancel', 'family_memberships', '1103', interval '3 days'), ('a2', 'update', 'weekly_plans', '1101', interval '2 days 2 hours'),
  ('a1', 'update', 'learning_profiles', '1101', interval '2 days'), ('1001', 'submit', 'form_request', '1101', interval '1 day'),
  ('1003', 'submit', 'form_request', '1102', interval '10 hours'), ('a1', 'update', 'weekly_plans', '1102', interval '7 hours')) x(a, act, e, f, ago)
order by x.ago desc;

-- Loading the sample fired today's alerts all at once. Spread them out, and
-- leave only what still needs someone unread.
update notifications n set created_at = now() - o.k * interval '95 minutes',
  read_at = case when n.kind = 'message' or n.title like 'New family inquiry%' then n.read_at else coalesce(n.read_at, now()) end
from (select id, row_number() over (partition by user_id order by created_at desc, id) k from notifications) o
where o.id = n.id and exists (select 1 from staff_members s where s.user_id = n.user_id);
update notifications set read_at = now() where read_at is null and created_at < now() - interval '12 hours'
  and exists (select 1 from staff_members s where s.user_id = notifications.user_id);
commit;
