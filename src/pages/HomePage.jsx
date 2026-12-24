import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { getLocalToday, parseLocalDate } from '../utils/date'

const REGULAR_PRAYERS = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya']
const FRIDAY_PRAYERS = ['Subuh', 'Jumat', 'Ashar', 'Maghrib', 'Isya']

const PRAYER_ICONS = {
  Subuh: 'wb_twilight',
  Dzuhur: 'wb_sunny',
  Jumat: 'mosque',
  Ashar: 'sunny',
  Maghrib: 'nights_stay',
  Isya: 'dark_mode',
}

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  takmir: 'Takmir',
  petugas: 'Petugas',
}

function getPrayerOrder(tanggal, existingRows = []) {
  const names = new Set(existingRows.map((r) => r.nama_sholat))
  const isFriday = parseLocalDate(tanggal).getDay() === 5
  if (isFriday) {
    return FRIDAY_PRAYERS.map((name) => (name === 'Jumat' && !names.has('Jumat') && names.has('Dzuhur') ? 'Dzuhur' : name))
  }
  return REGULAR_PRAYERS
}

function StatCard({ label, value, icon, iconWrapClass, sublabel }) {
  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/60 shadow-sm hover:shadow-md transition-shadow flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{label}</p>
        <p className="text-2xl font-bold text-on-surface mt-1.5 leading-tight">{value}</p>
        {sublabel && <p className="text-xs text-on-surface-variant mt-1">{sublabel}</p>}
      </div>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconWrapClass}`}>
        <span className="material-symbols-outlined text-[22px]">{icon}</span>
      </div>
    </div>
  )
}

function QuickAction({ icon, label, desc, onClick, iconWrapClass = 'bg-primary/10 text-primary' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-surface-container-lowest border border-outline-variant/60 hover:border-primary/40 hover:shadow-md rounded-2xl p-4 flex items-center gap-3.5 text-left transition-all active:scale-[0.98]"
    >
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconWrapClass}`}>
        <span className="material-symbols-outlined text-[22px]">{icon}</span>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-on-surface truncate">{label}</p>
        {desc && <p className="text-xs text-on-surface-variant truncate">{desc}</p>}
      </div>
    </button>
  )
}

