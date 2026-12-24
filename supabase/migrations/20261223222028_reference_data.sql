-- MISONPRO: real reference data only (Djibouti's regions and the service categories).
-- No sample users, properties or services are created anywhere.

insert into public.regions (id, name_ar, name_fr, name_en, lat, lng, zoom, sort_order) values
  ('djibouti', 'مدينة جيبوتي', 'Djibouti-ville', 'Djibouti City', 11.5721, 43.1456, 13, 1),
  ('arta', 'عرتا', 'Arta', 'Arta', 11.5264, 42.8519, 13, 2),
  ('ali_sabieh', 'علي صبيح', 'Ali Sabieh', 'Ali Sabieh', 11.1558, 42.7125, 14, 3),
  ('dikhil', 'دخيل', 'Dikhil', 'Dikhil', 11.1086, 42.3667, 14, 4),
  ('tadjourah', 'تاجورة', 'Tadjourah', 'Tadjourah', 11.7850, 42.8844, 14, 5),
  ('obock', 'أوبوك', 'Obock', 'Obock', 11.9631, 43.2908, 14, 6)
on conflict (id) do nothing;

insert into public.service_categories (id, name_ar, name_fr, name_en, icon, sort_order) values
  ('plumbing', 'السباكة', 'Plomberie', 'Plumbing', 'wrench', 1),
  ('electricity', 'الكهرباء', 'Électricité', 'Electrical', 'zap', 2),
  ('air_conditioning', 'التكييف والتبريد', 'Climatisation', 'Air conditioning', 'snowflake', 3),
  ('cleaning', 'التنظيف', 'Nettoyage', 'Cleaning', 'sparkles', 4),
  ('painting', 'الدهان', 'Peinture', 'Painting', 'paint_roller', 5),
  ('carpentry', 'النجارة', 'Menuiserie', 'Carpentry', 'hammer', 6),
  ('construction', 'البناء والترميم', 'Construction et rénovation', 'Building and renovation', 'brick_wall', 7),
  ('appliance_repair', 'إصلاح الأجهزة', 'Réparation d''appareils', 'Appliance repair', 'washing_machine', 8),
  ('moving', 'نقل الأثاث', 'Déménagement', 'Moving', 'truck', 9),
  ('water_delivery', 'توصيل المياه', 'Livraison d''eau', 'Water delivery', 'droplets', 10),
  ('pest_control', 'مكافحة الحشرات', 'Désinsectisation', 'Pest control', 'bug', 11),
  ('security', 'الأمن والمراقبة', 'Sécurité', 'Security', 'shield', 12)
on conflict (id) do nothing;
