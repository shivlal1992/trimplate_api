import { useEffect, useState, useRef } from 'react';

import {
  Truck,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  Save,
  X,
  Users,
  Wifi,
  WifiOff,
  UserX,
  Search,
} from 'lucide-react';

import {
  getDeliveryPartners,
  createDeliveryPartner,
  updateDeliveryPartner,
  deleteDeliveryPartner,
} from '../api/api';

import './DeliveryPartners.css';

const emptyForm = {
  name: '',
  phone: '',
  email: '',
  vehicle_type: '',
  vehicle_number: '',
  is_active: true,
};

const isTrue = (value) =>
  value === true || value === 1 || value === '1';

function getPartnerStatus(partner) {
  if (!isTrue(partner.is_active)) {
    return 'inactive';
  }

  return isTrue(partner.is_available)
    ? 'online'
    : 'offline';
}

function getErrorMessage(err, fallback) {
  const errors = err.response?.data?.errors;

  return (
    (errors && Object.values(errors).flat().join(' ')) ||
    err.response?.data?.message ||
    fallback
  );
}

export default function DeliveryPartners() {
  const [partners, setPartners] = useState([]);
  const [form, setForm] = useState({ ...emptyForm });
  const [editingId, setEditingId] = useState(null);
  const [linkedAccount, setLinkedAccount] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [availability, setAvailability] = useState('all');
  const [search, setSearch] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const requestId = useRef(0);

  // ==========================================
  // LOAD DELIVERY PARTNERS
  // ==========================================

  async function loadPartners(silent = false) {
    const currentRequest = ++requestId.current;

    if (!silent) {
      setLoading(true);
      setError('');
    }

    try {
      const response = await getDeliveryPartners();

      if (currentRequest !== requestId.current) return;

      setPartners(response.data.data || []);
      setLastUpdated(new Date());
    } catch (err) {
      if (currentRequest !== requestId.current) return;

      setError(
        getErrorMessage(
          err,
          'Failed to load delivery partners'
        )
      );
    } finally {
      if (currentRequest === requestId.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadPartners();

    const timer = setInterval(() => {
      if (!document.hidden) {
        loadPartners(true);
      }
    }, 30000);

    return () => {
      clearInterval(timer);
      requestId.current++;
    };
  }, []);

  // ==========================================
  // SUMMARY
  // ==========================================

  const summary = {
    total: partners.length,

    online: partners.filter(
      p => getPartnerStatus(p) === 'online'
    ).length,

    offline: partners.filter(
      p => getPartnerStatus(p) === 'offline'
    ).length,

    inactive: partners.filter(
      p => getPartnerStatus(p) === 'inactive'
    ).length,
  };

  // ==========================================
  // FILTER AND SEARCH
  // ==========================================

  const filteredPartners = partners.filter(partner => {
    const status = getPartnerStatus(partner);

    const matchesAvailability =
      availability === 'all' ||
      status === availability;

    const searchText = [
      partner.name,
      partner.phone,
      partner.email,
      partner.vehicle_type,
      partner.vehicle_number,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const matchesSearch = searchText.includes(
      search.trim().toLowerCase()
    );

    return matchesAvailability && matchesSearch;
  });

  // ==========================================
  // ADD PARTNER
  // ==========================================

  function openAdd() {
    setEditingId(null);
    setLinkedAccount(false);
    setForm({ ...emptyForm });
    setShowForm(true);
    setError('');
    setSuccess('');
  }

  // ==========================================
  // EDIT PARTNER
  // ==========================================

  function openEdit(partner) {
    setEditingId(partner.id);
    setLinkedAccount(partner.user_id != null);

    setForm({
      name: partner.name || '',
      phone: partner.phone || '',
      email: partner.email || '',
      vehicle_type: partner.vehicle_type || '',
      vehicle_number: partner.vehicle_number || '',
      is_active: isTrue(partner.is_active),
    });

    setShowForm(true);
    setError('');
    setSuccess('');
  }

  function closeForm() {
    if (saving) return;

    setShowForm(false);
    setEditingId(null);
    setLinkedAccount(false);
    setForm({ ...emptyForm });
  }

  // ==========================================
  // SAVE PARTNER
  // ==========================================

  async function handleSave(e) {
    e.preventDefault();

    if (saving) return;

    setSaving(true);
    setError('');
    setSuccess('');

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      vehicle_type: form.vehicle_type.trim() || null,
      vehicle_number: form.vehicle_number.trim() || null,
      is_active: form.is_active,
    };

    if (editingId && linkedAccount) {
      delete payload.phone;
    }

    try {
      if (editingId) {
        await updateDeliveryPartner(
          editingId,
          payload
        );
      } else {
        await createDeliveryPartner(payload);
      }

      setSuccess(
        editingId
          ? 'Delivery partner updated successfully.'
          : 'Delivery partner added successfully.'
      );

      setShowForm(false);
      setEditingId(null);
      setLinkedAccount(false);
      setForm({ ...emptyForm });

      await loadPartners();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Failed to save delivery partner'
        )
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // DELETE PARTNER
  // ==========================================

  async function handleDelete(partner) {
    if (busyId !== null) return;

    if (
      !window.confirm(
        `Are you sure you want to delete ${partner.name}?`
      )
    ) {
      return;
    }

    setBusyId(partner.id);
    setError('');
    setSuccess('');

    try {
      await deleteDeliveryPartner(partner.id);

      setSuccess(
        'Delivery partner deleted successfully.'
      );

      await loadPartners();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Failed to delete delivery partner'
        )
      );
    } finally {
      setBusyId(null);
    }
  }

  // ==========================================
  // ACTIVATE / DEACTIVATE ACCOUNT
  // ==========================================

  async function toggleActive(partner) {
    if (busyId !== null) return;

    const newStatus = !isTrue(partner.is_active);

    if (
      !newStatus &&
      !window.confirm(
        `Deactivate ${partner.name}? The partner will no longer have active account access.`
      )
    ) {
      return;
    }

    setBusyId(partner.id);
    setError('');
    setSuccess('');

    try {
      await updateDeliveryPartner(partner.id, {
        is_active: newStatus,
      });

      setSuccess(
        newStatus
          ? 'Delivery partner activated successfully.'
          : 'Delivery partner deactivated successfully.'
      );

      await loadPartners();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Failed to update account status'
        )
      );
    } finally {
      setBusyId(null);
    }
  }

  // ==========================================
  // SUMMARY CARDS
  // ==========================================

  const cards = [
    {
      label: 'Total Delivery Partners',
      value: summary.total,
      icon: Users,
      color: 'total',
      filter: 'all',
    },
    {
      label: 'Online Partners',
      value: summary.online,
      icon: Wifi,
      color: 'online',
      filter: 'online',
    },
    {
      label: 'Offline Partners',
      value: summary.offline,
      icon: WifiOff,
      color: 'offline',
      filter: 'offline',
    },
    {
      label: 'Inactive Partners',
      value: summary.inactive,
      icon: UserX,
      color: 'inactive',
      filter: 'inactive',
    },
  ];

  return (
    <main className="content tp-delivery-management">

      {/* PAGE HEADING */}

      <div className="page-heading">
        <div>
          <h1>Delivery Management</h1>
          <p>
            Manage TrimPlate delivery partners and
            their availability
          </p>
        </div>

        <div className="delivery-actions">
          <button
            className="outline-btn"
            onClick={() => loadPartners()}
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={loading ? 'tp-spin' : ''}
            />
            Refresh
          </button>

          <button
            className="primary-btn"
            onClick={openAdd}
            disabled={saving}
          >
            <Plus size={17} />
            Add Delivery Partner
          </button>
        </div>
      </div>

      {error && (
        <div className="error-box">{error}</div>
      )}

      {success && (
        <div className="success-box">{success}</div>
      )}

      {/* SUMMARY CARDS */}

      <div className="tp-partner-stats">
        {cards.map(card => {
          const Icon = card.icon;

          return (
            <button
              type="button"
              key={card.filter}
              className={
                `tp-stat-card ${card.color} ` +
                (
                  availability === card.filter
                    ? 'selected'
                    : ''
                )
              }
              onClick={() =>
                setAvailability(card.filter)
              }
            >
              <div className="tp-stat-icon">
                <Icon size={25} />
              </div>

              <span>{card.label}</span>

              <strong>{card.value}</strong>
            </button>
          );
        })}
      </div>

      {/* ADD / EDIT FORM */}

      {showForm && (
        <section className="panel delivery-form-panel">

          <div className="delivery-form-heading">
            <h2>
              {editingId
                ? 'Edit Delivery Partner'
                : 'Add Delivery Partner'}
            </h2>

            <button
              type="button"
              className="outline-btn"
              onClick={closeForm}
              disabled={saving}
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSave}>

            <div className="delivery-form-grid">

              {[
                ['name', 'Partner Name', true],
                ['phone', 'Mobile Number', true],
                ['email', 'Email Address', false],
                ['vehicle_type', 'Vehicle Type', false],
                ['vehicle_number', 'Vehicle Number', false],
              ].map(([field, label, required]) => (
                <label key={field}>
                  {label}

                  <input
                    type={
                      field === 'email'
                        ? 'email'
                        : field === 'phone'
                          ? 'tel'
                          : 'text'
                    }
                    value={form[field]}
                    required={required}
                    disabled={
                      saving ||
                      (
                        field === 'phone' &&
                        linkedAccount
                      )
                    }
                    maxLength={
                      field === 'phone'
                        ? 10
                        : field.startsWith('vehicle')
                          ? 100
                          : 255
                    }
                    pattern={
                      field === 'phone'
                        ? '[6-9][0-9]{9}'
                        : undefined
                    }
                    onChange={e =>
                      setForm(prev => ({
                        ...prev,
                        [field]: e.target.value,
                      }))
                    }
                  />

                  {field === 'phone' &&
                    linkedAccount && (
                      <small className="tp-muted">
                        Linked mobile number cannot be
                        changed directly.
                      </small>
                    )}
                </label>
              ))}
            </div>

            <label className="delivery-checkbox">
              <input
                type="checkbox"
                checked={form.is_active}
                disabled={saving}
                onChange={e =>
                  setForm(prev => ({
                    ...prev,
                    is_active: e.target.checked,
                  }))
                }
              />

              Active Delivery Partner Account
            </label>

            <p className="tp-muted">
              Delivery partners control their online
              and offline availability from the
              delivery app.
            </p>

            <div className="delivery-actions">
              <button
                type="button"
                className="outline-btn"
                onClick={closeForm}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-btn"
                disabled={saving}
              >
                <Save size={17} />

                {saving
                  ? 'Saving...'
                  : 'Save Partner'}
              </button>
            </div>

          </form>
        </section>
      )}

      {/* DELIVERY PARTNERS TABLE */}

      <section className="panel tp-partner-panel">

        <div className="tp-panel-heading">
          <div>
            <h2>Delivery Partners</h2>

            <p>
              Showing {filteredPartners.length} of{' '}
              {partners.length} registered partners
            </p>
          </div>

          {lastUpdated && (
            <span className="tp-last-updated">
              Updated at{' '}
              {lastUpdated.toLocaleTimeString()}
            </span>
          )}
        </div>

        {/* FILTERS */}

        <div className="tp-filter-toolbar">

          <div className="tp-filter-buttons">
            {[
              ['all', 'All Partners'],
              ['online', 'Online'],
              ['offline', 'Offline'],
              ['inactive', 'Inactive'],
            ].map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={
                  `tp-filter-btn ${
                    availability === value
                      ? 'active'
                      : ''
                  }`
                }
                onClick={() =>
                  setAvailability(value)
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="tp-search-box">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search delivery partners..."
              value={search}
              onChange={e =>
                setSearch(e.target.value)
              }
            />
          </div>

        </div>

        {loading ? (
          <div className="tp-empty-state">
            <RefreshCw
              size={32}
              className="tp-spin"
            />
            <p>Loading delivery partners...</p>
          </div>
        ) : filteredPartners.length === 0 ? (
          <div className="tp-empty-state">
            <Truck size={42} />

            <h3>No delivery partners found</h3>

            <p>
              Try changing the availability filter
              or search text.
            </p>

            <button
              className="outline-btn"
              onClick={() => {
                setSearch('');
                setAvailability('all');
              }}
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="table-scroll">

            <table>
              <thead>
                <tr>
                  <th>Partner Name</th>
                  <th>Mobile</th>
                  <th>Vehicle</th>
                  <th>Assigned Orders</th>
                  <th>Availability</th>
                  <th>Account Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredPartners.map(partner => {
                  const status =
                    getPartnerStatus(partner);

                  return (
                    <tr key={partner.id}>

                      <td>
                        <div className="tp-partner-name">

                          <div className="tp-partner-avatar">
                            {(partner.name || 'P')
                              .charAt(0)
                              .toUpperCase()}
                          </div>

                          <div>
                            <strong>
                              {partner.name}
                            </strong>

                            {partner.email && (
                              <small>
                                {partner.email}
                              </small>
                            )}
                          </div>

                        </div>
                      </td>

                      <td>{partner.phone}</td>

                      <td>
                        <div className="tp-vehicle">
                          <strong>
                            {partner.vehicle_type || '-'}
                          </strong>

                          {partner.vehicle_number && (
                            <small>
                              {partner.vehicle_number}
                            </small>
                          )}
                        </div>
                      </td>

                      <td>
                        {partner.orders_count ?? 0}
                      </td>

                      {/* ONLINE / OFFLINE STATUS */}

                      <td>
                        <span
                          className={
                            `tp-status-badge ${status}`
                          }
                        >
                          <span className="tp-status-dot" />

                          {status === 'online'
                            ? 'Online'
                            : status === 'offline'
                              ? 'Offline'
                              : 'Inactive'}
                        </span>
                      </td>

                      {/* ACCOUNT STATUS */}

                      <td>
                        <label className="tp-account-toggle">

                          <input
                            type="checkbox"
                            checked={
                              isTrue(partner.is_active)
                            }
                            disabled={busyId !== null}
                            onChange={() =>
                              toggleActive(partner)
                            }
                          />

                          <span className="tp-toggle-track" />

                          <span>
                            {isTrue(partner.is_active)
                              ? 'Active'
                              : 'Inactive'}
                          </span>

                        </label>
                      </td>

                      {/* ACTIONS */}

                      <td>
                        <div className="delivery-actions">

                          <button
                            className="outline-btn"
                            disabled={
                              busyId !== null || saving
                            }
                            onClick={() =>
                              openEdit(partner)
                            }
                          >
                            <Pencil size={15} />
                            Edit
                          </button>

                          <button
                            className="outline-btn tp-delete-btn"
                            title="Delete partner"
                            aria-label={
                              `Delete ${partner.name}`
                            }
                            disabled={busyId !== null}
                            onClick={() =>
                              handleDelete(partner)
                            }
                          >
                            <Trash2 size={16} />
                          </button>

                        </div>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>

          </div>
        )}

        <div className="tp-panel-footer">
          <RefreshCw size={14} />

          Availability refreshes automatically
          every 30 seconds.
        </div>

      </section>

    </main>
  );
}