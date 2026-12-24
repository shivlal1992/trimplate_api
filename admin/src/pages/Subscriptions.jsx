import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Clock3, CheckCircle2, XCircle, RefreshCw, Search, Eye, CalendarRange } from 'lucide-react';
import { getAdminSubscriptions, getSubscriptionStatistics } from '../api/api';
import { records, dateText, money, statusText, errorText, bookedName, bookedPhone } from './subscriptionHelpers';
import './SubscriptionWorkspace.css';

function readMealPreferences(value) {
  try {
    const result = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(result) ? result : [];
  } catch { return []; }
}

export default function Subscriptions() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statsError, setStatsError] = useState('');
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const version = ++requestId.current;
    setLoading(true);
    setError('');
    setStatsError('');
    const [list, summary] = await Promise.allSettled([getAdminSubscriptions(), getSubscriptionStatistics()]);
    if (requestId.current !== version) return;
    try {
      if (list.status === 'rejected') throw list.reason;
      setSubscriptions(records(list.value));
    } catch (err) {
      setSubscriptions([]);
      setError(errorText(err, 'Unable to load subscriptions. Please retry.'));
    }
    if (summary.status === 'fulfilled' && summary.value.data?.data) {
      setStats(summary.value.data.data);
    } else {
      setStats(null);
      setStatsError('Subscription statistics are unavailable.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    return () => { requestId.current++; };
  }, [load]);

  const query = search.trim().toLowerCase();
  const filtered = subscriptions.filter(item => {
    const status = String(item.status || '').toLowerCase();
    return (filter === 'all' || filter === status || (filter === 'cancelled' && status === 'canceled')) &&
      [item.id, bookedName(item), bookedPhone(item), item.customer_phone, item.plan_name, item.menu_type]
        .join(' ').toLowerCase().includes(query);
  });
  const summary = [
    ['Total Subscriptions', 'total', CalendarCheck, 'green'],
    ['Pending', 'pending', Clock3, 'amber'],
    ['Active', 'active', CheckCircle2, 'green'],
    ['Completed', 'completed', CheckCircle2, 'blue'],
    ['Expired', 'expired', CalendarRange, 'slate'],
    ['Cancelled', 'cancelled', XCircle, 'red'],
  ];

  return (
    <main className="content tp-subscriptions-page">
      <div className="page-heading">
        <div><h1>Subscription Management</h1><p>Manage customer subscriptions and daily meal deliveries</p></div>
        <button type="button" className="outline-btn" onClick={load} disabled={loading}><RefreshCw size={16} /> {loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      {statsError && <div className="tp-sub-note" role="status">{statsError}</div>}
      <section className="tp-sub-stats" aria-label="Subscription statistics">
        {summary.map(([label, key, Icon, tone]) => (
          <article className={'tp-sub-stat tp-sub-tone-' + tone} key={key}>
            <div><span className="tp-sub-stat-icon"><Icon size={18} /></span><span>{label}</span></div>
            <strong>{stats?.[key] ?? '—'}</strong>
          </article>
        ))}
      </section>
      {error && <div className="error-box" role="alert">{error}</div>}
      <section className="panel tp-sub-panel">
        <div className="tp-sub-panel-heading">
          <div><h2>Customer Subscriptions</h2><p>{filtered.length} matching subscription{filtered.length === 1 ? '' : 's'}</p></div>
        </div>
        <div className="toolbar tp-sub-toolbar">
          <label className="search-field">
            <Search size={18} aria-hidden="true" />
            <input type="search" aria-label="Search subscriptions" placeholder="Search customer, phone, plan or ID…" value={search} onChange={e => setSearch(e.target.value)} />
          </label>
          <select aria-label="Filter subscription status" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            {['pending', 'active', 'completed', 'expired', 'cancelled'].map(s => <option value={s} key={s}>{statusText(s)}</option>)}
          </select>
        </div>
        <div className="table-scroll tp-sub-scroll">
          <table className="tp-sub-table">
            <thead><tr>{['Subscription', 'Customer', 'Menu / Duration', 'Validity', 'Amount', 'Status', 'Action'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={7} className="tp-sub-empty">Loading subscriptions…</td></tr> :
                !filtered.length ? <tr><td colSpan={7} className="tp-sub-empty">{error ? 'Unable to load subscriptions.' : 'No subscriptions found.'}</td></tr> :
                filtered.map(item => (
                  <tr key={item.id}>
                    <td><strong>#{item.id}</strong><small>{item.plan_name || '—'}</small></td>
                    <td><strong>{bookedName(item)}</strong><small>{bookedPhone(item)}</small></td>
                    <td><strong className="tp-sub-menu-type">{item.menu_type || '—'}</strong>{readMealPreferences(item.meal_preferences).map(m => <small key={m.meal_id} style={{display:"block", marginTop:4}}>{m.category}: {m.name}</small>)}<small>{item.plan_duration ? item.plan_duration + ' days' : '—'} · {item.persons ?? item.quantity ?? 1} person(s)</small></td>
                    <td><span className="tp-sub-nowrap">{dateText(item.start_date)}</span><small className="tp-sub-nowrap">to {dateText(item.end_date)}</small></td>
                    <td className="tp-sub-nowrap"><strong className="amount-text">{money(item.total_amount ?? item.total ?? item.amount ?? (item.plan_price != null ? Number(item.plan_price) * Number(item.persons ?? item.quantity ?? 1) : null))}</strong></td>
                    <td><span className={'tp-sub-status tp-sub-status-' + (item.status || 'unknown')}>{statusText(item.status)}</span></td>
                    <td><Link className="tp-sub-view" to={'/subscriptions/' + item.id}><Eye size={16} aria-hidden="true" /> View Details</Link></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
