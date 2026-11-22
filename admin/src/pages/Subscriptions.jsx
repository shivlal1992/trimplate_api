
import { useCallback, useEffect, useState } from 'react';

import {
  CalendarCheck,
  Clock3,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
} from 'lucide-react';

import {
  getAdminSubscriptions,
  getSubscriptionStatistics,
  updateSubscriptionStatus,
} from '../api/api';

// ==========================================
// COLORS
// ==========================================

const green = '#008747';

const statusColors = {
  pending: '#e49a12',
  active: '#008747',
  completed: '#2563eb',
  expired: '#64748b',
  cancelled: '#dc2626',
  canceled: '#dc2626',
};

// ==========================================
// HELPERS
// ==========================================

function money(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

function date(value) {
  if (!value) return '-';

  const raw = String(value).slice(0, 10);
  const parts = raw.split('-');

  if (parts.length !== 3) return raw;

  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function getErrorMessage(err) {
  return (
    err.response?.data?.message ||
    err.message ||
    'Request failed'
  );
}

function extractSubscriptions(response) {
  const result = response.data;
  const raw = result?.data;

  if (Array.isArray(raw)) {
    return raw;
  }

  if (Array.isArray(raw?.data)) {
    return raw.data;
  }

  throw new Error('Invalid subscriptions response');
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function Subscriptions() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [stats, setStats] = useState({});

  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // ========================================
  // LOAD SUBSCRIPTIONS AND STATISTICS
  // ========================================

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [listResult, statsResult] = await Promise.all([
        getAdminSubscriptions(),
        getSubscriptionStatistics(),
      ]);

      const records = extractSubscriptions(listResult);

      setSubscriptions(records);

      setStats(statsResult.data?.data || {});
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // ========================================
  // INITIAL LOAD
  // ========================================

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ========================================
  // UPDATE SUBSCRIPTION STATUS
  // ========================================

  async function updateStatus(id, status) {
    const confirmed = window.confirm(
      `Change subscription #${id} to ${status.toUpperCase()}?`
    );

    if (!confirmed) return;

    setSavingId(id);
    setError('');
    setMessage('');

    try {
      await updateSubscriptionStatus(id, status);

      await loadData();

      setMessage(
        `Subscription #${id} updated successfully`
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  }

  // ========================================
  // SEARCH AND STATUS FILTER
  // ========================================

  const filtered = subscriptions.filter((item) => {
    const status = String(
      item.status || ''
    ).toLowerCase();

    const matchesStatus =
      filter === 'all' ||
      status === filter ||
      (filter === 'cancelled' && status === 'canceled');

    const text = [
      item.id,
      item.customer_name,
      item.customer_phone,
      item.plan_name,
      item.menu_type,
    ]
      .join(' ')
      .toLowerCase();

    return (
      matchesStatus &&
      text.includes(search.toLowerCase().trim())
    );
  });

  // ========================================
  // DASHBOARD STATISTICS
  // ========================================

  const summary = [
    {
      label: 'Total Subscriptions',
      value: stats.total ?? 0,
      icon: CalendarCheck,
    },
    {
      label: 'Pending',
      value: stats.pending ?? 0,
      icon: Clock3,
    },
    {
      label: 'Active',
      value: stats.active ?? 0,
      icon: CheckCircle2,
    },
    {
      label: 'Completed',
      value: stats.completed ?? 0,
      icon: CheckCircle2,
    },
    {
      label: 'Cancelled',
      value: stats.cancelled ?? 0,
      icon: XCircle,
    },
  ];

  // ========================================
  // COMMON CARD STYLE
  // ========================================

  const cardStyle = {
    background: '#fff',
    border: '1px solid #dce7df',
    borderRadius: 14,
    padding: 20,
  };

  // ========================================
  // UI
  // ========================================

  return (
    <main
      style={{
        padding: 32,
        background: '#f5f8f5',
        minHeight: '100vh',
      }}
    >
      {/* ===================================
          PAGE HEADER
      =================================== */}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 28,
            }}
          >
            Subscription Management
          </h1>

          <p style={{ color: '#64748b' }}>
            Manage TrimPlate customer subscriptions
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading || savingId !== null}
          style={{
            ...cardStyle,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            cursor: loading ? 'not-allowed' : 'pointer',
            color: green,
          }}
        >
          <RefreshCw size={18} />

          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* ===================================
          STATISTICS CARDS
      =================================== */}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 16,
          marginBottom: 24,
        }}
      >
        {summary.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              style={cardStyle}
            >
              <Icon
                size={26}
                color={green}
              />

              <p
                style={{
                  color: '#64748b',
                  fontSize: 13,
                }}
              >
                {item.label}
              </p>

              <h2 style={{ margin: 0 }}>
                {item.value}
              </h2>
            </div>
          );
        })}
      </div>

      {/* ===================================
          ERROR MESSAGE
      =================================== */}

      {error && (
        <div
          role="alert"
          style={{
            color: '#dc2626',
            background: '#fef2f2',
            padding: 14,
            borderRadius: 8,
            marginBottom: 16,
          }}
        >
          {error}
        </div>
      )}

      {/* ===================================
          SUCCESS MESSAGE
      =================================== */}

      {message && (
        <div
          role="status"
          style={{
            color: green,
            background: '#e5f3e8',
            padding: 14,
            borderRadius: 8,
            marginBottom: 16,
          }}
        >
          {message}
        </div>
      )}

      {/* ===================================
          SUBSCRIPTIONS TABLE
      =================================== */}

      <section style={cardStyle}>
        <h2 style={{ marginTop: 0 }}>
          Customer Subscriptions
        </h2>

        {/* SEARCH AND FILTER */}

        <div
          style={{
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 20,
          }}
        >
          <div
            style={{
              position: 'relative',
              flex: '1 1 260px',
            }}
          >
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: 12,
                top: 13,
                color: '#64748b',
              }}
            />

            <input
              type="text"
              value={search}
              onChange={(e) =>
                setSearch(e.target.value)
              }
              placeholder="Search customer, phone, plan..."
              style={{
                width: '100%',
                padding: '12px 12px 12px 40px',
                border: '1px solid #dce7df',
                borderRadius: 8,
                boxSizing: 'border-box',
              }}
            />
          </div>

          <select
            value={filter}
            onChange={(e) =>
              setFilter(e.target.value)
            }
            style={{
              padding: 12,
              border: '1px solid #dce7df',
              borderRadius: 8,
            }}
          >
            <option value="all">
              All Status
            </option>

            <option value="pending">
              Pending
            </option>

            <option value="active">
              Active
            </option>

            <option value="completed">
              Completed
            </option>

            <option value="expired">
              Expired
            </option>

            <option value="cancelled">
              Cancelled
            </option>
          </select>
        </div>

        {/* TABLE */}

        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              textAlign: 'left',
              minWidth: 1050,
            }}
          >
            <thead
              style={{
                background: '#edf4ef',
              }}
            >
              <tr>
                {[
                  'ID',
                  'Customer',
                  'Phone',
                  'Plan',
                  'Menu',
                  'Duration',
                  'Persons',
                  'Start Date',
                  'End Date',
                  'Amount',
                  'Status',
                  'Action',
                ].map((heading) => (
                  <th
                    key={heading}
                    style={{
                      padding: 13,
                      fontSize: 13,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={12}
                    style={{
                      padding: 30,
                      textAlign: 'center',
                    }}
                  >
                    Loading subscriptions...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    style={{
                      textAlign: 'center',
                      padding: 40,
                      color: '#64748b',
                    }}
                  >
                    No subscriptions found
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const status = String(
                    item.status || 'pending'
                  ).toLowerCase();

                  const closed = [
                    'completed',
                    'expired',
                    'cancelled',
                    'canceled',
                  ].includes(status);

                  const persons =
                    item.persons ??
                    item.quantity ??
                    1;

                  const amount =
                    item.total_amount ??
                    item.total ??
                    item.amount ??
                    Number(item.plan_price || 0) *
                      Number(persons);

                  return (
                    <tr
                      key={item.id}
                      style={{
                        borderBottom:
                          '1px solid #e5e7eb',
                      }}
                    >
                      {/* ID */}

                      <td style={{ padding: 12 }}>
                        #{item.id}
                      </td>

                      {/* CUSTOMER */}

                      <td style={{ padding: 12 }}>
                        {item.customer_name || '-'}
                      </td>

                      {/* PHONE */}

                      <td style={{ padding: 12 }}>
                        {item.customer_phone || '-'}
                      </td>

                      {/* PLAN */}

                      <td style={{ padding: 12 }}>
                        {item.plan_name || '-'}
                      </td>

                      {/* MENU TYPE */}

                      <td style={{ padding: 12 }}>
                        {String(
                          item.menu_type || '-'
                        ).toUpperCase()}
                      </td>

                      {/* DURATION */}

                      <td style={{ padding: 12 }}>
                        {item.plan_duration ?? 0} Days
                      </td>

                      {/* PERSONS */}

                      <td style={{ padding: 12 }}>
                        {persons}
                      </td>

                      {/* START DATE */}

                      <td style={{ padding: 12 }}>
                        {date(item.start_date)}
                      </td>

                      {/* END DATE */}

                      <td style={{ padding: 12 }}>
                        {date(item.end_date)}
                      </td>

                      {/* AMOUNT */}

                      <td
                        style={{
                          padding: 12,
                          fontWeight: 700,
                          color: green,
                        }}
                      >
                        {money(amount)}
                      </td>

                      {/* STATUS */}

                      <td style={{ padding: 12 }}>
                        <span
                          style={{
                            color:
                              statusColors[status] ||
                              '#64748b',
                            background: '#f4f6f4',
                            padding: '7px 10px',
                            borderRadius: 20,
                            fontWeight: 600,
                            fontSize: 12,
                          }}
                        >
                          {status.toUpperCase()}
                        </span>
                      </td>

                      {/* UPDATE STATUS */}

                      <td style={{ padding: 12 }}>
                        <select
                          value={status}
                          disabled={
                            closed ||
                            savingId !== null ||
                            loading
                          }
                          onChange={(e) =>
                            updateStatus(
                              item.id,
                              e.target.value
                            )
                          }
                          style={{
                            padding: 8,
                            borderRadius: 7,
                            border:
                              '1px solid #d1d5db',
                            cursor:
                              closed || savingId !== null
                                ? 'not-allowed'
                                : 'pointer',
                            background: '#fff',
                          }}
                        >
                          <option value={status}>
                            {savingId === item.id
                              ? 'SAVING...'
                              : status.toUpperCase()}
                          </option>

                          {[
                            'pending',
                            'active',
                            'completed',
                            'cancelled',
                          ]
                            .filter(
                              (s) => s !== status
                            )
                            .map((s) => (
                              <option
                                key={s}
                                value={s}
                              >
                                {s.toUpperCase()}
                              </option>
                            ))}
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
