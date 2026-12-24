import React, { useEffect, useState } from 'react'

const DISMISS_KEY = 'pwa_install_banner_dismissed_v1'

export default function InstallAppBanner({ logoSrc }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [showIosGuide, setShowIosGuide] = useState(false)
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })
  const [installing, setInstalling] = useState(false)

  useEffect(() => {
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    if (isStandalone || dismissed) return

    const ua = window.navigator.userAgent.toLowerCase()
    const isIos = /iphone|ipad|ipod/.test(ua)
    const isSafari = /safari/.test(ua) && !/crios|fxios|edgios/.test(ua)
    if (isIos && isSafari) {
      setShowIosGuide(true)
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }

    const handleInstalled = () => {
      setDeferredPrompt(null)
      setShowIosGuide(false)
      setDismissed(true)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [dismissed])

  const handleDismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // ignore storage errors
    }
  }

  const handleInstall = async () => {
    if (!deferredPrompt) return
    setInstalling(true)
    try {
      deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        setDeferredPrompt(null)
        setDismissed(true)
      }
    } finally {
      setInstalling(false)
    }
  }

  if (dismissed || (!deferredPrompt && !showIosGuide)) return null

  return (
    <div className="no-print fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-5 md:max-w-sm z-[65]">
      <div className="bg-surface-container-lowest border border-outline-variant shadow-lg rounded-2xl p-4 flex items-start gap-3">
        <img
          src={logoSrc || '/icon-192.png'}
          alt="Ikon Aplikasi"
          className="w-11 h-11 rounded-xl shrink-0 shadow-sm object-contain bg-white border border-outline-variant/40"
          onError={(e) => {
            e.currentTarget.src = '/icon-192.png'
          }}
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-on-surface leading-tight">
            Pasang Aplikasi di HP
          </p>
          {deferredPrompt ? (
            <>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Akses lebih cepat seperti aplikasi bawaan langsung dari layar utama.
              </p>
              <div className="flex items-center gap-2 mt-2.5">
                <button
                  onClick={handleInstall}
                  disabled={installing}
                  className="bg-primary text-on-primary hover:bg-primary-container px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  {installing ? 'Memasang...' : 'Pasang Sekarang'}
                </button>
                <button
                  onClick={handleDismiss}
                  className="text-xs text-on-surface-variant hover:text-on-surface px-2 py-1.5"
                >
                  Nanti
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
              Di iPhone/Safari: ketuk ikon <strong className="text-on-surface">Bagikan</strong> lalu pilih <strong className="text-on-surface">Tambahkan ke Layar Utama</strong>.
            </p>
          )}
        </div>
        <button
          onClick={handleDismiss}
          aria-label="Tutup banner instalasi"
          className="text-on-surface-variant/70 hover:text-on-surface p-0.5 shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
    </div>
  )
}
