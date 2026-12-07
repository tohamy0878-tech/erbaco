import type { BusinessActivityType, Locale } from "@/types/erp";

export interface ErpDictionary {
  meta: {
    appName: string;
    appSubtitle: string;
    phaseBadge: string;
    direction: "rtl" | "ltr";
    switchLanguageLabel: string;
  };
  nav: {
    overview: string;
    companies: string;
    chartOfAccounts: string;
    fiscalPeriods: string;
    generalLedger: string;
    partners: string;
    costCenters: string;
    projectsAndEvents: string;
    financialStatements: string;
    databaseInspector: string;
    signIn: string;
    signOut: string;
  };
  businessActivities: Record<BusinessActivityType, string>;
  companySwitcher: {
    label: string;
    noCompaniesConfigured: string;
    awaitingDatabaseConnection: string;
    baseCurrency: string;
    reportingCurrency: string;
    role: string;
  };
  systemStatus: {
    heroTitle: string;
    heroDescription: string;
    envSectionTitle: string;
    envValidBadge: string;
    envMissingBadge: string;
    dbSectionTitle: string;
    dbNotConnectedBadge: string;
    dbConnectedBadge: string;
    dbHonestDisclaimer: string;
    connectionRequirementsTitle: string;
    connectionStep1: string;
    connectionStep2: string;
    connectionStep3: string;
    authSectionTitle: string;
    authUnconfiguredDesc: string;
    authReadyDesc: string;
    modulesSectionTitle: string;
    modulesSectionSubtitle: string;
    accountingRulesTitle: string;
    ruleDoubleEntry: string;
    ruleMultiCompanyRls: string;
    ruleMultiCurrency: string;
    ruleZeroFakeData: string;
  };
  modules: {
    coa: {
      title: string;
      description: string;
      capabilities: string[];
    };
    fiscal: {
      title: string;
      description: string;
      capabilities: string[];
    };
    gl: {
      title: string;
      description: string;
      capabilities: string[];
    };
    partners: {
      title: string;
      description: string;
      capabilities: string[];
    };
    costCenters: {
      title: string;
      description: string;
      capabilities: string[];
    };
    projects: {
      title: string;
      description: string;
      capabilities: string[];
    };
    statements: {
      title: string;
      description: string;
      capabilities: string[];
    };
  };
  analyticsEmptyState: {
    title: string;
    subtitle: string;
    strictRuleNotice: string;
  };
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    signInButton: string;
    signingInButton: string;
    missingCredentialsWarning: string;
    backToWorkspace: string;
  };
}

