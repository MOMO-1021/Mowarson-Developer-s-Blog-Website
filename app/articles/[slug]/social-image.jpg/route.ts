import { CATEGORY_META, getPublishedPost, getPublishedPosts } from "@/lib/posts";
import { createSocialImageResponse } from "@/lib/social-images";

export const dynamic = "force-static";

export async function generateStaticParams() {
  const posts = await getPublishedPosts();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) {
    return new Response("Not found", { status: 404 });
  }

  const categoryLabel = CATEGORY_META[post.category]?.label ?? post.category;
  return createSocialImageResponse({
    title: post.metaTitle || post.title,
    subtitle: post.metaDescription || post.excerpt,
    eyebrow: categoryLabel,
    localImagePath:
      post.featuredImage && post.featuredImage.startsWith("/") && !post.featuredImage.startsWith("//")
        ? post.featuredImage
        : undefined,
  });
}
