/* eslint-disable */
// @ts-nocheck
import { createCreditRechargeCheckout } from "./ai-credit-recharges";

describe("Legacy Topups (createCreditRechargeCheckout)", () => {
  it("should fail closed and throw disabled error", async () => {
    await expect(createCreditRechargeCheckout("recharge_1000_90d")).rejects.toThrow(
      "El sistema de recargas ha sido deshabilitado. La cuenta operará bajo el nuevo modelo Profe A+."
    );
  });
});
