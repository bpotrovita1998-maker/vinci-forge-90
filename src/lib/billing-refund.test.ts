import { describe, expect, it, vi } from "vitest";
import { requireCharge, withRefundOnFailure } from "../../supabase/functions/_shared/billing";

describe("provider-empty refunds", () => {
  it("refunds the user once and records an owner alert when the provider has insufficient credit", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const eq = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn().mockReturnValue({ eq });
    const admin = { rpc, from: vi.fn().mockReturnValue({ update }) } as unknown as Parameters<typeof requireCharge>[0];
    const wrapped = withRefundOnFailure(async (_req, billing) => {
      billing.admin = admin;
      billing.jobRef = "paid-job";
      return new Response(JSON.stringify({ error: "Provider [402]: Insufficient credit" }), { status: 500 });
    }, { "Access-Control-Allow-Origin": "*" });
    const response = await wrapped(new Request("https://app.test/generate"));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "provider_balance_empty" });
    expect(update).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("refund_generation", {
      _job_ref: "paid-job", _reason: "Generation failed (503)",
    });
  });

  it("does not refund or report a provider outage when the app user's balance is insufficient", async () => {
    const rpc = vi.fn();
    const from = vi.fn();
    const admin = { rpc, from } as unknown as Parameters<typeof requireCharge>[0];
    const wrapped = withRefundOnFailure(async (_req, billing) => {
      billing.admin = admin;
      return new Response(JSON.stringify({ error: "Not enough credits" }), { status: 402 });
    }, {});
    expect((await wrapped(new Request("https://app.test/generate"))).status).toBe(402);
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects and refunds a prepaid 75-credit claim used for a 220-credit clip", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { status: "ok", credits: 75 }, error: null });
    const admin = { rpc } as unknown as Parameters<typeof requireCharge>[0];
    const result = await requireCharge(admin, {
      userId: "user", jobRef: "paid-job", step: "video",
      cost: { type: "video", videoModel: "animatediff", durationSeconds: 10, resolution: "1080p" },
    });
    expect(result.ok).toBe(false);
    expect(rpc).toHaveBeenCalledWith("refund_generation", expect.objectContaining({ _job_ref: "paid-job" }));
  });
});