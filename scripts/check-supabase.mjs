const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY in .env.local')
  process.exit(1)
}

try {
  const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
  if (!response.ok) throw new Error(`Supabase answered ${response.status}`)
  const settings = await response.json()
  console.log('Connected to Supabase.')
  console.log(
    settings.external?.anonymous_users
      ? 'Anonymous sign-ins: ON (ready for Stage 2).'
      : 'Anonymous sign-ins: OFF. Turn them on in the Supabase dashboard before Stage 2.',
  )
} catch (error) {
  console.error('Could not connect:', error.cause?.message ?? error.message)
  process.exitCode = 1
}
