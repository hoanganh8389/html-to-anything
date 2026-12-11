import { useEffect, useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';

// A React artifact like the ones Claude makes: a tally that remembers its count with localStorage.
export default function Counter() {
  const [count, setCount] = useState(() => Number(localStorage.getItem('count') || 0));
  useEffect(() => { localStorage.setItem('count', String(count)); }, [count]);
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-slate-50">
      <h1 className="text-2xl font-semibold">Visitors today</h1>
      <p id="count" className="text-6xl font-bold tabular-nums">{count}</p>
      <div className="flex gap-3">
        <button id="add" onClick={() => setCount((c) => c + 1)} className="flex items-center gap-2 rounded bg-slate-900 px-4 py-2 text-white">
          <Plus size={18} /> Add one
        </button>
        <button onClick={() => setCount(0)} className="flex items-center gap-2 rounded border px-4 py-2">
          <RotateCcw size={18} /> Reset
        </button>
      </div>
    </div>
  );
}
