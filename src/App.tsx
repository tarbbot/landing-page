import React from "react";
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from "react-router-dom";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { toast } from "sonner";
import { Toaster } from "./components/ui/sonner";
import { Users, Zap, Activity, LogOut } from "lucide-react";
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import LanguageSelector from './components/LanguageSelector';
import Footer from './components/Footer';
import SocialLogin from './components/SocialLogin';
import FirstPassword from './components/FirstPassword';
import Site, { SECTIONS } from './components/site/Site';
import { siteCopy } from './components/site/copy';
import { isLandingPath, isPlaygroundPath, LANG_CODES, LANG_PATH, PLAYGROUND_PATH } from './i18n/locales';

// the playground carries ccxt and the chart library: its own chunk, loaded only on that route
const Playground = React.lazy(() => import('./components/playground/Playground'));
import ZMark from './components/brand/ZMark';
import CyberBackground from './components/CyberBackground';
import "./App.css";
import "./nav.css";

// Who is signed in, to show: the name /api/login left in a cookie. It opens nothing; the dashboard checks the signed one.
const DASHBOARD_URL = process.env.REACT_APP_DASHBOARD_URL || 'https://dashboard.znit.io';
const signedInUser = () => {
  const v = document.cookie.split('; ').find((c) => c.startsWith('znit_user='));
  try {
    return v ? decodeURIComponent(v.slice('znit_user='.length)) : '';
  } catch {
    return '';
  }
};

// The 2D grid background belongs to the app pages; the landing draws its own.
const PageBackground: React.FC = () => {
  const { pathname } = useLocation();
  const zsPage = isLandingPath(pathname) || isPlaygroundPath(pathname);
  // html.zs-page (the landing's look: transparent footer for the spores, cyan logo) has one owner, the route.
  // When the landing and the playground each set it on mount and cleared it on unmount, going from the
  // playground back to the landing ran the playground's cleanup last and left the class off.
  React.useLayoutEffect(() => {
    document.documentElement.classList.toggle('zs-page', zsPage);
  }, [zsPage]);
  return zsPage ? null : <CyberBackground />;
};

