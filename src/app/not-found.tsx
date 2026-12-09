import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-5xl font-bold text-brand">404</p>
      <h1 className="text-xl font-semibold text-ink">الصفحة غير موجودة</h1>
      <p className="text-muted" lang="en" dir="ltr">
        This page doesn&apos;t exist.
      </p>
      <Link href="/" className="mt-2 rounded-xl bg-brand px-5 py-3 font-semibold text-on-brand">
        اختباراتي · MyExams
      </Link>
    </main>
  );
}
