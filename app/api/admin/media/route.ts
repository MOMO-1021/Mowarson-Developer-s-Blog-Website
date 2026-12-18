import { type NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import {
  deleteRepositoryImage,
  readRepositoryImage,
  uploadRepositoryImage,
} from "@/lib/github-posts";

export const runtime = "nodejs";

function errorResponse(error: unknown, fallbackMessage: string) {
  const status =
    error && typeof error === "object" && "status" in error
      ? Number(error.status)
      : 500;
  const message = error instanceof Error ? error.message : fallbackMessage;
  return NextResponse.json(
    { error: message },
    { status: Number.isInteger(status) && status >= 400 && status < 600 ? status : 500 },
  );
}

export async function GET(request: NextRequest) {
  if (!(await requireAdminSession(request))) {
    return NextResponse.json({ error: "Sign in to manage posts." }, { status: 401 });
  }

  const url = request.nextUrl.searchParams.get("url") ?? "";
  if (!url) {
    return NextResponse.json({ error: "An uploaded image URL is required." }, { status: 400 });
  }

  try {
    const image = await readRepositoryImage(url);
    if (!image) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(image.bytes), {
      status: 200,
      headers: {
        "Content-Type": image.contentType,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error, "The image could not be loaded.");
  }
}

export async function POST(request: NextRequest) {
  if (!(await requireAdminSession(request))) {
    return NextResponse.json({ error: "Sign in to manage posts." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  }
  if (file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "Images must be 8 MB or smaller." }, { status: 400 });
  }

  try {
    const url = await uploadRepositoryImage(
      file.type,
      Buffer.from(await file.arrayBuffer()),
    );
    return NextResponse.json({ url });
  } catch (error) {
    return errorResponse(error, "The image could not be uploaded.");
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await requireAdminSession(request))) {
    return NextResponse.json({ error: "Sign in to manage posts." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "The request body must be valid JSON." }, { status: 400 });
  }
  if (
    !payload ||
    typeof payload !== "object" ||
    !("url" in payload) ||
    typeof payload.url !== "string"
  ) {
    return NextResponse.json({ error: "An uploaded image URL is required." }, { status: 400 });
  }

  try {
    await deleteRepositoryImage(payload.url);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error, "The image could not be deleted.");
  }
}
