import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

if (process.env.NEXT_PUBLIC_TRAINING_MODE !== "production" &&
    supabaseUrl !== "https://cwhuvhebxaztzqdzlvkv.supabase.co") {
  throw new Error("Test builds require the isolated training database.");
}

// Capture only the redirect type before Supabase consumes the URL fragment.
if (typeof window !== "undefined") {
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (params.has("access_token") && ["invite", "recovery"].includes(params.get("type") ?? "")) {
    sessionStorage.setItem("trainingPasswordSetup", "1");
  }
}

export const supabase = createClient(supabaseUrl, supabaseKey);