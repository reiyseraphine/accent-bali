import type { APIRoute } from 'astro';
import { supabaseServer } from '../lib/supabase';

export const prerender = false;

export const POST: APIRoute = async ({ cookies, redirect }) => {
  const supabase = supabaseServer(cookies);
  await supabase.auth.signOut();
  return redirect('/');
};

export const GET: APIRoute = async ({ cookies, redirect }) => {
  const supabase = supabaseServer(cookies);
  await supabase.auth.signOut();
  return redirect('/');
};
