# Maisonpro

منصة MISONPRO لبيع العقارات وتأجيرها ولطلب الخدمات المنزلية في جيبوتي، بالعربية والفرنسية والإنجليزية.
الواجهة مبنية بـ React و TypeScript وتتصل مباشرة بـ Supabase (قاعدة البيانات والحسابات والملفات).

## التشغيل على جهازك

يلزم Node.js 22 أو أحدث.

```bash
npm install
cp .env.example .env.local   # ثم ضع فيه رابط المشروع والمفتاح العام (sb_publishable_...)
npm run dev                  # http://localhost:3000
```

| الأمر | الغرض |
| --- | --- |
| `npm run build` | فحص الأنواع وبناء نسخة النشر في `dist` |
| `npm run lint` | فحص الكود |
| `npm run db:verify` | يعيد بناء قاعدة البيانات من ملفات SQL في الذاكرة ويشغّل اختبار الصلاحيات، دون الاتصال بمشروعك |

## النشر على Vercel

1. استورد المستودع في Vercel. الإعدادات موجودة في `vercel.json`.
2. رابط Supabase والمفتاح العام موجودان في `.env.production`، فلا يلزم إدخالهما في Vercel. لاستخدام مشروع Supabase آخر عدّل الملف، أو أضف `VITE_SUPABASE_URL` و `VITE_SUPABASE_PUBLISHABLE_KEY` في Environment Variables، فقيم Vercel لها الأولوية.
3. في Supabase افتح Authentication ثم URL Configuration:
   - ضع رابط الموقع في Site URL.
   - أضف `https://your-domain/**` إلى Redirect URLs. من دونها لا تعيد روابط البريد الزائر إلى الموقع.
4. في Supabase أضف خدمة SMTP من إعدادات البريد. من دونها لا تصل رسائل التأكيد إلى الزوار.

لا تضع المفتاح السري (`sb_secret_...` أو `service_role`) في `.env.production` ولا في متغير يبدأ بـ `VITE_`، فكل ما يبدأ به يظهر للزوار. البناء يتوقف إذا وجده.

## قاعدة البيانات

ملفات `supabase/migrations` هي المرجع الكامل لبنية القاعدة، وهي مطبّقة على المشروع الحالي. لإنشائها في مشروع جديد فارغ:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push
```

أي تعديل لاحق يكون في ملف migration جديد، ولا تُعدَّل الملفات المطبّقة.

### أول مدير

لا يمكن طلب صلاحية المدير من الموقع. أنشئ حسابك أولًا، ثم نفّذ هذا في SQL Editor. بعد ذلك تستطيع منح الصلاحيات من صفحة «الإدارة».

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

## الخرائط

تستخدم الخرائط خوادم OpenStreetMap المجانية، وهي مناسبة للبداية وليست لحركة زوار كبيرة. لتغيير المزوّد استخدم `VITE_MAP_TILE_URL` و `VITE_MAP_ATTRIBUTION`.
