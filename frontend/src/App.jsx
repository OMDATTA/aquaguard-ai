import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  Download,
  Droplets,
  FileSpreadsheet,
  FlaskConical,
  Gauge,
  GitBranch,
  History,
  Info,
  LayoutDashboard,
  LoaderCircle,
  Menu,
  RefreshCw,
  ShieldCheck,
  Thermometer,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'quality', label: 'Water quality', icon: FlaskConical },
  { id: 'pipeline', label: 'Pipeline flow', icon: GitBranch },
  { id: 'readings', label: 'Readings', icon: History },
  { id: 'about', label: 'About this project', icon: Info },
];

const DEFAULT_FORM = {
  ph: '7.2',
  turbidity_ntu: '0.8',
  temperature_c: '24.5',
  inlet_flow_lpm: '5.4',
  outlet_flow_lpm: '5.2',
};

const SAMPLE_SCENARIOS = {
  normal: {
    ph: 7.2,
    turbidity_ntu: 0.8,
    temperature_c: 24.5,
    inlet_flow_lpm: 5.4,
    outlet_flow_lpm: 5.25,
  },
  quality: {
    ph: 6.1,
    turbidity_ntu: 4.8,
    temperature_c: 25.6,
    inlet_flow_lpm: 5.3,
    outlet_flow_lpm: 5.15,
  },
  leak: {
    ph: 7.25,
    turbidity_ntu: 0.7,
    temperature_c: 24.2,
    inlet_flow_lpm: 7.6,
    outlet_flow_lpm: 4.8,
  },
};

const formatNumber = (value, digits = 1) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(digits);
};

const formatTime = (value, options = {}) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time unavailable';
  return date.toLocaleString([], options);
};

const chartTime = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

function makeLocalReading(scenario = 'normal') {
  const base = SAMPLE_SCENARIOS[scenario] || SAMPLE_SCENARIOS.normal;
  const jitter = (amount) => (Math.random() - 0.5) * amount;
  return {
    device_id: 'AQUAGUARD-DEMO-01',
    timestamp: new Date().toISOString(),
    ph: Number((base.ph + jitter(scenario === 'normal' ? 0.2 : 0.08)).toFixed(2)),
    turbidity_ntu: Number(Math.max(0.05, base.turbidity_ntu + jitter(0.16)).toFixed(2)),
    temperature_c: Number((base.temperature_c + jitter(0.8)).toFixed(1)),
    inlet_flow_lpm: Number((base.inlet_flow_lpm + jitter(0.25)).toFixed(2)),
    outlet_flow_lpm: Number((base.outlet_flow_lpm + jitter(0.18)).toFixed(2)),
  };
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.detail || `Request failed (${response.status})`);
  }
  return body;
}

function StatusPill({ children, tone = 'neutral', dot = true }) {
  return (
    <span className={`status-pill status-${tone}`}>
      {dot && <span className="status-dot" />}
      {children}
    </span>
  );
}

function SectionTitle({ eyebrow, title, description, action }) {
  return (
    <div className="section-title-row">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="section-action">{action}</div>}
    </div>
  );
}

function MetricCard({ label, value, unit, caption, icon: Icon, accent = 'teal', trend }) {
  return (
    <article className={`metric-card metric-${accent}`}>
      <div className="metric-card-top">
        <span>{label}</span>
        <span className="metric-icon"><Icon size={18} strokeWidth={1.8} /></span>
      </div>
      <div className="metric-reading">
        <strong>{value}</strong>
        {unit && <span>{unit}</span>}
      </div>
      <div className="metric-card-bottom">
        <span>{caption}</span>
        {trend && <span className="metric-trend">{trend}</span>}
      </div>
    </article>
  );
}

