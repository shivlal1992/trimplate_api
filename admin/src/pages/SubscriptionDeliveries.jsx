
import { useCallback, useEffect, useState } from 'react';

import {
  getSubscriptionDeliveries,
  updateSubscriptionDelivery,
  getDeliveryPartners,
} from '../api/api';

export default function SubscriptionDeliveries() {
  const [deliveries, setDeliveries] = useState([]);
  const [partners, setPartners] = useState([]);
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [deliveryResponse, partnerResponse] =
        await Promise.all([
          getSubscriptionDeliveries({
            ...(date ? { date } : {}),
            ...(status ? { status } : {}),
          }),
          getDeliveryPartners(),
        ]);

      const deliveryData = deliveryResponse.data.data;
      const partnerData = partnerResponse.data.data;

      setDeliveries(
        Array.isArray(deliveryData)
          ? deliveryData
          : deliveryData?.data || []
      );

      setPartners(
        Array.isArray(partnerData)
          ? partnerData
          : partnerData?.data || []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Failed to load deliveries'
      );
    } finally {
      setLoading(false);
    }
  }, [date, status]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function updateDelivery(id, data) {
    setBusyId(id);
    setError('');

    try {
      await updateSubscriptionDelivery(id, data);
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Update failed'
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main style={{ padding: 32 }}>
      <h1>Subscription Delivery Scheduling</h1>
      <p>Manage daily subscription meal deliveries</p>

      <div style={{
        display: 'flex',
        gap: 12,
        flexWrap: 'wrap',
        marginBottom: 24,
      }}>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All Status</option>
          {[
            'pending',
            'assigned',
            'preparing',
            'out_for_delivery',
            'delivered',
            'skipped',
            'cancelled',
          ].map((value) => (
            <option key={value} value={value}>
              {value.replaceAll('_', ' ')}
            </option>
          ))}
        </select>

        <button onClick={loadData}>Refresh</button>
      </div>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      {loading ? (
        <p>Loading deliveries...</p>
      ) : deliveries.length === 0 ? (
        <p>No deliveries found.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
          }}>
            <thead>
              <tr>
                {[
                  'ID',
                  'Date',
                  'Customer',
                  'Plan',
                  'Menu',
                  'Delivery Partner',
                  'Status',
                ].map((heading) => (
                  <th key={heading} style={{ padding: 12 }}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {deliveries.map((delivery) => (
                <tr key={delivery.id}>
                  <td style={{ padding: 12 }}>{delivery.id}</td>
                  <td style={{ padding: 12 }}>
                    {delivery.delivery_date?.slice(0, 10)}
                  </td>
                  <td style={{ padding: 12 }}>
                    {delivery.subscription?.user?.name || 'Customer'}
                  </td>
                  <td style={{ padding: 12 }}>
                    {delivery.subscription?.plan?.name || '-'}
                  </td>
                  <td style={{ padding: 12 }}>
                    {delivery.subscription?.menu_type || '-'}
                  </td>

                  <td style={{ padding: 12 }}>
                    <select
                      disabled={busyId === delivery.id}
                      value={delivery.delivery_partner_id || ''}
                      onChange={(e) =>
                        updateDelivery(delivery.id, {
                          delivery_partner_id:
                            e.target.value
                              ? Number(e.target.value)
                              : null,
                        })
                      }
                    >
                      <option value="">Unassigned</option>
                      {partners.map((partner) => (
                        <option
                          key={partner.id}
                          value={partner.id}
                        >
                          {partner.name}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td style={{ padding: 12 }}>
                    <select
                      disabled={busyId === delivery.id}
                      value={delivery.status}
                      onChange={(e) =>
                        updateDelivery(delivery.id, {
                          status: e.target.value,
                        })
                      }
                    >
                      {[
                        'pending',
                        'assigned',
                        'preparing',
                        'out_for_delivery',
                        'delivered',
                        'skipped',
                        'cancelled',
                      ].map((value) => (
                        <option key={value} value={value}>
                          {value.replaceAll('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
