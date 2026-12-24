// Supabase Edge Function: create-user
// Memindahkan pembuatan akun oleh super_admin dari browser (signUp) ke server-side
// menggunakan SUPABASE_SERVICE_ROLE_KEY agar aman dan tidak menimpa sesi admin.
//
// Deploy:
//   supabase functions deploy create-user
// Env yang diperlukan (otomatis tersedia di Supabase Edge Functions):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser()
    if (callerError || !caller) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('role')
      .eq('id', caller.id)
      .single()

    if (callerProfile?.role !== 'super_admin') {
      return new Response(JSON.stringify({ error: 'Hanya super_admin yang boleh membuat akun' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { email, password, nama, role, phone, petugas_id } = await req.json()
    const allowedRoles = ['super_admin', 'admin', 'takmir', 'petugas']
    const assignedRole = allowedRoles.includes(role) ? role : 'petugas'

    if (!email || !password || password.length < 8) {
      return new Response(JSON.stringify({ error: 'Email wajib dan password minimal 8 karakter' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nama, phone },
    })

    if (createError || !created.user) {
      return new Response(JSON.stringify({ error: createError?.message || 'Gagal membuat user' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const userId = created.user.id

    // Set role secara eksplisit via service_role (bypass RLS & trigger default 'petugas')
    await adminClient
      .from('profiles')
      .upsert({ id: userId, nama: nama || email, role: assignedRole, phone: phone || null, email })

    if (assignedRole === 'petugas' && petugas_id) {
      await adminClient
        .from('petugas')
        .update({ auth_user_id: userId })
        .eq('id', petugas_id)
    }

    return new Response(JSON.stringify({ user: { id: userId, email, role: assignedRole } }), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
