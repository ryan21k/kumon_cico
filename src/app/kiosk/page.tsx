'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScanResult } from '@/types';
import { format } from 'date-fns';
import { CheckCircle, XCircle, AlertCircle, BookOpen } from 'lucide-react';
import { notifyDashboard } from '@/lib/dashboardChannel';

type KioskState = 'scanning' | 'success' | 'error' | 'info';

interface KioskDisplay {
  state: KioskState;
  title?: string;
  subtitle?: string;
  detail?: string;
}

const RESET_DELAY_MS = 4000;

export default function KioskPage() {
  const [display, setDisplay] = useState<KioskDisplay>({ state: 'scanning' });
  const [processing, setProcessing] = useState(false);
  const [currentTime, setCurrentTime] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const barcodeBuffer = useRef('');
  const lastKeyTime = useRef(0);

  // Update clock
  useEffect(() => {
    const tick = () => setCurrentTime(format(new Date(), 'h:mm:ss a'));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Keep input focused
  useEffect(() => {
    const focus = () => inputRef.current?.focus();
    focus();
    document.addEventListener('click', focus);
    return () => document.removeEventListener('click', focus);
  }, []);

  const resetToScanning = useCallback(() => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    setDisplay({ state: 'scanning' });
    barcodeBuffer.current = '';
    inputRef.current?.focus();
  }, []);

  const processScan = useCallback(async (barcode: string) => {
    if (processing || !barcode.trim()) return;
    setProcessing(true);

    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: barcode.trim() }),
      });

      const result: ScanResult = await res.json();

      if (result.success) {
        const isCheckIn = result.action === 'check_in';
        setDisplay({
          state: 'success',
          title: result.name,
          subtitle: isCheckIn ? 'Checked In' : 'Checked Out',
          detail: result.time,
        });
        // Notify any open dashboard tabs to refresh immediately
        notifyDashboard();
      } else {
        const isAlreadyIn = result.code === 'already_checked_in';
        setDisplay({
          state: isAlreadyIn ? 'info' : 'error',
          title: result.code === 'unknown_barcode' ? 'Barcode Not Recognized' : 'Cannot Process',
          subtitle: result.error,
        });
      }
    } catch {
      setDisplay({
        state: 'error',
        title: 'System Error',
        subtitle: 'Please try again or contact an instructor.',
      });
    } finally {
      setProcessing(false);
      resetTimerRef.current = setTimeout(resetToScanning, RESET_DELAY_MS);
    }
  }, [processing, resetToScanning]);

  // Handle barcode scanner input (keyboard wedge behavior)
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    const now = Date.now();

    if (e.key === 'Enter') {
      const barcode = barcodeBuffer.current;
      barcodeBuffer.current = '';
      if (barcode.length > 0) {
        processScan(barcode);
      }
      return;
    }

    // Scanner input is very fast; reset buffer if gap is too long (manual typing)
    if (now - lastKeyTime.current > 200 && barcodeBuffer.current.length > 0) {
      barcodeBuffer.current = '';
    }
    lastKeyTime.current = now;

    if (e.key.length === 1) {
      barcodeBuffer.current += e.key;
    }
  }, [processScan]);

  const stateConfig: Record<KioskState, { bg: string; icon: React.ReactNode; titleColor: string }> = {
    scanning: {
      bg: 'bg-gray-900',
      icon: <BookOpen size={64} className="text-blue-400" />,
      titleColor: 'text-white',
    },
    success: {
      bg: 'bg-green-700',
      icon: <CheckCircle size={80} className="text-white" />,
      titleColor: 'text-white',
    },
    error: {
      bg: 'bg-red-700',
      icon: <XCircle size={80} className="text-white" />,
      titleColor: 'text-white',
    },
    info: {
      bg: 'bg-yellow-600',
      icon: <AlertCircle size={80} className="text-white" />,
      titleColor: 'text-white',
    },
  };

  const cfg = stateConfig[display.state];

  return (
    <div className={`min-h-screen flex flex-col items-center justify-center ${cfg.bg} select-none`}>
      {/* Hidden input for capturing scanner */}
      <input
        ref={inputRef}
        className="absolute opacity-0 w-0 h-0 pointer-events-none"
        onKeyDown={handleKeyDown}
        readOnly
        aria-hidden
        tabIndex={-1}
      />

      {/* Clock */}
      <div className="absolute top-8 right-10 text-3xl font-mono font-light text-white/70">
        {currentTime}
      </div>

      {/* Center content */}
      <div className="flex flex-col items-center gap-6 text-center px-16 max-w-2xl">
        {cfg.icon}

        {display.state === 'scanning' ? (
          <>
            <h1 className="text-5xl font-bold text-white">Scan Your Barcode</h1>
            <p className="text-xl text-white/60">Hold your barcode card up to the scanner</p>
            {processing && (
              <div className="flex items-center gap-3 text-white/80 text-lg">
                <svg className="animate-spin h-6 w-6" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Processing…
              </div>
            )}
          </>
        ) : (
          <>
            <h1 className="text-5xl font-bold text-white leading-tight">{display.title}</h1>
            {display.subtitle && (
              <p className="text-3xl font-semibold text-white/90">{display.subtitle}</p>
            )}
            {display.detail && (
              <p className="text-2xl text-white/70 font-mono">{display.detail}</p>
            )}
            <p className="text-base text-white/50 mt-4">Returning to scan screen…</p>
          </>
        )}
      </div>

      {/* Bottom branding */}
      <div className="absolute bottom-8 left-0 right-0 text-center">
        <p className="text-white/30 text-sm font-medium tracking-widest uppercase">Kumon Learning Center</p>
      </div>
    </div>
  );
}
