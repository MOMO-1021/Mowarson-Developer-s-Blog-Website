import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import {
  deleteRepositoryGlossaryTerm,
  listRepositoryGlossaryTerms,
  saveRepositoryGlossaryTerm,
  validateGlossaryTermInput,
} from "@/lib/github-posts";

export const runtime = "nodejs";

function errorResponse(error: unknown) {
  const status =
    error && typeof error === "object" && "status" in error
      ? Number(error.status)
      : 500;
  const message =
    error instanceof Error ? error.message : "An unexpected server error occurred.";
  return NextResponse.json(
    { error: message },
    { status: Number.isInteger(status) && status >= 400 && status < 600 ? status : 500 },
  );
}

async function isSignedIn() {
  return Boolean(await getServerSession(authOptions));
}

export async function GET() {
  if (!(await isSignedIn())) {
    return NextResponse.json({ error: "Sign in to manage glossary terms." }, { status: 401 });
  }
  try {
    return NextResponse.json({ terms: await listRepositoryGlossaryTerms() });
  } catch (error) {
    return errorResponse(error);
  }
}

async function save(request: Request, update: boolean) {
  if (!(await isSignedIn())) {
    return NextResponse.json({ error: "Sign in to manage glossary terms." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "The request body must be valid JSON." }, { status: 400 });
  }

  try {
    const term = validateGlossaryTermInput(payload);
    await saveRepositoryGlossaryTerm(term, update);
    return NextResponse.json({ saved: true, slug: term.slug });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  return save(request, false);
}

export async function PUT(request: Request) {
  return save(request, true);
}

export async function DELETE(request: Request) {
  if (!(await isSignedIn())) {
    return NextResponse.json({ error: "Sign in to manage glossary terms." }, { status: 401 });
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
    !("slug" in payload) ||
    typeof payload.slug !== "string"
  ) {
    return NextResponse.json({ error: "A glossary term slug is required." }, { status: 400 });
  }

  try {
    await deleteRepositoryGlossaryTerm(payload.slug);
    return NextResponse.json({ deleted: true, slug: payload.slug });
  } catch (error) {
    return errorResponse(error);
  }
}
