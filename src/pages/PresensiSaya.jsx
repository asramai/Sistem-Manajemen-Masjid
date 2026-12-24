import React, { useState, useEffect, useMemo } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { useToast } from '../contexts/ToastContext'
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

function getPrayerOrder(tanggal, rows = []) {
  const names = new Set(rows.map((r) => r.nama_sholat))
  const isFriday = parseLocalDate(tanggal).getDay() === 5
  if (isFriday) {
    return FRIDAY_PRAYERS.map((name) => (name === 'Jumat' && !names.has('Jumat') && names.has('Dzuhur') ? 'Dzuhur' : name))
  }
  return REGULAR_PRAYERS
}

export default function PresensiSaya() {
  const { profile, session } = useAuth()
  const toast = useToast()
  const [petugas, setPetugas] = useState(null)
  const [jadwalHariIni, setJadwalHariIni] = useState([])
  const [jadwalMap, setJadwalMap] = useState({})
  const [presensiList, setPresensiList] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingPrayer, setSavingPrayer] = useState(null)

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
    if (session?.user?.id) {
      fetchData()
    }
  }, [session])

  const fetchData = async () => {
    if (!session?.user?.id) return
    setLoading(true)

    let { data: petugasData } = await supabase
      .from('petugas')
      .select('*')
      .eq('auth_user_id', session.user.id)
      .maybeSingle()

    if (!petugasData && profile?.nama) {
      const { data: byName } = await supabase
        .from('petugas')
        .select('*')
        .ilike('nama', profile.nama)
        .limit(1)
        .maybeSingle()
      petugasData = byName || null
    }

    setPetugas(petugasData)

    const queries = [
      supabase.from('jadwal_bulanan').select('*').eq('tanggal', today),
      supabase.from('jadwal').select('*').order('id'),
    ]
    if (petugasData?.id) {
      queries.push(
        supabase.from('presensi').select('*').eq('petugas_id', petugasData.id).eq('tanggal', today)
      )
    }

    const [jadwalBulananRes, jadwalRes, presensiRes] = await Promise.all(queries)
    const jadwalList = Array.isArray(jadwalRes.data) ? jadwalRes.data : []
    const jadwalBulananList = Array.isArray(jadwalBulananRes.data) ? jadwalBulananRes.data : []

    const jadwalMapLocal = {}
    jadwalList.forEach((j) => {
      if (!jadwalMapLocal[j.nama_sholat]) {
        jadwalMapLocal[j.nama_sholat] = j
      }
    })
    setJadwalMap(jadwalMapLocal)
    setJadwalHariIni(jadwalBulananList)
    setPresensiList(Array.isArray(presensiRes?.data) ? presensiRes.data : [])
    setLoading(false)
  }

  const getMyRoleInfo = (jadwal) => {
    if (!petugas?.id || !jadwal) return { role: null, label: null }
    if (jadwal.imam_utama_id === petugas.id) return { role: 'imam', label: 'Imam Utama' }
    if (jadwal.imam_cadangan_id === petugas.id) return { role: 'imam', label: 'Imam Cadangan' }
    if (jadwal.muadzin_utama_id === petugas.id) return { role: 'muadzin', label: 'Muadzin Utama' }
    if (jadwal.muadzin_cadangan_id === petugas.id) return { role: 'muadzin', label: 'Muadzin Cadangan' }
    return { role: null, label: null }
  }

  const getStatusForPrayer = (namaSholat) => {
    const jadwalId = jadwalMap[namaSholat]?.id
    if (!jadwalId || !petugas?.id) return null
    return presensiList.find((p) => p.jadwal_id === jadwalId && p.petugas_id === petugas.id)?.status || null
  }

  const prayerSlots = useMemo(() => {
    const order = getPrayerOrder(today, jadwalHariIni)
    const byName = {}
    jadwalHariIni.forEach((j) => {
      byName[j.nama_sholat] = j
    })
    return order.map((namaSholat) => {
      const jadwal = byName[namaSholat] || null
      const roleInfo = getMyRoleInfo(jadwal)
      const status = getStatusForPrayer(namaSholat)
      return {
        namaSholat,
        jadwal,
        role: roleInfo.role,
        roleLabel: roleInfo.label,
        assigned: Boolean(roleInfo.role),
        status,
      }
    })
  }, [today, jadwalHariIni, jadwalMap, presensiList, petugas])

  const summary = useMemo(() => {
    const assigned = prayerSlots.filter((s) => s.assigned || s.status).length
    const hadir = prayerSlots.filter((s) => s.status === 'hadir').length
    const pending = prayerSlots.filter((s) => s.status === 'pending').length
    return { assigned, hadir, pending, belum: Math.max(0, assigned - hadir - pending) }
  }, [prayerSlots])

  const handlePresensi = async (slot) => {
    if (!petugas?.id) {
      toast.addToast('Data petugas tidak ditemukan. Hubungi admin.', 'error')
      return
    }
    if (!slot.role || !slot.jadwal) {
      toast.addToast('Anda tidak memiliki jadwal untuk waktu sholat ini.', 'error')
      return
    }
    if (slot.status === 'hadir') {
      toast.addToast('Anda sudah melakukan presensi untuk waktu sholat ini.', 'warning')
      return
    }
    if (slot.status === 'pending') {
      toast.addToast('Anda sudah mengajukan presensi dan menunggu validasi admin.', 'warning')
      return
    }

    const jadwalId = jadwalMap[slot.namaSholat]?.id
    if (!jadwalId) {
      toast.addToast('Data jadwal tidak ditemukan. Hubungi admin.', 'error')
      return
    }

    setSavingPrayer(slot.namaSholat)

    try {
      const { data: currentAssignment } = await supabase
        .from('jadwal_bulanan')
        .select('*')
        .eq('tanggal', today)
        .eq('nama_sholat', slot.namaSholat)
        .maybeSingle()

      if (
        !currentAssignment ||
        !(
          currentAssignment.imam_utama_id === petugas.id ||
          currentAssignment.imam_cadangan_id === petugas.id ||
          currentAssignment.muadzin_utama_id === petugas.id ||
          currentAssignment.muadzin_cadangan_id === petugas.id
        )
      ) {
        toast.addToast('Anda tidak lagi memiliki jadwal untuk waktu sholat ini. Hubungi admin.', 'error')
        return
      }

      const { data: existing } = await supabase
        .from('presensi')
        .select('id, status')
        .eq('petugas_id', petugas.id)
        .eq('jadwal_id', jadwalId)
        .eq('tanggal', today)
        .limit(1)
        .maybeSingle()

      if (existing) {
        toast.addToast('Presensi untuk waktu sholat ini sudah tercatat.', 'warning')
        fetchData()
        return
      }

      const { error } = await supabase.from('presensi').insert({
        petugas_id: petugas.id,
        jadwal_id: jadwalId,
        tanggal: today,
        status: 'pending',
        peran: slot.role,
      })

      if (error) {
        if (error.code === '23505') {
          toast.addToast('Presensi untuk waktu sholat ini sudah tercatat.', 'warning')
        } else {
          toast.addToast('Gagal presensi: ' + (error.message || 'Terjadi kesalahan'), 'error')
        }
        return
      }

      toast.addToast(`Presensi ${slot.namaSholat} terkirim! Menunggu validasi admin.`, 'success')
      fetchData()
    } catch (err) {
      toast.addToast('Gagal presensi: ' + (err.message || err), 'error')
    } finally {
      setSavingPrayer(null)
    }
  }

  if (loading) {
    return (
      <div className="max-w-container-max mx-auto px-4 md:px-gutter py-12 flex items-center justify-center min-h-[300px]">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  if (!petugas) {
    return (
      <div className="max-w-container-max mx-auto px-4 md:px-gutter py-12">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-10 text-center shadow-sm">
          <span className="material-symbols-outlined text-5xl text-on-surface-variant/60 mb-3">person_off</span>
          <p className="font-body-md text-on-surface-variant">
            Data petugas tidak ditemukan. Hubungi admin untuk menghubungkan akun Anda dengan data petugas.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="ambient-bg flex-grow min-h-full">
      <div className="max-w-container-max mx-auto px-4 md:px-gutter pt-6 md:pt-8 pb-12 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-h1 text-h1 text-on-surface mb-1">Presensi Saya</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-primary">today</span>
              {todayLabel}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 bg-surface-container-lowest border border-outline-variant/60 rounded-xl px-4 py-2 shadow-sm text-xs font-semibold text-on-surface self-start sm:self-auto">
            <span className="material-symbols-outlined text-[18px] text-emerald-600" style={{ fontVariationSettings: "'FILL' 1" }}>task_alt</span>
            {summary.hadir}/{summary.assigned} selesai
            {summary.pending > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{summary.pending} pending</span>
            )}
          </div>
        </div>

        {/* 5 Prayer Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {prayerSlots.map((slot) => {
            const isSaving = savingPrayer === slot.namaSholat
            let cardClass = 'bg-surface-container-low/60 border-outline-variant/40 opacity-80'
            let badgeClass = 'bg-surface-container text-on-surface-variant/70'
            let badgeText = 'Tidak Bertugas'
            let iconWrapClass = 'bg-surface-container-high text-on-surface-variant/60'

            if (slot.status === 'hadir') {
              cardClass = 'bg-emerald-50/80 border-emerald-200 shadow-sm'
              badgeClass = 'bg-emerald-100 text-emerald-800'
              badgeText = 'Selesai'
              iconWrapClass = 'bg-emerald-100 text-emerald-700'
            } else if (slot.status === 'pending') {
              cardClass = 'bg-amber-50/80 border-amber-200 shadow-sm'
              badgeClass = 'bg-amber-100 text-amber-800'
              badgeText = 'Menunggu Validasi'
              iconWrapClass = 'bg-amber-100 text-amber-700'
            } else if (slot.status === 'izin') {
              cardClass = 'bg-sky-50/80 border-sky-200 shadow-sm'
              badgeClass = 'bg-sky-100 text-sky-800'
              badgeText = 'Izin'
              iconWrapClass = 'bg-sky-100 text-sky-700'
            } else if (slot.status === 'alpha') {
              cardClass = 'bg-rose-50/80 border-rose-200 shadow-sm'
              badgeClass = 'bg-rose-100 text-rose-800'
              badgeText = 'Alpha'
              iconWrapClass = 'bg-rose-100 text-rose-700'
            } else if (slot.assigned) {
              cardClass = 'bg-surface-container-lowest border-primary/30 shadow-sm hover:shadow-md'
              badgeClass = 'bg-primary/10 text-primary'
              badgeText = 'Belum Presensi'
              iconWrapClass = 'bg-primary/10 text-primary'
            }

            return (
              <div
                key={slot.namaSholat}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${cardClass}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconWrapClass}`}>
                      <span className="material-symbols-outlined text-[22px]">
                        {PRAYER_ICONS[slot.namaSholat] || 'schedule'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-semibold text-base text-on-surface">{slot.namaSholat}</h2>
                      <p className="text-xs text-on-surface-variant truncate">
                        {slot.assigned ? slot.roleLabel : 'Tidak ada jadwal tugas'}
                      </p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${badgeClass}`}>
                    {badgeText}
                  </span>
                </div>

                {slot.assigned && !slot.status && (
                  <button
                    type="button"
                    onClick={() => handlePresensi(slot)}
                    disabled={Boolean(savingPrayer)}
                    className="w-full inline-flex items-center justify-center gap-2 bg-primary-container text-on-primary hover:bg-primary py-2.5 px-4 rounded-xl text-sm font-semibold shadow-sm transition-colors disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {isSaving ? 'hourglass_top' : 'check_circle'}
                    </span>
                    {isSaving ? 'Menyimpan...' : `Presensi ${slot.namaSholat}`}
                  </button>
                )}

                {slot.status === 'hadir' && (
                  <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <span className="material-symbols-outlined text-[16px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                    Kehadiran telah tervalidasi.
                  </div>
                )}

                {slot.status === 'pending' && (
                  <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
                    <span className="material-symbols-outlined text-[16px]">hourglass_top</span>
                    Presensi terkirim, menunggu validasi admin.
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
