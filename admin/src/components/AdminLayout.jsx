
import { NavLink, Outlet, useNavigate } from 'react-router-dom';

import {
  LayoutDashboard,
  Users,
  UtensilsCrossed,
  Tags,
  Truck,
  LogOut,
  Leaf,
  CalendarCheck,
  CalendarRange,
  CalendarClock,
  Sparkles,
} from 'lucide-react';

import { adminLogout } from '../api/api';

export default function AdminLayout() {
  const navigate = useNavigate();

  // =====================================
  // ADMIN LOGOUT
  // =====================================
  async function handleLogout() {
    try {
      await adminLogout();
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      sessionStorage.removeItem('admin_token');

      navigate('/login', {
        replace: true,
      });
    }
  }

  // =====================================
  // SIDEBAR NAVIGATION ITEMS
  // =====================================
  const navItems = [
    {
      to: '/',
      label: 'Orders Dashboard',
      icon: LayoutDashboard,
      end: true,
    },
    {
      to: '/customers',
      label: 'Customers',
      icon: Users,
    },
    {
      to: '/food-items',
      label: 'Food Items',
      icon: UtensilsCrossed,
    },
    {
      to: '/categories',
      label: 'Categories',
      icon: Tags,
    },
    {
      to: '/subscriptions',
      label: 'Subscription Management',
      icon: CalendarCheck,
    },
    {
      to: '/subscription-plans',
      label: 'Subscription Plans',
      icon: CalendarRange,
    },
    {
      to: '/delivery-partners',
      label: 'Delivery Management',
      icon: Truck,
    },

    {
  to: '/subscription-deliveries',
  label: 'Subscription Deliveries',
  icon: CalendarClock,
},

{ to: '/special-menus', label: 'Special Menus', icon: Sparkles },
  ];

  // =====================================
  // ADMIN PANEL LAYOUT
  // =====================================
  return (
    <div className="admin-shell">

      {/* =====================================
          SIDEBAR
      ===================================== */}
      <aside className="sidebar">

        {/* BRAND */}
        <div className="brand">
          <Leaf size={28} />
          <span>TrimPlate</span>
        </div>

        <div className="sidebar-caption">
          ADMIN PANEL
        </div>

        {/* =====================================
            SIDEBAR NAVIGATION
        ===================================== */}
        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end || false}
                className={({ isActive }) =>
                  isActive ? 'active' : ''
                }
              >
                <Icon size={20} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* =====================================
            LOGOUT BUTTON
        ===================================== */}
        <button
          type="button"
          className="logout-btn"
          onClick={handleLogout}
        >
          <LogOut size={20} />
          <span>Logout</span>
        </button>

      </aside>

      {/* =====================================
          MAIN CONTENT
      ===================================== */}
      <div className="admin-main">

        {/* TOP HEADER */}
        <header className="topbar">
          <strong>
            TrimPlate Administration
          </strong>

          <span>
            Admin Management System
          </span>
        </header>

        {/* PAGE CONTENT */}
        <Outlet />

      </div>

    </div>
  );
}