function Panel({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action && <div className="panel-action">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function RiskMeter({ score = 0 }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const tone = safeScore >= 70 ? 'high' : safeScore >= 38 ? 'medium' : 'low';
  return (
    <div className={`risk-meter risk-${tone}`} style={{ '--risk-score': `${safeScore}%` }}>
      <div className="risk-meter-inner">
        <strong>{Math.round(safeScore)}</strong>
        <span>out of 100</span>
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon = Info, title, description }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon size={20} /></span>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

function OverviewPage({
  current,
  analysis,
  history,
  source,
  onAnalyzeScenario,
  onNavigate,
  busy,
}) {
  const chartRows = useMemo(
    () => history.slice(-24).map((row) => ({
      ...row,
      time: chartTime(row.timestamp),
    })),
    [history],
  );
  const quality = analysis?.quality;
  const leakage = analysis?.leakage;
  const riskTone = !quality ? 'neutral' : quality.combined_score >= 70 ? 'danger' : quality.combined_score >= 38 ? 'warning' : 'good';
  const leakTone = !leakage?.available ? 'neutral' : leakage.flag ? 'danger' : 'good';

  return (
    <div className="page-content">
      <SectionTitle
        eyebrow="ENVIRONMENTAL MONITORING"
        title="Water monitoring"
        description="A quick view of your latest sensor readings and system checks."
        action={(
          <div className="action-row">
            <button className="button button-light" onClick={() => onAnalyzeScenario('normal')} disabled={busy}>
              <RefreshCw size={15} /> Try demo reading
            </button>
            <button className="button button-primary" onClick={() => onNavigate('quality')}>
              <FlaskConical size={15} /> Test a reading
            </button>
          </div>
        )}
      />

      <div className="notice-bar">
        <Info size={17} />
        <p><strong>Prototype:</strong> readings may be simulated. This project screens pH and turbidity indicators; it does not certify water as safe to drink or confirm a pipeline leak.</p>
        <span className="source-pill">{source === 'upstash' ? 'DEVICE HISTORY' : 'DEMO DATA'}</span>
      </div>

      <div className="metrics-grid">
        <MetricCard label="pH level" value={formatNumber(current?.ph, 2)} unit="pH" caption="Screening reference: 6.5–8.5" icon={Droplets} accent="teal" />
        <MetricCard label="Turbidity" value={formatNumber(current?.turbidity_ntu, 2)} unit="NTU" caption="Water cloudiness indicator" icon={WavesIcon} accent="blue" />
        <MetricCard label="Temperature" value={formatNumber(current?.temperature_c, 1)} unit="°C" caption="Water temperature" icon={Thermometer} accent="amber" />
        <MetricCard label="Flow difference" value={formatNumber(leakage?.flow_delta_lpm, 2)} unit="L/min" caption="Inlet minus outlet flow" icon={Activity} accent="violet" />
      </div>

      <div className="dashboard-grid dashboard-grid-main">
        <Panel
          title="Sensor readings"
          subtitle="Recent pH and turbidity values from the selected data source."
          className="chart-panel"
          action={<span className="subtle-label">Last 24 readings</span>}
        >
          {chartRows.length ? (
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={245}>
                <AreaChart data={chartRows} margin={{ top: 8, right: 6, bottom: 0, left: -20 }}>
                  <defs>
                    <linearGradient id="phFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2f8274" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#2f8274" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#e8eeeb" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fill: '#84938d', fontSize: 11 }} interval="preserveStartEnd" />
                  <YAxis yAxisId="ph" domain={[4, 10]} tickLine={false} axisLine={false} tick={{ fill: '#84938d', fontSize: 11 }} />
                  <YAxis yAxisId="turbidity" orientation="right" domain={[0, 'auto']} tickLine={false} axisLine={false} tick={{ fill: '#84938d', fontSize: 11 }} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area yAxisId="ph" type="monotone" dataKey="ph" name="pH" stroke="#2f8274" fill="url(#phFill)" strokeWidth={2.3} activeDot={{ r: 4 }} />
                  <Line yAxisId="turbidity" type="monotone" dataKey="turbidity_ntu" name="Turbidity (NTU)" stroke="#d09b4b" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
              <div className="chart-legend"><span><i className="legend-dot dot-teal" /> pH</span><span><i className="legend-dot dot-amber" /> Turbidity (NTU)</span></div>
            </div>
          ) : <EmptyState title="No readings yet" description="Load a demo reading or send a reading from your ESP32." />}
        </Panel>

        <Panel title="Water quality check" subtitle="Machine-learning estimate combined with a fuzzy-rule score." className="quality-summary-panel" action={<StatusPill tone={riskTone}>{quality?.status || 'Not analysed'}</StatusPill>}>
          {quality ? (
            <>
              <div className="quality-summary">
                <RiskMeter score={quality.combined_score} />
                <div className="quality-summary-copy">
                  <span className="small-heading">Combined screening score</span>
                  <strong>{quality.combined_score.toFixed(1)}<small> / 100</small></strong>
                  <p>{quality.fuzzy_band} fuzzy assessment</p>
                </div>
              </div>
              <div className="score-line-list">
                <ScoreLine label="Random Forest risk estimate" value={(quality.risk_probability || 0) * 100} suffix="%" />
                <ScoreLine label="Fuzzy-rule score" value={quality.fuzzy_score || 0} suffix="/100" />
              </div>
              <p className="micro-note">The model was trained on synthetic examples. Its output is a demonstration score, not a real-world health-risk probability.</p>
              <button className="link-button" onClick={() => onNavigate('quality')}>View water quality details <ArrowUpRight size={15} /></button>
            </>
          ) : <EmptyState title="Analysis not run" description="Analyse a reading to see the screening estimate." />}
        </Panel>
      </div>

      <div className="dashboard-grid dashboard-grid-bottom">
        <Panel title="Pipeline flow" subtitle="Comparison between upstream and downstream flow meters." className="flow-summary-panel" action={<StatusPill tone={leakTone}>{leakage?.status || 'Waiting for two meters'}</StatusPill>}>
          {leakage?.available ? (
            <>
              <div className="flow-pair">
                <FlowReading label="Inlet flow" value={current?.inlet_flow_lpm} color="teal" />
                <FlowReading label="Outlet flow" value={current?.outlet_flow_lpm} color="blue" />
              </div>
              <div className="flow-compare-track">
                <span style={{ width: `${Math.min(100, (Number(current?.outlet_flow_lpm || 0) / Math.max(Number(current?.inlet_flow_lpm || 1), 0.01)) * 100)}%` }} />
              </div>
              <div className="flow-summary-footer">
                <span>Difference: <strong>{formatNumber(leakage.flow_delta_lpm, 2)} L/min</strong></span>
                <span>{Math.round((leakage.flow_ratio || 0) * 100)}% of inlet</span>
              </div>
              <p className="micro-note">An imbalance can have other causes, such as meter error, branches, tanks or normal water use.</p>
              <button className="link-button" onClick={() => onNavigate('pipeline')}>Open flow monitor <ArrowUpRight size={15} /></button>
            </>
          ) : <EmptyState title="Two flow readings needed" description="Add paired inlet and outlet measurements to check for an unusual difference." />}
        </Panel>

        <Panel title="What to check" subtitle="Suggestions based on the latest reading." className="recommendation-panel">
          {analysis?.next_steps?.length ? (
            <ul className="recommendation-list">
              {analysis.next_steps.map((step, index) => <li key={`${index}-${step}`}><span className="recommendation-number">{index + 1}</span><span>{step}</span></li>)}
            </ul>
          ) : <EmptyState title="No suggestions yet" description="Run an analysis to get a short checklist." />}
        </Panel>
      </div>

      <QuickInput onAnalyzeScenario={onAnalyzeScenario} busy={busy} />
    </div>
  );
}

function WavesIcon(props) {
  return <Droplets {...props} />;
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((item) => <div key={item.dataKey}><span style={{ background: item.color }} />{item.name}: <b>{formatNumber(item.value, 2)}</b></div>)}
    </div>
  );
}

function ScoreLine({ label, value, suffix }) {
  const width = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="score-line">
      <div><span>{label}</span><strong>{formatNumber(value, 1)}{suffix}</strong></div>
      <div className="progress-track"><span style={{ width: `${width}%` }} /></div>
    </div>
  );
}

