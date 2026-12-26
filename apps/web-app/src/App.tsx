import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { CALLBACK_PATH } from './auth/oidc';
import type { Role } from './auth/roles';
import { AppLayout } from './layout/AppLayout';
import { ArticleDetailPage } from './pages/ArticleDetail';
import { Callback } from './pages/Callback';
import { Catalog } from './pages/Catalog';
import { EditArticle } from './pages/EditArticle';
import { Interests } from './pages/Interests';
import { MyArticles } from './pages/MyArticles';
import { Notifications } from './pages/Notifications';
import { Publish } from './pages/Publish';
import { NotFound } from './pages/SimplePages';

const guard = (role: Role, page: ReactNode) => <ProtectedRoute role={role}>{page}</ProtectedRoute>;

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Catalog />} />
        <Route path="/articles/:id" element={<ArticleDetailPage />} />
        <Route path={CALLBACK_PATH} element={<Callback />} />
        <Route path="/seller" element={guard('seller', <MyArticles />)} />
        <Route path="/seller/new" element={guard('seller', <Publish />)} />
        <Route path="/seller/articles/:id/edit" element={guard('seller', <EditArticle />)} />
        <Route path="/buyer" element={guard('buyer', <Notifications />)} />
        <Route path="/buyer/interests" element={guard('buyer', <Interests />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
