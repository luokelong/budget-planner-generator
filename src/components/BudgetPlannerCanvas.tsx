import React from 'react';
import type { HostTier, PaperConfig, ThemeId, ThemeOption } from '../types/print';
import {
  FRAMEWORK_META,
  SECTION_LIMITS,
  buildWeeklyDescriptors,
  computeBudgetMetrics,
  formatItemPlanned,
  formatMoney,
  type BudgetCadence,
  type BudgetFillMode,
  type BudgetFramework,
  type BudgetLineItem,
  type CurrencyCode,
  type WeekCount,
} from '../data/budgetPresets';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp monochrome ledger optimized for low-ink printing',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#737373]'],
  },
  {
    id: 'sage-ledger',
    name: 'Sage Ledger',
    description: 'Botanical sage accents on warm alabaster paper',
    isPro: true,
    swatchClasses: ['bg-[#FAFBF9]', 'bg-[#4A6B5D]', 'bg-[#1F2D27]'],
  },
  {
    id: 'editorial-terracotta',
    name: 'Editorial Terracotta',
    description: 'Warm parchment stationery with terracotta rules',
    isPro: true,
    swatchClasses: ['bg-[#FCF8F4]', 'bg-[#B85C42]', 'bg-[#2E221D]'],
  },
  {
    id: 'classic-navy',
    name: 'Classic Navy',
    description: 'Heritage navy double-rules, gold lines & serif titles',
    isPro: true,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#1B365D]', 'bg-[#9E7F47]'],
  },
];

interface ThemeVectorPalette {
  pageFill: string;
  headerBandFill: string | null;
  tintBandFill: string;
  accentFill: string;
  secondaryAccent: string;
  headingFill: string;
  bodyFill: string;
  mutedFill: string;
  ruleStroke: string;
  strongRuleStroke: string;
  writingGuideStroke: string;
  barNeeds: string;
  barWants: string;
  barSavings: string;
  titleFont: string;
  bodyFont: string;
  numFont: string;
}

const THEME_PALETTES: Record<ThemeId, ThemeVectorPalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    headerBandFill: null,
    tintBandFill: '#F5F6F7',
    accentFill: '#111111',
    secondaryAccent: '#52525B',
    headingFill: '#111111',
    bodyFill: '#1F2937',
    mutedFill: '#6B7280',
    ruleStroke: '#D4D4D8',
    strongRuleStroke: '#111111',
    writingGuideStroke: '#CBD5E1',
    barNeeds: '#1F2937',
    barWants: '#6B7280',
    barSavings: '#B4B9C2',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    numFont: '"Helvetica", Arial, sans-serif',
  },
  'sage-ledger': {
    pageFill: '#FAFBF9',
    headerBandFill: '#EDF3F0',
    tintBandFill: '#EDF3F0',
    accentFill: '#4A6B5D',
    secondaryAccent: '#6C8B7D',
    headingFill: '#1E2C26',
    bodyFill: '#2C3D36',
    mutedFill: '#5E7269',
    ruleStroke: '#D4DFD9',
    strongRuleStroke: '#4A6B5D',
    writingGuideStroke: '#C5D5CD',
    barNeeds: '#4A6B5D',
    barWants: '#7EA091',
    barSavings: '#B8CEC3',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    numFont: '"Helvetica", Arial, sans-serif',
  },
  'editorial-terracotta': {
    pageFill: '#FCF8F4',
    headerBandFill: null,
    tintBandFill: '#F4E9E1',
    accentFill: '#B85C42',
    secondaryAccent: '#8C624F',
    headingFill: '#2E221D',
    bodyFill: '#3F2F28',
    mutedFill: '#7D6357',
    ruleStroke: '#E4D4C8',
    strongRuleStroke: '#B85C42',
    writingGuideStroke: '#D8C3B5',
    barNeeds: '#B85C42',
    barWants: '#D48A73',
    barSavings: '#E5BFB1',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    numFont: '"Helvetica", Arial, sans-serif',
  },
  'classic-navy': {
    pageFill: '#FFFFFF',
    headerBandFill: null,
    tintBandFill: '#F2F5F9',
    accentFill: '#1B365D',
    secondaryAccent: '#9E7F47',
    headingFill: '#1B365D',
    bodyFill: '#223147',
    mutedFill: '#5B6D84',
    ruleStroke: '#D5DEE9',
    strongRuleStroke: '#1B365D',
    writingGuideStroke: '#C6D1E0',
    barNeeds: '#1B365D',
    barWants: '#5B7AA6',
    barSavings: '#9E7F47',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    numFont: '"Helvetica", Arial, sans-serif',
  },
};

function clampText(text: string, maxChars: number): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

