
import { useEffect, useState } from 'react';

import {
  RefreshCw,
  IndianRupee,
  Wallet,
  Clock,
  CheckCircle,
  Gift,
  Settings,
  Truck,
  Users,
  Eye,
  Pencil,
  X,
  Save,
  FileText,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';

import {
  getDeliveryPartners,
  getAdminDeliveryEarnings,
  getAdminDeliveryEarningsSummary,
  getAdminEarningSettings,
  updateAdminEarningSetting,
  getAdminDeliveryEarning,
  updateAdminEarningIncentive,
  payAdminDeliveryEarning,
  bulkPayAdminDeliveryEarnings,
} from '../api/api';

import './DeliveryEarnings.css';

// ==========================================
// HELPERS
// ==========================================

const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(value ?? 0));

const isTrue = (value) =>
  value === true || value === 1 || value === '1';

const dateValue = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

const formatDate = (value) => {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-IN');
};

const errorText = (error) =>
  Object.values(error.response?.data?.errors ?? {})
    .flat()
    .join(' ') ||
  error.response?.data?.message ||
  error.message ||
  'Something went wrong.';

const deliveryLabel = (type) =>
  type === 'subscription'
    ? 'Subscription Delivery'
    : 'Regular Order';

const partnerName = (row) =>
  row.delivery_partner?.name ||
  `Partner #${row.delivery_partner_id}`;

const totalAmount = (rows) =>
  rows.reduce(
    (sum, row) =>
      sum + Math.round(Number(row.total_amount ?? 0) * 100),
    0
  ) / 100;

const emptyFilters = {
  delivery_partner_id: '',
  delivery_type: 'all',
  payment_status: 'all',
  from_date: '',
  to_date: '',
};

const getParams = (filters) =>
  Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== ''
    )
  );

const validAmount = (value) =>
  /^\d+(\.\d{1,2})?$/.test(String(value)) &&
  Number(value) >= 0 &&
  Number(value) <= 100000;

