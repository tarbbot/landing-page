import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ZMark from './brand/ZMark';
import { useLanguage } from '../i18n/LanguageContext';
import { LANG_PATH, isLandingPath } from '../i18n/locales';
import { siteCopy } from './site/copy';
import './site/site.css';

// Footer: navigation, risk and trademark notices. Social links come back when the real profiles exist.
const Footer: React.FC = () => {
  const { t, language } = useLanguage();
  const c = siteCopy(language);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const home = LANG_PATH[language as keyof typeof LANG_PATH] || '/';

  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    if (isLandingPath(pathname)) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    else navigate(`${home}#${id}`);
  };
  const link = (id: string, label: string) => (
    <li key={id}>
      <a href={`${home}#${id}`} onClick={go(id)}>
        {label}
      </a>
    </li>
  );

  return (
    <footer className="zs-foot">
      <div className="zs-foot-top">
        <div>
          <Link to={home} className="zs-foot-brand" aria-label="Znit.io">
            <ZMark color="#36e0ee" />
            <span>
              Znit<i>.io</i>
            </span>
          </Link>
          <p className="zs-foot-about">{c.hero.kicker}</p>
        </div>
        <nav aria-label={c.foot.product}>
          <h4>{c.foot.product}</h4>
          <ul>
            {link('strategies', c.nav.strategies)}
            {link('venues', c.nav.venues)}
          </ul>
        </nav>
        <nav aria-label={c.foot.platform}>
          <h4>{c.foot.platform}</h4>
          <ul>
            {link('technology', c.nav.technology)}
            {link('security', c.nav.security)}
            <li>
              <button type="button" onClick={() => window.dispatchEvent(new Event('znit:login'))}>
                {t('ui.dashboard')}
              </button>
            </li>
          </ul>
        </nav>
      </div>
      <div className="zs-foot-word" aria-hidden="true">ZNIT.IO</div>
      <div className="zs-foot-legal">
        <p>{c.foot.risk}</p>
        <p>{t('landing.venues.note')} {c.foot.data}</p>
        <p className="zs-foot-copy">
          © {new Date().getFullYear()} Znit.io. {c.foot.rights}
        </p>
      </div>
    </footer>
  );
};

export default Footer;
