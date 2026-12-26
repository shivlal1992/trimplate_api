import { useCallback, useEffect, useState } from 'react';

import {
  Bell,
  Send,
  RefreshCw,
  CheckCircle2,
  Mail,
  MailOpen,
  Users,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';

import {
  getDeliveryPartners,
  getAdminDeliveryNotifications,
  sendAdminDeliveryNotification,
} from '../api/api';

const GREEN = '#008747';

const styles = {
  page: {
    padding: '30px',
    background: '#f4f8f5',
    minHeight: '100vh',
    color: '#20352b',
  },

  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '16px',
    marginBottom: '25px',
  },

  heading: {
    margin: '0 0 8px',
    fontSize: '30px',
    fontWeight: 700,
  },

  subtitle: {
    margin: 0,
    color: '#687d71',
    fontSize: '15px',
  },

  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
    gap: '16px',
    marginBottom: '22px',
  },

  card: {
    background: '#ffffff',
    border: '1px solid #d8e5dc',
    borderRadius: '15px',
    padding: '22px',
    minWidth: 0,
  },

  section: {
    background: '#ffffff',
    border: '1px solid #d8e5dc',
    borderRadius: '15px',
    padding: '22px',
    marginBottom: '22px',
  },

  sectionTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '20px',
    fontWeight: 700,
    margin: '0 0 20px',
  },

  label: {
    display: 'block',
    fontSize: '14px',
    fontWeight: 600,
    marginBottom: '8px',
  },

  input: {
    width: '100%',
    padding: '12px',
    border: '1px solid #ceded3',
    borderRadius: '8px',
    background: '#ffffff',
    fontSize: '14px',
    color: '#20352b',
    boxSizing: 'border-box',
    outlineColor: GREEN,
  },

  button: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '11px 16px',
    border: '1px solid #d8e5dc',
    borderRadius: '8px',
    background: '#ffffff',
    color: '#20352b',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 500,
  },

  primaryButton: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '12px 20px',
    border: 'none',
    borderRadius: '8px',
    background: GREEN,
    color: '#ffffff',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 600,
  },

  table: {
    width: '100%',
    borderCollapse: 'collapse',
    minWidth: '850px',
    textAlign: 'left',
  },

  th: {
    padding: '14px 12px',
    background: '#eaf5ee',
    color: '#42634f',
    fontSize: '12px',
    fontWeight: 700,
    textTransform: 'uppercase',
  },

  td: {
    padding: '16px 12px',
    borderBottom: '1px solid #e3ece6',
    fontSize: '14px',
    verticalAlign: 'top',
  },
};

const emptyForm = {
  delivery_partner_id: '',
  title: '',
  message: '',
};

function getErrorMessage(error, fallback) {
  const status = error?.response?.status;
  const data = error?.response?.data;

  if (status === 401) {
    return 'Your session has expired. Please log in again.';
  }

  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }

  if (status === 422 && data?.errors) {
    const first = Object.values(data.errors)[0];

    if (Array.isArray(first) && first.length) {
      return String(first[0]);
    }
  }

  if (status === 404) {
    return 'The selected record is no longer available.';
  }

  return fallback;
}

function formatDate(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatType(value) {
  if (!value) return 'Notification';

  return String(value)
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, char => char.toUpperCase());
}

function isActivePartner(partner) {
  return (
    partner.is_active === true ||
    partner.is_active === 1 ||
    partner.is_active === '1'
  );
}

function SummaryCard({ title, value, icon: Icon, color = GREEN }) {
  return (
    <div className="notification-card">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '14px',
              color: '#687d71',
              marginBottom: '10px',
            }}
          >
            {title}
          </div>

          <div
            style={{
              fontSize: '30px',
              fontWeight: 700,
              color,
            }}
          >
            {value}
          </div>
        </div>

        <div
          style={{
            background: `${color}12`,
            color,
            borderRadius: '12px',
            padding: '12px',
            display: 'flex',
          }}
        >
          <Icon size={25} />
        </div>
      </div>
    </div>
  );
}

