/**
 * English texts. This file is the "source of truth" for the KEYS:
 *  - ar.ts must have every key in here (TypeScript checks it), and
 *  - t("some.key") only accepts keys that exist here (see i18n/types.d.ts),
 *    so a typo is a compile error, not a blank space on the screen.
 *
 * {{name}} = a value filled in at runtime: t("dashboard.hello", { name: "Sara" }).
 * key_one / key_other = plural forms, chosen from { count }.
 */
export const en = {
  meta: {
    title: "Wakeel AI",
    description: "AI agents for your business: support, bookings and invoices in Arabic and English",
  },
  common: {
    pleaseWait: "Please wait…",
    logout: "Log out",
    login: "Log in",
    getStarted: "Get started",
    soon: "Soon",
    language: "Language",
    switchTo: "عربي",
    you: "(you)",
    somethingWrong: "Something went wrong",
  },
  home: {
    badge: "AI agents for businesses in Arabic & English",
    titleTop: "Your business,",
    titleHighlight: "answering 24/7",
    subtitle:
      "Wakeel gives your clinic, shop or salon an AI agent that answers customers, books appointments and creates invoices, and knows when to call a human.",
    ctaRegister: "Create a business account",
    features: {
      docs: { title: "Answers from your documents", text: "Upload your price list, FAQs and policies. The agent answers in Arabic or English, with sources." },
      bookings: { title: "Books appointments", text: "Checks your hours and free slots, then books, reschedules or cancels." },
      invoices: { title: "VAT-ready invoices", text: "Creates a clear invoice PDF with 15% VAT, in seconds." },
      human: { title: "Human when it matters", text: "Hands the chat to your team when a customer needs a person." },
    },
  },
  auth: {
    panelTitle: "Your business, answering",
    points: {
      lang: { title: "Arabic & English", text: "Answers customers in their language, from your own documents." },
      act: { title: "Agents that act", text: "Books appointments, creates VAT invoices, captures leads." },
      private: { title: "Private by design", text: "Each business's data is fully isolated from every other." },
    },
    footerNote: "© Wakeel AI · Built for businesses in Saudi Arabia and the Gulf",
    email: "Email",
    workEmail: "Work email",
    password: "Password",
    login: {
      title: "Welcome back",
      subtitle: "Log in to manage your AI agents and your team.",
      submit: "Log in",
      newHere: "New to Wakeel?",
      createAccount: "Create a business account",
    },
    register: {
      title: "Create your business",
      subtitle: "Free to start. You'll be the owner and can invite your team next.",
      businessName: "Business name",
      businessPlaceholder: "Al Noor Dental Clinic",
      yourName: "Your name",
      namePlaceholder: "Sara Al-Qahtani",
      passwordHint: "At least 8 characters.",
      submit: "Create account",
      haveAccount: "Already have an account?",
    },
  },
  nav: {
    team: "Team",
    knowledge: "Knowledge",
    agents: "Agents",
    inbox: "Inbox",
    bookings: "Bookings",
    invoices: "Invoices",
    business: "Business",
    menu: "Menu",
  },
  greeting: {
    morning: "Good morning",
    afternoon: "Good afternoon",
    evening: "Good evening",
    hello: "{{greeting}}, {{name}}",
  },
  roles: {
    owner: { label: "Owner", plural: "Owners", can: "Everything, including adding your team" },
    manager: { label: "Manager", plural: "Managers", can: "Day-to-day work: knowledge, bookings, invoices" },
    reviewer: { label: "Reviewer", plural: "Reviewers", can: "View, and approve AI actions" },
  },
  team: {
    title: "Team",
    subtitle: "The people who can manage {{business}}'s AI agents.",
    total: "Team members",
    members: "Members",
    count_one: "{{count}} member",
    count_other: "{{count}} members",
    onlyVisible: "Only visible to {{business}}",
    youAre: "You're a {{role}}",
    onlyOwner: "{{can}}. Only the owner can add team members.",
    add: {
      title: "Add a team member",
      subtitle: "They join your business only.",
      name: "Name",
      namePlaceholder: "Huda Al-Harbi",
      email: "Email",
      role: "Role",
      password: "Temporary password",
      passwordHint: "At least 8 characters. Share it privately.",
      submit: "Add member",
      done: "{{name}} added as {{role}}. Share the password with them; they can log in now.",
    },
  },
  status: {
    title: "System status",
    refresh: "Refresh",
    checking: "Checking…",
    api: "API",
    ai: "AI",
    database: "Database",
    unreachable: "Can't reach the API",
  },
  // Messages for the API's error CODES. The API answers in English; we
  // translate by the stable `code`, never by matching the English sentence.
  errors: {
    invalid_credentials: "Email or password is incorrect",
    email_taken: "An account with this email already exists",
    unauthorized: "Please log in",
    forbidden: "You don't have permission to do this",
    bad_origin: "This request came from a website that isn't allowed",
    db_not_configured: "The database isn't connected on this server yet",
    network_error: "Can't reach the server. Is the API running?",
    validation_error: "Please check the highlighted fields",
    not_found: "Not found",
    unknown_error: "Something went wrong",
  },
  // Field errors, by the zod rule that failed (sent by the API as `rule`).
  validation: {
    required: "This field is required",
    too_small: "Must be at least {{minimum}} characters",
    too_big: "Must be at most {{maximum}} characters",
    invalid_email: "Enter a valid email",
    invalid: "This value isn't valid",
  },
} as const;
