
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  RefreshCw,
  FileText,
  FileSpreadsheet,
  Wallet,
  IndianRupee,
  Clock,
  CheckCircle,
} from 'lucide-react';

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';

import {
  getAdminDeliveryPayments,
  getAdminDeliveryPaymentSummary,
  getAdminPaymentPartners,
  settleAdminDeliveryPayment,
  bulkSettleAdminDeliveryPayments,
} from '../api/api';

import './CashSettlement.css';

// ==========================================
// HELPERS
// ==========================================

const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(value ?? 0));

const pdfMoney = (value) =>
  `INR ${Number(value ?? 0).toFixed(2)}`;

const formatDate = (value) => {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-IN');
};

const empty = {
  search: '',
  delivery_partner_id: '',
  from_date: '',
  to_date: '',
  settlement_status: 'all',
};

const errorText = (error) =>
  Object.values(error.response?.data?.errors ?? {})
    .flat()
    .join(' ') ||
  error.response?.data?.message ||
  error.message ||
  'Something went wrong.';

const getParams = (filters) =>
  Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== '')
  );

const fileDate = () => {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
};

const downloadFile = (buffer, filename, type) => {
  const blob = new Blob([buffer], { type });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const calculateTotals = (payments) => {
  let collected = 0;
  let pending = 0;
  let settled = 0;

  payments.forEach((payment) => {
    const amount = Math.round(Number(payment.amount ?? 0) * 100);

    collected += amount;

    if (payment.settlement_status === 'pending') {
      pending += amount;
    }

    if (payment.settlement_status === 'settled') {
      settled += amount;
    }
  });

  return {
    collected: collected / 100,
    pending: pending / 100,
    settled: settled / 100,
    count: payments.length,
  };
};

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function CashSettlement() {
  const [draft, D] = useState(empty);
  const [filters, F] = useState(empty);
  const [page, P] = useState(1);
  const [rev, R] = useState(0);

  const [rows, S] = useState([]);
  const [summary, T] = useState(null);
  const [partners, U] = useState([]);
  const [last, L] = useState(1);

  const [selected, Q] = useState([]);

  const [loading, B] = useState(true);
  const [error, E] = useState('');
  const [message, M] = useState('');

  const [modal, V] = useState(null);
  const [confirmed, C] = useState(false);
  const [notes, N] = useState('');
  const [saving, W] = useState(false);

  const [exporting, setExporting] = useState('');

  const busy = loading || saving || Boolean(exporting);

  // ==========================================
  // LOAD CASH COLLECTION DATA
  // ==========================================

  useEffect(() => {
    let active = true;

    B(true);
    E('');
    Q([]);

    const params = getParams(filters);

    Promise.all([
      getAdminDeliveryPayments({
        ...params,
        page,
        per_page: 20,
      }),
      getAdminDeliveryPaymentSummary(params),
      getAdminPaymentPartners(),
    ])
      .then(([a, b, c]) => {
        if (!active) return;

        S(a.data.data.data ?? []);
        L(a.data.data.last_page ?? 1);
        T(b.data.data);
        U(c.data.data ?? []);
      })
      .catch((err) => {
        if (active) {
          E(errorText(err));
          S([]);
          T(null);
        }
      })
      .finally(() => {
        if (active) B(false);
      });

    return () => {
      active = false;
    };
  }, [filters, page, rev]);

  // ==========================================
  // PAYMENT SELECTION
  // ==========================================

  const picked = rows.filter((row) =>
    selected.includes(row.id)
  );

  const eligible = (row) =>
    row.settlement_status === 'pending' &&
    (
      !picked.length ||
      picked[0].delivery_partner_id ===
        row.delivery_partner_id
    );

  // ==========================================
  // OPEN SETTLEMENT DIALOG
  // ==========================================

  function open(items) {
    V(items);
    C(false);
    N('');
    E('');
    M('');
  }

  // ==========================================
  // INDIVIDUAL AND BULK SETTLEMENT
  // ==========================================

  async function settle() {
    if (!confirmed || saving || !modal?.length) {
      return;
    }

    W(true);
    E('');

    try {
      const body = {
        cash_received: true,
        settlement_notes: notes.trim() || null,
      };

      const response =
        modal.length === 1
          ? await settleAdminDeliveryPayment(
              modal[0].id,
              body
            )
          : await bulkSettleAdminDeliveryPayments({
              ...body,
              delivery_partner_id:
                modal[0].delivery_partner_id,
              payment_ids: modal.map((row) => row.id),
            });

      M(
        response.data.message ||
        'Cash settlement completed successfully.'
      );

      V(null);
      Q([]);
      P(1);
      R((value) => value + 1);
    } catch (err) {
      E(errorText(err));
    } finally {
      W(false);
    }
  }

  // ==========================================
  // FETCH ALL FILTERED RECORDS FOR EXPORT
  // ==========================================

  async function fetchExportPayments() {
    const params = getParams(filters);

    const firstResponse =
      await getAdminDeliveryPayments({
        ...params,
        page: 1,
        per_page: 100,
      });

    const firstPage = firstResponse.data.data;

    if (!Array.isArray(firstPage?.data)) {
      throw new Error('Invalid payment report response.');
    }

    const payments = [...firstPage.data];

    const totalPages = Number(firstPage.last_page ?? 1);

    for (let currentPage = 2;
      currentPage <= totalPages;
      currentPage++
    ) {
      const response =
        await getAdminDeliveryPayments({
          ...params,
          page: currentPage,
          per_page: 100,
        });

      if (!Array.isArray(response.data.data?.data)) {
        throw new Error('Unable to load all report records.');
      }

      payments.push(...response.data.data.data);
    }

    const uniquePayments = [
      ...new Map(
        payments.map((payment) => [
          payment.id,
          payment,
        ])
      ).values(),
    ];

    if (!uniquePayments.length) {
      throw new Error(
        'No cash collection records available for export.'
      );
    }

    if (
      firstPage.total != null &&
      uniquePayments.length !== Number(firstPage.total)
    ) {
      throw new Error(
        'Collection records changed during export. Please try again.'
      );
    }

    return uniquePayments;
  }

  // ==========================================
  // REPORT FILTER INFORMATION
  // ==========================================

  function reportFilters() {
    const partner = partners.find(
      (item) =>
        String(item.id) ===
        String(filters.delivery_partner_id)
    );

    return {
      partner: filters.delivery_partner_id
        ? partner?.name ||
          `Partner #${filters.delivery_partner_id}`
        : 'All delivery partners',

      fromDate: filters.from_date || 'All dates',
      toDate: filters.to_date || 'All dates',

      status:
        filters.settlement_status === 'all'
          ? 'All payments'
          : filters.settlement_status,

      search: filters.search || 'None',
    };
  }

  // ==========================================
  // EXPORT PDF REPORT
  // ==========================================

  async function exportPDF() {
    if (busy) return;

    setExporting('pdf');
    E('');
    M('');

    try {
      const payments = await fetchExportPayments();
      const totals = calculateTotals(payments);
      const info = reportFilters();

      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const width = doc.internal.pageSize.getWidth();

      // HEADER

      doc.setFillColor(0, 135, 71);
      doc.rect(0, 0, width, 30, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(23);
      doc.text('TrimPlate', 14, 12);

      doc.setFontSize(12);
      doc.text('Cash Collection Report', 14, 22);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);

      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')}`,
        width - 14,
        12,
        { align: 'right' }
      );

      doc.setTextColor(30, 45, 35);
      doc.setFontSize(10);

      doc.text(`Partner: ${info.partner}`, 14, 39);
      doc.text(
        `Date range: ${info.fromDate} to ${info.toDate}`,
        14,
        46
      );

      doc.text(`Status: ${info.status}`, 14, 53);

      // SUMMARY

      autoTable(doc, {
        startY: 60,
        head: [[
          'Total Payments',
          'Total Collected',
          'Pending Settlement',
          'Settled Amount',
        ]],
        body: [[
          totals.count,
          pdfMoney(totals.collected),
          pdfMoney(totals.pending),
          pdfMoney(totals.settled),
        ]],
        theme: 'grid',
        headStyles: {
          fillColor: [0, 135, 71],
          textColor: [255, 255, 255],
          halign: 'center',
        },
        bodyStyles: {
          halign: 'center',
          fontSize: 11,
          fontStyle: 'bold',
        },
      });

      // SEARCH FILTER

      autoTable(doc, {
        startY: doc.lastAutoTable.finalY + 4,
        body: [[`Search filter: ${info.search}`]],
        theme: 'plain',
        styles: {
          fontSize: 9,
          overflow: 'linebreak',
        },
      });

      // PAYMENT TABLE

      autoTable(doc, {
        startY: doc.lastAutoTable.finalY + 5,

        head: [[
          'Sl.',
          'Order Number',
          'Delivery Partner',
          'Amount (INR)',
          'Collected At',
          'Status',
          'Settled At',
          'Admin ID',
          'Remarks',
        ]],

        body: payments.map((payment, index) => [
          index + 1,
          payment.order?.order_number ??
            `#${payment.order_id}`,
          payment.delivery_partner?.name ??
            `#${payment.delivery_partner_id}`,
          Number(payment.amount ?? 0).toFixed(2),
          formatDate(payment.collected_at),
          payment.settlement_status ?? '-',
          formatDate(payment.settled_at),
          payment.settled_by ?? '-',
          payment.settlement_notes ?? '-',
        ]),

        theme: 'grid',

        styles: {
          fontSize: 8,
          cellPadding: 3,
          overflow: 'linebreak',
          valign: 'middle',
        },

        headStyles: {
          fillColor: [0, 135, 71],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },

        alternateRowStyles: {
          fillColor: [245, 250, 247],
        },

        columnStyles: {
          0: { cellWidth: 10 },
          3: { halign: 'right' },
          7: { halign: 'center' },
        },

        margin: {
          top: 14,
          bottom: 18,
          left: 14,
          right: 14,
        },
      });

      // FOOTER AND PAGE NUMBERS

      const pageCount = doc.getNumberOfPages();

      for (let index = 1; index <= pageCount; index++) {
        doc.setPage(index);

        const height =
          doc.internal.pageSize.getHeight();

        doc.setDrawColor(210, 225, 215);
        doc.line(14, height - 13, width - 14, height - 13);

        doc.setFontSize(8);
        doc.setTextColor(100, 115, 105);

        doc.text(
          'TrimPlate | Cash Collection Report',
          14,
          height - 8
        );

        doc.text(
          `Page ${index} of ${pageCount}`,
          width - 14,
          height - 8,
          { align: 'right' }
        );
      }

      doc.save(
        `TrimPlate_Cash_Collection_${fileDate()}.pdf`
      );

      M('PDF report generated successfully.');
    } catch (err) {
      E(errorText(err));
    } finally {
      setExporting('');
    }
  }

  // ==========================================
  // EXPORT EXCEL REPORT
  // ==========================================

  async function exportExcel() {
    if (busy) return;

    setExporting('excel');
    E('');
    M('');

    try {
      const payments = await fetchExportPayments();
      const totals = calculateTotals(payments);
      const info = reportFilters();

      const workbook = new ExcelJS.Workbook();

      workbook.creator = 'TrimPlate Administration';
      workbook.created = new Date();

      // ======================================
      // SUMMARY WORKSHEET
      // ======================================

      const summarySheet = workbook.addWorksheet(
        'Report Summary'
      );

      summarySheet.columns = [
        { width: 30 },
        { width: 45 },
      ];

      summarySheet.mergeCells('A1:B1');

      const title = summarySheet.getCell('A1');

      title.value = 'TRIMPLATE - CASH COLLECTION REPORT';

      title.font = {
        bold: true,
        size: 16,
        color: { argb: 'FFFFFFFF' },
      };

      title.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF008747' },
      };

      title.alignment = {
        horizontal: 'center',
        vertical: 'middle',
      };

      summarySheet.getRow(1).height = 36;

      summarySheet.addRow([]);

      summarySheet.addRows([
        ['Generated At', new Date().toLocaleString('en-IN')],
        ['Delivery Partner', info.partner],
        ['From Date', info.fromDate],
        ['To Date', info.toDate],
        ['Settlement Status', info.status],
        ['Search', info.search],
        [],
        ['Total Payments', totals.count],
        ['Total Collected', totals.collected],
        ['Pending Settlement', totals.pending],
        ['Settled Amount', totals.settled],
      ]);

      summarySheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;

        row.height = 24;

        row.getCell(1).font = {
          bold: true,
          color: { argb: 'FF173D29' },
        };

        row.alignment = {
          vertical: 'middle',
          wrapText: true,
        };

        if (rowNumber >= 10) {
          row.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFE8F5ED' },
          };
        }
      });

      [11, 12, 13].forEach((rowNumber) => {
        summarySheet.getCell(`B${rowNumber}`).numFmt =
          '"₹"#,##0.00';
      });

      // ======================================
      // CASH COLLECTION WORKSHEET
      // ======================================

      const sheet = workbook.addWorksheet(
        'Cash Collections',
        {
          views: [{ state: 'frozen', ySplit: 1 }],
        }
      );

      sheet.columns = [
        { header: 'Sl. No.', key: 'serial', width: 10 },
        { header: 'Payment ID', key: 'id', width: 14 },
        { header: 'Order Number', key: 'order', width: 25 },
        { header: 'Delivery Partner', key: 'partner', width: 24 },
        { header: 'Amount (INR)', key: 'amount', width: 18 },
        { header: 'Collected At', key: 'collected', width: 26 },
        { header: 'Settlement Status', key: 'status', width: 22 },
        { header: 'Settled At', key: 'settled', width: 26 },
        { header: 'Admin ID', key: 'admin', width: 12 },
        { header: 'Remarks', key: 'remarks', width: 40 },
      ];

      payments.forEach((payment, index) => {
        sheet.addRow({
          serial: index + 1,
          id: payment.id,
          order:
            payment.order?.order_number ??
            `#${payment.order_id}`,
          partner:
            payment.delivery_partner?.name ??
            `#${payment.delivery_partner_id}`,
          amount: Number(payment.amount ?? 0),
          collected: formatDate(payment.collected_at),
          status: payment.settlement_status ?? '',
          settled: formatDate(payment.settled_at),
          admin: payment.settled_by ?? '',
          remarks: payment.settlement_notes ?? '',
        });
      });

      const header = sheet.getRow(1);

      header.height = 32;

      header.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF008747' },
        };

        cell.font = {
          bold: true,
          color: { argb: 'FFFFFFFF' },
        };

        cell.alignment = {
          horizontal: 'center',
          vertical: 'middle',
          wrapText: true,
        };
      });

      sheet.getColumn('amount').numFmt =
        '"₹"#,##0.00';

      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;

        row.height = 25;

        row.eachCell((cell) => {
          cell.alignment = {
            vertical: 'middle',
            wrapText: true,
          };

          cell.border = {
            bottom: {
              style: 'thin',
              color: { argb: 'FFE2E8E4' },
            },
          };

          if (rowNumber % 2 === 0) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF3F8F5' },
            };
          }
        });

        const statusCell = row.getCell(7);

        statusCell.font = {
          bold: true,
          color: {
            argb:
              statusCell.value === 'settled'
                ? 'FF008747'
                : 'FFB45309',
          },
        };
      });

      sheet.autoFilter = {
        from: 'A1',
        to: `J${payments.length + 1}`,
      };

      // TOTAL ROW

      const totalRow = sheet.addRow({
        order: 'TOTAL COLLECTED',
        amount: totals.collected,
      });

      totalRow.font = {
        bold: true,
        color: { argb: 'FF008747' },
      };

      totalRow.height = 30;

      // ======================================
      // DELIVERY PARTNER SUMMARY WORKSHEET
      // ======================================

      const partnerSheet = workbook.addWorksheet(
        'Partner Summary'
      );

      partnerSheet.columns = [
        { header: 'Partner ID', key: 'id', width: 14 },
        { header: 'Delivery Partner', key: 'name', width: 28 },
        { header: 'Payments', key: 'count', width: 15 },
        { header: 'Collected', key: 'collected', width: 20 },
        { header: 'Pending', key: 'pending', width: 20 },
        { header: 'Settled', key: 'settled', width: 20 },
      ];

      const grouped = new Map();

      payments.forEach((payment) => {
        const id = payment.delivery_partner_id;

        if (!grouped.has(id)) {
          grouped.set(id, []);
        }

        grouped.get(id).push(payment);
      });

      grouped.forEach((items, id) => {
        const partnerTotals = calculateTotals(items);

        partnerSheet.addRow({
          id,
          name:
            items[0].delivery_partner?.name ??
            `Partner #${id}`,
          count: partnerTotals.count,
          collected: partnerTotals.collected,
          pending: partnerTotals.pending,
          settled: partnerTotals.settled,
        });
      });

      partnerSheet.getRow(1).height = 30;

      partnerSheet.getRow(1).eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF008747' },
        };

        cell.font = {
          bold: true,
          color: { argb: 'FFFFFFFF' },
        };
      });

      ['collected', 'pending', 'settled'].forEach((key) => {
        partnerSheet.getColumn(key).numFmt =
          '"₹"#,##0.00';
      });

      // DOWNLOAD EXCEL

      const buffer = await workbook.xlsx.writeBuffer();

      downloadFile(
        buffer,
        `TrimPlate_Cash_Collection_${fileDate()}.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );

      M('Excel report generated successfully.');
    } catch (err) {
      E(errorText(err));
    } finally {
      setExporting('');
    }
  }

  // ==========================================
  // PAGE UI
  // ==========================================

  return (
    <main className="content cash-settlement">

      {/* PAGE HEADER */}

      <div className="page-heading">
        <div>
          <h1>Cash Settlement</h1>
          <p>Manage delivery partner cash collections</p>
        </div>

        <div className="cash-header-actions">

          <button
            type="button"
            className="cash-export-btn pdf"
            disabled={busy || !summary}
            onClick={exportPDF}
          >
            <FileText size={18} />
            {exporting === 'pdf'
              ? 'Generating PDF...'
              : 'Download PDF'}
          </button>

          <button
            type="button"
            className="cash-export-btn excel"
            disabled={busy || !summary}
            onClick={exportExcel}
          >
            <FileSpreadsheet size={18} />
            {exporting === 'excel'
              ? 'Generating Excel...'
              : 'Download Excel'}
          </button>

          <button
            type="button"
            className="outline-btn"
            disabled={busy}
            onClick={() => R((value) => value + 1)}
          >
            <RefreshCw size={17} />
            Refresh
          </button>

        </div>
      </div>

      {error && (
        <div role="alert" className="error-box">
          {error}
        </div>
      )}

      {message && (
        <div className="success-box">
          {message}
        </div>
      )}

      {/* SUMMARY CARDS */}

      <div className="stats-grid">
        {[
          {
            key: 'today_collected',
            label: "Today's collection (filtered)",
            Icon: Wallet,
            color: 'green',
          },
          {
            key: 'total_collected',
            label: 'Total collected (filtered)',
            Icon: IndianRupee,
            color: 'green',
          },
          {
            key: 'pending_settlement',
            label: 'Pending settlement',
            Icon: Clock,
            color: 'orange',
          },
          {
            key: 'settled_amount',
            label: 'Settled amount',
            Icon: CheckCircle,
            color: 'green',
          },
        ].map(({ key, label, Icon, color }) => (
          <div
            className={`stat-card cash-stat-card ${color}`}
            key={key}
          >
            <div className={`cash-stat-icon ${color}`}>
              <Icon size={23} />
            </div>

            <span>{label}</span>

            <strong>
              {summary && !loading
                ? money(summary[key])
                : '—'}
            </strong>
          </div>
        ))}
      </div>

      {/* FILTERS */}

      <section className="panel">

        <form
          className="cash-filters"
          onSubmit={(event) => {
            event.preventDefault();

            P(1);
            F({ ...draft });
            Q([]);
          }}
        >

          <label>
            Search

            <input
              placeholder="Order or partner"
              maxLength={100}
              disabled={busy}
              value={draft.search}
              onChange={(event) =>
                D({
                  ...draft,
                  search: event.target.value,
                })
              }
            />
          </label>

          <label>
            Delivery partner

            <select
              disabled={busy}
              value={draft.delivery_partner_id}
              onChange={(event) =>
                D({
                  ...draft,
                  delivery_partner_id: event.target.value,
                })
              }
            >
              <option value="">All partners</option>

              {partners.map((partner) => (
                <option
                  key={partner.id}
                  value={partner.id}
                >
                  {partner.name} ({partner.phone})
                </option>
              ))}
            </select>
          </label>

          {[
            ['from_date', 'From date'],
            ['to_date', 'To date'],
          ].map(([key, label]) => (
            <label key={key}>
              {label}

              <input
                type="date"
                disabled={busy}
                required={
                  key === 'from_date' && !!draft.to_date
                }
                min={
                  key === 'to_date'
                    ? draft.from_date || undefined
                    : undefined
                }
                max={
                  key === 'from_date'
                    ? draft.to_date || undefined
                    : undefined
                }
                value={draft[key]}
                onChange={(event) =>
                  D({
                    ...draft,
                    [key]: event.target.value,
                  })
                }
              />
            </label>
          ))}

          <label>
            Status

            <select
              disabled={busy}
              value={draft.settlement_status}
              onChange={(event) =>
                D({
                  ...draft,
                  settlement_status: event.target.value,
                })
              }
            >
              <option value="all">All payments</option>
              <option value="pending">Pending</option>
              <option value="settled">Settled</option>
            </select>
          </label>

          <button
            type="submit"
            className="primary-btn"
            disabled={busy}
          >
            Apply filters
          </button>

          <button
            type="button"
            className="outline-btn"
            disabled={busy}
            onClick={() => {
              D({ ...empty });
              F({ ...empty });
              P(1);
              Q([]);
            }}
          >
            Reset
          </button>

        </form>

        <p className="cash-export-hint">
          PDF and Excel reports include all records matching
          the applied filters, across every page.
        </p>

      </section>

      {/* COLLECTION HISTORY */}

      <section className="panel">

        <div className="page-heading">
          <div>
            <h2>Collection history</h2>
            <p>
              Select pending payments from one partner only.
            </p>
          </div>

          <button
            className="primary-btn"
            disabled={!picked.length || busy}
            onClick={() => open(picked)}
          >
            Settle selected ({picked.length})
          </button>
        </div>

        {loading ? (
          <p className="cash-empty">Loading collections...</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    'Select',
                    'Order',
                    'Partner',
                    'Amount',
                    'Collected at',
                    'Settlement',
                    'Settled at',
                    'Admin ID',
                    'Remarks',
                    'Action',
                  ].map((heading) => (
                    <th key={heading}>{heading}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>

                    <td>
                      <input
                        aria-label={`Select payment ${row.id}`}
                        type="checkbox"
                        checked={selected.includes(row.id)}
                        disabled={!eligible(row) || busy}
                        onChange={(event) =>
                          Q((value) =>
                            event.target.checked
                              ? [...value, row.id]
                              : value.filter(
                                  (id) => id !== row.id
                                )
                          )
                        }
                      />
                    </td>

                    <td>
                      <Link
                        className="cash-order-link"
                        to={`/orders/${row.order_id}`}
                      >
                        {row.order?.order_number ??
                          `#${row.order_id}`}
                      </Link>
                    </td>

                    <td>
                      {row.delivery_partner?.name ??
                        row.delivery_partner_id}
                    </td>

                    <td className="cash-amount">
                      {money(row.amount)}
                    </td>

                    <td>
                      {formatDate(row.collected_at)}
                    </td>

                    <td>
                      <span
                        className={`cash-status ${row.settlement_status}`}
                      >
                        {row.settlement_status}
                      </span>
                    </td>

                    <td>
                      {formatDate(row.settled_at)}
                    </td>

                    <td>
                      {row.settled_by ?? '—'}
                    </td>

                    <td className="cash-remarks">
                      {row.settlement_notes ?? '—'}
                    </td>

                    <td>
                      {row.settlement_status === 'pending' ? (
                        <button
                          className="outline-btn"
                          disabled={busy}
                          onClick={() => open([row])}
                        >
                          Settle
                        </button>
                      ) : (
                        <span className="cash-completed">
                          <CheckCircle size={15} />
                          Completed
                        </span>
                      )}
                    </td>

                  </tr>
                ))}

                {!rows.length && (
                  <tr>
                    <td colSpan={10} className="cash-empty">
                      No collections found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION */}

        <div className="cash-pagination">
          <button
            className="outline-btn"
            disabled={page <= 1 || busy}
            onClick={() => P((value) => value - 1)}
          >
            Previous
          </button>

          <span>
            Page {page} of {last}
          </span>

          <button
            className="outline-btn"
            disabled={page >= last || busy}
            onClick={() => P((value) => value + 1)}
          >
            Next
          </button>
        </div>

      </section>

      {/* PARTNER BALANCES */}

      <section className="panel">

        <h2>Partner balances (all time)</h2>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Partner</th>
                <th>Collected</th>
                <th>Pending</th>
                <th>Settled</th>
              </tr>
            </thead>

            <tbody>
              {partners.map((partner) => (
                <tr key={partner.id}>
                  <td>{partner.name}</td>
                  <td>{money(partner.total_collected)}</td>

                  <td className="cash-pending-amount">
                    {money(partner.pending_settlement)}
                  </td>

                  <td className="cash-settled-amount">
                    {money(partner.settled_amount)}
                  </td>
                </tr>
              ))}

              {!partners.length && (
                <tr>
                  <td colSpan={4} className="cash-empty">
                    No delivery partners found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

      </section>

      {/* SETTLEMENT CONFIRMATION DIALOG */}

      {modal && (
        <div className="cash-overlay">

          <section
            role="dialog"
            aria-modal="true"
            aria-label="Confirm cash settlement"
            className="cash-dialog"
          >

            <h2>Confirm cash settlement</h2>

            <p>
              {modal[0].delivery_partner?.name ??
                `Partner #${modal[0].delivery_partner_id}`}
              {' · '}
              {modal.length} payment(s)
            </p>

            <div className="cash-dialog-amount">
              <span>Total settlement amount</span>

              <strong>
                {money(
                  modal.reduce(
                    (sum, row) =>
                      sum +
                      Math.round(Number(row.amount) * 100),
                    0
                  ) / 100
                )}
              </strong>
            </div>

            {error && (
              <div className="error-box">
                {error}
              </div>
            )}

            <label className="cash-confirm-checkbox">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={saving}
                onChange={(event) =>
                  C(event.target.checked)
                }
              />

              <span>
                I confirm the full cash amount has been received.
              </span>
            </label>

            <label>
              Settlement remarks

              <textarea
                placeholder="Enter settlement remarks..."
                maxLength={1000}
                value={notes}
                disabled={saving}
                onChange={(event) =>
                  N(event.target.value)
                }
              />
            </label>

            <div className="cash-pagination">
              <button
                className="outline-btn"
                disabled={saving}
                onClick={() => V(null)}
              >
                Cancel
              </button>

              <button
                className="primary-btn"
                disabled={!confirmed || saving}
                onClick={settle}
              >
                {saving
                  ? 'Settling...'
                  : 'Confirm settlement'}
              </button>
            </div>

          </section>
        </div>
      )}

    </main>
  );
}
