import React from 'react';
import { WifiOff, AlertCircle, RefreshCw } from 'lucide-react';

// Error boundary for individual pages
export class PageErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Page error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          flexDirection: 'column',
          gap: 16,
          textAlign: 'center',
        }}>
          <div style={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            background: 'rgba(244, 63, 94, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <AlertCircle size={32} color="var(--red)" />
          </div>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-0)', marginBottom: 6 }}>
              Page error
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 12 }}>
              {this.state.error?.message || 'An error occurred loading this page'}
            </p>
            <button
              onClick={() => window.location.reload()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 16px',
                background: 'var(--accent)',
                color: 'var(--bg-0)',
                border: 'none',
                borderRadius: 'var(--r-md)',
                cursor: 'pointer',
                fontWeight: 500,
                fontSize: 13,
              }}
            >
              <RefreshCw size={14} />
              Reload page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Wrapper for pages that need to handle API errors gracefully
export function OnlinePageWrapper({ title, loading, error, children, onRetry }) {
  if (error) {
    return (
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        flexDirection: 'column',
        gap: 16,
        textAlign: 'center',
      }}>
        <div style={{
          width: 64,
          height: 64,
          borderRadius: '50%',
          background: 'rgba(244, 63, 94, 0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <AlertCircle size={32} color="var(--red)" />
        </div>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-0)', marginBottom: 6 }}>
            Unable to load data
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 12 }}>
            {error}
          </p>
          {onRetry && (
            <button
              onClick={onRetry}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 16px',
                background: 'var(--accent)',
                color: 'var(--bg-0)',
                border: 'none',
                borderRadius: 'var(--r-md)',
                cursor: 'pointer',
                fontWeight: 500,
                fontSize: 13,
              }}
            >
              <RefreshCw size={14} />
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#546478',
        fontSize: 14,
        gap: 12,
      }}>
        <div style={{
          width: 18,
          height: 18,
          border: '2px solid #334155',
          borderTopColor: '#0CDABC',
          borderRadius: '50%',
          animation: 'spin 0.7s linear infinite',
        }} />
        Loading {title}...
      </div>
    );
  }

  return children;
}

// Fallback UI for when offline
export function OfflineFallback({ title }) {
  return (
    <div style={{
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
      flexDirection: 'column',
      gap: 12,
      textAlign: 'center',
    }}>
      <div style={{
        width: 64,
        height: 64,
        borderRadius: '50%',
        background: 'rgba(12, 218, 188, 0.15)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <WifiOff size={32} color="var(--accent)" />
      </div>
      <div>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-0)', marginBottom: 6 }}>
          Online feature unavailable
        </h2>
        <p style={{ fontSize: 13, color: 'var(--text-2)' }}>
          {title} requires an active internet connection. Sign in to access this feature.
        </p>
      </div>
    </div>
  );
}
