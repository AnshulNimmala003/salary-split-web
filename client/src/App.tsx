import { Link, Route, Routes } from 'react-router';

import { AppHeader } from './components/AppHeader';
import { EmptyState } from './components/Feedback';
import { BudgetPage } from './pages/BudgetPage';
import { EmiFormPage } from './pages/EmiFormPage';
import { EmisPage } from './pages/EmisPage';
import { ExpenseFormPage } from './pages/ExpenseFormPage';
import { ExpensesPage } from './pages/ExpensesPage';

export function App() {
  return (
    <>
      <AppHeader />
      <Routes>
        <Route path="/" element={<ExpensesPage />} />
        <Route path="/expenses/new" element={<ExpenseFormPage />} />
        <Route path="/expenses/:id/edit" element={<ExpenseFormPage />} />
        <Route path="/emis" element={<EmisPage />} />
        <Route path="/emis/new" element={<EmiFormPage />} />
        <Route path="/emis/:id/edit" element={<EmiFormPage />} />
        <Route path="/budget" element={<BudgetPage />} />
        <Route
          path="*"
          element={
            <main className="page">
              <EmptyState title="Page not found">
                <Link to="/" className="tint">
                  Go to your expenses
                </Link>
              </EmptyState>
            </main>
          }
        />
      </Routes>
    </>
  );
}
