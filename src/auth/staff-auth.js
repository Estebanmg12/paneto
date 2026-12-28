import { supabase } from '../lib/supabase.js';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase requiere VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY con una clave pública válida.');
  return supabase;
}

export async function getSignedInStaff() {
  const client = requireSupabase();
  const { data: { session }, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session?.user) return { user: null, memberships: [], profile: null };

  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!user) return { user: null, memberships: [], profile: null };

  const { data, error } = await client
    .from('staff')
    .select('user_id,restaurant_id,role,display_name')
    .eq('user_id', user.id)
    .order('restaurant_id');
  if (error) throw error;

  const memberships = data || [];
  const selectedRestaurant = sessionStorage.getItem('paneto_restaurant');
  const profile = memberships.find(row => row.restaurant_id === selectedRestaurant) || memberships[0] || null;
  return { user, memberships, profile };
}

export async function signInStaff(email, password) {
  const client = requireSupabase();
  return client.auth.signInWithPassword({ email, password });
}

export async function signOutStaff() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
