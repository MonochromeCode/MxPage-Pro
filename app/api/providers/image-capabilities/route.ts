import { NextRequest } from "next/server";
import { getActiveProviderConfig } from "@/lib/services/provider-service";
import { withProviderCredentials } from "@/lib/services/provider-runtime";
import { imageCapabilities } from "@/lib/ai/image-capabilities";
import { selectModel, type ModelRole } from "@/lib/ai/model-selection";
import { ok, handleRouteError } from "@/lib/utils/route";

export async function GET(request: NextRequest) {
  try {
    return await withProviderCredentials(request, async () => {
      const roles = (request.nextUrl.searchParams.get("roles") || "hero,detail").split(",").filter(role => ["hero", "detail", "edit"].includes(role));
      const profiles = new Map<string, ReturnType<typeof imageCapabilities>>();
      for (const role of roles) {
        const provider = await getActiveProviderConfig(role === "edit" ? "image_edit" : "image_gen");
        if (!provider) continue;
        const id = selectModel(provider.models, role as ModelRole);
        profiles.set(JSON.stringify([provider.id, id]), imageCapabilities(provider.baseUrl, provider.models.find(model => model.modelId === id)!));
      }
      return ok([...profiles.values()]);
    });
  } catch (error) { return handleRouteError(error); }
}
