import { useMemo, useState } from 'react';
import {
  CloudOff,
  Droplets,
  FileDown,
  HardDrive,
  Info,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DATA_CENTER_LOCATIONS,
  DATA_CENTER_PROFILES,
  RESEARCH_CITATIONS,
  StorageTypeId,
} from '../config/sustainabilityModel';
import { exportSustainabilityPdf } from '../core/pdfReport';
import {
  DataUnit,
  SustainabilityInputs,
  computeSustainability,
  formatCompactNumber,
  formatCurrency,
} from '../core/sustainabilityCalc';
import { ThemeDefinition } from '../core/theme';
import { AnimatedCounter } from './AnimatedCounter';

interface SustainabilityPageProps {
  inputs: SustainabilityInputs;
  onInputsChange: (next: SustainabilityInputs) => void;
  theme: ThemeDefinition;
}

export function SustainabilityPage({ inputs, onInputsChange, theme }: SustainabilityPageProps) {
  const [barMetric, setBarMetric] = useState<'water' | 'energy' | 'carbon'>('water');
  const [lineMetric, setLineMetric] = useState<'water' | 'energy'>('water');

  const result = useMemo(() => computeSustainability(inputs), [inputs]);
  const profile = DATA_CENTER_PROFILES[inputs.storageType];
  const location = DATA_CENTER_LOCATIONS[inputs.location];

  const barData = useMemo(() => {
    if (barMetric === 'water') {
      return [
        {
          name: `${profile.shortLabel} · ${location.label}`,
          value: Number(result.traditional.waterLiters.toFixed(2)),
          fill: '#64748b',
        },
        {
          name: 'DNA Storage',
          value: Number(result.dna.waterLiters.toFixed(2)),
          fill: theme.previewAccent,
        },
      ];
    }
    if (barMetric === 'energy') {
      return [
        {
          name: `${profile.shortLabel} · ${location.label}`,
          value: Number(result.traditional.energyKwh.toFixed(2)),
          fill: '#64748b',
        },
        {
          name: 'DNA Storage',
          value: Number(result.dna.energyKwh.toFixed(2)),
          fill: '#10b981',
        },
      ];
    }
    return [
      {
        name: `${profile.shortLabel} · ${location.label}`,
        value: Number(result.traditional.carbonKg.toFixed(2)),
        fill: '#64748b',
      },
      {
        name: 'DNA Storage',
        value: Number(result.dna.carbonKg.toFixed(2)),
        fill: '#f59e0b',
      },
    ];
  }, [barMetric, location.label, profile.shortLabel, result, theme.previewAccent]);

  const barUnit = barMetric === 'water' ? 'L' : barMetric === 'energy' ? 'kWh' : 'kg CO2e';
  const totalWaterForPie = result.traditional.waterLiters || 1;

  const formatSpace = (m2: number): string => {
    if (m2 >= 1) return `${formatCompactNumber(m2, 1)} m²`;
    if (m2 >= 0.0001) return `${(m2 * 10000).toFixed(2)} cm²`;
    return `${(m2 * 1e6).toFixed(3)} mm²`;
  };

  const formatDnaMass = (grams: number): string => {
    if (grams >= 1) return `${grams.toFixed(2)} g`;
    if (grams >= 0.001) return `${(grams * 1000).toFixed(2)} mg`;
    if (grams >= 1e-6) return `${(grams * 1e6).toFixed(2)} µg`;
    return `${(grams * 1e9).toFixed(2)} ng`;
  };

  const tooltipStyle = {
    backgroundColor: theme.chartTooltipBg,
    border: `1px solid ${theme.chartTooltipBorder}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: theme.chartTooltipText,
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--hv-text)] [text-wrap:balance]">
            Sustainability Impact Dashboard
          </h1>
          <p className="text-sm sm:text-base text-[var(--hv-text-muted)] mt-2 leading-relaxed">
            Compare cooling water, electricity, carbon emissions, physical footprint, and estimated cost between traditional data centers and passive DNA archives.
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportSustainabilityPdf(inputs, result)}
          className="helix-cta flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileDown className="w-4 h-4" />
          <span>Export PDF Report</span>
        </button>
      </div>

      {/* Controls Bar */}
      <section className="glass-panel rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 items-end">
        <div className="space-y-2">
          <label htmlFor="data-amount" className="text-xs font-medium text-[var(--hv-text-secondary)] block">
            Data Volume to Store
          </label>
          <div className="flex gap-2">
            <input
              id="data-amount"
              type="number"
              min={1}
              max={10000}
              value={inputs.amount}
              onChange={(e) => {
                const n = Number(e.target.value);
                onInputsChange({ ...inputs, amount: Number.isFinite(n) && n > 0 ? n : 1 });
              }}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] text-sm font-mono tabular-nums text-[var(--hv-text)] focus:outline-none focus:border-[var(--hv-accent)]"
            />
            <select
              aria-label="Data unit"
              value={inputs.unit}
              onChange={(e) => onInputsChange({ ...inputs, unit: e.target.value as DataUnit })}
              className="px-3 py-2 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] text-sm font-mono text-[var(--hv-accent-text)] focus:outline-none focus:border-[var(--hv-accent)] cursor-pointer"
            >
              {(['MB', 'GB', 'TB', 'PB'] as DataUnit[]).map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="storage-years" className="font-medium text-[var(--hv-text-secondary)]">
              Archive Duration
            </label>
            <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-300">
              {inputs.years} years
            </span>
          </div>
          <input
            id="storage-years"
            type="range"
            min={5}
            max={200}
            step={5}
            value={Math.min(200, Math.max(5, inputs.years))}
            onChange={(e) => onInputsChange({ ...inputs, years: Number(e.target.value) })}
            className="helix-slider emerald"
          />
          <div className="flex justify-between text-[10px] font-mono text-[var(--hv-text-subtle)]">
            <span>5 yrs</span>
            <span>50 yrs</span>
            <span>100 yrs</span>
            <span>200 yrs</span>
          </div>
        </div>

        <div className="space-y-2 sm:col-span-2 lg:col-span-2">
          <label htmlFor="dc-type" className="text-xs font-medium text-[var(--hv-text-secondary)] block">
            Traditional Data Center Baseline
          </label>
          <select
            id="dc-type"
            value={inputs.storageType}
            onChange={(e) =>
              onInputsChange({ ...inputs, storageType: e.target.value as StorageTypeId })
            }
            className="w-full px-3 py-2 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] text-sm text-[var(--hv-text)] focus:outline-none focus:border-[var(--hv-accent)] cursor-pointer"
          >
            {Object.values(DATA_CENTER_PROFILES).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} (PUE {p.pue}, refresh every {p.refreshCycleYears} yrs)
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="dc-location" className="text-xs font-medium text-[var(--hv-text-secondary)] block">
            Data center location
          </label>
          <select
            id="dc-location"
            value={inputs.location}
            onChange={(e) =>
              onInputsChange({
                ...inputs,
                location: e.target.value as keyof typeof DATA_CENTER_LOCATIONS,
              })
            }
            className="w-full px-3 py-2 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] text-sm text-[var(--hv-text)] focus:outline-none focus:border-[var(--hv-accent)] cursor-pointer"
          >
            {Object.values(DATA_CENTER_LOCATIONS).map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <p className="text-xs text-[var(--hv-text-muted)] -mt-5">
        Estimates based on published research and regional climate, not live measurements.
      </p>

      {/* Big Animated Savings Counters */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="glass-panel rounded-xl p-6 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--hv-text-muted)]">
            <span className="font-medium">Water Saved</span>
            <Droplets className="w-4 h-4 text-[var(--hv-accent)]" />
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-[var(--hv-accent-text)]">
            <AnimatedCounter
              value={result.waterSavedLiters}
              formatter={(v) => `${formatCompactNumber(v, 1)} L`}
            />
          </div>
          <div className="text-xs text-[var(--hv-text-muted)]">
            <span className="text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {result.waterReductionPercent.toFixed(1)}% less
            </span>{' '}
            than {profile.shortLabel}
          </div>
        </div>

        <div className="glass-panel rounded-xl p-6 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--hv-text-muted)]">
            <span className="font-medium">Electricity Saved</span>
            <Zap className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-emerald-600 dark:text-emerald-300">
            <AnimatedCounter
              value={result.energySavedKwh}
              formatter={(v) => `${formatCompactNumber(v, 1)} kWh`}
            />
          </div>
          <div className="text-xs text-[var(--hv-text-muted)]">
            Powers ~
            <span className="font-mono tabular-nums text-[var(--hv-text)]">
              {formatCompactNumber(result.homesPoweredOneYear, 1)}
            </span>{' '}
            homes for a year
          </div>
        </div>

        <div className="glass-panel rounded-xl p-6 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--hv-text-muted)]">
            <span className="font-medium">Carbon Avoided</span>
            <CloudOff className="w-4 h-4 text-amber-500 dark:text-amber-400" />
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-amber-600 dark:text-amber-300">
            <AnimatedCounter
              value={result.carbonSavedKg}
              formatter={(v) => `${formatCompactNumber(v, 1)} kg`}
            />
          </div>
          <div className="text-xs text-[var(--hv-text-muted)]">
            CO₂e · ~
            <span className="font-mono tabular-nums text-[var(--hv-text)]">
              {formatCompactNumber(result.carsOffRoadOneYear, 1)}
            </span>{' '}
            cars off the road for 1 year
          </div>
        </div>
      </section>

      {/* Human-Scale Water Impact Callout */}
      <div className="rounded-xl p-5 bg-[var(--hv-accent-soft)] border border-[var(--hv-accent-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm sm:text-base font-semibold text-[var(--hv-text)]">
            That saved water could supply{' '}
            <span className="text-[var(--hv-accent-text)] font-mono tabular-nums">
              {formatCompactNumber(result.indianHouseholdsOneDay, 0)}
            </span>{' '}
            Indian households for a full day.
          </div>
          <p className="text-xs text-[var(--hv-text-muted)]">
            Based on CPHEEO / IS 1172 standard of 135 L per person per day × 4.4 average household size (~594 L/household/day).
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-300 shrink-0">
          {formatDnaMass(result.dna.dnaMassGrams)} of encapsulated DNA
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 glass-panel rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--hv-text)]">Direct Footprint Comparison</h2>
            <div className="flex p-1 bg-[var(--hv-input-bg)] border border-[var(--hv-border)] rounded-lg">
              {(['water', 'energy', 'carbon'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setBarMetric(m)}
                  className={`px-2.5 py-1 rounded-md text-xs capitalize transition-colors cursor-pointer ${
                    barMetric === m
                      ? 'bg-[var(--hv-accent-soft)] text-[var(--hv-accent-text)]'
                      : 'text-[var(--hv-text-muted)] hover:text-[var(--hv-text)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.chartGrid} />
                <XAxis dataKey="name" stroke={theme.chartAxis} fontSize={12} />
                <YAxis
                  stroke={theme.chartAxis}
                  fontSize={11}
                  tickFormatter={(v) => formatCompactNumber(Number(v), 0)}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                  contentStyle={tooltipStyle}
                  formatter={(v: unknown) => [`${formatCompactNumber(Number(v), 2)} ${barUnit}`, 'Total']}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={76}>
                  {barData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-7 glass-panel rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--hv-text)]">
                Cumulative Use Over {inputs.years} Years
              </h2>
              <p className="text-[11px] text-[var(--hv-text-muted)]">
                Steps reflect hardware replacement every {profile.refreshCycleYears} yrs vs DNA&apos;s flat passive shelf life
              </p>
            </div>
            <div className="flex p-1 bg-[var(--hv-input-bg)] border border-[var(--hv-border)] rounded-lg">
              {(['water', 'energy'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setLineMetric(m)}
                  className={`px-2.5 py-1 rounded-md text-xs capitalize transition-colors cursor-pointer ${
                    lineMetric === m
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200'
                      : 'text-[var(--hv-text-muted)] hover:text-[var(--hv-text)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.yearlySeries} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.chartGrid} />
                <XAxis
                  dataKey="year"
                  stroke={theme.chartAxis}
                  fontSize={11}
                  tickFormatter={(v) => `Y${v}`}
                />
                <YAxis
                  stroke={theme.chartAxis}
                  fontSize={11}
                  tickFormatter={(v) => formatCompactNumber(Number(v), 0)}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: unknown, name: unknown) => [
                    `${formatCompactNumber(Number(v), 1)} ${lineMetric === 'water' ? 'L' : 'kWh'}`,
                    String(name),
                  ]}
                  labelFormatter={(y) => `Year ${y}`}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey={lineMetric === 'water' ? 'tradWaterL' : 'tradEnergyKwh'}
                  name={`${profile.shortLabel} · ${location.label}`}
                  stroke="#64748b"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey={lineMetric === 'water' ? 'dnaWaterL' : 'dnaEnergyKwh'}
                  name="DNA Storage"
                  stroke={lineMetric === 'water' ? theme.previewAccent : '#10b981'}
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Donut Chart + Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 glass-panel rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--hv-text)]">
              Where Traditional Cooling Water Goes · {location.label}
            </h2>
            <p className="text-xs text-[var(--hv-text-muted)] mt-0.5">
              Breakdown based on Mytton (2021) water usage effectiveness model
            </p>
          </div>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={result.waterBreakdown}
                  dataKey="liters"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={2}
                  stroke={theme.previewBg}
                  strokeWidth={2}
                >
                  {result.waterBreakdown.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: unknown) => [
                    `${formatCompactNumber(Number(v), 1)} L (${((Number(v) / totalWaterForPie) * 100).toFixed(1)}%)`,
                    '',
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {result.waterBreakdown.map((slice) => (
              <div key={slice.name} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[var(--hv-text-secondary)] truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{slice.name}</span>
                </span>
                <span className="font-mono tabular-nums text-[var(--hv-text-muted)]">
                  {((slice.liters / totalWaterForPie) * 100).toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 glass-panel rounded-xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-[var(--hv-border)] flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--hv-text)] flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[var(--hv-text-muted)]" />
              <span>Side-by-Side Metric Ledger</span>
            </h2>
            <span className="text-xs font-mono text-[var(--hv-text-muted)]">
              {inputs.amount} {inputs.unit} · {inputs.years} yrs
            </span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[var(--hv-border)] text-xs text-[var(--hv-text-muted)]">
                  <th className="py-3 px-5 font-medium">Metric</th>
                  <th className="py-3 px-4 font-medium text-right">                  {profile.shortLabel} · {location.label}</th>
                  <th className="py-3 px-4 font-medium text-right">DNA Archive</th>
                  <th className="py-3 px-5 font-medium text-right">Advantage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hv-border)] text-xs sm:text-sm font-mono tabular-nums">
                <tr>
                  <td className="py-3.5 px-5 font-sans text-[var(--hv-text)]">Water Use</td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-text-secondary)]">
                    {formatCompactNumber(result.traditional.waterLiters)} L
                  </td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-accent-text)]">
                    {formatCompactNumber(result.dna.waterLiters)} L
                  </td>
                  <td className="py-3.5 px-5 text-right text-emerald-600 dark:text-emerald-400">
                    −{result.waterReductionPercent.toFixed(1)}%
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-sans text-[var(--hv-text)]">Electricity</td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-text-secondary)]">
                    {formatCompactNumber(result.traditional.energyKwh)} kWh
                  </td>
                  <td className="py-3.5 px-4 text-right text-emerald-600 dark:text-emerald-300">
                    {formatCompactNumber(result.dna.energyKwh)} kWh
                  </td>
                  <td className="py-3.5 px-5 text-right text-emerald-600 dark:text-emerald-400">
                    −{result.energyReductionPercent.toFixed(1)}%
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-sans text-[var(--hv-text)]">Carbon Emissions</td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-text-secondary)]">
                    {formatCompactNumber(result.traditional.carbonKg)} kg
                  </td>
                  <td className="py-3.5 px-4 text-right text-amber-600 dark:text-amber-300">
                    {formatCompactNumber(result.dna.carbonKg)} kg
                  </td>
                  <td className="py-3.5 px-5 text-right text-emerald-600 dark:text-emerald-400">
                    −{result.carbonReductionPercent.toFixed(1)}%
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-sans text-[var(--hv-text)]">Physical Space</td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-text-secondary)]">
                    {formatSpace(result.traditional.spaceM2)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-accent-text)]">
                    {formatSpace(result.dna.spaceM2)}
                  </td>
                  <td className="py-3.5 px-5 text-right text-[var(--hv-text-muted)]">
                    ~{Math.round(result.traditional.spaceM2 / Math.max(1e-12, result.dna.spaceM2)).toLocaleString()}× smaller
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-sans text-[var(--hv-text)]">Media Migrations</td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-text-secondary)]">
                    {result.traditional.refreshCycles}×
                  </td>
                  <td className="py-3.5 px-4 text-right text-emerald-600 dark:text-emerald-300">
                    {result.dna.refreshCycles}×
                  </td>
                  <td className="py-3.5 px-5 text-right text-[var(--hv-text-muted)]">
                    {profile.refreshCycleYears} yr vs 500 yr
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-sans text-[var(--hv-text)]">Est. Archival Cost*</td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-text-secondary)]">
                    {formatCurrency(result.traditional.costUsd)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-[var(--hv-accent-text)]">
                    {formatCurrency(result.dna.costUsd)}
                  </td>
                  <td className="py-3.5 px-5 text-right text-amber-600 dark:text-amber-300">
                    Future target*
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Honest Caveat */}
      <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3">
        <div className="flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs text-[var(--hv-text-secondary)] leading-relaxed">
            <div className="font-semibold text-amber-700 dark:text-amber-200">
              Honest Transparency Note — Estimates &amp; Current Limitations
            </div>
            <p>
              These values are estimates compiled from published research (all constants live in{' '}
              <code className="font-mono text-[var(--hv-text)]">src/config/sustainabilityModel.ts</code>).
              Today, <strong>writing (synthesizing) DNA is slow and extremely expensive</strong>—at
              current commercial oligo pricing, encoding {inputs.amount} {inputs.unit} would cost
              roughly{' '}
              <span className="font-mono text-amber-700 dark:text-amber-200">
                {formatCurrency(result.dnaTodaysCommercialCostUsd)}
              </span>
              . The archival DNA cost column above uses projected enzymatic/array-synthesis target costs (~$1,800/TB) to evaluate long-term feasibility rather than today&apos;s retail lab pricing.
            </p>
          </div>
        </div>
        <div className="pt-3 border-t border-amber-500/20 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-[11px] text-[var(--hv-text-muted)]">
          {RESEARCH_CITATIONS.map((c) => (
            <div key={c.id}>
              <span className="font-medium text-[var(--hv-text)]">{c.author}</span> · {c.publication}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
