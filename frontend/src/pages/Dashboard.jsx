import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { PAYMENT_METHOD_LABELS, monthName, shortMonthName, thisMonth } from "../labels.js";
import { formatMoney, formatShort } from "../money.js";

// Colours shared with styles.css: blue for money out, green for money in.
// Charts don't animate: the numbers appear at once, which also suits people who prefer less motion.
const SPENT_COLOUR = "#2D4BA8";
const EARNED_COLOUR = "#0F6B5E";

export default function Dashboard() {
  const { token } = useAuth();
  const [month, setMonth] = useState(thisMonth());
  const [currency, setCurrency] = useState("INR");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  // Load everything again whenever the month or currency changes.
  useEffect(() => {
    let current = true; // ignore answers that arrive after the user picked something else
    setError("");
    const params = { month, currency };
    Promise.all([
      api("/dashboard/summary", { token, params }),
      api("/dashboard/spending-by-category", { token, params }),
      api("/dashboard/trend", { token, params: { ...params, months: 6 } }),
      api("/dashboard/spending-by-payment-method", { token, params }),
      api("/dashboard/spending-by-tag", { token, params }),
    ])
      .then(([summary, byCategory, trend, byMethod, byTag]) => {
        if (current) setData({ summary, byCategory, trend, byMethod, byTag });
      })
      .catch((problem) => current && setError(problem.message));
    return () => {
      current = false;
    };
  }, [token, month, currency]);

  const money = (amount) => formatMoney(amount, currency);

  return (
    <section className="page" aria-labelledby="dashboard-title">
      <div className="page-head">
        <h1 id="dashboard-title">{monthName(month)}</h1>
        <div className="controls">
          <label className="sr-only" htmlFor="month">
            Month
          </label>
          <input id="month" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          <div className="segmented" role="group" aria-label="Currency">
            {["INR", "EUR"].map((code) => (
              <button key={code} type="button" aria-pressed={currency === code} onClick={() => setCurrency(code)}>
                {code}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && <DashboardBody data={data} money={money} currency={currency} month={month} />}
    </section>
  );
}

function DashboardBody({ data, money, currency, month }) {
  const { summary, byCategory, trend, byMethod, byTag } = data;
  const nothingYet = summary.payments_in + summary.payments_out === 0;

  return (
    <>
      <div className="tiles">
        <Tile label="Spent" value={money(summary.spent_minor)} note={`${summary.payments_out} payments out`} />
        <Tile label="Earned" value={money(summary.earned_minor)} note={`${summary.payments_in} payments in`} tone="good" />
        <Tile
          label="Saved"
          value={money(summary.saved_minor)}
          note={summary.savings_rate_percent === null ? "Nothing earned this month" : `${summary.savings_rate_percent}% of what you earned`}
          tone={summary.saved_minor < 0 ? "bad" : "good"}
        />
        <Tile label="Subscriptions" value={money(summary.subscriptions_monthly_minor)} note="every month" />
      </div>

      {nothingYet ? (
        <p className="card empty">
          No payments in {monthName(month)} yet. Add one, or import a bank statement, and this page fills in.
        </p>
      ) : (
        <div className="grid-2">
          <CategoryCard byCategory={byCategory} money={money} currency={currency} />
          <TrendCard trend={trend} currency={currency} money={money} />
          <ListCard
            title="By payment method"
            items={byMethod.items.map((item) => ({ ...item, label: PAYMENT_METHOD_LABELS[item.label] ?? item.label }))}
            money={money}
          />
          <ListCard
            title="By tag"
            note="A payment with two tags counts in both."
            items={byTag.items}
            money={money}
            empty="No tagged payments this month."
          />
        </div>
      )}
    </>
  );
}

function Tile({ label, value, note, tone }) {
  return (
    <div className="card tile">
      <span className="tile-label">{label}</span>
      <span className={`tile-value ${tone ?? ""}`}>{value}</span>
      <span className="muted small">{note}</span>
    </div>
  );
}

function CategoryCard({ byCategory, money, currency }) {
  const rows = byCategory.categories.map((c) => ({ name: c.name, total: c.total_minor }));
  return (
    <section className="card" aria-labelledby="by-category">
      <h2 id="by-category">Spending by category</h2>
      <ResponsiveContainer width="100%" height={Math.max(160, rows.length * 44)}>
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 24 }}>
          <CartesianGrid horizontal={false} stroke="#E4E9EE" />
          <XAxis type="number" tickFormatter={(v) => formatShort(v, currency)} stroke="#52606D" fontSize={12} />
          <YAxis type="category" dataKey="name" width={120} stroke="#52606D" fontSize={12} />
          <Tooltip formatter={(value) => money(value)} />
          <Bar dataKey="total" name="Spent" fill={SPENT_COLOUR} radius={[0, 4, 4, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>

      <ul className="breakdown">
        {byCategory.categories.map((category) => (
          <li key={category.id ?? "none"}>
            <div className="row">
              <span className="strong">{category.name}</span>
              <span className="amount">
                {money(category.total_minor)} <span className="muted">{category.share_percent}%</span>
              </span>
            </div>
            {category.sub_categories.length > 0 && (
              <ul className="sub-list">
                {category.sub_categories.map((sub) => (
                  <li key={sub.id} className="row">
                    <span>{sub.name}</span>
                    <span className="amount">{money(sub.total_minor)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function TrendCard({ trend, currency, money }) {
  const rows = trend.months.map((m) => ({ month: shortMonthName(m.month), spent: m.spent_minor, earned: m.earned_minor }));
  return (
    <section className="card" aria-labelledby="trend">
      <h2 id="trend">Last 6 months</h2>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={rows} margin={{ left: 8, right: 8 }}>
          <CartesianGrid vertical={false} stroke="#E4E9EE" />
          <XAxis dataKey="month" stroke="#52606D" fontSize={12} />
          <YAxis tickFormatter={(v) => formatShort(v, currency)} stroke="#52606D" fontSize={12} width={64} />
          <Tooltip formatter={(value) => money(value)} />
          <Legend />
          <Bar dataKey="spent" name="Spent" fill={SPENT_COLOUR} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="earned" name="Earned" fill={EARNED_COLOUR} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}

function ListCard({ title, note, items, money, empty = "Nothing this month." }) {
  const largest = Math.max(1, ...items.map((item) => item.total_minor));
  return (
    <section className="card">
      <h2>{title}</h2>
      {note && <p className="muted small">{note}</p>}
      {items.length === 0 && <p className="muted">{empty}</p>}
      <ul className="bars">
        {items.map((item) => (
          <li key={item.label}>
            <div className="row">
              <span>{item.label}</span>
              <span className="amount">{money(item.total_minor)}</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${(item.total_minor / largest) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
