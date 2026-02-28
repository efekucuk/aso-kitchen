import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, isAdminError } from "@/lib/admin";
import { logAdminAction } from "@/lib/admin-audit";
import {
  getAllKillSwitches,
  setKillSwitch,
  KILL_SWITCH_LABELS,
  type KillSwitchKey,
} from "@/lib/killswitch";
import { getCircuitBreakerStatus } from "@/lib/circuit-breaker";

const VALID_KEYS = Object.keys(KILL_SWITCH_LABELS);

export async function GET() {
  const adminResult = await requireAdmin();
  if (isAdminError(adminResult)) return adminResult;

  try {
    const [switches, circuitBreaker] = await Promise.all([
      getAllKillSwitches(),
      getCircuitBreakerStatus(),
    ]);
    return NextResponse.json({
      switches: switches.map((s) => ({
        ...s,
        ...KILL_SWITCH_LABELS[s.key],
      })),
      circuitBreaker,
    });
  } catch (error) {
    console.error("Admin killswitch GET error:", error);
    return NextResponse.json(
      { error: "Failed to load kill switches" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const adminResult = await requireAdmin();
  if (isAdminError(adminResult)) return adminResult;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { key, enabled } = body as { key?: string; enabled?: boolean };

  if (!key || !VALID_KEYS.includes(key)) {
    return NextResponse.json(
      { error: `Invalid key. Must be one of: ${VALID_KEYS.join(", ")}` },
      { status: 400 }
    );
  }

  if (typeof enabled !== "boolean") {
    return NextResponse.json(
      { error: "enabled must be a boolean" },
      { status: 400 }
    );
  }

  try {
    await setKillSwitch(key as KillSwitchKey, enabled);

    await logAdminAction(
      adminResult.userId,
      adminResult.email,
      enabled ? "enable_killswitch" : "disable_killswitch",
      "killswitch",
      key,
      { enabled }
    );

    return NextResponse.json({ success: true, key, enabled });
  } catch (error) {
    console.error("Admin killswitch POST error:", error);
    return NextResponse.json(
      { error: "Failed to update kill switch" },
      { status: 500 }
    );
  }
}
