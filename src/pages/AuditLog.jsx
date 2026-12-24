import React, { useState, useEffect, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { getMonthRange, getYearOptions, parseLocalDate } from '../utils/date'

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

const AKSI_META = {
  insert: { label: 'Input Baru', className: 'bg-emerald-100 text-emerald-800 border border-emerald-200' },
  update: { label: 'Perubahan', className: 'bg-amber-100 text-amber-800 border border-amber-200' },
  delete: { label: 'Dihapus', className: 'bg-rose-100 text-rose-800 border border-rose-200' },
  setujui: { label: 'Disetujui', className: 'bg-emerald-100 text-emerald-800 border border-emerald-200' },
  tolak: { label: 'Ditolak', className: 'bg-rose-100 text-rose-800 border border-rose-200' },
  admin_simpan: { label: 'Simpan Admin', className: 'bg-sky-100 text-sky-800 border border-sky-200' },
}

export default function AuditLog() {
  const now = new Date()
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth())
  const [selectedYear, setSelectedYear] = useState(now.getFullYear())
  const [aksiFilter, setAksiFilter] = useState('Semua')
  const [search, setSearch] = useState('')
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)

  const yearOptions = useMemo(() => getYearOptions(), [])

  useEffect(() => {
    fetchLogs()
  }, [selectedMonth, selectedYear])

  const fetchLogs = async () => {
    setLoading(true)
    const { startDate, endDate } = getMonthRange(selectedYear, selectedMonth)

    const [auditRes, petugasRes, jadwalRes, profileRes] = await Promise.all([
      supabase
        .from('presensi_audit')
        .select('*')
        .gte('tanggal', startDate)
        .lt('tanggal', endDate)
        .order('created_at', { ascending: false })
        .limit(500),
      supabase.from('petugas').select('id, nama, role'),
      supabase.from('jadwal').select('id, nama_sholat'),
      supabase.from('profiles').select('id, nama, role'),
    ])

    const petugasMap = {}
    ;(petugasRes.data || []).forEach((p) => {
      petugasMap[p.id] = p
    })

    const jadwalMap = {}
    ;(jadwalRes.data || []).forEach((j) => {
      jadwalMap[j.id] = j.nama_sholat
    })

    const profileMap = {}
    ;(profileRes.data || []).forEach((u) => {
      profileMap[u.id] = u
    })

    const enriched = (auditRes.data || []).map((row) => ({
      ...row,
      petugasNama: petugasMap[row.petugas_id]?.nama || '-',
      petugasRole: petugasMap[row.petugas_id]?.role || '-',
      namaSholat: jadwalMap[row.jadwal_id] || '-',
      eksekutorNama: profileMap[row.petugas_eksekutor_id]?.nama || 'Sistem / Admin',
    }))

    setLogs(enriched)
    setLoading(false)
  }

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs.filter((row) => {
      const matchAksi = aksiFilter === 'Semua' || row.aksi === aksiFilter
      const matchSearch =
        !q ||
        row.petugasNama.toLowerCase().includes(q) ||
        row.namaSholat.toLowerCase().includes(q) ||
        row.eksekutorNama.toLowerCase().includes(q) ||
        (row.status_baru || '').toLowerCase().includes(q) ||
        (row.peran || '').toLowerCase().includes(q)
      return matchAksi && matchSearch
    })
  }, [logs, aksiFilter, search])

  const stats = useMemo(() => {
    const total = logs.length
    const inserts = logs.filter((l) => l.aksi === 'insert' || l.aksi === 'admin_simpan').length
    const updates = logs.filter((l) => l.aksi === 'update' || l.aksi === 'setujui').length
    const deletes = logs.filter((l) => l.aksi === 'delete' || l.aksi === 'tolak').length
    return { total, inserts, updates, deletes }
  }, [logs])

  const formatTimestamp = (iso) => {
    if (!iso) return '-'
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const formatTanggalTugas = (tgl) => {
    if (!tgl) return '-'
    return parseLocalDate(tgl).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }

  return (
    <div className="ambient-bg flex-grow min-h-full">
      <div className="max-w-container-max mx-auto px-4 md:px-gutter pt-6 md:pt-8 pb-12 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <h1 className="font-h1 text-h1 text-on-surface mb-1">Audit Log Presensi</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Riwayat otomatis setiap input, perubahan, dan penghapusan presensi (tercatat oleh trigger database).
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <select
              className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm font-medium text-on-surface shadow-sm"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
            >
              {MONTHS.map((m, i) => (
                <option key={m} value={i}>{m}</option>
              ))}
            </select>
            <select
              className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm font-medium text-on-surface shadow-sm"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Total Log</p>
            <p className="text-2xl font-bold text-on-surface mt-1">{stats.total}</p>
          </div>
          <div className="bg-surface-container-lowest border border-emerald-200/80 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Input Baru</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">{stats.inserts}</p>
          </div>
          <div className="bg-surface-container-lowest border border-amber-200/80 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Perubahan</p>
            <p className="text-2xl font-bold text-amber-700 mt-1">{stats.updates}</p>
          </div>
          <div className="bg-surface-container-lowest border border-rose-200/80 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">Dihapus</p>
            <p className="text-2xl font-bold text-rose-700 mt-1">{stats.deletes}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">search</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama petugas, waktu sholat, atau eksekutor..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
            />
          </div>
          <select
            value={aksiFilter}
            onChange={(e) => setAksiFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm font-medium text-on-surface"
          >
            <option value="Semua">Semua Aksi</option>
            <option value="insert">Input Baru</option>
            <option value="update">Perubahan</option>
            <option value="delete">Dihapus</option>
            <option value="admin_simpan">Simpan Admin</option>
            <option value="setujui">Disetujui</option>
            <option value="tolak">Ditolak</option>
          </select>
        </div>

        {/* Table */}
        <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-10 text-center">
              <span className="material-symbols-outlined text-5xl text-on-surface-variant/60 mb-3">receipt_long</span>
              <p className="text-sm text-on-surface-variant">Belum ada catatan audit log pada bulan ini.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="bg-surface-bright border-b border-outline-variant/60 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    <th className="px-4 py-3">Waktu Log</th>
                    <th className="px-4 py-3">Aksi</th>
                    <th className="px-4 py-3">Petugas</th>
                    <th className="px-4 py-3">Jadwal</th>
                    <th className="px-4 py-3">Peran</th>
                    <th className="px-4 py-3">Perubahan Status</th>
                    <th className="px-4 py-3">Eksekutor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40 text-sm text-on-surface">
                  {filteredLogs.map((row) => {
                    const meta = AKSI_META[row.aksi] || { label: row.aksi, className: 'bg-surface-container text-on-surface-variant' }
                    return (
                      <tr key={row.id} className="hover:bg-surface-container-low/60 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-on-surface-variant tabular-nums">
                          {formatTimestamp(row.created_at)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${meta.className}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {row.petugasNama}
                          <span className="block text-[11px] text-on-surface-variant capitalize">{row.petugasRole}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-medium">{row.namaSholat}</span>
                          <span className="block text-[11px] text-on-surface-variant">{formatTanggalTugas(row.tanggal)}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap capitalize text-xs font-semibold text-primary">
                          {row.peran || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs">
                          <span className="text-on-surface-variant">{row.status_lama || '-'}</span>
                          <span className="mx-1.5 text-on-surface-variant">→</span>
                          <span className="font-bold text-on-surface">{row.status_baru}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-on-surface-variant">
                          {row.eksekutorNama}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
