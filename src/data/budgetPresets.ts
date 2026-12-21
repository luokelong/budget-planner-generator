import type { PaperSize, ThemeId } from '../types/print';

export type BudgetCadence = 'monthly' | 'weekly';
export type BudgetFramework = 'essentials' | 'zero-based' | '50-30-20';
export type BudgetFillMode = 'prefilled' | 'blank';
export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'NONE';
export type WeekCount = 1 | 2 | 3 | 4;
export type BudgetSectionKey = 'income' | 'fixed' | 'variable' | 'savings';

export interface BudgetLineItem {
  id: string;
  label: string;
  planned: string; // Stored as clean numeric string (e.g., "1450" or "") so editing is smooth
}

export interface BudgetFormState extends Record<string, unknown> {
  title: string;
  periodLabel: string;
  cadence: BudgetCadence;
  weekCount: WeekCount;
  weekStartDate: string; // YYYY-MM-DD
  framework: BudgetFramework;
  fillMode: BudgetFillMode;
  currency: CurrencyCode;
  showNotesSection: boolean;
  incomeItems: BudgetLineItem[];
  fixedItems: BudgetLineItem[];
  variableItems: BudgetLineItem[];
  savingsItems: BudgetLineItem[];
  paperSize: PaperSize;
  themeId: ThemeId;
}

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  label: string;
  shortLabel: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'USD', symbol: '$', label: 'USD ($)', shortLabel: 'USD' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)', shortLabel: 'EUR' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)', shortLabel: 'GBP' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$)', shortLabel: 'CAD' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)', shortLabel: 'AUD' },
  { code: 'NONE', symbol: '', label: 'None (Blank)', shortLabel: 'None' },
];

export interface FrameworkMeta {
  id: BudgetFramework;
  name: string;
  shortName: string;
  description: string;
  sectionTitles: Record<BudgetSectionKey, string>;
  remainingLabel: string;
}

export const FRAMEWORK_META: Record<BudgetFramework, FrameworkMeta> = {
  essentials: {
    id: 'essentials',
    name: 'Household Essentials',
    shortName: 'Essentials',
    description: 'Balanced income, fixed bills, everyday spending & savings',
    sectionTitles: {
      income: 'Income Sources',
      fixed: 'Fixed Bills & Housing',
      variable: 'Variable & Lifestyle',
      savings: 'Savings & Debt Payoff',
    },
    remainingLabel: 'Remaining Balance',
  },
  'zero-based': {
    id: 'zero-based',
    name: 'Zero-Based Budget',
    shortName: 'Zero-Based',
    description: 'Assign every dollar a job until remaining equals zero',
    sectionTitles: {
      income: 'Net Income',
      fixed: 'Essential Obligations',
      variable: 'Flexible Spending',
      savings: 'Savings, Sinking & Debt',
    },
    remainingLabel: 'Left to Assign',
  },
  '50-30-20': {
    id: '50-30-20',
    name: '50 / 30 / 20 Rule',
    shortName: '50/30/20',
    description: '50% Needs, 30% Wants & 20% Savings / Debt targets',
    sectionTitles: {
      income: 'Take-Home Income',
      fixed: '50% Needs & Bills',
      variable: '30% Wants & Lifestyle',
      savings: '20% Savings & Debt',
    },
    remainingLabel: 'Unallocated Funds',
  },
};

export const SECTION_LIMITS: Record<BudgetCadence, Record<BudgetSectionKey, number>> = {
  monthly: {
    income: 4,
    fixed: 8,
    variable: 8,
    savings: 5,
  },
  weekly: {
    income: 3,
    fixed: 5,
    variable: 6,
    savings: 3,
  },
};

export const TOOL_SLUG = 'budget-planner-generator';
export const TOOL_TITLE = 'Budget Planner Generator';
export const TOOL_SUBTITLE = 'Customize monthly/weekly periods, categories, amounts & themes';

export interface PresetItemsBundle {
  incomeItems: BudgetLineItem[];
  fixedItems: BudgetLineItem[];
  variableItems: BudgetLineItem[];
  savingsItems: BudgetLineItem[];
}

function makeItems(prefix: string, entries: Array<[string, string]>): BudgetLineItem[] {
  return entries.map(([label, planned], idx) => ({
    id: `${prefix}-${idx + 1}`,
    label,
    planned,
  }));
}

