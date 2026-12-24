import { useEffect, useState } from 'react';

import {
  Truck,
  CheckCircle,
  Clock,
  XCircle,
  TrendingUp,
  IndianRupee,
  Wallet,
  RefreshCw,
  FileText,
  FileSpreadsheet,
  Users,
  CalendarDays,
} from 'lucide-react';

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';

import {
  getAdminDeliveryPerformance,
  getDeliveryPartners,
} from '../api/api';

import './DeliveryPerformance.css';

const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(value ?? 0));

const dateValue = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

function periodDates(period) {
  const today = new Date();
  const start = new Date(today);

  if (period === 'week') {
    start.setDate(
      start.getDate() - ((start.getDay() + 6) % 7)
    );
  }

  if (period === 'month') {
    start.setDate(1);
  }

  return {
    from_date: dateValue(start),
    to_date: dateValue(today),
  };
}

const errorText = (error) =>
  Object.values(error.response?.data?.errors ?? {})
    .flat()
    .join(' ') ||
  error.response?.data?.message ||
  error.message ||
  'Unable to load performance report.';

const count = (value) => Number(value ?? 0);

const percent = (value) =>
  `${Number(value ?? 0).toFixed(1)}%`;

export default function DeliveryPerformance() {
  const [report, setReport] = useState(null);
  const [partners, setPartners] = useState([]);

  const [draft, setDraft] = useState(() => ({
    ...periodDates('month'),
    delivery_partner_id: '',
  }));

  const [filters, setFilters] = useState(() => ({
    ...periodDates('month'),
    delivery_partner_id: '',
  }));

  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');

  const busy = loading || Boolean(exporting);

  // LOAD PERFORMANCE REPORT

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError('');
    setReport(null);

    const params = Object.fromEntries(
      Object.entries(filters).filter(
        ([, value]) => value !== ''
      )
    );

    Promise.all([
      getAdminDeliveryPerformance(params),
      getDeliveryPartners(),
    ])
      .then(([performance, partnerResponse]) => {
        if (!active) return;

        const result = performance.data.data;

        if (
          !result?.summary ||
          !Array.isArray(result.daily) ||
          !Array.isArray(result.partners)
        ) {
          throw new Error(
            'Invalid performance API response.'
          );
        }

        setReport(result);
        setPartners(partnerResponse.data.data ?? []);
      })
      .catch((err) => {
        if (!active) return;
        setError(errorText(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters, revision]);

  // FILTER MANAGEMENT

  function updateDraft(field, value) {
    setDraft((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function applyFilters(event) {
    event.preventDefault();

    if (!draft.from_date || !draft.to_date) {
      setError('Please select both dates.');
      return;
    }

    if (draft.from_date > draft.to_date) {
      setError('To date must be on or after from date.');
      return;
    }

    const days =
      (Date.parse(draft.to_date) -
        Date.parse(draft.from_date)) /
        86400000 +
      1;

    if (days > 366) {
      setError('Select a maximum of 366 calendar days.');
      return;
    }

    setSuccess('');
    setError('');
    setFilters({ ...draft });
  }

  function selectPeriod(period) {
    const next = {
      ...draft,
      ...periodDates(period),
    };

    setDraft(next);
    setFilters(next);
    setSuccess('');
    setError('');
  }

  function clearFilters() {
    const next = {
      ...periodDates('month'),
      delivery_partner_id: '',
    };

    setDraft(next);
    setFilters(next);
    setSearch('');
    setSuccess('');
    setError('');
  }

  const summary = report?.summary ?? {};

  const daily = (report?.daily ?? []).map((item) => ({
    ...item,
    completed: count(item.completed),
    pending: count(item.pending),
    cancelled: count(item.cancelled),
    total_earnings: count(item.total_earnings),
    paid_earnings: count(item.paid_earnings),
    pending_earnings: count(item.pending_earnings),
  }));

  const visiblePartners = (report?.partners ?? [])
    .filter((item) =>
      `${item.name ?? ''} ${item.phone ?? ''}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
    .sort(
      (a, b) => count(b.completed) - count(a.completed)
    );

  const cards = [
    {
      label: 'Total Assigned',
      value: count(summary.total_assigned),
      Icon: Truck,
      color: 'green',
    },
    {
      label: 'Completed Deliveries',
      value: count(summary.completed),
      Icon: CheckCircle,
      color: 'teal',
    },
    {
      label: 'Pending Deliveries',
      value: count(summary.pending),
      Icon: Clock,
      color: 'orange',
    },
    {
      label: 'Cancelled Deliveries',
      value: count(summary.cancelled),
      Icon: XCircle,
      color: 'red',
    },
    {
      label: 'Completion Rate',
      value: percent(summary.completion_rate),
      Icon: TrendingUp,
      color: 'blue',
    },
    {
      label: 'Total Earnings',
      value: money(summary.total_earnings),
      Icon: IndianRupee,
      color: 'green',
    },
    {
      label: 'Paid Earnings',
      value: money(summary.paid_earnings),
      Icon: Wallet,
      color: 'teal',
    },
    {
      label: 'Pending Earnings',
      value: money(summary.pending_earnings),
      Icon: Clock,
      color: 'orange',
    },
  ];

  // REPORT EXPORT HELPERS

  const headers = [
    'Partner',
    'Mobile',
    'Assigned',
    'Completed',
    'Pending',
    'Cancelled',
    'Skipped',
    'Other',
    'Rate (%)',
    'Earnings (INR)',
    'Paid (INR)',
    'Pending Pay (INR)',
  ];

  function partnerRows() {
    return (report?.partners ?? []).map((item) => [
      item.name ?? '',
      item.phone ?? '',
      count(item.total_assigned),
      count(item.completed),
      count(item.pending),
      count(item.cancelled),
      count(item.skipped),
      count(item.other),
      count(item.completion_rate),
      count(item.total_earnings),
      count(item.paid_earnings),
      count(item.pending_earnings),
    ]);
  }

  function reportSummary() {
    return [
      ['From Date', report.from_date],
      ['To Date', report.to_date],
      ['Total Assigned', count(summary.total_assigned)],
      ['Completed', count(summary.completed)],
      ['Pending', count(summary.pending)],
      ['Cancelled', count(summary.cancelled)],
      ['Skipped', count(summary.skipped)],
      ['Other', count(summary.other)],
      ['Regular Orders', count(summary.regular_orders)],
      [
        'Subscription Deliveries',
        count(summary.subscription_deliveries),
      ],
      ['Completion Rate (%)', count(summary.completion_rate)],
      ['Total Earnings (INR)', count(summary.total_earnings)],
      ['Paid Earnings (INR)', count(summary.paid_earnings)],
      [
        'Pending Earnings (INR)',
        count(summary.pending_earnings),
      ],
    ];
  }

  const dailyHeaders = [
    'Date',
    'Assigned',
    'Completed',
    'Pending',
    'Cancelled',
    'Skipped',
    'Other',
    'Rate (%)',
    'Earnings (INR)',
  ];

  function dailyRows() {
    return daily.map((item) => [
      item.date,
      count(item.total_assigned),
      count(item.completed),
      count(item.pending),
      count(item.cancelled),
      count(item.skipped),
      count(item.other),
      count(item.completion_rate),
      count(item.total_earnings),
    ]);
  }

  // PDF EXPORT

  function exportPDF() {
    if (busy || !report) return;

    setExporting('pdf');
    setError('');
    setSuccess('');

    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const width = doc.internal.pageSize.getWidth();

      doc.setFillColor(0, 135, 71);
      doc.rect(0, 0, width, 30, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.text('TrimPlate', 14, 12);

      doc.setFontSize(12);
      doc.text('Delivery Partner Performance Report', 14, 22);

      doc.setTextColor(30, 45, 35);
      doc.setFontSize(10);

      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')}`,
        14,
        38
      );

      autoTable(doc, {
        startY: 44,
        head: [['Performance Metric', 'Value']],
        body: reportSummary(),
        theme: 'grid',
        headStyles: { fillColor: [0, 135, 71] },
        styles: { fontSize: 9 },
      });

      doc.addPage();
      doc.setFontSize(15);
      doc.text('Partner-wise Performance', 14, 15);

      autoTable(doc, {
        startY: 22,
        head: [headers],
        body: partnerRows(),
        theme: 'grid',
        headStyles: { fillColor: [0, 135, 71] },
        styles: { fontSize: 8, overflow: 'linebreak' },
        margin: { bottom: 18 },
      });

      doc.addPage();
      doc.setFontSize(15);
      doc.text('Daily Performance', 14, 15);

      autoTable(doc, {
        startY: 22,
        head: [dailyHeaders],
        body: dailyRows(),
        theme: 'grid',
        headStyles: { fillColor: [0, 135, 71] },
        styles: { fontSize: 9 },
        margin: { bottom: 18 },
      });

      const pages = doc.getNumberOfPages();

      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(100, 115, 105);

        const height = doc.internal.pageSize.getHeight();

        doc.text(
          'TrimPlate | Delivery Performance',
          14,
          height - 8
        );

        doc.text(
          `Page ${i} of ${pages}`,
          width - 14,
          height - 8,
          { align: 'right' }
        );
      }

      doc.save(
        `TrimPlate_Performance_${report.from_date}_${report.to_date}.pdf`
      );

      setSuccess('PDF report generated successfully.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setExporting('');
    }
  }

  // EXCEL EXPORT

  async function exportExcel() {
    if (busy || !report) return;

    setExporting('excel');
    setError('');
    setSuccess('');

    try {
      const workbook = new ExcelJS.Workbook();

      workbook.creator = 'TrimPlate Administration';
      workbook.created = new Date();

      function addSheet(name, columns, rows) {
        const sheet = workbook.addWorksheet(name, {
          views: [{ state: 'frozen', ySplit: 1 }],
        });

        sheet.columns = columns.map((header) => ({
          header,
          width: Math.max(17, header.length + 5),
        }));

        sheet.addRows(rows);

        sheet.getRow(1).height = 30;

        sheet.getRow(1).eachCell((cell) => {
          cell.font = {
            bold: true,
            color: { argb: 'FFFFFFFF' },
          };

          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF008747' },
          };

          cell.alignment = {
            vertical: 'middle',
            wrapText: true,
          };
        });

        sheet.eachRow((row, index) => {
          if (index === 1) return;

          row.height = 24;

          row.eachCell((cell) => {
            cell.alignment = {
              vertical: 'middle',
              wrapText: true,
            };

            if (index % 2 === 0) {
              cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FFF0F8F3' },
              };
            }
          });
        });

        return sheet;
      }

      const summarySheet = addSheet(
        'Summary',
        ['Performance Metric', 'Value'],
        reportSummary()
      );

      summarySheet.getColumn(1).width = 36;
      summarySheet.getColumn(2).width = 24;

      const partnerSheet = addSheet(
        'Partner Performance',
        headers,
        partnerRows()
      );

      partnerSheet.getColumn(1).width = 28;

      [10, 11, 12].forEach((column) => {
        partnerSheet.getColumn(column).numFmt =
          '"₹"#,##0.00';
      });

      const dailySheet = addSheet(
        'Daily Performance',
        dailyHeaders,
        dailyRows()
      );

      dailySheet.getColumn(9).numFmt = '"₹"#,##0.00';

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');

      anchor.href = url;
      anchor.download =
        `TrimPlate_Performance_${report.from_date}_${report.to_date}.xlsx`;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setSuccess('Excel report generated successfully.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setExporting('');
    }
  }

  // PAGE UI

  return (
    <main className="content tp-performance">
      <div className="dp-heading">
        <div>
          <h1>Delivery Partner Performance</h1>
          <p>Monitor delivery efficiency and partner earnings</p>
        </div>

        <div className="dp-actions">
          <button
            className="dp-btn dp-pdf"
            disabled={busy || !report}
            onClick={exportPDF}
          >
            <FileText size={17} />
            {exporting === 'pdf'
              ? 'Generating...'
              : 'Download PDF'}
          </button>

          <button
            className="dp-btn dp-excel"
            disabled={busy || !report}
            onClick={exportExcel}
          >
            <FileSpreadsheet size={17} />
            {exporting === 'excel'
              ? 'Generating...'
              : 'Download Excel'}
          </button>

          <button
            className="dp-btn"
            disabled={busy}
            onClick={() => setRevision((v) => v + 1)}
          >
            <RefreshCw
              size={17}
              className={loading ? 'dp-spin' : ''}
            />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="dp-alert dp-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="dp-alert dp-success" role="status">
          {success}
        </div>
      )}

      {/* FILTERS */}

      <section className="dp-panel">
        <h2>
          <CalendarDays size={21} />
          Performance Filters
        </h2>

        <div className="dp-periods">
          {[
            ['today', 'Today'],
            ['week', 'This Week'],
            ['month', 'This Month'],
          ].map(([value, label]) => (
            <button
              key={value}
              className="dp-btn"
              disabled={busy}
              onClick={() => selectPeriod(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={applyFilters}>
          <div className="dp-filter-grid">
            <label>
              Delivery Partner
              <select
                value={draft.delivery_partner_id}
                disabled={busy}
                onChange={(e) =>
                  updateDraft(
                    'delivery_partner_id',
                    e.target.value
                  )
                }
              >
                <option value="">All Partners</option>

                {partners.map((partner) => (
                  <option
                    key={partner.id}
                    value={partner.id}
                  >
                    {partner.name} - {partner.phone}
                  </option>
                ))}
              </select>
            </label>

            <label>
              From Date
              <input
                type="date"
                required
                disabled={busy}
                value={draft.from_date}
                onChange={(e) =>
                  updateDraft('from_date', e.target.value)
                }
              />
            </label>

            <label>
              To Date
              <input
                type="date"
                required
                disabled={busy}
                min={draft.from_date}
                value={draft.to_date}
                onChange={(e) =>
                  updateDraft('to_date', e.target.value)
                }
              />
            </label>
          </div>

          <div className="dp-actions dp-filter-actions">
            <button
              type="button"
              className="dp-btn"
              disabled={busy}
              onClick={clearFilters}
            >
              Reset Filters
            </button>

            <button
              type="submit"
              className="dp-btn dp-primary"
              disabled={busy}
            >
              Apply Filters
            </button>
          </div>
        </form>
      </section>

      {/* SUMMARY */}

      <div className="dp-summary-grid">
        {cards.map(({ label, value, Icon, color }) => (
          <div className="dp-stat-card" key={label}>
            <div className={`dp-icon ${color}`}>
              <Icon size={24} />
            </div>

            <span>{label}</span>
            <strong>{report && !loading ? value : '—'}</strong>
          </div>
        ))}
      </div>

      {loading && (
        <section className="dp-panel dp-empty">
          <RefreshCw size={30} className="dp-spin" />
          <p>Loading performance report...</p>
        </section>
      )}

      {!loading && report && (
        <>
          <p className="dp-muted">
            Report period: {report.from_date} to {report.to_date}
          </p>

          {/* DELIVERY TYPE BREAKDOWN */}

          <section className="dp-panel">
            <h2>Delivery Type Performance</h2>

            <div className="dp-type-grid">
              {[
                ['order', 'Regular Orders'],
                ['subscription', 'Subscription Deliveries'],
              ].map(([key, label]) => {
                const item = report.by_type?.[key] ?? {};

                return (
                  <div className="dp-type-card" key={key}>
                    <h3>{label}</h3>

                    <strong>{count(item.total_assigned)}</strong>
                    <p>Total assigned deliveries</p>

                    <div className="dp-detail">
                      <span>Completed</span>
                      <b>{count(item.completed)}</b>
                    </div>

                    <div className="dp-detail">
                      <span>Pending</span>
                      <b>{count(item.pending)}</b>
                    </div>

                    <div className="dp-detail">
                      <span>Cancelled</span>
                      <b>{count(item.cancelled)}</b>
                    </div>

                    <div className="dp-detail">
                      <span>Skipped</span>
                      <b>{count(item.skipped)}</b>
                    </div>

                    <div className="dp-detail">
                      <span>Other</span>
                      <b>{count(item.other)}</b>
                    </div>

                    <div className="dp-detail">
                      <span>Completion Rate</span>
                      <b>{percent(item.completion_rate)}</b>
                    </div>

                    <div className="dp-progress">
                      <div
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              count(item.completion_rate)
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* CHARTS */}

          <div className="dp-chart-grid">
            <section className="dp-panel">
              <h2>Daily Delivery Performance</h2>

              <div className="dp-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={daily}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />

                    <Bar
                      dataKey="completed"
                      name="Completed"
                      fill="#008747"
                      radius={[4, 4, 0, 0]}
                    />

                    <Bar
                      dataKey="pending"
                      name="Pending"
                      fill="#F59E0B"
                    />

                    <Bar
                      dataKey="cancelled"
                      name="Cancelled"
                      fill="#DC2626"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="dp-panel">
              <h2>Daily Earnings Trend</h2>

              <div className="dp-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={daily}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis />
                    <Tooltip formatter={(value) => money(value)} />
                    <Legend />

                    <Line
                      type="monotone"
                      dataKey="total_earnings"
                      name="Total Earnings"
                      stroke="#008747"
                      strokeWidth={3}
                      dot={false}
                    />

                    <Line
                      type="monotone"
                      dataKey="paid_earnings"
                      name="Paid Earnings"
                      stroke="#0891B2"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* PARTNER PERFORMANCE TABLE */}

          <section className="dp-panel">
            <div className="dp-table-heading">
              <div>
                <h2>
                  <Users size={21} />
                  Partner-wise Performance
                </h2>
                <p>{visiblePartners.length} delivery partners</p>
              </div>

              <input
                type="search"
                placeholder="Search name or mobile"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {visiblePartners.length === 0 ? (
              <div className="dp-empty">
                <Users size={36} />
                <p>No delivery partners found.</p>
              </div>
            ) : (
              <div className="dp-table-scroll">
                <table className="dp-table">
                  <thead>
                    <tr>
                      <th>Delivery Partner</th>
                      <th>Assigned</th>
                      <th>Completed</th>
                      <th>Pending</th>
                      <th>Cancelled</th>
                      <th>Skipped</th>
                      <th>Other</th>
                      <th>Completion Rate</th>
                      <th>Earnings</th>
                      <th>Paid</th>
                      <th>Pending Pay</th>
                    </tr>
                  </thead>

                  <tbody>
                    {visiblePartners.map((partner) => (
                      <tr key={partner.delivery_partner_id}>
                        <td>
                          <div className="dp-partner">
                            <div className="dp-avatar">
                              {(partner.name || 'P')
                                .charAt(0)
                                .toUpperCase()}
                            </div>

                            <div>
                              <strong>{partner.name}</strong>
                              <small>{partner.phone}</small>
                            </div>
                          </div>
                        </td>

                        <td>{count(partner.total_assigned)}</td>

                        <td className="dp-green">
                          {count(partner.completed)}
                        </td>

                        <td className="dp-orange">
                          {count(partner.pending)}
                        </td>

                        <td className="dp-red">
                          {count(partner.cancelled)}
                        </td>

                        <td>{count(partner.skipped)}</td>
                        <td>{count(partner.other)}</td>

                        <td>
                          <span className="dp-rate">
                            {percent(partner.completion_rate)}
                          </span>
                        </td>

                        <td className="dp-green">
                          {money(partner.total_earnings)}
                        </td>

                        <td>{money(partner.paid_earnings)}</td>

                        <td className="dp-orange">
                          {money(partner.pending_earnings)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="dp-muted">
            Delivery statistics use order creation dates and
            subscription delivery dates. Earnings use earning
            dates and current payout status. Exports include all
            partners matching the applied API filters.
          </p>
        </>
      )}
    </main>
  );
}