export interface BudgetPlannerCanvasProps {
  title: string;
  periodLabel: string;
  cadence: BudgetCadence;
  weekCount: WeekCount;
  weekStartDate: string;
  framework: BudgetFramework;
  fillMode: BudgetFillMode;
  currency: CurrencyCode;
  showNotesSection: boolean;
  incomeItems: BudgetLineItem[];
  fixedItems: BudgetLineItem[];
  variableItems: BudgetLineItem[];
  savingsItems: BudgetLineItem[];
  paper: PaperConfig;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

interface SectionTableRenderProps {
  x: number;
  y: number;
  width: number;
  title: string;
  items: BudgetLineItem[];
  subtotal: number;
  rowHeight: number;
  showPaidCheck?: boolean;
  fillMode: BudgetFillMode;
  currency: CurrencyCode;
  palette: ThemeVectorPalette;
  isClassicSerif: boolean;
}

function renderBudgetSectionTable({
  x,
  y,
  width,
  title,
  items,
  subtotal,
  rowHeight,
  showPaidCheck = false,
  fillMode,
  currency,
  palette,
  isClassicSerif,
}: SectionTableRenderProps): { element: React.ReactNode; bottomY: number } {
  const headerH = 20;
  const subHeadH = 14;
  const subtotalH = 20;
  const plannedRightX = x + width - 58;
  const actualRightX = x + width - 4;
  const labelX = showPaidCheck ? x + 15 : x + 4;
  const maxLabelChars = showPaidCheck ? 20 : 22;

  const rowsStartY = y + headerH + subHeadH;
  const rowsEndY = rowsStartY + items.length * rowHeight;
  const bottomY = rowsEndY + subtotalH;

  const element = (
    <g key={`${title}-${y}`}>
      {/* Section Header Bar */}
      <rect
        x={x}
        y={y}
        width={width}
        height={headerH}
        rx={2}
        fill={palette.tintBandFill}
      />
      <line
        x1={x}
        y1={y + headerH}
        x2={x + width}
        y2={y + headerH}
        stroke={palette.strongRuleStroke}
        strokeWidth={0.9}
      />
      <text
        x={x + 6}
        y={y + 13.5}
        fill={palette.headingFill}
        fontFamily={isClassicSerif ? palette.titleFont : palette.bodyFont}
        fontSize={isClassicSerif ? 9.5 : 8.5}
        fontWeight={700}
        letterSpacing={0.3}
        dominantBaseline="alphabetic"
      >
        {clampText(title, 30)}
      </text>

      {/* Column Subheaders */}
      {showPaidCheck ? (
        <text
          x={x + 2}
          y={y + headerH + 10.5}
          fill={palette.mutedFill}
          fontFamily={palette.bodyFont}
          fontSize={6.8}
          fontWeight={600}
          dominantBaseline="alphabetic"
        >
          ✓
        </text>
      ) : null}
      <text
        x={labelX}
        y={y + headerH + 10.5}
        fill={palette.mutedFill}
        fontFamily={palette.bodyFont}
        fontSize={6.8}
        fontWeight={600}
        dominantBaseline="alphabetic"
      >
        Category
      </text>
      <text
        x={plannedRightX}
        y={y + headerH + 10.5}
        fill={palette.mutedFill}
        fontFamily={palette.bodyFont}
        fontSize={6.8}
        fontWeight={600}
        textAnchor="end"
        dominantBaseline="alphabetic"
      >
        Planned
      </text>
      <text
        x={actualRightX}
        y={y + headerH + 10.5}
        fill={palette.mutedFill}
        fontFamily={palette.bodyFont}
        fontSize={6.8}
        fontWeight={600}
        textAnchor="end"
        dominantBaseline="alphabetic"
      >
        Actual
      </text>
      <line
        x1={x}
        y1={rowsStartY}
        x2={x + width}
        y2={rowsStartY}
        stroke={palette.ruleStroke}
        strokeWidth={0.5}
      />

      {/* Data Rows */}
      {items.map((item, idx) => {
        const rowTop = rowsStartY + idx * rowHeight;
        const rowBottom = rowTop + rowHeight;
        const textY = rowTop + rowHeight * 0.67;
        const displayLabel = clampText(item.label, maxLabelChars);
        const plannedText =
          fillMode === 'prefilled' ? formatItemPlanned(item.planned, currency) : '';

        return (
          <g key={item.id}>
            {showPaidCheck ? (
              <rect
                x={x + 3}
                y={rowTop + (rowHeight - 7) / 2}
                width={7}
                height={7}
                rx={1}
                fill="none"
                stroke={palette.mutedFill}
                strokeWidth={0.65}
              />
            ) : null}

            <text
              x={labelX}
              y={textY}
              fill={palette.bodyFill}
              fontFamily={palette.bodyFont}
              fontSize={8.2}
              fontWeight={400}
              dominantBaseline="alphabetic"
            >
              {displayLabel}
            </text>

            {plannedText ? (
              <text
                x={plannedRightX}
                y={textY}
                fill={palette.bodyFill}
                fontFamily={palette.numFont}
                fontSize={8}
                fontWeight={400}
                textAnchor="end"
                dominantBaseline="alphabetic"
              >
                {plannedText}
              </text>
            ) : (
              <line
                x1={plannedRightX - 44}
                y1={rowBottom - 5}
                x2={plannedRightX}
                y2={rowBottom - 5}
                stroke={palette.writingGuideStroke}
                strokeWidth={0.45}
                strokeDasharray="1.5 2"
              />
            )}

            {/* Actual handwriting guide line */}
            <line
              x1={actualRightX - 44}
              y1={rowBottom - 5}
              x2={actualRightX}
              y2={rowBottom - 5}
              stroke={palette.writingGuideStroke}
              strokeWidth={0.45}
              strokeDasharray="1.5 2"
            />

            <line
              x1={x}
              y1={rowBottom}
              x2={x + width}
              y2={rowBottom}
              stroke={palette.ruleStroke}
              strokeWidth={0.45}
            />
          </g>
        );
      })}

      {/* Subtotal Row */}
      <line
        x1={x}
        y1={rowsEndY}
        x2={x + width}
        y2={rowsEndY}
        stroke={palette.strongRuleStroke}
        strokeWidth={0.75}
      />
      <text
        x={x + 4}
        y={rowsEndY + 13.5}
        fill={palette.headingFill}
        fontFamily={palette.bodyFont}
        fontSize={8}
        fontWeight={700}
        dominantBaseline="alphabetic"
      >
        Subtotal
      </text>
      {fillMode === 'prefilled' ? (
        <text
          x={plannedRightX}
          y={rowsEndY + 13.5}
          fill={palette.headingFill}
          fontFamily={palette.numFont}
          fontSize={8.2}
          fontWeight={700}
          textAnchor="end"
          dominantBaseline="alphabetic"
        >
          {formatMoney(subtotal, currency)}
        </text>
      ) : (
        <line
          x1={plannedRightX - 44}
          y1={rowsEndY + 14.5}
          x2={plannedRightX}
          y2={rowsEndY + 14.5}
          stroke={palette.mutedFill}
          strokeWidth={0.55}
        />
      )}
      <line
        x1={actualRightX - 44}
        y1={rowsEndY + 14.5}
        x2={actualRightX}
        y2={rowsEndY + 14.5}
        stroke={palette.mutedFill}
        strokeWidth={0.55}
      />
    </g>
  );

  return { element, bottomY };
}

export function BudgetPlannerCanvas({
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
  paper,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: BudgetPlannerCanvasProps) {
  const palette = THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;
  const isClassicSerif = themeId === 'classic-navy';

  const limits = SECTION_LIMITS[cadence];
  const visibleIncome = incomeItems.slice(0, limits.income);
  const visibleFixed = fixedItems.slice(0, limits.fixed);
  const visibleVariable = variableItems.slice(0, limits.variable);
  const visibleSavings = savingsItems.slice(0, limits.savings);

  const metrics = computeBudgetMetrics({
    incomeItems: visibleIncome,
    fixedItems: visibleFixed,
    variableItems: visibleVariable,
    savingsItems: visibleSavings,
  });

  const frameworkInfo = FRAMEWORK_META[framework];
  const { widthPt, heightPt, marginPt } = paper;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const innerH = heightPt - marginPt * 2;
  const centerX = widthPt / 2;

  const footerY = innerY + innerH - 7;
  const footerRuleY = footerY - 13;
  const contentBottomLimit = footerRuleY - 10;

  const colGap = 20;
  const colW = (innerW - colGap) / 2;
  const leftColX = innerX;
  const rightColX = innerX + colW + colGap;

  const displayTitle = clampText(
    title || (cadence === 'monthly' ? 'Monthly Budget Planner' : 'Weekly Budget Planner'),
    42
  );
  const displayPeriod = clampText(periodLabel || 'Personal & Household Budget', 46);

  const weeklyDescriptors =
    cadence === 'weekly' ? buildWeeklyDescriptors(weekStartDate, weekCount) : [];
  const pageCount = cadence === 'weekly' ? weeklyDescriptors.length : 1;
  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  const renderSheetHeader = (pageIndex: number) => {
    const weekMeta = cadence === 'weekly' ? weeklyDescriptors[pageIndex] : null;
    const rightTopText = weekMeta
      ? `Week ${weekMeta.weekNumber} of ${pageCount}`
      : frameworkInfo.name;
    const rightBottomText = weekMeta
      ? weekMeta.rangeLabel
      : cadence === 'monthly'
        ? 'Monthly Overview'
        : 'Weekly Planner';

    const headerH = 54;

    if (themeId === 'sage-ledger' && palette.headerBandFill) {
      return (
        <g>
          <rect
            x={innerX}
            y={innerY}
            width={innerW}
            height={headerH}
            rx={3}
            fill={palette.headerBandFill}
          />
          <rect
            x={innerX}
            y={innerY}
            width={innerW}
            height={2.5}
            fill={palette.accentFill}
          />
          <text
            x={innerX + 14}
            y={innerY + 27}
            fill={palette.headingFill}
            fontFamily={palette.titleFont}
            fontSize={18}
            fontWeight={700}
            dominantBaseline="alphabetic"
          >
            {displayTitle}
          </text>
          <text
            x={innerX + 14}
            y={innerY + 43}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={9}
            fontWeight={400}
            dominantBaseline="alphabetic"
          >
            {displayPeriod}
          </text>

          <text
            x={innerX + innerW - 14}
            y={innerY + 25}
            fill={palette.accentFill}
            fontFamily={palette.bodyFont}
            fontSize={9.5}
            fontWeight={700}
            textAnchor="end"
            dominantBaseline="alphabetic"
          >
            {rightTopText}
          </text>
          <text
            x={innerX + innerW - 14}
            y={innerY + 41}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={8.2}
            fontWeight={400}
            textAnchor="end"
            dominantBaseline="alphabetic"
          >
            {rightBottomText}
          </text>
        </g>
      );
    }

    if (themeId === 'classic-navy') {
      return (
        <g>
          <line
            x1={innerX}
            y1={innerY}
            x2={innerX + innerW}
            y2={innerY}
            stroke={palette.accentFill}
            strokeWidth={1.8}
          />
          <line
            x1={innerX}
            y1={innerY + 3.5}
            x2={innerX + innerW}
            y2={innerY + 3.5}
            stroke={palette.secondaryAccent}
            strokeWidth={0.65}
          />
          <text
            x={innerX}
            y={innerY + 28}
            fill={palette.headingFill}
            fontFamily={palette.titleFont}
            fontSize={20}
            fontWeight={700}
            dominantBaseline="alphabetic"
          >
            {displayTitle}
          </text>
          <text
            x={innerX}
            y={innerY + 44}
            fill={palette.mutedFill}
            fontFamily={palette.titleFont}
            fontSize={10}
            fontWeight={400}
            dominantBaseline="alphabetic"
          >
            {displayPeriod}
          </text>

          <text
            x={innerX + innerW - 2}
            y={innerY + 25}
            fill={palette.headingFill}
            fontFamily={palette.titleFont}
            fontSize={10.5}
            fontWeight={700}
            textAnchor="end"
            dominantBaseline="alphabetic"
          >
            {rightTopText}
          </text>
          <text
            x={innerX + innerW - 2}
            y={innerY + 42}
            fill={palette.secondaryAccent}
            fontFamily={palette.bodyFont}
            fontSize={8.2}
            fontWeight={700}
            textAnchor="end"
            dominantBaseline="alphabetic"
          >
            {rightBottomText}
          </text>

          <line
            x1={innerX}
            y1={innerY + headerH}
            x2={innerX + innerW}
            y2={innerY + headerH}
            stroke={palette.ruleStroke}
            strokeWidth={0.7}
          />
        </g>
      );
    }

    if (themeId === 'editorial-terracotta') {
      return (
        <g>
          <rect
            x={innerX}
            y={innerY}
            width={44}
            height={2.5}
            fill={palette.accentFill}
          />
          <text
            x={innerX}
            y={innerY + 26}
            fill={palette.headingFill}
            fontFamily={palette.titleFont}
            fontSize={18.5}
            fontWeight={700}
            dominantBaseline="alphabetic"
          >
            {displayTitle}
          </text>
          <text
            x={innerX}
            y={innerY + 42}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={9}
            fontWeight={400}
            dominantBaseline="alphabetic"
          >
            {displayPeriod}
          </text>

          <text
            x={innerX + innerW - 2}
            y={innerY + 24}
            fill={palette.accentFill}
            fontFamily={palette.bodyFont}
            fontSize={9.5}
            fontWeight={700}
            textAnchor="end"
            dominantBaseline="alphabetic"
          >
            {rightTopText}
          </text>
          <text
            x={innerX + innerW - 2}
            y={innerY + 40}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={8.2}
            fontWeight={400}
            textAnchor="end"
            dominantBaseline="alphabetic"
          >
            {rightBottomText}
          </text>

          <line
            x1={innerX}
            y1={innerY + headerH}
            x2={innerX + innerW}
            y2={innerY + headerH}
            stroke={palette.accentFill}
            strokeWidth={0.85}
          />
        </g>
      );
    }

    // Ink Saver (Free) — ultra-clean monochrome header
    return (
      <g>
        <text
          x={innerX}
          y={innerY + 24}
          fill={palette.headingFill}
          fontFamily={palette.titleFont}
          fontSize={18.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayTitle}
        </text>
        <text
          x={innerX}
          y={innerY + 41}
          fill={palette.mutedFill}
          fontFamily={palette.bodyFont}
          fontSize={9}
          fontWeight={400}
          dominantBaseline="alphabetic"
        >
          {displayPeriod}
        </text>

        <text
          x={innerX + innerW - 2}
          y={innerY + 22}
          fill={palette.headingFill}
          fontFamily={palette.bodyFont}
          fontSize={9.5}
          fontWeight={700}
          textAnchor="end"
          dominantBaseline="alphabetic"
        >
          {rightTopText}
        </text>
        <text
          x={innerX + innerW - 2}
          y={innerY + 39}
          fill={palette.mutedFill}
          fontFamily={palette.bodyFont}
          fontSize={8.2}
          fontWeight={400}
          textAnchor="end"
          dominantBaseline="alphabetic"
        >
          {rightBottomText}
        </text>

        <line
          x1={innerX}
          y1={innerY + headerH}
          x2={innerX + innerW}
          y2={innerY + headerH}
          stroke={palette.strongRuleStroke}
          strokeWidth={1.1}
        />
      </g>
    );
  };

  const renderSummaryStrip = (topY: number) => {
    const stripH = 44;
    const cellW = innerW / 3;
    const incomeLabel = cadence === 'weekly' ? 'Weekly Income' : 'Total Income';
    const plannedLabel = cadence === 'weekly' ? 'Weekly Planned' : 'Total Planned';
    const remainingLabel = frameworkInfo.remainingLabel;

    const remainingSub =
      framework === 'zero-based'
        ? fillMode === 'prefilled' && Math.abs(metrics.remaining) < 0.01
          ? 'Balanced to zero'
          : 'Zero-based target: 0'
        : fillMode === 'prefilled' && metrics.totalIncome > 0
          ? `${Math.round((metrics.totalAllocated / metrics.totalIncome) * 100)}% of income allocated`
          : 'Income minus planned';

    const cells = [
      {
        label: incomeLabel,
        value: formatMoney(metrics.totalIncome, currency),
        sub:
          fillMode === 'prefilled'
            ? `${visibleIncome.length} ${visibleIncome.length === 1 ? 'source' : 'sources'}`
            : 'Expected take-home',
      },
      {
        label: plannedLabel,
        value: formatMoney(metrics.totalAllocated, currency),
        sub:
          fillMode === 'prefilled'
            ? 'Bills, spending & savings'
            : 'All budgeted sections',
      },
      {
        label: remainingLabel,
        value: formatMoney(metrics.remaining, currency),
        sub: remainingSub,
      },
    ];

    return (
      <g>
        {themeId !== 'ink-saver' ? (
          <rect
            x={innerX}
            y={topY}
            width={innerW}
            height={stripH}
            rx={3}
            fill={palette.tintBandFill}
          />
        ) : (
          <>
            <line
              x1={innerX}
              y1={topY}
              x2={innerX + innerW}
              y2={topY}
              stroke={palette.ruleStroke}
              strokeWidth={0.6}
            />
            <line
              x1={innerX}
              y1={topY + stripH}
              x2={innerX + innerW}
              y2={topY + stripH}
              stroke={palette.ruleStroke}
              strokeWidth={0.6}
            />
          </>
        )}

        {cells.map((cell, idx) => {
          const cx = innerX + idx * cellW;
          const padX = 10;
          return (
            <g key={cell.label}>
              {idx > 0 ? (
                <line
                  x1={cx}
                  y1={topY + 8}
                  x2={cx}
                  y2={topY + stripH - 8}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.6}
                />
              ) : null}
              <text
                x={cx + padX}
                y={topY + 13}
                fill={palette.mutedFill}
                fontFamily={palette.bodyFont}
                fontSize={7.2}
                fontWeight={600}
                dominantBaseline="alphabetic"
              >
                {cell.label}
              </text>
              {fillMode === 'prefilled' ? (
                <text
                  x={cx + padX}
                  y={topY + 29.5}
                  fill={palette.headingFill}
                  fontFamily={palette.numFont}
                  fontSize={12.5}
                  fontWeight={700}
                  dominantBaseline="alphabetic"
                >
                  {cell.value}
                </text>
              ) : (
                <line
                  x1={cx + padX}
                  y1={topY + 29.5}
                  x2={cx + cellW - 22}
                  y2={topY + 29.5}
                  stroke={palette.writingGuideStroke}
                  strokeWidth={0.75}
                />
              )}
              <text
                x={cx + padX}
                y={topY + 39.5}
                fill={palette.mutedFill}
                fontFamily={palette.bodyFont}
                fontSize={6.5}
                fontWeight={400}
                dominantBaseline="alphabetic"
              >
                {cell.sub}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const renderAllocationBar503020 = (topY: number) => {
    const barW = innerW;
    const barH = 8;
    const total = metrics.totalAllocated > 0 && fillMode === 'prefilled' ? metrics.totalAllocated : 100;
    const needsShare =
      fillMode === 'prefilled' && metrics.totalAllocated > 0
        ? metrics.totalFixed / total
        : 0.5;
    const wantsShare =
      fillMode === 'prefilled' && metrics.totalAllocated > 0
        ? metrics.totalVariable / total
        : 0.3;
    const savingsShare = Math.max(0, 1 - needsShare - wantsShare);

    const wNeeds = Math.max(0, barW * needsShare);
    const wWants = Math.max(0, barW * wantsShare);
    const wSavings = Math.max(0, barW - wNeeds - wWants);

    const colThird = innerW / 3;
    const stats = [
      {
        label: '50% Needs Target',
        color: palette.barNeeds,
        detail:
          fillMode === 'prefilled'
            ? `Goal ${formatMoney(metrics.targetNeeds, currency)} · Plan ${metrics.fixedPct}%`
            : 'Target: 50% of take-home',
      },
      {
        label: '30% Wants Target',
        color: palette.barWants,
        detail:
          fillMode === 'prefilled'
            ? `Goal ${formatMoney(metrics.targetWants, currency)} · Plan ${metrics.variablePct}%`
            : 'Target: 30% of take-home',
      },
      {
        label: '20% Savings Target',
        color: palette.barSavings,
        detail:
          fillMode === 'prefilled'
            ? `Goal ${formatMoney(metrics.targetSavings, currency)} · Plan ${metrics.savingsPct}%`
            : 'Target: 20% of take-home',
      },
    ];

    return {
      bottomY: topY + 44,
      element: (
        <g>
          <text
            x={innerX}
            y={topY + 9}
            fill={palette.headingFill}
            fontFamily={isClassicSerif ? palette.titleFont : palette.bodyFont}
            fontSize={8.2}
            fontWeight={700}
            dominantBaseline="alphabetic"
          >
            50 / 30 / 20 Allocation Guide
          </text>
          <rect
            x={innerX}
            y={topY + 14}
            width={wNeeds}
            height={barH}
            fill={palette.barNeeds}
          />
          <rect
            x={innerX + wNeeds}
            y={topY + 14}
            width={wWants}
            height={barH}
            fill={palette.barWants}
          />
          <rect
            x={innerX + wNeeds + wWants}
            y={topY + 14}
            width={wSavings}
            height={barH}
            fill={palette.barSavings}
          />

          {stats.map((s, idx) => {
            const sx = innerX + idx * colThird;
            return (
              <g key={s.label}>
                <rect
                  x={sx}
                  y={topY + 28}
                  width={6}
                  height={6}
                  rx={1}
                  fill={s.color}
                />
                <text
                  x={sx + 10}
                  y={topY + 33.5}
                  fill={palette.headingFill}
                  fontFamily={palette.bodyFont}
                  fontSize={7.3}
                  fontWeight={700}
                  dominantBaseline="alphabetic"
                >
                  {s.label}
                </text>
                <text
                  x={sx + 10}
                  y={topY + 42.5}
                  fill={palette.mutedFill}
                  fontFamily={palette.numFont}
                  fontSize={6.8}
                  fontWeight={400}
                  dominantBaseline="alphabetic"
                >
                  {s.detail}
                </text>
              </g>
            );
          })}
        </g>
      ),
    };
  };

  const renderMonthlyBody = () => {
    const summaryTopY = innerY + 62;
    const tablesTopY = summaryTopY + 56;

    const leftTotalRows = visibleIncome.length + visibleFixed.length;
    const rightTotalRows = visibleVariable.length + visibleSavings.length;
    const maxColRows = Math.max(leftTotalRows, rightTotalRows, 1);

    const extraBarH = framework === '50-30-20' ? 54 : 0;
    const minNotesH = showNotesSection ? 92 : 0;
    const tablesBudgetH = contentBottomLimit - tablesTopY - extraBarH - minNotesH;
    // Two sections per column => 2 * (20 + 14 + 20) + 16 gap = 124 pt chrome
    const idealRowH = (tablesBudgetH - 124) / maxColRows;
    const rowH = Math.max(17.5, Math.min(23.5, idealRowH));
    const sectionGap = 15;

    const incomeTable = renderBudgetSectionTable({
      x: leftColX,
      y: tablesTopY,
      width: colW,
      title: frameworkInfo.sectionTitles.income,
      items: visibleIncome,
      subtotal: metrics.totalIncome,
      rowHeight: rowH,
      fillMode,
      currency,
      palette,
      isClassicSerif,
    });

    const fixedTable = renderBudgetSectionTable({
      x: leftColX,
      y: incomeTable.bottomY + sectionGap,
      width: colW,
      title: frameworkInfo.sectionTitles.fixed,
      items: visibleFixed,
      subtotal: metrics.totalFixed,
      rowHeight: rowH,
      showPaidCheck: true,
      fillMode,
      currency,
      palette,
      isClassicSerif,
    });

    const variableTable = renderBudgetSectionTable({
      x: rightColX,
      y: tablesTopY,
      width: colW,
      title: frameworkInfo.sectionTitles.variable,
      items: visibleVariable,
      subtotal: metrics.totalVariable,
      rowHeight: rowH,
      fillMode,
      currency,
      palette,
      isClassicSerif,
    });

    const savingsTable = renderBudgetSectionTable({
      x: rightColX,
      y: variableTable.bottomY + sectionGap,
      width: colW,
      title: frameworkInfo.sectionTitles.savings,
      items: visibleSavings,
      subtotal: metrics.totalSavings,
      rowHeight: rowH,
      fillMode,
      currency,
      palette,
      isClassicSerif,
    });

    let cursorY = Math.max(fixedTable.bottomY, savingsTable.bottomY) + 16;

    const allocationBar =
      framework === '50-30-20' ? renderAllocationBar503020(cursorY) : null;
    if (allocationBar) {
      cursorY = allocationBar.bottomY + 14;
    }

    const remainingForNotes = contentBottomLimit - cursorY;
    const notesLineCount =
      showNotesSection && remainingForNotes >= 52
        ? Math.max(2, Math.min(5, Math.floor((remainingForNotes - 22) / 21)))
        : 0;
    const notesLineStep =
      notesLineCount > 0
        ? Math.min(24, (remainingForNotes - 24) / notesLineCount)
        : 20;

    return (
      <g>
        {renderSummaryStrip(summaryTopY)}
        {incomeTable.element}
        {fixedTable.element}
        {variableTable.element}
        {savingsTable.element}
        {allocationBar ? allocationBar.element : null}

        {notesLineCount > 0 ? (
          <g>
            {/* Left Goals Column */}
            <text
              x={leftColX}
              y={cursorY + 11}
              fill={palette.headingFill}
              fontFamily={isClassicSerif ? palette.titleFont : palette.bodyFont}
              fontSize={isClassicSerif ? 9.5 : 8.5}
              fontWeight={700}
              dominantBaseline="alphabetic"
            >
              Monthly Money Goals
            </text>
            <line
              x1={leftColX}
              y1={cursorY + 16}
              x2={leftColX + colW}
              y2={cursorY + 16}
              stroke={palette.strongRuleStroke}
              strokeWidth={0.75}
            />
            {Array.from({ length: notesLineCount }, (_, idx) => {
              const lineY = cursorY + 16 + (idx + 1) * notesLineStep;
              return (
                <g key={`goal-${idx}`}>
                  <rect
                    x={leftColX + 2}
                    y={lineY - 9}
                    width={7.5}
                    height={7.5}
                    rx={1}
                    fill="none"
                    stroke={palette.mutedFill}
                    strokeWidth={0.65}
                  />
                  <line
                    x1={leftColX + 15}
                    y1={lineY}
                    x2={leftColX + colW}
                    y2={lineY}
                    stroke={palette.ruleStroke}
                    strokeWidth={0.5}
                  />
                </g>
              );
            })}

            {/* Right Notes Column */}
            <text
              x={rightColX}
              y={cursorY + 11}
              fill={palette.headingFill}
              fontFamily={isClassicSerif ? palette.titleFont : palette.bodyFont}
              fontSize={isClassicSerif ? 9.5 : 8.5}
              fontWeight={700}
              dominantBaseline="alphabetic"
            >
              Notes &amp; Adjustments
            </text>
            <line
              x1={rightColX}
              y1={cursorY + 16}
              x2={rightColX + colW}
              y2={cursorY + 16}
              stroke={palette.strongRuleStroke}
              strokeWidth={0.75}
            />
            {Array.from({ length: notesLineCount }, (_, idx) => {
              const lineY = cursorY + 16 + (idx + 1) * notesLineStep;
              return (
                <line
                  key={`note-${idx}`}
                  x1={rightColX}
                  y1={lineY}
                  x2={rightColX + colW}
                  y2={lineY}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.5}
                />
              );
            })}
          </g>
        ) : null}
      </g>
    );
  };

  const renderWeeklyBody = (pageIndex: number) => {
    const week = weeklyDescriptors[pageIndex];
    const summaryTopY = innerY + 62;
    const tablesTopY = summaryTopY + 54;

    const leftTotalRows = visibleIncome.length + visibleFixed.length;
    const rightTotalRows = visibleVariable.length + visibleSavings.length;
    const maxColRows = Math.max(leftTotalRows, rightTotalRows, 1);

    // Reserve clean lower half for 7-day Daily Expense Tracker + optional Weekly Notes
    const notesReserve = showNotesSection ? 58 : 0;
    const dailyLogMinH = 190;
    const topZoneBudget = contentBottomLimit - tablesTopY - dailyLogMinH - notesReserve - 18;
    const rowH = Math.max(16.5, Math.min(20.5, (topZoneBudget - 118) / maxColRows));
    const sectionGap = 12;

    const incomeTable = renderBudgetSectionTable({
      x: leftColX,
      y: tablesTopY,
      width: colW,
      title: 'Weekly Income',
      items: visibleIncome,
      subtotal: metrics.totalIncome,
      rowHeight: rowH,
      fillMode,
      currency,
      palette,
      isClassicSerif,
    });

    const fixedTable = renderBudgetSectionTable({
      x: leftColX,
      y: incomeTable.bottomY + sectionGap,
      width: colW,
      title:
        framework === '50-30-20'
          ? '50% Needs & Bills Due'
          : 'Bills Due This Week',
      items: visibleFixed,
      subtotal: metrics.totalFixed,
      rowHeight: rowH,
      showPaidCheck: true,
      fillMode,
      currency,
      palette,
      isClassicSerif,
    });

    const variableTable = renderBudgetSectionTable({
      x: rightColX,
      y: tablesTopY,
      width: colW,
      title:
        framework === '50-30-20'
          ? '30% Weekly Wants'
          : 'Weekly Spending Caps',
      items: visibleVariable,
      subtotal: metrics.totalVariable,
      rowHeight: rowH,
      fillMode,
      currency,
      palette,
      isClassicSerif,
    });

    const savingsTable = renderBudgetSectionTable({
      x: rightColX,
      y: variableTable.bottomY + sectionGap,
      width: colW,
      title:
        framework === '50-30-20'
          ? '20% Savings & Debt'
          : 'Savings & Sinking Funds',
      items: visibleSavings,
      subtotal: metrics.totalSavings,
      rowHeight: rowH,
      fillMode,
      currency,
      palette,
      isClassicSerif,
    });

    const logTopY = Math.max(fixedTable.bottomY, savingsTable.bottomY) + 16;
    const logHeaderH = 20;
    const logSubHeadH = 14;
    const remainingBelowLogHead =
      contentBottomLimit - (logTopY + logHeaderH + logSubHeadH) - notesReserve;
    const logRowH = Math.max(19, Math.min(24.5, remainingBelowLogHead / 7));
    const logRowsStartY = logTopY + logHeaderH + logSubHeadH;
    const logBottomY = logRowsStartY + 7 * logRowH;

    // Daily Expense Log Column Positions
    const colDescX = innerX + 78;
    const colCatX = innerX + innerW - 216;
    const colPayX = innerX + innerW - 114;
    const colAmtRightX = innerX + innerW - 4;

    const notesTopY = logBottomY + 14;
    const notesSpace = contentBottomLimit - notesTopY;
    const notesLines =
      showNotesSection && notesSpace >= 36
        ? Math.max(1, Math.min(3, Math.floor((notesSpace - 18) / 18)))
        : 0;
    const notesStep =
      notesLines > 0 ? Math.min(22, (notesSpace - 18) / notesLines) : 18;

    return (
      <g>
        {renderSummaryStrip(summaryTopY)}
        {incomeTable.element}
        {fixedTable.element}
        {variableTable.element}
        {savingsTable.element}

        {/* Full-Width 7-Day Daily Expense Log */}
        <g>
          <rect
            x={innerX}
            y={logTopY}
            width={innerW}
            height={logHeaderH}
            rx={2}
            fill={palette.tintBandFill}
          />
          <line
            x1={innerX}
            y1={logTopY + logHeaderH}
            x2={innerX + innerW}
            y2={logTopY + logHeaderH}
            stroke={palette.strongRuleStroke}
            strokeWidth={0.9}
          />
          <text
            x={innerX + 6}
            y={logTopY + 13.5}
            fill={palette.headingFill}
            fontFamily={isClassicSerif ? palette.titleFont : palette.bodyFont}
            fontSize={isClassicSerif ? 9.5 : 8.5}
            fontWeight={700}
            letterSpacing={0.3}
            dominantBaseline="alphabetic"
          >
            Daily Expense Log
          </text>
          <text
            x={innerX + innerW - 6}
            y={logTopY + 13}
            fill={palette.mutedFill}
            fontFamily={palette.numFont}
            fontSize={7.2}
            textAnchor="end"
            dominantBaseline="alphabetic"
          >
            {week.rangeLabel}
          </text>

          {/* Column Labels */}
          <text
            x={innerX + 4}
            y={logTopY + logHeaderH + 10.5}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={6.8}
            fontWeight={600}
            dominantBaseline="alphabetic"
          >
            Day / Date
          </text>
          <text
            x={colDescX}
            y={logTopY + logHeaderH + 10.5}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={6.8}
            fontWeight={600}
            dominantBaseline="alphabetic"
          >
            Description / Merchant
          </text>
          <text
            x={colCatX}
            y={logTopY + logHeaderH + 10.5}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={6.8}
            fontWeight={600}
            dominantBaseline="alphabetic"
          >
            Category
          </text>
          <text
            x={colPayX}
            y={logTopY + logHeaderH + 10.5}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={6.8}
            fontWeight={600}
            dominantBaseline="alphabetic"
          >
            Card / Cash
          </text>
          <text
            x={colAmtRightX}
            y={logTopY + logHeaderH + 10.5}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={6.8}
            fontWeight={600}
            textAnchor="end"
            dominantBaseline="alphabetic"
          >
            Amount
          </text>
          <line
            x1={innerX}
            y1={logRowsStartY}
            x2={innerX + innerW}
            y2={logRowsStartY}
            stroke={palette.ruleStroke}
            strokeWidth={0.5}
          />

          {week.days.map((dayInfo, dIdx) => {
            const rTop = logRowsStartY + dIdx * logRowH;
            const rBottom = rTop + logRowH;
            const textY = rTop + logRowH * 0.67;

            return (
              <g key={`${week.weekNumber}-${dIdx}`}>
                <text
                  x={innerX + 4}
                  y={textY}
                  fill={palette.headingFill}
                  fontFamily={palette.bodyFont}
                  fontSize={7.8}
                  fontWeight={600}
                  dominantBaseline="alphabetic"
                >
                  {dayInfo.shortDay}
                </text>
                <text
                  x={innerX + 28}
                  y={textY}
                  fill={palette.mutedFill}
                  fontFamily={palette.numFont}
                  fontSize={7.4}
                  fontWeight={400}
                  dominantBaseline="alphabetic"
                >
                  {dayInfo.shortDate}
                </text>

                {/* Subtle column dividers */}
                <line
                  x1={colDescX - 6}
                  y1={rTop + 3}
                  x2={colDescX - 6}
                  y2={rBottom - 3}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.35}
                />
                <line
                  x1={colCatX - 6}
                  y1={rTop + 3}
                  x2={colCatX - 6}
                  y2={rBottom - 3}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.35}
                />
                <line
                  x1={colPayX - 6}
                  y1={rTop + 3}
                  x2={colPayX - 6}
                  y2={rBottom - 3}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.35}
                />
                <line
                  x1={colAmtRightX - 58}
                  y1={rTop + 3}
                  x2={colAmtRightX - 58}
                  y2={rBottom - 3}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.35}
                />

                <line
                  x1={innerX}
                  y1={rBottom}
                  x2={innerX + innerW}
                  y2={rBottom}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.45}
                />
              </g>
            );
          })}
        </g>

        {/* Compact Weekly Notes */}
        {notesLines > 0 ? (
          <g>
            <text
              x={innerX}
              y={notesTopY + 9}
              fill={palette.headingFill}
              fontFamily={isClassicSerif ? palette.titleFont : palette.bodyFont}
              fontSize={isClassicSerif ? 9 : 8.2}
              fontWeight={700}
              dominantBaseline="alphabetic"
            >
              Weekly Wins &amp; Next Week Adjustments
            </text>
            {Array.from({ length: notesLines }, (_, idx) => {
              const lineY = notesTopY + 14 + (idx + 1) * notesStep;
              return (
                <line
                  key={`wk-note-${idx}`}
                  x1={innerX}
                  y1={lineY}
                  x2={innerX + innerW}
                  y2={lineY}
                  stroke={palette.ruleStroke}
                  strokeWidth={0.5}
                />
              );
            })}
          </g>
        ) : null}
      </g>
    );
  };

  const pages = Array.from({ length: pageCount }, (_, index) => index);

  return (
    <>
      {pages.map((pageIndex) => {
        const pageNumber = pageIndex + 1;
        const leftFooterText = `${paper.shortLabel} · ${frameworkInfo.shortName}`;
        const rightFooterText =
          cadence === 'weekly'
            ? `Week ${pageNumber} · Page ${pageNumber} of ${pageCount}`
            : `Page ${pageNumber} of ${pageCount}`;

        return (
          <div
            key={`${paper.id}-${cadence}-${pageNumber}`}
            className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
          >
            <svg
              ref={(el) => onRegisterSvg(pageIndex, el)}
              xmlns="http://www.w3.org/2000/svg"
              width={widthPt}
              height={heightPt}
              viewBox={`0 0 ${widthPt} ${heightPt}`}
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-auto block"
              role="img"
              aria-label={`${displayTitle} - Page ${pageNumber} of ${pageCount}`}
            >
              {/* Full-bleed flat paper surface */}
              <rect
                x={0}
                y={0}
                width={widthPt}
                height={heightPt}
                fill={palette.pageFill}
              />

              {/* Top Header */}
              {renderSheetHeader(pageIndex)}

              {/* Sheet Body */}
              {cadence === 'monthly'
                ? renderMonthlyBody()
                : renderWeeklyBody(pageIndex)}

              {/* Footer Divider & Metadata */}
              <line
                x1={innerX}
                y1={footerRuleY}
                x2={innerX + innerW}
                y2={footerRuleY}
                stroke={palette.ruleStroke}
                strokeWidth={0.55}
              />

              <text
                x={innerX}
                y={footerY}
                fill={palette.mutedFill}
                fontFamily={palette.numFont}
                fontSize={7.5}
                dominantBaseline="alphabetic"
              >
                {leftFooterText}
              </text>

              {showFreeWatermark ? (
                <text
                  x={centerX}
                  y={footerY}
                  fill="#999999"
                  fontFamily={palette.bodyFont}
                  fontSize={7.8}
                  fontWeight={400}
                  letterSpacing={0.35}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  PrintReadyTool.com
                </text>
              ) : null}

              <text
                x={innerX + innerW - 2}
                y={footerY}
                fill={palette.headingFill}
                fontFamily={palette.bodyFont}
                fontSize={7.8}
                fontWeight={700}
                textAnchor="end"
                dominantBaseline="alphabetic"
              >
                {rightFooterText}
              </text>
            </svg>
          </div>
        );
      })}
    </>
  );
}
