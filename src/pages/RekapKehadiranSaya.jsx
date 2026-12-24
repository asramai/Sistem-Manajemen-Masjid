import React, { useState, useEffect, useMemo } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { getLocalToday, getMonthRange, parseLocalDate, getYearOptions } from '../utils/date'

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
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

function getPrayerOrder(tanggal, existingMap = {}) {
  const isFriday = parseLocalDate(tanggal).getDay() === 5
  if (isFriday) {
    return FRIDAY_PRAYERS.map((name) => (name === 'Jumat' && !existingMap.Jumat && existingMap.Dzuhur ? 'Dzuhur' : name))
  }
  return REGULAR_PRAYERS
}

function getSlotVisual(status) {
  if (status === 'hadir') {
    return {
      card: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      icon: 'check_circle',
      iconColor: 'text-emerald-600',
      fill: 1,
      badge: 'Hadir',
      badgeClass: 'bg-emerald-100 text-emerald-800',
    }
  }
  if (status === 'pending') {
    return {
      card: 'bg-amber-50 border-amber-200 text-amber-900',
      icon: 'hourglass_top',
      iconColor: 'text-amber-600',
      fill: 0,
      badge: 'Pending',
      badgeClass: 'bg-amber-100 text-amber-800',
    }
  }
  if (status === 'izin') {
    return {
      card: 'bg-sky-50 border-sky-200 text-sky-900',
      icon: 'event_busy',
      iconColor: 'text-sky-600',
      fill: 0,
      badge: 'Izin',
      badgeClass: 'bg-sky-100 text-sky-800',
    }
  }
  if (status === 'alpha') {
    return {
      card: 'bg-rose-50 border-rose-200 text-rose-900',
      icon: 'cancel',
      iconColor: 'text-rose-600',
      fill: 1,
      badge: 'Alpha',
      badgeClass: 'bg-rose-100 text-rose-800',
    }
  }
  return {
    card: 'bg-surface-container-low/50 border-outline-variant/30 text-on-surface-variant/65',
    icon: 'remove',
    iconColor: 'text-on-surface-variant/40',
    fill: 0,
    badge: '-',
    badgeClass: 'bg-surface-container text-on-surface-variant/60',
  }
}

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(value)
}

