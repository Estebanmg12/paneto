import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY // Compatibilidad con claves públicas anon antiguas.
)?.trim();

function isPublicKey(key) {
  if (!key || key.startsWith('sb_secret_')) return false;
  if (key.startsWith('sb_publishable_')) return true;
  // Las claves anon antiguas son JWT. No aceptar service_role en el navegador.
  try {
    const payload = key.split('.')[1];
    if (!payload) return false;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='));
    return JSON.parse(decoded).role === 'anon';
  } catch {
    return false;
  }
}

export const supabaseConfigError = !url || !publishableKey
  ? 'Configura VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en .env.local.'
  : !isPublicKey(publishableKey)
    ? 'La clave configurada no es una clave Publishable ni una clave pública anon. No se aceptan claves Secret o service_role en el navegador.'
    : null;

// Sin configuración, el prototipo deja desactivados los flujos reales. No usa sesiones falsas.
export const supabase = !supabaseConfigError
  ? createClient(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const supabaseConfigured = Boolean(supabase);
