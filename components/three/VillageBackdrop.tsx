'use client';

import dynamic from 'next/dynamic';
import React, { useEffect, useState } from 'react';
import { usePreferences } from '@/components/PreferencesProvider';

const LazyVillageScene = dynamic(
  () => import('@/components/three/VillageScene').then((m) => m.VillageScene),
  { ssr: false, loading: () => <StaticVillageIllustration /> },
);

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function StaticVillageIllustration() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 640 420"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full bg-subtle"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--brand-soft)" />
          <stop offset="100%" stopColor="var(--surface)" />
        </linearGradient>
      </defs>
      <rect width="640" height="420" fill="url(#skyGrad)" />
      <circle cx="510" cy="92" r="36" fill="var(--accent-soft)" />
      <circle cx="510" cy="92" r="18" fill="var(--accent)" opacity="0.4" />
      <path
        d="M0 290 Q160 225 320 265 T640 245 L640 420 L0 420 Z"
        fill="var(--brand)"
        opacity="0.16"
      />
      <path
        d="M0 335 Q210 290 420 325 T640 305 L640 420 L0 420 Z"
        fill="var(--brand)"
        opacity="0.28"
      />
      {/* Stylized village cottages & civic hall */}
      <rect
        x="88"
        y="255"
        width="76"
        height="52"
        rx="4"
        fill="var(--surface)"
        stroke="var(--border)"
      />
      <polygon points="78,255 126,222 174,255" fill="var(--accent)" opacity="0.85" />
      <rect
        x="448"
        y="182"
        width="118"
        height="72"
        rx="4"
        fill="var(--surface)"
        stroke="var(--border)"
      />
      <rect x="478" y="158" width="58" height="24" rx="4" fill="var(--brand)" opacity="0.85" />
      {/* Ascending escalation bridge curve */}
      <path
        d="M170 295 Q310 250 446 218"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="4"
        strokeDasharray="8 6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function VillageHeroVisual() {
  const { theme, liteMode, prefersReducedMotion } = usePreferences();
  const [webglSupported, setWebglSupported] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const init = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
        setWebglSupported(Boolean(gl));
      } catch {
        setWebglSupported(false);
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(init, { timeout: 600 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(id);
      };
    }
    const timer = globalThis.setTimeout(init, 150);
    return () => {
      cancelled = true;
      globalThis.clearTimeout(timer);
    };
  }, []);

  const show3D = webglSupported && !liteMode && !prefersReducedMotion;

  return (
    <div
      aria-hidden="true"
      className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-line bg-subtle shadow-sm"
    >
      {show3D ? (
        <WebGLErrorBoundary fallback={<StaticVillageIllustration />}>
          <LazyVillageScene theme={theme} />
        </WebGLErrorBoundary>
      ) : (
        <StaticVillageIllustration />
      )}
    </div>
  );
}
