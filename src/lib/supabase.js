import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// When the two env vars are absent the app still runs in single-device local mode.
export const supabase = url && key ? createClient(url, key) : null;
export const cloudEnabled = !!supabase;
