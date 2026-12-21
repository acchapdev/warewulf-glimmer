import { useEffect, useMemo, useState } from "react";
import { LESSONS, type Lesson } from "./data/curriculum";

const PARTS = ["All", ...Array.from(new Set(LESSONS.map((l) => l.part)))] as const;

function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2">
        <span className="text-xs font-medium tracking-wide text-zinc-400">{label}</span>
        <button
          onClick={() => { navigator.clipboard?.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700"
        >{copied ? "Copied ✓" : "Copy"}</button>
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed text-emerald-200">{code}</pre>
    </div>
  );
}

function LessonView({ lesson, done, toggle }: { lesson: Lesson; done: boolean; toggle: () => void }) {
  return (
    <article className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-emerald-900 px-2.5 py-1 font-medium text-emerald-200">{lesson.part}</span>
        <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-zinc-300">{lesson.level}</span>
        <span className="text-zinc-400">⏱ {lesson.minutes} min</span>
      </div>
      <h2 className="text-3xl font-bold tracking-tight">{lesson.title}</h2>
      <p className="border-l-4 border-emerald-500 pl-4 text-lg text-zinc-300"><span className="font-semibold text-emerald-300">Goal: </span>{lesson.goal}</p>
      {lesson.body.map((p, i) => <p key={i} className="leading-relaxed text-zinc-200">{p}</p>)}
      {lesson.commands?.map((c) => <CodeBlock key={c.label} {...c} />)}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
        <h3 className="font-semibold text-emerald-300">✓ Done when</h3>
        <ul className="mt-2 space-y-1.5">
          {lesson.checklist.map((c) => (
            <li key={c} className="flex gap-2 text-sm text-zinc-200"><span className="text-emerald-400">▸</span>{c}</li>
          ))}
        </ul>
      </div>
      {lesson.pitfalls && (
        <div className="rounded-xl border border-amber-900 bg-amber-950/40 p-5">
          <h3 className="font-semibold text-amber-300">⚠ Pitfalls</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-amber-100/90">{lesson.pitfalls.map((p) => <li key={p}>• {p}</li>)}</ul>
        </div>
      )}
      <button onClick={toggle} className={`rounded-lg px-4 py-2 font-medium ${done ? "bg-emerald-600 text-white" : "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"}`}>
        {done ? "✓ Completed — mark not done" : "Mark complete"}
      </button>
    </article>
  );
}

export default function App() {
  const [part, setPart] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(LESSONS[0].id);
  const [done, setDone] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem("ww-done") || "{}"); } catch { return {}; }
  });
  useEffect(() => { localStorage.setItem("ww-done", JSON.stringify(done)); }, [done]);

  const filtered = useMemo(() => LESSONS.filter((l) =>
    (part === "All" || l.part === part) &&
    (query === "" || `${l.title} ${l.goal} ${l.body.join(" ")}`.toLowerCase().includes(query.toLowerCase()))
  ), [part, query]);

  const selected = LESSONS.find((l) => l.id === selectedId) ?? filtered[0] ?? LESSONS[0];
  const progress = Math.round((Object.values(done).filter(Boolean).length / LESSONS.length) * 100);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-900/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-xl font-bold">Warewulf 4 — Takeover Tutorial <span className="text-emerald-400">· glimmer</span></h1>
            <p className="text-sm text-zinc-400">Concepts first, then MacBook VM labs, bare-metal labs, Slurm. Built for Apple Silicon + two spare x86_64 PCs.</p>
          </div>
          <div className="ml-auto w-56">
            <div className="flex justify-between text-xs text-zinc-400"><span>Progress</span><span>{progress}% · {Object.values(done).filter(Boolean).length}/{LESSONS.length}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-zinc-800"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} /></div>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 pb-4 sm:px-6">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search lessons… (e.g. overlay, DHCP, Slurm, Lima)"
            className="w-full max-w-md rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-emerald-500" />
          <div className="mt-3 flex flex-wrap gap-2">
            {PARTS.map((p) => (
              <button key={p} onClick={() => setPart(p)} className={`rounded-full px-3 py-1.5 text-sm ${part === p ? "bg-emerald-600 text-white" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"}`}>{p}</button>
            ))}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[280px_1fr]">
        <nav className="space-y-1 lg:sticky lg:top-6 lg:self-start">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">Lessons</h2>
          {filtered.map((l) => (
            <button key={l.id} onClick={() => setSelectedId(l.id)}
              className={`flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm ${selected.id === l.id ? "bg-emerald-900/50 text-emerald-100" : "text-zinc-300 hover:bg-zinc-900"}`}>
              <span className={done[l.id] ? "text-emerald-400" : "text-zinc-600"}>{done[l.id] ? "✓" : "○"}</span>
              <span><span className="block font-medium">{l.title}</span><span className="text-xs text-zinc-500">{l.part} · {l.minutes} min</span></span>
            </button>
          ))}
          {filtered.length === 0 && <p className="text-sm text-zinc-500">No lessons match. Clear the search or pick “All”.</p>}
        </nav>

        <main className="min-w-0">
          <LessonView lesson={selected} done={!!done[selected.id]} toggle={() => setDone((d) => ({ ...d, [selected.id]: !d[selected.id] }))} />

          <section className="mt-10 rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <h3 className="font-semibold text-emerald-300">VM options at a glance (Apple Silicon)</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b border-zinc-800 text-zinc-400"><th className="py-2 pr-4">Option</th><th className="py-2 pr-4">PXE / kernel test?</th><th className="py-2">Use it for</th></tr></thead>
                <tbody className="divide-y divide-zinc-800">
                  <tr><td className="py-2 pr-4 font-medium">Lima</td><td className="py-2 pr-4 text-emerald-300">Yes</td><td className="py-2">Scriptable, fast resets, host-dir mount at /mnt/lab</td></tr>
                  <tr><td className="py-2 pr-4 font-medium">UTM (QEMU)</td><td className="py-2 pr-4 text-emerald-300">Yes</td><td className="py-2">GUI, watch a node boot, shared folders</td></tr>
                  <tr><td className="py-2 pr-4 font-medium">Tart</td><td className="py-2 pr-4 text-emerald-300">Yes</td><td className="py-2">Scriptable clones, like Lima</td></tr>
                  <tr><td className="py-2 pr-4 font-medium">Parallels / VMware Fusion</td><td className="py-2 pr-4 text-emerald-300">Yes</td><td className="py-2">Fastest, paid; nested virt if needed</td></tr>
                  <tr><td className="py-2 pr-4 font-medium">Podman / Colima / OrbStack</td><td className="py-2 pr-4 text-red-300">No — containers</td><td className="py-2">YAML/systemd practice only</td></tr>
                  <tr><td className="py-2 pr-4 font-medium">VirtualBox / Multipass</td><td className="py-2 pr-4 text-red-300">No on Apple Silicon</td><td className="py-2">—</td></tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-zinc-400">Rule: if it shares the Mac's kernel, it cannot test PXE boot. Your two x86_64 PCs remain the gold standard — see Lab B.</p>
          </section>
        </main>
      </div>
    </div>
  );
}
