-- MISONPRO security test: exercises every RLS policy and business rule as real API roles.
-- It ends with a deliberate exception, so the database rolls everything back and keeps no test data.
-- Success is the message "SECURITY_TEST_PASSED: <n> checks". Any other error is a failure.

create function pg_temp.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when p is null then '{"role":"anon"}'
    else json_build_object('sub', p, 'role', 'authenticated')::text end, true);
  perform set_config('role', case when p is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.pass() returns void language sql as $$
  select set_config('test.n', (coalesce(nullif(current_setting('test.n', true), ''), '0')::int + 1)::text, true);
$$;

-- The statement must fail.
create function pg_temp.deny(label text, q text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    perform pg_temp.pass();
    return;
  end;
  raise exception 'FAILED: % (statement was allowed)', label;
end $$;

-- The statement must succeed and touch or return exactly n rows.
create function pg_temp.rows(label text, n int, q text) returns void language plpgsql as $$
declare c int;
begin
  execute q;
  get diagnostics c = row_count;
  if c <> n then raise exception 'FAILED: % (expected % rows, got %)', label, n, c; end if;
  perform pg_temp.pass();
end $$;

do $test$
declare
  cust constant uuid := gen_random_uuid();
  prov constant uuid := gen_random_uuid();
  agen constant uuid := gen_random_uuid();
  other constant uuid := gen_random_uuid();
  boss constant uuid := gen_random_uuid();
  provider_id uuid; agency_id uuid; sale_id uuid; rent_id uuid; draft_id uuid; service_id uuid;
  req uuid; conv uuid; u record;
begin
  for u in select * from (values
    (cust, 'customer'), (prov, 'provider'), (agen, 'agency'), (other, 'customer'), (boss, 'admin')) v(id, kind)
  loop
    insert into auth.users (id, email, raw_user_meta_data)
      values (u.id, u.id || '@misonpro.invalid', jsonb_build_object('full_name', 'T ' || u.kind,
        'account_type', u.kind, 'phone', '+253 77 00 00 00', 'locale', 'fr'));
  end loop;

  -- Accounts and roles
  perform pg_temp.rows('sign-up creates profiles', 5, format('select 1 from public.profiles where id in (%L,%L,%L,%L,%L)', cust, prov, agen, other, boss));
  perform pg_temp.rows('sign-up cannot request admin', 1, format('select 1 from public.profiles where id = %L and role = ''customer''', boss));
  update public.profiles set role = 'admin' where id = boss;
  perform pg_temp.login(cust);
  perform pg_temp.deny('user cannot make himself admin (update)', format('update public.profiles set role = ''admin'' where id = %L', cust));
  perform pg_temp.deny('user cannot make himself admin (rpc)', 'select public.set_account_type(''admin'')');
  perform pg_temp.deny('user cannot call admin_set_user_role', format('select public.admin_set_user_role(%L, ''admin'')', cust));
  perform pg_temp.deny('user cannot list accounts', 'select * from public.admin_list_users()');
  perform pg_temp.rows('user edits own profile', 1, format('update public.profiles set full_name = ''New'' where id = %L', cust));
  perform pg_temp.rows('user cannot edit another profile', 0, format('update public.profiles set full_name = ''X'' where id = %L', other));
  perform pg_temp.rows('inactive profile is hidden', 0, format('select id from public.profiles where id = %L', other));
  perform pg_temp.rows('user reads only own private details', 1, 'select phone from public.profile_details');
  perform pg_temp.rows('user saves home location', 1, format('update public.profile_details set lat = 11.57, lng = 43.14 where profile_id = %L', cust));
  perform pg_temp.login(null);
  perform pg_temp.deny('visitor cannot read private details', 'select * from public.profile_details');
  perform pg_temp.deny('visitor cannot read roles', 'select role from public.profiles');
  perform pg_temp.rows('visitor reads regions', 6, 'select 1 from public.regions');
  perform pg_temp.rows('visitor reads categories', 15, 'select 1 from public.service_categories');

  -- Providers
  perform pg_temp.login(cust);
  perform pg_temp.deny('customer cannot create a business', 'insert into public.providers (kind, name, region_id) values (''service_provider'', ''Biz'', ''djibouti'')');
  perform pg_temp.login(prov);
  perform pg_temp.deny('provider cannot create an agency', 'insert into public.providers (kind, name, region_id) values (''agency'', ''Biz'', ''djibouti'')');
  perform pg_temp.deny('provider cannot insert as verified', 'insert into public.providers (kind, name, region_id, is_verified) values (''service_provider'', ''Biz'', ''djibouti'', true)');
  insert into public.providers (kind, name, region_id, lat, lng) values ('service_provider', 'Biz one', 'djibouti', 11.58, 43.15) returning id into provider_id;
  perform pg_temp.deny('provider cannot verify himself', format('update public.providers set is_verified = true where id = %L', provider_id));
  perform pg_temp.deny('provider cannot set his rating', format('update public.providers set rating_avg = 5 where id = %L', provider_id));
  perform pg_temp.login(agen);
  insert into public.providers (kind, name, region_id) values ('agency', 'Agency one', 'arta') returning id into agency_id;
  perform pg_temp.rows('owner cannot edit another business', 0, format('update public.providers set name = ''Hack'' where id = %L', provider_id));

  -- Properties and services
  insert into public.properties (provider_id, purpose, type, title, price, region_id, lat, lng)
    values (agency_id, 'sale', 'villa', 'Villa test', 50000000, 'djibouti', 11.60, 43.15) returning id into sale_id;
  insert into public.properties (purpose, type, title, price, rent_period, region_id, lat, lng)
    values ('rent', 'apartment', 'Rent test', 90000, 'month', 'arta', 11.52, 42.85) returning id into rent_id;
  insert into public.properties (purpose, type, title, price, region_id, lat, lng, status)
    values ('sale', 'land', 'Draft test', 100, 'obock', 11.96, 43.29, 'draft') returning id into draft_id;
  perform pg_temp.deny('rent needs a period', 'insert into public.properties (purpose, type, title, price, region_id, lat, lng) values (''rent'', ''house'', ''No period'', 1, ''arta'', 11, 43)');
  perform pg_temp.deny('latitude must be valid', 'insert into public.properties (purpose, type, title, price, region_id, lat, lng) values (''sale'', ''house'', ''Bad place'', 1, ''arta'', 95, 43)');
  perform pg_temp.deny('owner cannot forge owner_id', format('insert into public.properties (owner_id, purpose, type, title, price, region_id, lat, lng) values (%L, ''sale'', ''house'', ''Forged'', 1, ''arta'', 11, 43)', cust));
  perform pg_temp.deny('agency cannot add a service', format('insert into public.services (provider_id, category_id, title, region_id) values (%L, ''plumbing'', ''Service test'', ''arta'')', agency_id));
  perform pg_temp.login(prov);
  insert into public.services (provider_id, category_id, title, region_id, lat, lng) values (provider_id, 'plumbing', 'Service test', 'djibouti', 11.58, 43.15) returning id into service_id;
  perform pg_temp.deny('user cannot publish under another agency', format('insert into public.properties (provider_id, purpose, type, title, price, region_id, lat, lng) values (%L, ''sale'', ''house'', ''Forged'', 1, ''arta'', 11, 43)', agency_id));
  perform pg_temp.rows('user cannot edit another property', 0, format('update public.properties set price = 1 where id = %L', sale_id));
  perform pg_temp.rows('user cannot delete another property', 0, format('delete from public.properties where id = %L', sale_id));
  -- Moderation: a user's publication waits for an admin; visitors see nothing before that
  perform pg_temp.login(agen);
  perform pg_temp.rows('owner sees own listing awaiting review', 1, format('select 1 from public.properties where id = %L and status = ''pending_review''', sale_id));
  perform pg_temp.deny('owner cannot approve his own listing', format('select public.admin_review_listing(''properties'', %L, true)', sale_id));
  perform pg_temp.login(null);
  perform pg_temp.rows('visitor cannot see listings awaiting review', 0, format('select 1 from public.properties where id in (%L,%L)', sale_id, rent_id));
  perform pg_temp.rows('visitor cannot see services awaiting review', 0, format('select 1 from public.services where id = %L', service_id));
  perform pg_temp.login(boss);
  perform public.admin_review_listing('properties', sale_id, true);
  perform public.admin_review_listing('services', service_id, true);
  perform public.admin_review_listing('properties', rent_id, false);
  perform pg_temp.rows('rejected listing returns to draft', 1, format('select 1 from public.properties where id = %L and status = ''draft''', rent_id));
  perform pg_temp.deny('admin cannot review a listing that is not waiting', format('select public.admin_review_listing(''properties'', %L, true)', rent_id));
  perform pg_temp.login(null);
  perform pg_temp.rows('visitor sees approved properties only', 1, format('select 1 from public.properties where id in (%L,%L,%L)', sale_id, rent_id, draft_id));
  perform pg_temp.rows('visitor sees approved services', 1, format('select 1 from public.services where id = %L', service_id));
  perform pg_temp.rows('visitor sees listing owner', 1, format('select full_name from public.profiles where id = %L', agen));
  perform pg_temp.rows('visitor searches nearby', 1, format('select 1 from public.properties_near(11.59, 43.15, 10) where id in (%L,%L)', sale_id, rent_id));
  perform pg_temp.rows('visitor searches services nearby', 1, format('select 1 from public.services_near(11.59, 43.15, 10) where id = %L', service_id));
  perform pg_temp.rows('visitor reads region counts', 6, 'select 1 from public.region_listing_counts()');
  perform pg_temp.deny('visitor cannot add a property', 'insert into public.properties (purpose, type, title, price, region_id, lat, lng) values (''sale'', ''house'', ''Anon test'', 1, ''arta'', 11, 43)');

  -- Images and documents
  perform pg_temp.login(agen);
  perform pg_temp.rows('owner adds an image', 1, format('insert into public.media (property_id, storage_path, mime_type, size_bytes) values (%L, %L, ''image/webp'', 10)', sale_id, agen || '/a.webp'));
  perform pg_temp.rows('owner adds a draft image', 1, format('insert into public.media (property_id, storage_path, mime_type, size_bytes) values (%L, %L, ''image/webp'', 10)', draft_id, agen || '/b.webp'));
  perform pg_temp.deny('image path must be in own folder', format('insert into public.media (property_id, storage_path, mime_type, size_bytes) values (%L, %L, ''image/webp'', 10)', sale_id, cust || '/c.webp'));
  perform pg_temp.rows('agency adds a document', 1, format('insert into public.provider_documents (provider_id, storage_path, file_name, mime_type, size_bytes) values (%L, %L, ''l.pdf'', ''application/pdf'', 10)', agency_id, agen || '/l.pdf'));
  perform pg_temp.login(cust);
  perform pg_temp.deny('user cannot add images to another listing', format('insert into public.media (property_id, storage_path, mime_type, size_bytes) values (%L, %L, ''image/webp'', 10)', sale_id, cust || '/d.webp'));
  perform pg_temp.rows('user cannot read documents', 0, 'select 1 from public.provider_documents');
  perform pg_temp.login(null);
  perform pg_temp.rows('draft images stay hidden', 1, format('select 1 from public.media where property_id in (%L,%L)', sale_id, draft_id));

  -- Storage objects
  perform pg_temp.login(cust);
  perform pg_temp.rows('user uploads to own folder', 1, format('insert into storage.objects (bucket_id, name, owner_id) values (''listing-images'', %L, %L)', cust || '/x.webp', cust));
  perform pg_temp.deny('user cannot upload to another folder', format('insert into storage.objects (bucket_id, name, owner_id) values (''listing-images'', %L, %L)', agen || '/x.webp', cust));
  perform pg_temp.login(null);
  perform pg_temp.deny('visitor cannot upload', format('insert into storage.objects (bucket_id, name) values (''listing-images'', %L)', cust || '/y.webp'));

  -- Favorites
  perform pg_temp.login(cust);
  perform pg_temp.rows('user saves a favorite', 1, format('insert into public.favorites (property_id) values (%L)', sale_id));
  perform pg_temp.deny('favorite is unique', format('insert into public.favorites (property_id) values (%L)', sale_id));
  perform pg_temp.login(other);
  perform pg_temp.rows('favorites are private', 0, 'select 1 from public.favorites');

  -- Requests
  perform pg_temp.login(cust);
  insert into public.requests (service_id, kind, contact_phone, message) values (service_id, 'service', '77000000', 'Hello') returning id into req;
  perform pg_temp.rows('recipient is the listing owner', 1, format('select 1 from public.requests where id = %L and recipient_id = %L and status = ''pending''', req, prov));
  perform pg_temp.deny('duplicate open request', format('insert into public.requests (service_id, kind, contact_phone) values (%L, ''service'', ''77000000'')', service_id));
  perform pg_temp.deny('kind must match the listing', format('insert into public.requests (property_id, kind, contact_phone) values (%L, ''rental'', ''77000000'')', sale_id));
  perform pg_temp.deny('draft cannot be requested', format('insert into public.requests (property_id, kind, contact_phone) values (%L, ''viewing'', ''77000000'')', draft_id));
  perform pg_temp.deny('client cannot write status', format('update public.requests set status = ''completed'' where id = %L', req));
  perform pg_temp.deny('requester cannot accept', format('select public.set_request_status(%L, ''accepted'')', req));
  perform pg_temp.deny('no review before completion', format('insert into public.reviews (request_id, rating) values (%L, 5)', req));
  perform pg_temp.login(prov);
  perform pg_temp.deny('owner cannot request his own service', format('insert into public.requests (service_id, kind, contact_phone) values (%L, ''service'', ''77000000'')', service_id));
  perform pg_temp.rows('recipient sees requester', 1, format('select 1 from public.profiles where id = %L', cust));
  perform pg_temp.rows('recipient accepts', 1, format('select public.set_request_status(%L, ''accepted'')', req));
  perform pg_temp.login(other);
  perform pg_temp.rows('requests are private', 0, 'select 1 from public.requests');
  perform pg_temp.deny('outsider cannot change a request', format('select public.set_request_status(%L, ''completed'')', req));

  -- Messages
  perform pg_temp.login(cust);
  select public.start_conversation(p_service_id => service_id) into conv;
  perform pg_temp.rows('same chat is reused', 1, format('select 1 where public.start_conversation(p_request_id => %L) = %L', req, conv));
  perform pg_temp.rows('participant sends', 1, format('insert into public.messages (conversation_id, body) values (%L, ''Hi'')', conv));
  perform pg_temp.login(prov);
  perform pg_temp.rows('recipient reads', 1, format('select 1 from public.messages where conversation_id = %L and read_at is null', conv));
  perform public.mark_conversation_read(conv);
  perform pg_temp.rows('message marked read', 1, format('select 1 from public.messages where conversation_id = %L and read_at is not null', conv));
  perform pg_temp.deny('messages cannot be edited', format('update public.messages set body = ''x'' where conversation_id = %L', conv));
  perform pg_temp.login(other);
  perform pg_temp.rows('chats are private', 0, 'select 1 from public.conversations union all select 1 from public.messages');
  perform pg_temp.deny('outsider cannot write in a chat', format('insert into public.messages (conversation_id, body) values (%L, ''Hi'')', conv));
  perform pg_temp.login(boss);
  perform pg_temp.rows('admins cannot read chats', 0, 'select 1 from public.messages');

  -- Reviews
  perform pg_temp.login(cust);
  perform pg_temp.rows('request completes', 1, format('select public.set_request_status(%L, ''completed'')', req));
  perform pg_temp.login(other);
  perform pg_temp.deny('outsider cannot review', format('insert into public.reviews (request_id, rating) values (%L, 1)', req));
  perform pg_temp.login(cust);
  perform pg_temp.rows('customer reviews', 1, format('insert into public.reviews (request_id, rating, comment) values (%L, 4, ''Good'')', req));
  perform pg_temp.deny('one review per request', format('insert into public.reviews (request_id, rating) values (%L, 5)', req));
  perform pg_temp.login(null);
  perform pg_temp.rows('rating reaches the service and provider', 2, format('select 1 from public.services where id = %L and rating_avg = 4 and rating_count = 1 union all select 1 from public.providers where id = %L and rating_avg = 4', service_id, provider_id));

  -- Administration
  perform pg_temp.login(boss);
  perform pg_temp.rows('admin finds an account', 1, format('select * from public.admin_list_users(%L)', cust::text));
  perform pg_temp.deny('admin keeps his own role', format('select public.admin_set_user_role(%L, ''customer'')', boss));
  perform pg_temp.rows('admin reads documents', 1, format('select 1 from public.provider_documents where provider_id = %L', agency_id));
  perform public.admin_update_provider(agency_id, true, false);
  perform pg_temp.rows('admin verifies an agency', 1, format('select 1 from public.providers where id = %L and is_verified', agency_id));
  perform public.admin_set_listing_suspended(rent_id, null, true);
  perform public.admin_update_provider(agency_id, false, true);
  perform pg_temp.login(null);
  perform pg_temp.rows('suspended business and listings disappear', 0, format('select 1 from public.providers where id = %L union all select 1 from public.properties where id in (%L,%L)', agency_id, sale_id, rent_id));
  perform pg_temp.login(agen);
  perform pg_temp.deny('owner cannot lift a suspension', format('update public.properties set status = ''published'' where id = %L', rent_id));
  perform pg_temp.login(boss);
  perform public.admin_update_provider(agency_id, false, false);
  perform pg_temp.login(agen);
  perform pg_temp.rows('lifted listing returns as draft', 1, format('select 1 from public.properties where id = %L and status = ''draft''', sale_id));
  perform pg_temp.rows('owner deletes his property', 1, format('delete from public.properties where id = %L', sale_id));
  perform pg_temp.login(prov);
  perform pg_temp.rows('owner deletes his service', 1, format('delete from public.services where id = %L', service_id));
  perform pg_temp.login(cust);
  perform pg_temp.rows('request history survives deletion', 1, format('select 1 from public.requests where id = %L and service_id is null and subject = ''Service test''', req));

  -- Featured listings
  perform pg_temp.login(cust);
  insert into public.properties (purpose, type, title, price, region_id, lat, lng)
    values ('sale', 'apartment', 'Featured test one', 1000, 'djibouti', 11.58, 43.15);
  perform pg_temp.deny('owner cannot feature his own listing', 'update public.properties set featured_until = now() + interval ''1 day'' where title = ''Featured test one''');
  perform pg_temp.deny('customer cannot call the featured function', 'select public.admin_set_property_featured((select id from public.properties where title = ''Featured test one''), now() + interval ''1 day'')');
  perform pg_temp.login(boss);
  perform public.admin_review_listing('properties', (select id from public.properties where title = 'Featured test one'), true);
  perform pg_temp.deny('admin cannot feature with a past period', 'select public.admin_set_property_featured((select id from public.properties where title = ''Featured test one''), now() - interval ''1 day'')');
  perform public.admin_set_property_featured((select id from public.properties where title = 'Featured test one'), now() + interval '1 day');
  perform pg_temp.login(null);
  perform pg_temp.rows('visitors see the featured listing', 1, 'select 1 from public.properties where title = ''Featured test one'' and featured_until > now()');

  -- Category ratings and reports
  if not private.valid_category_ratings('{"quality": 5, "value": 4}'::jsonb)
    or private.valid_category_ratings('{"unknown": 5}'::jsonb)
    or private.valid_category_ratings('{"quality": 9}'::jsonb)
    or private.valid_category_ratings('[]'::jsonb) then
    raise exception 'FAILED: category rating rules';
  end if;
  perform pg_temp.pass();
  perform pg_temp.login(null);
  perform pg_temp.deny('visitor cannot report', format('insert into public.reports (property_id, reason) select id, ''spam'' from public.properties where title = ''Featured test one'''));
  perform pg_temp.login(other);
  perform pg_temp.rows('signed-in user reports a listing', 1, format('insert into public.reports (property_id, reason, details) select id, ''wrong_info'', ''Price is wrong'' from public.properties where title = ''Featured test one'''));
  perform pg_temp.deny('a second report on the same listing is refused', format('insert into public.reports (property_id, reason) select id, ''spam'' from public.properties where title = ''Featured test one'''));
  perform pg_temp.deny('a report needs a target', 'insert into public.reports (reason) values (''other'')');
  perform pg_temp.deny('a report cannot have two targets', format('insert into public.reports (property_id, service_id, reason) values (%L, %L, ''other'')', (select id from public.properties where title = 'Featured test one'), gen_random_uuid()));
  perform pg_temp.rows('reporter reads own report', 1, 'select 1 from public.reports');
  perform pg_temp.rows('reporter cannot change status', 0, 'update public.reports set status = ''resolved''');
  perform pg_temp.login(cust);
  perform pg_temp.rows('other users do not see the report', 0, 'select 1 from public.reports');
  perform pg_temp.login(boss);
  perform pg_temp.rows('admin sees every report', 1, 'select 1 from public.reports');
  perform pg_temp.rows('admin resolves a report', 1, 'update public.reports set status = ''resolved''');
  perform pg_temp.login(null);
  perform pg_temp.rows('visitor cannot read reports', 0, 'select 1 from public.reports');

  -- Notifications: only the recipient reads them, only read_at changes, triggers fire once per event
  perform pg_temp.login(prov);
  perform pg_temp.rows('provider gets the request notification', 1, format('select 1 from public.notifications where request_id = %L and kind = ''request_received''', req));
  perform pg_temp.rows('provider gets the review notification', 1, format('select 1 from public.notifications where request_id = %L and kind = ''review_received''', req));
  perform pg_temp.deny('recipient cannot change the kind', format('update public.notifications set kind = ''review_received'' where request_id = %L', req));
  perform pg_temp.deny('users cannot create notifications', format('insert into public.notifications (recipient_id, kind) values (%L, ''request_received'')', prov));
  perform pg_temp.rows('recipient marks notifications read', 1, format('update public.notifications set read_at = now() where request_id = %L and kind = ''request_received''', req));
  perform pg_temp.rows('provider sees only own notifications', 0, format('select 1 from public.notifications where recipient_id <> %L', prov));
  perform pg_temp.login(cust);
  perform pg_temp.rows('customer does not see the provider notification', 0, format('select 1 from public.notifications where request_id = %L and kind = ''request_received''', req));
  if not exists (select 1 from public.notifications where request_id = req and kind = 'request_updated') then
    raise exception 'FAILED: customer gets a notice when the status changes';
  end if;
  perform pg_temp.pass();
  perform pg_temp.login(other);
  perform pg_temp.rows('outsider sees no notifications', 0, 'select 1 from public.notifications');
  perform pg_temp.login(null);
  perform pg_temp.deny('visitor cannot read notifications', 'select 1 from public.notifications');
  perform pg_temp.deny('visitor cannot mark notifications read', 'update public.notifications set read_at = now()');

  -- Admin dashboard and audit log
  perform pg_temp.login(cust);
  perform pg_temp.deny('customer cannot read dashboard statistics', 'select public.admin_dashboard_stats()');
  perform pg_temp.rows('customer sees no audit entries', 0, 'select 1 from public.admin_audit_log');
  perform pg_temp.deny('customer cannot write the audit log', format('insert into public.admin_audit_log (action, target_table) values (''fake'', ''x'')'));
  perform pg_temp.login(boss);
  perform pg_temp.rows('admin reads dashboard statistics', 1, 'select 1 where (public.admin_dashboard_stats()) ? ''daily''');
  perform pg_temp.deny('admin cannot write the audit log directly', format('insert into public.admin_audit_log (action, target_table) values (''fake'', ''x'')'));
  perform pg_temp.deny('admin cannot edit or delete the audit log', 'delete from public.admin_audit_log');
  perform pg_temp.rows('admin featuring a listing is logged', 1, format('select 1 from (select public.admin_set_property_featured(%L, now() + interval ''1 day'')) x', (select id from public.properties where title = 'Featured test one')));
  perform pg_temp.rows('the log names the action', 1, format('select 1 from public.admin_audit_log where action = ''listing_featured'' and target_id = %L', (select id from public.properties where title = 'Featured test one')));
  perform pg_temp.login(null);
  perform pg_temp.deny('visitor cannot read the audit log', 'select 1 from public.admin_audit_log');
  perform pg_temp.deny('visitor cannot read dashboard statistics', 'select public.admin_dashboard_stats()');

  raise exception 'SECURITY_TEST_PASSED: % checks', current_setting('test.n');
end $test$;
