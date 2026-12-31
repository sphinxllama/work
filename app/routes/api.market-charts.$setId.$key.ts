import { data } from "react-router";
import type { Route } from "./+types/api.market-charts.$setId.$key";
import { requireUserId } from "~/lib/access.server";
import { isMarketChartKey } from "~/lib/market-charts";
import { readChartImage } from "~/services/marketChartService";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireUserId(request);

  const image = isMarketChartKey(params.key)
    ? await readChartImage(params.setId, params.key)
    : null;
  if (!image) {
    throw data("Chart not found", { status: 404 });
  }

  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/png",
      // A saved set never changes; private because it needs a signed-in user.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
