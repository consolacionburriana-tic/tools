import { Skeleton, SkeletonKpis, SkeletonPage, SkeletonRows } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <main className="mx-auto w-full max-w-4xl px-4 pt-6 pb-16">
        <div className="mb-6 flex items-center gap-5">
          <Skeleton className="h-[86px] w-[164px] rounded-2xl" />
          <div>
            <Skeleton className="h-7 w-72 max-w-full" />
            <Skeleton className="mt-2 h-4 w-56" />
          </div>
        </div>
        <SkeletonPage label="Cargando el informe de cobro…">
          <SkeletonKpis n={3} />
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <SkeletonRows n={6} />
          </div>
        </SkeletonPage>
      </main>
    </div>
  );
}
