import React, { useState, useEffect, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../contexts/ToastContext'
import { getLocalToday, parseLocalDate } from '../utils/date'

const RELAWAN_OPTION = '__relawan__'
const prayers = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya']

function formatDate(date) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

function getInitials(name) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export default function AttendancePage() {
  const toast = useToast()
  const [selectedPrayer, setSelectedPrayer] = useState('Subuh')
  const [selectedDate, setSelectedDate] = useState(() => getLocalToday())
  const [petugas, setPetugas] = useState([])
  const [jadwalList, setJadwalList] = useState([])
  const [jadwalBulanan, setJadwalBulanan] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [penugasan, setPenugasan] = useState({
    muadzin_id: '',
    imam_id: '',
  })
  const [relawanMode, setRelawanMode] = useState({
    muadzin: false,
    imam: false,
  })
  const [addingRelawanFor, setAddingRelawanFor] = useState(null) // 'muadzin' | 'imam' | null
  const [newRelawanName, setNewRelawanName] = useState('')
  const [savingRelawan, setSavingRelawan] = useState(false)
  const [savedPresensi, setSavedPresensi] = useState([])
  const [presensiWarning, setPresensiWarning] = useState('')
  const [pendingPresensi, setPendingPresensi] = useState([])

  const imamList = useMemo(() => petugas.filter((p) => p.role === 'imam'), [petugas])
  const muadzinList = useMemo(() => petugas.filter((p) => p.role === 'muadzin'), [petugas])
  const relawanList = useMemo(() => petugas.filter((p) => p.role === 'relawan'), [petugas])

  const jadwalItem = useMemo(() => jadwalList.find((j) => j.nama_sholat === selectedPrayer), [jadwalList, selectedPrayer])

  useEffect(() => {
    fetchData()
  }, [])

  useEffect(() => {
    if (jadwalItem) {
      fetchAssignment()
      fetchSavedPresensi()
      fetchPendingPresensi()
    }
  }, [selectedDate, selectedPrayer, jadwalItem, petugas])

  const fetchSavedPresensi = async () => {
    if (!jadwalItem) return

    const { data, error } = await supabase
      .from('presensi')
      .select('*')
      .eq('jadwal_id', jadwalItem.id)
      .eq('tanggal', selectedDate)
      .neq('status', 'pending')
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Error fetching saved presensi:', error)
      return
    }

    const enriched = await Promise.all(
      (data || []).map(async (record) => {
        let role = record.peran || null
        let nama = '-'
        let hasAssignment = false

        if (!role) {
          const { data: jadwalBulanan } = await supabase
            .from('jadwal_bulanan')
            .select('*')
            .eq('tanggal', record.tanggal)
            .eq('nama_sholat', selectedPrayer)
            .maybeSingle()

          if (jadwalBulanan) {
            hasAssignment = true
            if (jadwalBulanan.muadzin_utama_id === record.petugas_id) {
              role = 'Muadzin Utama'
              nama = petugas.find((p) => p.id === record.petugas_id)?.nama || '-'
            } else if (jadwalBulanan.muadzin_cadangan_id === record.petugas_id) {
              role = 'Muadzin Cadangan'
              nama = petugas.find((p) => p.id === record.petugas_id)?.nama || '-'
            } else if (jadwalBulanan.imam_utama_id === record.petugas_id) {
              role = 'Imam Utama'
              nama = petugas.find((p) => p.id === record.petugas_id)?.nama || '-'
            } else if (jadwalBulanan.imam_cadangan_id === record.petugas_id) {
              role = 'Imam Cadangan'
              nama = petugas.find((p) => p.id === record.petugas_id)?.nama || '-'
            }
          }

          if (!hasAssignment) {
            const pengganti = petugas.find((p) => p.id === record.petugas_id)
            if (pengganti) {
              nama = pengganti.nama
              role = pengganti.role === 'imam' ? 'Imam' : pengganti.role === 'muadzin' ? 'Muadzin' : 'Petugas'
            }
          }
        } else {
          const pengganti = petugas.find((p) => p.id === record.petugas_id)
          nama = pengganti?.nama || '-'
        }

        const presensiDate = new Date(record.created_at)
        const presensiTime = presensiDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

        return {
          ...record,
          nama,
          role,
          presensiTime,
          hasAssignment,
        }
      })
    )

    const warningCount = enriched.filter((r) => !r.hasAssignment).length
    if (warningCount > 0) {
      setPresensiWarning(`Peringatan: ${warningCount} presensi tanpa penugasan resmi di jadwal bulanan. Data tetap disimpan dan akan dihitung.`)
    } else {
      setPresensiWarning('')
    }

    setSavedPresensi(enriched)
  }

  const fetchPendingPresensi = async () => {
    if (!jadwalItem) return

    const { data, error } = await supabase
      .from('presensi')
      .select('*')
      .eq('tanggal', selectedDate)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Error fetching pending presensi:', error)
      return
    }

    const filtered = (data || []).filter((record) => record.jadwal_id === jadwalItem.id)

    const enriched = await Promise.all(
      filtered.map(async (record) => {
        const pengganti = petugas.find((p) => p.id === record.petugas_id)
        let nama = pengganti?.nama || '-'
        let role = '-'
        if (pengganti) {
          role = pengganti.role === 'imam' ? 'Imam' : pengganti.role === 'muadzin' ? 'Muadzin' : 'Petugas'
        }

        const presensiDate = new Date(record.created_at)
        const presensiTime = presensiDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

        return {
          ...record,
          nama,
          role,
          presensiTime,
        }
      })
    )

    setPendingPresensi(enriched)
  }

  const handleApprove = async (record) => {
    setSaving(true)
    try {
      const { data: adminPresensi } = await supabase
        .from('presensi')
        .select('*')
        .eq('jadwal_id', record.jadwal_id)
        .eq('tanggal', record.tanggal)
        .eq('status', 'hadir')
        .eq('peran', record.peran)
        .neq('petugas_id', record.petugas_id)
        .limit(1)
        .maybeSingle()

      if (adminPresensi) {
        const ganti = confirm(
          `Presensi admin untuk ${record.peran} pada sholat ini sudah ada.\n\nKlik OK untuk mengganti presensi admin dengan presensi petugas ini.\nKlik Cancel untuk menolak presensi petugas.`
        )

        if (!ganti) {
          await supabase.from('presensi').delete().eq('id', record.id)
          toast.addToast('Presensi petugas ditolak.', 'warning')
          fetchPendingPresensi()
          setSaving(false)
          return
        }

        await supabase.from('presensi').delete().eq('id', adminPresensi.id)
      }

      const { error } = await supabase
        .from('presensi')
        .update({ status: 'hadir' })
        .eq('id', record.id)

      if (error) {
        toast.addToast('Gagal menyetujui presensi: ' + error.message, 'error')
        return
      }

      toast.addToast(`Presensi ${record.nama} berhasil disetujui!`, 'success')
      fetchSavedPresensi()
      fetchPendingPresensi()
    } catch (err) {
      toast.addToast('Terjadi kesalahan saat menyetujui presensi', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleReject = async (record) => {
    if (!confirm('Yakin ingin menolak presensi ini? Data akan dihapus.')) return

    setSaving(true)
    try {
      const { error } = await supabase
        .from('presensi')
        .delete()
        .eq('id', record.id)

      if (error) {
        toast.addToast('Gagal menolak presensi: ' + error.message, 'error')
        return
      }

      toast.addToast(`Presensi ${record.nama} berhasil ditolak dan dihapus.`, 'warning')
      fetchPendingPresensi()
    } catch (err) {
      toast.addToast('Terjadi kesalahan saat menolak presensi', 'error')
    } finally {
      setSaving(false)
    }
  }

  const fetchData = async () => {
    setLoading(true)
    const [petugasResult, jadwalResult] = await Promise.all([
      supabase.from('petugas').select('*').eq('is_active', true).order('nama'),
      supabase.from('jadwal').select('*').order('id'),
    ])

    if (petugasResult.error) console.error('Error fetching petugas:', petugasResult.error)
    if (jadwalResult.error) console.error('Error fetching jadwal:', jadwalResult.error)

    setPetugas(petugasResult.data || [])
    setJadwalList(jadwalResult.data || [])
    setLoading(false)
  }

  const fetchAssignment = async () => {
    if (!jadwalItem) return

    const { data, error } = await supabase
      .from('jadwal_bulanan')
      .select('*')
      .eq('tanggal', selectedDate)
      .eq('nama_sholat', selectedPrayer)
      .maybeSingle()

    if (error) {
      console.error('Error fetching assignment:', error)
      return
    }

    setJadwalBulanan(data || null)

    if (data) {
      const mId = data.muadzin_utama_id || ''
      const iId = data.imam_utama_id || ''
      const mObj = petugas.find((p) => p.id === mId)
      const iObj = petugas.find((p) => p.id === iId)
      setPenugasan({
        muadzin_id: mId,
        imam_id: iId,
      })
      setRelawanMode({
        muadzin: mObj?.role === 'relawan',
        imam: iObj?.role === 'relawan',
      })
    } else {
      setPenugasan({
        muadzin_id: '',
        imam_id: '',
      })
      setRelawanMode({
        muadzin: false,
        imam: false,
      })
    }
    setAddingRelawanFor(null)
    setNewRelawanName('')
  }

  const handlePrimarySelect = (roleKey, value) => {
    const field = roleKey === 'muadzin' ? 'muadzin_id' : 'imam_id'
    if (value === RELAWAN_OPTION) {
      setRelawanMode((prev) => ({ ...prev, [roleKey]: true }))
      setPenugasan((prev) => ({ ...prev, [field]: '' }))
      return
    }
    setRelawanMode((prev) => ({ ...prev, [roleKey]: false }))
    if (addingRelawanFor === roleKey) {
      setAddingRelawanFor(null)
      setNewRelawanName('')
    }
    setPenugasan((prev) => ({ ...prev, [field]: value || '' }))
  }

  const handleRelawanSelect = (roleKey, value) => {
    const field = roleKey === 'muadzin' ? 'muadzin_id' : 'imam_id'
    setPenugasan((prev) => ({ ...prev, [field]: value || '' }))
  }

  const handleAddRelawan = async (roleKey) => {
    const nama = newRelawanName.trim()
    if (!nama) {
      toast.addToast('Masukkan nama relawan terlebih dahulu', 'warning')
      return
    }

    setSavingRelawan(true)
    try {
      const { data: inserted, error } = await supabase
        .from('petugas')
        .insert({
          nama,
          role: 'relawan',
          tipe_honor: 'bulanan',
          honor_bulanan: 0,
          honor_per_hadir: 0,
          is_active: true,
        })
        .select('*')
        .single()

      if (error) {
        toast.addToast('Gagal menambahkan relawan: ' + error.message, 'error')
        return
      }

      setPetugas((prev) => [...prev, inserted].sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id')))
      const field = roleKey === 'muadzin' ? 'muadzin_id' : 'imam_id'
      setPenugasan((prev) => ({ ...prev, [field]: inserted.id }))
      setRelawanMode((prev) => ({ ...prev, [roleKey]: true }))
      setNewRelawanName('')
      setAddingRelawanFor(null)
      toast.addToast(`Relawan "${inserted.nama}" berhasil ditambahkan dan dipilih!`, 'success')
    } catch (err) {
      toast.addToast('Terjadi kesalahan saat menambahkan relawan', 'error')
    } finally {
      setSavingRelawan(false)
    }
  }

  const handleSave = async () => {
    if (!jadwalItem) return
    setSaving(true)

    const rawRecords = [
      {
        petugas_id: penugasan.muadzin_id,
        jadwal_id: jadwalItem.id,
        tanggal: selectedDate,
        status: 'hadir',
        peran: 'muadzin',
      },
      {
        petugas_id: penugasan.imam_id,
        jadwal_id: jadwalItem.id,
        tanggal: selectedDate,
        status: 'hadir',
        peran: 'imam',
      },
    ].filter((r) => r.petugas_id)

    const seen = new Set()
    const records = rawRecords.filter((record) => {
      const key = `${record.petugas_id}|${record.jadwal_id}|${record.tanggal}|${record.status}|${record.peran}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    if (records.length === 0) {
      toast.addToast('Tidak ada data presensi untuk disimpan', 'warning')
      setSaving(false)
      return
    }

    try {
      const { error: deleteError } = await supabase
        .from('presensi')
        .delete()
        .eq('jadwal_id', jadwalItem.id)
        .eq('tanggal', selectedDate)

      if (deleteError) {
        toast.addToast('Gagal menghapus data lama: ' + deleteError.message, 'error')
        setSaving(false)
        return
      }

      const promises = records.map(async (record) => {
        await supabase
          .from('presensi')
          .delete()
          .eq('petugas_id', record.petugas_id)
          .eq('jadwal_id', record.jadwal_id)
          .eq('tanggal', record.tanggal)
          .eq('peran', record.peran)

        return supabase.from('presensi').insert(record)
      })

      const results = await Promise.all(promises)
      const hasError = results.some((r) => r.error)
      if (hasError) {
        const failed = results.filter((r) => r.error)
        toast.addToast('Gagal menyimpan: ' + failed.map((r) => r.error.message || 'Unknown').join(', '), 'error')
      } else {
        toast.addToast(`Presensi ${selectedPrayer} berhasil disimpan!`, 'success')
        fetchSavedPresensi()
      }
    } catch (err) {
      toast.addToast('Terjadi kesalahan saat menyimpan', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-stack-lg flex items-center justify-center min-h-[300px]">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto space-y-stack-lg">
      {/* Page Header */}
      <div className="space-y-3 pb-4 border-b border-outline-variant">
        <div>
          <h2 className="font-h1 text-h1 text-primary-container mb-1">Input Presensi Hari Ini</h2>
          <p className="font-body-sm text-body-sm text-on-surface-variant">Catat kehadiran petugas sholat fardhu.</p>
        </div>
        <div className="md:max-w-xs">
          <div className="flex items-center bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 focus-within:border-primary-container focus-within:ring-2 focus-within:ring-primary-container/20 transition-all">
            <span className="material-symbols-outlined text-on-surface-variant mr-2 text-base shrink-0">calendar_today</span>
            <input
              className="bg-transparent border-none focus:ring-0 text-on-surface font-body-md w-full outline-none p-0 cursor-pointer"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Prayer Tabs */}
      <div className="flex overflow-x-auto hide-scrollbar gap-2 pb-2">
        {prayers.map((prayer) => (
          <button
            key={prayer}
            onClick={() => setSelectedPrayer(prayer)}
            className={`px-4 md:px-6 py-2 rounded-full font-label-md text-label-md whitespace-nowrap transition-colors ${
              selectedPrayer === prayer
                ? 'bg-primary-container text-white'
                : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            {prayer}
          </button>
        ))}
      </div>

      {/* Assignment Card */}
      <div className="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/60 overflow-hidden">
        <div className="p-4 md:p-6 border-b border-outline-variant bg-surface-bright flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <h3 className="font-h3 text-h3 text-on-surface text-left">Penugasan Petugas - {selectedPrayer}</h3>
          <span className="bg-secondary-container/30 text-on-secondary-container px-3 py-1 rounded-md font-label-sm text-label-sm border border-secondary-container/50 self-start sm:self-auto">
            {formatDate(parseLocalDate(selectedDate))}
          </span>
        </div>

        <div className="p-4 md:p-6">
          {!jadwalItem ? (
            <div className="text-center py-8">
              <span className="material-symbols-outlined text-4xl text-on-surface-variant mb-4">calendar_today</span>
              <p className="font-body-md text-body-md text-on-surface-variant">Belum ada penugasan untuk sholat ini.</p>
            </div>
          ) : !jadwalBulanan ? (
            <div className="text-center py-8">
              <span className="material-symbols-outlined text-4xl text-on-surface-variant mb-4">calendar_today</span>
              <p className="font-body-md text-body-md text-on-surface-variant">Belum ada penugasan untuk sholat ini pada tanggal tersebut.</p>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-2">Buat penugasan terlebih dahulu di menu Jadwal Per Bulan.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              {/* Kolom Muadzin */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 shrink-0">
                    <span className="material-symbols-outlined text-sm">volume_up</span>
                  </div>
                  <h4 className="font-h3 text-h3 text-on-surface">Muadzin</h4>
                </div>

                <div>
                  <label className="font-label-md text-label-md text-on-surface block mb-1">Petugas Muadzin</label>
                  <select
                    className="w-full px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                    value={relawanMode.muadzin ? RELAWAN_OPTION : penugasan.muadzin_id || ''}
                    onChange={(e) => handlePrimarySelect('muadzin', e.target.value)}
                  >
                    <option value="">-- Pilih Muadzin --</option>
                    <optgroup label="Muadzin">
                      {muadzinList.map((p) => (
                        <option key={p.id} value={p.id}>{p.nama}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Imam">
                      {imamList.map((p) => (
                        <option key={p.id} value={p.id}>{p.nama}</option>
                      ))}
                    </optgroup>
                    <option value={RELAWAN_OPTION}>Relawan</option>
                  </select>
                </div>

                {relawanMode.muadzin && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                    <div>
                      <label className="text-xs font-semibold text-amber-900 block mb-1">Pilih Relawan (Muadzin)</label>
                      <select
                        className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                        value={penugasan.muadzin_id || ''}
                        onChange={(e) => handleRelawanSelect('muadzin', e.target.value)}
                      >
                        <option value="">-- Pilih Relawan --</option>
                        {relawanList.map((p) => (
                          <option key={p.id} value={p.id}>{p.nama}</option>
                        ))}
                      </select>
                    </div>

                    {addingRelawanFor === 'muadzin' ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newRelawanName}
                          onChange={(e) => setNewRelawanName(e.target.value)}
                          placeholder="Nama relawan baru..."
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-sm outline-none focus:border-primary"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              handleAddRelawan('muadzin')
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleAddRelawan('muadzin')}
                          disabled={savingRelawan}
                          className="px-3 py-1.5 rounded-lg bg-primary-container text-white text-xs font-semibold hover:bg-primary disabled:opacity-50"
                        >
                          {savingRelawan ? '...' : 'Simpan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingRelawanFor(null)
                            setNewRelawanName('')
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-outline-variant text-xs text-on-surface-variant hover:bg-surface-container-high"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingRelawanFor('muadzin')
                          setNewRelawanName('')
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-amber-400 text-amber-900 text-xs font-semibold hover:bg-amber-100/70 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">person_add</span>
                        Tambah Relawan Baru
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Kolom Imam */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
                    <span className="material-symbols-outlined text-sm">mosque</span>
                  </div>
                  <h4 className="font-h3 text-h3 text-on-surface">Imam</h4>
                </div>

                <div>
                  <label className="font-label-md text-label-md text-on-surface block mb-1">Petugas Imam</label>
                  <select
                    className="w-full px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                    value={relawanMode.imam ? RELAWAN_OPTION : penugasan.imam_id || ''}
                    onChange={(e) => handlePrimarySelect('imam', e.target.value)}
                  >
                    <option value="">-- Pilih Imam --</option>
                    <optgroup label="Imam">
                      {imamList.map((p) => (
                        <option key={p.id} value={p.id}>{p.nama}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Muadzin">
                      {muadzinList.map((p) => (
                        <option key={p.id} value={p.id}>{p.nama}</option>
                      ))}
                    </optgroup>
                    <option value={RELAWAN_OPTION}>Relawan</option>
                  </select>
                </div>

                {relawanMode.imam && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                    <div>
                      <label className="text-xs font-semibold text-amber-900 block mb-1">Pilih Relawan (Imam)</label>
                      <select
                        className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                        value={penugasan.imam_id || ''}
                        onChange={(e) => handleRelawanSelect('imam', e.target.value)}
                      >
                        <option value="">-- Pilih Relawan --</option>
                        {relawanList.map((p) => (
                          <option key={p.id} value={p.id}>{p.nama}</option>
                        ))}
                      </select>
                    </div>

                    {addingRelawanFor === 'imam' ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newRelawanName}
                          onChange={(e) => setNewRelawanName(e.target.value)}
                          placeholder="Nama relawan baru..."
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-sm outline-none focus:border-primary"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              handleAddRelawan('imam')
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleAddRelawan('imam')}
                          disabled={savingRelawan}
                          className="px-3 py-1.5 rounded-lg bg-primary-container text-white text-xs font-semibold hover:bg-primary disabled:opacity-50"
                        >
                          {savingRelawan ? '...' : 'Simpan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingRelawanFor(null)
                            setNewRelawanName('')
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-outline-variant text-xs text-on-surface-variant hover:bg-surface-container-high"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingRelawanFor('imam')
                          setNewRelawanName('')
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-amber-400 text-amber-900 text-xs font-semibold hover:bg-amber-100/70 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">person_add</span>
                        Tambah Relawan Baru
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 md:p-6 border-t border-outline-variant bg-surface-bright flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving || !jadwalBulanan}
            className="w-full sm:w-auto bg-primary-container hover:opacity-90 text-white px-6 py-2.5 rounded-lg font-label-md text-label-md font-semibold shadow-sm flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
          >
            <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>
              save
            </span>
            {saving ? 'Menyimpan...' : 'Simpan Presensi'}
          </button>
        </div>
      </div>

      {pendingPresensi.length > 0 && (
        <div className="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/60 overflow-hidden">
          <div className="p-4 md:p-6 border-b border-outline-variant bg-surface-bright">
            <h3 className="font-h3 text-h3 text-on-surface">Menunggu Validasi</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">Presensi mandiri dari petugas yang perlu disetujui.</p>
          </div>
          <div className="overflow-x-auto">
            <div className="inline-block min-w-full align-middle">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-bright border-b border-outline-variant">
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Tanggal</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Waktu Shalat</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Petugas</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Peran</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Waktu Presensi</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="font-body-sm text-body-sm text-on-surface divide-y divide-outline-variant">
                  {pendingPresensi.map((record) => (
                    <tr key={record.id}>
                      <td className="p-3 md:p-4 whitespace-nowrap">{formatDate(parseLocalDate(record.tanggal))}</td>
                      <td className="p-3 md:p-4 whitespace-nowrap">{selectedPrayer}</td>
                      <td className="p-3 md:p-4 whitespace-nowrap font-medium">{record.nama}</td>
                      <td className="p-3 md:p-4 whitespace-nowrap">{record.role}</td>
                      <td className="p-3 md:p-4 whitespace-nowrap">{record.presensiTime}</td>
                      <td className="p-3 md:p-4 whitespace-nowrap">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => handleApprove(record)}
                            disabled={saving}
                            className="bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded-md font-label-sm text-label-sm flex items-center gap-1 transition-all active:scale-95 disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-sm">check</span>
                            Setujui
                          </button>
                          <button
                            onClick={() => handleReject(record)}
                            disabled={saving}
                            className="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-md font-label-sm text-label-sm flex items-center gap-1 transition-all active:scale-95 disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-sm">close</span>
                            Tolak
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {savedPresensi.length > 0 && (
        <div className="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/60 overflow-hidden">
          <div className="p-4 md:p-6 border-b border-outline-variant bg-surface-bright">
            <h3 className="font-h3 text-h3 text-on-surface">Data Presensi Tersimpan</h3>
            {presensiWarning && (
              <p className="font-body-sm text-body-sm text-tertiary mt-2 flex items-center gap-2">
                <span className="material-symbols-outlined text-base">warning</span>
                {presensiWarning}
              </p>
            )}
          </div>
          <div className="overflow-x-auto">
            <div className="inline-block min-w-full align-middle">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-bright border-b border-outline-variant">
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Tanggal</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Waktu Shalat</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Petugas</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Peran</th>
                    <th className="p-3 md:p-4 font-semibold font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Waktu Presensi</th>
                  </tr>
                </thead>
                <tbody className="font-body-sm text-body-sm text-on-surface divide-y divide-outline-variant">
                  {savedPresensi.map((record) => (
                    <tr key={record.id} className={record.hasAssignment ? '' : 'bg-tertiary/5'}>
                      <td className="p-3 md:p-4 whitespace-nowrap">{formatDate(parseLocalDate(record.tanggal))}</td>
                      <td className="p-3 md:p-4 whitespace-nowrap">{selectedPrayer}</td>
                      <td className="p-3 md:p-4 whitespace-nowrap font-medium">{record.nama}</td>
                      <td className="p-3 md:p-4 whitespace-nowrap">
                        <span className={record.hasAssignment ? 'text-on-surface' : 'text-tertiary font-medium'}>
                          {record.role || '-'}
                        </span>
                      </td>
                      <td className="p-3 md:p-4 whitespace-nowrap">{record.presensiTime}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
