import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-8 max-w-4xl mx-auto animate-pulse">
      <div>
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-[28rem] mt-3" />
      </div>

      {/* Rubrics section */}
      <div className="space-y-3">
        <Skeleton className="h-6 w-24" />
        <div className="flex gap-3">
          <Skeleton className="h-24 w-56 rounded-lg" />
        </div>
        <Skeleton className="h-9 w-44" />
      </div>

      {/* Wizard */}
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-4 w-80 mt-1" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-10 w-full rounded-md" />
        </CardContent>
      </Card>
    </div>
  );
}
