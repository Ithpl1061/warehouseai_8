"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("admin@warehouse.local");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password);
      router.push("/overview");
    } catch (err: any) {
      setError(err.response?.data?.message || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-app">
      <form onSubmit={submit} className="card w-[360px] p-8 flex flex-col gap-4">
        <div className="flex items-center gap-2 mb-2">
          <ShieldCheck className="text-copper" size={26} />
          <div>
            <h1 className="text-lg font-semibold text-text-primary">Warehouse AI Vision</h1>
            <p className="text-xs text-text-secondary">NVR + laptop camera scanning platform</p>
          </div>
        </div>

        {error && <div className="bg-danger/20 border border-danger text-danger text-sm rounded-md px-3 py-2">{error}</div>}

        <label className="text-xs text-text-secondary">Email</label>
        <input
          className="bg-elevated border border-border rounded-md px-3 py-2 text-sm text-text-primary outline-none focus:border-copper"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          required
        />

        <label className="text-xs text-text-secondary">Password</label>
        <input
          className="bg-elevated border border-border rounded-md px-3 py-2 text-sm text-text-primary outline-none focus:border-copper"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          required
        />

        <button
          disabled={busy}
          className="mt-2 bg-copper hover:opacity-90 disabled:opacity-50 text-white text-sm font-medium rounded-md py-2"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
