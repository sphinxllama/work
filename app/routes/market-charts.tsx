import { useEffect } from "react";
import {
  Link,
  isRouteErrorResponse,
  useFetcher,
  useRevalidator,
} from "react-router";
import { AlertTriangle, Camera, LineChart, Loader2 } from "lucide-react";
import type { Route } from "./+types/market-charts";
import { UserRole } from "~/db/schema";
import { requireInstructorOrAdmin, requireUserId } from "~/lib/access.server";
import { MARKET_CHARTS, formatCaptureTime } from "~/lib/market-charts";
import {
  getCaptureStatus,
  getLatestChartSets,
  startCapture,
} from "~/services/marketChartService";
import { getUserById } from "~/services/userService";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";

// A capture takes over a minute, so it runs in the background and the page
// polls until it's done. That also survives a reload.
const POLL_INTERVAL_MS = 3000;

export function meta() {
  return [{ title: "Market Charts — Cadence" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const userId = await requireUserId(request);
  const role = getUserById(userId)?.role;
  // Status first: if a capture finishes in between, the page polls once more
  // instead of settling on the old pictures.
  const { capturing, error } = getCaptureStatus();
  const [latest, previous] = await getLatestChartSets(2);
  const canCapture = role === UserRole.Instructor || role === UserRole.Admin;

  return {
    latest: latest ?? null,
    previous: previous ?? null,
    capturing,
    captureError: canCapture ? error : null,
    canCapture,
  };
}

export async function action({ request }: Route.ActionArgs) {
  await requireInstructorOrAdmin(request);
  // Already running is fine: the page shows the running capture either way.
  startCapture();
  return { ok: true };
}

type ChartSetData = NonNullable<Awaited<ReturnType<typeof loader>>["latest"]>;

function ChartSet({ title, set }: { title: string; set: ChartSetData }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">
          Captured {formatCaptureTime(set.capturedAt)}
        </p>
      </div>
      {MARKET_CHARTS.map((chart) => (
        <figure key={chart.key} className="space-y-2">
          <figcaption className="text-sm">
            <span className="font-medium">{chart.symbol}</span>{" "}
            <span className="text-muted-foreground">{chart.name}</span>
          </figcaption>
          <img
            src={`/api/market-charts/${set.id}/${chart.key}`}
            alt={`${chart.symbol} daily, 15-minute and weekly charts, captured ${formatCaptureTime(set.capturedAt)}`}
            className="w-full rounded-md border"
          />
        </figure>
      ))}
    </section>
  );
}

export default function MarketCharts({ loaderData }: Route.ComponentProps) {
  const { latest, previous, capturing, captureError, canCapture } = loaderData;
  const fetcher = useFetcher();
  const { revalidate } = useRevalidator();
  const busy = capturing || fetcher.state !== "idle";

  useEffect(() => {
    if (!capturing) return;
    const timer = setInterval(() => void revalidate(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [capturing, revalidate]);

  return (
    <div className="mx-auto max-w-6xl p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Market Charts</h1>
          <p className="mt-1 text-muted-foreground">
            ES1!, NQ1! and RTY1! from TradingView: daily, 15-minute and weekly.
          </p>
        </div>
        {canCapture && (
          <fetcher.Form method="post">
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Camera />}
              {busy ? "Capturing…" : "Capture charts"}
            </Button>
          </fetcher.Form>
        )}
      </div>

      {captureError && !busy && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2 rounded-md border border-destructive/50 p-4 text-sm text-destructive"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            The last capture failed: {captureError}
            {latest && " The pictures below are from an earlier capture."}
          </p>
        </div>
      )}

      {latest ? (
        <div className="space-y-10">
          <ChartSet title="Latest" set={latest} />
          {previous && <ChartSet title="Previous" set={previous} />}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <LineChart className="mx-auto mb-4 size-12 text-muted-foreground" />
            <p className="font-medium">No charts yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {canCapture
                ? "Capture the charts to show them here."
                : "Charts appear here once an instructor captures them."}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function HydrateFallback() {
  return (
    <div className="mx-auto max-w-6xl p-6 lg:p-8">
      <Skeleton className="mb-2 h-9 w-64" />
      <Skeleton className="mb-6 h-4 w-96" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Something went wrong";
  let message = "An unexpected error occurred while loading the charts.";

  if (isRouteErrorResponse(error)) {
    title =
      error.status === 401
        ? "Sign in required"
        : error.status === 403
          ? "Not allowed"
          : `Error ${error.status}`;
    message = typeof error.data === "string" ? error.data : error.statusText;
  }

  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6">
      <div className="text-center">
        <AlertTriangle className="mx-auto mb-4 size-12 text-muted-foreground" />
        <h1 className="mb-2 text-2xl font-bold">{title}</h1>
        <p className="mb-6 text-muted-foreground">{message}</p>
        <Link to="/courses">
          <Button>Browse Courses</Button>
        </Link>
      </div>
    </div>
  );
}
