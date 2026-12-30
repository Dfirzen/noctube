import React, { useEffect, useRef } from 'react';

// Camada leve de estrelas sobre o céu estático: piscando devagar, algumas
// em cruz ("três marias") e uma estrela cadente discreta de vez em quando.
// Pausa sem foco/visibilidade e respeita prefers-reduced-motion.
export default function Starfield() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stars = [], raf = 0, running = true, meteor = null, nextMeteor = performance.now() + 9000 + Math.random() * 14000;
    // Semente fixa: o mesmo céu a cada abertura.
    let seed = 42;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    function resize() {
      canvas.width = canvas.clientWidth * devicePixelRatio;
      canvas.height = canvas.clientHeight * devicePixelRatio;
      stars = Array.from({ length: 140 }, (_, i) => ({
        x: rand(), y: rand(), r: 0.6 + rand() * 1.4,
        phase: rand() * Math.PI * 2, period: 2800 + rand() * 3400,
        cross: i < 12, drift: (rand() - 0.5) * 0.000004,
      }));
    }
    function draw(now) {
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const tw = reduced ? 0.75 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(s.phase + now / s.period * Math.PI * 2));
        const x = ((s.x + (reduced ? 0 : s.drift * now)) % 1 + 1) % 1 * w;
        const y = s.y * h, r = s.r * devicePixelRatio;
        ctx.globalAlpha = (s.cross ? 0.95 : 0.7) * tw;
        ctx.fillStyle = '#FFF6D8';
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        if (s.cross) {
          ctx.strokeStyle = '#F5C451'; ctx.lineWidth = devicePixelRatio;
          const L = r * 5;
          ctx.beginPath();
          ctx.moveTo(x - L, y); ctx.lineTo(x + L, y);
          ctx.moveTo(x, y - L); ctx.lineTo(x, y + L);
          ctx.stroke();
        }
      }
      if (!reduced) {
        if (!meteor && now > nextMeteor) {
          meteor = { x: 0.15 + Math.random() * 0.6, y: Math.random() * 0.3, start: now };
        }
        if (meteor) {
          const t = (now - meteor.start) / 1100;
          if (t >= 1) { meteor = null; nextMeteor = now + 14000 + Math.random() * 22000; }
          else {
            const x = (meteor.x + t * 0.22) * w, y = (meteor.y + t * 0.13) * h;
            const grad = ctx.createLinearGradient(x, y, x - 90 * devicePixelRatio, y - 52 * devicePixelRatio);
            grad.addColorStop(0, 'rgba(255,246,216,0.9)');
            grad.addColorStop(1, 'rgba(245,196,81,0)');
            ctx.globalAlpha = Math.sin(t * Math.PI);
            ctx.strokeStyle = grad; ctx.lineWidth = 2 * devicePixelRatio; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x, y);
            ctx.lineTo(x - 90 * devicePixelRatio, y - 52 * devicePixelRatio); ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
      if (running && !reduced) raf = requestAnimationFrame(draw);
    }
    function setRunning(v) {
      if (v === running) return;
      running = v;
      if (running) raf = requestAnimationFrame(draw); else cancelAnimationFrame(raf);
    }
    const onVis = () => setRunning(!document.hidden && document.hasFocus());
    resize();
    raf = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onVis);
    window.addEventListener('focus', onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onVis);
      window.removeEventListener('focus', onVis);
    };
  }, []);
  return <canvas ref={ref} className="starfield" aria-hidden="true" />;
}
