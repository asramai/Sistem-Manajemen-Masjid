import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { getMonthRange, parseLocalDate } from '../utils/date'

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const PRAYER_COLUMNS = [
  { key: 'Subuh', label: 'SUBUH' },
  { key: 'Dzuhur', label: 'DZUHUR / JUMAT' },
  { key: 'Ashar', label: 'ASHAR' },
  { key: 'Maghrib', label: 'MAGHRIB' },
  { key: 'Isya', label: 'ISYA' },
]

function formatDate(date) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

export default function CetakPresensiHarian() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [profil, setProfil] = useState(null)
  const [daysData, setDaysData] = useState([])

  const params = new URLSearchParams(window.location.search)
  const rawBulan = params.get('bulan')
  const rawTahun = params.get('tahun')
  const bulan = rawBulan !== null ? Number(rawBulan) : new Date().getMonth()
  const tahun = rawTahun !== null ? Number(rawTahun) : new Date().getFullYear()

  useEffect(() => {
    fetchData()
  }, [bulan, tahun])

  const fetchData = async () => {
    setLoading(true)
    const { startDate, endDate } = getMonthRange(tahun, bulan)

    const [profilRes, petugasRes, jadwalRes, presensiRes] = await Promise.all([
      supabase.from('profil_masjid').select('*').limit(1).maybeSingle(),
      supabase.from('petugas').select('id, nama, role'),
      supabase.from('jadwal').select('id, nama_sholat'),
      supabase
        .from('presensi')
        .select('petugas_id, jadwal_id, tanggal, status, peran')
        .eq('status', 'hadir')
        .gte('tanggal', startDate)
        .lt('tanggal', endDate),
    ])

    setProfil(profilRes.data || null)

    const petugasMap = {}
    ;(petugasRes.data || []).forEach((p) => {
      petugasMap[p.id] = p
    })

    const jadwalMap = {}
    ;(jadwalRes.data || []).forEach((j) => {
      jadwalMap[j.id] = j.nama_sholat
    })

    // matrix[tanggal][prayerKey] = { imam: [], muadzin: [] }
    const matrix = {}
    ;(presensiRes.data || []).forEach((pr) => {
      const rawPrayer = jadwalMap[pr.jadwal_id]
      if (!rawPrayer) return
      const key = rawPrayer === 'Jumat' ? 'Dzuhur' : rawPrayer
      const p = petugasMap[pr.petugas_id]
      if (!p) return

      const peran = pr.peran === 'imam' || pr.peran === 'muadzin'
        ? pr.peran
        : p.role === 'imam'
          ? 'imam'
          : p.role === 'muadzin'
            ? 'muadzin'
            : null
      if (!peran) return

      if (!matrix[pr.tanggal]) matrix[pr.tanggal] = {}
      if (!matrix[pr.tanggal][key]) matrix[pr.tanggal][key] = { imam: [], muadzin: [] }

      matrix[pr.tanggal][key][peran].push({
        nama: p.nama,
        isRelawan: p.role === 'relawan',
      })
    })

    const totalDays = new Date(tahun, bulan + 1, 0).getDate()
    const rows = []
    for (let d = 1; d <= totalDays; d++) {
      const tanggal = `${tahun}-${String(bulan + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const dateObj = parseLocalDate(tanggal)
      const dayShort = dateObj.toLocaleString('id-ID', { weekday: 'short' })
      const isFriday = dateObj.getDay() === 5
      rows.push({
        day: d,
        tanggal,
        dayShort,
        isFriday,
        slots: matrix[tanggal] || {},
      })
    }

    setDaysData(rows)
    setLoading(false)
  }

  const totalSlotsFilled = useMemo(() => {
    let count = 0
    daysData.forEach((d) => {
      PRAYER_COLUMNS.forEach((col) => {
        const slot = d.slots[col.key]
        if (slot) {
          count += slot.imam.length + slot.muadzin.length
        }
      })
    })
    return count
  }, [daysData])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 print:bg-white py-6 print:py-0">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          body { background: white !important; }
        }
      `}</style>

      <div className="no-print fixed top-4 right-4 z-50 flex gap-2">
        <button
          onClick={() => navigate(-1)}
          className="bg-white border border-gray-300 text-gray-800 px-4 py-2.5 rounded-xl font-semibold shadow-md flex items-center gap-2 hover:bg-gray-100 transition-colors text-sm"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          Kembali
        </button>
        <button
          onClick={() => window.print()}
          className="bg-primary-container text-white px-5 py-2.5 rounded-xl font-semibold shadow-md flex items-center gap-2 hover:bg-primary transition-colors text-sm"
        >
          <span className="material-symbols-outlined text-[20px]">print</span>
          Cetak PDF
        </button>
      </div>

      <div
        id="print-area"
        className="max-w-[297mm] mx-auto bg-white shadow-sm print:shadow-none p-6 print:p-0 text-black"
      >
        {/* Kop Surat */}
        <div className="flex items-center gap-4 mb-2.5 border-b-2 border-black pb-2">
          <div className="w-12 h-12 shrink-0 flex items-center justify-center">
            {profil?.logo_url && (
              <img src={profil.logo_url} alt="Logo Masjid" className="w-12 h-12 object-contain" />
            )}
          </div>
          <div className="text-center flex-1">
            <h1 className="text-[14px] font-bold uppercase leading-snug tracking-wide">
              {profil?.nama_masjid || 'Nama Masjid'}
            </h1>
            <p className="text-[9.5px] text-gray-700 leading-snug">{profil?.alamat || 'Alamat Masjid'}</p>
            <p className="text-[9.5px] text-gray-700 leading-snug">Telp. {profil?.nomor_kontak || '-'}</p>
          </div>
          <div className="w-12 shrink-0 hidden sm:block print:block" />
        </div>

        {/* Judul */}
        <div className="text-center mb-2.5">
          <h2 className="text-[12.5px] font-bold uppercase tracking-wide leading-snug">
            Laporan Presensi Harian Petugas Ibadah (Imam &amp; Muadzin)
          </h2>
          <p className="text-[10px] font-semibold mt-0.5">
            Bulan {MONTHS[bulan]} {tahun} &bull; Total Kehadiran Tercatat: {totalSlotsFilled}
          </p>
        </div>

        {/* Tabel Presensi Harian */}
        <table className="w-full border-collapse border border-black text-[8.5px]" style={{ tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '7.5%' }} />
            <col style={{ width: '18.5%' }} />
            <col style={{ width: '18.5%' }} />
            <col style={{ width: '18.5%' }} />
            <col style={{ width: '18.5%' }} />
            <col style={{ width: '18.5%' }} />
          </colgroup>
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-black px-1 py-1.5 text-center font-bold align-middle">
                TGL / HARI
              </th>
              {PRAYER_COLUMNS.map((col) => (
                <th key={col.key} className="border border-black px-1.5 py-1.5 text-center font-bold align-middle">
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {daysData.map((row) => (
              <tr
                key={row.tanggal}
                className={`break-inside-avoid ${row.isFriday ? 'bg-amber-50/70' : ''}`}
              >
                <td className="border border-black px-1 py-1 text-center align-middle whitespace-nowrap">
                  <span className="font-bold">{row.day}</span>
                  <span className="text-gray-600 ml-1 text-[8px]">{row.dayShort}</span>
                </td>
                {PRAYER_COLUMNS.map((col) => {
                  const slot = row.slots[col.key]
                  const hasData = slot && (slot.imam.length > 0 || slot.muadzin.length > 0)
                  return (
                    <td
                      key={col.key}
                      className="border border-black px-1.5 py-1 align-top leading-tight break-words"
                    >
                      {hasData ? (
                        <div className="space-y-0.5">
                          {slot.imam.length > 0 && (
                            <p>
                              <strong className="text-gray-800">I:</strong>{' '}
                              {slot.imam.map((p) => (p.isRelawan ? `${p.nama} (R)` : p.nama)).join(', ')}
                            </p>
                          )}
                          {slot.muadzin.length > 0 && (
                            <p>
                              <strong className="text-gray-800">M:</strong>{' '}
                              {slot.muadzin.map((p) => (p.isRelawan ? `${p.nama} (R)` : p.nama)).join(', ')}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-center text-gray-400">-</p>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Legenda & Tanda Tangan */}
        <p className="text-[8.5px] text-gray-600 mt-1.5">
          <strong>Keterangan:</strong> <strong>I</strong> = Imam &bull; <strong>M</strong> = Muadzin &bull; <strong>(R)</strong> = Relawan &bull; Baris berwarna kuning muda menandakan hari Jumat.
        </p>

        <div className="flex justify-between mt-6 px-8 break-inside-avoid text-[10px]">
          <div className="w-4/12 text-center">
            <p className="font-semibold">Mengetahui,</p>
            <p className="font-semibold">Ketua Takmir</p>
            <div className="h-12"></div>
            <p className="font-bold underline">{profil?.ketua_takmir || '(Nama Ketua Takmir)'}</p>
          </div>
          <div className="w-4/12 text-center">
            <p className="font-semibold">Marisa, {formatDate(new Date())}</p>
            <p className="font-semibold">Sekretaris</p>
            <div className="h-12"></div>
            <p className="font-bold underline">{profil?.sekretaris || '(Nama Sekretaris)'}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
