import { NextResponse } from "next/server";
import { pingDatabase } from "@dental/db";
import { getClinicTimezone } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const dbOk = await pingDatabase();
  const timestamp = new Date().toISOString();

  if (!dbOk) {
    return NextResponse.json(
      {
        status: "degraded",
        database: "unreachable",
        clinicTimezone: getClinicTimezone(),
        timestamp,
      },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      status: "ok",
      database: "connected",
      clinicTimezone: getClinicTimezone(),
      timestamp,
    },
    { status: 200 }
  );
}