export default function RekapKehadiranSaya() {
  const { profile, session } = useAuth()
  const currentDate = new Date()
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth())
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear())
  const [dailyHistory, setDailyHistory] = useState([])
  const [petugas, setPetugas] = useState(null)
  const [loading, setLoading] = useState(true)
  const [rekap, setRekap] = useState({
    hadirImam: 0,
    hadirMuadzin: 0,
    izin: 0,
    alpha: 0,
    transportImam: 0,
    transportMuadzin: 0,
    totalTransport: 0,
    gaji: 0,
    totalDiterima: 0,
  })

  const years = useMemo(() => getYearOptions(), [])
  const today = useMemo(() => getLocalToday(), [])

  useEffect(() => {
    if (session?.user?.id) {
      fetchData()
    }
  }, [session, selectedMonth, selectedYear])

  const fetchData = async () => {
    if (!session?.user?.id) return
    setLoading(true)

    const { data: petugasData, error: petugasError } = await supabase
      .from('petugas')
      .select('*')
      .eq('auth_user_id', session.user.id)
      .maybeSingle()

    let petugasResult = petugasData

    if (!petugasResult && profile?.nama) {
      const { data: petugasByName } = await supabase
        .from('petugas')
        .select('*')
        .ilike('nama', profile.nama)
        .limit(1)
        .maybeSingle()

      petugasResult = petugasByName
    }

    if (petugasError) {
      console.error('Error fetching petugas:', petugasError)
      setLoading(false)
      return
    }

    if (!petugasResult) {
      setPetugas(null)
      setDailyHistory([])
      setLoading(false)
      return
    }

    setPetugas(petugasResult)

    const { startDate, endDate } = getMonthRange(selectedYear, selectedMonth)

    const [presensiResult, biayaResult, jadwalBulananResult, jadwalMasterResult] = await Promise.all([
      supabase
        .from('presensi')
        .select('id, status, jadwal_id, tanggal, peran, keterangan')
        .eq('petugas_id', petugasResult.id)
        .gte('tanggal', startDate)
        .lt('tanggal', endDate)
        .order('tanggal', { ascending: false }),
      supabase.from('biaya_transport').select('*'),
      supabase
        .from('jadwal_bulanan')
        .select('*')
        .gte('tanggal', startDate)
        .lt('tanggal', endDate),
      supabase.from('jadwal').select('id, nama_sholat'),
    ])

    if (presensiResult.error) {
      console.error('Error fetching presensi:', presensiResult.error)
      setLoading(false)
      return
    }

    const biayaMap = {}
    ;(biayaResult.data || []).forEach((b) => {
      if (!biayaMap[b.nama_sholat]) biayaMap[b.nama_sholat] = {}
      biayaMap[b.nama_sholat][b.peran] = b.nominal
    })

    const jadwalBulananMap = {}
    ;(jadwalBulananResult.data || []).forEach((j) => {
      if (!jadwalBulananMap[j.tanggal]) jadwalBulananMap[j.tanggal] = {}
      jadwalBulananMap[j.tanggal][j.nama_sholat] = j
    })

    const jadwalMap = {}
    ;(jadwalMasterResult.data || []).forEach((j) => {
      jadwalMap[j.id] = j.nama_sholat
    })

    let hadirImam = 0
    let hadirMuadzin = 0
    let izin = 0
    let alpha = 0
    let transportImam = 0
    let transportMuadzin = 0

    // Group presensi by tanggal -> nama_sholat
    const byDate = {}

    ;(presensiResult.data || []).forEach((pr) => {
      const namaSholat = jadwalMap[pr.jadwal_id] || 'Sholat'
      let peran = pr.peran || null

      if (!peran && pr.status === 'hadir') {
        const jb = jadwalBulananMap[pr.tanggal]?.[namaSholat]
        if (jb) {
          if (jb.muadzin_utama_id === petugasResult.id || jb.muadzin_cadangan_id === petugasResult.id) {
            peran = 'muadzin'
          } else if (jb.imam_utama_id === petugasResult.id || jb.imam_cadangan_id === petugasResult.id) {
            peran = 'imam'
          }
        }
      }

      if (!peran) {
        peran = petugasResult.role === 'imam' ? 'imam' : petugasResult.role === 'muadzin' ? 'muadzin' : null
      }

      let nominal = 0
      if (pr.status === 'hadir') {
        nominal = biayaMap[namaSholat]?.[peran] || 0
        if (peran === 'imam') {
          hadirImam++
          transportImam += nominal
        } else if (peran === 'muadzin') {
          hadirMuadzin++
          transportMuadzin += nominal
        }
      } else if (pr.status === 'izin') {
        izin++
      } else if (pr.status === 'alpha') {
        alpha++
      }

      if (!byDate[pr.tanggal]) byDate[pr.tanggal] = {}
      byDate[pr.tanggal][namaSholat] = {
        status: pr.status,
        peran: peran ? peran.charAt(0).toUpperCase() + peran.slice(1) : null,
        nominal,
        keterangan: pr.keterangan || null,
      }
    })

    const groupedDays = Object.keys(byDate)
      .sort((a, b) => (a < b ? 1 : -1))
      .map((tanggal) => {
        const dayRecords = byDate[tanggal]
        const prayerNames = getPrayerOrder(tanggal, dayRecords)

        const slots = prayerNames.map((namaSholat) => {
          const rec = dayRecords[namaSholat] || null
          return {
            namaSholat,
            status: rec?.status || null,
            peran: rec?.peran || null,
            nominal: rec?.nominal || 0,
            keterangan: rec?.keterangan || null,
          }
        })

        const hadirCount = slots.filter((s) => s.status === 'hadir').length
        const dayTransport = slots.reduce((sum, s) => sum + (s.status === 'hadir' ? s.nominal : 0), 0)

        return {
          tanggal,
          slots,
          hadirCount,
          dayTransport,
        }
      })

    setDailyHistory(groupedDays)

    const totalTransport = transportImam + transportMuadzin
    const gaji =
      petugasResult.tipe_honor === 'per_hadir'
        ? (hadirImam + hadirMuadzin) * (petugasResult.honor_per_hadir || 0)
        : petugasResult.honor_bulanan || 0

    setRekap({
      hadirImam,
      hadirMuadzin,
      izin,
      alpha,
      transportImam,
      transportMuadzin,
      totalTransport,
      gaji,
      totalDiterima: gaji + totalTransport,
    })

    setLoading(false)
  }

  return (
    <div className="ambient-bg flex-grow min-h-full">
      <div className="max-w-container-max mx-auto px-4 md:px-gutter pt-6 md:pt-8 pb-12 space-y-6">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <h1 className="font-h1 text-h1 text-on-surface mb-1">Rekap Kehadiran Saya</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Ringkasan kehadiran per tanggal (5 waktu sholat) dan estimasi honorarium bulan {MONTHS[selectedMonth]} {selectedYear}.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-container transition-colors text-sm font-semibold shadow-sm"
              title="Cetak atau simpan slip transport sebagai PDF"
            >
              <span className="material-symbols-outlined text-[18px]">print</span>
              Cetak Slip
            </button>
            <select
              className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm font-medium text-on-surface shadow-sm"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
            >
              {MONTHS.map((month, index) => (
                <option key={month} value={index}>{month}</option>
              ))}
            </select>
            <select
              className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm font-medium text-on-surface shadow-sm"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
            >
              {years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Profile, Stats & Finance */}
          {petugas ? (
            <div className="lg:col-span-4 space-y-4">
              {/* Profile Summary Card */}
              <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-5 shadow-sm flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-surface-container-high border-2 border-primary/15 overflow-hidden shrink-0">
                  {petugas?.avatar_url ? (
                    <img alt={profile?.nama || 'Avatar'} className="w-full h-full object-cover" src={petugas.avatar_url} />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-secondary font-h3 text-lg">
                      {profile?.nama?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) || 'U'}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold text-on-surface truncate">{profile?.nama || 'Pengguna'}</h2>
                  <span className="mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-secondary-container text-on-secondary-container">
                    {petugas?.role || 'Petugas'}
                  </span>
                </div>
              </div>

              {/* Attendance Stats */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-2.5">
                    <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>mosque</span>
                  </div>
                  <p className="text-2xl font-bold text-on-surface leading-tight">{rekap.hadirImam}</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">Hadir Imam</p>
                </div>
                <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm">
                  <div className="w-8 h-8 rounded-lg bg-secondary/10 text-secondary flex items-center justify-center mb-2.5">
                    <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>record_voice_over</span>
                  </div>
                  <p className="text-2xl font-bold text-on-surface leading-tight">{rekap.hadirMuadzin}</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">Hadir Muadzin</p>
                </div>
                <div className="bg-surface-container-lowest border border-sky-200/70 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-sky-700 font-medium">Izin</p>
                  <p className="text-xl font-bold text-sky-800 mt-0.5">{rekap.izin}</p>
                </div>
                <div className="bg-surface-container-lowest border border-rose-200/70 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-rose-700 font-medium">Alpha</p>
                  <p className="text-xl font-bold text-rose-800 mt-0.5">{rekap.alpha}</p>
                </div>
              </div>

              {/* Financial Summary */}
              <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-5 shadow-sm space-y-3">
                <h3 className="font-semibold text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[20px]">payments</span>
                  Ringkasan Honor & Transport
                </h3>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between items-center">
                    <span className="text-on-surface-variant">Transport Imam</span>
                    <span className="font-medium text-on-surface tabular-nums">{formatCurrency(rekap.transportImam)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-on-surface-variant">Transport Muadzin</span>
                    <span className="font-medium text-on-surface tabular-nums">{formatCurrency(rekap.transportMuadzin)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-on-surface-variant">Total Transport</span>
                    <span className="font-semibold text-on-surface tabular-nums">{formatCurrency(rekap.totalTransport)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-on-surface-variant">Gaji Pokok</span>
                    <span className="font-semibold text-on-surface tabular-nums">{formatCurrency(rekap.gaji)}</span>
                  </div>
                  <div className="border-t border-outline-variant/60 pt-3 flex justify-between items-center">
                    <span className="font-semibold text-on-surface">Total Diterima</span>
                    <span className="text-lg font-bold text-primary tabular-nums">{formatCurrency(rekap.totalDiterima)}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-4">
              <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-8 text-center shadow-sm">
                <span className="material-symbols-outlined text-4xl text-on-surface-variant mb-3">person_off</span>
                <p className="text-sm text-on-surface-variant">
                  Data petugas tidak ditemukan. Hubungi admin untuk menghubungkan akun Anda dengan data petugas.
                </p>
              </div>
            </div>
          )}

          {/* Right Column: Daily Grouped 5-Prayer History */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-h3 text-[18px] font-semibold text-on-surface">Riwayat Kehadiran Per Tanggal</h2>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-on-surface-variant">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Hadir</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Pending</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-500"></span> Izin</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Alpha</span>
              </div>
            </div>

            {loading ? (
              <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-12 flex items-center justify-center shadow-sm">
                <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : dailyHistory.length === 0 ? (
              <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-10 text-center shadow-sm">
                <span className="material-symbols-outlined text-5xl text-on-surface-variant/60 mb-3">history</span>
                <p className="text-sm text-on-surface-variant">Belum ada data kehadiran untuk bulan ini.</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {dailyHistory.map((group) => {
                  const dateObj = parseLocalDate(group.tanggal)
                  const dayNum = dateObj.getDate()
                  const monthShort = dateObj.toLocaleString('id-ID', { month: 'short' })
                  const dayName = dateObj.toLocaleString('id-ID', { weekday: 'long' })
                  const isToday = group.tanggal === today

                  return (
                    <section
                      key={group.tanggal}
                      className={`bg-surface-container-lowest rounded-2xl border shadow-sm overflow-hidden break-inside-avoid ${
                        isToday ? 'border-primary ring-1 ring-primary/20' : 'border-outline-variant/60'
                      }`}
                    >
                      {/* Day Header */}
                      <div className={`px-4 py-3 flex items-center justify-between gap-3 border-b ${
                        isToday ? 'bg-primary/[0.04] border-primary/15' : 'bg-surface-bright border-outline-variant/40'
                      }`}>
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 ${
                            isToday ? 'bg-primary-container text-on-primary' : 'bg-surface-container-high text-primary'
                          }`}>
                            <span className="font-bold text-base leading-none">{dayNum}</span>
                            <span className="text-[9px] uppercase font-semibold tracking-wider mt-0.5">{monthShort}</span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-semibold text-sm text-on-surface">{dayName}</h3>
                              {isToday && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-secondary-container text-on-secondary-container">
                                  Hari Ini
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant">
                              {dayNum} {MONTHS[dateObj.getMonth()]} {dateObj.getFullYear()}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap justify-end shrink-0">
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                            {group.hadirCount} hadir
                          </span>
                          {group.dayTransport > 0 && (
                            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary tabular-nums">
                              {formatCurrency(group.dayTransport)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 5 Prayer Slots */}
                      <div className="p-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {group.slots.map((slot) => {
                          const visual = getSlotVisual(slot.status)
                          return (
                            <div
                              key={slot.namaSholat}
                              className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${visual.card}`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-flex items-center gap-1 text-xs font-bold">
                                  <span className="material-symbols-outlined text-[15px] opacity-80">
                                    {PRAYER_ICONS[slot.namaSholat] || 'schedule'}
                                  </span>
                                  {slot.namaSholat}
                                </span>
                                <span
                                  className={`material-symbols-outlined text-[16px] ${visual.iconColor}`}
                                  style={{ fontVariationSettings: `'FILL' ${visual.fill}` }}
                                >
                                  {visual.icon}
                                </span>
                              </div>
                              <div className="space-y-1">
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${visual.badgeClass}`}>
                                  {visual.badge}
                                </span>
                                {slot.peran && (
                                  <p className="text-[11px] font-medium truncate opacity-90">{slot.peran}</p>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </section>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
