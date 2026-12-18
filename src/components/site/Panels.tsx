import React, { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../landing/fx';
import Motif, { MotifKind } from './Motif';
import Decode from './Decode';

const pad = (n: number) => String(n).padStart(2, '0');

// ---------- technology: a card with a live dot motif; hovering it speeds the motif and decodes the title ----------
export const TechCell: React.FC<{ kind: MotifKind; title: string; text: string }> = ({ kind, title, text }) => {
  const [hot, setHot] = useState(false);
  const [run, setRun] = useState(0);
  const enter = () => {
    setHot(true);
    setRun((r) => r + 1);
  };
  return (
    // the hover state is a data attribute: useReveal adds a class React must not overwrite
    <article className="zs-cell rv" data-hot={hot || undefined} onPointerEnter={enter} onPointerLeave={() => setHot(false)}>
      <Motif kind={kind} hot={hot} />
      <h3>
        <Decode text={title} run={run} />
      </h3>
      <p>{text}</p>
    </article>
  );
};

// the light that follows the cursor across the technology grid
export const useSpotlight = (ref: React.RefObject<HTMLElement>) => {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    el.addEventListener('pointermove', move);
    return () => el.removeEventListener('pointermove', move);
  }, [ref]);
};

// ---------- security: an exchange API key as the bot sees it; the checklist beside it points at its parts ----------
export type KeyCopy = { read: string; trade: string; withdraw: string; ip: string; active: string; revoked: string };

export const KeyCard: React.FC<{ copy: KeyCopy; focus: number }> = ({ copy, focus }) => {
  const off = focus === 3;
  const [run, setRun] = useState(0);
  useEffect(() => setRun((r) => r + 1), [off]);
  const rows: { k: string; label: string; on: boolean; hit: boolean }[] = [
    { k: 'read', label: copy.read, on: true, hit: false },
    { k: 'trade', label: copy.trade, on: true, hit: focus === 0 },
    { k: 'withdraw', label: copy.withdraw, on: false, hit: focus === 0 },
  ];
  return (
    <div className={`zs-key ${off ? 'is-off' : ''}`} aria-hidden="true">
      <div className={`zs-key-top ${focus === 2 ? 'is-hit' : ''}`}>
        <span>BINANCE · bot-mm-01</span>
        <code>
          API ••••
          <Decode text={off ? '----' : '3F9A'} run={run} ms={420} />
        </code>
      </div>
      <ul>
        {rows.map((r, i) => (
          <li key={r.k} className={r.hit ? 'is-hit' : ''}>
            <span>{r.label}</span>
            <b className={`zs-tg ${r.on && !off ? 'on' : ''} ${r.k === 'withdraw' ? 'lock' : ''}`} style={{ transitionDelay: `${0.25 + i * 0.18}s` }} />
          </li>
        ))}
        <li className={focus === 1 ? 'is-hit' : ''}>
          <span>{copy.ip}</span>
          <code>203.0.113.24</code>
        </li>
      </ul>
      <div className="zs-key-foot">
        <i />
        {off ? copy.revoked : copy.active}
      </div>
    </div>
  );
};

// ---------- the four gates, on a rail that fills as the reader scrolls past them ----------
export const Gates: React.FC<{ steps: { title: string; description: string }[] }> = ({ steps }) => {
  const ref = useRef<HTMLOListElement>(null);
  const [lit, setLit] = useState(reducedMotion() ? steps.length : 0);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const line = window.innerHeight * 0.66;
      const p = Math.min(1, Math.max(0, (line - r.top) / r.height));
      el.style.setProperty('--p', String(p));
      const items = Array.from(el.children) as HTMLElement[];
      setLit(items.filter((li) => li.offsetTop + 22 <= p * r.height).length);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [steps.length]);
  return (
    <ol ref={ref} className="zs-steps zs-rail">
      {steps.map((s, i) => (
        <li key={i} className={i < lit ? 'on' : ''}>
          <span>{pad(i + 1)}</span>
          <div>
            <b>{s.title}</b>
            <p>{s.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
};
