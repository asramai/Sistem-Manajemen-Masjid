import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { getMonthRange } from '../utils/date'
import { fetchPayrollRoster } from '../utils/payroll'

const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(value || 0)
}

function formatDate(date) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

export default function CetakLaporanGaji() {
  const navigate = useNavigate()
  const [roster, setRoster] = useState([])
  const [loading, setLoading] = useState(true)
  const [profil, setProfil] = useState(null)
  const rawBulan = new URLSearchParams(window.location.search).get('bulan')
  const rawTahun = new URLSearchParams(window.location.search).get('tahun')
  const bulan = rawBulan !== null ? Number(rawBulan) : new Date().getMonth()
  const tahun = rawTahun !== null ? Number(rawTahun) : new Date().getFullYear()

  useEffect(() => {
    fetchData()
  }, [bulan, tahun])

  const fetchData = async () => {
    setLoading(true)
    const { startDate, endDate } = getMonthRange(tahun, bulan)
    const { error, roster: rosterData, profil: profilData } = await fetchPayrollRoster(supabase, {
      startDate,
      endDate,
      includeProfil: true,
    })

    if (error) {
      console.error('Error fetching cetak laporan:', error)
    }

    setProfil(profilData)
    setRoster(rosterData.filter((item) => item.role === 'imam' || item.role === 'muadzin'))
    setLoading(false)
  }

  const handlePrint = () => {
    window.print()
  }

  const totalTransport = roster.reduce((sum, item) => sum + item.transport, 0)
  const totalGaji = roster.reduce((sum, item) => sum + item.gaji, 0)
  const grandTotal = roster.reduce((sum, item) => sum + item.total, 0)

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
          @page { size: A4 portrait; margin: 12mm; }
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
          onClick={handlePrint}
          className="bg-primary-container text-white px-5 py-2.5 rounded-xl font-semibold shadow-md flex items-center gap-2 hover:bg-primary transition-colors text-sm"
        >
          <span className="material-symbols-outlined text-[20px]">print</span>
          Cetak PDF
        </button>
      </div>

      <div
        id="print-area"
        className="max-w-[210mm] mx-auto bg-white shadow-sm print:shadow-none p-8 print:p-0 text-black"
      >
        {/* Kop Surat */}
        <div className="flex items-center gap-4 mb-4 border-b-2 border-black pb-3">
          <div className="w-16 h-16 shrink-0 flex items-center justify-center">
            {profil?.logo_url && (
              <img src={profil.logo_url} alt="Logo Masjid" className="w-16 h-16 object-contain" />
            )}
          </div>
          <div className="text-center flex-1">
            <h1 className="text-[15px] font-bold uppercase leading-snug tracking-wide">
              {profil?.nama_masjid || 'Nama Masjid'}
            </h1>
            <p className="text-[10px] text-gray-700 leading-snug mt-0.5">{profil?.alamat || 'Alamat Masjid'}</p>
            <p className="text-[10px] text-gray-700 leading-snug">Telp. {profil?.nomor_kontak || '-'}</p>
          </div>
          <div className="w-16 shrink-0 hidden sm:block print:block" />
        </div>

        {/* Judul */}
        <div className="text-center mb-4">
          <h2 className="text-[13px] font-bold uppercase tracking-wide leading-snug">
            Daftar Penerima Gaji dan Biaya Pengganti Transport Petugas Ibadah
          </h2>
          <h3 className="text-[11px] font-semibold mt-0.5">
            Bulan {months[bulan]} {tahun}
          </h3>
        </div>

        {/* Tabel Ringkas */}
        <table className="w-full border-collapse border border-black text-[10px]" style={{ tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '5%' }} />
            <col style={{ width: '28%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '16%' }} />
          </colgroup>
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-black px-1.5 py-2 text-center font-bold align-middle">NO</th>
              <th className="border border-black px-2 py-2 text-left font-bold align-middle">NAMA PETUGAS</th>
              <th className="border border-black px-1.5 py-2 text-center font-bold align-middle">TUGAS</th>
              <th className="border border-black px-2 py-2 text-right font-bold align-middle">GAJI POKOK</th>
              <th className="border border-black px-2 py-2 text-right font-bold align-middle">TRANSPORT</th>
              <th className="border border-black px-2 py-2 text-right font-bold align-middle">JUMLAH</th>
              <th className="border border-black px-1.5 py-2 text-center font-bold align-middle">TANDA TANGAN</th>
            </tr>
          </thead>
          <tbody>
            {roster.map((item, index) => (
              <tr key={item.id || index} className="break-inside-avoid">
                <td className="border border-black px-1.5 py-2 text-center align-middle">{index + 1}</td>
                <td className="border border-black px-2 py-2 text-left align-middle font-medium break-words leading-tight">
                  {item.nama}
                </td>
                <td className="border border-black px-1.5 py-2 text-center align-middle capitalize whitespace-nowrap">
                  {item.role}
                </td>
                <td className="border border-black px-2 py-2 text-right align-middle tabular-nums whitespace-nowrap">
                  {formatCurrency(item.gaji)}
                </td>
                <td className="border border-black px-2 py-2 text-right align-middle tabular-nums whitespace-nowrap">
                  {formatCurrency(item.transport)}
                </td>
                <td className="border border-black px-2 py-2 text-right align-middle font-semibold tabular-nums whitespace-nowrap">
                  {formatCurrency(item.total)}
                </td>
                <td className="border border-black px-2 py-2 align-top h-12 text-[8px] text-gray-500">
                  {index + 1}.
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-gray-100 font-bold break-inside-avoid">
              <td colSpan="3" className="border border-black px-2 py-2 text-center align-middle tracking-wide">
                TOTAL KESELURUHAN
              </td>
              <td className="border border-black px-2 py-2 text-right align-middle tabular-nums whitespace-nowrap">
                {formatCurrency(totalGaji)}
              </td>
              <td className="border border-black px-2 py-2 text-right align-middle tabular-nums whitespace-nowrap">
                {formatCurrency(totalTransport)}
              </td>
              <td className="border border-black px-2 py-2 text-right align-middle tabular-nums whitespace-nowrap">
                {formatCurrency(grandTotal)}
              </td>
              <td className="border border-black px-1.5 py-2"></td>
            </tr>
          </tfoot>
        </table>

        {/* Tanda Tangan */}
        <div className="flex justify-between mt-8 px-4 break-inside-avoid text-[10px]">
          <div className="w-5/12 text-center">
            <p className="font-semibold">Mengetahui,</p>
            <p className="font-semibold">Ketua Takmir</p>
            <div className="h-16"></div>
            <p className="font-bold underline">{profil?.ketua_takmir || '(Nama Ketua Takmir)'}</p>
          </div>
          <div className="w-5/12 text-center">
            <p className="font-semibold">Marisa, {formatDate(new Date())}</p>
            <p className="font-semibold">Bendahara</p>
            <div className="h-16"></div>
            <p className="font-bold underline">{profil?.bendahara || '(Nama Bendahara)'}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
