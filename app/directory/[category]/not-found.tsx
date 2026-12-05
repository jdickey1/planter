import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-slate-900 mb-4">Category not found</h1>
        <p className="text-slate-600 mb-6">This directory category is unavailable.</p>
        <Link href="/directory/all" className="inline-block px-6 py-3 bg-[#22C55E] text-white rounded-lg hover:bg-[#16a34a] no-underline">
          Browse Directory
        </Link>
      </div>
    </main>
  );
}
