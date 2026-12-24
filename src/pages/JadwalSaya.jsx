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

function getAssignedRole(record, petugasId) {
  if (!record || !petugasId) return null
  const roles = []
  if (record.imam_utama_id === petugasId) roles.push('Imam Utama')
  if (record.imam_cadangan_id === petugasId) roles.push('Imam Cadangan')
  if (record.muadzin_utama_id === petugasId) roles.push('Muadzin Utama')
  if (record.muadzin_cadangan_id === petugasId) roles.push('Muadzin Cadangan')
  return roles.length > 0 ? roles.join(', ') : null
}

function getSlotVisual(presensiStatus, isAssigned) {
  if (presensiStatus === 'hadir') {
    return {
      card: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      icon: 'check_circle',
      iconColor: 'text-emerald-600',
      fill: 1,
      badge: 'Selesai',
      badgeClass: 'bg-emerald-100 text-emerald-800',
    }
  }
  if (presensiStatus === 'pending') {
    return {
      card: 'bg-amber-50 border-amber-200 text-amber-900',
      icon: 'hourglass_top',
      iconColor: 'text-amber-600',
      fill: 0,
      badge: 'Pending',
      badgeClass: 'bg-amber-100 text-amber-800',
    }
  }
  if (presensiStatus === 'izin') {
    return {
      card: 'bg-sky-50 border-sky-200 text-sky-900',
      icon: 'event_busy',
      iconColor: 'text-sky-600',
      fill: 0,
      badge: 'Izin',
      badgeClass: 'bg-sky-100 text-sky-800',
    }
  }
  if (presensiStatus === 'alpha') {
    return {
      card: 'bg-rose-50 border-rose-200 text-rose-900',
      icon: 'cancel',
      iconColor: 'text-rose-600',
      fill: 1,
      badge: 'Alpha',
      badgeClass: 'bg-rose-100 text-rose-800',
    }
  }
  if (isAssigned) {
    return {
      card: 'bg-primary/[0.04] border-primary/25 text-on-surface',
      icon: 'schedule',
      iconColor: 'text-primary',
      fill: 0,
      badge: 'Belum',
      badgeClass: 'bg-primary/10 text-primary',
    }
  }
  return {
    card: 'bg-surface-container-low/50 border-outline-variant/30 text-on-surface-variant/70',
    icon: 'remove',
    iconColor: 'text-on-surface-variant/40',
    fill: 0,
    badge: '-',
    badgeClass: 'bg-surface-container text-on-surface-variant/60',
  }
}

