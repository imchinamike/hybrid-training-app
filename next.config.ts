import type { NextConfig } from "next";
import { createHash } from "node:crypto";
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
const expectedUrl = live
  ? "https://gpvvwomzwtzcstvkneou.supabase.co"
  : "https://cwhuvhebxaztzqdzlvkv.supabase.co";
// Pin public key fingerprints so swapped projects fail before the app starts.
// When rotating a publishable key, update its fingerprint in the same release.
const expectedFingerprint = live
  ? "eb53f0c88d694c73ae438010f5d484d96c31dec2833040161a1ebc6baba8a34f"
  : "35c5730aedf1889a9396ea3fe7c5ceb7cdbe34a80ea2818a8cc70ebb7c95d885";
if (url !== expectedUrl || !key?.startsWith("sb_publishable_") ||
    createHash("sha256").update(key).digest("hex") !== expectedFingerprint) {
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