export function getPresetItems(
  framework: BudgetFramework,
  cadence: BudgetCadence
): PresetItemsBundle {
  if (cadence === 'weekly') {
    if (framework === '50-30-20') {
      return {
        incomeItems: makeItems('inc', [
          ['Weekly Paycheck', '1250'],
          ['Side Income / Bonus', '150'],
        ]),
        fixedItems: makeItems('fix', [
          ['Rent / Housing Reserve', '400'],
          ['Groceries & Staples', '145'],
          ['Utilities & Phone Share', '85'],
          ['Transit / Fuel', '70'],
        ]),
        variableItems: makeItems('var', [
          ['Dining & Coffee', '120'],
          ['Personal & Household', '110'],
          ['Entertainment & Social', '100'],
          ['Subscriptions / Misc', '90'],
        ]),
        savingsItems: makeItems('sav', [
          ['Emergency Fund', '140'],
          ['Investment / Retirement', '90'],
          ['Extra Debt Payment', '50'],
        ]),
      };
    }

    if (framework === 'zero-based') {
      return {
        incomeItems: makeItems('inc', [
          ['Weekly Take-Home Pay', '1200'],
          ['Rollover / Freelance', '100'],
        ]),
        fixedItems: makeItems('fix', [
          ['Housing Sinking Reserve', '425'],
          ['Utilities & Internet', '75'],
          ['Groceries Envelope', '160'],
          ['Gas & Commute', '65'],
        ]),
        variableItems: makeItems('var', [
          ['Dining Out & Treats', '95'],
          ['Household Supplies', '60'],
          ['Personal Spending', '85'],
          ['Activities & Kids', '70'],
        ]),
        savingsItems: makeItems('sav', [
          ['Emergency Savings', '125'],
          ['Annual Bills Sinking Fund', '75'],
          ['Debt Snowball', '65'],
        ]),
      };
    }

    // Weekly Household Essentials
    return {
      incomeItems: makeItems('inc', [
        ['Weekly Paycheck', '1250'],
        ['Other Income', '100'],
      ]),
      fixedItems: makeItems('fix', [
        ['Housing Reserve', '400'],
        ['Utilities / Phone Due', '90'],
        ['Insurance / Childcare', '110'],
        ['Debt Minimums', '65'],
      ]),
      variableItems: makeItems('var', [
        ['Groceries', '165'],
        ['Dining & Coffee', '85'],
        ['Gas & Transit', '60'],
        ['Household & Personal', '75'],
        ['Fun & Misc', '50'],
      ]),
      savingsItems: makeItems('sav', [
        ['Emergency Fund', '120'],
        ['Sinking Funds', '80'],
        ['Long-Term Savings', '50'],
      ]),
    };
  }

  // Monthly Presets
  if (framework === '50-30-20') {
    return {
      incomeItems: makeItems('inc', [
        ['Primary Take-Home Pay', '4800'],
        ['Secondary / Freelance', '600'],
      ]),
      fixedItems: makeItems('fix', [
        ['Rent / Mortgage', '1650'],
        ['Groceries & Essentials', '460'],
        ['Utilities & Internet', '230'],
        ['Health & Auto Insurance', '210'],
        ['Transportation & Fuel', '150'],
      ]),
      variableItems: makeItems('var', [
        ['Dining Out & Coffee', '360'],
        ['Shopping & Apparel', '320'],
        ['Streaming & Subscriptions', '95'],
        ['Entertainment & Hobbies', '285'],
        ['Travel & Weekend Fund', '360'],
        ['Personal Care & Wellness', '200'],
      ]),
      savingsItems: makeItems('sav', [
        ['Emergency Fund', '420'],
        ['Retirement / Index Funds', '400'],
        ['Extra Debt Payoff', '260'],
      ]),
    };
  }

  if (framework === 'zero-based') {
    return {
      incomeItems: makeItems('inc', [
        ['Paycheck 1 (Net)', '2600'],
        ['Paycheck 2 (Net)', '2600'],
        ['Side Income / Refunds', '200'],
      ]),
      fixedItems: makeItems('fix', [
        ['Rent / Mortgage', '1650'],
        ['Electricity & Gas', '145'],
        ['Water & Internet', '105'],
        ['Phone Plan', '75'],
        ['Insurance & Healthcare', '235'],
        ['Car Payment & Transit', '320'],
      ]),
      variableItems: makeItems('var', [
        ['Groceries', '550'],
        ['Dining & Coffee', '260'],
        ['Household & Toiletries', '140'],
        ['Personal & Clothing', '180'],
        ['Subscriptions & Apps', '85'],
        ['Fun & Giving', '205'],
      ]),
      savingsItems: makeItems('sav', [
        ['Emergency Savings', '500'],
        ['Retirement Contribution', '450'],
        ['Car / Home Sinking Fund', '250'],
        ['Debt Payoff Target', '250'],
      ]),
    };
  }

  // Monthly Household Essentials (default)
  return {
    incomeItems: makeItems('inc', [
      ['Primary Salary (Net)', '4600'],
      ['Side Income / Freelance', '600'],
      ['Other / Reimbursements', '200'],
    ]),
    fixedItems: makeItems('fix', [
      ['Rent / Mortgage', '1650'],
      ['Utilities & Electric', '165'],
      ['Internet & Mobile', '125'],
      ['Insurance (Auto / Health)', '240'],
      ['Subscriptions & Memberships', '75'],
      ['Loan / Debt Minimums', '260'],
    ]),
    variableItems: makeItems('var', [
      ['Groceries & Market', '560'],
      ['Dining Out & Coffee', '260'],
      ['Gas & Transportation', '190'],
      ['Household & Personal Care', '150'],
      ['Entertainment & Family', '175'],
      ['Miscellaneous Buffer', '100'],
    ]),
    savingsItems: makeItems('sav', [
      ['Emergency Fund', '500'],
      ['Retirement / Investing', '450'],
      ['Vacation & Sinking Funds', '300'],
      ['Extra Debt Payoff', '200'],
    ]),
  };
}

