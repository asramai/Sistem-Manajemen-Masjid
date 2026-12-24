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

function toNum(v) {
  return typeof v === 'number' ? v : 0
}

export default function CetakDetailLaporanGaji() {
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
      console.error('Error fetching cetak detail laporan:', error)
    }

    setProfil(profilData)
    setRoster(rosterData.filter((item) => item.role === 'imam' || item.role === 'muadzin'))
    setLoading(false)
  }

  const handlePrint = () => {
    window.print()
  }

  const totalHadirMuadzin = roster.reduce((sum, item) => sum + toNum(item.hadir_muadzin), 0)
  const totalHadirImam = roster.reduce((sum, item) => sum + toNum(item.hadir_imam), 0)
  const totalTanpaTugas = roster.reduce((sum, item) => sum + toNum(item.hadir_tanpa_penugasan), 0)
  const totalIzin = roster.reduce((sum, item) => sum + toNum(item.izin), 0)
  const totalAlpha = roster.reduce((sum, item) => sum + toNum(item.alpha), 0)
  const totalGaji = roster.reduce((sum, item) => sum + item.gaji, 0)
  const totalTransport = roster.reduce((sum, item) => sum + item.transport, 0)
  const totalTransportMuadzin = roster.reduce((sum, item) => sum + item.transportMuadzin, 0)
  const totalTransportImam = roster.reduce((sum, item) => sum + item.transportImam, 0)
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
          @page { size: A4 landscape; margin: 10mm; }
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
        className="max-w-[297mm] mx-auto bg-white shadow-sm print:shadow-none p-6 print:p-0 text-black"
      >
        {/* Kop Surat */}
        <div className="flex items-center gap-4 mb-3 border-b-2 border-black pb-2.5">
          <div className="w-14 h-14 shrink-0 flex items-center justify-center">
            {profil?.logo_url && (
              <img src={profil.logo_url} alt="Logo Masjid" className="w-14 h-14 object-contain" />
            )}
          </div>
          <div className="text-center flex-1">
            <h1 className="text-[15px] font-bold uppercase leading-snug tracking-wide">
              {profil?.nama_masjid || 'Nama Masjid'}
            </h1>
            <p className="text-[10px] text-gray-700 leading-snug">{profil?.alamat || 'Alamat Masjid'}</p>
            <p className="text-[10px] text-gray-700 leading-snug">Telp. {profil?.nomor_kontak || '-'}</p>
          </div>
          <div className="w-14 shrink-0 hidden sm:block print:block" />
        </div>

        {/* Judul */}
        <div className="text-center mb-3">
          <h2 className="text-[13px] font-bold uppercase tracking-wide leading-snug">
            Rincian Penerima Gaji dan Biaya Pengganti Transport Petugas Ibadah
          </h2>
          <h3 className="text-[11px] font-semibold mt-0.5">
            Bulan {months[bulan]} {tahun}
          </h3>
        </div>

        {/* Tabel Detail (Landscape 100% Proportional) */}
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse border border-black text-[9.5px]" style={{ tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '3.5%' }} />
              <col style={{ width: '17.5%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '4.5%' }} />
              <col style={{ width: '4.5%' }} />
              <col style={{ width: '10.2%' }} />
              <col style={{ width: '10.2%' }} />
              <col style={{ width: '10.2%' }} />
              <col style={{ width: '10.4%' }} />
              <col style={{ width: '11%' }} />
            </colgroup>
            <thead>
              <tr className="bg-gray-100 leading-tight">
                <th className="border border-black px-1 py-2 text-center font-bold align-middle">NO</th>
                <th className="border border-black px-2 py-2 text-left font-bold align-middle">NAMA &amp; PERAN</th>
                <th className="border border-black px-1 py-2 text-center font-bold align-middle">
                  HDR<br />MUADZIN
                </th>
                <th className="border border-black px-1 py-2 text-center font-bold align-middle">
                  HDR<br />IMAM
                </th>
                <th className="border border-black px-1 py-2 text-center font-bold align-middle">
                  TANPA<br />TUGAS
                </th>
                <th className="border border-black px-1 py-2 text-center font-bold align-middle">IZIN</th>
                <th className="border border-black px-1 py-2 text-center font-bold align-middle">ALPHA</th>
                <th className="border border-black px-1.5 py-2 text-right font-bold align-middle">
                  TRANSPORT<br />MUADZIN
                </th>
                <th className="border border-black px-1.5 py-2 text-right font-bold align-middle">
                  TRANSPORT<br />IMAM
                </th>
                <th className="border border-black px-1.5 py-2 text-right font-bold align-middle">
                  TOTAL<br />TRANSPORT
                </th>
                <th className="border border-black px-1.5 py-2 text-right font-bold align-middle">
                  GAJI<br />POKOK
                </th>
                <th className="border border-black px-1.5 py-2 text-right font-bold align-middle">
                  TOTAL<br />DITERIMA
                </th>
              </tr>
            </thead>
            <tbody>
              {roster.map((item, index) => (
                <tr key={item.id || index} className="break-inside-avoid">
                  <td className="border border-black px-1 py-1.5 text-center align-middle">{index + 1}</td>
                  <td className="border border-black px-2 py-1.5 text-left align-middle leading-tight break-words">
                    <span className="font-semibold">{item.nama}</span>
                    <span className="text-[8.5px] text-gray-600 capitalize block">{item.role}</span>
                  </td>
                  <td className="border border-black px-1 py-1.5 text-center align-middle tabular-nums">{item.hadir_muadzin}</td>
                  <td className="border border-black px-1 py-1.5 text-center align-middle tabular-nums">{item.hadir_imam}</td>
                  <td className="border border-black px-1 py-1.5 text-center align-middle tabular-nums">{item.hadir_tanpa_penugasan || '-'}</td>
                  <td className="border border-black px-1 py-1.5 text-center align-middle tabular-nums">{item.izin}</td>
                  <td className="border border-black px-1 py-1.5 text-center align-middle tabular-nums">{item.alpha}</td>
                  <td className="border border-black px-1.5 py-1.5 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(item.transportMuadzin)}</td>
                  <td className="border border-black px-1.5 py-1.5 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(item.transportImam)}</td>
                  <td className="border border-black px-1.5 py-1.5 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(item.transport)}</td>
                  <td className="border border-black px-1.5 py-1.5 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(item.gaji)}</td>
                  <td className="border border-black px-1.5 py-1.5 text-right align-middle font-bold tabular-nums whitespace-nowrap">{formatCurrency(item.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-gray-100 font-bold break-inside-avoid">
                <td colSpan="2" className="border border-black px-2 py-2 text-center align-middle tracking-wide">
                  TOTAL
                </td>
                <td className="border border-black px-1 py-2 text-center align-middle tabular-nums">{totalHadirMuadzin}</td>
                <td className="border border-black px-1 py-2 text-center align-middle tabular-nums">{totalHadirImam}</td>
                <td className="border border-black px-1 py-2 text-center align-middle tabular-nums">{totalTanpaTugas || '-'}</td>
                <td className="border border-black px-1 py-2 text-center align-middle tabular-nums">{totalIzin || '-'}</td>
                <td className="border border-black px-1 py-2 text-center align-middle tabular-nums">{totalAlpha || '-'}</td>
                <td className="border border-black px-1.5 py-2 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(totalTransportMuadzin)}</td>
                <td className="border border-black px-1.5 py-2 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(totalTransportImam)}</td>
                <td className="border border-black px-1.5 py-2 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(totalTransport)}</td>
                <td className="border border-black px-1.5 py-2 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(totalGaji)}</td>
                <td className="border border-black px-1.5 py-2 text-right align-middle tabular-nums whitespace-nowrap">{formatCurrency(grandTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Tanda Tangan */}
        <div className="flex justify-between mt-7 px-8 break-inside-avoid text-[10px]">
          <div className="w-4/12 text-center">
            <p className="font-semibold">Mengetahui,</p>
            <p className="font-semibold">Ketua Takmir</p>
            <div className="h-14"></div>
            <p className="font-bold underline">{profil?.ketua_takmir || '(Nama Ketua Takmir)'}</p>
          </div>
          <div className="w-4/12 text-center">
            <p className="font-semibold">Marisa, {formatDate(new Date())}</p>
            <p className="font-semibold">Bendahara</p>
            <div className="h-14"></div>
            <p className="font-bold underline">{profil?.bendahara || '(Nama Bendahara)'}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
