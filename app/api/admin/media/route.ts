import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { uploadRepositoryImage } from "@/lib/github-posts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await getServerSession(authOptions))) {
    return NextResponse.json({ error: "Sign in to manage posts." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  }

  const slug = formData.get("slug");
  const file = formData.get("file");
  if (
    typeof slug !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    slug.length > 80
  ) {
    return NextResponse.json({ error: "Save a valid article slug first." }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  }
  if (file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "Images must be 8 MB or smaller." }, { status: 400 });
  }

  try {
    const url = await uploadRepositoryImage(
      slug,
      file.type,
      Buffer.from(await file.arrayBuffer()),
    );
    return NextResponse.json({ url });
  } catch (error) {
    const status =
      error && typeof error === "object" && "status" in error
        ? Number(error.status)
        : 500;
    const message =
      error instanceof Error ? error.message : "The image could not be uploaded.";
    return NextResponse.json(
      { error: message },
      { status: Number.isInteger(status) && status >= 400 && status < 600 ? status : 500 },
    );
  }
}
