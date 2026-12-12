import { Link, Route, Routes } from 'react-router';

import { AppHeader } from './components/AppHeader';
import { EmptyState, ErrorMessage } from './components/Feedback';
import { ExpenseFormPage } from './pages/ExpenseFormPage';
import { HomePage } from './pages/HomePage';
import { LoanFormPage } from './pages/LoanFormPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PlanPage } from './pages/PlanPage';
import { SettingsPage } from './pages/SettingsPage';
import { useSettings } from './settings';

/** Three pages (Home, Plan, Settings) plus the expense and EMI forms. Until a salary is entered, onboarding. */
export function App() {
  const { settings, error, reload } = useSettings();

  if (error) {
    return (
      <main className="page narrow">
        <ErrorMessage message={error} onRetry={reload} />
      </main>
    );
  }
  if (!settings) return null;
  if (settings.salary === null) return <OnboardingPage />;

  return (
    <>
      <AppHeader />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/plan" element={<PlanPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/expenses/new" element={<ExpenseFormPage />} />
        <Route path="/expenses/:id/edit" element={<ExpenseFormPage />} />
        <Route path="/emis/new" element={<LoanFormPage />} />
        <Route path="/emis/:id/edit" element={<LoanFormPage />} />
        <Route
          path="*"
          element={
            <main className="page">
              <EmptyState title="Page not found">
                <Link to="/" className="tint">
                  Go to Home
                </Link>
              </EmptyState>
            </main>
          }
        />
      </Routes>
    </>
  );
}