function FlowReading({ label, value, color }) {
  return (
    <div className="flow-reading">
      <span className={`flow-reading-marker marker-${color}`} />
      <div><span>{label}</span><strong>{formatNumber(value, 2)} <small>L/min</small></strong></div>
    </div>
  );
}

function QuickInput({ onAnalyzeScenario, busy }) {
  return (
    <div className="quick-input-card">
      <div>
        <span className="eyebrow">TRY THE TOOL</span>
        <h2>See how AquaGuard responds to different readings.</h2>
        <p>These examples are simulated. They help you explore the dashboard without connecting a sensor.</p>
      </div>
      <div className="scenario-actions">
        <button className="scenario-button" onClick={() => onAnalyzeScenario('normal')} disabled={busy}><CheckCircle2 size={16} /> Typical reading</button>
        <button className="scenario-button" onClick={() => onAnalyzeScenario('quality')} disabled={busy}><AlertTriangle size={16} /> Quality warning</button>
        <button className="scenario-button" onClick={() => onAnalyzeScenario('leak')} disabled={busy}><GitBranch size={16} /> Flow imbalance</button>
      </div>
    </div>
  );
}

function QualityPage({ current, analysis, form, setForm, onSubmit, onScenario, busy, message }) {
  const quality = analysis?.quality;
  const tone = !quality ? 'neutral' : quality.combined_score >= 70 ? 'danger' : quality.combined_score >= 38 ? 'warning' : 'good';
  return (
    <div className="page-content">
      <SectionTitle eyebrow="WATER QUALITY" title="Check a water sample" description="Enter sensor readings to run the model and fuzzy-rule screening. The tool is for learning and early-warning experiments." />
      <div className="notice-bar notice-amber"><AlertCircle size={17} /><p><strong>Not a drinking-water test.</strong> pH and turbidity alone cannot identify pathogens, metals, pesticides or many dissolved contaminants. Use a certified laboratory for water-safety decisions.</p></div>
      <div className="quality-layout">
        <Panel title="Sensor readings" subtitle="Use your own measurements or load an example." className="input-panel-large">
          <form className="sensor-form" onSubmit={onSubmit}>
            <div className="form-grid">
              <label>pH level <span>0 to 14</span><input type="number" min="0" max="14" step="0.01" value={form.ph} onChange={(event) => setForm({ ...form, ph: event.target.value })} required /></label>
              <label>Turbidity <span>NTU</span><input type="number" min="0" max="1000" step="0.01" value={form.turbidity_ntu} onChange={(event) => setForm({ ...form, turbidity_ntu: event.target.value })} required /></label>
              <label>Water temperature <span>°C</span><input type="number" min="-20" max="100" step="0.1" value={form.temperature_c} onChange={(event) => setForm({ ...form, temperature_c: event.target.value })} required /></label>
              <label>Inlet flow <span>L/min · upstream meter</span><input type="number" min="0" max="10000" step="0.01" value={form.inlet_flow_lpm} onChange={(event) => setForm({ ...form, inlet_flow_lpm: event.target.value })} /></label>
              <label>Outlet flow <span>L/min · downstream meter</span><input type="number" min="0" max="10000" step="0.01" value={form.outlet_flow_lpm} onChange={(event) => setForm({ ...form, outlet_flow_lpm: event.target.value })} /></label>
            </div>
            <div className="form-footer form-footer-stacked">
              <div className="scenario-actions compact-scenarios">
                <button type="button" className="text-button" onClick={() => onScenario('normal')}>Typical example</button>
                <button type="button" className="text-button" onClick={() => onScenario('quality')}>Quality warning</button>
                <button type="button" className="text-button" onClick={() => onScenario('leak')}>Flow imbalance</button>
              </div>
              <button className="button button-primary" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : <Activity size={16} />} Analyze sample</button>
            </div>
            {message && <p className="form-message">{message}</p>}
          </form>
        </Panel>
        <Panel title="Screening result" subtitle="Combined ML and fuzzy-rule indicator" action={quality ? <StatusPill tone={tone}>{quality.status}</StatusPill> : null} className="quality-result-panel">
          {quality ? (
            <>
              <div className="quality-result-top"><RiskMeter score={quality.combined_score} /><div><span className="small-heading">Combined score</span><strong>{quality.combined_score.toFixed(1)}<small> / 100</small></strong><p>{quality.fuzzy_band} fuzzy band</p></div></div>
              <div className="result-detail-list">
                <ScoreLine label="Random Forest risk estimate" value={(quality.risk_probability || 0) * 100} suffix="%" />
                <ScoreLine label="Fuzzy-rule score" value={quality.fuzzy_score} suffix="/100" />
              </div>
              <p className="micro-note">{analysis.model_note}. This is a model score from synthetic demonstration data, not a measured health probability.</p>
            </>
          ) : <EmptyState icon={FlaskConical} title="No analysis yet" description="Enter sample values and select Analyze sample." />}
        </Panel>
      </div>
      {analysis?.next_steps?.length > 0 && (
        <Panel title="Suggested checks" subtitle="A short checklist generated from the current readings." className="suggestion-panel">
          <ul className="recommendation-list recommendation-list-large">{analysis.next_steps.map((item, index) => <li key={index}><span className="recommendation-number">{index + 1}</span><span>{item}</span></li>)}</ul>
        </Panel>
      )}
      <div className="reference-note"><Info size={16} /><span>pH and turbidity screening ranges are illustrative project settings. They must not be treated as a complete regulatory standard or substitute for accredited testing.</span></div>
    </div>
  );
}

