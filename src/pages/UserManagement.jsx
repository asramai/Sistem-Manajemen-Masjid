import React, { useState, useEffect, useRef, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { useNavigate, Navigate } from 'react-router-dom'

const petugasRoles = ['imam', 'muadzin', 'relawan', 'bilal', 'marbot']
const honorTypes = ['per_hadir', 'bulanan']

const petugasRoleBadgeClass = {
  'imam': 'bg-slate-900 text-white border border-slate-900',
  'muadzin': 'bg-indigo-100 text-indigo-800 border border-indigo-200',
  'relawan': 'bg-amber-100 text-amber-800 border border-amber-200',
  'bilal': 'bg-emerald-100 text-emerald-800 border border-emerald-200',
  'marbot': 'bg-sky-100 text-sky-800 border border-sky-200',
}

const petugasRoleLabel = {
  'imam': 'Imam',
  'muadzin': 'Muadzin',
  'relawan': 'Relawan',
  'bilal': 'Bilal',
  'marbot': 'Marbot',
}

const PETUGAS_SORT_ORDER = {
  imam: 0,
  muadzin: 1,
  bilal: 2,
  marbot: 3,
  relawan: 4,
}

const roles = ['super_admin', 'admin', 'takmir', 'petugas']

const roleBadgeClass = {
  'super_admin': 'bg-primary text-on-primary',
  'admin': 'bg-primary-container text-on-primary-container',
  'takmir': 'bg-secondary-fixed text-on-secondary-fixed',
  'petugas': 'bg-secondary-container text-on-secondary-container',
}

const roleLabel = {
  'super_admin': 'Super Admin',
  'admin': 'Admin',
  'takmir': 'Takmir',
  'petugas': 'Petugas',
}

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(value)
}