function downloadFile(buffer, filename, type) {
  const blob = new Blob([buffer], { type });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function DeliveryEarnings() {
  const [rows, setRows] = useState([]);
  const [partners, setPartners] = useState([]);
  const [settings, setSettings] = useState([]);
  const [summary, setSummary] = useState(null);

  const [draft, setDraft] = useState({
    ...emptyFilters,
  });

  const [filters, setFilters] = useState({
    ...emptyFilters,
  });

  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [revision, setRevision] = useState(0);

  const [partnerSearch, setPartnerSearch] = useState('');
  const [selected, setSelected] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState('');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [modal, setModal] = useState(null);
  const [modalError, setModalError] = useState('');

  const [amount, setAmount] = useState('');
  const [activeRate, setActiveRate] = useState(true);
  const [reference, setReference] = useState('');
  const [method, setMethod] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const busy = loading || saving || Boolean(exporting);

  // ==========================================
  // LOAD DATA
  // ==========================================

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError('');
    setSelected([]);

    const params = getParams(filters);

    Promise.all([
      getAdminDeliveryEarnings({
        ...params,
        page,
        per_page: 20,
      }),
      getAdminDeliveryEarningsSummary(params),
      getAdminEarningSettings(),
      getDeliveryPartners(),
    ])
      .then(([earnings, totals, rates, partnerResponse]) => {
        if (!active) return;

        const result = earnings.data.data;

        if (!Array.isArray(result?.data)) {
          throw new Error('Invalid earnings API response.');
        }

        const maximumPage = Math.max(
          1,
          Number(result.last_page ?? 1)
        );

        if (page > maximumPage) {
          setPage(maximumPage);
          return;
        }

        setRows(result.data);
        setLastPage(maximumPage);
        setTotalRecords(Number(result.total ?? 0));

        setSummary(totals.data.data);
        setSettings(rates.data.data ?? []);
        setPartners(partnerResponse.data.data ?? []);
      })
      .catch((err) => {
        if (!active) return;

        setError(errorText(err));
        setRows([]);
        setSummary(null);
        setTotalRecords(0);
        setLastPage(1);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters, page, revision]);

  // ==========================================
  // REFRESH
  // ==========================================

  function refresh() {
    setSelected([]);
    setRevision((value) => value + 1);
  }

  // ==========================================
  // FILTER MANAGEMENT
  // ==========================================

  function updateDraft(field, value) {
    setDraft((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function applyFilters(event) {
    event.preventDefault();

    if (
      draft.from_date &&
      draft.to_date &&
      draft.from_date > draft.to_date
    ) {
      setError('To date must be on or after from date.');
      return;
    }

    if (draft.to_date && !draft.from_date) {
      setError('Please select a from date.');
      return;
    }

    setError('');
    setSuccess('');
    setSelected([]);
    setPage(1);
    setFilters({ ...draft });
  }

  function clearFilters() {
    setDraft({ ...emptyFilters });
    setFilters({ ...emptyFilters });
    setPartnerSearch('');
    setSelected([]);
    setPage(1);
    setError('');
    setSuccess('');
  }

  function selectPeriod(period) {
    const today = new Date();
    const start = new Date(today);

    if (period === 'week') {
      const day = start.getDay();
      start.setDate(
        start.getDate() - ((day + 6) % 7)
      );
    }

    if (period === 'month') {
      start.setDate(1);
    }

    const next = {
      ...draft,
      from_date:
        period === 'all' ? '' : dateValue(start),
      to_date:
        period === 'all' ? '' : dateValue(today),
    };

    setDraft(next);
    setFilters(next);
    setSelected([]);
    setPage(1);
    setSuccess('');
  }

  const visiblePartners = partners.filter((partner) => {
    const text = [
      partner.name,
      partner.phone,
      partner.email,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return (
      String(partner.id) === draft.delivery_partner_id ||
      text.includes(partnerSearch.trim().toLowerCase())
    );
  });

  // ==========================================
  // BULK SELECTION
  // ==========================================

  const picked = rows.filter((row) =>
    selected.includes(row.id)
  );

  const eligible = (row) =>
    row.payment_status === 'pending' &&
    (
      picked.length === 0 ||
      String(picked[0].delivery_partner_id) ===
        String(row.delivery_partner_id)
    );

  function toggleRow(row) {
    if (busy || !eligible(row)) return;

    setSelected((previous) =>
      previous.includes(row.id)
        ? previous.filter((id) => id !== row.id)
        : [...previous, row.id]
    );
  }

  function selectPartnerRows() {
    if (busy) return;

    const first =
      picked[0] ||
      rows.find((row) => row.payment_status === 'pending');

    if (!first) return;

    setSelected(
      rows
        .filter(
          (row) =>
            row.payment_status === 'pending' &&
            String(row.delivery_partner_id) ===
              String(first.delivery_partner_id)
        )
        .map((row) => row.id)
    );
  }

  // ==========================================
  // MODALS
  // ==========================================

  function resetModalFields() {
    setModalError('');
    setError('');
    setSuccess('');
    setReference('');
    setMethod('');
    setConfirmed(false);
    setAmount('');
  }

  function closeModal() {
    if (saving) return;

    setModal(null);
    setModalError('');
  }

  function openRate(setting) {
    resetModalFields();

    setAmount(String(setting.amount ?? '0.00'));
    setActiveRate(isTrue(setting.is_active));

    setModal({
      type: 'rate',
      item: setting,
    });
  }

  function openIncentive(row) {
    resetModalFields();

    setAmount(String(row.incentive_amount ?? '0.00'));

    setModal({
      type: 'incentive',
      item: row,
    });
  }

  function openPayment(items) {
    if (!items.length) return;

    if (
      items.some(
        (row) =>
          row.payment_status !== 'pending' ||
          String(row.delivery_partner_id) !==
            String(items[0].delivery_partner_id)
      )
    ) {
      setError(
        'Select pending earnings for one delivery partner.'
      );
      return;
    }

    resetModalFields();

    setModal({
      type: 'payment',
      items,
    });
  }

  async function openDetails(row) {
    if (busy) return;

    resetModalFields();

    setModal({
      type: 'details',
      item: row,
    });

    setSaving(true);

    try {
      const response = await getAdminDeliveryEarning(row.id);

      setModal({
        type: 'details',
        item: response.data.data,
      });
    } catch (err) {
      setModalError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // SAVE EARNING SETTINGS / INCENTIVE / PAYOUT
  // ==========================================

  async function saveModal(event) {
    event.preventDefault();

    if (!modal || saving) return;

    setModalError('');

    if (
      ['rate', 'incentive'].includes(modal.type) &&
      !validAmount(amount)
    ) {
      setModalError(
        'Enter an amount between 0 and 100000, with up to two decimal places.'
      );
      return;
    }

    if (
      modal.type === 'payment' &&
      (!confirmed || !reference.trim() || !method)
    ) {
      setModalError(
        'Select a payment method, enter the reference and confirm the payment.'
      );
      return;
    }

    setSaving(true);

    try {
      let response;

      if (modal.type === 'rate') {
        response = await updateAdminEarningSetting(
          modal.item.id,
          {
            amount: Number(amount).toFixed(2),
            is_active: activeRate,
          }
        );
      }

      if (modal.type === 'incentive') {
        response = await updateAdminEarningIncentive(
          modal.item.id,
          {
            incentive_amount: Number(amount).toFixed(2),
          }
        );
      }

      if (modal.type === 'payment') {
        const body = {
          payment_reference: reference.trim(),
          payment_method: method,
        };

        response =
          modal.items.length === 1
            ? await payAdminDeliveryEarning(
                modal.items[0].id,
                body
              )
            : await bulkPayAdminDeliveryEarnings({
                ...body,
                earning_ids: modal.items.map(
                  (row) => row.id
                ),
              });
      }

      setSuccess(
        response?.data?.message ||
        'Updated successfully.'
      );

      setModal(null);
      setSelected([]);
      refresh();
    } catch (err) {
      setModalError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // FETCH ALL FILTERED RECORDS FOR REPORT
  // ==========================================

  async function fetchReportRows() {
    const params = getParams(filters);

    const first = await getAdminDeliveryEarnings({
      ...params,
      page: 1,
      per_page: 100,
    });

    const result = first.data.data;

    if (!Array.isArray(result?.data)) {
      throw new Error('Invalid earnings report response.');
    }

    const records = [...result.data];
    const pages = Number(result.last_page ?? 1);

    for (let index = 2; index <= pages; index++) {
      const response = await getAdminDeliveryEarnings({
        ...params,
        page: index,
        per_page: 100,
      });

      if (!Array.isArray(response.data.data?.data)) {
        throw new Error('Unable to load report records.');
      }

      records.push(...response.data.data.data);
    }

    const unique = [
      ...new Map(
        records.map((row) => [row.id, row])
      ).values(),
    ];

    if (!unique.length) {
      throw new Error('No earnings available for export.');
    }

    if (
      result.total != null &&
      unique.length !== Number(result.total)
    ) {
      throw new Error(
        'Records changed during export. Please try again.'
      );
    }

    return unique;
  }

  function calculateReportTotals(records) {
    return {
      total: totalAmount(records),
      pending: totalAmount(
        records.filter(
          (row) => row.payment_status === 'pending'
        )
      ),
      paid: totalAmount(
        records.filter(
          (row) => row.payment_status === 'paid'
        )
      ),
      incentives:
        records.reduce(
          (sum, row) =>
            sum +
            Math.round(
              Number(row.incentive_amount ?? 0) * 100
            ),
          0
        ) / 100,
    };
  }

  function reportInfo() {
    const partner = partners.find(
      (item) =>
        String(item.id) ===
        String(filters.delivery_partner_id)
    );

    return [
      [
        'Delivery Partner',
        filters.delivery_partner_id
          ? partner?.name ||
            `Partner #${filters.delivery_partner_id}`
          : 'All Partners',
      ],
      ['From Date', filters.from_date || 'All Dates'],
      ['To Date', filters.to_date || 'All Dates'],
      ['Delivery Type', filters.delivery_type],
      ['Payment Status', filters.payment_status],
    ];
  }

  // ==========================================
  // PDF EXPORT
  // ==========================================

  async function exportPDF() {
    if (busy) return;

    setExporting('pdf');
    setError('');
    setSuccess('');

    try {
      const records = await fetchReportRows();
      const totals = calculateReportTotals(records);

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
      doc.setFont('helvetica', 'bold');
      doc.text('TrimPlate', 14, 12);

      doc.setFontSize(12);
      doc.text('Delivery Partner Earnings Report', 14, 22);

      doc.setTextColor(30, 45, 35);
      doc.setFontSize(10);

      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')}`,
        14,
        38
      );

      autoTable(doc, {
        startY: 43,
        body: reportInfo(),
        theme: 'plain',
        styles: { fontSize: 9 },
      });

      autoTable(doc, {
        startY: doc.lastAutoTable.finalY + 4,
        head: [[
          'Total Records',
          'Total Earnings (INR)',
          'Pending (INR)',
          'Paid (INR)',
          'Incentives (INR)',
        ]],
        body: [[
          records.length,
          totals.total.toFixed(2),
          totals.pending.toFixed(2),
          totals.paid.toFixed(2),
          totals.incentives.toFixed(2),
        ]],
        headStyles: {
          fillColor: [0, 135, 71],
        },
        theme: 'grid',
      });

      autoTable(doc, {
        startY: doc.lastAutoTable.finalY + 7,
        head: [[
          'ID',
          'Partner',
          'Delivery',
          'Base',
          'Incentive',
          'Total',
          'Earned At',
          'Status',
          'Paid At',
          'Reference',
        ]],
        body: records.map((row) => [
          row.id,
          partnerName(row),
          `${deliveryLabel(row.delivery_type)} #${row.delivery_id}`,
          Number(row.base_amount ?? 0).toFixed(2),
          Number(row.incentive_amount ?? 0).toFixed(2),
          Number(row.total_amount ?? 0).toFixed(2),
          formatDate(row.earned_at),
          row.payment_status,
          formatDate(row.paid_at),
          row.payment_reference || '-',
        ]),
        theme: 'grid',
        styles: {
          fontSize: 8,
          cellPadding: 2.5,
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: [0, 135, 71],
        },
        margin: {
          bottom: 18,
        },
      });

      const pages = doc.getNumberOfPages();

      for (let index = 1; index <= pages; index++) {
        doc.setPage(index);

        const height =
          doc.internal.pageSize.getHeight();

        doc.setFontSize(8);
        doc.setTextColor(100, 115, 105);

        doc.text(
          'TrimPlate | Delivery Earnings Report',
          14,
          height - 8
        );

        doc.text(
          `Page ${index} of ${pages}`,
          width - 14,
          height - 8,
          { align: 'right' }
        );
      }

      doc.save(
        `TrimPlate_Delivery_Earnings_${dateValue()}.pdf`
      );

      setSuccess('PDF report generated successfully.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setExporting('');
    }
  }

  // ==========================================
  // EXCEL EXPORT
  // ==========================================

  async function exportExcel() {
    if (busy) return;

    setExporting('excel');
    setError('');
    setSuccess('');

    try {
      const records = await fetchReportRows();
      const totals = calculateReportTotals(records);

      const workbook = new ExcelJS.Workbook();

      workbook.creator = 'TrimPlate Administration';
      workbook.created = new Date();

      function styleHeader(sheet) {
        const header = sheet.getRow(1);
        header.height = 30;

        header.eachCell((cell) => {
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
      }

      // SUMMARY SHEET

      const summarySheet = workbook.addWorksheet(
        'Report Summary'
      );

      summarySheet.columns = [
        { header: 'Description', width: 35 },
        { header: 'Value', width: 45 },
      ];

      summarySheet.addRow([
        'Generated At',
        new Date().toLocaleString('en-IN'),
      ]);

      summarySheet.addRows(reportInfo());

      summarySheet.addRow([]);
      summarySheet.addRow(['Total Records', records.length]);

      [
        ['Total Earnings', totals.total],
        ['Pending Earnings', totals.pending],
        ['Paid Earnings', totals.paid],
        ['Total Incentives', totals.incentives],
      ].forEach((item) => {
        const row = summarySheet.addRow(item);
        row.getCell(2).numFmt = '"₹"#,##0.00';
      });

      styleHeader(summarySheet);

      // EARNINGS HISTORY SHEET

      const sheet = workbook.addWorksheet(
        'Earnings History',
        {
          views: [{ state: 'frozen', ySplit: 1 }],
        }
      );

      sheet.columns = [
        { header: 'Earning ID', key: 'id', width: 14 },
        { header: 'Partner', key: 'partner', width: 25 },
        { header: 'Delivery Type', key: 'type', width: 24 },
        { header: 'Delivery ID', key: 'delivery', width: 15 },
        { header: 'Base Amount', key: 'base', width: 18 },
        { header: 'Incentive', key: 'incentive', width: 18 },
        { header: 'Total Amount', key: 'total', width: 18 },
        { header: 'Earned At', key: 'earned', width: 25 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'Paid At', key: 'paid', width: 25 },
        { header: 'Reference', key: 'reference', width: 30 },
        { header: 'Notes', key: 'notes', width: 40 },
      ];

      records.forEach((row) => {
        sheet.addRow({
          id: row.id,
          partner: partnerName(row),
          type: deliveryLabel(row.delivery_type),
          delivery: row.delivery_id,
          base: Number(row.base_amount ?? 0),
          incentive: Number(row.incentive_amount ?? 0),
          total: Number(row.total_amount ?? 0),
          earned: formatDate(row.earned_at),
          status: row.payment_status,
          paid: formatDate(row.paid_at),
          reference: row.payment_reference || '',
          notes: row.notes || '',
        });
      });

      ['base', 'incentive', 'total'].forEach((key) => {
        sheet.getColumn(key).numFmt = '"₹"#,##0.00';
      });

      styleHeader(sheet);

      sheet.autoFilter = {
        from: 'A1',
        to: `L${records.length + 1}`,
      };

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

      // PARTNER SUMMARY SHEET

      const partnerSheet = workbook.addWorksheet(
        'Partner Summary'
      );

      partnerSheet.columns = [
        { header: 'Partner ID', key: 'id', width: 15 },
        { header: 'Partner Name', key: 'name', width: 28 },
        { header: 'Records', key: 'count', width: 15 },
        { header: 'Total Earnings', key: 'total', width: 20 },
        { header: 'Pending', key: 'pending', width: 20 },
        { header: 'Paid', key: 'paid', width: 20 },
        { header: 'Incentives', key: 'incentives', width: 20 },
      ];

      const grouped = new Map();

      records.forEach((row) => {
        const id = row.delivery_partner_id;

        if (!grouped.has(id)) {
          grouped.set(id, []);
        }

        grouped.get(id).push(row);
      });

      grouped.forEach((items, id) => {
        const values = calculateReportTotals(items);

        partnerSheet.addRow({
          id,
          name: partnerName(items[0]),
          count: items.length,
          ...values,
        });
      });

      styleHeader(partnerSheet);

      ['total', 'pending', 'paid', 'incentives'].forEach(
        (key) => {
          partnerSheet.getColumn(key).numFmt =
            '"₹"#,##0.00';
        }
      );

      const buffer = await workbook.xlsx.writeBuffer();

      downloadFile(
        buffer,
        `TrimPlate_Delivery_Earnings_${dateValue()}.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );

      setSuccess('Excel report generated successfully.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setExporting('');
    }
  }

  // ==========================================
  // SUMMARY CARDS
  // ==========================================

  const cards = [
    {
      key: 'total_earnings',
      label: 'Total Earnings',
      Icon: IndianRupee,
      color: 'green',
      currency: true,
    },
    {
      key: 'pending_earnings',
      label: 'Pending Payout',
      Icon: Clock,
      color: 'orange',
      currency: true,
    },
    {
      key: 'paid_earnings',
      label: 'Paid Earnings',
      Icon: CheckCircle,
      color: 'teal',
      currency: true,
    },
    {
      key: 'total_incentives',
      label: 'Total Incentives',
      Icon: Gift,
      color: 'blue',
      currency: true,
    },
    {
      key: 'total_deliveries',
      label: 'Earning Records',
      Icon: Truck,
      color: 'purple',
      currency: false,
    },
    {
      key: 'total_partners',
      label: 'Earning Partners',
      Icon: Users,
      color: 'green',
      currency: false,
    },
  ];

  // ==========================================
  // PAGE UI
  // ==========================================

  return (
    <main className="content tp-earnings">

      <div className="page-heading">
        <div>
          <h1>Delivery Partner Earnings</h1>
          <p>
            Manage delivery earnings, incentives and payouts
          </p>
        </div>

        <div className="te-actions">
          <button
            type="button"
            className="te-btn te-pdf"
            disabled={busy || !summary}
            onClick={exportPDF}
          >
            <FileText size={17} />
            {exporting === 'pdf'
              ? 'Generating...'
              : 'Download PDF'}
          </button>

          <button
            type="button"
            className="te-btn te-excel"
            disabled={busy || !summary}
            onClick={exportExcel}
          >
            <FileSpreadsheet size={17} />
            {exporting === 'excel'
              ? 'Generating...'
              : 'Download Excel'}
          </button>

          <button
            type="button"
            className="te-btn"
            disabled={busy}
            onClick={refresh}
          >
            <RefreshCw
              size={17}
              className={loading ? 'te-spin' : ''}
            />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="te-alert te-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="te-alert te-success" role="status">
          {success}
        </div>
      )}

      {/* SUMMARY CARDS */}

      <div className="te-summary-grid">
        {cards.map(
          ({ key, label, Icon, color, currency }) => (
            <div className="te-stat-card" key={key}>
              <div className={`te-stat-icon ${color}`}>
                <Icon size={24} />
              </div>

              <span>{label}</span>

              <strong>
                {!summary || loading
                  ? '—'
                  : currency
                    ? money(summary[key])
                    : summary[key] ?? 0}
              </strong>
            </div>
          )
        )}
      </div>

      <p className="te-muted">
        Summary totals reflect the applied earnings filters.
      </p>

      {/* EARNING RATE SETTINGS */}

      <section className="te-panel">
        <div className="te-panel-heading">
          <div>
            <h2>
              <Settings size={21} />
              Earning Rate Settings
            </h2>
            <p>
              Configure earnings per completed delivery
            </p>
          </div>
        </div>

        <div className="te-rate-grid">
          {settings.map((setting) => (
            <div className="te-rate-card" key={setting.id}>
              <div className="te-rate-top">
                <div className="te-stat-icon green">
                  <Truck size={23} />
                </div>

                <span
                  className={`te-status ${
                    isTrue(setting.is_active)
                      ? 'paid'
                      : 'inactive'
                  }`}
                >
                  {isTrue(setting.is_active)
                    ? 'Active'
                    : 'Disabled'}
                </span>
              </div>

              <h3>
                {deliveryLabel(setting.delivery_type)}
              </h3>

              <strong>{money(setting.amount)}</strong>

              <p>Per completed delivery</p>

              <button
                type="button"
                className="te-btn"
                disabled={busy}
                onClick={() => openRate(setting)}
              >
                <Pencil size={15} />
                Edit Rate
              </button>
            </div>
          ))}

          {!loading && settings.length === 0 && (
            <p className="te-muted">
              No earning rate settings found.
            </p>
          )}
        </div>

        <p className="te-muted">
          Rate changes apply to future earning records.
          Existing earnings remain unchanged.
        </p>
      </section>

      {/* FILTERS */}

      <section className="te-panel">
        <div className="te-panel-heading">
          <div>
            <h2>Earnings Filters</h2>
            <p>Filter reports by partner, date and status</p>
          </div>
        </div>

        <div className="te-periods">
          {[
            ['all', 'All Dates'],
            ['today', 'Today'],
            ['week', 'This Week'],
            ['month', 'This Month'],
          ].map(([value, label]) => (
            <button
              type="button"
              className="te-btn"
              key={value}
              disabled={busy}
              onClick={() => selectPeriod(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={applyFilters}>
          <div className="te-filter-grid">
            <label>
              Search Delivery Partner
              <input
                type="search"
                placeholder="Name or mobile number"
                value={partnerSearch}
                disabled={busy}
                onChange={(event) =>
                  setPartnerSearch(event.target.value)
                }
              />
            </label>

            <label>
              Delivery Partner
              <select
                value={draft.delivery_partner_id}
                disabled={busy}
                onChange={(event) =>
                  updateDraft(
                    'delivery_partner_id',
                    event.target.value
                  )
                }
              >
                <option value="">All Partners</option>

                {visiblePartners.map((partner) => (
                  <option
                    key={partner.id}
                    value={String(partner.id)}
                  >
                    {partner.name} - {partner.phone}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Delivery Type
              <select
                value={draft.delivery_type}
                disabled={busy}
                onChange={(event) =>
                  updateDraft(
                    'delivery_type',
                    event.target.value
                  )
                }
              >
                <option value="all">All Deliveries</option>
                <option value="order">Regular Orders</option>
                <option value="subscription">
                  Subscription Deliveries
                </option>
              </select>
            </label>

            <label>
              Payment Status
              <select
                value={draft.payment_status}
                disabled={busy}
                onChange={(event) =>
                  updateDraft(
                    'payment_status',
                    event.target.value
                  )
                }
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </label>

            <label>
              From Date
              <input
                type="date"
                value={draft.from_date}
                disabled={busy}
                onChange={(event) =>
                  updateDraft(
                    'from_date',
                    event.target.value
                  )
                }
              />
            </label>

            <label>
              To Date
              <input
                type="date"
                min={draft.from_date || undefined}
                value={draft.to_date}
                disabled={busy}
                onChange={(event) =>
                  updateDraft(
                    'to_date',
                    event.target.value
                  )
                }
              />
            </label>
          </div>

          <div className="te-actions te-filter-actions">
            <button
              type="button"
              className="te-btn"
              disabled={busy}
              onClick={clearFilters}
            >
              Clear Filters
            </button>

            <button
              type="submit"
              className="te-btn te-primary"
              disabled={busy}
            >
              Apply Filters
            </button>
          </div>
        </form>
      </section>

      {/* EARNINGS HISTORY */}

      <section className="te-panel">
        <div className="te-panel-heading">
          <div>
            <h2>Earnings History</h2>
            <p>{totalRecords} earning records</p>
          </div>

          <div className="te-actions">
            <button
              type="button"
              className="te-btn"
              disabled={
                busy ||
                !rows.some(
                  (row) => row.payment_status === 'pending'
                )
              }
              onClick={selectPartnerRows}
            >
              Select Partner Rows
            </button>

            <button
              type="button"
              className="te-btn te-primary"
              disabled={busy || picked.length === 0}
              onClick={() => openPayment(picked)}
            >
              <Wallet size={17} />
              Record Payout ({picked.length})
            </button>
          </div>
        </div>

        {picked.length > 0 && (
          <div className="te-selection">
            <div>
              <strong>{partnerName(picked[0])}</strong>
              <span>
                {picked.length} selected ·{' '}
                {money(totalAmount(picked))}
              </span>
            </div>

            <button
              type="button"
              className="te-btn"
              disabled={busy}
              onClick={() => setSelected([])}
            >
              Clear Selection
            </button>
          </div>
        )}

        <p className="te-muted">
          Bulk payouts are limited to pending earnings
          belonging to one partner on the current page.
        </p>

        {loading ? (
          <div className="te-empty">
            <RefreshCw size={32} className="te-spin" />
            <p>Loading earnings...</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="te-empty">
            <Wallet size={42} />
            <h3>No earnings found</h3>
            <p>Try changing the applied filters.</p>
          </div>
        ) : (
          <div className="te-table-scroll">
            <table className="te-table">
              <thead>
                <tr>
                  <th>Select</th>
                  <th>Earning ID</th>
                  <th>Delivery Partner</th>
                  <th>Delivery</th>
                  <th>Base Amount</th>
                  <th>Incentive</th>
                  <th>Total</th>
                  <th>Earned At</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select earning ${row.id}`}
                        checked={selected.includes(row.id)}
                        disabled={busy || !eligible(row)}
                        onChange={() => toggleRow(row)}
                      />
                    </td>

                    <td>#{row.id}</td>

                    <td>
                      <div className="te-partner">
                        <div className="te-avatar">
                          {partnerName(row)
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div>
                          <strong>{partnerName(row)}</strong>
                          <small>
                            {row.delivery_partner?.phone || ''}
                          </small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <strong>
                        {deliveryLabel(row.delivery_type)}
                      </strong>

                      <small className="te-block">
                        #{row.delivery_id}
                      </small>
                    </td>

                    <td>{money(row.base_amount)}</td>
                    <td>{money(row.incentive_amount)}</td>

                    <td className="te-money">
                      {money(row.total_amount)}
                    </td>

                    <td>{formatDate(row.earned_at)}</td>

                    <td>
                      <span
                        className={`te-status ${
                          row.payment_status === 'paid'
                            ? 'paid'
                            : 'pending'
                        }`}
                      >
                        {row.payment_status === 'paid'
                          ? 'Paid'
                          : 'Pending'}
                      </span>
                    </td>

                    <td>
                      <div className="te-row-actions">
                        <button
                          type="button"
                          className="te-btn te-icon-btn"
                          title="View earning"
                          aria-label={`View earning ${row.id}`}
                          disabled={busy}
                          onClick={() => openDetails(row)}
                        >
                          <Eye size={16} />
                        </button>

                        {row.payment_status === 'pending' && (
                          <>
                            <button
                              type="button"
                              className="te-btn"
                              disabled={busy}
                              onClick={() => openIncentive(row)}
                            >
                              <Gift size={15} />
                              Incentive
                            </button>

                            <button
                              type="button"
                              className="te-btn te-primary"
                              disabled={busy}
                              onClick={() => openPayment([row])}
                            >
                              Record Pay
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="te-pagination">
          <button
            type="button"
            className="te-btn"
            disabled={busy || page <= 1}
            onClick={() =>
              setPage((value) => Math.max(1, value - 1))
            }
          >
            <ChevronLeft size={17} />
            Previous
          </button>

          <span>Page {page} of {lastPage}</span>

          <button
            type="button"
            className="te-btn"
            disabled={busy || page >= lastPage}
            onClick={() =>
              setPage((value) => value + 1)
            }
          >
            Next
            <ChevronRight size={17} />
          </button>
        </div>
      </section>

      {/* MODAL */}

      {modal && (
        <div className="te-modal-overlay">
          <section
            className="te-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="te-modal-title"
          >
            <div className="te-modal-heading">
              <h2 id="te-modal-title">
                {modal.type === 'rate' && 'Edit Earning Rate'}
                {modal.type === 'incentive' && 'Update Incentive'}
                {modal.type === 'payment' && 'Record Payout'}
                {modal.type === 'details' && 'Earning Details'}
              </h2>

              <button
                type="button"
                className="te-btn te-icon-btn"
                aria-label="Close dialog"
                disabled={saving}
                onClick={closeModal}
              >
                <X size={20} />
              </button>
            </div>

            {modalError && (
              <div className="te-alert te-error" role="alert">
                {modalError}
              </div>
            )}

            <form onSubmit={saveModal}>
              {/* RATE SETTINGS */}

              {modal.type === 'rate' && (
                <div className="te-modal-body">
                  <h3>
                    {deliveryLabel(modal.item.delivery_type)}
                  </h3>

                  <label>
                    Earning Amount (₹)
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      step="0.01"
                      required
                      value={amount}
                      disabled={saving}
                      onChange={(event) =>
                        setAmount(event.target.value)
                      }
                    />
                  </label>

                  <label className="te-checkbox-label">
                    <input
                      type="checkbox"
                      checked={activeRate}
                      disabled={saving}
                      onChange={(event) =>
                        setActiveRate(event.target.checked)
                      }
                    />
                    Enable earnings for this delivery type
                  </label>

                  <p className="te-muted">
                    Disabling this setting prevents new
                    earnings for this delivery type.
                  </p>
                </div>
              )}

              {/* INCENTIVE */}

              {modal.type === 'incentive' && (
                <div className="te-modal-body">
                  <h3>{partnerName(modal.item)}</h3>

                  <p>
                    {deliveryLabel(modal.item.delivery_type)}
                    {' '}#{modal.item.delivery_id}
                  </p>

                  <div className="te-detail-row">
                    <span>Base Amount</span>
                    <strong>
                      {money(modal.item.base_amount)}
                    </strong>
                  </div>

                  <label>
                    Incentive Amount (₹)
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      step="0.01"
                      required
                      value={amount}
                      disabled={saving}
                      onChange={(event) =>
                        setAmount(event.target.value)
                      }
                    />
                  </label>

                  <div className="te-payout-total">
                    <span>Updated Total</span>
                    <strong>
                      {money(
                        Number(modal.item.base_amount ?? 0) +
                        (validAmount(amount) ? Number(amount) : 0)
                      )}
                    </strong>
                  </div>

                  <p className="te-muted">
                    This replaces the existing incentive
                    amount. It does not add to it.
                  </p>
                </div>
              )}

              {/* PAYOUT */}

              {modal.type === 'payment' && (
                <div className="te-modal-body">
                  <h3>{partnerName(modal.items[0])}</h3>

                  <div className="te-detail-row">
                    <span>Selected Earnings</span>
                    <strong>{modal.items.length}</strong>
                  </div>

                  <div className="te-payout-total">
                    <span>Total Payout</span>
                    <strong>
                      {money(totalAmount(modal.items))}
                    </strong>
                  </div>

                  <label>
                    Payment Method
                    <select required value={method} disabled={saving} onChange={(e) => setMethod(e.target.value)}>
                      <option value="">Select method</option>
                      <option value="upi">UPI</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="cash">Cash</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label>
                    Payment Reference
                    <input
                      type="text"
                      placeholder="UPI / bank / cash receipt reference"
                      maxLength={255}
                      required
                      value={reference}
                      disabled={saving}
                      onChange={(event) =>
                        setReference(event.target.value)
                      }
                    />
                  </label>

                  <div className="te-payment-warning">
                    This action records a completed payment.
                    It does not transfer money automatically.
                    Verify the amount and payment reference
                    before continuing.
                  </div>

                  <label className="te-checkbox-label">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      required
                      disabled={saving}
                      onChange={(event) =>
                        setConfirmed(event.target.checked)
                      }
                    />
                    I confirm that this amount has already
                    been paid to the delivery partner.
                  </label>
                </div>
              )}

              {/* EARNING DETAILS */}

              {modal.type === 'details' && (
                <div className="te-modal-body">
                  <div className="te-payout-total">
                    <span>Total Earning</span>
                    <strong>
                      {money(modal.item.total_amount)}
                    </strong>
                  </div>

                  {[
                    ['Earning ID', `#${modal.item.id}`],
                    ['Partner', partnerName(modal.item)],
                    [
                      'Delivery Type',
                      deliveryLabel(modal.item.delivery_type),
                    ],
                    [
                      'Delivery ID',
                      `#${modal.item.delivery_id}`,
                    ],
                    ['Base Amount', money(modal.item.base_amount)],
                    ['Incentive', money(modal.item.incentive_amount)],
                    ['Status', modal.item.payment_status],
                    ['Earned At', formatDate(modal.item.earned_at)],
                    ['Paid At', formatDate(modal.item.paid_at)],
                    [
                      'Payment Reference',
                      modal.item.payment_reference || '—',
                    ],
                    ['Payout ID', modal.item.payout_id ?? 'Legacy / not linked'],
                    ['Notes', modal.item.notes || '—'],
                  ].map(([label, value]) => (
                    <div className="te-detail-row" key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
              )}

              <div className="te-modal-footer">
                <button
                  type="button"
                  className="te-btn"
                  disabled={saving}
                  onClick={closeModal}
                >
                  {modal.type === 'details' ? 'Close' : 'Cancel'}
                </button>

                {modal.type !== 'details' && (
                  <button
                    type="submit"
                    className="te-btn te-primary"
                    disabled={
                      saving ||
                      (
                        modal.type === 'payment' &&
                        (!confirmed || !reference.trim() || !method)
                      )
                    }
                  >
                    <Save size={17} />

                    {saving
                      ? 'Saving...'
                      : modal.type === 'payment'
                        ? 'Confirm Payout'
                        : 'Save Changes'}
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
