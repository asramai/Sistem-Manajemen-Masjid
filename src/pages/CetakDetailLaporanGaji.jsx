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
    <div className="min-h-screen bg-gray-100 print:bg-white py-6 print:py-0">
      <style>{`
        .pdf-doc {
          font-family: Arial, Helvetica, sans-serif;
          color: #000000;
        }
        .pdf-doc table {
          border-collapse: collapse;
          width: 100%;
          table-layout: fixed;
          border: 1px solid #000000;
        }
        .pdf-doc th, .pdf-doc td {
          border: 1px solid #000000;
          color: #000000;
          padding: 5px 5px;
          vertical-align: middle;
          font-size: 9px;
          line-height: 1.25;
        }
        .pdf-doc thead th {
          background-color: #f3f4f6 !important;
          font-weight: 700;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .pdf-doc tfoot td {
          background-color: #f3f4f6 !important;
          font-weight: 700;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          body { background: #ffffff !important; color: #000000 !important; }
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
          Cetak / Simpan PDF
        </button>
      </div>

      <p className="no-print text-center text-xs text-gray-600 mb-3">
        Tip: Pada dialog cetak, pilih orientasi <strong>Landscape</strong> &amp; tujuan <strong>Simpan sebagai PDF</strong> agar hasil tajam (vektor).
      </p>

      <div
        id="print-area"
        className="pdf-doc max-w-[297mm] mx-auto bg-white shadow-sm print:shadow-none p-6 print:p-0"
      >
        {/* Kop Surat */}
        <div className="flex items-center gap-4 mb-3 pb-2.5" style={{ borderBottom: '2px solid #000000' }}>
          <div className="w-14 h-14 shrink-0 flex items-center justify-center">
            {profil?.logo_url && (
              <img src={profil.logo_url} alt="Logo Masjid" className="w-14 h-14 object-contain" />
            )}
          </div>
          <div className="text-center flex-1 text-black">
            <h1 className="text-[15px] font-bold uppercase leading-snug tracking-wide">
              {profil?.nama_masjid || 'Nama Masjid'}
            </h1>
            <p className="text-[10px] leading-snug">{profil?.alamat || 'Alamat Masjid'}</p>
            <p className="text-[10px] leading-snug">Telp. {profil?.nomor_kontak || '-'}</p>
          </div>
          <div className="w-14 shrink-0" />
        </div>

        {/* Judul */}
        <div className="text-center mb-3 text-black">
          <h2 className="text-[13px] font-bold uppercase tracking-wide leading-snug">
            Rincian Penerima Gaji dan Biaya Pengganti Transport Petugas Ibadah
          </h2>
          <h3 className="text-[11px] font-bold mt-0.5">
            Bulan {months[bulan]} {tahun}
          </h3>
        </div>

        {/* Tabel Detail (Landscape 100% Proportional, Pure Black) */}
        <div className="overflow-x-auto print:overflow-visible">
          <table>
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
              <tr>
                <th style={{ textAlign: 'center' }}>NO</th>
                <th style={{ textAlign: 'left' }}>NAMA &amp; PERAN</th>
                <th style={{ textAlign: 'center' }}>HDR<br />MUADZIN</th>
                <th style={{ textAlign: 'center' }}>HDR<br />IMAM</th>
                <th style={{ textAlign: 'center' }}>TANPA<br />TUGAS</th>
                <th style={{ textAlign: 'center' }}>IZIN</th>
                <th style={{ textAlign: 'center' }}>ALPHA</th>
                <th style={{ textAlign: 'right' }}>TRANSPORT<br />MUADZIN</th>
                <th style={{ textAlign: 'right' }}>TRANSPORT<br />IMAM</th>
                <th style={{ textAlign: 'right' }}>TOTAL<br />TRANSPORT</th>
                <th style={{ textAlign: 'right' }}>GAJI<br />POKOK</th>
                <th style={{ textAlign: 'right' }}>TOTAL<br />DITERIMA</th>
              </tr>
            </thead>
            <tbody>
              {roster.map((item, index) => (
                <tr key={item.id || index} style={{ breakInside: 'avoid' }}>
                  <td style={{ textAlign: 'center' }}>{index + 1}</td>
                  <td style={{ textAlign: 'left', wordBreak: 'break-word' }}>
                    <div style={{ fontWeight: 700 }}>{item.nama}</div>
                    <div style={{ fontSize: '8px', textTransform: 'capitalize' }}>{item.role}</div>
                  </td>
                  <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{item.hadir_muadzin}</td>
                  <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{item.hadir_imam}</td>
                  <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{item.hadir_tanpa_penugasan || '-'}</td>
                  <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{item.izin}</td>
                  <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{item.alpha}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(item.transportMuadzin)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(item.transportImam)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(item.transport)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(item.gaji)}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(item.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ breakInside: 'avoid' }}>
                <td colSpan="2" style={{ textAlign: 'center', letterSpacing: '0.03em' }}>TOTAL</td>
                <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{totalHadirMuadzin}</td>
                <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{totalHadirImam}</td>
                <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{totalTanpaTugas || '-'}</td>
                <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{totalIzin || '-'}</td>
                <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{totalAlpha || '-'}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(totalTransportMuadzin)}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(totalTransportImam)}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(totalTransport)}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(totalGaji)}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(grandTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Tanda Tangan */}
        <div className="flex justify-between mt-7 px-8 text-black text-[10px]" style={{ breakInside: 'avoid' }}>
          <div className="w-4/12 text-center">
            <p className="font-bold">Mengetahui,</p>
            <p className="font-bold">Ketua Takmir</p>
            <div className="h-14"></div>
            <p className="font-bold underline">{profil?.ketua_takmir || '(Nama Ketua Takmir)'}</p>
          </div>
          <div className="w-4/12 text-center">
            <p className="font-bold">Marisa, {formatDate(new Date())}</p>
            <p className="font-bold">Bendahara</p>
            <div className="h-14"></div>
            <p className="font-bold underline">{profil?.bendahara || '(Nama Bendahara)'}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
