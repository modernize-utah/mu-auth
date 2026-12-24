import { LoadingState } from "@/components/feedback/states";
import { ScrollPanel } from "@/components/layout/scroll-panel";
import { Skeleton } from "@/components/ui/skeleton";

export default function AppLoading() {
  return (
    <ScrollPanel>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
      <LoadingState label="Loading page" />
    </ScrollPanel>
  );
}
