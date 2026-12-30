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
import Site, { SECTIONS } from './components/site/Site';
import { siteCopy } from './components/site/copy';
import { isLandingPath, isPlaygroundPath, LANG_CODES, LANG_PATH, PLAYGROUND_PATH } from './i18n/locales';

// the playground carries ccxt and the chart library: its own chunk, loaded only on that route
const Playground = React.lazy(() => import('./components/playground/Playground'));
// Amplify too: it loads after the page is up (see lib/auth.ts)
const loadAuth = () => import('./lib/auth');
import ZMark from './components/brand/ZMark';
import DashboardSelector from './components/DashboardSelector';
import CyberBackground from './components/CyberBackground';
import "./App.css";
import "./nav.css";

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
  const [loginForm, setLoginForm] = React.useState({ email: '', password: '' });
  const [isLoggingIn, setIsLoggingIn] = React.useState(false);
  const [isAuthenticated, setIsAuthenticated] = React.useState(false);
  const [userEmail, setUserEmail] = React.useState<string>('');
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

  // Check Cognito authentication
  React.useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem('idToken');
      if (token) {
        try {
          const payload = JSON.parse(atob(token.split('.')[1]));
          const expirationTime = payload.exp * 1000;

          if (Date.now() < expirationTime) {
            setIsAuthenticated(true);
            setUserEmail(payload.email || '');
          } else {
            setIsAuthenticated(false);
            setUserEmail('');
          }
        } catch (error) {
          setIsAuthenticated(false);
          setUserEmail('');
        }
      } else {
        setIsAuthenticated(false);
        setUserEmail('');
      }
    };

    checkAuth();
    // Check periodically
    const interval = setInterval(checkAuth, 5000);
    return () => clearInterval(interval);
  }, [location.pathname]);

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
      if (isAuthenticated) navigate('/dashboard-selector');
      else setLoginDropdownOpen(true);
    };
    window.addEventListener('znit:login', open);
    return () => window.removeEventListener('znit:login', open);
  }, [isAuthenticated, navigate]);

  const handleSignOut = async () => {
    try {
      const { signOut } = await loadAuth();
      await signOut();
      localStorage.clear();
      setIsAuthenticated(false);
      setUserEmail('');
      setUserDropdownOpen(false);
      toast.success(t('toasts.signedOut'), {
        className: 'success-toast'
      });
      window.location.href = '/';
    } catch (error) {
      console.error('Error signing out:', error);
      toast.error(t('toasts.signOutError'), {
        className: 'error-toast'
      });
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);

    try {
      const { signIn, fetchAuthSession } = await loadAuth();
      const { isSignedIn } = await signIn({
        username: loginForm.email,
        password: loginForm.password,
      });

      if (isSignedIn) {
        // Get tokens and save to localStorage
        const session = await fetchAuthSession();

        if (session.tokens) {
          localStorage.setItem('idToken', session.tokens.idToken?.toString() || '');
          localStorage.setItem('accessToken', session.tokens.accessToken?.toString() || '');
        }

        toast.success(t('login.success'), {
          className: 'success-toast'
        });

        // Close dropdown and redirect to dashboard selector
        setLoginDropdownOpen(false);
        setLoginForm({ email: '', password: '' });
        window.location.href = '/dashboard-selector';
      }
    } catch (error: any) {
      console.error('Login error:', error);

      let errorMessage = t('login.errors.loginNotFound');

      if (error.name === 'UserNotFoundException' || error.name === 'NotAuthorizedException') {
        errorMessage = t('login.errors.invalid');
      } else if (error.name === 'UserNotConfirmedException') {
        errorMessage = t('login.errors.notConfirmed');
      }

      toast.error(errorMessage, {
        className: 'error-toast'
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSocialLogin = async (provider: string) => {
    if (provider === 'google') {
      try {
        setIsLoggingIn(true);
        const { signInWithRedirect } = await loadAuth();
        await signInWithRedirect({ provider: 'Google' });
      } catch (error) {
        console.error('Google login error:', error);
        toast.error(t('login.errors.accessDenied'), {
          className: 'error-toast'
        });
        setIsLoggingIn(false);
      }
    } else {
      // Other providers not implemented yet
      setIsLoggingIn(true);
      setTimeout(() => {
        toast.error(t('login.errors.accessDenied'), {
          className: 'error-toast'
        });
        setIsLoggingIn(false);
      }, 1000);
    }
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
                    <span className="hidden lg:inline">{userEmail.split('@')[0]}</span>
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
                        <p className="text-sm text-white font-semibold truncate">{userEmail}</p>
                      </div>

                      <div className="space-y-2">
                        <Link
                          to="/dashboard-selector"
                          className="w-full flex items-center justify-center px-4 py-2 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 rounded-lg text-purple-400 hover:text-purple-300 transition-colors"
                          onClick={() => setUserDropdownOpen(false)}
                        >
                          <Activity className="h-4 w-4 mr-2" />
                          {t('ui.dashboard')}
                        </Link>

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
                    <div className="nav-pop login-dropdown absolute right-0 mt-3 w-80 p-6 z-50" role="dialog" aria-label={t('login.title')}>
                      <div className="flex items-center justify-between mb-6">
                        <h3 className="text-xl font-bold gradient-text">{t('login.title')}</h3>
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

                      <form onSubmit={handleEmailLogin} className="space-y-4">
                        <div>
                          <Label htmlFor="email" className="text-gray-300 text-sm mb-2 block">
                            {t('login.email')}
                          </Label>
                          <Input
                            id="email"
                            name="email"
                            autoComplete="email"
                            autoFocus
                            type="email"
                            placeholder={t('login.emailPlaceholder')}
                            value={loginForm.email}
                            onChange={(e) => setLoginForm({...loginForm, email: e.target.value})}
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

                      <div className="relative my-6">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-gray-700"></div>
                        </div>
                        <div className="relative flex justify-center text-sm">
                          <span className="px-2 bg-[#08061a] text-gray-400">{t('login.orContinueWith')}</span>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <button
                          onClick={() => handleSocialLogin('google')}
                          disabled={isLoggingIn}
                          className="w-full flex items-center justify-center px-4 py-3 border border-gray-600 rounded-lg text-gray-300 hover:bg-gray-800 hover:border-purple-500 transition-colors disabled:opacity-50"
                        >
                          <svg className="h-5 w-5 mr-3" viewBox="0 0 24 24">
                            <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                            <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                            <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                            <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                          </svg>
                          {t('login.continueWithGoogle')}
                        </button>

                        <button
                          onClick={() => handleSocialLogin('apple')}
                          disabled={isLoggingIn}
                          className="w-full flex items-center justify-center px-4 py-3 border border-gray-600 rounded-lg text-gray-300 hover:bg-gray-800 hover:border-purple-500 transition-colors disabled:opacity-50"
                        >
                          <svg className="h-5 w-5 mr-3" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
                          </svg>
                          {t('login.continueWithApple')}
                        </button>
                      </div>

                      {/* Create account disabled: sign-ups are closed for now
                      <div className="mt-6 text-center text-xs text-gray-500">
                        {t('login.noAccount')} <a href="#" className="text-purple-400 hover:text-purple-300">{t('login.createAccount')}</a>
                      </div>
                      */}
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
            aria-label={t('login.title')}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold gradient-text">{t('login.title')}</h3>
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

            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <Label htmlFor="mobile-email" className="text-gray-300 text-sm mb-2 block">
                  {t('login.email')}
                </Label>
                <Input
                  id="mobile-email"
                  name="email"
                  autoComplete="email"
                  autoFocus
                  type="email"
                  placeholder={t('login.emailPlaceholder')}
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({...loginForm, email: e.target.value})}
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

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-700"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-[#08061a] text-gray-400">{t('login.orContinueWith')}</span>
              </div>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => handleSocialLogin('google')}
                disabled={isLoggingIn}
                className="w-full flex items-center justify-center px-4 py-3 border border-gray-600 rounded-lg text-gray-300 hover:bg-gray-800 hover:border-purple-500 transition-colors disabled:opacity-50"
              >
                <svg className="h-5 w-5 mr-3" viewBox="0 0 24 24">
                  <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                {t('login.continueWithGoogle')}
              </button>

              <button
                onClick={() => handleSocialLogin('apple')}
                disabled={isLoggingIn}
                className="w-full flex items-center justify-center px-4 py-3 border border-gray-600 rounded-lg text-gray-300 hover:bg-gray-800 hover:border-purple-500 transition-colors disabled:opacity-50"
              >
                <svg className="h-5 w-5 mr-3" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
                </svg>
                {t('login.continueWithApple')}
              </button>
            </div>

            {/* Create account disabled: sign-ups are closed for now
            <div className="mt-6 text-center text-xs text-gray-500">
              {t('login.noAccount')} <a href="#" className="text-purple-400 hover:text-purple-300">{t('login.createAccount')}</a>
            </div>
            */}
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
                  <div className="text-purple-400 font-semibold text-sm truncate">{userEmail}</div>
                </div>
                <div className="space-y-2">
                  <Link
                    to="/dashboard-selector"
                    className="flex items-center justify-center space-x-2 py-3 px-4 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 rounded-lg text-purple-400 hover:text-purple-300 transition-colors"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Activity className="h-4 w-4" />
                    <span>{t('ui.dashboard')}</span>
                  </Link>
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

  // Handle OAuth callback
  React.useEffect(() => {
    const handleOAuthCallback = async () => {
      try {
        const { getCurrentUser, fetchAuthSession } = await loadAuth();

        // Check if user is authenticated
        const user = await getCurrentUser();
        const session = await fetchAuthSession();

        if (user && session.tokens) {
          // Save tokens to localStorage
          localStorage.setItem('idToken', session.tokens.idToken?.toString() || '');
          localStorage.setItem('accessToken', session.tokens.accessToken?.toString() || '');

          // Redirect to dashboard selector if on landing/callback page
          if (isLandingPath(window.location.pathname) || window.location.pathname === '/callback') {
            window.location.href = '/dashboard-selector';
          }
        }
      } catch (error) {
        // User not authenticated, continue normally
        console.log('No authenticated user');
      }
    };

    handleOAuthCallback();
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
              <Route path="/dashboard-selector" element={<DashboardSelector />} />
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