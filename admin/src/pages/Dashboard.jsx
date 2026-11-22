
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  RefreshCw,
  Search,
  Eye,
} from 'lucide-react';

import {
  getOrders,
  getDashboardStatistics,
} from '../api/api';

import DashboardStats from '../components/DashboardStats';

const statuses = [
  'all',
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

const formatStatus = (status) =>
  (status || '').replaceAll('_', ' ').toUpperCase();

const money = (amount) =>
  `₹${Number(amount || 0).toFixed(2)}`;

export default function Dashboard() {
  // Order list states
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Dashboard statistics states
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');

  // Refresh both orders and statistics
  const [refreshKey, setRefreshKey] = useState(0);

  // Prevent older requests from replacing newer results
  const ordersRequestId = useRef(0);
  const statsRequestId = useRef(0);

  // ===============================
  // LOAD ORDERS
  // ===============================

  const loadOrders = useCallback(async () => {
    const requestId = ++ordersRequestId.current;

    setLoading(true);
    setError('');

    try {
      const response = await getOrders({
        page,
        per_page: 20,
        ...(filter !== 'all'
          ? { status: filter }
          : {}),
        ...(query
          ? { search: query }
          : {}),
      });

      if (requestId !== ordersRequestId.current) {
        return;
      }

      const result = response.data.data;

      setOrders(result.data || []);
      setTotal(result.total || 0);
      setLastPage(result.last_page || 1);

    } catch (err) {
      if (requestId !== ordersRequestId.current) {
        return;
      }

      setError(
        err.response?.data?.message ||
        'Failed to load orders'
      );

    } finally {
      if (requestId === ordersRequestId.current) {
        setLoading(false);
      }
    }
  }, [filter, query, page]);

  // ===============================
  // LOAD DASHBOARD STATISTICS
  // ===============================

  const loadStats = useCallback(async () => {
    const requestId = ++statsRequestId.current;

    setStatsLoading(true);
    setStatsError('');

    try {
      const response = await getDashboardStatistics();

      if (requestId !== statsRequestId.current) {
        return;
      }

      setStats(response.data.data);

    } catch (err) {
      if (requestId !== statsRequestId.current) {
        return;
      }

      setStatsError(
        err.response?.data?.message ||
        'Unable to load dashboard statistics'
      );

    } finally {
      if (requestId === statsRequestId.current) {
        setStatsLoading(false);
      }
    }
  }, []);

  // ===============================
  // LOAD ORDERS ON FILTER CHANGE
  // ===============================

  useEffect(() => {
    loadOrders();

    return () => {
      ordersRequestId.current += 1;
    };
  }, [loadOrders, refreshKey]);

  // ===============================
  // LOAD STATISTICS
  // ===============================

  useEffect(() => {
    loadStats();

    return () => {
      statsRequestId.current += 1;
    };
  }, [loadStats, refreshKey]);

  // ===============================
  // SEARCH DEBOUNCE
  // ===============================

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);
  }, [search]);

  // ===============================
  // REFRESH DASHBOARD
  // ===============================

  const handleRefresh = () => {
    setRefreshKey((previous) => previous + 1);
  };

  // ===============================
  // RENDER DASHBOARD
  // ===============================

  return (
    <main className="content">

      {/* DASHBOARD HEADER */}

      <div className="page-heading">
        <div>
          <h1>Orders Dashboard</h1>
          <p>
            Manage and monitor TrimPlate customer orders
          </p>
        </div>

        <button
          className="outline-btn"
          onClick={handleRefresh}
          disabled={loading || statsLoading}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      {/* DASHBOARD STATISTICS */}

      {statsError && (
        <div className="error-box">
          {statsError}

          <button
            className="outline-btn"
            onClick={loadStats}
            style={{ marginLeft: 12 }}
          >
            Retry
          </button>
        </div>
      )}

      {stats ? (
        <DashboardStats stats={stats} />
      ) : statsLoading ? (
        <div className="stats-grid">
          <div className="stat-card">
            <span>Loading statistics...</span>
          </div>
        </div>
      ) : (
        <div className="stats-grid">
          <div className="stat-card">
            <span>Statistics unavailable</span>
          </div>
        </div>
      )}

      {/* CUSTOMER ORDERS PANEL */}

      <section className="panel">

        <div className="orders-panel-heading">
          <div>
            <h2>Customer Orders</h2>
            <p>
              {total} matching orders
            </p>
          </div>
        </div>

        {/* SEARCH AND FILTER */}

        <div className="toolbar">

          <div className="search-field">
            <Search size={19} />

            <input
              type="search"
              placeholder="Search order number, customer, mobile..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
            />
          </div>

          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
          >
            {statuses.map((status) => (
              <option
                key={status}
                value={status}
              >
                {status === 'all'
                  ? 'All Statuses'
                  : formatStatus(status)}
              </option>
            ))}
          </select>

        </div>

        {/* ORDER ERROR */}

        {error && (
          <div className="error-box">
            {error}
          </div>
        )}

        {/* ORDER LIST */}

        {loading ? (

          <div className="empty-state">
            Loading orders...
          </div>

        ) : orders.length === 0 ? (

          <div className="empty-state">
            <ShoppingBag size={40} />

            <h3>No orders found</h3>

            <p>
              Try changing your search or status filter.
            </p>
          </div>

        ) : (

          <div className="table-scroll">

            <table>

              <thead>
                <tr>
                  <th>Order Number</th>
                  <th>Customer</th>
                  <th>Mobile</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>

                {orders.map((order) => (

                  <tr key={order.id}>

                    <td>
                      <strong>
                        {order.order_number}
                      </strong>
                    </td>

                    <td>
                      {order.customer_name}
                    </td>

                    <td>
                      {order.phone}
                    </td>

                    <td>
                      <strong className="amount-text">
                        {money(order.total_amount)}
                      </strong>
                    </td>

                    <td>
                      <span
                        className={
                          `status status-${order.status}`
                        }
                      >
                        {formatStatus(order.status)}
                      </span>
                    </td>

                    <td>
                      {order.created_at
                        ? new Date(
                            order.created_at
                          ).toLocaleString('en-IN')
                        : '-'}
                    </td>

                    <td>
                      <Link
                        className="view-link"
                        to={`/orders/${order.id}`}
                      >
                        <Eye size={16} />
                        View Details
                      </Link>
                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        )}

        {/* PAGINATION */}

        <div className="pagination">

          <span>
            Page {page} of {lastPage}
          </span>

          <div>

            <button
              disabled={loading || page <= 1}
              onClick={() =>
                setPage((previous) => previous - 1)
              }
            >
              Previous
            </button>

            <button
              disabled={loading || page >= lastPage}
              onClick={() =>
                setPage((previous) => previous + 1)
              }
            >
              Next
            </button>

          </div>

        </div>

      </section>

    </main>
  );
}
