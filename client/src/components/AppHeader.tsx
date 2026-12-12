import { mdiChartDonut, mdiCogOutline, mdiHomeOutline, mdiWallet } from '@mdi/js';
import { NavLink } from 'react-router';

import { Icon } from './Icon';

const TABS = [
  { to: '/', label: 'Home', icon: mdiHomeOutline, end: true },
  { to: '/plan', label: 'Plan', icon: mdiChartDonut, end: false },
  { to: '/settings', label: 'Settings', icon: mdiCogOutline, end: false },
];

/** The app name and the three pages (a bottom bar on phones). Light or dark follows the device. */
export function AppHeader() {
  return (
    <header className="appbar">
      <div className="appbar-inner">
        <NavLink to="/" className="brand">
          <span className="brand-mark">
            <Icon path={mdiWallet} size={18} />
          </span>
          <span>Salary Split</span>
        </NavLink>
        <nav className="nav" aria-label="Main">
          {TABS.map((tab) => (
            <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <Icon path={tab.icon} />
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}
