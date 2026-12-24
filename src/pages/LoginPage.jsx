import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [mosque, setMosque] = useState(null)
  const navigate = useNavigate()
  const { signIn } = useAuth()

  useEffect(() => {
    let active = true
    supabase
      .from('profil_masjid')
      .select('nama_masjid, logo_url')
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return
        setMosque(data)
        if (data.nama_masjid && data.nama_masjid !== 'Masjid ...') {
          document.title = data.nama_masjid
        }
      })
    return () => {
      active = false
    }
  }, [])

  const logoSrc = mosque?.logo_url || '/icon.svg'
  const mosqueName = mosque?.nama_masjid && mosque.nama_masjid !== 'Masjid ...'
    ? mosque.nama_masjid
    : 'Sistem Manajemen Masjid'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setInfo('')
    try {
      const { error } = await signIn(email.trim(), password)
      if (error) {
        if (error.message?.toLowerCase().includes('invalid login credentials')) {
          setError('Email atau password salah. Silakan coba lagi.')
        } else {
          setError(error.message || 'Login gagal')
        }
      }
    } catch (err) {
      setError('Terjadi kesalahan saat login')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="geometric-bg min-h-screen flex items-center justify-center p-md md:p-lg text-on-background font-body-md">
      <main className="w-full max-w-[420px] bg-surface-container-lowest rounded-xl p-lg md:p-xl shadow-[0_4px_12px_rgba(0,0,0,0.05)] border border-[#E0E0E0] flex flex-col items-center">
        <img
          alt={mosqueName}
          className="w-[104px] h-[104px] object-contain rounded-2xl mb-lg"
          src={logoSrc}
          onError={(e) => {
            e.currentTarget.src = '/icon.svg'
          }}
        />
        <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface mb-xs text-center">
          Selamat Datang
        </h1>
        <p className="font-body-md text-body-md text-on-surface-variant mb-lg text-center">
          {mosqueName}
        </p>
        {error && (
          <div className="w-full mb-4 p-3 rounded-lg bg-error-container text-on-error-container text-sm">
            {error}
          </div>
        )}
        {info && (
          <div className="w-full mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            {info}
          </div>
        )}
        <form className="w-full flex flex-col gap-md" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-xs">
            <label className="font-label-md text-label-md text-on-surface" htmlFor="email">
              Email
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-sm top-1/2 -translate-y-1/2 text-outline">
                person
              </span>
              <input
                className="w-full pl-[40px] pr-sm py-sm rounded-DEFAULT border border-[#E0E0E0] bg-surface-container-lowest focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors duration-200"
                id="email"
                name="email"
                placeholder="Masukkan email Anda"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-xs">
            <label className="font-label-md text-label-md text-on-surface" htmlFor="password">
              Password
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-sm top-1/2 -translate-y-1/2 text-outline">
                lock
              </span>
              <input
                className="w-full pl-[40px] pr-[40px] py-sm rounded-DEFAULT border border-[#E0E0E0] bg-surface-container-lowest focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors duration-200"
                id="password"
                name="password"
                placeholder="Masukkan password"
                required
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                aria-label="Toggle password visibility"
                className="absolute right-sm top-1/2 -translate-y-1/2 text-outline hover:text-on-surface transition-colors"
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                <span className="material-symbols-outlined">{showPassword ? 'visibility_off' : 'visibility'}</span>
              </button>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setError('')
                setInfo('Untuk reset password, silakan hubungi Admin / Super Admin masjid Anda.')
              }}
              className="font-label-md text-label-md text-primary hover:text-surface-tint underline decoration-primary/30 hover:decoration-primary transition-all"
            >
              Lupa Password?
            </button>
          </div>
          <button
            className="w-full bg-primary hover:bg-surface-tint text-on-primary font-title-md text-title-md py-sm rounded-lg transition-colors duration-200 mt-sm"
            type="submit"
            disabled={loading}
          >
            {loading ? 'Memuat...' : 'Masuk'}
          </button>
          <p className="text-center font-body-sm text-body-sm text-on-surface-variant mt-sm">
            Belum punya akun? Hubungi Admin masjid untuk pembuatan akun petugas.
          </p>
        </form>
      </main>
    </div>
  )
}
