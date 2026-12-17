import { Route, Routes } from 'react-router';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { CALLBACK_PATH } from './auth/oidc';
import { AppLayout } from './layout/AppLayout';
import { Callback } from './pages/Callback';
import { Home, NotFound, Space } from './pages/SimplePages';

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Home />} />
        <Route path={CALLBACK_PATH} element={<Callback />} />
        <Route
          path="/seller"
          element={
            <ProtectedRoute role="seller">
              <Space kind="seller" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer"
          element={
            <ProtectedRoute role="buyer">
              <Space kind="buyer" />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
