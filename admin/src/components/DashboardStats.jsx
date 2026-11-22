import {
  ShoppingBag,
  Clock3,
  BadgeCheck,
  ChefHat,
  Truck,
  CheckCircle2,
  XCircle,
  IndianRupee,
} from 'lucide-react';

const cards = [
  { key: 'total_orders', title: 'Total Orders', Icon: ShoppingBag },
  { key: 'pending_orders', title: 'Pending Orders', Icon: Clock3 },
  { key: 'confirmed_orders', title: 'Confirmed Orders', Icon: BadgeCheck },
  { key: 'preparing_orders', title: 'Preparing Orders', Icon: ChefHat },
  { key: 'out_for_delivery_orders', title: 'Out for Delivery', Icon: Truck },
  { key: 'delivered_orders', title: 'Delivered Orders', Icon: CheckCircle2 },
  { key: 'cancelled_orders', title: 'Cancelled Orders', Icon: XCircle },
  { key: 'total_revenue', title: 'Delivered Order Value', Icon: IndianRupee },
];

export default function DashboardStats({ stats }) {
  const currency = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  });

  return (
    <div className="stats-grid">
      {cards.map(({ key, title, Icon }) => (
        <div className="stat-card" key={key}>
          <Icon size={26} />
          <span>{title}</span>
          <strong>
            {key === 'total_revenue'
              ? currency.format(Number(stats?.[key] ?? 0))
              : Number(stats?.[key] ?? 0)}
          </strong>
        </div>
      ))}
    </div>
  );
}