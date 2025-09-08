import React, { useEffect, useRef } from 'react';
import lottie, { AnimationItem } from 'lottie-web';

export default function Kitty({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<AnimationItem | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    try {
      animRef.current = lottie.loadAnimation({
        container: ref.current,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: '/8-bit Cat.json'
      });
    } catch {}
    return () => {
      try { animRef.current?.destroy(); } catch {}
      animRef.current = null;
    };
  }, []);

  return <div ref={ref} className={`kitty ${className}`} aria-hidden="true" />;
}


