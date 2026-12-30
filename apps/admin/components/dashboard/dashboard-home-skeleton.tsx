import { SkeletonBar } from "@/components/shared/skeleton-bar";

export function DashboardHomeSkeleton() {
  return (
    <div className="admin-v2-dashboard space-y-6">
      <div className="space-y-4">
        <SkeletonBar className="h-4 w-24" />
        <SkeletonBar className="h-3 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <SkeletonBar key={index} className="h-36 rounded-lg" />
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <SkeletonBar className="h-4 w-36" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <SkeletonBar key={index} className="h-36 rounded-lg" />
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SkeletonBar className="h-[22rem] rounded-lg" />
        <SkeletonBar className="h-[22rem] rounded-lg" />
      </div>

      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <SkeletonBar key={index} className="h-9 w-36 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
