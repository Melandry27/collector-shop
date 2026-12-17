import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { LANGUAGES } from '../i18n';
import { navItems } from '../navigation';

export function AppLayout() {
  const { t, i18n } = useTranslation();
  const { status, name, roles, unavailable, login, logout } = useAuth();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);

  // Après une navigation interne, le focus suit le contenu (clavier et lecteurs d'écran).
  useEffect(() => {
    if (previousPath.current !== pathname) main.current?.focus();
    previousPath.current = pathname;
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#content">
        {t('nav.skip')}
      </a>
      <header className="topbar">
        <Link className="brand" to="/">
          Collector<span>.shop</span>
        </Link>
        <nav aria-label={t('nav.label')}>
          <ul>
            {navItems
              .filter((item) => !item.role || roles.includes(item.role))
              .map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end}>
                    {t(item.label)}
                  </NavLink>
                </li>
              ))}
          </ul>
        </nav>
        <div className="topbar-tools">
          <div className="lang" role="group" aria-label={t('language.label')}>
            {LANGUAGES.map((language) => (
              <button
                key={language}
                type="button"
                lang={language}
                aria-pressed={i18n.resolvedLanguage === language}
                onClick={() => void i18n.changeLanguage(language)}
              >
                {language.toUpperCase()}
              </button>
            ))}
          </div>
          {status === 'authenticated' && (
            <>
              {name && <span className="user-name">{name}</span>}
              <button type="button" className="button button-onDark" onClick={() => void logout()}>
                {t('auth.logout')}
              </button>
            </>
          )}
          {status === 'anonymous' && (
            <button type="button" className="button button-gold" onClick={() => void login()}>
              {t('auth.login')}
            </button>
          )}
        </div>
      </header>
      {unavailable && (
        <p className="banner" role="alert">
          {t('auth.unavailable')}
        </p>
      )}
      <main id="content" ref={main} tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}
