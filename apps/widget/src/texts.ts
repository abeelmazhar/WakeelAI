/**
 * The widget's own words, in both languages. (The dashboard uses i18next;
 * the widget has ~15 strings, so a plain object keeps the bundle small.)
 */
export type Lang = "ar" | "en";

export const TEXTS = {
  en: {
    open: "Open chat",
    close: "Close chat",
    hello: "Hi! How can we help? 👋",
    helloHint: "Ask about our services, prices or hours.",
    placeholder: "Type your question…",
    send: "Send",
    typing: "Typing",
    invoice: "Open the invoice (PDF)",
    team: "Team",
    withTeam: "You're chatting with our team",
    sources: "From",
    page: "p.",
    faq: "FAQ",
    switchTo: "العربية",
    unavailable: "The assistant isn't available right now. Please contact us directly.",
    errors: {
      ai_busy: "We're getting a lot of questions right now. Please try again in a moment.",
      network_error: "Can't connect. Check your internet and try again.",
      origin_not_allowed: "This chat isn't enabled on this website.",
      default: "Something went wrong. Please try again.",
    },
  },
  ar: {
    open: "افتح المحادثة",
    close: "أغلق المحادثة",
    hello: "أهلاً! كيف نقدر نساعدك؟ 👋",
    helloHint: "اسألنا عن خدماتنا وأسعارنا ومواعيد العمل.",
    placeholder: "اكتب سؤالك…",
    send: "إرسال",
    typing: "يكتب",
    invoice: "افتح الفاتورة (PDF)",
    team: "الفريق",
    withTeam: "أنت تتحدث مع فريقنا",
    sources: "المصدر",
    page: "ص",
    faq: "الأسئلة الشائعة",
    switchTo: "English",
    unavailable: "المساعد غير متاح حالياً. تواصل معنا مباشرة من فضلك.",
    errors: {
      ai_busy: "عندنا أسئلة كثيرة الآن. حاول مرة ثانية بعد قليل.",
      network_error: "تعذر الاتصال. تأكد من الإنترنت وحاول مرة ثانية.",
      origin_not_allowed: "هذه المحادثة غير مفعّلة على هذا الموقع.",
      default: "حدث خطأ. حاول مرة ثانية.",
    },
  },
} as const;

export type Texts = (typeof TEXTS)[Lang];
