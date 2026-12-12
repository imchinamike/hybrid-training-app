import type { NextConfig } from "next";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Only Vercel production builds may use the original database configuration.
// Local production-mode builds still use the ignored development settings.
const live = process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production";
const local = process.env.VERCEL !== "1";
const settings = local
  ? parseEnv(readFileSync(".env.development.local", "utf8"))
  : process.env;
const url = live ? settings.NEXT_PUBLIC_SUPABASE_URL : settings.TEST_SUPABASE_URL;
const key = live ? settings.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY : settings.TEST_SUPABASE_PUBLISHABLE_KEY;
const testUrl = "https://cwhuvhebxaztzqdzlvkv.supabase.co";
if (!url || !key?.startsWith("sb_publishable_") || (live ? url === testUrl : url !== testUrl)) {
  throw new Error("Invalid training environment. Check the deployment scope and Supabase publishable settings.");
}

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.4.43"],
  env: {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    NEXT_PUBLIC_TRAINING_MODE: live ? "production" : "test",
  },
};
export default nextConfig;