export default function DeliveryNotifications() {
  const [partners, setPartners] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const [form, setForm] = useState({ ...emptyForm });

  const [partnerFilter, setPartnerFilter] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [partnersLoading, setPartnersLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [historyError, setHistoryError] = useState('');
  const [partnerError, setPartnerError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const [refreshKey, setRefreshKey] = useState(0);

  // Load delivery partners.
  const loadPartners = useCallback(async () => {
    setPartnersLoading(true);
    setPartnerError('');

    try {
      const response = await getDeliveryPartners();

      const rows = response.data?.data;

      if (!Array.isArray(rows)) {
        throw new Error('Invalid partner response');
      }

      setPartners(rows);
    } catch (error) {
      setPartners([]);

      setPartnerError(
        getErrorMessage(
          error,
          'Unable to load delivery partners. Please retry.'
        )
      );
    } finally {
      setPartnersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPartners();
  }, [loadPartners]);

  // Load notification history.
  useEffect(() => {
    let cancelled = false;

    async function loadNotifications() {
      setLoading(true);
      setHistoryError('');

      try {
        const params = {
          page,
          per_page: 20,
        };

        if (partnerFilter) {
          params.delivery_partner_id = Number(partnerFilter);
        }

        const response =
          await getAdminDeliveryNotifications(params);

        const result = response.data?.data;

        if (!result || !Array.isArray(result.data)) {
          throw new Error('Invalid notification response');
        }

        if (cancelled) return;

        const finalPage = Math.max(
          1,
          Number(result.last_page) || 1
        );

        if (page > finalPage) {
          setPage(finalPage);
          return;
        }

        setNotifications(result.data);
        setTotal(Number(result.total) || 0);
        setLastPage(finalPage);
      } catch (error) {
        if (cancelled) return;

        setNotifications([]);
        setTotal(0);
        setLastPage(1);

        setHistoryError(
          getErrorMessage(
            error,
            'Unable to load notification history. Please retry.'
          )
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadNotifications();

    return () => {
      cancelled = true;
    };
  }, [page, partnerFilter, refreshKey]);

  const activePartners = partners.filter(isActivePartner);

  const readCount = notifications.filter(
    notification => notification.read_at != null
  ).length;

  const unreadCount = notifications.filter(
    notification => notification.read_at == null
  ).length;

  function handleChange(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value,
    }));

    setFormError('');
    setSuccess('');
  }

  function handleRefresh() {
    setRefreshKey(previous => previous + 1);
    loadPartners();
  }

  function handleFilter(event) {
    setPartnerFilter(event.target.value);
    setPage(1);
  }

  function clearFilters() {
    setPartnerFilter('');
    setPage(1);
    setRefreshKey(previous => previous + 1);
  }

  function resetForm() {
    setForm({ ...emptyForm });
    setFormError('');
    setSuccess('');
  }

  async function handleSend(event) {
    event.preventDefault();

    if (sending) return;

    setFormError('');
    setSuccess('');

    const partnerId = Number(form.delivery_partner_id);
    const title = form.title.trim();
    const message = form.message.trim();

    if (!partnerId) {
      setFormError('Please select a delivery partner.');
      return;
    }

    const selectedPartner = activePartners.find(
      partner => Number(partner.id) === partnerId
    );

    if (!selectedPartner) {
      setFormError('Please select an active delivery partner.');
      return;
    }

    if (!title) {
      setFormError('Please enter a notification title.');
      return;
    }

    if (!message) {
      setFormError('Please enter a notification message.');
      return;
    }

    if (title.length > 150) {
      setFormError('Title cannot exceed 150 characters.');
      return;
    }

    if (message.length > 2000) {
      setFormError('Message cannot exceed 2000 characters.');
      return;
    }

    const confirmed = window.confirm(
      `Send this notification to ${selectedPartner.name}?`
    );

    if (!confirmed) return;

    setSending(true);

    try {
      const response = await sendAdminDeliveryNotification({
        delivery_partner_id: partnerId,
        title,
        message,
      });

      if (response.data?.success !== true) {
        throw new Error('Notification was not confirmed');
      }

      setSuccess(
        `Notification sent successfully to ${selectedPartner.name}.`
      );

      setForm({ ...emptyForm });

      // Show the newly created notification.
      setPartnerFilter('');
      setPage(1);
      setRefreshKey(previous => previous + 1);
    } catch (error) {
      setFormError(
        getErrorMessage(
          error,
          'Unable to confirm notification delivery. Check the history before retrying.'
        )
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="content tp-notifications">
      {/* Page Header */}
      <div className="page-heading">
        <div>
          <h1 className="notification-heading">
            Delivery Notifications
          </h1>

          <p className="notification-subtitle">
            Send announcements and manage delivery partner notifications
          </p>
        </div>

        <button
          type="button"
          className="outline-btn"
          onClick={handleRefresh}
          disabled={loading || partnersLoading}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="notification-grid">
        <SummaryCard
          title="Total Notifications"
          value={loading || historyError ? '—' : total}
          icon={Bell}
        />

        <SummaryCard
          title="Read (Current Page)"
          value={loading || historyError ? '—' : readCount}
          icon={MailOpen}
          color="#16834b"
        />

        <SummaryCard
          title="Unread (Current Page)"
          value={loading || historyError ? '—' : unreadCount}
          icon={Mail}
          color="#d97706"
        />

        <SummaryCard
          title="Active Delivery Partners"
          value={
            partnersLoading || partnerError
              ? '—'
              : activePartners.length
          }
          icon={Users}
          color="#2563eb"
        />
      </div>

      {/* Send Announcement */}
      <section className="panel notification-section">
        <h2 className="notification-section-title">
          <Send size={22} color={GREEN} />
          Send Announcement
        </h2>

        <p
          style={{
            ...styles.subtitle,
            marginBottom: '22px',
          }}
        >
          Send important updates and instructions directly
          to a delivery partner's in-app notification inbox.
        </p>

        {partnerError && (
          <div
            role="alert"
            style={{
              background: '#fff1f2',
              color: '#b91c1c',
              padding: '12px',
              borderRadius: '8px',
              marginBottom: '18px',
            }}
          >
            {partnerError}

            <button
              type="button"
              style={{
                ...styles.button,
                marginLeft: '12px',
              }}
              onClick={loadPartners}
            >
              Retry
            </button>
          </div>
        )}

        {success && (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              background: '#e5f6eb',
              color: '#166534',
              padding: '14px',
              borderRadius: '8px',
              marginBottom: '18px',
            }}
          >
            <CheckCircle2 size={20} />
            {success}
          </div>
        )}

        {formError && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              background: '#fff1f2',
              color: '#b91c1c',
              padding: '14px',
              borderRadius: '8px',
              marginBottom: '18px',
            }}
          >
            <AlertCircle size={20} />
            {formError}
          </div>
        )}

        <form onSubmit={handleSend}>
          <div style={{ marginBottom: '20px' }}>
            <label
              htmlFor="notification-partner"
              className="notification-label"
            >
              Delivery Partner *
            </label>

            <select
              id="notification-partner"
              name="delivery_partner_id"
              value={form.delivery_partner_id}
              onChange={handleChange}
              className="notification-input"
              disabled={partnersLoading || sending}
              required
            >
              <option value="">
                {partnersLoading
                  ? 'Loading delivery partners...'
                  : 'Select delivery partner'}
              </option>

              {activePartners.map(partner => (
                <option
                  key={partner.id}
                  value={partner.id}
                >
                  {partner.name} — {partner.phone}
                </option>
              ))}
            </select>

            {!partnersLoading &&
              !partnerError &&
              activePartners.length === 0 && (
                <p style={{ color: '#b45309', fontSize: '13px' }}>
                  No active delivery partners available.
                </p>
              )}
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label
              htmlFor="notification-title"
              className="notification-label"
            >
              Notification Title *
            </label>

            <input
              id="notification-title"
              type="text"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Example: Important Delivery Update"
              maxLength={150}
              className="notification-input"
              disabled={sending}
              required
            />

            <div
              style={{
                textAlign: 'right',
                fontSize: '12px',
                color: '#718477',
                marginTop: '6px',
              }}
            >
              {form.title.length}/150
            </div>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label
              htmlFor="notification-message"
              className="notification-label"
            >
              Notification Message *
            </label>

            <textarea
              id="notification-message"
              name="message"
              value={form.message}
              onChange={handleChange}
              placeholder="Enter your announcement or instructions..."
              maxLength={2000}
              rows={5}
              style={{
                ...styles.input,
                resize: 'vertical',
                minHeight: '120px',
                fontFamily: 'inherit',
              }}
              disabled={sending}
              required
            />

            <div
              style={{
                textAlign: 'right',
                fontSize: '12px',
                color: '#718477',
                marginTop: '6px',
              }}
            >
              {form.message.length}/2000
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <button
              type="button"
              className="outline-btn"
              onClick={resetForm}
              disabled={sending}
            >
              Clear
            </button>

            <button
              type="submit"
              style={{
                ...styles.primaryButton,
                opacity:
                  sending || partnersLoading ||
                  activePartners.length === 0
                    ? 0.6
                    : 1,
              }}
              disabled={
                sending ||
                partnersLoading ||
                activePartners.length === 0
              }
            >
              <Send size={17} />

              {sending
                ? 'Sending...'
                : 'Send Notification'}
            </button>
          </div>
        </form>
      </section>

      {/* Filters */}
      <section className="panel notification-section">
        <h2 className="notification-section-title">
          Filters
        </h2>

        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '15px',
          }}
        >
          <div
            style={{
              flex: '1 1 280px',
              maxWidth: '420px',
            }}
          >
            <label
              htmlFor="history-partner"
              className="notification-label"
            >
              Delivery Partner
            </label>

            <select
              id="history-partner"
              value={partnerFilter}
              onChange={handleFilter}
              className="notification-input"
              disabled={partnersLoading}
            >
              <option value="">
                All Delivery Partners
              </option>

              {partners.map(partner => (
                <option
                  key={partner.id}
                  value={partner.id}
                >
                  {partner.name} — {partner.phone}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="outline-btn"
            onClick={clearFilters}
          >
            Clear Filters
          </button>
        </div>
      </section>

      {/* Notification History */}
      <section className="panel notification-section">
        <h2 className="notification-section-title">
          <Bell size={22} color={GREEN} />
          Notification History
        </h2>

        <p
          style={{
            ...styles.subtitle,
            marginBottom: '20px',
          }}
        >
          View automatic delivery notifications and
          manually sent announcements.
        </p>

        {loading ? (
          <div
            role="status"
            style={{
              padding: '40px',
              textAlign: 'center',
              color: '#687d71',
            }}
          >
            Loading notifications...
          </div>
        ) : historyError ? (
          <div
            role="alert"
            style={{
              textAlign: 'center',
              padding: '30px',
              color: '#b91c1c',
            }}
          >
            <AlertCircle size={32} />

            <p>{historyError}</p>

            <button
              type="button"
              className="outline-btn"
              onClick={() => {
                setRefreshKey(previous => previous + 1);
              }}
            >
              <RefreshCw size={16} />
              Retry
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div
            style={{
              padding: '45px 20px',
              textAlign: 'center',
              color: '#687d71',
            }}
          >
            <Bell size={45} color={GREEN} />

            <h3>No notifications found</h3>

            <p>
              Notifications will appear here after
              they are created.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="notification-table">
              <thead>
                <tr>
                  {[
                    'ID',
                    'Delivery Partner',
                    'Notification',
                    'Type',
                    'Status',
                    'Created At',
                    'Read At',
                  ].map(column => (
                    <th key={column} className="notification-th">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {notifications.map(notification => {
                  const partner =
                    notification.delivery_partner ??
                    notification.deliveryPartner;

                  const isRead =
                    notification.read_at != null;

                  return (
                    <tr key={notification.id}>
                      <td className="notification-td">
                        #{notification.id}
                      </td>

                      <td className="notification-td">
                        <div style={{ fontWeight: 600 }}>
                          {partner?.name ??
                            `Partner #${notification.delivery_partner_id}`}
                        </div>

                        <div
                          style={{
                            fontSize: '12px',
                            color: '#718477',
                            marginTop: '5px',
                          }}
                        >
                          {partner?.phone ?? ''}
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          minWidth: '240px',
                          maxWidth: '380px',
                        }}
                      >
                        <div
                          style={{
                            fontWeight: 600,
                            marginBottom: '6px',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {notification.title}
                        </div>

                        <div
                          style={{
                            color: '#687d71',
                            lineHeight: 1.6,
                            whiteSpace: 'pre-wrap',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {notification.message}
                        </div>
                      </td>

                      <td className="notification-td">
                        {formatType(notification.type)}
                      </td>

                      <td className="notification-td">
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '6px 10px',
                            borderRadius: '20px',
                            background: isRead
                              ? '#e5f6eb'
                              : '#fff3dc',
                            color: isRead
                              ? '#166534'
                              : '#b45309',
                            fontSize: '12px',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {isRead ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <Mail size={13} />
                          )}

                          {isRead ? 'Read' : 'Unread'}
                        </span>
                      </td>

                      <td className="notification-td">
                        {formatDate(notification.created_at)}
                      </td>

                      <td className="notification-td">
                        {formatDate(notification.read_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!historyError && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '15px',
              marginTop: '22px',
            }}
          >
            <span
              style={{
                color: '#687d71',
                fontSize: '14px',
              }}
            >
              {loading
                ? 'Loading...'
                : `${total} notification${total === 1 ? '' : 's'}`}
            </span>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <button
                type="button"
                style={{
                  ...styles.button,
                  opacity: page <= 1 || loading ? 0.5 : 1,
                }}
                disabled={page <= 1 || loading}
                onClick={() => {
                  setPage(previous => Math.max(1, previous - 1));
                }}
              >
                <ChevronLeft size={16} />
                Previous
              </button>

              <span style={{ fontSize: '14px' }}>
                Page {page} of {lastPage}
              </span>

              <button
                type="button"
                style={{
                  ...styles.button,
                  opacity:
                    page >= lastPage || loading ? 0.5 : 1,
                }}
                disabled={page >= lastPage || loading}
                onClick={() => {
                  setPage(previous => previous + 1);
                }}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}