export function getDefaultMonthLabel(): string {
  const now = new Date();
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  return `${months[now.getMonth()]} ${now.getFullYear()}`;
}

export function getDefaultMondayIso(): string {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, '0');
  const d = String(monday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultBudgetState(): BudgetFormState {
  const preset = getPresetItems('essentials', 'monthly');
  return {
    title: 'Monthly Budget Planner',
    periodLabel: getDefaultMonthLabel(),
    cadence: 'monthly',
    weekCount: 4,
    weekStartDate: getDefaultMondayIso(),
    framework: 'essentials',
    fillMode: 'prefilled',
    currency: 'USD',
    showNotesSection: true,
    ...preset,
    paperSize: 'letter',
    themeId: 'ink-saver',
  };
}

export function parseAmount(raw: string): number {
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function sanitizeAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) {
    return parts[0].slice(0, 8);
  }
  return `${parts[0].slice(0, 8)}.${parts[1].slice(0, 2)}`;
}

export function getCurrencySymbol(code: CurrencyCode): string {
  return CURRENCY_OPTIONS.find((opt) => opt.code === code)?.symbol ?? '$';
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const symbol = getCurrencySymbol(currency);
  const isNegative = amount < -0.005;
  const absVal = Math.abs(amount);
  const hasCents = Math.abs(absVal - Math.round(absVal)) > 0.005;
  const formattedNumber = absVal.toLocaleString('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? '-' : ''}${symbol}${formattedNumber}`;
}

export function formatItemPlanned(raw: string, currency: CurrencyCode): string {
  if (!raw.trim()) return '';
  const num = parseAmount(raw);
  return formatMoney(num, currency);
}

export interface BudgetSummaryMetrics {
  totalIncome: number;
  totalFixed: number;
  totalVariable: number;
  totalSavings: number;
  totalAllocated: number;
  remaining: number;
  fixedPct: number;
  variablePct: number;
  savingsPct: number;
  targetNeeds: number;
  targetWants: number;
  targetSavings: number;
}

export function computeBudgetMetrics(state: {
  incomeItems: BudgetLineItem[];
  fixedItems: BudgetLineItem[];
  variableItems: BudgetLineItem[];
  savingsItems: BudgetLineItem[];
}): BudgetSummaryMetrics {
  const sum = (items: BudgetLineItem[]) =>
    items.reduce((acc, item) => acc + parseAmount(item.planned), 0);

  const totalIncome = sum(state.incomeItems);
  const totalFixed = sum(state.fixedItems);
  const totalVariable = sum(state.variableItems);
  const totalSavings = sum(state.savingsItems);
  const totalAllocated = totalFixed + totalVariable + totalSavings;
  const remaining = totalIncome - totalAllocated;

  const pct = (part: number) =>
    totalIncome > 0 ? Math.round((part / totalIncome) * 100) : 0;

  return {
    totalIncome,
    totalFixed,
    totalVariable,
    totalSavings,
    totalAllocated,
    remaining,
    fixedPct: pct(totalFixed),
    variablePct: pct(totalVariable),
    savingsPct: pct(totalSavings),
    targetNeeds: totalIncome * 0.5,
    targetWants: totalIncome * 0.3,
    targetSavings: totalIncome * 0.2,
  };
}

export interface WeeklyPageDescriptor {
  weekNumber: number;
  rangeLabel: string;
  days: Array<{ shortDay: string; shortDate: string }>;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseIsoLocalDate(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) {
    return new Date();
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export function buildWeeklyDescriptors(
  startDateIso: string,
  weekCount: WeekCount
): WeeklyPageDescriptor[] {
  const base = parseIsoLocalDate(startDateIso);
  const pages: WeeklyPageDescriptor[] = [];

  for (let w = 0; w < weekCount; w += 1) {
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate() + w * 7);
    const end = new Date(base.getFullYear(), base.getMonth(), base.getDate() + w * 7 + 6);

    const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
    const rangeLabel = sameMonth
      ? `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`
      : `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} – ${SHORT_MONTHS[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;

    const days: Array<{ shortDay: string; shortDate: string }> = [];
    for (let dOffset = 0; dOffset < 7; dOffset += 1) {
      const cur = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + dOffset
      );
      days.push({
        shortDay: SHORT_WEEKDAYS[cur.getDay()],
        shortDate: `${SHORT_MONTHS[cur.getMonth()]} ${cur.getDate()}`,
      });
    }

    pages.push({
      weekNumber: w + 1,
      rangeLabel,
      days,
    });
  }

  return pages;
}
