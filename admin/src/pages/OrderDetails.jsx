import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  ShoppingBag,
  UserRound,
  Truck,
  CreditCard,
  CheckCircle2,
} from 'lucide-react';

import {
  getOrder,
  updateOrderStatus,
  getDeliveryPartners,
  assignDeliveryPartner,
} from '../api/api';

const isTrue = value => value === true || value === 1 || value === '1';
const isAvailable = partner => isTrue(partner?.is_active) && isTrue(partner?.is_available);

const transitions = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['out_for_delivery', 'cancelled'],
  out_for_delivery: [],
  delivered: [],
  cancelled: [],
};

const formatStatus = (value) =>
  (value || '').replaceAll('_', ' ').toUpperCase();

const money = (amount) =>
  `₹${Number(amount || 0).toFixed(2)}`;

function DetailRow({ label, value }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong>{value ?? '-'}</strong>
    </div>
  );
}

export default function OrderDetails() {
  const { id } = useParams();

  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState('');
  const [partners, setPartners] = useState([]);
  const [partnerId, setPartnerId] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const [error, setError] = useState('');
  const [partnerError, setPartnerError] = useState('');
  const [message, setMessage] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const loadOrder = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    setMessage('');

    try {
      const response = await getOrder(id);

      if (signal?.aborted) return;

      const data = response.data.data;

      setOrder(data);
      setStatus(data.status);
      setPartnerId(
        data.delivery_partner_id != null
          ? String(data.delivery_partner_id)
          : ''
      );
    } catch (err) {
      if (signal?.aborted) return;

      setError(
        err.response?.data?.message ||
        'Failed to load order'
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [id]);

  const loadPartners = useCallback(async (signal) => {
    setPartnerError('');

    try {
      const response = await getDeliveryPartners();

      if (signal?.aborted) return;

      const result = response.data.data;
      const list = Array.isArray(result)
        ? result
        : result?.data || [];

      setPartners(list);
    } catch (err) {
      if (signal?.aborted) return;

      setPartnerError(
        err.response?.data?.message ||
        'Failed to load delivery partners'
      );
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    loadOrder(controller.signal);
    loadPartners(controller.signal);

    return () => controller.abort();
  }, [loadOrder, loadPartners, refreshKey]);

  async function handleUpdate() {
    if (!order || saving || assigning ||
        status === order.status) return;

    if (
      status === 'cancelled' &&
      !window.confirm(
        'Are you sure you want to cancel this order?'
      )
    ) {
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    try {
      const response = await updateOrderStatus(id, status);
      const updatedOrder = response.data.data;

      setOrder(updatedOrder);
      setStatus(updatedOrder.status);
      setMessage('Order status updated successfully.');
    } catch (err) {
      setError(
        err.response?.data?.errors?.status?.[0] ||
        err.response?.data?.message ||
        'Failed to update order'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignDelivery() {
    if (!order || !partnerId || assigning || saving) return;

    const selectedPartner = partners.find(
      (partner) => String(partner.id) === partnerId
    );

    if (!isAvailable(selectedPartner)) {
      setError('Please select an active, online delivery partner.');
      return;
    }

    setAssigning(true);
    setError('');
    setMessage('');

    try {
      const response = await assignDeliveryPartner(
        id,
        partnerId
      );

      const updatedOrder = response.data.data;

      setOrder(updatedOrder);
      setStatus(updatedOrder.status);
      setPartnerId(
        updatedOrder.delivery_partner_id != null
          ? String(updatedOrder.delivery_partner_id)
          : ''
      );

      setMessage(
        'Delivery partner assigned successfully.'
      );

      await loadPartners();
    } catch (err) {
      setError(
        err.response?.data?.errors?.delivery_partner_id?.[0] ||
        err.response?.data?.errors?.status?.[0] ||
        err.response?.data?.message ||
        'Failed to assign delivery partner'
      );
    } finally {
      setAssigning(false);
    }
  }

  if (loading) {
    return (
      <main className="content">
        <div className="empty-state">
          Loading order details...
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="content">
        <div className="error-box">
          {error || 'Order not found'}
        </div>

        <button
          className="outline-btn"
          onClick={() => setRefreshKey((v) => v + 1)}
        >
          Retry
        </button>
      </main>
    );
  }

  const allowed = transitions[order.status] || [];

  const canAssign = [
    'confirmed',
    'preparing',
    'out_for_delivery',
  ].includes(order.status);

  const activePartners = partners.filter(isAvailable);

  const assignedPartner =
    order.delivery_partner ||
    order.deliveryPartner ||
    partners.find(
      (partner) =>
        String(partner.id) ===
        String(order.delivery_partner_id)
    );

  const assignmentUnchanged =
    String(order.delivery_partner_id ?? '') === partnerId;

  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <Link to="/" className="back-link">
            <ArrowLeft size={17} />
            Back to Orders
          </Link>

          <h1>Order Details</h1>
          <p>{order.order_number}</p>
        </div>

        <button
          className="outline-btn"
          onClick={() => setRefreshKey((v) => v + 1)}
          disabled={saving || assigning}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="error-box">{error}</div>
      )}

      {message && (
        <div className="success-box">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      {/* ORDER INFORMATION */}
      <div className="details-grid">
        <section className="panel detail-panel">
          <h2 className="section-heading">
            <ShoppingBag size={21} />
            Order Information
          </h2>

          <DetailRow
            label="Order Number"
            value={order.order_number}
          />

          <div className="detail-row">
            <span>Order Status</span>
            <span
              className={`status status-${order.status}`}
            >
              {formatStatus(order.status)}
            </span>
          </div>

          <DetailRow
            label="Payment Method"
            value={formatStatus(order.payment_method)}
          />

          <DetailRow
            label="Payment Status"
            value={formatStatus(order.payment_status)}
          />

          <DetailRow
            label="Order Date"
            value={
              order.created_at
                ? new Date(
                    order.created_at
                  ).toLocaleString('en-IN')
                : '-'
            }
          />
        </section>

        {/* CUSTOMER INFORMATION */}
        <section className="panel detail-panel">
          <h2 className="section-heading">
            <UserRound size={21} />
            Customer & Delivery
          </h2>

          <DetailRow
            label="Customer Name"
            value={order.customer_name}
          />

          <DetailRow
            label="Mobile Number"
            value={order.phone}
          />

          <DetailRow
            label="Delivery Address"
            value={order.delivery_address}
          />

          <DetailRow
            label="Pincode"
            value={order.pincode}
          />
        </section>
      </div>

      {/* UPDATE ORDER STATUS */}
      <section className="panel detail-panel">
        <h2 className="section-heading">
          <Truck size={21} />
          Update Order Status
        </h2>

        <p className="section-description">
          Current Status:{' '}
          <strong>{formatStatus(order.status)}</strong>
        </p>

        {allowed.length > 0 ? (
          <div className="status-editor">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              disabled={saving || assigning}
            >
              <option value={order.status}>
                {formatStatus(order.status)} (Current)
              </option>

              {allowed.map((value) => (
                <option key={value} value={value}>
                  {formatStatus(value)}
                </option>
              ))}
            </select>

            <button
              className="primary-btn"
              onClick={handleUpdate}
              disabled={
                saving ||
                assigning ||
                status === order.status
              }
            >
              {saving ? 'Updating...' : 'Update Status'}
            </button>
          </div>
        ) : (
          <p className="final-status-message">
            {order.status === 'out_for_delivery' ? 'Delivery partner must verify OTP to complete delivery.' : 'This order has reached its final status.'}
          </p>
        )}
      </section>

      {/* ASSIGN DELIVERY PARTNER */}
      <section className="panel detail-panel">
        <h2 className="section-heading">
          <Truck size={21} />
          Assign Delivery Partner
        </h2>

        <p className="section-description">
          Assign an active, online delivery partner to this order.
        </p>

        {assignedPartner ? (
          <div className="payment-summary">
            <DetailRow
              label="Assigned Partner"
              value={assignedPartner.name}
            />

            <DetailRow
              label="Mobile Number"
              value={assignedPartner.phone}
            />

            <DetailRow
              label="Vehicle Type"
              value={assignedPartner.vehicle_type}
            />

            <DetailRow
              label="Vehicle Number"
              value={assignedPartner.vehicle_number}
            />
          </div>
        ) : order.delivery_partner_id ? (
          <p>
            Assigned Partner ID: {order.delivery_partner_id}
          </p>
        ) : (
          <p className="section-description">
            No delivery partner assigned yet.
          </p>
        )}

        {partnerError && (
          <div className="error-box">{partnerError}</div>
        )}

        {canAssign && activePartners.length === 0 && !partnerError && (
          <p className="section-description">No online delivery partners available. Refresh to check again.</p>
        )}
        {canAssign ? (
          <div className="status-editor">
            <select
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              disabled={assigning || saving}
            >
              <option value="">
                Select Delivery Partner
              </option>

              {order.delivery_partner_id != null && !activePartners.some(p => String(p.id) === String(order.delivery_partner_id)) && (
                <option value={String(order.delivery_partner_id)} disabled>
                  {assignedPartner?.name || `Partner #${order.delivery_partner_id}`} (Current assignment - unavailable)
                </option>
              )}
              {activePartners.map((partner) => (
                <option
                  key={partner.id}
                  value={String(partner.id)}
                >
                  {partner.name} - {partner.phone} (Online)
                  {partner.vehicle_type
                    ? ` (${partner.vehicle_type})`
                    : ''}
                </option>
              ))}
            </select>

            <button
              className="primary-btn"
              onClick={handleAssignDelivery}
              disabled={
                !partnerId ||
                assignmentUnchanged ||
                !activePartners.some(p => String(p.id) === partnerId) ||
                assigning ||
                saving
              }
            >
              {assigning
                ? 'Assigning...'
                : order.delivery_partner_id
                  ? 'Change Partner'
                  : 'Assign Partner'}
            </button>
          </div>
        ) : (
          <p className="final-status-message">
            Delivery partner assignment is available
            only for confirmed, preparing, or
            out-for-delivery orders.
          </p>
        )}
      </section>

      {/* ORDERED ITEMS */}
      <section className="panel detail-panel">
        <h2 className="section-heading">
          <ShoppingBag size={21} />
          Ordered Items
        </h2>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Food Item</th>
                <th>Quantity</th>
                <th>Unit Price</th>
                <th>Total</th>
              </tr>
            </thead>

            <tbody>
              {(order.items || []).map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.food_name}</strong>
                  </td>

                  <td>{item.quantity}</td>
                  <td>{money(item.price)}</td>

                  <td>
                    <strong>{money(item.total)}</strong>
                  </td>
                </tr>
              ))}

              {(!order.items ||
                order.items.length === 0) && (
                <tr>
                  <td colSpan={4}>
                    No ordered items found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* PAYMENT SUMMARY */}
      <section className="panel detail-panel">
        <h2 className="section-heading">
          <CreditCard size={21} />
          Payment Summary
        </h2>

        <div className="payment-summary">
          <DetailRow
            label="Subtotal"
            value={money(order.subtotal)}
          />

          <DetailRow
            label="Delivery Charge"
            value={money(order.delivery_charge)}
          />

          <div className="detail-row total-row">
            <span>Total Amount</span>
            <strong>{money(order.total_amount)}</strong>
          </div>
        </div>
      </section>
    </main>
  );
}