function PipelinePage({ current, analysis, history }) {
  const leakage = analysis?.leakage;
  const chartRows = history.slice(-30).map((row) => ({ ...row, time: chartTime(row.timestamp) }));
  const maxFlow = Math.max(Number(current?.inlet_flow_lpm || 0), Number(current?.outlet_flow_lpm || 0), 1);
  return (
    <div className="page-content">
      <SectionTitle eyebrow="PIPELINE MONITORING" title="Flow balance" description="Compare readings from two flow meters to look for an unusual difference." />
      <div className="notice-bar"><Info size={17} /><p>For a useful comparison, install calibrated meters upstream and downstream, take readings at the same time, and account for branches, tanks and normal water use.</p></div>
      <div className="metrics-grid metrics-grid-three">
        <MetricCard label="Inlet flow" value={formatNumber(current?.inlet_flow_lpm, 2)} unit="L/min" caption="Upstream meter" icon={ArrowDownRight} accent="teal" />
        <MetricCard label="Outlet flow" value={formatNumber(current?.outlet_flow_lpm, 2)} unit="L/min" caption="Downstream meter" icon={ArrowUpRight} accent="blue" />
        <MetricCard label="Flow difference" value={formatNumber(leakage?.flow_delta_lpm, 2)} unit="L/min" caption="Calculated difference" icon={GitBranch} accent="violet" />
      </div>
      <div className="dashboard-grid dashboard-grid-main">
        <Panel title="Flow over time" subtitle="Inlet and outlet measurements from the current history." className="chart-panel">
          {chartRows.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={chartRows} margin={{ top: 10, right: 12, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#e8eeeb" strokeDasharray="4 4" vertical={false} />
                <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fill: '#84938d', fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#84938d', fontSize: 11 }} />
                <Tooltip content={<ChartTooltip />} />
                <Line type="monotone" dataKey="inlet_flow_lpm" name="Inlet (L/min)" stroke="#2f8274" strokeWidth={2.3} dot={false} activeDot={{ r: 4 }} />
                <Line type="monotone" dataKey="outlet_flow_lpm" name="Outlet (L/min)" stroke="#648fbd" strokeWidth={2.3} dot={false} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : <EmptyState title="No flow history" description="Load a demo scenario to view flow readings." />}
        </Panel>
        <Panel title="Latest flow comparison" subtitle="Current paired sensor readings." action={leakage?.available ? <StatusPill tone={leakage.flag ? 'danger' : 'good'}>{leakage.status}</StatusPill> : <StatusPill>Not available</StatusPill>}>
          {leakage?.available ? (
            <div className="pipeline-detail">
              <div className="pipeline-bar-row"><span>Inlet</span><div className="pipeline-bar"><span className="bar-teal" style={{ width: `${Number(current?.inlet_flow_lpm || 0) / maxFlow * 100}%` }} /></div><strong>{formatNumber(current?.inlet_flow_lpm, 2)}</strong></div>
              <div className="pipeline-bar-row"><span>Outlet</span><div className="pipeline-bar"><span className="bar-blue" style={{ width: `${Number(current?.outlet_flow_lpm || 0) / maxFlow * 100}%` }} /></div><strong>{formatNumber(current?.outlet_flow_lpm, 2)}</strong></div>
              <div className="pipeline-stat"><span>Difference ratio</span><strong>{Math.round((leakage.flow_ratio || 0) * 100)}%</strong></div>
              <div className="pipeline-stat"><span>Model result</span><strong>{leakage.flag ? 'Check imbalance' : 'No strong imbalance'}</strong></div>
              <p className="micro-note">A possible imbalance is an investigation prompt, not proof of a leak. Inspect the installation and check for legitimate water use.</p>
            </div>
          ) : <EmptyState icon={GitBranch} title="Pair two flow meters" description="A single flow reading is not enough to compare inlet and outlet volumes." />}
        </Panel>
      </div>
    </div>
  );
}

function ReadingsPage({ history, source, onExport }) {
  const rows = [...history].reverse();
  return (
    <div className="page-content">
      <SectionTitle eyebrow="DATA LOG" title="Reading history" description="Review readings returned by the API. Demo readings are generated for the dashboard; persistent device history needs a database." action={<button className="button button-primary" onClick={onExport}><Download size={15} /> Export CSV</button>} />
      <div className="notice-bar"><Info size={17} /><p>Current data source: <strong>{source === 'upstash' ? 'Upstash saved readings' : 'generated demo history'}</strong>. Without a configured database, serverless telemetry requests are analysed but not kept as a permanent history.</p></div>
      <Panel title={`${rows.length} readings`} subtitle="Newest readings appear first." className="table-panel">
        {rows.length ? (
          <div className="table-scroll"><table className="readings-table"><thead><tr><th>Time</th><th>Device</th><th>pH</th><th>Turbidity</th><th>Temp.</th><th>Inlet</th><th>Outlet</th><th>Difference</th></tr></thead><tbody>
            {rows.map((row, index) => {
              const delta = row.inlet_flow_lpm != null && row.outlet_flow_lpm != null ? Number(row.inlet_flow_lpm) - Number(row.outlet_flow_lpm) : null;
              return <tr key={`${row.timestamp}-${index}`}><td>{formatTime(row.timestamp, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td><td>{row.device_id || '—'}</td><td>{formatNumber(row.ph, 2)}</td><td>{formatNumber(row.turbidity_ntu, 2)} NTU</td><td>{formatNumber(row.temperature_c, 1)}°C</td><td>{formatNumber(row.inlet_flow_lpm, 2)}</td><td>{formatNumber(row.outlet_flow_lpm, 2)}</td><td>{formatNumber(delta, 2)} L/min</td></tr>;
            })}
          </tbody></table></div>
        ) : <EmptyState title="No readings to show" description="Load demo data or send a reading from a device." />}
      </Panel>
    </div>
  );
}

function AboutPage() {
  return (
    <div className="page-content">
      <SectionTitle eyebrow="PROJECT NOTES" title="About AquaGuard AI" description="A student project exploring how IoT readings, machine learning and fuzzy logic can work together." />
      <div className="about-grid">
        <Panel title="What this project does" subtitle="A small prototype, not a commercial monitoring system.">
          <p className="about-copy">AquaGuard AI brings together basic water indicators and paired pipeline flow readings. It uses a Random Forest model and a fuzzy-rule score to demonstrate water-quality screening, then uses flow comparison and an Isolation Forest model to flag unusual readings.</p>
          <div className="tech-list"><span>Python</span><span>FastAPI</span><span>React</span><span>Scikit-learn</span><span>Scikit-Fuzzy</span><span>ESP32 / Wokwi</span></div>
        </Panel>
        <Panel title="How the data moves" subtitle="The current Vercel version uses HTTP telemetry.">
          <div className="flow-steps"><div><span>01</span><strong>ESP32 / Wokwi</strong><small>Reads sensor values</small></div><div><span>02</span><strong>HTTP API</strong><small>Sends JSON to FastAPI</small></div><div><span>03</span><strong>Python analysis</strong><small>ML + fuzzy rules</small></div><div><span>04</span><strong>React dashboard</strong><small>Displays results and trends</small></div></div>
        </Panel>
      </div>
      <Panel title="Things to keep in mind" subtitle="Current limitations and sensible next steps." className="limits-panel">
        <ul className="limits-list">
          <li><AlertCircle size={17} /><span><strong>Water safety:</strong> pH and turbidity alone cannot establish whether water is safe. They do not identify bacteria, viruses, heavy metals, pesticides or many dissolved contaminants. Use an accredited laboratory for drinking-water decisions.</span></li>
          <li><AlertCircle size={17} /><span><strong>Demo model:</strong> the default Random Forest is trained on synthetic examples. Its output should not be interpreted as a validated risk probability.</span></li>
          <li><AlertCircle size={17} /><span><strong>Leak monitoring:</strong> a flow difference can also come from meter error, branches, tanks, pressure changes or normal water use. Use calibrated, synchronised meters.</span></li>
          <li><AlertCircle size={17} /><span><strong>Data storage:</strong> add the optional Upstash Redis settings to preserve device readings between serverless requests.</span></li>
          <li><AlertCircle size={17} /><span><strong>Security:</strong> set a device token before accepting telemetry from a real network. Never commit secrets to GitHub.</span></li>
        </ul>
      </Panel>
    </div>
  );
}

function App() {
  const [activePage, setActivePage] = useState('overview');
  const [history, setHistory] = useState([]);
  const [current, setCurrent] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [source, setSource] = useState('demo');
  const [apiState, setApiState] = useState('connecting');
  const [storageEnabled, setStorageEnabled] = useState(false);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [toast, setToast] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const updateForm = useCallback((reading) => {
    setForm({
      ph: String(reading.ph ?? ''),
      turbidity_ntu: String(reading.turbidity_ntu ?? ''),
      temperature_c: String(reading.temperature_c ?? ''),
      inlet_flow_lpm: reading.inlet_flow_lpm == null ? '' : String(reading.inlet_flow_lpm),
      outlet_flow_lpm: reading.outlet_flow_lpm == null ? '' : String(reading.outlet_flow_lpm),
    });
  }, []);

  const analyseReading = useCallback(async (reading, options = {}) => {
    setBusy(true);
    setMessage('');
    try {
      const result = await request(options.telemetry ? '/api/telemetry' : '/api/analyze', {
        method: 'POST',
        body: JSON.stringify(reading),
      });
      setCurrent(reading);
      setAnalysis(result);
      setHistory((previous) => [...previous.filter((row) => row.timestamp !== reading.timestamp), reading].slice(-80));
      updateForm(reading);
      setLastUpdated(new Date());
      setApiState('online');
      setToast(options.telemetry ? 'Telemetry reading analysed.' : 'Reading analysed.');
      return result;
    } catch (error) {
      setApiState('offline');
      setMessage(error.message || 'Could not analyse this reading.');
      setToast('The API could not analyse this reading.');
      return null;
    } finally {
      setBusy(false);
    }
  }, [updateForm]);

  const loadDashboard = useCallback(async () => {
    setApiState('connecting');
    try {
      const [health, result] = await Promise.all([
        request('/api/health'),
        request('/api/history?limit=48'),
      ]);
      const rows = result.readings || [];
      setHistory(rows);
      setSource(result.source?.startsWith('upstash') ? 'upstash' : 'demo');
      setStorageEnabled(Boolean(health.storage_configured));
      setApiState('online');
      if (rows.length) {
        const latest = rows[rows.length - 1];
        setCurrent(latest);
        updateForm(latest);
        const initialAnalysis = await request('/api/analyze', { method: 'POST', body: JSON.stringify(latest) });
        setAnalysis(initialAnalysis);
      }
      setLastUpdated(new Date());
    } catch (error) {
      setApiState('offline');
      setToast(error.message || 'The API is not responding.');
    }
  }, [updateForm]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const runScenario = async (scenario) => {
    const reading = makeLocalReading(scenario);
    updateForm(reading);
    await analyseReading(reading);
  };

  const submitForm = async (event) => {
    event.preventDefault();
    const reading = {
      device_id: 'AQUAGUARD-MANUAL-01',
      timestamp: new Date().toISOString(),
      ph: Number(form.ph),
      turbidity_ntu: Number(form.turbidity_ntu),
      temperature_c: Number(form.temperature_c),
      inlet_flow_lpm: form.inlet_flow_lpm === '' ? null : Number(form.inlet_flow_lpm),
      outlet_flow_lpm: form.outlet_flow_lpm === '' ? null : Number(form.outlet_flow_lpm),
    };
    await analyseReading(reading);
  };

  const exportCsv = () => {
    if (!history.length) {
      setToast('There are no readings to export yet.');
      return;
    }
    const columns = ['timestamp', 'device_id', 'ph', 'turbidity_ntu', 'temperature_c', 'inlet_flow_lpm', 'outlet_flow_lpm'];
    const csv = [columns.join(','), ...history.map((row) => columns.map((column) => {
      const value = row[column] ?? '';
      return `"${String(value).replaceAll('"', '""')}"`;
    }).join(','))].join('\n');
    const file = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `aquaguard-readings-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setToast('CSV report downloaded.');
  };

  const navigate = (page) => {
    setActivePage(page);
    setMobileNavOpen(false);
  };

  const pageTitle = NAV_ITEMS.find((item) => item.id === activePage)?.label || 'Overview';

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-mark"><Droplets size={21} /></span>
          <span>AquaGuard <b>AI</b></span>
          <button className="mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${activePage === id ? 'nav-active' : ''}`} onClick={() => navigate(id)}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{activePage === id && <ChevronDown className="nav-chevron" size={14} />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-device-card">
            <div className="device-card-top"><span className="device-status-dot" /> Demo station</div>
            <strong>AQUAGUARD-01</strong>
            <small>{storageEnabled ? 'Persistent storage enabled' : 'Using demo / session data'}</small>
          </div>
          <div className="sidebar-footer"><span className="footer-watermark"><Droplets size={14} /></span><span>Student IoT project · 2026</span></div>
        </div>
      </aside>

      {mobileNavOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={19} /></button>
            <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-separator">/</span><strong>{pageTitle}</strong></div>
          </div>
          <div className="topbar-actions">
            <span className="last-updated"><Clock3 size={14} /> {lastUpdated ? `Updated ${formatTime(lastUpdated, { hour: '2-digit', minute: '2-digit' })}` : 'Connecting'}</span>
            <StatusPill tone={apiState === 'online' ? 'good' : apiState === 'offline' ? 'danger' : 'neutral'}>{apiState === 'online' ? 'API connected' : apiState === 'offline' ? 'API unavailable' : 'Connecting'}</StatusPill>
            <button className="icon-button" title="Refresh data" onClick={loadDashboard} disabled={busy}><RefreshCw size={16} /></button>
            <button className="button button-primary export-top" onClick={exportCsv}><Download size={15} /> Export</button>
          </div>
        </header>

        {activePage === 'overview' && <OverviewPage current={current} analysis={analysis} history={history} source={source} onAnalyzeScenario={runScenario} onNavigate={navigate} busy={busy} />}
        {activePage === 'quality' && <QualityPage current={current} analysis={analysis} form={form} setForm={setForm} onSubmit={submitForm} onScenario={runScenario} busy={busy} message={message} />}
        {activePage === 'pipeline' && <PipelinePage current={current} analysis={analysis} history={history} />}
        {activePage === 'readings' && <ReadingsPage history={history} source={source} onExport={exportCsv} />}
        {activePage === 'about' && <AboutPage />}

        <footer className="main-footer"><span>AquaGuard AI</span><span>Built as an IoT + machine-learning student project</span><button onClick={() => navigate('about')}>Project notes <CircleHelp size={13} /></button></footer>
      </main>

      {busy && <div className="working-indicator"><LoaderCircle className="spin" size={15} /> Analysing sensor reading…</div>}
      {toast && <div className="toast-message"><CheckCircle2 size={16} /> {toast}</div>}
    </div>
  );
}

export default App;