function PetugasModal({ isOpen, petugas, onClose, onSuccess }) {
  const { addToast } = useToast()
  const [form, setForm] = useState({
    nama: '',
    role: 'imam',
    phone: '',
    email: '',
    password: '',
    tipe_honor: 'per_hadir',
    honor_per_hadir: '',
    honor_bulanan: '',
    is_active: true,
    avatar_url: '',
  })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      if (petugas) {
        setForm({
          nama: petugas.nama || '',
          role: petugas.role || 'imam',
          phone: petugas.phone || '',
          email: '',
          password: '',
          tipe_honor: petugas.tipe_honor || 'per_hadir',
          honor_per_hadir: petugas.honor_per_hadir || '',
          honor_bulanan: petugas.honor_bulanan || '',
          is_active: petugas.is_active ?? true,
          avatar_url: petugas.avatar_url || '',
        })
      } else {
        setForm({
          nama: '',
          role: 'imam',
          phone: '',
          email: '',
          password: '',
          tipe_honor: 'per_hadir',
          honor_per_hadir: '',
          honor_bulanan: '',
          is_active: true,
          avatar_url: '',
        })
      }
      setMessage('')
    }
  }, [isOpen, petugas])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
    setMessage('')
  }

  const resizeImage = (file, maxWidth = 400, maxHeight = 400, quality = 0.8) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        const img = new Image()
        img.onload = () => {
          let { width, height } = img

          if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height)
            width = Math.floor(width * ratio)
            height = Math.floor(height * ratio)
          }

          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          ctx.drawImage(img, 0, 0, width, height)

          canvas.toBlob(
            (blob) => {
              if (blob) {
                resolve(new File([blob], file.name.replace(/\.[^/.]+$/, '') + '.webp', { type: 'image/webp' }))
              } else {
                reject(new Error('Gagal memproses gambar'))
              }
            },
            'image/webp',
            quality
          )
        }
        img.onerror = () => reject(new Error('Gagal memuat gambar'))
        img.src = e.target.result
      }
      reader.onerror = () => reject(new Error('Gagal membaca file'))
      reader.readAsDataURL(file)
    })
  }

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      setUploading(true)
      const resizedFile = await resizeImage(file, 400, 400, 0.8)
      const fileExt = 'webp'
      const fileName = `${Math.random()}.${fileExt}`
      const filePath = `petugas/${fileName}`

      const { error: uploadError } = await supabase.storage.from('petugas-avatar').upload(filePath, resizedFile)

      if (uploadError) throw uploadError

      const { data } = supabase.storage.from('petugas-avatar').getPublicUrl(filePath)
      setForm((prev) => ({ ...prev, avatar_url: data.publicUrl }))
    } catch (err) {
      addToast('Gagal upload foto: ' + (err.message || err), 'error')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setMessage('')

    try {
      let userId = petugas?.id
      let authError = null

      if (!petugas?.id && form.email && form.password) {
        const { error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
        })

        if (error) {
          authError = error
        } else {
          userId = form.email
        }
      }

      if (!userId) {
        userId = crypto.randomUUID()
      }

      const data = {
        nama: form.nama,
        role: form.role,
        phone: form.phone || null,
        tipe_honor: form.tipe_honor,
        honor_per_hadir: form.tipe_honor === 'per_hadir' ? Number(form.honor_per_hadir) || 0 : 0,
        honor_bulanan: form.tipe_honor === 'bulanan' ? Number(form.honor_bulanan) || 0 : 0,
        is_active: form.is_active,
        avatar_url: form.avatar_url || null,
      }

      let result, error
      if (petugas?.id) {
        const res = await supabase.from('petugas').update(data).eq('id', petugas.id).select()
        result = res.data
        error = res.error
      } else {
        const res = await supabase.from('petugas').insert([{ ...data, id: userId }]).select()
        result = res.data
        error = res.error
      }

      if (error) {
        setMessage('Gagal menyimpan: ' + error.message)
      } else {
        if (authError) {
          setMessage('Petugas berhasil disimpan, tapi akun login gagal dibuat: ' + authError.message + '. Anda bisa buat akun manual di Supabase Dashboard > Authentication > Users.')
        } else {
          setMessage('Berhasil disimpan!')
        }
        onSuccess?.(result?.[0])
        setTimeout(() => {
          onClose()
        }, 1500)
      }
    } catch (err) {
      setMessage('Gagal: ' + (err.message || err))
    } finally {
      setSaving(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose}></div>
      <div className="relative bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant/60 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-outline-variant flex justify-between items-center">
          <h3 className="font-h3 text-h3 text-on-surface">{petugas ? 'Edit Petugas' : 'Tambah Petugas Baru'}</h3>
          <button onClick={onClose} className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-lg transition-colors">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex flex-col gap-xs">
            <label className="font-label-md text-label-md text-on-surface" htmlFor="nama">Nama Lengkap</label>
            <input
              className="w-full px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
              id="nama"
              name="nama"
              placeholder="Masukkan nama lengkap"
              required
              type="text"
              value={form.nama}
              onChange={handleChange}
            />
          </div>

          <div className="flex flex-col gap-xs">
            <label className="font-label-md text-label-md text-on-surface" htmlFor="email">Email (opsional - untuk akun login petugas)</label>
            <input
              className="w-full px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
              id="email"
              name="email"
              placeholder="contoh: ahmad@masjidpohuwato.id"
              type="email"
              value={form.email}
              onChange={handleChange}
            />
            <p className="text-xs text-on-surface-variant">Kosongkan jika tidak ingin membuat akun login sekarang. Akun bisa dibuat manual nanti.</p>
          </div>

          {!petugas && form.email && (
            <div className="flex flex-col gap-xs">
              <label className="font-label-md text-label-md text-on-surface" htmlFor="password">Password Akun</label>
              <input
                className="w-full px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                id="password"
                name="password"
                placeholder="Password untuk login petugas"
                type="text"
                value={form.password}
                onChange={handleChange}
              />
              <p className="text-xs text-on-surface-variant">Isi hanya jika email diisi dan ingin membuat akun login sekarang.</p>
            </div>
          )}

          <div className="flex flex-col gap-xs">
            <label className="font-label-md text-label-md text-on-surface" htmlFor="role">Peran</label>
            <select
              className="w-full px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
              id="role"
              name="role"
              value={form.role}
              onChange={handleChange}
            >
              {petugasRoles.map((role) => (
                <option key={role} value={role}>{petugasRoleLabel[role]}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-xs">
            <label className="font-label-md text-label-md text-on-surface" htmlFor="phone">Nomor Telepon</label>
            <input
              className="w-full px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
              id="phone"
              name="phone"
              placeholder="Contoh: +62 812-3456-7890"
              type="text"
              value={form.phone}
              onChange={handleChange}
            />
          </div>

          <div className="flex flex-col gap-xs">
            <label className="font-label-md text-label-md text-on-surface" htmlFor="tipe_honor">Tipe Honor</label>
            <select
              className="w-full px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
              id="tipe_honor"
              name="tipe_honor"
              value={form.tipe_honor}
              onChange={handleChange}
            >
              {honorTypes.map((type) => (
                <option key={type} value={type}>{type === 'per_hadir' ? 'Per Kehadiran' : 'Bulanan (Flat)'}</option>
              ))}
            </select>
          </div>

          {form.tipe_honor === 'per_hadir' && (
            <div className="flex flex-col gap-xs">
              <label className="font-label-md text-label-md text-on-surface" htmlFor="honor_per_hadir">Honor Per Kehadiran (Rp)</label>
              <input
                className="w-full px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                id="honor_per_hadir"
                name="honor_per_hadir"
                placeholder="Contoh: 50000"
                required
                type="number"
                min="0"
                value={form.honor_per_hadir}
                onChange={handleChange}
              />
            </div>
          )}

          {form.tipe_honor === 'bulanan' && (
            <div className="flex flex-col gap-xs">
              <label className="font-label-md text-label-md text-on-surface" htmlFor="honor_bulanan">Honor Bulanan (Rp)</label>
              <input
                className="w-full px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                id="honor_bulanan"
                name="honor_bulanan"
                placeholder="Contoh: 1500000"
                required
                type="number"
                min="0"
                value={form.honor_bulanan}
                onChange={handleChange}
              />
            </div>
          )}

          <div className="flex flex-col gap-xs">
            <label className="font-label-md text-label-md text-on-surface">Foto Petugas</label>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-surface-container-high overflow-hidden border-2 border-outline-variant flex items-center justify-center">
                {form.avatar_url ? (
                  <img alt="Preview" className="w-full h-full object-cover" src={form.avatar_url} />
                ) : (
                  <span className="material-symbols-outlined text-2xl text-on-surface-variant">person</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-4 py-2 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-high transition-colors font-body-md"
              >
                {uploading ? 'Mengupload...' : form.avatar_url ? 'Ganti Foto' : 'Upload Foto'}
              </button>
              <input
                ref={fileRef}
                className="hidden"
                accept="image/*"
                onChange={handleFileChange}
                type="file"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              className="rounded border-outline-variant text-primary focus:ring-primary"
              id="is_active"
              name="is_active"
              type="checkbox"
              checked={form.is_active}
              onChange={handleChange}
            />
            <label className="font-body-md text-body-md text-on-surface cursor-pointer" htmlFor="is_active">Aktif</label>
          </div>

          {message && (
            <div className={`p-3 rounded-lg text-sm ${message.includes('Gagal') ? 'bg-error-container text-on-error-container' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
              {message}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-outline-variant">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-high transition-colors font-body-md">
              Batal
            </button>
            <button type="submit" disabled={saving || uploading} className="px-6 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-container transition-colors font-label-md font-semibold disabled:opacity-50">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function DeleteConfirmModal({ isOpen, onClose, onConfirm, title, subtitle }) {
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    setDeleting(true)
    await onConfirm()
    setDeleting(false)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose}></div>
      <div className="relative bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant/60 w-full max-w-sm p-6">
        <div className="flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-full bg-error-container flex items-center justify-center text-error">
            <span className="material-symbols-outlined text-[24px]">warning</span>
          </div>
          <div>
            <h3 className="font-h3 text-h3 text-on-surface mb-1">{title}</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant">{subtitle}</p>
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-high transition-colors font-body-md">
            Batal
          </button>
          <button onClick={handleDelete} disabled={deleting} className="px-6 py-2 rounded-lg bg-error text-on-error hover:opacity-90 transition-colors font-label-md font-semibold disabled:opacity-50">
            {deleting ? 'Menghapus...' : 'Hapus'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function UserManagement() {
  const { profile, signOut } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()

  if (profile?.role !== 'super_admin') {
    return <Navigate to="/profil" replace />
  }
  const [users, setUsers] = useState([])
  const [petugasList, setPetugasList] = useState([])
  const [profilMasjid, setProfilMasjid] = useState(null)
  const [savingProfil, setSavingProfil] = useState(false)
  const [currentTab, setCurrentTab] = useState('identitas')
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingPetugas, setEditingPetugas] = useState(null)
  const [deletingPetugas, setDeletingPetugas] = useState(null)
  const [createdPassword, setCreatedPassword] = useState('')
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [savingUser, setSavingUser] = useState(false)
  const [userForm, setUserForm] = useState({ nama: '', email: '', password: '', role: 'admin', phone: '', petugas_id: '' })
  const [petugasWithoutAccount, setPetugasWithoutAccount] = useState([])
  const [petugasSearch, setPetugasSearch] = useState('')
  const [petugasRoleFilter, setPetugasRoleFilter] = useState('semua')
  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState('semua')
  const [editingUser, setEditingUser] = useState(null)
  const [editUserForm, setEditUserForm] = useState({ nama: '', phone: '' })
  const [savingEditUser, setSavingEditUser] = useState(false)
  const [resettingUser, setResettingUser] = useState(null)
  const [newUserPassword, setNewUserPassword] = useState('')
  const [showResetPassword, setShowResetPassword] = useState(false)
  const [savingResetPassword, setSavingResetPassword] = useState(false)
  const [deletingUser, setDeletingUser] = useState(null)

  const filteredPetugas = useMemo(() => {
    const q = petugasSearch.trim().toLowerCase()
    return [...petugasList]
      .filter((p) => {
        const matchRole = petugasRoleFilter === 'semua' || p.role === petugasRoleFilter
        const matchSearch =
          !q ||
          (p.nama || '').toLowerCase().includes(q) ||
          (p.phone || '').toLowerCase().includes(q) ||
          (p.role || '').toLowerCase().includes(q)
        return matchRole && matchSearch
      })
      .sort((a, b) => {
        const pa = PETUGAS_SORT_ORDER[a.role] ?? 9
        const pb = PETUGAS_SORT_ORDER[b.role] ?? 9
        if (pa !== pb) return pa - pb
        return (a.nama || '').localeCompare(b.nama || '', 'id')
      })
  }, [petugasList, petugasSearch, petugasRoleFilter])

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    return users.filter((u) => {
      const matchRole = userRoleFilter === 'semua' || u.role === userRoleFilter
      const matchSearch =
        !q ||
        (u.nama || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
      return matchRole && matchSearch
    })
  }, [users, userSearch, userRoleFilter])

  const petugasStats = useMemo(() => ({
    imam: petugasList.filter((p) => p.role === 'imam').length,
    muadzin: petugasList.filter((p) => p.role === 'muadzin').length,
    relawan: petugasList.filter((p) => p.role === 'relawan').length,
  }), [petugasList])

  useEffect(() => {
    fetchData()
  }, [])

  useEffect(() => {
    if (userModalOpen) {
      fetchPetugasWithoutAccount()
    }
  }, [userModalOpen])

  useEffect(() => {
    if (userForm.role !== 'petugas') {
      setUserForm((prev) => ({ ...prev, petugas_id: '' }))
    }
  }, [userForm.role])

  const fetchPetugasWithoutAccount = async () => {
    const { data, error } = await supabase
      .from('petugas')
      .select('id, nama, role')
      .is('auth_user_id', null)
      .order('nama')

    if (error) {
      console.error('Error fetching petugas without account:', error)
    } else {
      setPetugasWithoutAccount(data || [])
    }
  }

  const fetchData = async () => {
    setLoading(true)
    const { data: profilesData, error: profilesError } = await supabase
      .from('profiles')
      .select('*')
      .order('nama')

    const { data: petugasData, error: petugasError } = await supabase
      .from('petugas')
      .select('*')
      .order('nama')

    const { data: profilData } = await supabase
      .from('profil_masjid')
      .select('*')
      .limit(1)
      .maybeSingle()

    if (profilesError) console.error('Error fetching profiles:', profilesError)
    if (petugasError) console.error('Error fetching petugas:', petugasError)

    setUsers(profilesData || [])
    setPetugasList(petugasData || [])
    setProfilMasjid(profilData)
    setLoading(false)
  }

  const invokeManageUser = async (payload) => {
    const { data, error } = await supabase.functions.invoke('manage-user', { body: payload })
    if (error) {
      let msg = error.message
      if (typeof error.context?.text === 'function') {
        const text = await error.context.text().catch(() => '')
        try {
          msg = JSON.parse(text)?.error || text || msg
        } catch {
          msg = text || msg
        }
      }
      if (msg?.toLowerCase().includes('failed to send a request')) {
        msg = 'Edge Function manage-user belum di-deploy ke Supabase.'
      }
      throw new Error(msg || 'Gagal memproses permintaan')
    }
    if (data?.error) throw new Error(data.error)
    return data
  }

  const handleRoleChange = async (id, newRole) => {
    if (id === profile?.id && newRole !== 'super_admin') {
      addToast('Tidak dapat menurunkan peran akun sendiri.', 'warning')
      return
    }
    try {
      await invokeManageUser({ action: 'update_role', user_id: id, role: newRole })
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role: newRole } : u)))
      addToast(`Peran pengguna diubah menjadi ${roleLabel[newRole] || newRole}.`, 'success')
    } catch (err) {
      // Fallback ke update langsung via RLS jika Edge Function belum di-deploy
      const { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', id)
      if (error) {
        addToast('Gagal mengubah peran: ' + (err.message || error.message), 'error')
      } else {
        setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role: newRole } : u)))
        addToast(`Peran pengguna diubah menjadi ${roleLabel[newRole] || newRole}.`, 'success')
      }
    }
  }

  const openEditUser = (user) => {
    setEditingUser(user)
    setEditUserForm({ nama: user.nama || '', phone: user.phone || '' })
  }

  const handleSaveEditUser = async (e) => {
    e.preventDefault()
    if (!editingUser) return
    const nama = editUserForm.nama.trim()
    if (!nama) {
      addToast('Nama wajib diisi.', 'warning')
      return
    }
    setSavingEditUser(true)
    try {
      await invokeManageUser({
        action: 'update_profile',
        user_id: editingUser.id,
        nama,
        phone: editUserForm.phone.trim() || null,
      })
      setUsers((prev) =>
        prev.map((u) => (u.id === editingUser.id ? { ...u, nama, phone: editUserForm.phone.trim() || null } : u))
      )
      addToast('Data pengguna berhasil diperbarui!', 'success')
      setEditingUser(null)
    } catch (err) {
      const { error } = await supabase
        .from('profiles')
        .update({ nama, phone: editUserForm.phone.trim() || null })
        .eq('id', editingUser.id)
      if (error) {
        addToast('Gagal memperbarui pengguna: ' + (err.message || error.message), 'error')
      } else {
        setUsers((prev) =>
          prev.map((u) => (u.id === editingUser.id ? { ...u, nama, phone: editUserForm.phone.trim() || null } : u))
        )
        addToast('Data pengguna berhasil diperbarui!', 'success')
        setEditingUser(null)
      }
    } finally {
      setSavingEditUser(false)
    }
  }

  const openResetPassword = (user) => {
    setResettingUser(user)
    setNewUserPassword('')
    setShowResetPassword(false)
  }

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#!'
    let pw = ''
    for (let i = 0; i < 10; i++) {
      pw += chars[Math.floor(Math.random() * chars.length)]
    }
    setNewUserPassword(pw)
    setShowResetPassword(true)
  }

  const handleSaveResetPassword = async (e) => {
    e.preventDefault()
    if (!resettingUser) return
    if (newUserPassword.length < 8) {
      addToast('Password baru minimal 8 karakter.', 'warning')
      return
    }
    setSavingResetPassword(true)
    try {
      await invokeManageUser({
        action: 'reset_password',
        user_id: resettingUser.id,
        password: newUserPassword,
      })
      addToast(`Password untuk ${resettingUser.nama} berhasil direset!`, 'success')
      setResettingUser(null)
      setNewUserPassword('')
    } catch (err) {
      addToast('Gagal reset password: ' + (err.message || err), 'error')
    } finally {
      setSavingResetPassword(false)
    }
  }

  const handleDeleteUser = async () => {
    if (!deletingUser) return
    try {
      await invokeManageUser({ action: 'delete_user', user_id: deletingUser.id })
      setUsers((prev) => prev.filter((u) => u.id !== deletingUser.id))
      fetchPetugasWithoutAccount()
      addToast(`Akun ${deletingUser.nama} berhasil dihapus.`, 'success')
    } catch (err) {
      addToast('Gagal menghapus akun: ' + (err.message || err), 'error')
    }
  }

  const handleAddPetugas = (newPetugas) => {
    setPetugasList((prev) => [newPetugas, ...prev])
    setModalOpen(false)
  }

  const handleUpdatePetugas = (updated) => {
    setPetugasList((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
    setModalOpen(false)
    setEditingPetugas(null)
  }

  const handleDeletePetugas = async () => {
    if (!deletingPetugas?.id) return
    const { error } = await supabase.from('petugas').delete().eq('id', deletingPetugas.id)
    if (error) {
      addToast('Gagal menghapus petugas: ' + error.message, 'error')
    } else {
      setPetugasList((prev) => prev.filter((p) => p.id !== deletingPetugas.id))
    }
    setDeletingPetugas(null)
  }

  const handleSaveProfil = async (e) => {
    e.preventDefault()
    setSavingProfil(true)
    const formData = new FormData(e.target)
    const data = {
      nama_masjid: formData.get('nama_masjid'),
      alamat: formData.get('alamat'),
      nomor_kontak: formData.get('nomor_kontak'),
      ketua_takmir: formData.get('ketua_takmir'),
      sekretaris: formData.get('sekretaris'),
      bendahara: formData.get('bendahara'),
    }

    let result
    if (profilMasjid?.id) {
      result = await supabase.from('profil_masjid').update(data).eq('id', profilMasjid.id).select()
    } else {
      result = await supabase.from('profil_masjid').insert([data]).select()
    }

    if (result.error) {
      addToast('Gagal menyimpan profil: ' + result.error.message, 'error')
    } else {
      setProfilMasjid(result.data?.[0])
      addToast('Profil masjid berhasil disimpan!', 'success')
    }
    setSavingProfil(false)
  }

  const handleSaveUser = async (e) => {
    e.preventDefault()
    if ((userForm.password || '').length < 8) {
      addToast('Password minimal 8 karakter.', 'warning')
      return
    }
    setSavingUser(true)
    try {
      const { data, error } = await supabase.functions.invoke('create-user', {
        body: {
          email: userForm.email.trim(),
          password: userForm.password,
          nama: userForm.nama.trim(),
          role: userForm.role,
          phone: userForm.phone || null,
          petugas_id: userForm.role === 'petugas' ? userForm.petugas_id || null : null,
        },
      })

      if (error) {
        const msg = error.context ? await error.context.text().catch(() => error.message) : error.message
        throw new Error(msg || 'Gagal membuat akun')
      }
      if (data?.error) throw new Error(data.error)

      addToast('Akun berhasil dibuat!', 'success')
      setUserForm({ nama: '', email: '', password: '', role: 'admin', phone: '', petugas_id: '' })
      setUserModalOpen(false)
      fetchData()
      fetchPetugasWithoutAccount()
    } catch (err) {
      addToast('Gagal membuat akun: ' + (err.message || err), 'error')
    } finally {
      setSavingUser(false)
    }
  }

  const openAdd = () => {
    setEditingPetugas(null)
    setCreatedPassword('')
    setModalOpen(true)
  }

  const openEdit = (p) => {
    setEditingPetugas(p)
    setCreatedPassword('')
    setModalOpen(true)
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
            <h1 className="font-h1 text-h1 text-on-surface mb-1">Profil &amp; Manajemen</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Kelola identitas masjid, daftar petugas ibadah, relawan, dan pengguna sistem.
            </p>
          </div>
          {currentTab === 'petugas' && (
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 bg-primary-container text-on-primary hover:bg-primary transition-colors px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm"
            >
              <span className="material-symbols-outlined text-[20px]">add</span>
              Tambah Petugas
            </button>
          )}
          {currentTab === 'pengguna' && (
            <button
              onClick={() => setUserModalOpen(true)}
              className="inline-flex items-center gap-2 bg-primary-container text-on-primary hover:bg-primary transition-colors px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm"
            >
              <span className="material-symbols-outlined text-[20px]">person_add</span>
              Tambah Akun
            </button>
          )}
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Imam</p>
            <p className="text-2xl font-bold text-on-surface mt-1">{petugasStats.imam}</p>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Muadzin</p>
            <p className="text-2xl font-bold text-on-surface mt-1">{petugasStats.muadzin}</p>
          </div>
          <div className="bg-surface-container-lowest border border-amber-200/80 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Relawan</p>
            <p className="text-2xl font-bold text-amber-700 mt-1">{petugasStats.relawan}</p>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Akun Pengguna</p>
            <p className="text-2xl font-bold text-primary mt-1">{users.length}</p>
          </div>
        </div>

        {/* Segmented Tabs */}
        <div className="overflow-x-auto hide-scrollbar">
          <div className="bg-surface-container-lowest border border-outline-variant/60 shadow-sm rounded-2xl p-1.5 inline-flex gap-1 min-w-max">
            {[
              { id: 'identitas', label: 'Identitas Masjid', icon: 'account_balance' },
              { id: 'petugas', label: `Petugas Ibadah (${petugasList.length})`, icon: 'group' },
              { id: 'pengguna', label: `Pengguna Sistem (${users.length})`, icon: 'people' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setCurrentTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  currentTab === tab.id
                    ? 'bg-primary-container text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab 1: Identitas Masjid */}
        {currentTab === 'identitas' && (
          <div className="bg-surface-container-lowest border border-outline-variant/60 shadow-sm rounded-2xl p-5 md:p-7 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-outline-variant/50">
              <div className="w-20 h-20 rounded-2xl border border-outline-variant/60 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                {profilMasjid?.logo_url ? (
                  <img src={profilMasjid.logo_url} alt="Logo Masjid" className="w-full h-full object-contain p-1.5" />
                ) : (
                  <span className="material-symbols-outlined text-4xl text-primary/40">mosque</span>
                )}
              </div>
              <div>
                <h2 className="font-semibold text-base text-on-surface">{profilMasjid?.nama_masjid || 'Identitas Masjid (Kop Surat)'}</h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Logo, nama, alamat, dan nama pengurus ini dipakai otomatis di halaman Login, Sidebar, dan seluruh laporan PDF.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveProfil} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-on-surface block mb-1.5">Nama Masjid</label>
                  <input name="nama_masjid" defaultValue={profilMasjid?.nama_masjid || ''} className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm" required />
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-on-surface block mb-1.5">Alamat Lengkap</label>
                  <textarea name="alamat" defaultValue={profilMasjid?.alamat || ''} rows="2" className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"></textarea>
                </div>
                <div>
                  <label className="text-xs font-semibold text-on-surface block mb-1.5">Nomor Kontak</label>
                  <input name="nomor_kontak" defaultValue={profilMasjid?.nomor_kontak || ''} className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-on-surface block mb-1.5">Logo Masjid (URL / Upload)</label>
                  <div className="flex gap-2">
                    <input name="logo_url" id="logo_url" defaultValue={profilMasjid?.logo_url || ''} className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm" />
                    <button type="button" onClick={() => document.getElementById('logo_file').click()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-outline-variant hover:bg-surface-container-high transition-colors text-xs font-semibold shrink-0">
                      <span className="material-symbols-outlined text-[16px]">upload</span>
                      Upload
                    </button>
                    <input id="logo_file" type="file" accept="image/*" className="hidden" onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      try {
                        const fileExt = file.name.split('.').pop() || 'png'
                        const fileName = `${crypto.randomUUID()}.${fileExt}`
                        const filePath = `logo/${fileName}`
                        const { error: uploadError } = await supabase.storage.from('logo').upload(filePath, file)
                        if (uploadError) throw uploadError
                        const { data } = supabase.storage.from('logo').getPublicUrl(filePath)
                        document.getElementById('logo_url').value = data.publicUrl
                        addToast('Logo berhasil diunggah. Klik Simpan Identitas untuk menerapkan.', 'info')
                      } catch (err) {
                        addToast('Gagal upload logo: ' + (err.message || err), 'error')
                      }
                    }} />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-outline-variant/50 space-y-4">
                <h3 className="text-sm font-semibold text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[18px]">draw</span>
                  Pengurus (Tanda Tangan Laporan PDF)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-on-surface block mb-1.5">Ketua Takmir</label>
                    <input name="ketua_takmir" defaultValue={profilMasjid?.ketua_takmir || ''} className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-on-surface block mb-1.5">Sekretaris</label>
                    <input name="sekretaris" defaultValue={profilMasjid?.sekretaris || ''} className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-on-surface block mb-1.5">Bendahara</label>
                    <input name="bendahara" defaultValue={profilMasjid?.bendahara || ''} className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm" />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button type="submit" disabled={savingProfil} className="inline-flex items-center gap-2 bg-primary-container text-on-primary hover:bg-primary transition-colors px-6 py-2.5 rounded-xl text-sm font-semibold shadow-sm disabled:opacity-50">
                  <span className="material-symbols-outlined text-[18px]">save</span>
                  {savingProfil ? 'Menyimpan...' : 'Simpan Identitas Masjid'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Tab 2: Daftar Petugas Ibadah */}
        {currentTab === 'petugas' && (
          <div className="space-y-4">
            {/* Search & Role Filter Bar */}
            <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">search</span>
                <input
                  type="text"
                  value={petugasSearch}
                  onChange={(e) => setPetugasSearch(e.target.value)}
                  placeholder="Cari nama atau nomor HP petugas..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {['semua', ...petugasRoles].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPetugasRoleFilter(r)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                      petugasRoleFilter === r
                        ? 'bg-primary-container text-on-primary'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    {r === 'semua' ? `Semua (${petugasList.length})` : `${petugasRoleLabel[r]} (${petugasList.filter((p) => p.role === r).length})`}
                  </button>
                ))}
              </div>
            </div>

            {filteredPetugas.length === 0 ? (
              <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-10 text-center shadow-sm">
                <span className="material-symbols-outlined text-5xl text-on-surface-variant/50 mb-2">group_off</span>
                <p className="text-sm text-on-surface-variant">Tidak ada petugas yang sesuai dengan filter.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {filteredPetugas.map((p) => (
                  <div
                    key={p.id}
                    className="bg-surface-container-lowest border border-outline-variant/60 shadow-sm rounded-2xl p-4 hover:shadow-md transition-all flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-full bg-surface-container-highest overflow-hidden shrink-0 border-2 border-primary/10">
                        {p.avatar_url ? (
                          <img alt={p.nama} className="w-full h-full object-cover" src={p.avatar_url} />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-secondary font-bold text-sm">
                            {p.nama.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-sm text-on-surface truncate">{p.nama}</h4>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${petugasRoleBadgeClass[p.role] || 'bg-gray-100 text-gray-800'}`}>
                            {petugasRoleLabel[p.role] || p.role}
                          </span>
                          <span className="text-xs text-on-surface-variant truncate">{p.phone || '-'}</span>
                        </div>
                        <p className="text-xs text-on-surface-variant mt-1">
                          {p.role === 'relawan'
                            ? 'Tanpa gaji pokok (hanya transport)'
                            : `Honor: ${p.tipe_honor === 'per_hadir' ? formatCurrency(p.honor_per_hadir || 0) + '/hadir' : formatCurrency(p.honor_bulanan || 0) + '/bulan'}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => openEdit(p)}
                        className="p-2 text-on-surface-variant hover:bg-surface-container-high hover:text-primary rounded-xl transition-colors"
                        title="Edit"
                      >
                        <span className="material-symbols-outlined text-[20px]">edit</span>
                      </button>
                      <button
                        onClick={() => setDeletingPetugas(p)}
                        className="p-2 text-on-surface-variant hover:bg-error-container hover:text-error rounded-xl transition-colors"
                        title="Hapus"
                      >
                        <span className="material-symbols-outlined text-[20px]">delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Daftar Pengguna Sistem */}
        {currentTab === 'pengguna' && (
          <div className="space-y-4">
            {/* Search & Role Filter Bar */}
            <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">search</span>
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama, email, atau nomor HP pengguna..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                />
              </div>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm font-medium text-on-surface"
              >
                <option value="semua">Semua Peran ({users.length})</option>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel[r]} ({users.filter((u) => u.role === r).length})
                  </option>
                ))}
              </select>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-10 text-center shadow-sm">
                <span className="material-symbols-outlined text-5xl text-on-surface-variant/50 mb-2">person_off</span>
                <p className="text-sm text-on-surface-variant">Tidak ada akun pengguna yang sesuai dengan filter.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {filteredUsers.map((user) => (
                  <div
                    key={user.id}
                    className="bg-surface-container-lowest border border-outline-variant/60 shadow-sm rounded-2xl p-4 hover:shadow-md transition-all flex flex-col gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-surface-container-highest overflow-hidden shrink-0 border-2 border-primary/10 flex items-center justify-center text-secondary font-bold text-sm">
                        {user.avatar_url ? (
                          <img alt={user.nama} className="w-full h-full object-cover" src={user.avatar_url} />
                        ) : (
                          user.nama.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-semibold text-sm text-on-surface truncate" title={user.nama}>{user.nama}</h4>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider font-bold shrink-0 ${roleBadgeClass[user.role] || 'bg-gray-100 text-gray-800'}`}>
                            {roleLabel[user.role] || user.role}
                          </span>
                          <span className="text-xs text-on-surface-variant truncate">{user.email || user.phone || '-'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-outline-variant/40">
                      <select
                        className="border border-outline-variant rounded-xl py-1.5 px-2.5 text-xs font-semibold bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none disabled:opacity-60"
                        value={user.role}
                        disabled={user.id === profile?.id}
                        title={user.id === profile?.id ? 'Tidak dapat mengubah peran akun sendiri' : 'Ubah peran'}
                        onChange={(e) => handleRoleChange(user.id, e.target.value)}
                      >
                        {roles.map((role) => (
                          <option key={role} value={role}>{roleLabel[role]}</option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditUser(user)}
                          className="p-2 text-on-surface-variant hover:bg-surface-container-high hover:text-primary rounded-xl transition-colors"
                          title="Edit nama & no HP"
                        >
                          <span className="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openResetPassword(user)}
                          className="p-2 text-on-surface-variant hover:bg-amber-100 hover:text-amber-800 rounded-xl transition-colors"
                          title="Reset password"
                        >
                          <span className="material-symbols-outlined text-[18px]">lock_reset</span>
                        </button>
                        {user.id !== profile?.id && (
                          <button
                            type="button"
                            onClick={() => setDeletingUser(user)}
                            className="p-2 text-on-surface-variant hover:bg-error-container hover:text-error rounded-xl transition-colors"
                            title="Hapus akun"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      {/* Modals */}
      <PetugasModal
        isOpen={modalOpen}
        petugas={editingPetugas}
        onClose={() => {
          setModalOpen(false)
          setEditingPetugas(null)
        }}
        onSuccess={editingPetugas ? handleUpdatePetugas : handleAddPetugas}
      />

      <DeleteConfirmModal
        isOpen={!!deletingPetugas}
        onClose={() => setDeletingPetugas(null)}
        onConfirm={handleDeletePetugas}
        title="Hapus Petugas?"
        subtitle={`Yakin ingin menghapus ${deletingPetugas?.nama}? Data ini tidak dapat dikembalikan.`}
      />

      <DeleteConfirmModal
        isOpen={!!deletingUser}
        onClose={() => setDeletingUser(null)}
        onConfirm={handleDeleteUser}
        title="Hapus Akun Pengguna?"
        subtitle={`Yakin ingin menghapus akun ${deletingUser?.nama}? Pengguna tidak akan bisa login lagi dan tautan ke data petugas akan dilepas.`}
      />

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setEditingUser(null)}></div>
          <div className="relative bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant/60 w-full max-w-md">
            <div className="p-5 border-b border-outline-variant/60 flex justify-between items-center">
              <h3 className="font-semibold text-base text-on-surface">Edit Pengguna</h3>
              <button type="button" onClick={() => setEditingUser(null)} className="p-1.5 text-on-surface-variant hover:bg-surface-container-high rounded-lg">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveEditUser} className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1.5">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={editUserForm.nama}
                  onChange={(e) => setEditUserForm((prev) => ({ ...prev, nama: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1.5">No HP / WA</label>
                <input
                  type="text"
                  value={editUserForm.phone}
                  onChange={(e) => setEditUserForm((prev) => ({ ...prev, phone: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-2 rounded-xl border border-outline-variant text-sm text-on-surface-variant hover:bg-surface-container-high">
                  Batal
                </button>
                <button type="submit" disabled={savingEditUser} className="px-5 py-2 rounded-xl bg-primary-container text-on-primary text-sm font-semibold hover:bg-primary disabled:opacity-50">
                  {savingEditUser ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setResettingUser(null)}></div>
          <div className="relative bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant/60 w-full max-w-md">
            <div className="p-5 border-b border-outline-variant/60 flex justify-between items-center">
              <div>
                <h3 className="font-semibold text-base text-on-surface">Reset Password</h3>
                <p className="text-xs text-on-surface-variant mt-0.5">{resettingUser.nama}</p>
              </div>
              <button type="button" onClick={() => setResettingUser(null)} className="p-1.5 text-on-surface-variant hover:bg-surface-container-high rounded-lg">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveResetPassword} className="p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-on-surface">Password Baru (min. 8 karakter)</label>
                  <button
                    type="button"
                    onClick={generateStrongPassword}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Acak Otomatis
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Masukkan password baru"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showResetPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                {newUserPassword && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(newUserPassword)
                      addToast('Password disalin ke clipboard.', 'info')
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <span className="material-symbols-outlined text-[14px]">content_copy</span>
                    Salin Password
                  </button>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setResettingUser(null)} className="px-4 py-2 rounded-xl border border-outline-variant text-sm text-on-surface-variant hover:bg-surface-container-high">
                  Batal
                </button>
                <button type="submit" disabled={savingResetPassword} className="px-5 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50">
                  {savingResetPassword ? 'Mereset...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setUserModalOpen(false)}></div>
          <div className="relative bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant/60 w-full max-w-lg">
            <div className="p-6 border-b border-outline-variant flex justify-between items-center">
              <h3 className="font-h3 text-h3 text-on-surface">Tambah Akun Baru</h3>
              <button onClick={() => setUserModalOpen(false)} className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-lg transition-colors">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              <div>
                <label className="font-label-md text-label-md text-on-surface block mb-1.5">Nama Lengkap</label>
                <input
                  className="w-full px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                  value={userForm.nama}
                  onChange={(e) => setUserForm((prev) => ({ ...prev, nama: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="font-label-md text-label-md text-on-surface block mb-1.5">Email</label>
                <input
                  type="email"
                  className="w-full px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                  value={userForm.email}
                  onChange={(e) => setUserForm((prev) => ({ ...prev, email: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="font-label-md text-label-md text-on-surface block mb-1.5">Password</label>
                <input
                  type="password"
                  className="w-full px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                  value={userForm.password}
                  onChange={(e) => setUserForm((prev) => ({ ...prev, password: e.target.value }))}
                  required
                  minLength={6}
                />
              </div>
              <div>
                <label className="font-label-md text-label-md text-on-surface block mb-1.5">Peran</label>
                <select
                  className="w-full px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                  value={userForm.role}
                  onChange={(e) => setUserForm((prev) => ({ ...prev, role: e.target.value }))}
                >
                  <option value="admin">Admin</option>
                  <option value="takmir">Takmir</option>
                  <option value="petugas">Petugas</option>
                </select>
              </div>
              {userForm.role === 'petugas' && (
                <div>
                  <label className="font-label-md text-label-md text-on-surface block mb-1.5">Hubungkan ke Data Petugas</label>
                  <select
                    className="w-full px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                    value={userForm.petugas_id}
                    onChange={(e) => setUserForm((prev) => ({ ...prev, petugas_id: e.target.value }))}
                    required={userForm.role === 'petugas'}
                  >
                    <option value="">-- Pilih Petugas --</option>
                    {petugasWithoutAccount.map((p) => (
                      <option key={p.id} value={p.id}>{p.nama} ({petugasRoleLabel[p.role] || p.role})</option>
                    ))}
                  </select>
                  {petugasWithoutAccount.length === 0 && (
                    <p className="text-xs text-on-surface-variant mt-1">Tidak ada petugas yang belum memiliki akun.</p>
                  )}
                </div>
              )}
              <div>
                <label className="font-label-md text-label-md text-on-surface block mb-1.5">Nomor HP</label>
                <input
                  className="w-full px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-bright focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-body-md text-body-md"
                  value={userForm.phone}
                  onChange={(e) => setUserForm((prev) => ({ ...prev, phone: e.target.value }))}
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setUserModalOpen(false)} className="px-4 py-2.5 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-high transition-colors font-label-md">
                  Batal
                </button>
                <button type="submit" disabled={savingUser} className="bg-primary text-on-primary hover:bg-primary-container transition-colors px-6 py-2.5 rounded-lg font-label-md font-semibold disabled:opacity-50">
                  {savingUser ? 'Membuat...' : 'Buat Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
