import { NextRequest, NextResponse } from "next/server";
import { pollPrediction } from "@/lib/replicate";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await pollPrediction(id);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Poll error:", error);
    return NextResponse.json(
      { error: "Failed to poll prediction" },
      { status: 500 }
    );
  }
}
