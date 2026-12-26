# بوصلة الإنسان — موقع الحجز · ملخص المشروع الكامل

> مرجع واحد لكل ما تم في المشروع: ماذا بُني، كيف يعمل، الإعدادات الحالية، أين تعدّل،
> المشاكل التي واجهناها وحلولها، وما هو مفتوح. **لا يحتوي على أي أسرار** — القيم السرية
> موجودة في Vercel فقط.
>
> آخر تحديث: ديسمبر 2026

---

## 0. For Claude Code (working rules for this project)

- **Repo / branch:** `AHamido84/Bosla`, branch `claude/zealous-mayer-26kb2l`. It is the default and the
  Vercel production branch; every push to it deploys `https://bosla-vert.vercel.app`. Other sessions also
  push here: always `git fetch` and merge before pushing.
- **Next.js 16.4 with Cache Components:** read `node_modules/next/dist/docs/` before writing Next code
  (see `AGENTS.md`). `new Date()` in a prerendered component fails the build: use `useSyncExternalStore`
  or `"use cache"`.
- **Content-only requests** ("غيّر المحتوى فقط"): edit `content/ar.ts` only, no layout or logic changes.
  Copy with no slot in the current design: tell the user instead of adding UI.
- **Before every commit:** `npm run lint`, `npm test` (25), `npx next build`, then
  `NODE_PATH=$(npm root -g) node tests/e2e.cjs` (21 checks against a fake Google/monday). If copy changes,
  update the strings the e2e test clicks.
- **After every push:** poll `GET /api/health` until `config.commit` equals the pushed SHA, then check
  the behaviour on the live site. `/api/health` is the first diagnostic for any Google/monday problem.
- **Never** put secrets, tokens, calendar IDs or personal emails in the repo (it is public) or ask for
  them in chat. They live in Vercel environment variables only.
- **Destructive actions** (deleting calendar events or monday items): confirm the exact items first.
  There is no Google Calendar tool in these sessions; the user deletes calendar events themselves.
- **The user writes in Egyptian/Saudi Arabic.** Reply in Arabic. The site copy uses a Saudi,
  singular, friendly register.

---

## 1. نظرة عامة

موقع حجز عربي (RTL) لـ **بوصلة الإنسان (Human Compass)**، استشارات التحليل والتطوير المهني
والقيادي المبني على مقياس بيركمان. الزائر يختار يومًا ووقتًا من مواعيد حيّة، يملأ نموذج تسجيل،
فيتحوّل الحجز إلى:

1. **حدث في Google Calendar** (تقويم الحجوزات) برابط **Google Meet** ودعوة بريدية للعميل.
2. **عنصر على board في monday.com** (مجموعة «ردود وحجوزات»).
3. يختفي الموعد المحجوز من الموقع فورًا.

| | |
|---|---|
| الموقع اللايف | https://bosla-vert.vercel.app |
| الكود | https://github.com/AHamido84/Bosla — الفرع `claude/zealous-mayer-26kb2l` (الفرع الأساسي والإنتاجي) |
| الاستضافة | Vercel (مشروع `bosla-vert`)، نشر تلقائي من الفرع عند كل push |
| التقنية | Next.js 16.4 (App Router + Cache Components) · TypeScript · Tailwind v4 · zod |
| الهوية البصرية | من `brand/brochure.pdf` — التفاصيل في [`DESIGN.md`](../DESIGN.md) |
| دليل الإعداد التفصيلي | [`README.md`](../README.md) |

### الصفحات
- `/` — صفحة الحجز: الواجهة، التقويم والأوقات، نموذج التسجيل، «ماذا يحدث بعد الحجز؟»، الفوتر، زر واتساب عائم.
- `/confirmed` — ملخص الحجز، رابط Meet، زر إضافة للتقويم (.ics)، كارت المستشار.
- `/privacy` — سياسة الخصوصية.

### واجهات الـ API
- `GET /api/availability?sessionType=org-intro` — المواعيد المتاحة (UTC).
- `POST /api/book` — إنشاء الحجز.
- `GET /api/health` — فحص الإعدادات والاتصالات (بدون أي بيانات أحداث أو أسرار).

---

## 2. الحسابات والخدمات المرتبطة

