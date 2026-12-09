import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Terjadi kesalahan antarmuka.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    fetch('/api/monitoring/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'client',
        severity: 'fatal',
        message: error.message || 'React ErrorBoundary Catch',
        stackTrace: `${error.stack || ''}\nComponentStack: ${info.componentStack || ''}`,
        context: { url: window.location.href },
      }),
    }).catch(() => undefined);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAF8] p-6">
          <div className="max-w-md w-full rounded-xl border border-stone-200 bg-white p-6">
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Terjadi Gangguan Sistem
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              Laporan error telah dikirimkan secara otomatis ke tim teknis Yayasan Trubus Iman.
            </p>
            <p className="mt-3 rounded-md bg-stone-100 p-2.5 font-mono text-xs text-stone-700">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-[#0F5132] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3D26]"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
