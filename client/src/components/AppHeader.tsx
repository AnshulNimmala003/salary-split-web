import { mdiWallet, mdiWeatherNight, mdiWhiteBalanceSunny } from '@mdi/js';
import { NavLink } from 'react-router';

import { useTheme } from '../hooks/useTheme';
import { Icon } from './Icon';

export function AppHeader() {
  const { isDark, toggle } = useTheme();
  return (
    <header className="appbar">
      <div className="appbar-inner">
        <NavLink to="/" className="brand">
          <span className="brand-mark">
            <Icon path={mdiWallet} size={18} />
          </span>
          <span>Expense Tracker</span>
        </NavLink>
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Expenses
          </NavLink>
          <NavLink to="/emis" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            EMIs
          </NavLink>
          <NavLink to="/budget" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Budget
          </NavLink>
        </nav>
        <button
          type="button"
          className="icon-btn"
          onClick={toggle}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Light mode' : 'Dark mode'}>
          <Icon path={isDark ? mdiWhiteBalanceSunny : mdiWeatherNight} />
        </button>
      </div>
    </header>
  );
}