| الخدمة | التفاصيل |
|---|---|
| **حساب Google المالك** | `info@bawsalat-alinsansa.com` — هو صاحب تقويم الحجوزات وهو من عمل التفويض (التوكن)، فالدعوات تخرج باسمه. |
| **تقويم الحجوزات** | «مشروع بوصلة الإنسان» في حساب info@ — **خاص** (غير عام) — الـ ID في متغير Vercel `GOOGLE_CALENDAR_ID`. |
| **التقويم الأساسي لـ info@** | يُقرأ دائمًا كـ «وقت مشغول» (لـ «خارج المكتب» وأي حدث Busy). |
| **Google Cloud** | مشروع `bawsalat-alinsan` · Google Calendar API مفعّل · OAuth client باسم **Bawsala Booking** من نوع **Desktop app** · شاشة الموافقة External ويجب أن تكون **In production**. |
| **monday.com** | board «Outreach CRM — Central Team» (ID `5108026540`) في workspace «LGND CRM» · مجموعة «ردود وحجوزات». |
| **واتساب** | `+966 59 055 5525` (في `config/site.ts`) |
| **المستشار** | خالد الغامدي — المؤسس والمستشار الرئيسي |

---

## 3. كيف يعمل الحجز

1. **عرض المواعيد:** السيرفر يستعلم `freeBusy` من Google عن: تقويم الحجوزات + التقويم الأساسي +
   أي تقويم في `BUSY_CALENDAR_IDS`، ثم يولّد المواعيد بتوقيت **الرياض** حسب `config/availability.ts`.
   المتصفح يعرضها **بتوقيت الزائر المحلي**، وإذا اختلف عن الرياض يكتب توقيت الرياض تحت كل موعد.
2. **عند التأكيد:** تحقق zod (رسائل عربية) + rate limit (5 محاولات/IP/10 دقائق) + حقل honeypot.
   قبل الإدخال مباشرة يعيد السيرفر حساب المواعيد؛ إذا أُخذ الموعد يرجع `409` وتظهر رسالة
   «عذرًا، تم حجز هذا الموعد للتو…» وتتحدث المواعيد.
3. **الحدث في Google:** عنوان `اجتماع تعريفي للجهات — [الاسم] ([الجهة])`، كل بيانات النموذج في
   الوصف، العميل كضيف، `sendUpdates=all`، رابط Meet، لون حسب نوع الجلسة، وعلامة خاصة
   `hcBooking=1` (لحساب الحد اليومي).
4. **بعد الرد:** إرسال العنصر لـ monday (وwebhook اختياري) — فشلهما لا يُفشل الحجز أبدًا.
5. **دمج صف «جديد»:** لو للعميل صف في «جديد — لم يتم التواصل» بنفس الإيميل أو الجوال، تُنقل ملاحظاته وبياناته
   وتعليقاته إلى كومنت على صف الحجز ثم يُحذف (يبقى في سلة monday 30 يومًا). الصف الذي فيه ملفات أو subitems يُنسخ ولا يُحذف.

---

## 4. الإعدادات الحالية

### المواعيد — `config/availability.ts`
| الإعداد | القيمة | المعنى |
|---|---|---|
| `timeZone` | `Asia/Riyadh` | توقيت الشركة |
| `workingDays` | أحد–خميس | |
| `startTime` / `endTime` | `08:30` / `23:00` | أول موعد 8:30 ص وآخر موعد 10:30 م (الجلسة تنتهي 11:00 م) |
| `slotIntervalMinutes` | 30 | موعد كل نصف ساعة |
| `bufferMinutes` | 15 | فاصل قبل وبعد كل حدث مشغول |
| `minNoticeHours` | 0 | يمكن حجز أقرب موعد بعد الوقت الحالي |
| `horizonDays` | 21 | الحجز متاح لـ 3 أسابيع قدام |
| `maxSessionsPerDay` | 4 | بعد 4 حجوزات يختفي اليوم (0 = بلا حد) |
| `blockPrimaryCalendar` | true | التقويم الأساسي للحساب يقفل المواعيد |

### أنواع الجلسات — `config/sessions.ts`
| النوع | المدة | الحالة |
|---|---|---|
| `org-intro` — اجتماع تعريفي للجهات | 30 دقيقة | **مفعّل** (الوحيد) |
| `individual-intro` — مكالمة تعريفية للمسارات الفردية (مسار استشاري 1,500 / تخصصي 2,500 ريال) | 20 دقيقة | **معطّل** (`active: false`) |

قسم «اختاروا نوع الاجتماع» يظهر تلقائيًا فقط إذا كان أكثر من نوع مفعّل.

### حقول النموذج (نوع `org-intro`)
- **إجبارية:** الاسم الكامل، المسمى الوظيفي، البريد، الجوال (+966 افتراضي، يقبل دول أخرى)، **اسم الجهة**، موافقة الخصوصية.
- **اختيارية:** القطاع، عدد الموظفين، الحل اللي يهمك، الملاحظات.

