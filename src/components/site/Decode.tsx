import React, { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../landing/fx';

// Text that decodes itself, left to right, out of random glyphs, like Wintermute's ticker. It plays each time
// `run` changes; screen readers get the plain text.

const GLYPHS = '01#$%&*+<>/=?ABCDEFXZ';

const Decode: React.FC<{ text: string; run?: number; ms?: number }> = ({ text, run = 0, ms = 520 }) => {
  const [shown, setShown] = useState(text);
  const raf = useRef(0);

  useEffect(() => {
    setShown(text);
    if (!run || reducedMotion()) return;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const fixed = Math.floor(p * text.length);
      let out = text.slice(0, fixed);
      for (let i = fixed; i < text.length; i++) out += text[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      setShown(out);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [text, run, ms]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{shown}</span>
    </>
  );
};

export default Decode;
