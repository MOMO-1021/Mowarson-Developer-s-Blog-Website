import { createSocialImageResponse } from "@/lib/social-images";
import { siteDescription, siteName } from "@/lib/seo";

export const dynamic = "force-static";

export async function GET() {
  return createSocialImageResponse({
    title: "Web Design & SEO for North-East India Founders",
    subtitle: siteDescription,
    eyebrow: siteName,
  });
}
