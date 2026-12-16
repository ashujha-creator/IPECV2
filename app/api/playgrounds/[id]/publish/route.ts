import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "This endpoint is deprecated. Use the prepare -> upload -> commit publish flow.",
    },
    { status: 410 },
  );
}