import React, { useState, useEffect, Suspense, lazy } from 'react'
import { useLocation, useNavigate, Navigate, Link } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { supabase } from './lib/supabase'
import InstallAppBanner from './components/InstallAppBanner'

const AttendancePage = lazy(() => import('./pages/AttendancePage'))
const LaporanGaji = lazy(() => import('./pages/LaporanGaji'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const UserManagement = lazy(() => import('./pages/UserManagement'))
const RekapKehadiranSaya = lazy(() => import('./pages/RekapKehadiranSaya'))
const BiayaTransport = lazy(() => import('./pages/BiayaTransport'))
const JadwalPerBulan = lazy(() => import('./pages/JadwalPerBulan'))
const JadwalSaya = lazy(() => import('./pages/JadwalSaya'))
const KonfirmasiIzin = lazy(() => import('./pages/KonfirmasiIzin'))
const HomePage = lazy(() => import('./pages/HomePage'))
const CetakLaporanGaji = lazy(() => import('./pages/CetakLaporanGaji'))
const CetakDetailLaporanGaji = lazy(() => import('./pages/CetakDetailLaporanGaji'))
const CetakPresensiHarian = lazy(() => import('./pages/CetakPresensiHarian'))
const AuditLog = lazy(() => import('./pages/AuditLog'))
const MyProfile = lazy(() => import('./pages/MyProfile'))
const PresensiSaya = lazy(() => import('./pages/PresensiSaya'))

function PageFallback() {
  return (
    <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter py-16 flex items-center justify-center min-h-[300px]">
      <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
    </div>
  )
}

const ROLE = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  PETUGAS: 'petugas',
  TAKMIR: 'takmir',
}

const ACCESS = {
  [ROLE.SUPER_ADMIN]: {
    menu: ['beranda', 'presensi', 'jadwal', 'laporan', 'transport', 'izin', 'rekap', 'audit-log', 'profil'],
    profilTabs: true,
  },
  [ROLE.ADMIN]: {
    menu: ['beranda', 'jadwal', 'presensi', 'laporan', 'izin', 'audit-log', 'profil'],
    profilTabs: false,
  },
  [ROLE.PETUGAS]: {
    menu: ['beranda', 'jadwal-saya', 'izin', 'rekap', 'profil', 'presensi-saya'],
    profilTabs: false,
  },
  [ROLE.TAKMIR]: {
    menu: ['beranda', 'jadwal', 'laporan', 'audit-log', 'profil'],
    profilTabs: false,
  },
}

const MENU_GROUPS = {
  [ROLE.SUPER_ADMIN]: [
    { key: 'utama', items: ['beranda', 'presensi', 'jadwal'] },
    { key: 'keuangan', items: ['laporan', 'transport'] },
    { key: 'manajemen', items: ['izin', 'rekap', 'audit-log', 'profil'] },
  ],
  [ROLE.ADMIN]: [
    { key: 'utama', items: ['beranda', 'presensi', 'izin'] },
    { key: 'manajemen', items: ['jadwal', 'laporan', 'audit-log', 'profil'] },
  ],
  [ROLE.PETUGAS]: [
    { key: 'utama', items: ['beranda', 'presensi-saya'] },
    { key: 'manajemen', items: ['jadwal-saya', 'izin', 'rekap', 'profil'] },
  ],
  [ROLE.TAKMIR]: [
    { key: 'utama', items: ['beranda', 'jadwal'] },
    { key: 'keuangan', items: ['laporan'] },
    { key: 'manajemen', items: ['audit-log', 'profil'] },
  ],
}

const GROUP_LABELS = {
  utama: 'Utama',
  keuangan: 'Keuangan',
  manajemen: 'Manajemen',
}

const ROLE_LABELS = {
  [ROLE.SUPER_ADMIN]: 'Super Admin',
  [ROLE.ADMIN]: 'Admin',
  [ROLE.PETUGAS]: 'Petugas',
  [ROLE.TAKMIR]: 'Takmir',
}

const MENU_ITEMS = {
  beranda: { label: 'Beranda', icon: 'home', path: '/' },
  'jadwal-saya': { label: 'Jadwal Saya', icon: 'calendar_today', path: '/jadwal-saya' },
  izin: { label: 'Izin', icon: 'event_busy', path: '/konfirmasi-izin' },
  rekap: { label: 'Rekap', icon: 'history', path: '/rekap' },
  'audit-log': { label: 'Audit Log', icon: 'receipt_long', path: '/audit-log' },
  profil: { label: 'Manajemen', icon: 'manage_accounts', path: '/profil' },
  akun: { label: 'Profil Akun', icon: 'account_circle', path: '/akun' },
  presensi: { label: 'Presensi', icon: 'fact_check', path: '/presensi' },
  laporan: { label: 'Laporan', icon: 'description', path: '/laporan' },
  transport: { label: 'Transport', icon: 'commute', path: '/biaya-transport' },
  jadwal: { label: 'Jadwal', icon: 'calendar_month', path: '/jadwal' },
  'presensi-saya': { label: 'Presensi', icon: 'fact_check', path: '/presensi-saya' },
}

function getUserInitials(name) {
  return (name || 'U')
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function getMenuItemLabel(key, role) {
  if (key === 'profil' && role !== ROLE.SUPER_ADMIN) return 'Profil Saya'
  return MENU_ITEMS[key]?.label || key
}

function getMenuItemIcon(key, role) {
  if (key === 'profil' && role !== ROLE.SUPER_ADMIN) return 'person'
  return MENU_ITEMS[key]?.icon || 'circle'
}

function UserAvatar({ profile, size = 'w-10 h-10', textSize = 'text-sm' }) {
  if (profile?.avatar_url) {
    return (
      <img
        src={profile.avatar_url}
        alt={profile?.nama || 'Avatar'}
        className={`${size} rounded-full object-cover border border-white/30 shrink-0`}
      />
    )
  }
  return (
    <div className={`${size} rounded-full bg-secondary-container text-on-secondary-container font-bold ${textSize} flex items-center justify-center shrink-0`}>
      {getUserInitials(profile?.nama)}
    </div>
  )
}

function Sidebar({ currentPath, onLogout, profile, mosque }) {
  const role = profile?.role || ROLE.PETUGAS
  const groups = MENU_GROUPS[role] || []
  const logoSrc = mosque?.logo_url || '/icon.svg'
  const appTitle = mosque?.nama_masjid && mosque.nama_masjid !== 'Masjid ...'
    ? mosque.nama_masjid
    : 'Sistem Manajemen Masjid'

  return (
    <aside className="no-print hidden md:flex md:flex-col md:w-64 lg:w-72 shrink-0 bg-surface-container-lowest border-r border-outline-variant/60 sticky top-0 h-screen z-40">
      {/* Brand Header */}
      <div className="bg-primary-container text-on-primary px-5 py-5 flex items-center gap-3 shadow-sm">
        <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
          <img alt={appTitle} className="w-full h-full object-cover" src={logoSrc} />
        </div>
        <div className="min-w-0">
          <p className="font-h3 text-[15px] leading-tight font-semibold truncate">{appTitle}</p>
          <p className="text-[11px] text-white/75 truncate">Panel {ROLE_LABELS[role] || role}</p>
        </div>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-5">
        {groups.map((group) => (
          <div key={group.key}>
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant/70">
              {GROUP_LABELS[group.key] || group.key}
            </p>
            <div className="space-y-1">
              {group.items.map((key) => {
                const item = MENU_ITEMS[key]
                if (!item) return null
                // Non-super_admin sees /profil as their profile; keep it inside bottom card only if duplicate
                if (key === 'profil' && role !== ROLE.SUPER_ADMIN) return null
                const isActive = currentPath === item.path
                return (
                  <Link
                    key={key}
                    to={item.path}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all duration-150 ${
                      isActive
                        ? 'bg-primary-container text-on-primary font-semibold shadow-sm'
                        : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface font-medium'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[20px]"
                      style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                    >
                      {getMenuItemIcon(key, role)}
                    </span>
                    <span className="truncate">{getMenuItemLabel(key, role)}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Profile Account Card & Logout */}
      <div className="p-3 border-t border-outline-variant/60 bg-surface-bright space-y-2">
        <Link
          to="/akun"
          className={`flex items-center gap-3 p-2.5 rounded-xl transition-colors ${
            currentPath === '/akun' || (currentPath === '/profil' && role !== ROLE.SUPER_ADMIN)
              ? 'bg-secondary-container/40 ring-1 ring-primary/20'
              : 'hover:bg-surface-container-high'
          }`}
          title="Kelola profil akun, foto & password"
        >
          <UserAvatar profile={profile} size="w-10 h-10" textSize="text-sm" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-on-surface truncate">{profile?.nama || 'Pengguna'}</p>
            <p className="text-xs text-on-surface-variant truncate">{ROLE_LABELS[role] || role} • Atur Akun</p>
          </div>
          <span className="material-symbols-outlined text-[18px] text-on-surface-variant">chevron_right</span>
        </Link>
        <button
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-error hover:bg-error/10 transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">logout</span>
          <span>Keluar</span>
        </button>
      </div>
    </aside>
  )
}

function MobileTopBar({ profile, mosque }) {
  const logoSrc = mosque?.logo_url || '/icon.svg'
  const appTitle = mosque?.nama_masjid && mosque.nama_masjid !== 'Masjid ...'
    ? mosque.nama_masjid
    : 'Sistem Manajemen Masjid'

  return (
    <header className="no-print md:hidden bg-primary-container text-on-primary sticky top-0 z-40 shadow-sm flex justify-between items-center px-4 py-3">
      <Link to="/" className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center overflow-hidden shrink-0">
          <img alt={appTitle} className="w-full h-full object-cover" src={logoSrc} />
        </div>
        <span className="font-h3 text-[15px] font-semibold truncate">{appTitle}</span>
      </Link>
      <Link
        to="/akun"
        className="flex items-center gap-2 rounded-full p-0.5 hover:bg-white/10 transition-colors shrink-0"
        title="Profil Akun"
      >
        <UserAvatar profile={profile} size="w-9 h-9" textSize="text-xs" />
      </Link>
    </header>
  )
}

function MoreMenu({ isOpen, onClose, currentPath, onLogout, profile }) {
  const navigate = useNavigate()
  const role = profile?.role || ROLE.PETUGAS
  const groups = MENU_GROUPS[role] || []

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center md:hidden" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm"></div>
      <div className="relative w-full bg-surface rounded-t-2xl shadow-xl border-t border-outline-variant p-6 pb-24" onClick={(e) => e.stopPropagation()}>
        <div className="w-12 h-1 bg-outline-variant rounded-full mx-auto mb-4"></div>
        <div className="flex items-center gap-3 pb-4 mb-4 border-b border-outline-variant/60">
          <UserAvatar profile={profile} size="w-11 h-11" textSize="text-sm" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-on-surface truncate">{profile?.nama || 'Pengguna'}</p>
            <p className="text-xs text-on-surface-variant">{ROLE_LABELS[role] || role}</p>
          </div>
          <button
            onClick={() => {
              navigate('/akun')
              onClose()
            }}
            className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
          >
            Profil Akun
          </button>
        </div>
        <div className="space-y-4 max-h-[60vh] overflow-y-auto">
          {groups.map((group) => (
            <div key={group.key}>
              <p className="px-2 mb-1 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant/70">
                {GROUP_LABELS[group.key] || group.key}
              </p>
              {group.items.map((key) => {
                const item = MENU_ITEMS[key]
                if (!item) return null
                if (key === 'profil' && role !== ROLE.SUPER_ADMIN) return null
                const isActive = currentPath === item.path
                return (
                  <button
                    key={key}
                    onClick={() => {
                      navigate(item.path)
                      onClose()
                    }}
                    className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl transition-colors ${
                      isActive
                        ? 'bg-primary-container text-on-primary font-semibold'
                        : 'hover:bg-surface-container-high text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined">{getMenuItemIcon(key, role)}</span>
                    <span className="font-label-md text-label-md">{getMenuItemLabel(key, role)}</span>
                  </button>
                )
              })}
              {group.key !== 'manajemen' && <div className="h-px bg-outline-variant/50 my-2" />}
            </div>
          ))}
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-4 px-4 py-3 rounded-xl hover:bg-error/10 text-error transition-colors"
          >
            <span className="material-symbols-outlined">logout</span>
            <span className="font-label-md text-label-md">Keluar</span>
          </button>
        </div>
      </div>
    </div>
  )
}

function BottomNav({ currentPath, onLogout, profile, onMoreClick }) {
  const navigate = useNavigate()
  const role = profile?.role || ROLE.PETUGAS
  const groups = MENU_GROUPS[role] || []
  const utamaItems = (groups.find((g) => g.key === 'utama')?.items || [])
    .map((key) => MENU_ITEMS[key])
    .filter(Boolean)

  return (
    <nav className="no-print fixed bottom-0 left-0 w-full z-50 flex justify-around items-center px-2 py-3 pb-safe bg-surface border-t border-outline-variant shadow-lg md:hidden">
      {utamaItems.map((item) => (
        <button
          key={item.label}
          onClick={() => navigate(item.path)}
          className={`flex flex-col items-center justify-center px-4 py-1 rounded-xl active:scale-95 transition-transform ${
            currentPath === item.path
              ? 'bg-secondary-container text-on-secondary-container'
              : 'text-on-surface-variant hover:bg-surface-container-high'
          }`}
        >
          <span className="material-symbols-outlined" style={{ fontVariationSettings: currentPath === item.path ? "'FILL' 1" : '' }}>
            {item.icon}
          </span>
          <span className="font-label-sm text-label-sm mt-1">{item.label}</span>
        </button>
      ))}
      <button
        onClick={onMoreClick}
        className="flex flex-col items-center justify-center px-4 py-1 rounded-xl active:scale-95 transition-transform text-on-surface-variant hover:bg-surface-container-high"
      >
        <span className="material-symbols-outlined">more_horiz</span>
        <span className="font-label-sm text-label-sm mt-1">More</span>
      </button>
    </nav>
  )
}

function IdleWarningModal({ remainingSeconds, onStay, onLogout }) {
  const minutes = Math.ceil(remainingSeconds / 1000)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>
      <div className="relative bg-surface-container-lowest rounded-xl shadow-xl border border-outline-variant w-full max-w-sm p-6">
        <div className="flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-full bg-secondary-container flex items-center justify-center text-on-secondary-container">
            <span className="material-symbols-outlined text-[24px]">timer</span>
          </div>
          <div>
            <h3 className="font-h3 text-h3 text-on-surface mb-1">Sesi Akan Berakhir</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Anda akan logout otomatis dalam <strong>{minutes}</strong> detik karena tidak ada aktivitas.
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onLogout}
            className="px-4 py-2 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-high transition-colors font-body-md"
          >
            Logout
          </button>
          <button
            onClick={onStay}
            className="px-6 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-container transition-colors font-label-md font-semibold"
          >
            Tetap Login
          </button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const location = useLocation()
  const currentPath = location.pathname
  const { session, loading, signOut, showWarning, remainingMs, resetIdle, profile } = useAuth()
  const navigate = useNavigate()
  const [showMore, setShowMore] = useState(false)
  const [mosque, setMosque] = useState(null)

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
        if (data.logo_url) {
          document.querySelectorAll("link[rel='icon'], link[rel='apple-touch-icon']").forEach((el) => {
            el.setAttribute('href', data.logo_url)
          })
        }
      })
    return () => {
      active = false
    }
  }, [session])

  if (loading) {
    return (
      <div className="bg-surface text-on-surface font-body-md antialiased min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="font-body-md text-on-surface-variant">Memuat...</p>
        </div>
      </div>
    )
  }

  if (!session && currentPath !== '/login') {
    return <Navigate to="/login" replace />
  }

  if (session && currentPath === '/login') {
    return <Navigate to="/" replace />
  }

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  const role = profile?.role || ROLE.PETUGAS
  const allowedPaths = new Set(ACCESS[role]?.menu || [])

  const isAllowed = (path) => {
    if (!session) return false
    if (role === ROLE.SUPER_ADMIN) return true
    if (path === '/profil' || path === '/akun') return true
    return allowedPaths.has(path.replace('/', '')) || allowedPaths.has(path)
  }

  const KNOWN_PATHS = new Set([
    '/',
    '/login',
    '/laporan',
    '/cetak-laporan',
    '/cetak-detail',
    '/cetak-presensi-harian',
    '/presensi',
    '/profil',
    '/akun',
    '/rekap',
    '/audit-log',
    '/biaya-transport',
    '/jadwal',
    '/jadwal-saya',
    '/konfirmasi-izin',
    '/presensi-saya',
  ])
  const routeAccessMap = {
    '/laporan': '/laporan',
    '/cetak-laporan': '/laporan',
    '/cetak-detail': '/laporan',
    '/cetak-presensi-harian': '/laporan',
    '/presensi': '/presensi',
    '/profil': '/profil',
    '/akun': '/akun',
    '/rekap': '/rekap',
    '/audit-log': '/audit-log',
    '/biaya-transport': '/transport',
    '/jadwal': '/jadwal',
    '/jadwal-saya': '/jadwal-saya',
    '/konfirmasi-izin': '/izin',
    '/presensi-saya': '/presensi-saya',
  }
  const isUnknownRoute = !KNOWN_PATHS.has(currentPath)
  const isForbiddenRoute =
    session &&
    KNOWN_PATHS.has(currentPath) &&
    currentPath !== '/' &&
    currentPath !== '/login' &&
    routeAccessMap[currentPath] &&
    !isAllowed(routeAccessMap[currentPath])
  const isCetakLaporan =
    currentPath === '/cetak-laporan' ||
    currentPath === '/cetak-detail' ||
    currentPath === '/cetak-presensi-harian'

  const showShell = session && !isCetakLaporan

  return (
    <div className={`bg-surface text-on-surface font-body-md antialiased min-h-screen ${showShell ? 'flex flex-col md:flex-row pb-24 md:pb-0' : 'flex flex-col'}`}>
      {showShell && (
        <>
          <Sidebar currentPath={currentPath} onLogout={handleLogout} profile={profile} mosque={mosque} />
          <MobileTopBar profile={profile} mosque={mosque} />
        </>
      )}
      <main className="flex-1 min-w-0">
        <Suspense fallback={<PageFallback />}>
        {currentPath === '/login' && <LoginPage />}
        {currentPath === '/laporan' && isAllowed('/laporan') && <LaporanGaji />}
        {currentPath === '/cetak-laporan' && isAllowed('/laporan') && <CetakLaporanGaji />}
        {currentPath === '/cetak-detail' && isAllowed('/laporan') && <CetakDetailLaporanGaji />}
        {currentPath === '/cetak-presensi-harian' && isAllowed('/laporan') && <CetakPresensiHarian />}
        {currentPath === '/presensi' && isAllowed('/presensi') && <AttendancePage />}
        {currentPath === '/profil' && (role === ROLE.SUPER_ADMIN ? <UserManagement /> : <MyProfile />)}
        {currentPath === '/akun' && session && <MyProfile />}
        {currentPath === '/rekap' && isAllowed('/rekap') && <RekapKehadiranSaya />}
        {currentPath === '/audit-log' && isAllowed('/audit-log') && <AuditLog />}
        {currentPath === '/biaya-transport' && isAllowed('/transport') && <BiayaTransport />}
        {currentPath === '/jadwal' && isAllowed('/jadwal') && <JadwalPerBulan />}
        {currentPath === '/jadwal-saya' && isAllowed('/jadwal-saya') && <JadwalSaya />}
        {currentPath === '/konfirmasi-izin' && isAllowed('/izin') && <KonfirmasiIzin />}
        {currentPath === '/presensi-saya' && isAllowed('/presensi-saya') && <PresensiSaya />}
        {currentPath === '/' && <HomePage />}
        {(isUnknownRoute || isForbiddenRoute) && (
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter py-16 text-center">
            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 max-w-md mx-auto shadow-sm">
              <span className="material-symbols-outlined text-5xl text-primary mb-3">
                {isForbiddenRoute ? 'lock' : 'explore_off'}
              </span>
              <h1 className="font-h2 text-h2 text-on-surface mb-2">
                {isForbiddenRoute ? 'Akses Ditolak' : 'Halaman Tidak Ditemukan'}
              </h1>
              <p className="font-body-sm text-body-sm text-on-surface-variant mb-6">
                {isForbiddenRoute
                  ? 'Akun Anda tidak memiliki izin untuk membuka halaman ini.'
                  : 'Alamat halaman yang Anda buka tidak tersedia.'}
              </p>
              <button
                onClick={() => navigate('/')}
                className="bg-primary text-on-primary hover:bg-primary-container transition-colors px-6 py-2.5 rounded-lg font-label-md font-semibold"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        )}
        </Suspense>
      </main>
      {session && !isCetakLaporan && (
        <>
          <BottomNav currentPath={currentPath} onLogout={handleLogout} profile={profile} onMoreClick={() => setShowMore(true)} />
          <MoreMenu isOpen={showMore} onClose={() => setShowMore(false)} currentPath={currentPath} onLogout={handleLogout} profile={profile} />
        </>
      )}
      {showWarning && !isCetakLaporan && (
        <IdleWarningModal
          remainingSeconds={remainingMs}
          onStay={resetIdle}
          onLogout={handleLogout}
        />
      )}
      {!isCetakLaporan && <InstallAppBanner logoSrc={mosque?.logo_url} />}
    </div>
  )
}
