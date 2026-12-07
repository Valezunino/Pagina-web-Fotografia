"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LoaderCircle } from "lucide-react";

export function PrivateAlbumUnlock({ slug }: { slug: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/private-albums/${encodeURIComponent(slug)}/unlock`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        setMessage(result.error ?? "No pudimos abrir la carpeta.");
        return;
      }
      setPassword("");
      router.refresh();
    } catch {
      setMessage("No se pudo comprobar la clave. Intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-8 flex w-full max-w-sm flex-col gap-4" autoComplete="off">
      <label htmlFor="privateAlbumPassword" className="text-left text-xs font-medium uppercase tracking-[0.15em] text-white/60">Contraseña del evento</label>
      <input id="privateAlbumPassword" type="password" required value={password} onChange={(event) => setPassword(event.target.value)}
        className="h-12 w-full border border-white/20 bg-white/5 px-4 text-base text-white outline-none focus:border-[#c6a56d]" placeholder="Ingresá la clave" />
      {message ? <p role="alert" className="text-sm text-[#d5bb90]">{message}</p> : null}
      <button type="submit" disabled={busy} className="flex h-12 items-center justify-center gap-2 bg-[#c6a56d] px-6 font-semibold text-black transition hover:bg-[#d5bb90] disabled:opacity-50">
        {busy ? <LoaderCircle className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
        {busy ? "Verificando..." : "Entrar a la carpeta"}
      </button>
    </form>
  );
}
