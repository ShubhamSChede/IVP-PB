"use client";

import { useCallback, useEffect, useState } from "react";
import { GhostButton, TextInput } from "@/components/ui/Form";
import VerifiedTick from "@/components/ui/VerifiedTick";
import { api } from "@/lib/api";
import { useEditor } from "@/components/providers/EditorProvider";
import { useToast } from "@/components/providers/ToastProvider";

// Edit mode only: who gets the blue tick in chat. A member joins the chat as
// "Name#1234"; codes are stored hashed and never shown again after saving.

const randomCode = () => String(Math.floor(1000 + Math.random() * 9000));

export default function VerifiedMembers() {
  const { isEditor, handleAuthError } = useEditor();
  const toast = useToast();
  const [members, setMembers] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState(""); // suggested after mount (no randomness during prerender)
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null); // { name, code } to show once

  const load = useCallback(async () => {
    try {
      const { members } = await api("/api/admin/verified", { method: "GET" });
      setMembers(members);
      setError(null);
    } catch (e) {
      handleAuthError(e);
      setError(e.message);
    }
  }, [handleAuthError]);

  // First load: fetch members, then suggest a random code (both in callbacks).
  useEffect(() => {
    if (!isEditor) return;
    let alive = true;
    api("/api/admin/verified", { method: "GET" })
      .then(({ members }) => {
        if (!alive) return;
        setMembers(members);
        setCode((c) => c || randomCode());
      })
      .catch((e) => {
        if (!alive) return;
        handleAuthError(e);
        setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [isEditor, handleAuthError]);

  if (!isEditor) return null;

  async function add(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api("/api/admin/verified", { body: { name, code } });
      setSaved({ name: res.name, code });
      setName("");
      setCode(randomCode());
      await load();
    } catch (err) {
      handleAuthError(err);
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove(n) {
    if (!window.confirm(`Remove ${n}'s verified tick? Their past messages keep it; new ones won't.`)) return;
    try {
      await api("/api/admin/verified", { method: "DELETE", body: { name: n } });
      toast(`${n} is no longer verified`);
      await load();
    } catch (err) {
      handleAuthError(err);
      toast(err.message, "error");
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-line p-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-accent-ink">
        <VerifiedTick size={14} /> Verified members · organisers
      </p>
      <p className="mt-1 text-sm font-medium text-muted">
        They join the chat as <span className="font-semibold text-ink">Name#code</span> once and get a blue tick. Others can still use the name, but only the real one has the tick.
      </p>

      {error ? (
        <p className="mt-3 text-sm text-danger">{error}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line/70 border border-line">
          {members === null && <li className="px-3 py-2.5 text-sm text-muted">Loading…</li>}
          {members?.length === 0 && <li className="px-3 py-2.5 text-sm text-muted">No verified members yet.</li>}
          {members?.map((m) => (
            <li key={m.name} className="flex items-center gap-2 px-3 py-2">
              <span className="text-fit flex-1 text-sm font-semibold text-ink-strong">
                {m.name} <VerifiedTick size={13} />
              </span>
              <button onClick={() => remove(m.name)} className="h-9 px-2 text-sm text-muted hover:text-danger">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-3 grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Nathan" maxLength={40} />
        <TextInput
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric"
          placeholder="4 digits"
          aria-label="4-digit code"
          className="text-center tracking-[0.3em] tabular-nums"
        />
        <GhostButton className="col-span-2 w-full" disabled={busy || !name.trim() || code.length !== 4}>
          {busy ? "Saving…" : "Add / update member"}
        </GhostButton>
      </form>

      {saved && (
        <p className="mt-3 border-l-4 border-[#1d9bf0] bg-surface-2 px-3 py-2 text-sm text-ink">
          Send this to {saved.name}: join the chat as{" "}
          <span className="font-semibold tabular-nums text-ink-strong">{saved.name}#{saved.code}</span>. The code isn&apos;t shown again; adding the same name with a new code replaces it.
        </p>
      )}
    </section>
  );
}
