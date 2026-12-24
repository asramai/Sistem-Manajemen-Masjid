import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { supabase } from '../lib/supabase'
import { getLocalToday, getMonthRange, parseLocalDate, getYearOptions } from '../utils/date'

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const PRAYER_OPTIONS = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya', 'Jumat']

const PRAYER_ICONS = {
  Subuh: 'wb_twilight',
  Dzuhur: 'wb_sunny',
  Jumat: 'mosque',
  Ashar: 'sunny',
  Maghrib: 'nights_stay',
  Isya: 'dark_mode',
}

const statusStyles = {
  pending: 'bg-amber-100 text-amber-700 border border-amber-200',
  approved: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
  rejected: 'bg-red-100 text-red-700 border border-red-200',
  kembali: 'bg-orange-100 text-orange-700 border border-orange-200',
}

const statusLabels = {
  pending: 'Menunggu',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  kembali: 'Dikembalikan',
}

export default function KonfirmasiIzin() {
  const { profile, session } = useAuth()
  const { addToast } = useToast()
  const [activeTab, setActiveTab] = useState('pengajuan')
  const [izinList, setIzinList] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    tanggal: getLocalToday(),
    nama_sholat: 'Subuh',
    alasan: '',
    bukti_url: '',
  })
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)
  const [petugasId, setPetugasId] = useState(null)
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth())
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [actionNotes, setActionNotes] = useState({})
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({
    nama_sholat: '',
    alasan: '',
    tanggal: '',
  })
  const [petugasMap, setPetugasMap] = useState({})

  const isAdmin = profile?.role === 'super_admin' || profile?.role === 'admin'

  useEffect(() => {
    if (session?.user?.id) {
      fetchPetugasId()
    }
  }, [session])

  useEffect(() => {
    if (petugasId || isAdmin) {
      fetchIzin()
    }
  }, [petugasId, selectedMonth, selectedYear, activeTab])

  const fetchPetugasId = async () => {
    if (!session?.user?.id) return
    const { data } = await supabase
      .from('petugas')
      .select('id')
      .eq('auth_user_id', session.user.id)
      .maybeSingle()

    if (data) {
      setPetugasId(data.id)
    } else if (profile?.nama) {
      const { data: byName } = await supabase
        .from('petugas')
        .select('id')
        .ilike('nama', profile.nama)
        .limit(1)
        .maybeSingle()

      setPetugasId(byName?.id || null)
    }
  }

  const fetchIzin = async () => {
    setLoading(true)
    let query = supabase
      .from('konfirmasi_izin')
      .select('*')
      .order('tanggal', { ascending: false })

    if (activeTab === 'pengajuan' && !isAdmin && petugasId) {
      query = query.eq('petugas_id', petugasId).neq('status', 'approved')
    } else if (activeTab === 'riwayat' && !isAdmin && petugasId) {
      const { startDate, endDate } = getMonthRange(selectedYear, selectedMonth)
      query = query.eq('petugas_id', petugasId).eq('status', 'approved').gte('tanggal', startDate).lt('tanggal', endDate)
    } else if (activeTab === 'validasi' && isAdmin) {
      query = query.eq('status', 'pending')
    } else if (activeTab === 'riwayat' && isAdmin) {
      const { startDate, endDate } = getMonthRange(selectedYear, selectedMonth)
      query = query.eq('status', 'approved').gte('tanggal', startDate).lt('tanggal', endDate)
    }

    const { data } = await query
    let izinResult = data || []

    if (isAdmin && izinResult.length > 0) {
      const petugasIds = [...new Set(izinResult.map((item) => item.petugas_id).filter(Boolean))]
      if (petugasIds.length > 0) {
        const { data: petugasData } = await supabase
          .from('petugas')
          .select('id, nama, role')
          .in('id', petugasIds)

        const map = {}
        ;(petugasData || []).forEach((p) => {
          map[p.id] = p
        })
        setPetugasMap(map)
      }
    }

    setIzinList(izinResult)
    setLoading(false)
  }

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      setUploading(true)
      const fileExt = file.name.split('.').pop()
      const fileName = `${Math.random()}.${fileExt}`
      const filePath = `izin/${fileName}`

      const { error: uploadError } = await supabase.storage.from('petugas-avatar').upload(filePath, file)

      if (uploadError) throw uploadError

      const { data } = supabase.storage.from('petugas-avatar').getPublicUrl(filePath)
      setForm((prev) => ({ ...prev, bukti_url: data.publicUrl }))
    } catch (err) {
      addToast('Gagal upload bukti: ' + (err.message || err), 'error')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!petugasId) {
      addToast('Data petugas tidak ditemukan. Hubungi admin.', 'error')
      return
    }
    setSaving(true)

    const data = {
      petugas_id: petugasId,
      tanggal: form.tanggal,
      nama_sholat: form.nama_sholat,
      alasan: form.alasan,
      bukti_url: form.bukti_url || null,
      status: 'pending',
    }

    const { error } = await supabase
      .from('konfirmasi_izin')
      .insert([data])

    if (error) {
      addToast('Gagal mengirim konfirmasi: ' + error.message, 'error')
    } else {
      addToast('Konfirmasi izin berhasil dikirim!', 'success')
      setShowForm(false)
      setForm({
        tanggal: getLocalToday(),
        nama_sholat: 'Subuh',
        alasan: '',
        bukti_url: '',
      })
      fetchIzin()
    }
    setSaving(false)
  }

  const handleApprove = async (izin) => {
    const catatan = actionNotes[izin.id]?.trim() || 'Disetujui'
    const { error } = await supabase
      .from('konfirmasi_izin')
      .update({ status: 'approved', catatan })
      .eq('id', izin.id)

    if (error) {
      addToast('Gagal menyetujui: ' + error.message, 'error')
    } else {
      setActionNotes((prev) => ({ ...prev, [izin.id]: '' }))
      fetchIzin()
    }
  }

  const handleReject = async (izin) => {
    const catatan = actionNotes[izin.id]?.trim()
    if (!catatan) {
      addToast('Masukkan alasan penolakan', 'warning')
      return
    }
    const { error } = await supabase
      .from('konfirmasi_izin')
      .update({ status: 'rejected', catatan })
      .eq('id', izin.id)

    if (error) {
      addToast('Gagal menolak: ' + error.message, 'error')
    } else {
      setActionNotes((prev) => ({ ...prev, [izin.id]: '' }))
      fetchIzin()
    }
  }

  const handleReturn = async (izin) => {
    const catatan = actionNotes[izin.id]?.trim()
    if (!catatan) {
      addToast('Masukkan alasan pengembalian', 'warning')
      return
    }
    const { error } = await supabase
      .from('konfirmasi_izin')
      .update({ status: 'kembali', catatan })
      .eq('id', izin.id)

    if (error) {
      addToast('Gagal mengembalikan: ' + error.message, 'error')
    } else {
      setActionNotes((prev) => ({ ...prev, [izin.id]: '' }))
      fetchIzin()
    }
  }

  const handleEdit = (izin) => {
    setEditingId(izin.id)
    setEditForm({
      nama_sholat: izin.nama_sholat,
      alasan: izin.alasan,
      tanggal: izin.tanggal,
    })
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setEditForm({
      nama_sholat: '',
      alasan: '',
      tanggal: '',
    })
  }

  const handleSaveEdit = async () => {
    if (!editingId) return
    const { error } = await supabase
      .from('konfirmasi_izin')
      .update({
        nama_sholat: editForm.nama_sholat,
        alasan: editForm.alasan,
        tanggal: editForm.tanggal,
      })
      .eq('id', editingId)

    if (error) {
      addToast('Gagal menyimpan perubahan: ' + error.message, 'error')
    } else {
      addToast('Perubahan berhasil disimpan', 'success')
      handleCancelEdit()
      fetchIzin()
    }
  }

  const years = useMemo(() => getYearOptions(), [])

  return (
    <div className="ambient-bg flex-grow min-h-full">
      <div className="max-w-container-max mx-auto px-4 md:px-gutter pt-6 md:pt-8 pb-12 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <h1 className="font-h1 text-h1 text-on-surface mb-1">Izin</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              {isAdmin ? 'Validasi pengajuan dan pantau riwayat izin petugas.' : 'Ajukan izin tidak hadir dan pantau status pengajuan Anda.'}
            </p>
          </div>
          {!isAdmin && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('pengajuan')
                setShowForm((prev) => !prev)
              }}
              className="inline-flex items-center gap-2 bg-primary-container text-on-primary hover:bg-primary transition-colors px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm"
            >
              <span className="material-symbols-outlined text-[20px]">{showForm ? 'close' : 'add'}</span>
              {showForm ? 'Tutup Form' : 'Ajukan Izin'}
            </button>
          )}
        </div>

        {/* Segmented Tabs + Riwayat Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex bg-surface-container-lowest border border-outline-variant/60 p-1 rounded-xl shadow-sm self-start">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('validasi')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'validasi'
                      ? 'bg-primary-container text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">pending_actions</span>
                  Validasi Izin
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('riwayat')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'riwayat'
                      ? 'bg-primary-container text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">history</span>
                  Riwayat Izin
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('pengajuan')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'pengajuan'
                      ? 'bg-primary-container text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">edit_note</span>
                  Pengajuan Izin
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('riwayat')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'riwayat'
                      ? 'bg-primary-container text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">history</span>
                  Riwayat Izin
                </button>
              </>
            )}
          </div>

          {activeTab === 'riwayat' && (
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
                {years.map((year) => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Form for Petugas */}
        {!isAdmin && showForm && activeTab === 'pengajuan' && (
          <section className="bg-surface-container-lowest border border-outline-variant/60 shadow-sm rounded-2xl p-5 md:p-6">
            <h2 className="font-semibold text-base text-on-surface mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-[20px]">event_busy</span>
              Form Pengajuan Izin
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="tanggal">Tanggal</label>
                  <input
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                    id="tanggal"
                    type="date"
                    value={form.tanggal}
                    onChange={(e) => setForm((prev) => ({ ...prev, tanggal: e.target.value }))}
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="nama_sholat">Waktu Sholat</label>
                  <select
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                    id="nama_sholat"
                    value={form.nama_sholat}
                    onChange={(e) => setForm((prev) => ({ ...prev, nama_sholat: e.target.value }))}
                  >
                    {PRAYER_OPTIONS.map((sholat) => (
                      <option key={sholat} value={sholat}>{sholat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-on-surface" htmlFor="alasan">Alasan Izin</label>
                <textarea
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                  id="alasan"
                  rows="3"
                  placeholder="Jelaskan alasan izin dengan singkat..."
                  value={form.alasan}
                  onChange={(e) => setForm((prev) => ({ ...prev, alasan: e.target.value }))}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-on-surface">Bukti Pendukung (Opsional)</label>
                <div className="flex items-center gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-outline-variant text-sm font-medium text-on-surface-variant hover:bg-surface-container-high transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]">upload_file</span>
                    {uploading ? 'Mengupload...' : 'Upload Foto Bukti'}
                  </button>
                  <input
                    ref={fileRef}
                    className="hidden"
                    accept="image/*"
                    onChange={handleFileChange}
                    type="file"
                  />
                  {form.bukti_url && (
                    <a
                      href={form.bukti_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary text-xs font-semibold hover:underline"
                    >
                      <span className="material-symbols-outlined text-[16px]">image</span>
                      Lihat Bukti
                    </a>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-xl border border-outline-variant text-sm font-medium text-on-surface-variant hover:bg-surface-container-high transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary-container text-on-primary hover:bg-primary transition-colors text-sm font-semibold shadow-sm disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]">send</span>
                  {saving ? 'Mengirim...' : 'Kirim Pengajuan'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Izin List */}
        {loading ? (
          <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-12 flex items-center justify-center shadow-sm">
            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : izinList.length === 0 ? (
          <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-10 text-center shadow-sm">
            <span className="material-symbols-outlined text-5xl text-emerald-600/70 mb-3">task_alt</span>
            <p className="text-sm text-on-surface-variant">
              {activeTab === 'validasi'
                ? 'Semua pengajuan izin sudah diproses. Tidak ada yang menunggu validasi.'
                : activeTab === 'pengajuan'
                  ? 'Belum ada pengajuan izin yang aktif.'
                  : 'Belum ada riwayat izin yang disetujui pada bulan ini.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {izinList.map((izin) => {
              const dateObj = parseLocalDate(izin.tanggal)
              const dayNum = dateObj.getDate()
              const monthShort = dateObj.toLocaleString('id-ID', { month: 'short' })
              const dayName = dateObj.toLocaleString('id-ID', { weekday: 'long' })
              const pengaju = isAdmin && izin.petugas_id ? petugasMap[izin.petugas_id] : null

              return (
                <article
                  key={izin.id}
                  className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl shadow-sm p-4 md:p-5 space-y-3 hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-surface-container-high text-primary flex flex-col items-center justify-center shrink-0">
                        <span className="font-bold text-lg leading-none">{dayNum}</span>
                        <span className="text-[10px] uppercase font-semibold tracking-wider mt-0.5">{monthShort}</span>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 font-semibold text-sm text-on-surface">
                            <span className="material-symbols-outlined text-[16px] text-primary">
                              {PRAYER_ICONS[izin.nama_sholat] || 'schedule'}
                            </span>
                            {izin.nama_sholat}
                          </span>
                          <span className="text-xs text-on-surface-variant">• {dayName}, {dayNum} {MONTHS[dateObj.getMonth()]} {dateObj.getFullYear()}</span>
                        </div>
                        <p className="text-sm text-on-surface/90 leading-relaxed">{izin.alasan}</p>
                        <div className="flex items-center gap-3 flex-wrap pt-0.5">
                          {pengaju && (
                            <span className="inline-flex items-center gap-1 text-xs text-on-surface-variant">
                              <span className="material-symbols-outlined text-[14px]">person</span>
                              <strong className="text-on-surface">{pengaju.nama}</strong>
                              <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-bold uppercase">{pengaju.role}</span>
                            </span>
                          )}
                          {izin.bukti_url && (
                            <a
                              href={izin.bukti_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                            >
                              <span className="material-symbols-outlined text-[15px]">attach_file</span>
                              Lihat Bukti
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusStyles[izin.status] || statusStyles.pending}`}>
                      {statusLabels[izin.status] || izin.status}
                    </span>
                  </div>

                  {izin.catatan && (
                    <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/40 text-xs text-on-surface-variant flex items-start gap-2">
                      <span className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5">chat</span>
                      <p><strong className="text-on-surface">Catatan Admin:</strong> {izin.catatan}</p>
                    </div>
                  )}

                  {(activeTab === 'validasi' || activeTab === 'riwayat') && isAdmin && izin.status === 'pending' && (
                    <div className="pt-3 border-t border-outline-variant/40 space-y-2.5">
                      {editingId === izin.id ? (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="date"
                              value={editForm.tanggal}
                              onChange={(e) => setEditForm((prev) => ({ ...prev, tanggal: e.target.value }))}
                              className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                            />
                            <select
                              value={editForm.nama_sholat}
                              onChange={(e) => setEditForm((prev) => ({ ...prev, nama_sholat: e.target.value }))}
                              className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                            >
                              {PRAYER_OPTIONS.map((sholat) => (
                                <option key={sholat} value={sholat}>{sholat}</option>
                              ))}
                            </select>
                          </div>
                          <textarea
                            value={editForm.alasan}
                            onChange={(e) => setEditForm((prev) => ({ ...prev, alasan: e.target.value }))}
                            rows="2"
                            className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelEdit}
                              className="px-4 py-1.5 rounded-xl bg-surface-container-high text-on-surface-variant text-xs font-semibold hover:bg-surface-container-highest transition-colors"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <input
                            type="text"
                            placeholder="Tambahkan catatan (wajib bila dikembalikan / ditolak)..."
                            value={actionNotes[izin.id] || ''}
                            onChange={(e) => setActionNotes((prev) => ({ ...prev, [izin.id]: e.target.value }))}
                            className="w-full px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleApprove(izin)}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                            >
                              <span className="material-symbols-outlined text-[15px]">check</span>
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReturn(izin)}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors"
                            >
                              <span className="material-symbols-outlined text-[15px]">reply</span>
                              Kembalikan
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReject(izin)}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors"
                            >
                              <span className="material-symbols-outlined text-[15px]">close</span>
                              Tolak
                            </button>
                            {activeTab === 'riwayat' && (
                              <button
                                type="button"
                                onClick={() => handleEdit(izin)}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[15px]">edit</span>
                                Edit
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
