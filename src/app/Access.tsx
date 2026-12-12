"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";

type Mode = "checking" | "login" | "setup" | "pending" | "owner";

export default function Access({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("checking");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let generation = 0;
    let timer: number | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const check = ++generation;
      window.clearTimeout(timer);
      if (!session) {
        if (event === "SIGNED_OUT") sessionStorage.removeItem("trainingPasswordSetup");
        setMode("login");
        return;
      }
      if (event === "PASSWORD_RECOVERY" || sessionStorage.getItem("trainingPasswordSetup")) {
        setMode("setup");
        return;
      }
      // Run outside the Auth callback so the client has released its session lock.
      timer = window.setTimeout(async () => {
        try {
          const { data, error } = await supabase.rpc("is_training_owner");
          if (check === generation) setMode(!error && data === true ? "owner" : "pending");
        } catch {
          if (check === generation) setMode("pending");
        }
      }, 0);
    });
    return () => {
      generation++;
      window.clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  async function logout() {
    setMessage("");
    setBusy(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      sessionStorage.removeItem("trainingAppWeekReturn");
      sessionStorage.removeItem("trainingPasswordSetup");
      setMode("login");
    } catch {
      setMode("pending");
      setMessage("Sign-out failed. Check your connection and try again.");
    } finally { setBusy(false); }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    setMessage("");
    setBusy(true);
    try {
      if (mode === "setup") {
        if (password !== form.get("repeat")) return setMessage("Passwords must match.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return setMessage("Could not set the password. Try a new strong password or request a fresh link.");
        sessionStorage.removeItem("trainingPasswordSetup");
        setMode("pending");
        setMessage("Password saved. You can now sign in with your email and password.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: String(form.get("email")).trim(), password
        });
        if (error) setMessage("Sign-in failed. Check your email and password.");
      }
    } catch { setMessage("Connection failed. Please try again."); }
    finally { setBusy(false); }
  }
  const signOut = <button disabled={busy} onClick={logout} className="px-4 py-3 text-sm text-emerald-300">Sign out</button>;
  if (mode === "owner") return <><div className="bg-zinc-950 text-right">{signOut}</div>{children}</>;
  const setup = mode === "setup";
  const field = "block w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 mt-2 mb-5 text-base";
  return <main className="grid min-h-screen place-items-center bg-zinc-950 px-6 text-zinc-100">
    <section className="w-full max-w-sm">
      <p className="text-sm font-bold tracking-widest text-emerald-400">HYBRID TRAINING</p>
      <h1 className="my-5 text-3xl font-semibold">{setup ? "Set your password" : mode === "checking" ? "Checking access…" : mode === "pending" ? "Access not verified" : "Sign in"}</h1>
      {message && <p role="status" className="mb-4 text-emerald-200">{message}</p>}
      {mode === "pending" ? <>
        <p className="mb-4 text-zinc-300">Training data stays locked until the database confirms owner access.</p>
        <button onClick={() => location.reload()}>Check again</button>{signOut}
      </> : mode !== "checking" && <form key={mode} onSubmit={submit}>
        {!setup && <label>Email<input className={field} required type="email" autoComplete="username" name="email"/></label>}
        <label>{setup ? "New app password (12+ characters)" : "Password"}
          <input className={field} type="password" name="password" required minLength={setup ? 12 : undefined} autoComplete={setup ? "new-password" : "current-password"}/>
        </label>
        {setup && <label>Repeat password<input className={field} type="password" name="repeat" required autoComplete="new-password"/></label>}
        <button className="w-full rounded-xl bg-emerald-400 p-3 font-semibold text-zinc-950 disabled:opacity-50" disabled={busy}>{busy ? "Please wait…" : setup ? "Save password" : "Sign in"}</button>
        {setup && signOut}
      </form>}
    </section>
  </main>;
}
