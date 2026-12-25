import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  Calendar1,
  CalendarDays,
  CalendarRange,
  Calendars,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleGauge,
  Database,
  Filter,
  Fingerprint,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Sector,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "../../context/AuthContext";

type DashboardData = {
  totalRecords: number;
  potentialDuplicates: number;
  verifiedIdentities: number | null;
  coreFieldCompleteness: number | null;
  bucketSize: "day" | "month" | "year";
  activity: { bucket: string; comparisons: number }[];
  scripts: { scriptPair: string; count: number }[];
};

const numberFormat = new Intl.NumberFormat();
const percentFormat = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });

const periodModes = [
  { id: "day", label: "Day", icon: Calendar1 },
  { id: "month", label: "Month", icon: CalendarDays },
  { id: "year", label: "Year", icon: Calendars },
  { id: "range", label: "Date range", icon: CalendarRange },
] as const;

type PeriodMode = (typeof periodModes)[number]["id"];
type DateSelection = { start: Date; end: Date | null };
type AppliedPeriod = { mode: PeriodMode; selection: DateSelection };

function formatCalendarDay(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createInitialSelection(): DateSelection {
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - 6);
  return { start, end };
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatPeriodLabel(mode: PeriodMode, selection: DateSelection) {
  const end = selection.end ?? selection.start;
  if (mode === "day") return formatDate(selection.start);
  if (mode === "month") {
    return new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(
      selection.start,
    );
  }
  if (mode === "year") return String(selection.start.getFullYear());
  return `${new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(
    selection.start,
  )} – ${formatDate(end)}`;
}

function isSameDay(first: Date, second: Date) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function DashboardHeader({ period, onApply, language }: { period: AppliedPeriod; onApply: (period: AppliedPeriod) => void; language: "en" | "km" }) {
  const { mode: appliedMode, selection: appliedSelection } = period;
  const [periodOpen, setPeriodOpen] = useState(false);
  const [modeListOpen, setModeListOpen] = useState(false);
  const [draftMode, setDraftMode] = useState<PeriodMode>("range");
  const [draftSelection, setDraftSelection] = useState<DateSelection>(createInitialSelection);
  const [selectingRangeEnd, setSelectingRangeEnd] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const periodRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closePeriodMenu = (event: MouseEvent) => {
      if (periodRef.current && !periodRef.current.contains(event.target as Node)) {
        setPeriodOpen(false);
        setModeListOpen(false);
      }
    };
    const closePeriodMenuWithEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPeriodOpen(false);
        setModeListOpen(false);
      }
    };
    document.addEventListener("mousedown", closePeriodMenu);
    document.addEventListener("keydown", closePeriodMenuWithEscape);
    return () => {
      document.removeEventListener("mousedown", closePeriodMenu);
      document.removeEventListener("keydown", closePeriodMenuWithEscape);
    };
  }, []);

  const firstDayOffset = (viewMonth.getDay() + 6) % 7;
  const calendarStart = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1 - firstDayOffset);
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(calendarStart);
    date.setDate(calendarStart.getDate() + index);
    return date;
  });
  const monthNames = Array.from({ length: 12 }, (_, month) =>
    new Intl.DateTimeFormat("en", { month: "short" }).format(
      new Date(viewMonth.getFullYear(), month, 1),
    ),
  );
  const yearPageStart = Math.floor(viewMonth.getFullYear() / 12) * 12;
  const visibleYears = Array.from({ length: 12 }, (_, index) => yearPageStart + index);
  const viewTitle =
    draftMode === "year"
      ? `${yearPageStart} – ${yearPageStart + 11}`
      : draftMode === "month"
        ? String(viewMonth.getFullYear())
        : new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(viewMonth);
  const selectedMode = periodModes.find((mode) => mode.id === draftMode)!;
  const periodModeLabel = (id: PeriodMode) =>
    language === "km"
      ? ({ day: "ថ្ងៃ", month: "ខែ", year: "ឆ្នាំ", range: "ចន្លោះកាលបរិច្ឆេទ" } as const)[id]
      : periodModes.find((mode) => mode.id === id)?.label ?? id;

  const changeView = (direction: -1 | 1) => {
    const step = draftMode === "year" ? 144 : draftMode === "month" ? 12 : 1;
    setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + direction * step, 1));
  };

  const changeMode = (mode: PeriodMode) => {
    const focusDate = draftSelection.end ?? draftSelection.start;
    setDraftMode(mode);
    setSelectingRangeEnd(false);

    if (mode === "day") {
      setDraftSelection({ start: new Date(focusDate), end: new Date(focusDate) });
    } else if (mode === "month") {
      setDraftSelection({
        start: new Date(focusDate.getFullYear(), focusDate.getMonth(), 1),
        end: new Date(focusDate.getFullYear(), focusDate.getMonth() + 1, 0),
      });
    } else if (mode === "year") {
      setDraftSelection({
        start: new Date(focusDate.getFullYear(), 0, 1),
        end: new Date(focusDate.getFullYear(), 11, 31),
      });
    }
  };

  const selectDay = (date: Date) => {
    const selected = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (draftMode === "day") {
      setDraftSelection({ start: selected, end: selected });
      return;
    }

    if (!selectingRangeEnd) {
      setDraftSelection({ start: selected, end: null });
      setSelectingRangeEnd(true);
      return;
    }

    if (selected.getTime() < draftSelection.start.getTime()) {
      setDraftSelection({ start: selected, end: null });
      return;
    }

    setDraftSelection({ start: draftSelection.start, end: selected });
    setSelectingRangeEnd(false);
  };

  const openPicker = () => {
    setPeriodOpen((open) => {
      if (!open) {
        const focusDate = appliedSelection.end ?? appliedSelection.start;
        setDraftMode(appliedMode);
        setDraftSelection({
          start: new Date(appliedSelection.start),
          end: appliedSelection.end ? new Date(appliedSelection.end) : null,
        });
        setViewMonth(new Date(focusDate.getFullYear(), focusDate.getMonth(), 1));
        setSelectingRangeEnd(false);
        setModeListOpen(false);
      }
      return !open;
    });
  };

  return (
    <header className="simple-dashboard-header">
      <div>
        <h1>{language === "km" ? "ផ្ទាំងគ្រប់គ្រង" : "Dashboard"}</h1>
      </div>
      <div className="simple-dashboard-actions">
        <div className="simple-date-picker" ref={periodRef}>
          <button
            className={`simple-period-button ${periodOpen ? "is-open" : ""}`}
            type="button"
            onClick={openPicker}
            aria-haspopup="dialog"
            aria-expanded={periodOpen}
            aria-label={`Choose report period. Current selection: ${formatPeriodLabel(appliedMode, appliedSelection)}`}
          >
            <CalendarDays className="simple-period-icon" size={16} />
            <span>{formatPeriodLabel(appliedMode, appliedSelection)}</span>
            <ChevronDown className="simple-period-chevron" size={15} />
          </button>
          {periodOpen && (
            <div className="simple-calendar" role="dialog" aria-label="Choose report period">
              <div className="simple-calendar-header">
                <div className="simple-calendar-header-left">
                  <div className="simple-calendar-filter">
                    <button
                      type="button"
                      className={`simple-calendar-filter-trigger ${modeListOpen ? "is-open" : ""}`}
                      onClick={() => setModeListOpen((open) => !open)}
                      aria-haspopup="listbox"
                      aria-expanded={modeListOpen}
                      title={`Filter: ${selectedMode.label}`}
                      aria-label={`Filter by period type: ${selectedMode.label}`}
                    >
                      <Filter size={15} strokeWidth={2} aria-hidden="true" />
                    </button>
                    {modeListOpen && (
                      <div
                        className="simple-calendar-mode-list"
                        role="listbox"
                        aria-label="Period type"
                      >
                        {periodModes.map((mode) => {
                          const ModeIcon = mode.icon;
                          return (
                            <button
                              type="button"
                              role="option"
                              aria-selected={draftMode === mode.id}
                              className={draftMode === mode.id ? "is-active" : ""}
                              key={mode.id}
                              onClick={() => {
                                changeMode(mode.id);
                                setModeListOpen(false);
                              }}
                            >
                              <span>
                                <ModeIcon size={15} strokeWidth={2} aria-hidden="true" />
                                <span>{periodModeLabel(mode.id)}</span>
                              </span>
                              {draftMode === mode.id && (
                                <Check
                                  className="simple-calendar-mode-check"
                                  size={15}
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <strong>{viewTitle}</strong>
                </div>
                <div className="simple-calendar-header-nav">
                  <button type="button" onClick={() => changeView(-1)} aria-label="Previous period">
                    <ChevronLeft size={16} />
                  </button>
                  <button type="button" onClick={() => changeView(1)} aria-label="Next period">
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              {(draftMode === "day" || draftMode === "range") && (
                <>
                  <div className="simple-calendar-weekdays" aria-hidden="true">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                      <span key={day}>{day}</span>
                    ))}
                  </div>
                  <div className="simple-calendar-days">
                    {calendarDays.map((date) => {
                      const currentMonth = date.getMonth() === viewMonth.getMonth();
                      const rangeEnd = draftSelection.end ?? draftSelection.start;
                      const value = date.getTime();
                      const inRange =
                        value >= draftSelection.start.getTime() && value <= rangeEnd.getTime();
                      const isStart = isSameDay(date, draftSelection.start);
                      const isEnd = draftSelection.end
                        ? isSameDay(date, draftSelection.end)
                        : false;
                      return (
                        <button
                          type="button"
                          key={`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`}
                          className={`${currentMonth ? "" : "is-outside"} ${inRange ? "is-in-range" : ""} ${isStart ? "is-range-start" : ""} ${isEnd ? "is-range-end" : ""}`}
                          onClick={() => selectDay(date)}
                          aria-label={formatDate(date)}
                        >
                          {date.getDate()}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {draftMode === "month" && (
                <div className="simple-calendar-months">
                  {monthNames.map((month, index) => {
                    const isSelected =
                      draftSelection.start.getFullYear() === viewMonth.getFullYear() &&
                      draftSelection.start.getMonth() === index;
                    return (
                      <button
                        type="button"
                        key={month}
                        className={isSelected ? "is-selected" : ""}
                        onClick={() => {
                          const start = new Date(viewMonth.getFullYear(), index, 1);
                          const end = new Date(viewMonth.getFullYear(), index + 1, 0);
                          setDraftSelection({ start, end });
                        }}
                      >
                        {month}
                      </button>
                    );
                  })}
                </div>
              )}

              {draftMode === "year" && (
                <div className="simple-calendar-years">
                  {visibleYears.map((year) => {
                    const isSelected = draftSelection.start.getFullYear() === year;
                    return (
                      <button
                        type="button"
                        key={year}
                        className={isSelected ? "is-selected" : ""}
                        onClick={() =>
                          setDraftSelection({
                            start: new Date(year, 0, 1),
                            end: new Date(year, 11, 31),
                          })
                        }
                      >
                        {year}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="simple-calendar-actions">
                <button type="button" onClick={() => setPeriodOpen(false)}>
                  {language === "km" ? "បោះបង់" : "Cancel"}
                </button>
                <button
                  type="button"
                  className="is-primary"
                  disabled={!draftSelection.end}
                  onClick={() => {
                    if (!draftSelection.end) return;
                    onApply({
                      mode: draftMode,
                      selection: { start: draftSelection.start, end: draftSelection.end },
                    });
                    setPeriodOpen(false);
                  }}
                >
                  {language === "km" ? "អនុវត្ត" : "Apply"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function OverviewCards({ data, language }: { data: DashboardData | null; language: "en" | "km" }) {
  const km = language === "km";
  const stats = [
    { label: km ? "កំណត់ត្រាសរុប" : "Total records", value: data?.totalRecords, tone: "blue", icon: Database },
    { label: km ? "ទិន្នន័យអាចស្ទួន" : "Potential duplicates", value: data?.potentialDuplicates, tone: "orange", icon: Fingerprint },
    {
      label: km ? "អត្តសញ្ញាណបានផ្ទៀងផ្ទាត់" : "Verified identities", value: data?.verifiedIdentities, tone: "green", icon: ShieldCheck,
      caption: data?.verifiedIdentities === null ? (km ? "មិនមានស្ថានភាពផ្ទៀងផ្ទាត់" : "Verification status unavailable") : undefined,
    },
    {
      label: km ? "ពិន្ទុគុណភាពទិន្នន័យ" : "Data quality score",
      value: data?.coreFieldCompleteness == null ? null : percentFormat.format(data.coreFieldCompleteness / 100),
      tone: "green", icon: CircleGauge,
      caption: km ? "កំណត់ត្រាដែលមានលេខយោង និងឈ្មោះចម្បង" : "Records with a reference and primary name",
    },
  ];

  return (
    <section className="simple-stat-grid" aria-label="Identity overview">
      {stats.map((stat) => (
        <article className="simple-stat-card" key={stat.label}>
          <div className="simple-stat-label">
            <span>{stat.label}</span>
            <span className={`simple-stat-icon is-${stat.tone}`} aria-hidden="true">
              <stat.icon size={23} strokeWidth={2} />
            </span>
          </div>
          <strong>{typeof stat.value === "number" ? numberFormat.format(stat.value) : stat.value ?? "—"}</strong>
          {stat.caption && <small className="simple-stat-caption">{stat.caption}</small>}
        </article>
      ))}
    </section>
  );
}

function DashboardPanel({
  icon: Icon,
  title,
  subtitle,
  action,
  className = "",
  children,
}: {
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`simple-panel simple-component-panel ${className}`}>
      <div className="simple-component-heading">
        <div className="simple-component-title">
          {Icon && (
            <span aria-hidden="true">
              <Icon size={18} />
            </span>
          )}
          <div>
            <h2>{title}</h2>
            {subtitle && <small>{subtitle}</small>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function MatchingActivity({ data, message, language }: { data: DashboardData | null; message: string | null; language: "en" | "km" }) {
  const activity = data?.activity ?? [];
  const hasComparisons = activity.some((bucket) => bucket.comparisons > 0);
  const formatter = new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    ...(data?.bucketSize === "year"
      ? { year: "numeric" }
      : data?.bucketSize === "month"
        ? { month: "short", year: "numeric" }
        : { month: "short", day: "numeric" }),
  });
  const formatBucket = (bucket: string) => formatter.format(new Date(`${bucket}T00:00:00Z`));

  return (
    <DashboardPanel title={language === "km" ? "សកម្មភាពផ្គូផ្គង" : "Matching activity"} subtitle={language === "km" ? "ការប្រៀបធៀបដែលបានរក្សាទុក · UTC" : "Saved comparisons · UTC"} className="simple-activity-panel">
      {hasComparisons ? (
        <div className="simple-activity-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={activity} margin={{ top: 10, right: 6, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="simpleDashboardFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
              <XAxis
                dataKey="bucket"
                tickFormatter={formatBucket}
                minTickGap={18}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                dy={8}
              />
              <YAxis
                domain={[0, "auto"]}
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted)", fontSize: 10 }}
              />
              <Tooltip
                labelFormatter={(bucket) => formatBucket(String(bucket))}
                cursor={{ stroke: "var(--primary)", strokeDasharray: "3 3", strokeOpacity: 0.4 }}
                contentStyle={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  background: "var(--surface)",
                  color: "var(--text)",
                  fontSize: 12,
                  boxShadow: "0 8px 24px rgba(15, 23, 42, 0.1)",
                }}
              />
              <Area
                type="linear"
                dataKey="comparisons"
                name="Saved comparisons"
                stroke="var(--primary)"
                fill="url(#simpleDashboardFill)"
                strokeWidth={3}
                dot={activity.length === 1}
                activeDot={{ r: 4, fill: "var(--primary)" }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="simple-dashboard-chart-message">{message ?? (language === "km" ? "មិនមានការប្រៀបធៀបដែលបានរក្សាទុកសម្រាប់កាលបរិច្ឆេទនេះទេ។" : "No saved comparisons for this period.")}</p>
      )}
    </DashboardPanel>
  );
}

const scriptCategories = [
  { id: "khmer-latin", name: "Khmer vs Latin", color: "#2f8f74" },
  { id: "khmer-khmer", name: "Khmer vs Khmer", color: "#6366f1" },
  { id: "latin-latin", name: "Latin vs Latin", color: "#0ea5e9" },
  { id: "mixed", name: "Mixed scripts", color: "#b45309" },
  { id: "unknown", name: "Unknown script", color: "#64748b" },
];

const renderActiveDonutSector = (props: any) => {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
  return (
    <g>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius - 1}
        outerRadius={outerRadius + 5}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        stroke="var(--surface)"
        strokeWidth={2}
      />
    </g>
  );
};

const CustomDonutTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    return (
      <div className="simple-donut-tooltip">
        <div className="simple-donut-tooltip-header">
          <span className="simple-donut-tooltip-dot" style={{ background: data.payload.color }} />
          <span className="simple-donut-tooltip-title">{data.name}</span>
        </div>
        <div className="simple-donut-tooltip-stat">
          <strong>{data.payload.percentage}</strong>
          <span>of saved comparisons</span>
        </div>
      </div>
    );
  }
  return null;
};

function ScriptMatchingDistribution({ scripts, message, language }: { scripts: DashboardData["scripts"]; message: string | null; language: "en" | "km" }) {
  const [activeCategory, setActiveCategory] = useState<string>();
  const total = scripts.reduce((sum, script) => sum + script.count, 0);
  const scriptMatchData = scriptCategories.flatMap((category) => {
    const count = scripts.find((script) => script.scriptPair === category.id)?.count ?? 0;
    return count > 0 ? [{ ...category, count, percentage: percentFormat.format(count / total) }] : [];
  });
  const activeScript = scriptMatchData.find((script) => script.id === activeCategory);

  return (
    <DashboardPanel title={language === "km" ? "ការបែងចែកអក្សរ" : "Script distribution"} className="simple-script-panel">
      {scriptMatchData.length > 0 ? (
        <div className="simple-donut-wrapper">
          <ResponsiveContainer width="100%" height={210}>
            <PieChart>
              <Pie
                data={scriptMatchData}
                dataKey="count"
                nameKey="name"
                cx="50%"
                cy="50%"
                startAngle={90}
                endAngle={-270}
                innerRadius={52}
                outerRadius={86}
                stroke="var(--surface)"
                strokeWidth={3}
                isAnimationActive={true}
                animationBegin={100}
                animationDuration={900}
                animationEasing="ease-out"
                activeShape={renderActiveDonutSector}
                onMouseEnter={(_, index) => setActiveCategory(scriptMatchData[index]?.id)}
                onMouseLeave={() => setActiveCategory(undefined)}
              >
                {scriptMatchData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip content={<CustomDonutTooltip />} />
              <text
                x="50%"
                y="48%"
                textAnchor="middle"
                dominantBaseline="middle"
                className="simple-donut-center-val"
              >
                {activeScript?.percentage ?? "100%"}
              </text>
              <text
                x="50%"
                y="59%"
                textAnchor="middle"
                dominantBaseline="middle"
                className="simple-donut-center-label"
              >
                {activeScript?.name ?? "Total"}
              </text>
            </PieChart>
          </ResponsiveContainer>
          <div className="simple-donut-legend">
            {scriptMatchData.map((item) => (
              <button
                type="button"
                key={item.name}
                className={`simple-donut-legend-item ${activeCategory === item.id ? "is-active" : ""}`}
                onMouseEnter={() => setActiveCategory(item.id)}
                onMouseLeave={() => setActiveCategory(undefined)}
                onFocus={() => setActiveCategory(item.id)}
                onBlur={() => setActiveCategory(undefined)}
              >
                <i style={{ background: item.color }} />
                <span>{item.name}</span>
                <span className="simple-donut-legend-val">{item.percentage}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="simple-dashboard-chart-message">{message ?? (language === "km" ? "មិនមានការប្រៀបធៀបដែលបានរក្សាទុកសម្រាប់កាលបរិច្ឆេទនេះទេ។" : "No saved comparisons for this period.")}</p>
      )}
    </DashboardPanel>
  );
}

export default function CompleteDashboard({ language = "en" }: { language?: "en" | "km" }) {
  const { accessToken, user } = useAuth();
  const canLoadDashboard = user?.role === "ADMIN" || user?.role === "SUPERADMIN";
  const [period, setPeriod] = useState<AppliedPeriod>(() => ({ mode: "range", selection: createInitialSelection() }));
  const [report, setReport] = useState<{ query: string; data: DashboardData | null } | null>(null);
  const from = formatCalendarDay(period.selection.start);
  const to = formatCalendarDay(period.selection.end ?? period.selection.start);
  const query = new URLSearchParams({ from, to }).toString();

  useEffect(() => {
    if (!canLoadDashboard || !accessToken) return;
    const controller = new AbortController();

    void (async () => {
      try {
        const response = await fetch(`/api/v1/dashboard?${query}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = (await response.json()) as { success: boolean; data?: DashboardData };
        if (!payload.success || !payload.data) throw new Error("Invalid dashboard response");
        if (!controller.signal.aborted) setReport({ query, data: payload.data });
      } catch {
        if (!controller.signal.aborted) setReport({ query, data: null });
      }
    })();

    return () => controller.abort();
  }, [accessToken, canLoadDashboard, query]);

  const currentReport = report?.query === query ? report : null;
  const data = canLoadDashboard && accessToken ? currentReport?.data ?? null : null;
  const message = !canLoadDashboard
    ? "Dashboard metrics are available to administrators."
    : !accessToken || (currentReport && !data)
      ? "Dashboard metrics are unavailable."
      : data ? null : "Loading saved comparisons…";

  return (
    <div className="simple-dashboard">
      <DashboardHeader period={period} onApply={setPeriod} language={language} />
      <OverviewCards data={data} language={language} />
      <div className="simple-dashboard-insights">
        <MatchingActivity data={data} message={message} language={language} />
        <ScriptMatchingDistribution scripts={data?.scripts ?? []} message={message} language={language} />
      </div>
    </div>
  );
}
