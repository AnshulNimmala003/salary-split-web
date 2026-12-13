import { mdiChartDonut, mdiCogOutline, mdiHomeOutline, mdiWallet, mdiWeatherNight, mdiWhiteBalanceSunny } from '@mdi/js';
import { NavLink } from 'react-router';

import { useTheme } from '../theme';
import { Icon } from './Icon';

const TABS = [
  { to: '/', label: 'Home', icon: mdiHomeOutline, end: true },
  { to: '/plan', label: 'Plan', icon: mdiChartDonut, end: false },
  { to: '/settings', label: 'Settings', icon: mdiCogOutline, end: false },
];

/** The app name, the three pages (a bottom bar on phones) and the light/dark switch. */
export function AppHeader() {
  const { theme, toggle } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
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
        <button
          type="button"
          className="theme-toggle"
          onClick={toggle}
          aria-label={`Switch to ${next} mode`}
          title={`Switch to ${next} mode`}>
          <Icon path={theme === 'dark' ? mdiWhiteBalanceSunny : mdiWeatherNight} />
        </button>
      </div>
    </header>
  );
}