export default function JadwalSaya() {
  const { profile, session } = useAuth()
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth())
  const [filterAssigned, setFilterAssigned] = useState(true)
  const [dailyGroups, setDailyGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [petugasFound, setPetugasFound] = useState(true)

  const yearOptions = useMemo(() => getYearOptions(), [])
  const today = useMemo(() => getLocalToday(), [])

  useEffect(() => {
    if (session?.user?.id) {
      fetchJadwal()
    }
  }, [session, selectedYear, selectedMonth])

  const fetchJadwal = async () => {
    if (!session?.user?.id) return
    setLoading(true)

    const { startDate, endDate } = getMonthRange(selectedYear, selectedMonth)

    let { data: petugasData } = await supabase
      .from('petugas')
      .select('id')
      .eq('auth_user_id', session.user.id)
      .maybeSingle()

    let petugasId = petugasData?.id || null

    if (!petugasId && profile?.nama) {
      const { data: petugasByName } = await supabase
        .from('petugas')
        .select('id')
        .ilike('nama', profile.nama)
        .limit(1)
        .maybeSingle()
      petugasId = petugasByName?.id || null
    }

    if (!petugasId) {
      setPetugasFound(false)
      setDailyGroups([])
      setLoading(false)
      return
    }

    setPetugasFound(true)

    const [jadwalBulananRes, jadwalMasterRes, presensiRes] = await Promise.all([
      supabase
        .from('jadwal_bulanan')
        .select('*')
        .gte('tanggal', startDate)
        .lt('tanggal', endDate)
        .order('tanggal', { ascending: true }),
      supabase.from('jadwal').select('id, nama_sholat'),
      supabase
        .from('presensi')
        .select('id, jadwal_id, tanggal, status, peran')
        .eq('petugas_id', petugasId)
        .gte('tanggal', startDate)
        .lt('tanggal', endDate),
    ])

    const jadwalNameById = {}
    ;(jadwalMasterRes.data || []).forEach((j) => {
      jadwalNameById[j.id] = j.nama_sholat
    })

    // Map presensi[tanggal][nama_sholat] = record
    const presensiMap = {}
    ;(presensiRes.data || []).forEach((pr) => {
      const namaSholat = jadwalNameById[pr.jadwal_id]
      if (!namaSholat) return
      if (!presensiMap[pr.tanggal]) presensiMap[pr.tanggal] = {}
      presensiMap[pr.tanggal][namaSholat] = pr
    })

    // Group jadwal_bulanan by tanggal
    const byDate = {}
    ;(jadwalBulananRes.data || []).forEach((row) => {
      if (!byDate[row.tanggal]) byDate[row.tanggal] = {}
      byDate[row.tanggal][row.nama_sholat] = row
    })

    // Include any date that appears in presensi even if absent from jadwal_bulanan
    Object.keys(presensiMap).forEach((tgl) => {
      if (!byDate[tgl]) byDate[tgl] = {}
    })

    const groups = Object.keys(byDate)
      .sort()
      .map((tanggal) => {
        const dayJadwal = byDate[tanggal]
        const dayPresensi = presensiMap[tanggal] || {}
        const prayerNames = getPrayerOrder(tanggal, dayJadwal)

        const slots = prayerNames.map((namaSholat) => {
          const jb = dayJadwal[namaSholat] || null
          const pr = dayPresensi[namaSholat] || null
          const roleLabel = getAssignedRole(jb, petugasId)
          const isAssigned = Boolean(roleLabel)
          return {
            namaSholat,
            roleLabel,
            isAssigned,
            status: pr?.status || null,
            presensiPeran: pr?.peran || null,
          }
        })

        const assignedCount = slots.filter((s) => s.isAssigned || s.status).length
        const doneCount = slots.filter((s) => s.status === 'hadir').length
        const pendingCount = slots.filter((s) => s.status === 'pending').length

        return {
          tanggal,
          slots,
          assignedCount,
          doneCount,
          pendingCount,
          hasActivity: assignedCount > 0,
        }
      })

    setDailyGroups(groups)
    setLoading(false)
  }

  const summary = useMemo(() => {
    let totalTugas = 0
    let selesai = 0
    let pending = 0
    let izinAlpha = 0

    dailyGroups.forEach((g) => {
      g.slots.forEach((s) => {
        if (s.isAssigned || s.status) totalTugas++
        if (s.status === 'hadir') selesai++
        else if (s.status === 'pending') pending++
        else if (s.status === 'izin' || s.status === 'alpha') izinAlpha++
      })
    })

    const belum = Math.max(0, totalTugas - selesai - pending - izinAlpha)
    return { totalTugas, selesai, pending, belum }
  }, [dailyGroups])

  const visibleGroups = useMemo(() => {
    if (!filterAssigned) return dailyGroups
    return dailyGroups.filter((g) => g.hasActivity)
  }, [dailyGroups, filterAssigned])

  return (
    <div className="ambient-bg flex-grow min-h-full">
      <div className="max-w-container-max mx-auto px-4 md:px-gutter pt-6 md:pt-8 pb-12 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <h1 className="font-h1 text-h1 text-on-surface mb-1">Jadwal Saya</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Jadwal 5 waktu sholat per tanggal beserta status pelaksanaan presensi Anda.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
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
              {yearOptions.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Strip */}
        {!loading && petugasFound && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined">calendar_month</span>
              </div>
              <div>
                <p className="text-xl font-bold text-on-surface leading-tight">{summary.totalTugas}</p>
                <p className="text-xs text-on-surface-variant">Total Tugas</p>
              </div>
            </div>
            <div className="bg-surface-container-lowest border border-emerald-200/80 rounded-2xl p-4 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
              </div>
              <div>
                <p className="text-xl font-bold text-emerald-700 leading-tight">{summary.selesai}</p>
                <p className="text-xs text-on-surface-variant">Dilaksanakan</p>
              </div>
            </div>
            <div className="bg-surface-container-lowest border border-amber-200/80 rounded-2xl p-4 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined">hourglass_top</span>
              </div>
              <div>
                <p className="text-xl font-bold text-amber-700 leading-tight">{summary.pending}</p>
                <p className="text-xs text-on-surface-variant">Menunggu Validasi</p>
              </div>
            </div>
            <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined">schedule</span>
              </div>
              <div>
                <p className="text-xl font-bold text-on-surface leading-tight">{summary.belum}</p>
                <p className="text-xs text-on-surface-variant">Belum Absen</p>
              </div>
            </div>
          </div>
        )}

        {/* Filter Pills + Legend */}
        {!loading && petugasFound && dailyGroups.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex bg-surface-container-lowest border border-outline-variant/60 p-1 rounded-xl shadow-sm self-start">
              <button
                type="button"
                onClick={() => setFilterAssigned(true)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  filterAssigned
                    ? 'bg-primary-container text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Tanggal Ada Tugas
              </button>
              <button
                type="button"
                onClick={() => setFilterAssigned(false)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  !filterAssigned
                    ? 'bg-primary-container text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Semua Tanggal ({dailyGroups.length})
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-on-surface-variant">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Selesai</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Pending</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-500"></span> Izin</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Alpha</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-primary/40"></span> Belum</span>
            </div>
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center min-h-[260px]">
            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : !petugasFound ? (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-10 text-center shadow-sm">
            <span className="material-symbols-outlined text-5xl text-on-surface-variant/60 mb-3">person_off</span>
            <p className="font-body-md text-on-surface-variant">
              Data petugas belum terhubung dengan akun Anda. Hubungi admin untuk menghubungkannya.
            </p>
          </div>
        ) : visibleGroups.length === 0 ? (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-10 text-center shadow-sm">
            <span className="material-symbols-outlined text-5xl text-on-surface-variant/60 mb-3">calendar_today</span>
            <p className="font-body-md text-on-surface-variant">
              {filterAssigned
                ? 'Tidak ada jadwal tugas untuk Anda pada bulan ini.'
                : 'Belum ada jadwal yang tercatat untuk bulan ini.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleGroups.map((group) => {
              const dateObj = parseLocalDate(group.tanggal)
              const dayNum = dateObj.getDate()
              const monthShort = dateObj.toLocaleString('id-ID', { month: 'short' })
              const dayName = dateObj.toLocaleString('id-ID', { weekday: 'long' })
              const isToday = group.tanggal === today
              const isFriday = dateObj.getDay() === 5

              return (
                <section
                  key={group.tanggal}
                  className={`bg-surface-container-lowest rounded-2xl border shadow-sm overflow-hidden transition-shadow hover:shadow-md ${
                    isToday ? 'border-primary ring-1 ring-primary/20' : 'border-outline-variant/60'
                  }`}
                >
                  {/* Day Header */}
                  <div className={`px-4 py-3.5 flex items-center justify-between gap-3 border-b ${
                    isToday ? 'bg-primary/[0.04] border-primary/15' : 'bg-surface-bright border-outline-variant/40'
                  }`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 shadow-sm ${
                        isToday ? 'bg-primary-container text-on-primary' : 'bg-surface-container-high text-primary'
                      }`}>
                        <span className="font-bold text-lg leading-none">{dayNum}</span>
                        <span className="text-[10px] uppercase font-semibold tracking-wider mt-0.5">{monthShort}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-semibold text-on-surface text-sm sm:text-base">{dayName}</h2>
                          {isToday && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-secondary-container text-on-secondary-container">
                              Hari Ini
                            </span>
                          )}
                          {isFriday && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Jumat
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          {dayNum} {MONTHS[dateObj.getMonth()]} {dateObj.getFullYear()}
                        </p>
                      </div>
                    </div>

                    {group.assignedCount > 0 && (
                      <div className="shrink-0 text-right">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          group.doneCount === group.assignedCount
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-surface-container-high text-on-surface-variant'
                        }`}>
                          <span className="material-symbols-outlined text-[14px]">
                            {group.doneCount === group.assignedCount ? 'task_alt' : 'pending_actions'}
                          </span>
                          {group.doneCount}/{group.assignedCount} selesai
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 5 Prayer Slots */}
                  <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                    {group.slots.map((slot) => {
                      const visual = getSlotVisual(slot.status, slot.isAssigned)
                      const roleText = slot.roleLabel || (slot.presensiPeran ? slot.presensiPeran.charAt(0).toUpperCase() + slot.presensiPeran.slice(1) : null)

                      return (
                        <div
                          key={slot.namaSholat}
                          className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${visual.card}`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide">
                              <span className="material-symbols-outlined text-[16px] opacity-80">
                                {PRAYER_ICONS[slot.namaSholat] || 'schedule'}
                              </span>
                              {slot.namaSholat}
                            </span>
                            <span
                              className={`material-symbols-outlined text-[18px] ${visual.iconColor}`}
                              style={{ fontVariationSettings: `'FILL' ${visual.fill}` }}
                            >
                              {visual.icon}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${visual.badgeClass}`}>
                              {visual.badge}
                            </span>
                            {roleText && (
                              <span className="text-[11px] font-medium truncate opacity-90" title={roleText}>
                                {roleText}
                              </span>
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
  )
}