export const dictionaries: Record<Locale, ErpDictionary> = {
  ar: {
    meta: {
      appName: "منظومة الإدارة المالية والمحاسبية متعددة الشركات",
      appSubtitle:
        "نظام تخطيط موارد المؤسسات المالية (Multi-Company Financial ERP) — عربي / English",
      phaseBadge: "المرحلة الأولى — التأسيس وفحص قاعدة البيانات",
      direction: "rtl",
      switchLanguageLabel: "English (LTR)",
    },
    nav: {
      overview: "لوحة القيادة والتأسيس",
      companies: "الشركات والكيانات القانونية",
      chartOfAccounts: "دليل الحسابات (COA)",
      fiscalPeriods: "السنوات والفترات المالية",
      generalLedger: "الأستاذ العام وقيود اليومية",
      partners: "العملاء والموردون (AR/AP)",
      costCenters: "مراكز التكلفة",
      projectsAndEvents: "المشاريع والفعاليات والتصنيع",
      financialStatements: "القوائم والتقارير المالية",
      databaseInspector: "فحص قاعدة البيانات (SQL)",
      signIn: "تسجيل الدخول",
      signOut: "تسجيل الخروج",
    },
    businessActivities: {
      services: "الخدمات والاستشارات",
      trading: "التجارة والتوريدات",
      manufacturing: "التصنيع والإنتاج",
      projects: "المقاولات والمشاريع",
      events: "إدارة الفعاليات والمعارض",
    },
    companySwitcher: {
      label: "الكيان القانوني النشط",
      noCompaniesConfigured: "لا توجد شركات محملة حالياً",
      awaitingDatabaseConnection: "بانتظار ربط قاعدة بيانات Supabase",
      baseCurrency: "العملة الأساسية",
      reportingCurrency: "عملة التقارير",
      role: "الصلاحية",
    },
    systemStatus: {
      heroTitle: "البنية التحتية للمنظومة المحاسبية متعددة الشركات",
      heroDescription:
        "تم تهيئة المشروع باستخدام Next.js App Router وTypeScript الصارم وSupabase SSR مع دعم كامل للغتين العربية (RTL) والإنجليزية (LTR) وعزل تام للبيانات المالية لكل شركة مستقلة.",
      envSectionTitle: "حالة التحقق من متغيرات البيئة (Zod Validation)",
      envValidBadge: "تم التحقق بنجاح",
      envMissingBadge: "يتطلب إعداد بيانات الاتصال",
      dbSectionTitle: "حالة فحص قاعدة البيانات (Read-Only SQL Inspection)",
      dbNotConnectedBadge: "غير متصل — بيانات الاعتماد غير متوفرة",
      dbConnectedBadge: "متصل وتم الفحص",
      dbHonestDisclaimer:
        "التزاماً بقواعد الهندسة المالية الصارمة: لم يتم افتراض أو اختلاق أي جداول أو بيانات مالية وهمية. يجب تزويد بيانات اتصال Supabase في ملف `.env.local` لتنفيذ الفحص الفعلي.",
      connectionRequirementsTitle: "متطلبات الربط الفعلي بقاعدة بيانات Supabase",
      connectionStep1:
        "1. انسخ الملف `.env.example` إلى `.env.local` في المجلد الرئيسي للمشروع.",
      connectionStep2:
        "2. أضف قيم `NEXT_PUBLIC_SUPABASE_URL` و `NEXT_PUBLIC_SUPABASE_ANON_KEY` و `DATABASE_URL` من لوحة تحكم Supabase.",
      connectionStep3:
        "3. نفّذ الأمر `npm run db:inspect` أو شغّل الملف `scripts/inspect-database.sql` داخل Supabase SQL Editor.",
      authSectionTitle: "البنية التحتية للمصادقة والصلاحيات (Supabase SSR Auth)",
      authUnconfiguredDesc:
        "عميل المصادقة جاهز للعمل في وضع الحماية المرنة (Resilient Mode) دون افتراض وجود جداول مسبقة حتى يتم ربط قاعدة البيانات.",
      authReadyDesc:
        "اتصال Supabase SSR مهيأ وجاهز للتحقق من الجلسات وصلاحيات الشركات.",
      modulesSectionTitle: "الوحدات المحاسبية والمالية الأساسية لكل شركة مستقلة",
      modulesSectionSubtitle:
        "تعمل كل شركة بكيان قانوني مستقل مع دليل حسابات، سنوات مالية، عملات، ومراكز تكلفة خاصة بها.",
      accountingRulesTitle: "الضوابط المحاسبية والأمنية المطبقة برمجياً",
      ruleDoubleEntry:
        "القيد المزدوج الصارم: مجموع المدين يساوي مجموع الدائن (SUM(Debit) = SUM(Credit)) بدقة NUMERIC(19,4).",
      ruleMultiCompanyRls:
        "عزل الشركات (Multi-Tenant RLS): كل سجل مرتبط بـ company_id مع التحقق من صلاحيات المستخدم في كل شركة.",
      ruleMultiCurrency:
        "تعدد العملات: حفظ عملة المعاملة وسعر الصرف والعملة الأساسية وعملة التقارير لكل سطر قيد.",
      ruleZeroFakeData:
        "منع البيانات الوهمية: جميع الأرصدة والقوائم المالية تُشتق حصرياً من القيود المرحلة فعلياً.",
    },
    modules: {
      coa: {
        title: "دليل الحسابات الهرمي (Chart of Accounts)",
        description:
          "شجرة حسابات متعددة المستويات خاصة بكل شركة، تدعم الحسابات الرئيسية (تحكم) والحسابات الفرعية القابلة للترحيل.",
        capabilities: [
          "تصنيف الأصول، الالتزامات، حقوق الملكية، الإيرادات، تكلفة المبيعات، والمصروفات",
          "تسمية ثنائية اللغة (عربي / إنجليزي) مع تحديد الطبيعة (مدين / دائن)",
          "قوالب جاهزة لأنشطة الخدمات، التجارة، التصنيع، المشاريع، والفعاليات",
        ],
      },
      fiscal: {
        title: "السنوات والفترات المحاسبية (Fiscal Periods)",
        description:
          "إدارة التقويم المالي لكل شركة بشكل مستقل مع حالات الفترات (مفتوحة، إغلاق مبدئي، إغلاق نهائي).",
        capabilities: [
          "منع الترحيل في الفترات المغلقة على مستوى قاعدة البيانات",
          "فترات التسويات الجردية وإغلاق نهاية السنة المالية تلقائياً",
          "ترحيل صافي الربح أو الخسارة إلى حساب الأرباح المبقاة",
        ],
      },
      gl: {
        title: "الأستاذ العام وقيود اليومية (General Ledger)",
        description:
          "محرك قيود اليومية المزدوجة مع دورة اعتماد متكاملة (مسودة، بانتظار الاعتماد، مرحّل، معكوس).",
        capabilities: [
          "تحقق فوري عبر Zod وPostgreSQL من توازن القيد قبل الترحيل",
          "عدم قابلية تعديل أو حذف القيود المرحّلة (المعالجة عبر قيود عكسية فقط)",
          "ربط كل سطر قيد بمركز تكلفة، مشروع/فعالية، وعميل أو مورد",
        ],
      },
      partners: {
        title: "العملاء والموردون والذمم (AR & AP)",
        description:
          "سجلات مستقلة للعملاء والموردين لكل شركة مع الحدود الائتمانية، الرقم الضريبي، وأعمار الديون.",
        capabilities: [
          "ربط تلقائي بحسابات مراقبة الذمم المدينة والدائنة في دليل الحسابات",
          "دعم ضريبة القيمة المضافة (VAT) وضريبة الاستقطاع",
          "كشوف حسابات تفصيلية وتحليل أعمار الديون (Aging Analysis)",
        ],
      },
      costCenters: {
        title: "مراكز التكلفة والربحية (Cost Centers)",
        description:
          "هيكل هرمي لمراكز التكلفة لتوزيع المصروفات والإيرادات على الإدارات والفروع وخطوط الإنتاج.",
        capabilities: [
          "إلزامية تحديد مركز التكلفة لحسابات قائمة الدخل حسب سياسة الشركة",
          "تقارير مقارنة الأداء الفعلي بالموازنة التقديرية لكل مركز تكلفة",
          "تحليل الربحية حسب النشاط أو الفرع",
        ],
      },
      projects: {
        title: "المشاريع، الفعاليات، وأوامر التصنيع (Projects & Events)",
        description:
          "تتبع مالي دقيق للمشاريع الهندسية، العقود الخدمية، الفعاليات والمعارض، وأوامر التشغيل الصناعي.",
        capabilities: [
          "موازنة المشروع، قيمة العقد، ونسبة الإنجاز (WIP)",
          "تتبع إيرادات الرعايات والتذاكر وتكاليف الموردين لكل فعالية",
          "قائمة دخل مستقلة لكل مشروع أو فعالية في الوقت الفعلي",
        ],
      },
      statements: {
        title: "القوائم المالية والتحليلات (Financial Statements)",
        description:
          "إصدار القوائم المالية الختامية بالعملة الأساسية أو عملة التقارير مع إمكانية التصفية حسب الفترة والمشروع.",
        capabilities: [
          "ميزان المراجعة بالمجاميع والأرصدة (Trial Balance)",
          "قائمة الدخل (الأرباح والخسائر) وقائمة المركز المالي (الميزانية العمومية)",
          "قائمة التدفقات النقدية ومؤشرات الأداء المالي عبر Recharts",
        ],
      },
    },
    analyticsEmptyState: {
      title: "لوحة التحليلات المالية والقوائم الختامية (Recharts)",
      subtitle:
        "مكون الرسوم البيانية المالية مهيأ وجاهز لعرض التدفقات النقدية، هيكل الإيرادات والمصروفات، وربحية المشاريع فور ربط قاعدة البيانات وترحيل القيود.",
      strictRuleNotice:
        "تنبيه معماري: التزاماً بعدم عرض أي أرقام مالية وهمية أو افتراضية، لا يتم رسم منحنيات مالية إلا من واقع أرصدة الأستاذ العام الفعلية.",
    },
    auth: {
      loginTitle: "تسجيل الدخول إلى المنظومة المالية",
      loginSubtitle:
        "أدخل بيانات حسابك للوصول إلى الشركات والكيانات القانونية المصرح لك بإدارتها.",
      emailLabel: "البريد الإلكتروني المهني",
      emailPlaceholder: "accountant@company.com",
      passwordLabel: "كلمة المرور",
      signInButton: "تسجيل الدخول الآمن",
      signingInButton: "جاري التحقق من الهوية...",
      missingCredentialsWarning:
        "تنبيه: لم يتم ضبط متغيرات NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_ANON_KEY في ملف .env.local بعد.",
      backToWorkspace: "العودة إلى لوحة التأسيس والفحص",
    },
  },
  en: {
    meta: {
      appName: "Multi-Company Accounting & Financial Management ERP",
      appSubtitle:
        "Enterprise Legal-Entity Financial Suite — English (LTR) & العربية (RTL)",
      phaseBadge: "Phase 1 — Foundation & Database Inspection",
      direction: "ltr",
      switchLanguageLabel: "العربية (RTL)",
    },
    nav: {
      overview: "Architecture & Status",
      companies: "Legal Entities & Companies",
      chartOfAccounts: "Chart of Accounts (COA)",
      fiscalPeriods: "Fiscal Years & Periods",
      generalLedger: "General Ledger & Journals",
      partners: "Customers & Suppliers (AR/AP)",
      costCenters: "Cost Centers",
      projectsAndEvents: "Projects, Events & Mfg",
      financialStatements: "Financial Statements",
      databaseInspector: "SQL Database Inspector",
      signIn: "Sign In",
      signOut: "Sign Out",
    },
    businessActivities: {
      services: "Professional Services",
      trading: "Trading & Distribution",
      manufacturing: "Manufacturing & Production",
      projects: "Projects & Contracting",
      events: "Events & Exhibitions",
    },
    companySwitcher: {
      label: "Active Legal Entity",
      noCompaniesConfigured: "No companies loaded",
      awaitingDatabaseConnection: "Awaiting Supabase DB Connection",
      baseCurrency: "Base Currency",
      reportingCurrency: "Reporting Currency",
      role: "Role",
    },
    systemStatus: {
      heroTitle: "Multi-Company Financial ERP Foundation",
      heroDescription:
        "Initialized with Next.js App Router, strict TypeScript, Tailwind CSS, shadcn/ui, and Supabase SSR with native Arabic (RTL) and English (LTR) support and strict legal-entity ledger isolation.",
      envSectionTitle: "Environment Variable Validation Status (Zod)",
      envValidBadge: "Validated",
      envMissingBadge: "Action Required: Configure Credentials",
      dbSectionTitle: "Read-Only Database Inspection Status",
      dbNotConnectedBadge: "Not Connected — Credentials Missing",
      dbConnectedBadge: "Connected & Inspected",
      dbHonestDisclaimer:
        "Strict Financial Integrity Rule: No database inspection results or financial figures have been fabricated. Populate `.env.local` with your Supabase credentials to execute live catalog inspection.",
      connectionRequirementsTitle: "Exact Supabase Connection Requirements",
      connectionStep1:
        "1. Copy `.env.example` to `.env.local` in the workspace root (`d:\\aco erb\\.env.local`).",
      connectionStep2:
        "2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `DATABASE_URL` from your Supabase Dashboard.",
      connectionStep3:
        "3. Run `npm run db:inspect` or execute `scripts/inspect-database.sql` in the Supabase SQL Editor.",
      authSectionTitle: "Authentication & Multi-Company Access Infrastructure",
      authUnconfiguredDesc:
        "Supabase SSR authentication is operating in resilient pre-schema mode without assuming ERP tables exist yet.",
      authReadyDesc:
        "Supabase SSR session management is configured and ready to resolve user memberships.",
      modulesSectionTitle: "Per-Company Isolated Accounting & ERP Modules",
      modulesSectionSubtitle:
        "Each legally independent company maintains its own Chart of Accounts, Fiscal Calendar, General Ledger, Cost Centers, Projects, and Reporting Currency.",
      accountingRulesTitle: "Enforced Architectural & Financial Invariants",
      ruleDoubleEntry:
        "Strict Double-Entry Invariant: SUM(Debit) = SUM(Credit) enforced via Zod and PostgreSQL NUMERIC(19,4) constraints.",
      ruleMultiCompanyRls:
        "Multi-Company RLS Isolation: Every financial record is partitioned by company_id and guarded by Row-Level Security.",
      ruleMultiCurrency:
        "Multi-Currency Ledger: Every journal line stores transaction currency, exchange rate, functional amount, and reporting amount.",
      ruleZeroFakeData:
        "Zero Placeholder Financial Math: All financial statements and charts derive strictly from posted General Ledger entries.",
    },
    modules: {
      coa: {
        title: "Hierarchical Chart of Accounts (COA)",
        description:
          "Company-specific multi-level account tree supporting header control accounts and leaf postable ledger accounts.",
        capabilities: [
          "Asset, Liability, Equity, Revenue, COGS, and Expense classifications",
          "Bilingual account names (AR/EN) with strict normal balance (Debit/Credit)",
          "Industry templates for Services, Trading, Manufacturing, Projects & Events",
        ],
      },
      fiscal: {
        title: "Fiscal Years & Accounting Periods",
        description:
          "Independent fiscal calendars per company with Open, Soft-Closed, and Permanently Locked period states.",
        capabilities: [
          "Database-level period lock enforcement preventing backdated mutations",
          "Adjustment periods and automated year-end retained earnings closing",
          "Multi-entity staggered fiscal year support",
        ],
      },
      gl: {
        title: "General Ledger & Journal Workstation",
        description:
          "Immutable double-entry journal engine with Draft, Pending Approval, Posted, and Reversed lifecycle.",
        capabilities: [
          "Zod & PL/pgSQL validation ensuring balanced debits and credits",
          "Immutable audit trail: posted entries can only be adjusted via reversals",
          "Dimensional tagging per line: Cost Center, Project/Event, Customer/Supplier",
        ],
      },
      partners: {
        title: "Customers (AR) & Suppliers (AP)",
        description:
          "Per-company customer and vendor master records with tax registrations, credit limits, and aging schedules.",
        capabilities: [
          "Direct integration with AR and AP sub-ledger control accounts",
          "VAT / Tax registration and withholding tax support",
          "Real-time partner statements and 30/60/90+ day aging buckets",
        ],
      },
      costCenters: {
        title: "Cost Centers & Profit Centers",
        description:
          "Hierarchical departmental, branch, and production line cost allocation dimensions.",
        capabilities: [
          "Mandatory cost center rules on P&L accounts per company policy",
          "Budget vs. actual variance tracking across departments",
          "Cross-functional profitability reporting",
        ],
      },
      projects: {
        title: "Projects, Events & Manufacturing Orders",
        description:
          "Dedicated financial tracking for client contracts, exhibitions/events, and manufacturing work orders.",
        capabilities: [
          "Contract value, baseline budget, and Work-in-Progress (WIP) tracking",
          "Event sponsorship/ticketing revenue vs. vendor commitment tracking",
          "Real-time per-project and per-event Profit & Loss statements",
        ],
      },
      statements: {
        title: "Financial Statements & Executive Analytics",
        description:
          "GAAP/IFRS financial statements generated in functional or reporting currency across any period.",
        capabilities: [
          "Trial Balance (Opening, Period Movement, Closing)",
          "Income Statement (P&L) & Balance Sheet (Statement of Financial Position)",
          "Cash Flow Statement & Recharts analytical drill-downs",
        ],
      },
    },
    analyticsEmptyState: {
      title: "Financial Analytics & Statements Engine (Recharts)",
      subtitle:
        "The Recharts analytical engine is configured to visualize cash flow velocity, revenue/expense composition, and project profitability once a database is connected and journals are posted.",
      strictRuleNotice:
        "Architectural Guarantee: In compliance with strict financial engineering rules, no synthetic or placeholder financial calculations are rendered.",
    },
    auth: {
      loginTitle: "Sign In to Financial ERP",
      loginSubtitle:
        "Authenticate with your corporate credentials to access your authorized legal entities.",
      emailLabel: "Work Email Address",
      emailPlaceholder: "accountant@company.com",
      passwordLabel: "Password",
      signInButton: "Sign In Securely",
      signingInButton: "Authenticating...",
      missingCredentialsWarning:
        "Notice: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not yet configured in .env.local.",
      backToWorkspace: "Back to Phase 1 Workspace Overview",
    },
  },
};