export default function HomePage() {
  const { profile, session } = useAuth()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [petugasList, setPetugasList] = useState([])
  const [jadwalBulanan, setJadwalBulanan] = useState([])
  const [presensiList, setPresensiList] = useState([])
  const [izinList, setIzinList] = useState([])
  const [jadwalMap, setJadwalMap] = useState({})
  const [currentPetugasId, setCurrentPetugasId] = useState(null)

  const role = profile?.role || 'petugas'
  const canViewAdminStats = role === 'super_admin' || role === 'admin' || role === 'takmir'
  const showQuickActions = role !== 'takmir'
  const today = useMemo(() => getLocalToday(), [])
  const todayLabel = useMemo(
    () =>
      parseLocalDate(today).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    [today]
  )

  useEffect(() => {
    fetchData()
  }, [])

  useEffect(() => {
    async function fetchCurrentPetugas() {
      if (!session?.user?.id) return
      const { data } = await supabase
        .from('petugas')
        .select('id')
        .eq('auth_user_id', session.user.id)
        .maybeSingle()

      if (data) {
        setCurrentPetugasId(data.id)
      } else if (profile?.nama) {
        const { data: byName } = await supabase
          .from('petugas')
          .select('id')
          .ilike('nama', profile.nama)
          .limit(1)
          .maybeSingle()
        setCurrentPetugasId(byName?.id || null)
      }
    }

    fetchCurrentPetugas()
  }, [session, profile])

  const fetchData = async () => {
    setLoading(true)
    const [petugasResult, jadwalResult, jadwalMasterResult, presensiResult, izinResult] = await Promise.all([
      supabase.from('petugas').select('id, nama, role, is_active').eq('is_active', true).order('nama'),
      supabase.from('jadwal_bulanan').select('*').eq('tanggal', today),
      supabase.from('jadwal').select('id, nama_sholat'),
      supabase.from('presensi').select('id, petugas_id, jadwal_id, tanggal, status, peran').eq('tanggal', today),
      supabase.from('konfirmasi_izin').select('id, petugas_id, status, tanggal').eq('status', 'pending'),
    ])

    setPetugasList(petugasResult.data || [])
    setJadwalBulanan(jadwalResult.data || [])
    setPresensiList(presensiResult.data || [])
    setIzinList(izinResult.data || [])

    const map = {}
    ;(jadwalMasterResult.data || []).forEach((j) => {
      if (!map[j.nama_sholat]) map[j.nama_sholat] = []
      map[j.nama_sholat].push(j.id)
    })
    setJadwalMap(map)
    setLoading(false)
  }

  const prayerOrder = useMemo(() => getPrayerOrder(today, jadwalBulanan), [today, jadwalBulanan])

  const todaySlots = useMemo(() => {
    const byName = {}
    jadwalBulanan.forEach((j) => {
      byName[j.nama_sholat] = j
    })
    return prayerOrder.map((namaSholat) => ({
      namaSholat,
      jadwal: byName[namaSholat] || null,
    }))
  }, [prayerOrder, jadwalBulanan])

  const myPresensi = useMemo(() => {
    if (!currentPetugasId) return []
    return presensiList.filter((pr) => pr.petugas_id === currentPetugasId)
  }, [presensiList, currentPetugasId])

  const myAssignedToday = useMemo(() => {
    if (!currentPetugasId) return []
    return todaySlots.filter(({ jadwal }) => {
      if (!jadwal) return false
      return (
        jadwal.imam_utama_id === currentPetugasId ||
        jadwal.imam_cadangan_id === currentPetugasId ||
        jadwal.muadzin_utama_id === currentPetugasId ||
        jadwal.muadzin_cadangan_id === currentPetugasId
      )
    })
  }, [todaySlots, currentPetugasId])

  const myIzinPending = useMemo(() => {
    if (!currentPetugasId) return 0
    return izinList.filter((i) => i.petugas_id === currentPetugasId).length
  }, [izinList, currentPetugasId])

  const adminStats = useMemo(() => {
    const hadir = presensiList.filter((pr) => pr.status === 'hadir').length
    const pendingPresensi = presensiList.filter((pr) => pr.status === 'pending').length
    const izin = presensiList.filter((pr) => pr.status === 'izin').length
    const alpha = presensiList.filter((pr) => pr.status === 'alpha').length
    return {
      hadir,
      pendingPresensi,
      izin,
      alpha,
      pendingIzin: izinList.length,
      totalPetugas: petugasList.length,
      scheduledCount: todaySlots.filter((s) => Boolean(s.jadwal)).length,
    }
  }, [presensiList, izinList, petugasList.length, todaySlots])

  const getPetugasName = (id) => {
    if (!id) return '-'
    return petugasList.find((pet) => pet.id === id)?.nama || '-'
  }

  const getRoleStatusForAdmin = (jadwal, namaSholat, peran) => {
    if (!jadwal) return { name: '-', status: 'empty', pengganti: null }
    const utamaId = peran === 'imam' ? jadwal.imam_utama_id : jadwal.muadzin_utama_id
    const cadanganId = peran === 'imam' ? jadwal.imam_cadangan_id : jadwal.muadzin_cadangan_id
    const ids = jadwalMap[namaSholat] || []
    const relevant = presensiList.filter((pr) => ids.includes(pr.jadwal_id))

    const match = (pid) => relevant.find((pr) => pr.petugas_id === pid)
    const utamaPr = utamaId ? match(utamaId) : null
    const cadanganPr = cadanganId ? match(cadanganId) : null
    const otherHadir = relevant.find(
      (pr) => pr.peran === peran && pr.status === 'hadir' && pr.petugas_id !== utamaId && pr.petugas_id !== cadanganId
    )

    if (utamaPr?.status === 'hadir') return { name: getPetugasName(utamaId), status: 'hadir', pengganti: null }
    if (cadanganPr?.status === 'hadir') return { name: getPetugasName(cadanganId), status: 'hadir', pengganti: null }
    if (otherHadir) return { name: getPetugasName(utamaId), status: 'pengganti', pengganti: getPetugasName(otherHadir.petugas_id) }
    if (utamaPr?.status === 'pending' || cadanganPr?.status === 'pending') return { name: getPetugasName(utamaId), status: 'pending', pengganti: null }
    if (utamaPr?.status === 'izin') return { name: getPetugasName(utamaId), status: 'izin', pengganti: null }
    if (utamaPr?.status === 'alpha') return { name: getPetugasName(utamaId), status: 'alpha', pengganti: null }
    return { name: getPetugasName(utamaId), status: 'belum', pengganti: null }
  }

  const getMySlotInfo = (jadwal, namaSholat) => {
    if (!currentPetugasId) return { assigned: false, roleText: null, status: null }
    let roleText = null
    if (jadwal) {
      if (jadwal.imam_utama_id === currentPetugasId) roleText = 'Imam Utama'
      else if (jadwal.imam_cadangan_id === currentPetugasId) roleText = 'Imam Cadangan'
      else if (jadwal.muadzin_utama_id === currentPetugasId) roleText = 'Muadzin Utama'
      else if (jadwal.muadzin_cadangan_id === currentPetugasId) roleText = 'Muadzin Cadangan'
    }
    const ids = jadwalMap[namaSholat] || []
    const pr = myPresensi.find((p) => ids.includes(p.jadwal_id))
    return {
      assigned: Boolean(roleText),
      roleText,
      status: pr?.status || null,
    }
  }

  if (loading) {
    return (
      <div className="max-w-container-max mx-auto px-4 md:px-gutter py-12 flex items-center justify-center min-h-[300px]">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  const firstName = profile?.nama?.split(' ')[0] || 'Pengguna'

  return (
    <div className="ambient-bg flex-grow min-h-full">
      <div className="max-w-container-max mx-auto px-4 md:px-gutter pt-6 md:pt-8 pb-12 space-y-6">
        {/* Welcome Hero Banner */}
        <section className="bg-primary-container text-on-primary rounded-2xl p-6 md:p-7 shadow-sm relative overflow-hidden">
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold uppercase tracking-wider mb-2.5">
                <span className="material-symbols-outlined text-[14px]">verified_user</span>
                {ROLE_LABELS[role] || role}
              </div>
              <h1 className="font-h1 text-2xl md:text-3xl font-bold leading-tight">
                Assalamu'alaikum, {firstName}
              </h1>
              <p className="text-sm text-white/80 mt-1 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">today</span>
                {todayLabel}
              </p>
            </div>
            {showQuickActions && (
              <button
                type="button"
                onClick={() => navigate(canViewAdminStats ? '/presensi' : '/presensi-saya')}
                className="inline-flex items-center justify-center gap-2 bg-secondary-container text-on-secondary-container hover:brightness-95 px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-all self-start sm:self-center shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]">fact_check</span>
                {canViewAdminStats ? 'Kelola Presensi' : 'Presensi Sekarang'}
              </button>
            )}
          </div>
          <span className="material-symbols-outlined absolute -right-4 -bottom-6 text-[140px] text-white/[0.06] pointer-events-none select-none">
            mosque
          </span>
        </section>

        {canViewAdminStats ? (
          <>
            {/* Admin Stats */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="Hadir Hari Ini"
                value={adminStats.hadir}
                icon="check_circle"
                iconWrapClass="bg-emerald-100 text-emerald-700"
                sublabel={`${adminStats.izin} izin • ${adminStats.alpha} alpha`}
              />
              <StatCard
                label="Presensi Pending"
                value={adminStats.pendingPresensi}
                icon="hourglass_top"
                iconWrapClass="bg-amber-100 text-amber-700"
                sublabel="Menunggu validasi"
              />
              <StatCard
                label="Jadwal Hari Ini"
                value={`${adminStats.scheduledCount} Waktu`}
                icon="calendar_today"
                iconWrapClass="bg-primary/10 text-primary"
                sublabel={`${adminStats.totalPetugas} petugas aktif`}
              />
              <StatCard
                label="Izin Pending"
                value={adminStats.pendingIzin}
                icon="event_busy"
                iconWrapClass="bg-sky-100 text-sky-700"
                sublabel="Menunggu konfirmasi"
              />
            </section>

            {/* Today's 5 Prayer Cards (Admin) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-h3 text-[18px] font-semibold text-on-surface">Jadwal Sholat Hari Ini</h2>
                <button
                  type="button"
                  onClick={() => navigate('/jadwal')}
                  className="text-sm text-primary hover:underline font-semibold"
                >
                  Lihat Semua →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {todaySlots.map(({ namaSholat, jadwal }) => {
                  const imam = getRoleStatusForAdmin(jadwal, namaSholat, 'imam')
                  const muadzin = getRoleStatusForAdmin(jadwal, namaSholat, 'muadzin')
                  const ids = jadwalMap[namaSholat] || []
                  const hadirCount = presensiList.filter((pr) => ids.includes(pr.jadwal_id) && pr.status === 'hadir').length

                  return (
                    <div
                      key={namaSholat}
                      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/60 shadow-sm p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-bold text-sm text-on-surface">
                          <span className="material-symbols-outlined text-[18px] text-primary">
                            {PRAYER_ICONS[namaSholat] || 'schedule'}
                          </span>
                          {namaSholat}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          hadirCount > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-surface-container-high text-on-surface-variant'
                        }`}>
                          {hadirCount} hadir
                        </span>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-on-surface-variant font-semibold">Imam</p>
                          <p className="font-medium text-on-surface flex items-center gap-1 mt-0.5 truncate">
                            {imam.status === 'hadir' && <span className="material-symbols-outlined text-[14px] text-emerald-600 shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>}
                            <span className="truncate">{imam.pengganti ? `${imam.pengganti} (ganti)` : imam.name}</span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-on-surface-variant font-semibold">Muadzin</p>
                          <p className="font-medium text-on-surface flex items-center gap-1 mt-0.5 truncate">
                            {muadzin.status === 'hadir' && <span className="material-symbols-outlined text-[14px] text-emerald-600 shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>}
                            <span className="truncate">{muadzin.pengganti ? `${muadzin.pengganti} (ganti)` : muadzin.name}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* Quick Actions */}
            {showQuickActions && (
              <section className="space-y-3">
                <h2 className="font-h3 text-[18px] font-semibold text-on-surface">Aksi Cepat</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <QuickAction
                    icon="fact_check"
                    label="Validasi Presensi"
                    desc="Cek & setujui presensi harian"
                    onClick={() => navigate('/presensi')}
                    iconWrapClass="bg-emerald-100 text-emerald-700"
                  />
                  <QuickAction
                    icon="calendar_month"
                    label="Atur Jadwal"
                    desc="Susun jadwal bulanan petugas"
                    onClick={() => navigate('/jadwal')}
                    iconWrapClass="bg-primary/10 text-primary"
                  />
                  <QuickAction
                    icon="event_busy"
                    label="Konfirmasi Izin"
                    desc={`${adminStats.pendingIzin} menunggu persetujuan`}
                    onClick={() => navigate('/konfirmasi-izin')}
                    iconWrapClass="bg-sky-100 text-sky-700"
                  />
                  <QuickAction
                    icon="description"
                    label="Laporan Gaji"
                    desc="Rekap honor & cetak PDF"
                    onClick={() => navigate('/laporan')}
                    iconWrapClass="bg-secondary-container/60 text-on-secondary-container"
                  />
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            {/* Petugas Stats */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <StatCard
                label="Tugas Hari Ini"
                value={`${myAssignedToday.length} Waktu`}
                icon="calendar_today"
                iconWrapClass="bg-primary/10 text-primary"
                sublabel={myAssignedToday.length > 0 ? 'Jadwal sholat Anda hari ini' : 'Tidak ada jadwal tugas hari ini'}
              />
              <StatCard
                label="Sudah Dilaksanakan"
                value={myPresensi.filter((p) => p.status === 'hadir').length}
                icon="check_circle"
                iconWrapClass="bg-emerald-100 text-emerald-700"
                sublabel={`${myPresensi.filter((p) => p.status === 'pending').length} menunggu validasi`}
              />
              <StatCard
                label="Izin Pending"
                value={myIzinPending}
                icon="event_busy"
                iconWrapClass="bg-amber-100 text-amber-700"
                sublabel={myIzinPending > 0 ? 'Menunggu konfirmasi admin' : 'Tidak ada pengajuan izin'}
              />
            </section>

            {/* Today's 5 Prayer Slots (Petugas) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-h3 text-[18px] font-semibold text-on-surface">Jadwal Saya Hari Ini</h2>
                <button
                  type="button"
                  onClick={() => navigate('/jadwal-saya')}
                  className="text-sm text-primary hover:underline font-semibold"
                >
                  Lihat Bulan Ini →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {todaySlots.map(({ namaSholat, jadwal }) => {
                  const info = getMySlotInfo(jadwal, namaSholat)
                  let cardClass = 'bg-surface-container-low/60 border-outline-variant/40 text-on-surface-variant/75'
                  let badge = '-'
                  let badgeClass = 'bg-surface-container text-on-surface-variant/60'
                  let icon = 'remove'
                  let iconColor = 'text-on-surface-variant/40'
                  let fill = 0

                  if (info.status === 'hadir') {
                    cardClass = 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    badge = 'Selesai'
                    badgeClass = 'bg-emerald-100 text-emerald-800'
                    icon = 'check_circle'
                    iconColor = 'text-emerald-600'
                    fill = 1
                  } else if (info.status === 'pending') {
                    cardClass = 'bg-amber-50 border-amber-200 text-amber-900'
                    badge = 'Pending'
                    badgeClass = 'bg-amber-100 text-amber-800'
                    icon = 'hourglass_top'
                    iconColor = 'text-amber-600'
                  } else if (info.status === 'izin') {
                    cardClass = 'bg-sky-50 border-sky-200 text-sky-900'
                    badge = 'Izin'
                    badgeClass = 'bg-sky-100 text-sky-800'
                    icon = 'event_busy'
                    iconColor = 'text-sky-600'
                  } else if (info.status === 'alpha') {
                    cardClass = 'bg-rose-50 border-rose-200 text-rose-900'
                    badge = 'Alpha'
                    badgeClass = 'bg-rose-100 text-rose-800'
                    icon = 'cancel'
                    iconColor = 'text-rose-600'
                    fill = 1
                  } else if (info.assigned) {
                    cardClass = 'bg-surface-container-lowest border-primary/30 text-on-surface shadow-sm'
                    badge = 'Belum Absen'
                    badgeClass = 'bg-primary/10 text-primary'
                    icon = 'schedule'
                    iconColor = 'text-primary'
                  }

                  return (
                    <button
                      type="button"
                      key={namaSholat}
                      onClick={() => info.assigned && navigate('/presensi-saya')}
                      className={`rounded-2xl border p-3.5 text-left flex flex-col justify-between gap-2.5 transition-all ${cardClass} ${
                        info.assigned ? 'hover:shadow-md cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                          <span className="material-symbols-outlined text-[16px] opacity-80">
                            {PRAYER_ICONS[namaSholat] || 'schedule'}
                          </span>
                          {namaSholat}
                        </span>
                        <span
                          className={`material-symbols-outlined text-[18px] ${iconColor}`}
                          style={{ fontVariationSettings: `'FILL' ${fill}` }}
                        >
                          {icon}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${badgeClass}`}>
                          {badge}
                        </span>
                        {info.roleText && (
                          <p className="text-[11px] font-medium truncate opacity-90">{info.roleText}</p>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>

            {/* Quick Actions (Petugas) */}
            <section className="space-y-3">
              <h2 className="font-h3 text-[18px] font-semibold text-on-surface">Aksi Cepat</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <QuickAction
                  icon="calendar_today"
                  label="Jadwal Saya"
                  desc="Lihat tugas 5 waktu sebulan"
                  onClick={() => navigate('/jadwal-saya')}
                  iconWrapClass="bg-primary/10 text-primary"
                />
                <QuickAction
                  icon="event_busy"
                  label="Ajukan Izin"
                  desc="Laporkan bila berhalangan"
                  onClick={() => navigate('/konfirmasi-izin')}
                  iconWrapClass="bg-sky-100 text-sky-700"
                />
                <QuickAction
                  icon="history"
                  label="Rekap & Slip"
                  desc="Riwayat kehadiran & transport"
                  onClick={() => navigate('/rekap')}
                  iconWrapClass="bg-secondary-container/60 text-on-secondary-container"
                />
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