### monday — `config/monday.ts`
| عمود الـ board | من الحجز |
|---|---|
| Name | اسم الجهة (أو اسم الشخص) |
| الشخص / المنصب | الاسم — المسمى |
| الإيميل · التليفون | البريد · الجوال |
| القطاع (status) | القطاع |
| المصدر (status) | «موقع الحجز» |
| اللغة (status) | «العربية» |
| ميعاد الجلسة | تاريخ ووقت الاجتماع |
| ملاحظات | الحل، عدد الموظفين، ملاحظات العميل، رابط Meet، توقيت العميل، معرّف الحجز |

### المحتوى
كل النصوص في `content/ar.ts` (الرسالة الحالية: «تعرف **فريقك** زين؟» — لقاء تعريفي مجاني 30 دقيقة للجهات).
الكلمة الملوّنة بالنحاسي في العناوين تُكتب بين `**…**`.

---

## 5. متغيرات البيئة على Vercel

| المتغير | القيمة / المصدر |
|---|---|
| `CALENDAR_PROVIDER` | `google` (أو `mock` للعرض بدون Google) |
| `GOOGLE_CLIENT_ID` | client «Bawsala Booking» في Google Cloud |
| `GOOGLE_CLIENT_SECRET` | 🔒 من نفس الـ client |
| `GOOGLE_REFRESH_TOKEN` | 🔒 من سكربت `google-token.mjs` بحساب info@ |
| `GOOGLE_CALENDAR_ID` | ID تقويم «مشروع بوصلة الإنسان» |
| `BUSY_CALENDAR_IDS` | اختياري — تقاويم إضافية تقفل المواعيد (مفصولة بفواصل) |
| `MONDAY_API_TOKEN` | 🔒 monday → Developers → My access tokens |
| `MONDAY_BOARD_ID` | `5108026540` |
| `MONDAY_GROUP_ID` | اختياري (الافتراضي «ردود وحجوزات») |
| `BOOKING_WEBHOOK_URL` / `BOOKING_WEBHOOK_SECRET` | اختياري — غير مفعّل حاليًا |
| `NEXT_PUBLIC_SITE_URL` | رابط الموقع (يُثبَّت وقت البناء) |

بعد تغيير أي متغير: **Deployments → ⋯ → Redeploy**. تأكد أن **Production** متعلّم عليه.

---

## 6. أين تعدّل ماذا

| التعديل | الملف |
|---|---|
| ساعات العمل، الأيام، الإجازات، الفاصل، الحد اليومي | `config/availability.ts` |
| أنواع الجلسات ومدتها وتفعيلها | `config/sessions.ts` |
| أي نص في الموقع | `content/ar.ts` |
| أعمدة monday | `config/monday.ts` |
| رقم واتساب | `config/site.ts` |
| الألوان والخطوط | `app/globals.css` · `lib/fonts.ts` (خطوط ثمانية جاهزة للتبديل عند إضافة الملفات) |
| الصور | `public/images/` ثم `npm run images` |

---

## 7. السكربتات والاختبارات والنشر

| الأمر | الوظيفة |
|---|---|
| `npm run dev:mock` | تشغيل محلي بتقويم وهمي |
| `npm test` | 25 اختبار وحدة (حسابات المواعيد عبر الرياض/القاهرة/برلين/لوس أنجلوس، الجوال، .ics) |
| `npm run test:e2e` | 21 اختبار شامل: السيرفر الحقيقي + كود Google الحقيقي ضد Google وهمي |
| `npm run google:token` | استخراج refresh token وقائمة التقاويم |
| `npm run package` | بناء فولدر `deploy/` + `deploy.zip` للنشر على أي استضافة Node 20+ |

**استخراج التوكن من Google Cloud Shell (بدون تثبيت):**
```bash
curl -fsSLO https://raw.githubusercontent.com/AHamido84/Bosla/claude/zealous-mayer-26kb2l/scripts/google-token.mjs && node google-token.mjs
```
يطلب الـ Client ID/secret في الترمينال، يعطي رابطًا للموافقة بحساب info@، ثم تلصق عنوان
`http://127.0.0.1:53682/...` من شريط المتصفح في الترمينال.

---

## 8. سجل التغييرات الرئيسية

