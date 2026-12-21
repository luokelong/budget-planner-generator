import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Lock, Plus, Trash2 } from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { BudgetPlannerCanvas, THEME_OPTIONS } from './components/BudgetPlannerCanvas';
import type { HostContext, HostTier, PaperSize, ThemeId, ToastNotice } from './types/print';
import {
  CURRENCY_OPTIONS,
  FRAMEWORK_META,
  SECTION_LIMITS,
  TOOL_SLUG,
  TOOL_SUBTITLE,
  TOOL_TITLE,
  computeBudgetMetrics,
  createDefaultBudgetState,
  formatMoney,
  getCurrencySymbol,
  getPresetItems,
  sanitizeAmountInput,
  type BudgetCadence,
  type BudgetFillMode,
  type BudgetFormState,
  type BudgetFramework,
  type BudgetLineItem,
  type BudgetSectionKey,
  type CurrencyCode,
  type WeekCount,
} from './data/budgetPresets';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';

const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);

const DEFAULT_FORM_STATE: BudgetFormState = createDefaultBudgetState();

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));
const VALID_CURRENCIES = new Set<CurrencyCode>(CURRENCY_OPTIONS.map((option) => option.code));
const VALID_FRAMEWORKS = new Set<BudgetFramework>(['essentials', 'zero-based', '50-30-20']);

function sanitizeLineItems(
  raw: unknown,
  fallback: BudgetLineItem[],
  maxItems: number,
  prefix: string
): BudgetLineItem[] {
  if (!Array.isArray(raw)) {
    return fallback;
  }
  const cleaned: BudgetLineItem[] = [];
  for (let i = 0; i < raw.length && cleaned.length < maxItems; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const id =
      typeof rec.id === 'string' && rec.id.trim().length > 0
        ? rec.id.slice(0, 32)
        : `${prefix}-${cleaned.length + 1}`;
    const label = typeof rec.label === 'string' ? rec.label.slice(0, 40) : '';
    const planned =
      typeof rec.planned === 'string' ? sanitizeAmountInput(rec.planned) : '';
    cleaned.push({ id, label, planned });
  }
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: BudgetFormState
): BudgetFormState {
  const title =
    typeof raw.title === 'string' ? raw.title.slice(0, 70) : defaults.title;
  const periodLabel =
    typeof raw.periodLabel === 'string'
      ? raw.periodLabel.slice(0, 60)
      : defaults.periodLabel;
  const cadence: BudgetCadence =
    raw.cadence === 'monthly' || raw.cadence === 'weekly'
      ? raw.cadence
      : defaults.cadence;
  const weekCount: WeekCount =
    raw.weekCount === 1 ||
    raw.weekCount === 2 ||
    raw.weekCount === 3 ||
    raw.weekCount === 4
      ? raw.weekCount
      : defaults.weekCount;
  const weekStartDate =
    typeof raw.weekStartDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(raw.weekStartDate)
      ? raw.weekStartDate
      : defaults.weekStartDate;
  const framework: BudgetFramework =
    typeof raw.framework === 'string' &&
    VALID_FRAMEWORKS.has(raw.framework as BudgetFramework)
      ? (raw.framework as BudgetFramework)
      : defaults.framework;
  const fillMode: BudgetFillMode =
    raw.fillMode === 'prefilled' || raw.fillMode === 'blank'
      ? raw.fillMode
      : defaults.fillMode;
  const currency: CurrencyCode =
    typeof raw.currency === 'string' &&
    VALID_CURRENCIES.has(raw.currency as CurrencyCode)
      ? (raw.currency as CurrencyCode)
      : defaults.currency;
  const showNotesSection =
    typeof raw.showNotesSection === 'boolean'
      ? raw.showNotesSection
      : defaults.showNotesSection;
  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;
  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  const incomeItems = sanitizeLineItems(raw.incomeItems, defaults.incomeItems, 4, 'inc');
  const fixedItems = sanitizeLineItems(raw.fixedItems, defaults.fixedItems, 8, 'fix');
  const variableItems = sanitizeLineItems(
    raw.variableItems,
    defaults.variableItems,
    8,
    'var'
  );
  const savingsItems = sanitizeLineItems(raw.savingsItems, defaults.savingsItems, 5, 'sav');

  return {
    title,
    periodLabel,
    cadence,
    weekCount,
    weekStartDate,
    framework,
    fillMode,
    currency,
    showNotesSection,
    incomeItems,
    fixedItems,
    variableItems,
    savingsItems,
    paperSize,
    themeId,
  };
}

