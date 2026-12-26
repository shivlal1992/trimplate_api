import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Leaf, LogOut, LayoutDashboard, Users, UtensilsCrossed, Tags,
  CalendarCheck, CalendarRange, Truck, CalendarClock, Sparkles,
  Wallet, IndianRupee, BarChart3, Receipt, Bell, Headphones, MapPin,
  Smartphone, ChevronDown, ChevronRight, Menu, X, ShieldCheck,
} from 'lucide-react';
import { adminLogout } from '../api/api';
import { adminNavigation, activeAdminPage } from './adminNavigation';
import './AdminWorkspace.css';

const icons = {
  LayoutDashboard, Users, UtensilsCrossed, Tags, CalendarCheck,
  CalendarRange, Truck, CalendarClock, Sparkles, Wallet, IndianRupee,
  BarChart3, Receipt, Bell, Headphones, MapPin, Smartphone,
};

export default function AdminLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const page = activeAdminPage(pathname);
  const [expanded, setExpanded] = useState(page.group.id);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuButton = useRef(null);

  // Deep links and browser Back/Forward automatically reveal their module.
  useEffect(() => {
    setExpanded(activeAdminPage(pathname).group.id);
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await adminLogout();
    } catch {
      // The local session must be cleared even if the server is unavailable.
    } finally {
      sessionStorage.removeItem('admin_token');
      navigate('/login', { replace: true });
    }
  }

  return (
    <div className="tp-admin-shell">
      <header className="tp-admin-header">
        <div className="tp-header-start">
          <button
            ref={menuButton}
            type="button"
            className="tp-mobile-menu"
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen}
            aria-controls="tp-admin-sidebar"
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <div className="tp-breadcrumb" aria-label="Current page">
            <span className="tp-breadcrumb-group">{page.group.label}</span>
            <ChevronRight size={14} aria-hidden="true" />
            <strong>{page.label}</strong>
          </div>
        </div>
        <div className="tp-admin-account">
          <span className="tp-account-icon"><ShieldCheck size={19} /></span>
          <span>Administrator</span>
        </div>
      </header>

      {mobileOpen && (
        <button type="button" className="tp-mobile-backdrop" aria-label="Close navigation"
          onClick={() => { setMobileOpen(false); menuButton.current?.focus(); }} />
      )}
      <aside id="tp-admin-sidebar" className={`tp-admin-sidebar${mobileOpen ? ' is-mobile-open' : ''}`}>
        <Link to="/" className="tp-admin-brand" onClick={() => setMobileOpen(false)}>
          <span className="tp-brand-mark"><Leaf size={25} strokeWidth={2.4} /></span>
          <span className="tp-brand-name">
            <strong>TrimPlate</strong>
            <small>Admin panel</small>
          </span>
        </Link>

        <nav className="tp-admin-navigation" aria-label="Admin modules">
          {adminNavigation.map((group) => {
            const GroupIcon = icons[group.icon];
            const open = expanded === group.id;
            const current = page.group.id === group.id;
            return (
              <section className="tp-module-section" key={group.id}>
                <button
                  type="button"
                  className={`tp-module-toggle${current ? ' is-current' : ''}`}
                  aria-expanded={open}
                  aria-controls={`tp-module-${group.id}`}
                  onClick={() => setExpanded(value => value === group.id ? null : group.id)}
                >
                  <span className="tp-module-icon"><GroupIcon size={18} aria-hidden="true" /></span>
                  <span>{group.label}</span>
                  <ChevronDown className={open ? 'is-expanded' : ''} size={16} aria-hidden="true" />
                </button>
                <ul id={`tp-module-${group.id}`} className="tp-module-links" aria-label={group.label} hidden={!open}>
                  {group.items.map(item => {
                    const Icon = icons[item.icon];
                    const active = page.item?.to === item.to;
                    return (
                      <li key={item.to}>
                        <Link
                          to={item.to}
                          className={`tp-module-link${active ? ' is-active' : ''}`}
                          aria-current={active ? (pathname === item.to ? 'page' : 'location') : undefined}
                          onClick={() => setMobileOpen(false)}
                        >
                          <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </nav>
        <div className="tp-sidebar-footer">
          <button className="tp-signout" type="button" disabled={loggingOut} onClick={handleLogout}>
            <LogOut size={18} aria-hidden="true" />
            <span>{loggingOut ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </div>
      </aside>

      <div className="tp-admin-main">
        <Outlet />
      </div>
    </div>
  );
}
