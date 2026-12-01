import { strings } from "../strings";
import { Card } from "../ui/Card";
import { Skeleton } from "../ui/Skeleton";

/** What a signed-in page shows while `/me` is on its way: grey shapes where the cards will be. */
export function ShellLoading() {
  return (
    <>
      <Card>
        <span role="status" className="sr-only">
          {strings.common.loading}
        </span>
        <Skeleton className="h-[132px]" />
      </Card>
      <Card>
        <Skeleton className="h-[20px] w-1/3" />
        <Skeleton className="mt-4 h-[16px]" />
        <Skeleton className="mt-3 h-[16px] w-2/3" />
      </Card>
    </>
  );
}
