
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, UserRound, ShoppingBag } from 'lucide-react';
import { getCustomer } from '../api/api';

export default function CustomerDetails() {
  const { id } = useParams();
  const [customer, setCustomer] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    getCustomer(id)
      .then(response => {
        if (!active) return;
        const result = response.data.data;
        setCustomer(result.customer);
        setOrders(result.orders?.data || []);
      })
      .catch(err => {
        if (active) {
          setError(
            err.response?.data?.message ||
            'Failed to load customer'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return <main className="content">Loading customer...</main>;
  }

  if (!customer) {
    return (
      <main className="content">
        <div className="error-box">{error}</div>
        <Link to="/customers">Back to Customers</Link>
      </main>
    );
  }

  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <Link to="/customers" className="back-link">
            <ArrowLeft size={17} />
            Back to Customers
          </Link>
          <h1>Customer Details</h1>
          <p>Customer #{customer.id}</p>
        </div>
      </div>

      <section className="panel detail-panel">
        <h2>
          <UserRound size={20} />
          Customer Information
        </h2>

        <Detail label="Name" value={customer.name} />
        <Detail label="Email" value={customer.email} />
        <Detail
          label="Total Orders"
          value={customer.orders_count}
        />
        <Detail
          label="Registered"
          value={
            customer.created_at
              ? new Date(
                  customer.created_at
                ).toLocaleString('en-IN')
              : '-'
          }
        />
      </section>

      <section className="panel detail-panel">
        <h2>
          <ShoppingBag size={20} />
          Order History
        </h2>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Order Number</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {orders.map(order => (
                <tr key={order.id}>
                  <td>{order.order_number}</td>
                  <td>
                    ₹{Number(order.total_amount || 0).toFixed(2)}
                  </td>
                  <td>
                    <span
                      className={`status status-${order.status}`}
                    >
                      {order.status?.replaceAll('_', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <Link
                      className="view-link"
                      to={`/orders/${order.id}`}
                    >
                      View Order
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {orders.length === 0 && (
          <p className="empty-state">No orders found.</p>
        )}
      </section>
    </main>
  );
}

function Detail({ label, value }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong>{value ?? '-'}</strong>
    </div>
  );
}
