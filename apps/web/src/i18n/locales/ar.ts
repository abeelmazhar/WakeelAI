/**
 * Arabic texts (Modern Standard Arabic, the register Saudi businesses use in apps).
 *
 * `satisfies Messages<typeof en>` = TypeScript fails the build if a key from
 * en.ts is missing here. Extra keys are allowed because Arabic has MORE plural
 * forms than English: zero, one, two, few (3–10), many (11–99) and other.
 * i18next picks the right one with the browser's Intl.PluralRules("ar").
 */
import type { en } from "./en";

type Messages<T> = { [K in keyof T]: T[K] extends string ? string : Messages<T[K]> } & Record<string, unknown>;

export const ar = {
  meta: {
    title: "وكيل AI",
    description: "وكلاء ذكاء اصطناعي لنشاطك التجاري: خدمة العملاء والحجوزات والفواتير بالعربية والإنجليزية",
  },
  common: {
    pleaseWait: "يرجى الانتظار…",
    logout: "تسجيل الخروج",
    login: "تسجيل الدخول",
    getStarted: "ابدأ الآن",
    soon: "قريبًا",
    language: "اللغة",
    switchTo: "English",
    you: "(أنت)",
    somethingWrong: "حدث خطأ ما",
  },
  home: {
    badge: "وكلاء ذكاء اصطناعي للأعمال بالعربية والإنجليزية",
    titleTop: "نشاطك التجاري،",
    titleHighlight: "يرد على عملائه 24/7",
    subtitle:
      "يمنح وكيل عيادتك أو متجرك أو صالونك مساعدًا ذكيًا يرد على العملاء، ويحجز المواعيد، ويصدر الفواتير، ويعرف متى يحوّل المحادثة إلى موظف.",
    ctaRegister: "أنشئ حساب نشاطك التجاري",
    features: {
      docs: { title: "إجابات من مستنداتك", text: "ارفع قائمة الأسعار والأسئلة الشائعة والسياسات، ويجيب الوكيل بالعربية أو الإنجليزية مع ذكر المصدر." },
      bookings: { title: "حجز المواعيد", text: "يتحقق من أوقات العمل والمواعيد المتاحة، ثم يحجز أو يعدّل أو يلغي." },
      invoices: { title: "فواتير جاهزة بالضريبة", text: "يصدر فاتورة PDF واضحة مع ضريبة القيمة المضافة 15% خلال ثوانٍ." },
      human: { title: "موظف عند الحاجة", text: "يحوّل المحادثة إلى فريقك عندما يحتاج العميل إلى شخص حقيقي." },
    },
  },
  auth: {
    panelTitle: "نشاطك التجاري يرد على عملائه",
    points: {
      lang: { title: "العربية والإنجليزية", text: "يرد على العملاء بلغتهم، من مستنداتك أنت." },
      act: { title: "وكلاء ينفّذون المهام", text: "يحجز المواعيد، ويصدر فواتير ضريبية، ويسجّل العملاء المهتمين." },
      private: { title: "الخصوصية أولًا", text: "بيانات كل نشاط تجاري معزولة تمامًا عن غيره." },
    },
    footerNote: "© وكيل AI · صُمّم للأعمال في السعودية والخليج",
    email: "البريد الإلكتروني",
    workEmail: "البريد الإلكتروني للعمل",
    password: "كلمة المرور",
    login: {
      title: "أهلًا بعودتك",
      subtitle: "سجّل الدخول لإدارة وكلائك الأذكياء وفريقك.",
      submit: "تسجيل الدخول",
      newHere: "جديد في وكيل؟",
      createAccount: "أنشئ حساب نشاط تجاري",
    },
    register: {
      title: "أنشئ نشاطك التجاري",
      subtitle: "البداية مجانية. ستكون المالك ويمكنك دعوة فريقك بعد ذلك.",
      businessName: "اسم النشاط التجاري",
      businessPlaceholder: "عيادة النور لطب الأسنان",
      yourName: "اسمك",
      namePlaceholder: "سارة القحطاني",
      passwordHint: "8 أحرف على الأقل.",
      submit: "إنشاء الحساب",
      haveAccount: "لديك حساب بالفعل؟",
    },
  },
  nav: {
    team: "الفريق",
    knowledge: "المعرفة",
    agents: "الوكلاء",
    inbox: "المحادثات",
    bookings: "الحجوزات",
    invoices: "الفواتير",
    business: "النشاط التجاري",
    menu: "القائمة",
  },
  greeting: {
    morning: "صباح الخير",
    afternoon: "مساء الخير",
    evening: "مساء الخير",
    hello: "{{greeting}}، {{name}}",
  },
  roles: {
    owner: { label: "مالك", plural: "الملّاك", can: "كل الصلاحيات، بما فيها إضافة أعضاء الفريق" },
    manager: { label: "مدير", plural: "المديرون", can: "العمل اليومي: المعرفة والحجوزات والفواتير" },
    reviewer: { label: "مراجع", plural: "المراجعون", can: "الاطلاع والموافقة على إجراءات الذكاء الاصطناعي" },
  },
  team: {
    title: "الفريق",
    subtitle: "الأشخاص الذين يديرون وكلاء {{business}} الأذكياء.",
    total: "أعضاء الفريق",
    members: "الأعضاء",
    count_zero: "لا يوجد أعضاء",
    count_one: "عضو واحد",
    count_two: "عضوان",
    count_few: "{{count}} أعضاء",
    count_many: "{{count}} عضوًا",
    count_other: "{{count}} عضو",
    onlyVisible: "مرئي لـ {{business}} فقط",
    youAre: "دورك: {{role}}",
    onlyOwner: "{{can}}. المالك فقط يمكنه إضافة أعضاء الفريق.",
    add: {
      title: "إضافة عضو للفريق",
      subtitle: "ينضم إلى نشاطك التجاري فقط.",
      name: "الاسم",
      namePlaceholder: "هدى الحربي",
      email: "البريد الإلكتروني",
      role: "الدور",
      password: "كلمة مرور مؤقتة",
      passwordHint: "8 أحرف على الأقل. شاركها بشكل خاص.",
      submit: "إضافة العضو",
      done: "تمت إضافة {{name}} بدور {{role}}. شارك كلمة المرور معه ليتمكن من تسجيل الدخول الآن.",
    },
  },
  status: {
    title: "حالة النظام",
    refresh: "تحديث",
    checking: "جارٍ الفحص…",
    api: "الخادم",
    ai: "الذكاء الاصطناعي",
    database: "قاعدة البيانات",
    unreachable: "تعذّر الوصول إلى الخادم",
  },
  errors: {
    invalid_credentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة",
    email_taken: "يوجد حساب مسجّل بهذا البريد الإلكتروني",
    unauthorized: "يرجى تسجيل الدخول",
    forbidden: "ليست لديك صلاحية لهذا الإجراء",
    bad_origin: "هذا الطلب صادر من موقع غير مسموح به",
    db_not_configured: "قاعدة البيانات غير متصلة بهذا الخادم بعد",
    network_error: "تعذّر الوصول إلى الخادم. هل الخادم يعمل؟",
    validation_error: "يرجى مراجعة الحقول المحددة",
    not_found: "غير موجود",
    unknown_error: "حدث خطأ ما",
  },
  validation: {
    required: "هذا الحقل مطلوب",
    too_small: "قصير جدًا (الحد الأدنى {{minimum}} أحرف)",
    too_big: "طويل جدًا (الحد الأقصى {{maximum}} حرفًا)",
    invalid_email: "أدخل بريدًا إلكترونيًا صحيحًا",
    invalid: "هذه القيمة غير صالحة",
  },
} satisfies Messages<typeof en>;
