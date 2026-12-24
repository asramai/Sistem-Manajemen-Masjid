import React, { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../contexts/ToastContext'

const prayers = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya', 'Jumat']
const roles = ['imam', 'muadzin']

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(value)
}

export default function BiayaTransport() {
  const { addToast } = useToast()
  const [biayaMap, setBiayaMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('biaya_transport')
      .select('*')

    if (error) console.error('Error fetching biaya transport:', error)

    const map = {}
    ;(data || []).forEach((b) => {
      if (!map[b.nama_sholat]) {
        map[b.nama_sholat] = {}
      }
      map[b.nama_sholat][b.peran] = b.nominal
    })
    setBiayaMap(map)
    setLoading(false)
  }

  const handleNominalChange = (sholat, peran, value) => {
    setBiayaMap((prev) => ({
      ...prev,
      [sholat]: {
        ...prev[sholat],
        [peran]: Number(value) || 0,
      },
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    const rows = []

    for (const sholat of prayers) {
      for (const peran of roles) {
        rows.push({
          nama_sholat: sholat,
          peran,
          nominal: biayaMap[sholat]?.[peran] || 0,
        })
      }
    }

    try {
      const { error } = await supabase
        .from('biaya_transport')
        .upsert(rows, { onConflict: 'nama_sholat,peran' })

      if (error) {
        addToast('Gagal menyimpan biaya transport: ' + error.message, 'error')
      } else {
        addToast('Biaya transport berhasil disimpan!', 'success')
        fetchData()
      }
    } catch (err) {
      addToast('Terjadi kesalahan saat menyimpan', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter pt-8 pb-12 flex items-center justify-center min-h-[300px]">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <div className="ambient-bg flex-grow min-h-full">
      <div className="max-w-container-max mx-auto px-4 md:px-gutter pt-6 md:pt-8 pb-12 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <h1 className="font-h1 text-h1 text-on-surface mb-1">Biaya Pengganti Transport</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant">Kelola nominal biaya transport per peran untuk setiap waktu sholat.</p>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 bg-primary-container text-on-primary hover:bg-primary transition-colors px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[20px]">save</span>
            {saving ? 'Menyimpan...' : 'Simpan Semua'}
          </button>
        </div>

        {/* Info Card */}
        <div className="bg-surface-container-lowest border border-outline-variant/60 shadow-sm rounded-2xl p-5 flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined">info</span>
          </div>
          <div>
            <h2 className="font-semibold text-sm text-on-surface mb-0.5">Informasi Biaya Transport</h2>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Biaya transport dihitung setiap kali petugas tercatat hadir sesuai perannya (Imam atau Muadzin), lalu diakumulasi otomatis dengan gaji pokok pada laporan bulanan.
            </p>
          </div>
        </div>

        {/* Table */}
        <div className="bg-surface-container-lowest border border-outline-variant/60 shadow-sm rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-bright border-b border-outline-variant/60">
                  <th className="px-5 py-3.5 font-semibold text-xs text-on-surface-variant uppercase tracking-wider">Waktu Sholat</th>
                  <th className="px-5 py-3.5 font-semibold text-xs text-on-surface-variant uppercase tracking-wider text-center">Imam (Rp)</th>
                  <th className="px-5 py-3.5 font-semibold text-xs text-on-surface-variant uppercase tracking-wider text-center">Muadzin (Rp)</th>
                </tr>
              </thead>
              <tbody className="text-sm text-on-surface divide-y divide-outline-variant/40">
                {prayers.map((sholat) => {
                  const iconMap = {
                    Subuh: 'wb_twilight',
                    Dzuhur: 'wb_sunny',
                    Ashar: 'sunny',
                    Maghrib: 'nights_stay',
                    Isya: 'dark_mode',
                    Jumat: 'mosque',
                  }
                  return (
                    <tr key={sholat} className="hover:bg-surface-container-low/60 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-on-surface">
                        <span className="inline-flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[18px]">{iconMap[sholat] || 'schedule'}</span>
                          </span>
                          {sholat}
                        </span>
                      </td>
                      {roles.map((peran) => (
                        <td key={peran} className="px-5 py-3.5 text-center">
                          <div className="inline-flex items-center rounded-xl border border-outline-variant bg-surface-bright focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 overflow-hidden transition-all">
                            <span className="px-2.5 text-xs font-semibold text-on-surface-variant border-r border-outline-variant/50 bg-surface-container-low py-2">Rp</span>
                            <input
                              className="w-28 text-right px-3 py-2 bg-transparent outline-none text-sm font-semibold tabular-nums"
                              min="0"
                              type="number"
                              value={biayaMap[sholat]?.[peran] || 0}
                              onChange={(e) => handleNominalChange(sholat, peran, e.target.value)}
                            />
                          </div>
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
