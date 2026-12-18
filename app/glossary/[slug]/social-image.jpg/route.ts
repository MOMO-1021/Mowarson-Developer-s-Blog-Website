import { getPublishedGlossaryTerm, getPublishedGlossaryTerms } from "@/lib/glossary";
import { createSocialImageResponse } from "@/lib/social-images";

export const dynamic = "force-static";

export async function generateStaticParams() {
  const terms = await getPublishedGlossaryTerms();
  return terms.map((term) => ({ slug: term.slug }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const term = await getPublishedGlossaryTerm(slug);
  if (!term) {
    return new Response("Not found", { status: 404 });
  }

  return createSocialImageResponse({
    title: `${term.term} meaning`,
    subtitle: term.description,
    eyebrow: "Technical & SEO Glossary",
  });
}