function itemsMatchPreset(
  state: Pick<
    BudgetFormState,
    'incomeItems' | 'fixedItems' | 'variableItems' | 'savingsItems'
  >,
  framework: BudgetFramework,
  cadence: BudgetCadence
): boolean {
  const preset = getPresetItems(framework, cadence);
  const compare = (a: BudgetLineItem[], b: BudgetLineItem[]) =>
    a.length === b.length &&
    a.every((item, i) => item.label === b[i].label && item.planned === b[i].planned);
  return (
    compare(state.incomeItems, preset.incomeItems) &&
    compare(state.fixedItems, preset.fixedItems) &&
    compare(state.variableItems, preset.variableItems) &&
    compare(state.savingsItems, preset.savingsItems)
  );
}

function toSafeFilename(rawTitle: string): string {
  const slug = rawTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || TOOL_SLUG}.pdf`;
}

const SECTION_FIELD_MAP: Record<
  BudgetSectionKey,
  'incomeItems' | 'fixedItems' | 'variableItems' | 'savingsItems'
> = {
  income: 'incomeItems',
  fixed: 'fixedItems',
  variable: 'variableItems',
  savings: 'savingsItems',
};

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );
  const {
    title,
    periodLabel,
    cadence,
    weekCount,
    weekStartDate,
    framework,
    fillMode,
    currency,
    showNotesSection,
    incomeItems,
    fixedItems,
    variableItems,
    savingsItems,
    paperSize,
    themeId,
  } = formState;

  const pageCount = cadence === 'weekly' ? weekCount : 1;
  const [activeSection, setActiveSection] = useState<BudgetSectionKey>('fixed');

  const updateFormField = useCallback(
    <K extends keyof BudgetFormState>(field: K, value: BudgetFormState[K]) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  // Keep ref array trimmed cleanly when pageCount changes (null-filtering also guards export)
  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const handleCadenceChange = useCallback(
    (nextCadence: BudgetCadence) => {
      setFormState((prev) => {
        if (prev.cadence === nextCadence) return prev;
        const wasDefaultTitle =
          prev.title === 'Monthly Budget Planner' ||
          prev.title === 'Weekly Budget Planner';
        const nextTitle = wasDefaultTitle
          ? nextCadence === 'monthly'
            ? 'Monthly Budget Planner'
            : 'Weekly Budget Planner'
          : prev.title;

        // If user hasn't customized rows away from the preset, swap cleanly to matching cadence numbers
        const shouldSwapPreset = itemsMatchPreset(prev, prev.framework, prev.cadence);
        if (shouldSwapPreset) {
          const nextPreset = getPresetItems(prev.framework, nextCadence);
          return {
            ...prev,
            cadence: nextCadence,
            title: nextTitle,
            ...nextPreset,
          };
        }

        return {
          ...prev,
          cadence: nextCadence,
          title: nextTitle,
        };
      });
    },
    [setFormState]
  );

  const handleSelectFramework = useCallback(
    (nextFramework: BudgetFramework) => {
      setFormState((prev) => {
        const nextPreset = getPresetItems(nextFramework, prev.cadence);
        return {
          ...prev,
          framework: nextFramework,
          ...nextPreset,
        };
      });
      showToast({
        tone: 'info',
        title: `${FRAMEWORK_META[nextFramework].name} loaded`,
        detail: FRAMEWORK_META[nextFramework].description,
      });
    },
    [setFormState, showToast]
  );

  const handleUpdateItem = useCallback(
    (
      section: BudgetSectionKey,
      itemId: string,
      field: 'label' | 'planned',
      rawValue: string
    ) => {
      const listKey = SECTION_FIELD_MAP[section];
      const nextVal =
        field === 'planned' ? sanitizeAmountInput(rawValue) : rawValue.slice(0, 40);
      setFormState((prev) => ({
        ...prev,
        [listKey]: prev[listKey].map((item) =>
          item.id === itemId ? { ...item, [field]: nextVal } : item
        ),
      }));
    },
    [setFormState]
  );

  const handleAddItem = useCallback(
    (section: BudgetSectionKey) => {
      const listKey = SECTION_FIELD_MAP[section];
      const limit = SECTION_LIMITS[cadence][section];
      setFormState((prev) => {
        const current = prev[listKey];
        if (current.length >= limit) {
          return prev;
        }
        const nextItem: BudgetLineItem = {
          id: `${section}-${Date.now().toString(36)}-${current.length + 1}`,
          label: 'New Category',
          planned: '',
        };
        return {
          ...prev,
          [listKey]: [...current, nextItem],
        };
      });
    },
    [cadence, setFormState]
  );

  const handleRemoveItem = useCallback(
    (section: BudgetSectionKey, itemId: string) => {
      const listKey = SECTION_FIELD_MAP[section];
      setFormState((prev) => {
        const current = prev[listKey];
        if (current.length <= 1) {
          return prev;
        }
        return {
          ...prev,
          [listKey]: current.filter((item) => item.id !== itemId),
        };
      });
    },
    [setFormState]
  );

  const handleReset = useCallback(() => {
    setFormState(createDefaultBudgetState());
    showToast({
      tone: 'info',
      title: 'Workspace reset',
      detail: 'Restored Monthly Household Essentials defaults, US Letter size, and Ink Saver theme.',
    });
  }, [setFormState, showToast]);

  const paper = PAPER_CONFIGS[paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const limits = SECTION_LIMITS[cadence];
  const visibleMetrics = useMemo(
    () =>
      computeBudgetMetrics({
        incomeItems: incomeItems.slice(0, limits.income),
        fixedItems: fixedItems.slice(0, limits.fixed),
        variableItems: variableItems.slice(0, limits.variable),
        savingsItems: savingsItems.slice(0, limits.savings),
      }),
    [incomeItems, fixedItems, variableItems, savingsItems, limits]
  );

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(title);
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    // Wait two frames so the loading spinner and disabled button paint before synchronous
    // SVG serialization or window.print() runs.
    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector sheets for export. Please try again.',
          });
          return;
        }

        // Native bridges may synchronously invoke __PRINTREADY_EXPORT_COMPLETE__ during exportSvgStream.
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector sheets found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Paper Size Selector (top bar across desktop & mobile) */}
        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('paperSize', sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const activeListKey = SECTION_FIELD_MAP[activeSection];
  const activeItems = formState[activeListKey];
  const activeSectionLimit = limits[activeSection];
  const activeSectionSubtotal =
    activeSection === 'income'
      ? visibleMetrics.totalIncome
      : activeSection === 'fixed'
        ? visibleMetrics.totalFixed
        : activeSection === 'variable'
          ? visibleMetrics.totalVariable
          : visibleMetrics.totalSavings;
  const currencySymbol = getCurrencySymbol(currency);

  const sectionTabs: Array<{ key: BudgetSectionKey; label: string }> = [
    { key: 'income', label: 'Income' },
    { key: 'fixed', label: framework === '50-30-20' ? 'Needs' : 'Fixed' },
    { key: 'variable', label: framework === '50-30-20' ? 'Wants' : 'Variable' },
    { key: 'savings', label: 'Savings' },
  ];

  const controls = (
    <>
      {/* 1. Plan & Period Setup */}
      <section aria-labelledby="section-plan" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-plan" className="text-xs font-semibold text-slate-900">
            1. Plan &amp; Period Setup
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        {/* Monthly / Weekly Segmented Toggle */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700">Budget Cadence</span>
          <div
            role="group"
            aria-label="Budget cadence"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {(
              [
                { id: 'monthly', label: 'Monthly · 1 Page' },
                { id: 'weekly', label: 'Weekly · 1–4 Pages' },
              ] as const
            ).map((opt) => {
              const selected = cadence === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleCadenceChange(opt.id)}
                  className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Weekly-Only Multi-Page & Start Date Controls */}
        {cadence === 'weekly' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">
                Weeks to Generate
              </span>
              <div
                role="group"
                aria-label="Weeks to generate"
                className="grid grid-cols-4 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
              >
                {([1, 2, 3, 4] as WeekCount[]).map((wk) => {
                  const selected = weekCount === wk;
                  return (
                    <button
                      key={wk}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateFormField('weekCount', wk)}
                      className={`min-h-[32px] rounded-lg text-xs font-semibold font-tabular transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                        selected
                          ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {wk}W
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="week-start-date"
                className="block text-xs font-medium text-slate-700"
              >
                Week 1 Start Date
              </label>
              <input
                id="week-start-date"
                type="date"
                value={weekStartDate}
                onChange={(e) => {
                  if (e.target.value) {
                    updateFormField('weekStartDate', e.target.value);
                  }
                }}
                className="w-full min-h-[40px] px-2.5 py-1.5 text-base lg:text-sm font-tabular text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
              />
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sheet-title" className="text-xs font-medium text-slate-700">
              Sheet Title
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {title.length}/70
            </span>
          </div>
          <input
            id="sheet-title"
            type="text"
            value={title}
            maxLength={70}
            onChange={(e) => updateFormField('title', e.target.value)}
            placeholder="Monthly Budget Planner"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sheet-period"
                className="text-xs font-medium text-slate-700"
              >
                Period / Subtitle
              </label>
              <span className="text-[11px] text-slate-400 font-mono font-tabular">
                {periodLabel.length}/60
              </span>
            </div>
            <input
              id="sheet-period"
              type="text"
              value={periodLabel}
              maxLength={60}
              onChange={(e) => updateFormField('periodLabel', e.target.value)}
              placeholder="January 2027"
              className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sheet-currency"
              className="block text-xs font-medium text-slate-700"
            >
              Currency
            </label>
            <select
              id="sheet-currency"
              value={currency}
              onChange={(e) => updateFormField('currency', e.target.value as CurrencyCode)}
              className="w-full min-h-[40px] px-2.5 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors cursor-pointer"
            >
              {CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 2. Budget Framework & Entry Mode */}
      <section aria-labelledby="section-framework" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-framework" className="text-xs font-semibold text-slate-900">
            2. Framework &amp; Entry Mode
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Quick presets
          </span>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700">
            Budgeting Preset
          </span>
          <div
            role="group"
            aria-label="Budgeting framework preset"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {(['essentials', 'zero-based', '50-30-20'] as BudgetFramework[]).map((fw) => {
              const selected = framework === fw;
              return (
                <button
                  key={fw}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectFramework(fw)}
                  className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {FRAMEWORK_META[fw].shortName}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 leading-snug">
            {FRAMEWORK_META[framework].description}
          </p>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700">
            Amount Display Mode
          </span>
          <div
            role="group"
            aria-label="Amount display mode"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {(
              [
                { id: 'prefilled', label: 'Pre-filled + Totals' },
                { id: 'blank', label: 'Blank Handwriting' },
              ] as const
            ).map((opt) => {
              const selected = fillMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateFormField('fillMode', opt.id)}
                  className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 pt-0.5 cursor-pointer select-none">
          <span className="text-xs font-medium text-slate-700">
            Include Goals &amp; Notes writing lines
          </span>
          <input
            type="checkbox"
            checked={showNotesSection}
            onChange={(e) => updateFormField('showNotesSection', e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-slate-900 accent-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          />
        </label>
      </section>

      <div className="border-t border-slate-100" />

      {/* 3. Categories & Planned Amounts */}
      <section aria-labelledby="section-categories" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-categories" className="text-xs font-semibold text-slate-900">
            3. Categories &amp; Amounts
          </h2>
          <span className="text-[11px] text-slate-500 font-tabular whitespace-nowrap">
            {Math.min(activeItems.length, activeSectionLimit)}/{activeSectionLimit} rows
          </span>
        </div>

        {/* Clean Unboxed Live Totals Summary */}
        <div className="grid grid-cols-3 gap-2 py-2.5 px-3 bg-slate-50 border border-slate-200/80 rounded-xl">
          <div className="min-w-0">
            <span className="block text-[10px] font-medium text-slate-500 truncate">
              Income
            </span>
            <span className="block text-xs font-semibold text-slate-900 font-tabular truncate mt-0.5">
              {formatMoney(visibleMetrics.totalIncome, currency)}
            </span>
          </div>
          <div className="min-w-0 border-l border-slate-200/80 pl-2">
            <span className="block text-[10px] font-medium text-slate-500 truncate">
              Planned
            </span>
            <span className="block text-xs font-semibold text-slate-900 font-tabular truncate mt-0.5">
              {formatMoney(visibleMetrics.totalAllocated, currency)}
            </span>
          </div>
          <div className="min-w-0 border-l border-slate-200/80 pl-2">
            <span className="block text-[10px] font-medium text-slate-500 truncate">
              {framework === 'zero-based' ? 'To Assign' : 'Remaining'}
            </span>
            <span
              className={`block text-xs font-semibold font-tabular truncate mt-0.5 ${
                visibleMetrics.remaining < 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {formatMoney(visibleMetrics.remaining, currency)}
            </span>
          </div>
        </div>

        {/* Section Selector Tabs */}
        <div
          role="tablist"
          aria-label="Budget sections"
          className="grid grid-cols-4 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
        >
          {sectionTabs.map((tab) => {
            const isSelected = activeSection === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveSection(tab.key)}
                className={`min-h-[30px] px-1.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeItems.length > activeSectionLimit ? (
          <p className="text-[11px] text-amber-800 leading-snug">
            Weekly sheets display up to {activeSectionLimit} rows in this section so the 7-day
            expense log fits on one page.
          </p>
        ) : null}

        {/* Line Item Rows */}
        <div className="space-y-2">
          {activeItems.slice(0, activeSectionLimit).map((item, idx) => (
            <div key={item.id} className="flex items-center gap-1.5">
              <input
                type="text"
                aria-label={`${activeSection} item ${idx + 1} name`}
                value={item.label}
                maxLength={40}
                onChange={(e) =>
                  handleUpdateItem(activeSection, item.id, 'label', e.target.value)
                }
                placeholder="Category name"
                className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-lg placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
              />
              <div className="relative w-[104px] shrink-0">
                {currencySymbol ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono"
                  >
                    {currencySymbol}
                  </span>
                ) : null}
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`${item.label || `Item ${idx + 1}`} planned amount`}
                  value={item.planned}
                  onChange={(e) =>
                    handleUpdateItem(activeSection, item.id, 'planned', e.target.value)
                  }
                  placeholder={fillMode === 'blank' ? 'Blank' : '0'}
                  className={`w-full min-h-[38px] ${
                    currencySymbol.length >= 3
                      ? 'pl-9'
                      : currencySymbol.length === 2
                        ? 'pl-7'
                        : currencySymbol.length === 1
                          ? 'pl-5'
                          : 'pl-2.5'
                  } pr-2 py-1.5 text-base lg:text-sm text-right font-tabular text-slate-900 bg-slate-50/70 border border-slate-300 rounded-lg placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors`}
                />
              </div>
              <button
                type="button"
                onClick={() => handleRemoveItem(activeSection, item.id)}
                disabled={activeItems.length <= 1}
                aria-label={`Remove ${item.label || 'row'}`}
                className="w-8 h-9 shrink-0 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => handleAddItem(activeSection)}
            disabled={activeItems.length >= activeSectionLimit}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-950 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {activeItems.length >= activeSectionLimit
                ? `Max ${activeSectionLimit} rows`
                : 'Add Category'}
            </span>
          </button>

          <span className="text-[11px] text-slate-500 font-tabular">
            Section subtotal:{' '}
            <strong className="font-semibold text-slate-900">
              {formatMoney(activeSectionSubtotal, currency)}
            </strong>
          </span>
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 4. Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            4. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                {/* Left Swatch Preview Tile */}
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/10 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Binder Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 24–32 lb (90–120 gsm) smooth paper
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% / Actual Size
          </strong>
          Disable &ldquo;Fit to Page&rdquo; in your PDF viewer so tabular columns, paid
          checkboxes, and row heights stay crisp and evenly spaced.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Binder-Ready 36 pt Margins
          </strong>
          Every sheet preserves a 0.5 in (12.7 mm) safe margin on all sides—ideal for 3-ring
          budget binders, clipboards, or disc-bound planners.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Smooth Pen-Friendly Paper
          </strong>
          Use 24–32 lb paper to prevent ink ghosting when tracking actual spending and daily
          expenses by hand, especially on multi-week packs.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle={TOOL_TITLE}
      toolSubtitle={TOOL_SUBTITLE}
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <BudgetPlannerCanvas
          title={title}
          periodLabel={periodLabel}
          cadence={cadence}
          weekCount={weekCount}
          weekStartDate={weekStartDate}
          framework={framework}
          fillMode={fillMode}
          currency={currency}
          showNotesSection={showNotesSection}
          incomeItems={incomeItems}
          fixedItems={fixedItems}
          variableItems={variableItems}
          savingsItems={savingsItems}
          paper={paper}
          themeId={themeId}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
