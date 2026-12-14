import React from 'react'

interface State {
  hasError: boolean
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error) {
    // Keep technical trace out of the UI; log quietly for developers only
    console.error('[LIPCAMS UI Recovery]', error.message)
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }
    return (
      <div className="lip-notify-backdrop" role="alertdialog" aria-modal="true">
        <div className="lip-notify-wrap">
          <div className="lip-notify-card">
            <div className="lip-notify-badge error" aria-hidden="true">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              >
                <path d="M12 7v6" />
                <path d="M12 17h.01" />
              </svg>
            </div>
            <h3 className="lip-notify-title">Something Went Wrong</h3>
            <p className="lip-notify-msg">
              The view ran into an unexpected interruption. Your data is safe — please reload to continue smoothly.
            </p>
            <div className="lip-notify-actions two-btn">
              <button
                type="button"
                className="btn btn-primary lip-notify-btn"
                onClick={() => window.location.reload()}
              >
                Reload Page
              </button>
              <button
                type="button"
                className="btn btn-secondary lip-notify-btn"
                onClick={() => this.setState({ hasError: false })}
              >
                Go Back
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }
}
