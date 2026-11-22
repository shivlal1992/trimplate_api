
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Search, Eye, RefreshCw } from 'lucide-react';
import { getCustomers } from '../api/api';

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError('');

      try {
        const response = await getCustomers({
          page,
          ...(query ? { search: query } : {}),
        });

        if (!active) return;

        const result = response.data.data;
        setCustomers(result.data || []);
        setTotal(result.total || 0);
        setLastPage(result.last_page || 1);
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message ||
            'Failed to load customers'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [page, query, refresh]);

  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <h1>Customer Management</h1>
          <p>Manage TrimPlate registered customers</p>
        </div>

        <button
          className="outline-btn"
          onClick={() => setRefresh(v => v + 1)}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon green">
            <Users size={24} />
          </div>
          <span>Matching Customers</span>
          <strong>{total}</strong>
        </div>
      </div>

      <section className="panel">
        <div className="orders-panel-heading">
          <div>
            <h2>Registered Customers</h2>
            <p>{total} matching customers</p>
          </div>
        </div>

        <div className="toolbar">
          <div className="search-field">
            <Search size={19} />
            <input
              placeholder="Search name or email..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && <div className="error-box">{error}</div>}

        {loading ? (
          <div className="empty-state">
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="empty-state">
            No customers found.
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Customer Name</th>
                  <th>Email</th>
                  <th>Total Orders</th>
                  <th>Registered</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {customers.map(customer => (
                  <tr key={customer.id}>
                    <td>#{customer.id}</td>
                    <td>
                      <strong>{customer.name || '-'}</strong>
                    </td>
                    <td>{customer.email || '-'}</td>
                    <td>{customer.orders_count ?? 0}</td>
                    <td>
                      {customer.created_at
                        ? new Date(
                            customer.created_at
                          ).toLocaleDateString('en-IN')
                        : '-'}
                    </td>
                    <td>
                      <Link
                        className="view-link"
                        to={`/customers/${customer.id}`}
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

        <div className="pagination">
          <span>Page {page} of {lastPage}</span>

          <div>
            <button
              disabled={loading || page <= 1}
              onClick={() => setPage(p => p - 1)}
            >
              Previous
            </button>

            <button
              disabled={loading || page >= lastPage}
              onClick={() => setPage(p => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
