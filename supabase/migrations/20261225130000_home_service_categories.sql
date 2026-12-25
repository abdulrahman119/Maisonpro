-- MISONPRO: the home-service categories requested for Djibouti that were missing.
-- Additive only: existing categories and their ids are untouched.
insert into public.service_categories (id, name_ar, name_fr, name_en, icon, sort_order) values
  ('tiling', 'البلاط', 'Carrelage', 'Tiling', 'layout_grid', 13),
  ('furniture_assembly', 'تركيب الأثاث', 'Montage de meubles', 'Furniture assembly', 'armchair', 14),
  ('decoration', 'الديكورات', 'Décoration', 'Decoration', 'lamp', 15)
on conflict (id) do nothing;
