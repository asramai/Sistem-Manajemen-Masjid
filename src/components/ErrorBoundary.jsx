import React from 'react'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('Uncaught application error:', error, errorInfo)
  }

  handleReload = () => {
    window.location.href = '/'
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-xl shadow-sm p-8 text-center">
            <div className="w-14 h-14 rounded-full bg-error-container text-error flex items-center justify-center mx-auto mb-4">
              <span className="material-symbols-outlined text-3xl">error</span>
            </div>
            <h1 className="font-h2 text-h2 text-on-surface mb-2">Terjadi Kesalahan</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-6">
              Maaf, halaman mengalami kendala tak terduga. Silakan muat ulang untuk melanjutkan.
            </p>
            <button
              onClick={this.handleReload}
              className="bg-primary text-on-primary hover:bg-primary-container transition-colors px-6 py-2.5 rounded-lg font-label-md font-semibold"
            >
              Kembali ke Beranda
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
