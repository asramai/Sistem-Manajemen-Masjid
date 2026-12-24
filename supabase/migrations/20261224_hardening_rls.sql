-- ============================================================================
-- HARDENING RLS & SECURITY MIGRATION
-- Sistem Manajemen Masjid
-- Tanggal: 2026-12-24
--
-- PENTING:
-- 1. Backup database terlebih dahulu sebelum menjalankan di SQL Editor Supabase.
-- 2. Setelah script ini dijalankan, pembuatan akun baru oleh admin WAJIB
--    dilakukan melalui Edge Function (supabase/functions/create-user) atau
--    Supabase Dashboard (Auth -> Users), BUKAN supabase.auth.signUp() di browser.
-- 3. Jalankan seluruh script ini sekaligus di Supabase SQL Editor.
-- ============================================================================

-- 1. Helper SECURITY DEFINER untuk menghindari infinite recursion pada RLS profiles
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_super()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('super_admin', 'admin'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_management()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('super_admin', 'admin', 'takmir'), false);
$$;

CREATE OR REPLACE FUNCTION public.current_petugas_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.petugas WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- 2. Amankan trigger auth.users -> profiles (JANGAN percaya role dari raw_user_meta_data!)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nama, role, phone, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nama', NEW.email, 'Pengguna Baru'),
    'petugas', -- SELALU default 'petugas'. Kenaikan role hanya oleh super_admin/service_role!
    NEW.raw_user_meta_data->>'phone',
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. RLS PROFILES (cegah privilege escalation & recursion)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Super admin can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admin can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Super admin can update all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admin can update all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Profiles insertable by authenticated users" ON public.profiles;

CREATE POLICY "Profiles select own or management"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_management());

-- User hanya boleh mengubah profil sendiri, dan TIDAK BOLEH mengubah kolom role!
CREATE POLICY "Profiles update own without role change"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = public.current_user_role()
  );

-- Hanya super_admin yang boleh mengubah profil & role user lain
CREATE POLICY "Profiles update by super_admin"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.current_user_role() = 'super_admin')
  WITH CHECK (public.current_user_role() = 'super_admin');

-- 4. RLS PETUGAS (semua user login bisa lihat nama/role dasar; hanya admin/super_admin boleh ubah)
ALTER TABLE public.petugas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Petugas are viewable by authenticated users" ON public.petugas;
DROP POLICY IF EXISTS "Petugas are editable by admin" ON public.petugas;
DROP POLICY IF EXISTS "Admin can update petugas auth_user_id" ON public.petugas;

CREATE POLICY "Petugas select own or management"
  ON public.petugas FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR public.is_management());

CREATE POLICY "Petugas write by admin or super_admin"
  ON public.petugas FOR ALL TO authenticated
  USING (public.is_admin_or_super())
  WITH CHECK (public.is_admin_or_super());

-- 5. RLS JADWAL & JADWAL BULANAN
ALTER TABLE public.jadwal ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Jadwal are viewable by authenticated users" ON public.jadwal;
CREATE POLICY "Jadwal select authenticated"
  ON public.jadwal FOR SELECT TO authenticated USING (true);
CREATE POLICY "Jadwal write by admin or super_admin"
  ON public.jadwal FOR ALL TO authenticated
  USING (public.is_admin_or_super())
  WITH CHECK (public.is_admin_or_super());

ALTER TABLE public.jadwal_bulanan ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Jadwal bulanan viewable by authenticated users" ON public.jadwal_bulanan;
DROP POLICY IF EXISTS "Jadwal bulanan editable by admin" ON public.jadwal_bulanan;
CREATE POLICY "Jadwal bulanan select authenticated"
  ON public.jadwal_bulanan FOR SELECT TO authenticated USING (true);
CREATE POLICY "Jadwal bulanan write by admin or super_admin"
  ON public.jadwal_bulanan FOR ALL TO authenticated
  USING (public.is_admin_or_super())
  WITH CHECK (public.is_admin_or_super());

-- 6. RLS PENUGASAN SHOLAT
ALTER TABLE public.penugasan_sholat ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Penugasan viewable by authenticated users" ON public.penugasan_sholat;
DROP POLICY IF EXISTS "Penugasan editable by admin" ON public.penugasan_sholat;
CREATE POLICY "Penugasan select authenticated"
  ON public.penugasan_sholat FOR SELECT TO authenticated USING (true);
CREATE POLICY "Penugasan write by admin or super_admin"
  ON public.penugasan_sholat FOR ALL TO authenticated
  USING (public.is_admin_or_super())
  WITH CHECK (public.is_admin_or_super());

-- 7. RLS PRESENSI (petugas hanya lihat & insert milik sendiri dengan status 'pending')
ALTER TABLE public.presensi ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Presensi viewable by authenticated users" ON public.presensi;
DROP POLICY IF EXISTS "Presensi editable by admin" ON public.presensi;
DROP POLICY IF EXISTS "Allow read presensi" ON public.presensi;
DROP POLICY IF EXISTS "Allow admin insert presensi" ON public.presensi;
DROP POLICY IF EXISTS "Allow petugas insert pending presensi" ON public.presensi;
DROP POLICY IF EXISTS "Allow admin update presensi" ON public.presensi;
DROP POLICY IF EXISTS "Allow admin delete presensi" ON public.presensi;

CREATE POLICY "Presensi select own or management"
  ON public.presensi FOR SELECT TO authenticated
  USING (petugas_id = public.current_petugas_id() OR public.is_management());

