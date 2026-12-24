import {
  ShoppingBag, Clock3, BadgeCheck, ChefHat, Truck,
  CheckCircle2, XCircle, IndianRupee,
} from 'lucide-react';

const cards = [
  { key: 'total_orders', title: 'Total Orders', Icon: ShoppingBag, tone: 'green' },
  { key: 'pending_orders', title: 'Pending Orders', Icon: Clock3, tone: 'amber' },
  { key: 'confirmed_orders', title: 'Confirmed Orders', Icon: BadgeCheck, tone: 'blue' },
  { key: 'preparing_orders', title: 'Preparing Orders', Icon: ChefHat, tone: 'orange' },
  { key: 'out_for_delivery_orders', title: 'Out for Delivery', Icon: Truck, tone: 'purple' },
  { key: 'delivered_orders', title: 'Delivered Orders', Icon: CheckCircle2, tone: 'green' },
  { key: 'cancelled_orders', title: 'Cancelled Orders', Icon: XCircle, tone: 'rose' },
  { key: 'total_revenue', title: 'Delivered Order Value', Icon: IndianRupee, tone: 'teal' },
];

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});
const count = new Intl.NumberFormat('en-IN');

export default function DashboardStats({ stats }) {
  return (
    <section className="tp-stats-grid" aria-label="Order statistics">
      {cards.map(({ key, title, Icon, tone }) => {
        const raw = stats?.[key];
        const value = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
        const display = !Number.isFinite(value)
          ? '—'
          : key === 'total_revenue' ? currency.format(value) : count.format(value);
        return (
          <article className={`tp-stat tp-stat-${tone}`} key={key}>
            <div className="tp-stat-heading">
              <span className="tp-stat-icon"><Icon size={22} strokeWidth={2} aria-hidden="true" /></span>
              <span className="tp-stat-label">{title}</span>
            </div>
            <strong className="tp-stat-value">{display}</strong>
          </article>
        );
      })}
    </section>
  );
}
