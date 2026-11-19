import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected render error' };
  }

  componentDidCatch(error: Error) {
    console.error('[Myraa] Caught UI error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07090e] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-3 text-center shadow-2xl">
            <h2 className="text-base font-semibold text-cyan-300">Reloading Workspace</h2>
            <p className="text-xs text-slate-400 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Suppress harmless Vite HMR WebSocket connection notices and external browser extension noise
if (typeof window !== 'undefined') {
  const isExternalOrHmrNoise = (msg?: string, filename?: string, stack?: string) => {
    const str = `${msg || ''} ${filename || ''} ${stack || ''}`.toLowerCase();
    return (
      str.includes('chrome-extension://') ||
      str.includes('moz-extension://') ||
      str.includes('safari-extension://') ||
      str.includes('chrome: call method') ||
      (str.includes('window message') && str.includes('timed out')) ||
      str.includes('websocket closed without opened') ||
      str.includes('failed to connect to websocket')
    );
  };

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = reason?.message || String(reason || '');
    const stack = reason?.stack || '';
    if (isExternalOrHmrNoise(msg, '', stack)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });

  window.addEventListener('error', (event) => {
    const msg = event.message || event.error?.message || '';
    const filename = event.filename || '';
    const stack = event.error?.stack || '';
    if (isExternalOrHmrNoise(msg, filename, stack)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
