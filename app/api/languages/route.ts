import { NextResponse } from "next/server";
import { getAllLanguagesInfo } from "@/lib/options";

export const runtime = "nodejs";

export async function GET() {
  const languages = getAllLanguagesInfo();
  return NextResponse.json(
    { languages },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
      },
    }
  );
}
