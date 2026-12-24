/**
 * Shared payroll & attendance calculation helper.
 * Eliminates N+1 Supabase queries across LaporanGaji, CetakLaporanGaji,
 * and CetakDetailLaporanGaji by fetching monthly records in a single batch.
 */

export async function fetchPayrollRoster(supabase, { startDate, endDate, petugasId = null, statusFilter = null, includeProfil = false }) {
  let presensiQuery = supabase
    .from('presensi')
    .select('petugas_id, status, jadwal_id, tanggal, peran')
    .gte('tanggal', startDate)
    .lt('tanggal', endDate)

  if (petugasId) {
    presensiQuery = presensiQuery.eq('petugas_id', petugasId)
  }
  if (statusFilter && statusFilter !== 'Semua') {
    presensiQuery = presensiQuery.eq('status', statusFilter.toLowerCase())
  }

  const queries = [
    supabase.from('petugas').select('*').eq('is_active', true).order('nama'),
    supabase.from('biaya_transport').select('*'),
    supabase.from('jadwal_bulanan').select('*').gte('tanggal', startDate).lt('tanggal', endDate),
    supabase.from('jadwal').select('id, nama_sholat'),
    presensiQuery,
  ]

  if (includeProfil) {
    queries.push(supabase.from('profil_masjid').select('*').limit(1).maybeSingle())
  }

  const results = await Promise.all(queries)
  const [petugasRes, biayaRes, jadwalBulananRes, jadwalRes, presensiRes, profilRes] = results

  if (petugasRes.error) {
    return { error: petugasRes.error, roster: [], petugasList: [], biayaMap: {}, profil: null }
  }

  const petugasList = petugasRes.data || []

  const biayaMap = {}
  ;(biayaRes.data || []).forEach((b) => {
    if (!biayaMap[b.nama_sholat]) {
      biayaMap[b.nama_sholat] = {}
    }
    biayaMap[b.nama_sholat][b.peran] = b.nominal
  })

  const jadwalBulananMap = {}
  ;(jadwalBulananRes.data || []).forEach((j) => {
    if (!jadwalBulananMap[j.tanggal]) {
      jadwalBulananMap[j.tanggal] = {}
    }
    jadwalBulananMap[j.tanggal][j.nama_sholat] = j
  })

  const jadwalMap = {}
  ;(jadwalRes.data || []).forEach((j) => {
    jadwalMap[j.id] = j.nama_sholat
  })

  const presensiByPetugas = {}
  ;(presensiRes.data || []).forEach((pr) => {
    if (!presensiByPetugas[pr.petugas_id]) {
      presensiByPetugas[pr.petugas_id] = []
    }
    presensiByPetugas[pr.petugas_id].push(pr)
  })

  const petugasToProcess = petugasId
    ? petugasList.filter((p) => p.id === petugasId)
    : petugasList

  const roster = petugasToProcess.map((p) => {
    const presensiData = presensiByPetugas[p.id] || []
    let hadirMuadzin = 0
    let hadirImam = 0
    let hadirTanpaPenugasan = 0
    let izin = 0
    let alpha = 0
    let transport = 0
    let transportMuadzin = 0
    let transportImam = 0

    presensiData.forEach((pr) => {
      if (pr.status === 'hadir') {
        const namaSholat = jadwalMap[pr.jadwal_id]
        if (!namaSholat) return

        const jadwalBulanan = jadwalBulananMap[pr.tanggal]?.[namaSholat]
        let peran = pr.peran || null

        if (!peran && jadwalBulanan) {
          if (jadwalBulanan.muadzin_utama_id === p.id || jadwalBulanan.muadzin_cadangan_id === p.id) {
            peran = 'muadzin'
          } else if (jadwalBulanan.imam_utama_id === p.id || jadwalBulanan.imam_cadangan_id === p.id) {
            peran = 'imam'
          }
        }

        if (!peran) {
          peran = p.role === 'imam' ? 'imam' : p.role === 'muadzin' ? 'muadzin' : null
          if (peran) {
            hadirTanpaPenugasan++
          }
        }

        if (peran) {
          const nominal = biayaMap[namaSholat]?.[peran] || 0
          transport += nominal

          if (peran === 'imam') {
            hadirImam++
            transportImam += nominal
          } else if (peran === 'muadzin') {
            hadirMuadzin++
            transportMuadzin += nominal
          }
        }
      } else if (pr.status === 'izin') {
        izin++
      } else if (pr.status === 'alpha') {
        alpha++
      }
    })

    const gaji =
      p.role === 'relawan'
        ? 0
        : p.tipe_honor === 'per_hadir'
          ? (hadirImam + hadirMuadzin) * (p.honor_per_hadir || 0)
          : p.honor_bulanan || 0

    return {
      id: p.id,
      nama: p.nama,
      role: p.role,
      avatar_url: p.avatar_url,
      initials: (p.nama || 'U')
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2),
      hadir_muadzin: hadirMuadzin,
      hadir_imam: hadirImam,
      hadir_tanpa_penugasan: hadirTanpaPenugasan,
      izin: izin || '-',
      alpha: alpha || '-',
      transportMuadzin,
      transportImam,
      transport,
      gaji,
      total: transport + gaji,
    }
  })

  const rolePriority = {
    imam: 0,
    muadzin: 1,
    bilal: 2,
    marbot: 3,
    relawan: 4,
  }

  roster.sort((a, b) => {
    const pa = rolePriority[a.role] ?? 9
    const pb = rolePriority[b.role] ?? 9
    if (pa !== pb) return pa - pb
    return (a.nama || '').localeCompare(b.nama || '', 'id')
  })

  return {
    error: null,
    roster,
    petugasList,
    biayaMap,
    profil: includeProfil ? profilRes?.data || null : null,
  }
}