// Navigation Component
const Navigation: React.FC = () => {
  const { t, language, changeLanguage, getAvailableLanguages, getCurrentLanguageInfo } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [loginDropdownOpen, setLoginDropdownOpen] = React.useState(false);
  const [loginForm, setLoginForm] = React.useState({ user: '', password: '' });
  const [isLoggingIn, setIsLoggingIn] = React.useState(false);
  const [firstLogin, setFirstLogin] = React.useState(false); // the password was right, but it is the initial one
  const [userName, setUserName] = React.useState('');
  const isAuthenticated = !!userName;
  const [userDropdownOpen, setUserDropdownOpen] = React.useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const isLandingPage = isLandingPath(location.pathname);
  const isPlayground = isPlaygroundPath(location.pathname);
  const [scrolled, setScrolled] = React.useState(false);
  const [section, setSection] = React.useState('top');
  const navCopy = siteCopy(language).nav as Record<string, string>;
  const NAV_SECTIONS: readonly string[] = SECTIONS;

  const home = LANG_PATH[language];
  const playground = PLAYGROUND_PATH[language];
  // on the landing a section link scrolls; from another page (the playground) it goes back to the landing, at that section
  const goSection = (id: string) => {
    setMobileMenuOpen(false);
    if (!isLandingPath(location.pathname)) {
      navigate(`${home}#${id}`);
      return;
    }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  };

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setLoginDropdownOpen(false);
      setUserDropdownOpen(false);
      setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // the page behind an open menu stays where it is
  React.useEffect(() => {
    document.documentElement.classList.toggle('nav-locked', mobileMenuOpen);
    return () => document.documentElement.classList.remove('nav-locked');
  }, [mobileMenuOpen]);

  // The landing page announces which section is on screen (it also handles the stacked sheets)
  React.useEffect(() => {
    if (!isLandingPage) return;
    const on = (e: Event) => setSection((e as CustomEvent<string>).detail);
    window.addEventListener('znit:section', on);
    return () => window.removeEventListener('znit:section', on);
  }, [isLandingPage]);
  const loginDropdownRef = React.useRef<HTMLDivElement>(null);
  const userDropdownRef = React.useRef<HTMLDivElement>(null);

  const currentLang = getCurrentLanguageInfo();
  const availableLanguages = getAvailableLanguages();

  React.useEffect(() => {
    const check = () => setUserName(signedInUser());
    check();
    window.addEventListener('focus', check); // signed out in the dashboard's tab, or the session ran out
    return () => window.removeEventListener('focus', check);
  }, [location.pathname]);

  // the dashboard sends whoever is not signed in to /#login
  React.useEffect(() => {
    if (location.hash !== '#login') return;
    setLoginDropdownOpen(true);
    navigate(location.pathname + location.search, { replace: true });
  }, [location, navigate]);

  // Close dropdown when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // the phone login is a sheet outside the header: a tap in it is not a tap outside (its backdrop closes it)
      const inSheet = (event.target as Element).closest?.('[data-login-sheet]');
      if (!inSheet && loginDropdownRef.current && !loginDropdownRef.current.contains(event.target as Node)) {
        setLoginDropdownOpen(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    };

    if (loginDropdownOpen || userDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [loginDropdownOpen, userDropdownOpen]);

  // "Access Dashboard" buttons elsewhere on the page ask the navbar to open login (or go on if already signed in)
  React.useEffect(() => {
    const open = () => {
      if (signedInUser()) window.location.href = DASHBOARD_URL;
      else setLoginDropdownOpen(true);
    };
    window.addEventListener('znit:login', open);
    return () => window.removeEventListener('znit:login', open);
  }, []);

  // the dashboard clears the session for both sites and comes back here
  const handleSignOut = () => {
    window.location.href = `${DASHBOARD_URL}/logout`;
  };

  const loginTitle = firstLogin ? 'login.first.title' : 'login.title';
  const firstPassword = (id: string) => (
    <FirstPassword
      id={id}
      user={loginForm.user}
      password={loginForm.password}
      onDone={() => { window.location.href = DASHBOARD_URL; }}
      onExpired={() => {
        setFirstLogin(false);
        setLoginForm({ user: loginForm.user, password: '' });
      }}
    />
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    let error = 'unavailable';
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm),
      });
      if (res.ok) {
        window.location.href = DASHBOARD_URL;
        return;
      }
      if (res.status === 403) {
        setFirstLogin(true);
        setIsLoggingIn(false);
        return;
      }
      if (res.status === 401) error = 'invalid';
      if (res.status === 423) error = 'disabled';
      if (res.status === 429) error = 'tooMany';
    } catch {
      // offline, or the function did not answer: unavailable
    }
    toast.error(t(`login.errors.${error}`), { className: 'error-toast' });
    setIsLoggingIn(false);
  };

  return (
    <>
      <a href="#main" className="skip-link">{t('ui.skip')}</a>
      <nav className={`cyber-nav sticky top-0 z-50 ${scrolled ? 'is-scrolled' : ''}`} aria-label={t('ui.mainNav')}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            <Link
              to={LANG_PATH[language as keyof typeof LANG_PATH] || '/'}
              className="nav-brand"
              aria-label="Znit.io"
              onClick={(e) => {
                if (isLandingPage) {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                }
              }}
            >
              <div className="nav-logo">
                <ZMark className="h-7 w-7" />
              </div>
              <div>
                <span className="nav-name">Znit<i>.io</i></span>
                <span className="nav-tag">{t(isLandingPage || isPlayground ? 'landing.tagline' : 'nav.subtitle')}</span>
              </div>
            </Link>

            {(isLandingPage || isPlayground) && (
              <div className="nav-links hidden lg:flex">
                {NAV_SECTIONS.map((id) => (
                  <a
                    key={id}
                    href={isLandingPage ? `#${id}` : `${home}#${id}`}
                    className={`nav-link ${isLandingPage && section === id ? 'on' : ''}`}
                    aria-current={isLandingPage && section === id ? 'location' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      goSection(id);
                    }}
                  >
                    {navCopy[id] || id}
                  </a>
                ))}
                <Link to={playground} className={`nav-link ${isPlayground ? 'on' : ''}`} aria-current={isPlayground ? 'page' : undefined}>
                  Playground
                </Link>
              </div>
            )}

            {/* Right side, tablets and up */}
            <div className="hidden md:flex items-center space-x-4 md:max-lg:ml-auto">
              <LanguageSelector />

              {isAuthenticated ? (
                // Authenticated user menu (show on all pages)
                <div className="relative" ref={userDropdownRef}>
                  <button
                    onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                    className="cyber-button flex items-center space-x-2"
                    aria-expanded={userDropdownOpen}
                    aria-haspopup="menu"
                  >
                    <Users className="h-4 w-4" />
                    <span className="hidden lg:inline">{userName.split('@')[0]}</span>
                    <svg
                      className={`h-4 w-4 transition-transform ${userDropdownOpen ? 'rotate-180' : ''}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {userDropdownOpen && (
                    <div className="nav-pop absolute right-0 mt-3 w-64 p-4 z-50">
                      <div className="mb-3 pb-3 border-b border-gray-700">
                        <p className="text-xs text-gray-400 mb-1">{t('ui.signedInAs')}</p>
                        <p className="text-sm text-white font-semibold truncate">{userName}</p>
                      </div>

                      <div className="space-y-2">
                        <a
                          href={DASHBOARD_URL}
                          className="w-full flex items-center justify-center px-4 py-2 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 rounded-lg text-purple-400 hover:text-purple-300 transition-colors"
                          onClick={() => setUserDropdownOpen(false)}
                        >
                          <Activity className="h-4 w-4 mr-2" />
                          {t('ui.dashboard')}
                        </a>

                        <button
                          onClick={handleSignOut}
                          className="w-full flex items-center justify-center px-4 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-lg text-red-400 hover:text-red-300 transition-colors"
                        >
                          <LogOut className="h-4 w-4 mr-2" />
                          {t('ui.signOut')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : isLandingPage || isPlayground ? (
                // Login button for landing page (only when NOT authenticated)
                <div className="relative" ref={loginDropdownRef}>
                  <button
                    onClick={() => setLoginDropdownOpen(!loginDropdownOpen)}
                    className="cyber-button"
                    aria-expanded={loginDropdownOpen}
                    aria-haspopup="dialog"
                  >
                    <Users className="h-4 w-4 mr-2" />
                    {t('nav.login')}
                  </button>

                  {/* Login Dropdown */}
                  {loginDropdownOpen && (
                    <div className="nav-pop login-dropdown absolute right-0 mt-3 w-80 p-6 z-50" role="dialog" aria-label={t(loginTitle)}>
                      <div className="flex items-center justify-between mb-6">
                        <h3 className="text-xl font-bold gradient-text">{t(loginTitle)}</h3>
                        <button
                          onClick={() => setLoginDropdownOpen(false)}
                          className="text-gray-400 hover:text-white transition-colors"
                          aria-label={t('ui.close')}
                        >
                          <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>

                      {firstLogin ? firstPassword('first') : (
                        <>
                          <form onSubmit={handleLogin} className="space-y-4">
                            <div>
                              <Label htmlFor="user" className="text-gray-300 text-sm mb-2 block">
                                {t('login.user')}
                              </Label>
                              <Input
                                id="user"
                                name="username"
                                autoComplete="username"
                                autoCapitalize="none"
                                autoCorrect="off"
                                spellCheck={false}
                                autoFocus
                                type="text"
                                value={loginForm.user}
                                onChange={(e) => setLoginForm({...loginForm, user: e.target.value})}
                                required
                                className="cyber-input w-full"
                              />
                            </div>

                            <div>
                              <Label htmlFor="password" className="text-gray-300 text-sm mb-2 block">
                                {t('login.password')}
                              </Label>
                              <Input
                                id="password"
                                name="password"
                                autoComplete="current-password"
                                type="password"
                                placeholder={t('login.passwordPlaceholder')}
                                value={loginForm.password}
                                onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                                required
                                className="cyber-input w-full"
                              />
                            </div>

                            <button
                              type="submit"
                              disabled={isLoggingIn}
                              className="cyber-button w-full justify-center"
                            >
                              {isLoggingIn ? (
                                <>
                                  <div className="spinner mr-2"></div>
                                  {t('login.signingIn')}
                                </>
                              ) : (
                                <>
                                  <Zap className="h-4 w-4 mr-2" />
                                  {t('login.signIn')}
                                </>
                              )}
                            </button>
                          </form>
                          <SocialLogin disabled={isLoggingIn} />
                        </>
                      )}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Right side on phones; the menu button serves tablets too, where the section links do not fit */}
            <div className="flex lg:hidden items-center space-x-2 md:ml-3">
              {/* Language Flag */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="nav-flag"
                aria-label={t('ui.language')}
              >
                {currentLang?.flag}
              </button>

              {/* Login (mobile) */}
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="cyber-button nav-icon-btn"
                  aria-label={t('ui.userMenu')}
                >
                  <Users className="h-4 w-4" />
                </button>
              ) : isLandingPage || isPlayground ? (
                <button
                  onClick={() => setLoginDropdownOpen(!loginDropdownOpen)}
                  className="cyber-button nav-icon-btn"
                  aria-label={t('nav.login')}
                >
                  <Users className="h-4 w-4" />
                </button>
              ) : null}

              {/* Hamburger Menu Button */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className={`nav-burger ${mobileMenuOpen ? 'open' : ''}`}
                aria-label={mobileMenuOpen ? t('ui.closeMenu') : t('ui.openMenu')}
                aria-expanded={mobileMenuOpen}
              >
                <i /><i /><i />
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Login Dropdown */}
      {loginDropdownOpen && (isLandingPage || isPlayground) && (
        <div data-login-sheet className="md:hidden fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setLoginDropdownOpen(false)}>
          <div 
            className="nav-pop relative w-full max-w-md p-6"
            role="dialog"
            aria-modal="true"
            aria-label={t(loginTitle)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold gradient-text">{t(loginTitle)}</h3>
              <button
                onClick={() => setLoginDropdownOpen(false)}
                className="text-gray-400 hover:text-white transition-colors"
                          aria-label={t('ui.close')}
              >
                <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {firstLogin ? firstPassword('mobile-first') : (
              <>
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <Label htmlFor="mobile-user" className="text-gray-300 text-sm mb-2 block">
                      {t('login.user')}
                    </Label>
                    <Input
                      id="mobile-user"
                      name="username"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoFocus
                      type="text"
                      value={loginForm.user}
                      onChange={(e) => setLoginForm({...loginForm, user: e.target.value})}
                      required
                      className="cyber-input w-full"
                    />
                  </div>

                  <div>
                    <Label htmlFor="mobile-password" className="text-gray-300 text-sm mb-2 block">
                      {t('login.password')}
                    </Label>
                    <Input
                      id="mobile-password"
                      name="password"
                      autoComplete="current-password"
                      type="password"
                      placeholder={t('login.passwordPlaceholder')}
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                      required
                      className="cyber-input w-full"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="cyber-button w-full justify-center"
                  >
                    {isLoggingIn ? (
                      <>
                        <div className="spinner mr-2"></div>
                        {t('login.signingIn')}
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4 mr-2" />
                        {t('login.signIn')}
                      </>
                    )}
                  </button>
                </form>
                <SocialLogin disabled={isLoggingIn} />
              </>
            )}
          </div>
        </div>
      )}

      {/* Mobile Menu Overlay - Outside of nav */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md mobile-menu-overlay" onClick={() => setMobileMenuOpen(false)}>
          <div 
            className="absolute right-0 top-0 h-full w-80 max-w-[86vw] nav-sheet mobile-menu-panel overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={t('ui.menu')}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <div className="flex justify-between items-center p-6 border-b border-purple-500/20">
              <span className="text-xl font-bold gradient-text">{t('ui.menu')}</span>
              <button
                type="button"
                autoFocus
                onClick={() => setMobileMenuOpen(false)}
                className="nav-close text-purple-400 hover:text-purple-300"
                aria-label={t('ui.closeMenu')}
              >
                <svg aria-hidden="true" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* User Info (if authenticated) */}
            {isAuthenticated && (
              <div className="p-6 border-b border-purple-500/20">
                <div className="bg-purple-500/10 rounded-lg p-4 border border-purple-500/20 mb-4">
                  <div className="text-xs text-gray-400 mb-1">{t('ui.signedInAs')}</div>
                  <div className="text-purple-400 font-semibold text-sm truncate">{userName}</div>
                </div>
                <div className="space-y-2">
                  <a
                    href={DASHBOARD_URL}
                    className="flex items-center justify-center space-x-2 py-3 px-4 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 rounded-lg text-purple-400 hover:text-purple-300 transition-colors"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Activity className="h-4 w-4" />
                    <span>{t('ui.dashboard')}</span>
                  </a>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleSignOut();
                    }}
                    className="w-full flex items-center justify-center space-x-2 py-3 px-4 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-lg text-red-400 hover:text-red-300 transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{t('ui.signOut')}</span>
                  </button>
                </div>
              </div>
            )}


            {(isLandingPage || isPlayground) && (
              <ul className="nav-sheet-links">
                {NAV_SECTIONS.map((id) => (
                  <li key={id}>
                    <a
                      href={isLandingPage ? `#${id}` : `${home}#${id}`}
                      className={`sheet-link ${isLandingPage && section === id ? 'on' : ''}`}
                      aria-current={isLandingPage && section === id ? 'location' : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        goSection(id);
                      }}
                    >
                      {navCopy[id] || id}
                    </a>
                  </li>
                ))}
                <li>
                  <Link to={playground} className={`sheet-link ${isPlayground ? 'on' : ''}`} onClick={() => setMobileMenuOpen(false)}>
                    Playground
                  </Link>
                </li>
              </ul>
            )}

            {/* Language Selector */}
            <div className="p-6 border-t border-purple-500/20">
              <div className="text-sm text-gray-400 mb-3 uppercase tracking-wider">{t('ui.language')}</div>
              <div className="space-y-2">
                {availableLanguages.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => {
                      changeLanguage(lang.code);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center space-x-3 py-3 px-4 rounded-lg transition-colors ${
                      lang.code === currentLang?.code
                        ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                        : 'text-gray-300 hover:bg-purple-500/10 hover:text-purple-400'
                    }`}
                  >
                    <span className="text-2xl">{lang.flag}</span>
                    <span className="flex-1 text-left">{lang.name}</span>
                    {lang.code === currentLang?.code && (
                      <div className="w-2 h-2 bg-purple-400 rounded-full"></div>
                    )}
                  </button>
                ))}
              </div>
            </div>

          </div>
        </div>
      )}
    </>
  );
};


// Scroll to top on route change
const ScrollToTop: React.FC = () => {
  const location = useLocation();

  // A language switch moves between the URLs of one page; that must not throw the visitor back to the top.
  const key = isLandingPath(location.pathname) ? 'landing' : isPlaygroundPath(location.pathname) ? 'playground' : location.pathname;
  React.useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [key]); // eslint-disable-line

  return null;
};

// Main App Component with Language Provider
function AppContent() {
  // back from Cognito: loading the module finishes the sign-in, then the visitor goes home
  React.useEffect(() => {
    if (window.location.pathname.replace(/\/$/, '') !== '/callback') return;
    import('./lib/auth')
      .then(({ fetchAuthSession }) => fetchAuthSession())
      .catch((error) => console.error('Cognito callback error:', error))
      .finally(() => window.location.replace('/')); // a fresh load, so the visitor's language applies
  }, []);

  return (
      <div className="App">
        <PageBackground />
        
        <>
          <ScrollToTop />
          <Navigation />
          
          <main id="main" tabIndex={-1} className="relative z-10">
            <Routes>
              {LANG_CODES.map((c) => (
                <Route key={c} path={LANG_PATH[c]} element={<Site />} />
              ))}
              {LANG_CODES.map((c) => (
              <Route
                  key={c}
                  path={PLAYGROUND_PATH[c]}
                element={
                  <React.Suspense
                    fallback={
                      <div className="zs-pg-fallback" aria-busy="true">
                        <div className="h">
                          <i className="zs-skel" />
                          <i className="zs-skel" />
                        </div>
                        <div className="bar">
                          <i className="zs-skel" />
                        </div>
                        <div className="grid">
                          <i className="zs-skel" />
                          <i className="zs-skel" />
                        </div>
                      </div>
                    }
                  >
                    <Playground />
                  </React.Suspense>
                }
              />
              ))}
            </Routes>
          </main>
          
          <Footer />
        </>
        
        <Toaster 
          theme="dark" 
          position="bottom-right"
          className="toaster"
          toastOptions={{
            style: {
              background: 'var(--normal-bg)',
              border: '1px solid var(--normal-border)',
              color: 'var(--normal-text)',
              borderRadius: '12px',
              padding: '16px',
              fontSize: '14px',
              backdropFilter: 'blur(10px)',
            },
          }}
        />
      </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AppContent />
      </LanguageProvider>
    </BrowserRouter>
  );
}

export default App;