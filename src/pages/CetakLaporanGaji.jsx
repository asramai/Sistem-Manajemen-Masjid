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
          padding: 6px 8px;
          vertical-align: middle;
          font-size: 10px;
          line-height: 1.3;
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
          @page { size: A4 portrait; margin: 12mm; }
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
        Tip: Pada dialog cetak, pilih tujuan <strong>Simpan sebagai PDF</strong> agar hasil teks &amp; garis tajam (vektor) saat di-zoom.
      </p>

      <div
        id="print-area"
        className="pdf-doc max-w-[210mm] mx-auto bg-white shadow-sm print:shadow-none p-8 print:p-0"
      >
        {/* Kop Surat */}
        <div className="flex items-center gap-4 mb-4 pb-3" style={{ borderBottom: '2px solid #000000' }}>
          <div className="w-16 h-16 shrink-0 flex items-center justify-center">
            {profil?.logo_url && (
              <img src={profil.logo_url} alt="Logo Masjid" className="w-16 h-16 object-contain" />
            )}
          </div>
          <div className="text-center flex-1 text-black">
            <h1 className="text-[15px] font-bold uppercase leading-snug tracking-wide">
              {profil?.nama_masjid || 'Nama Masjid'}
            </h1>
            <p className="text-[10px] leading-snug mt-0.5">{profil?.alamat || 'Alamat Masjid'}</p>
            <p className="text-[10px] leading-snug">Telp. {profil?.nomor_kontak || '-'}</p>
          </div>
          <div className="w-16 shrink-0" />
        </div>

        {/* Judul */}
        <div className="text-center mb-4 text-black">
          <h2 className="text-[12.5px] font-bold uppercase tracking-wide leading-snug">
            Daftar Penerima Gaji dan Biaya Pengganti Transport Petugas Ibadah
          </h2>
          <h3 className="text-[11px] font-bold mt-0.5">
            Bulan {months[bulan]} {tahun}
          </h3>
        </div>

        {/* Tabel Ringkas */}
        <table>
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
            <tr>
              <th style={{ textAlign: 'center' }}>NO</th>
              <th style={{ textAlign: 'left' }}>NAMA PETUGAS</th>
              <th style={{ textAlign: 'center' }}>TUGAS</th>
              <th style={{ textAlign: 'right' }}>GAJI POKOK</th>
              <th style={{ textAlign: 'right' }}>TRANSPORT</th>
              <th style={{ textAlign: 'right' }}>JUMLAH</th>
              <th style={{ textAlign: 'center' }}>TANDA TANGAN</th>
            </tr>
          </thead>
          <tbody>
            {roster.map((item, index) => (
              <tr key={item.id || index} style={{ breakInside: 'avoid' }}>
                <td style={{ textAlign: 'center' }}>{index + 1}</td>
                <td style={{ textAlign: 'left', fontWeight: 600, wordBreak: 'break-word' }}>{item.nama}</td>
                <td style={{ textAlign: 'center', textTransform: 'capitalize' }}>{item.role}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(item.gaji)}
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(item.transport)}
                </td>
                <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(item.total)}
                </td>
                <td style={{ verticalAlign: 'top', height: '48px', fontSize: '9px' }}>
                  {index + 1}.
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ breakInside: 'avoid' }}>
              <td colSpan="3" style={{ textAlign: 'center', letterSpacing: '0.03em' }}>
                TOTAL KESELURUHAN
              </td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {formatCurrency(totalGaji)}
              </td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {formatCurrency(totalTransport)}
              </td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {formatCurrency(grandTotal)}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>

        {/* Tanda Tangan */}
        <div className="flex justify-between mt-8 px-4 text-black text-[10px]" style={{ breakInside: 'avoid' }}>
          <div className="w-5/12 text-center">
            <p className="font-bold">Mengetahui,</p>
            <p className="font-bold">Ketua Takmir</p>
            <div className="h-16"></div>
            <p className="font-bold underline">{profil?.ketua_takmir || '(Nama Ketua Takmir)'}</p>
          </div>
          <div className="w-5/12 text-center">
            <p className="font-bold">Marisa, {formatDate(new Date())}</p>
            <p className="font-bold">Bendahara</p>
            <div className="h-16"></div>
            <p className="font-bold underline">{profil?.bendahara || '(Nama Bendahara)'}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