| التغيير | ملاحظات |
|---|---|
| بناء الموقع كاملًا من البروشور | الشعار استُخرج كـ vector، الصور ثلاثية الأبعاد من البروشور، DESIGN.md |
| ربط monday.com | كل حجز → عنصر على الـ board |
| فولدر نشر مستقل لأي استضافة | بدون sharp/native، 24MB |
| تثبيت `framework: nextjs` في `vercel.json` | إصلاح 404 على Vercel |
| فحص صلاحية الكتابة في `/api/health` | اكتشاف مشكلة «قراءة فقط» |
| حذف قسم «نوع الاجتماع» | الفردي معطّل عبر `active: false` |
| المحتوى: رسالة «اختبر قدراتك» ثم رسالة «تعرف فريقك زين؟» | الحالية: لقاء تعريفي للجهات |
| المواعيد 8:30 ص – 10:30 م | |
| الحد الأدنى للحجز: 12 ← 2 ← **0 ساعة** | |
| التقويم الأساسي يقفل المواعيد دائمًا | لـ «خارج المكتب» |
| جلسات أخرى (#1–#3): الحقول اختيارية، noindex، أعمدة status جديدة في monday | |
| **اسم الجهة إجباري مرة أخرى** (القطاع/الموظفين/الحل تبقى اختيارية) | commit `d0464fc` |
| حذف الحجوزات التجريبية من monday | 8 عناصر (قابلة للاسترجاع من سلة monday 30 يومًا) |

---

## 9. مشاكل حصلت وحلولها (مرجع سريع)

| العَرَض | السبب | الحل |
|---|---|---|
| Vercel يعرض `404: NOT_FOUND` لكل الصفحات | المشروع اتنشر كموقع ثابت (Framework «Other») | `vercel.json` يثبّت Next.js؛ Framework Preset = Next.js |
| «تعذّر تحميل المواعيد» | متغيرات Google ناقصة | `/api/health` يذكر الناقص بالاسم |
| `unauthorized_client` | التوكن من client غير الموجود على Vercel | أعد التوكن بنفس الـ client |
| `PERMISSION_DENIED` | صلاحية freebusy ناقصة أو الـ API غير مفعّل | التوكن بالصلاحيتين `calendar.events` + `calendar.freebusy` |
| `access_role_reader` / فشل الحجز | الحساب يقرأ التقويم فقط | التقويم ملك نفس الحساب أو صلاحية «Make changes to events» |
| `redirect_uri_mismatch` | استخدام OAuth Playground مع Desktop client | استخدم سكربت `google-token.mjs` |
| «خارج المكتب» لا يقفل المواعيد | كان في التقويم الأساسي غير المقروء | `blockPrimaryCalendar: true` |
| `BUSY_CALENDAR_IDS` لا يُطبَّق | المتغير لا يصل للنشر | `/api/health` → `config.busyCalendarIdsSet` |
| تغيير الكود لا يظهر على الموقع | Vercel لم ينشر الـ commit | `/api/health` → `config.commit` يوضح الإصدار اللايف |

**`/api/health` هو أول مكان تبص فيه** — يعرض: التوكن، قراءة/كتابة تقويم الحجوزات،
التقويم الأساسي، monday، ورقم الـ commit المنشور.

---

## 10. مفتوح / متابعة

- [ ] **نشر `d0464fc` (اسم الجهة إجباري):** Vercel لم يبدأ نشره تلقائيًا. افحص Deployments أو اعمل Create Deployment من الفرع.
- [ ] **تغيير الـ Client secret والـ refresh token** إذا لم يتم — ظهرا في صورة شاشة سابقًا. (Add secret → احذف القديم → ألغِ الصلاحية من myaccount.google.com/permissions → أعد التوكن → حدّث Vercel.)
- [ ] **عبارة «فهم أعمق، واتجاه أوضح» تحت الشعار** — تحتاج تعديلًا بسيطًا في الهيدر.
- [ ] **حجز تجربة مقياس بيركمان** (جلسة 90 دقيقة، شرط إكمال المقياس قبلها بـ 24 ساعة، رسالة نجاح خاصة) — النصوص جاهزة، تحتاج نوع حجز جديد.
- [ ] **الدومين المخصص** (مثلًا `book.bawsalat-alinsansa.com`) — ثم تحديث `NEXT_PUBLIC_SITE_URL` وقرار إبقاء noindex.
- [ ] **الحد اليومي 4 جلسات** — راجعه مع ساعات العمل الطويلة.
- [ ] **التقاويم القديمة التجريبية** — احذفها أو امسح أحداث الاختبار منها.
- [ ] **خطوط ثمانية الأصلية** — أضف الملفات في `brand/fonts/` وراجع الترخيص.
- [ ] نصوص لا تزال بصيغة الجمع (رسائل الأخطاء، صفحة الخصوصية، «ستلتقون مع»…) — توحيد اختياري.

---

## 11. ملاحظات أمان

- الريبو **عام** — لا تضع أي secret أو توكن في الكود أو في هذا الملف.
- القيم السرية في Vercel فقط؛ لا تُرسل في الشات.
- تقويم الحجوزات يجب أن يبقى **خاصًا** (به أسماء وإيميلات وأرقام العملاء).
- `/api/health` لا يعرض بيانات أحداث ولا أسرار، ويخفي معظم الـ IDs.
