import React, { useEffect, useRef } from 'react';
import { resolveWeatherAmbient } from '../services/weatherUtils';
import { useApp } from '../store/AppContext';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

export const AmbientParticles: React.FC = () => {
  const { state } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const effectSetting = state.theme.ambientEffect || 'none';
  const activeEffect =
    effectSetting === 'auto'
      ? resolveWeatherAmbient(state.data.weather.weatherCode)
      : effectSetting;

  useEffect(() => {
    if (activeEffect === 'none') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = activeEffect === 'rain' ? Math.min(95, Math.floor(width / 15)) : Math.min(72, Math.floor(width / 20));
    const particles: Particle[] = Array.from({ length: count }, () =>
      activeEffect === 'rain'
        ? {
            x: Math.random() * width,
            y: Math.random() * height,
            vx: -1.1 - Math.random() * 0.9,
            vy: 8.5 + Math.random() * 5.5,
            size: 11 + Math.random() * 12,
            alpha: 0.16 + Math.random() * 0.28,
            phase: 0,
          }
        : {
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.45,
            vy: 0.65 + Math.random() * 1.15,
            size: 1.6 + Math.random() * 2.8,
            alpha: 0.28 + Math.random() * 0.5,
            phase: Math.random() * Math.PI * 2,
          }
    );

    const isLightTheme = state.theme.mode === 'cream';
    let lastTime = performance.now();

    const draw = (now: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min(40, now - lastTime) / 16.67;
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      if (activeEffect === 'rain') {
        ctx.lineWidth = 1.15;
        ctx.lineCap = 'round';
        for (const p of particles) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > height + 24) {
            p.y = -20;
            p.x = Math.random() * (width + 80);
          }
          if (p.x < -30) {
            p.x = width + 20;
          }
          ctx.strokeStyle = isLightTheme
            ? `rgba(100, 116, 139, ${p.alpha * 0.72})`
            : `rgba(186, 230, 253, ${p.alpha})`;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.8, p.y + p.size);
          ctx.stroke();
        }
      } else {
        for (const p of particles) {
          p.phase += 0.018 * dt;
          p.x += (p.vx + Math.sin(p.phase) * 0.45) * dt;
          p.y += p.vy * dt;
          if (p.y > height + 10) {
            p.y = -10;
            p.x = Math.random() * width;
          }
          if (p.x > width + 10) p.x = -10;
          if (p.x < -10) p.x = width + 10;

          ctx.fillStyle = isLightTheme
            ? `rgba(148, 163, 184, ${p.alpha * 0.65})`
            : `rgba(255, 255, 255, ${p.alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [activeEffect, state.theme.mode]);

  if (activeEffect === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
};