CREATE POLICY "Presensi insert own pending"
  ON public.presensi FOR INSERT TO authenticated
  WITH CHECK (
    status = 'pending'
    AND petugas_id = public.current_petugas_id()
  );

CREATE POLICY "Presensi insert by admin or super_admin"
  ON public.presensi FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super());

CREATE POLICY "Presensi update by admin or super_admin"
  ON public.presensi FOR UPDATE TO authenticated
  USING (public.is_admin_or_super())
  WITH CHECK (public.is_admin_or_super());

CREATE POLICY "Presensi delete by admin or super_admin"
  ON public.presensi FOR DELETE TO authenticated
  USING (public.is_admin_or_super());

-- 8. RLS KONFIRMASI IZIN (perbaiki SELECT & INSERT agar pakai auth_user_id)
ALTER TABLE public.konfirmasi_izin ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Konfirmasi izin viewable by owner" ON public.konfirmasi_izin;
DROP POLICY IF EXISTS "Konfirmasi izin insertable by owner" ON public.konfirmasi_izin;
DROP POLICY IF EXISTS "Konfirmasi izin updatable by admin" ON public.konfirmasi_izin;

CREATE POLICY "Izin select own or management"
  ON public.konfirmasi_izin FOR SELECT TO authenticated
  USING (petugas_id = public.current_petugas_id() OR public.is_management());

CREATE POLICY "Izin insert own pending"
  ON public.konfirmasi_izin FOR INSERT TO authenticated
  WITH CHECK (
    status = 'pending'
    AND petugas_id = public.current_petugas_id()
  );

CREATE POLICY "Izin update by admin or super_admin"
  ON public.konfirmasi_izin FOR UPDATE TO authenticated
  USING (public.is_admin_or_super())
  WITH CHECK (public.is_admin_or_super());

-- 9. RLS GAJI (data sensitif: hanya pemilik atau management)
ALTER TABLE public.gaji ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Gaji viewable by authenticated users" ON public.gaji;
DROP POLICY IF EXISTS "Gaji editable by admin" ON public.gaji;

CREATE POLICY "Gaji select own or management"
  ON public.gaji FOR SELECT TO authenticated
  USING (petugas_id = public.current_petugas_id() OR public.is_management());

CREATE POLICY "Gaji write by admin or super_admin"
  ON public.gaji FOR ALL TO authenticated
  USING (public.is_admin_or_super())
  WITH CHECK (public.is_admin_or_super());

-- 10. RLS BIAYA TRANSPORT & PROFIL MASJID (takmir read-only, admin/super_admin edit)
ALTER TABLE public.biaya_transport ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Biaya transport viewable by authenticated users" ON public.biaya_transport;
DROP POLICY IF EXISTS "Biaya transport editable by admin" ON public.biaya_transport;
CREATE POLICY "Biaya transport select authenticated"
  ON public.biaya_transport FOR SELECT TO authenticated USING (true);
CREATE POLICY "Biaya transport write by admin or super_admin"
  ON public.biaya_transport FOR ALL TO authenticated
  USING (public.is_admin_or_super())
  WITH CHECK (public.is_admin_or_super());

ALTER TABLE public.profil_masjid ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Profil masjid viewable by authenticated users" ON public.profil_masjid;
DROP POLICY IF EXISTS "Profil masjid editable by admin" ON public.profil_masjid;
CREATE POLICY "Profil masjid select authenticated"
  ON public.profil_masjid FOR SELECT TO authenticated USING (true);
CREATE POLICY "Profil masjid write by super_admin"
  ON public.profil_masjid FOR ALL TO authenticated
  USING (public.current_user_role() = 'super_admin')
  WITH CHECK (public.current_user_role() = 'super_admin');

-- 11. RLS PRESENSI AUDIT (hanya management boleh baca, insert hanya admin/super_admin)
ALTER TABLE public.presensi_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow read presensi_audit" ON public.presensi_audit;
DROP POLICY IF EXISTS "Allow admin insert presensi_audit" ON public.presensi_audit;

CREATE POLICY "Audit select management only"
  ON public.presensi_audit FOR SELECT TO authenticated
  USING (public.is_management());

CREATE POLICY "Audit insert admin or super_admin"
  ON public.presensi_audit FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super());

-- 12. STORAGE RLS (logo hanya super_admin; avatar oleh pemilik folder atau admin)
DROP POLICY IF EXISTS "Logo upload authenticated" ON storage.objects;
DROP POLICY IF EXISTS "Logo update authenticated" ON storage.objects;
DROP POLICY IF EXISTS "Logo delete authenticated" ON storage.objects;

CREATE POLICY "Logo write by super_admin"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'logo' AND public.current_user_role() = 'super_admin');
CREATE POLICY "Logo update by super_admin"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'logo' AND public.current_user_role() = 'super_admin');
CREATE POLICY "Logo delete by super_admin"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'logo' AND public.current_user_role() = 'super_admin');

DROP POLICY IF EXISTS "Petugas avatar upload authenticated" ON storage.objects;
DROP POLICY IF EXISTS "Petugas avatar update authenticated" ON storage.objects;
DROP POLICY IF EXISTS "Petugas avatar delete authenticated" ON storage.objects;

CREATE POLICY "Avatar insert own or admin"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'petugas-avatar'
    AND (public.is_admin_or_super() OR owner = auth.uid())
  );
CREATE POLICY "Avatar update own or admin"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'petugas-avatar'
    AND (public.is_admin_or_super() OR owner = auth.uid())
  );
CREATE POLICY "Avatar delete own or admin"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'petugas-avatar'
    AND (public.is_admin_or_super() OR owner = auth.uid())
  );
