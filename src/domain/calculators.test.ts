import { describe, expect, it } from "vitest";
import { applianceCost, compoundInterest, emergencyFund, mortgage } from "./calculators";

describe("calculadoras", () => {
  it("hipoteca de 150.000 € a 25 años al 3 %: cuota de 711,32 € (sistema francés)", () => {
    const result = mortgage(150_000, 3, 25, 2500);
    expect(result.monthlyPayment).toBe(711.32);
    expect(result.totalPaid).toBeCloseTo(213_395.4, 0);
    expect(result.totalInterest).toBeCloseTo(63_395.4, 0);
    expect(result.effortRate).toBeCloseTo(0.2845, 3);
    expect(mortgage(120_000, 0, 20).monthlyPayment).toBe(500);
    expect(mortgage(0, 3, 25).monthlyPayment).toBe(0);
  });

  it("interés compuesto: 10.000 € y 200 €/mes al 5 % anual durante 10 años", () => {
    const years = compoundInterest(10_000, 200, 5, 10);
    expect(years).toHaveLength(11);
    expect(years[10]!.contributed).toBe(34_000);
    // 10.000 × 1,05^10 = 16.288,95 más las aportaciones capitalizadas (≈ 30.900).
    expect(years[10]!.balance).toBeGreaterThan(46_900);
    expect(years[10]!.balance).toBeLessThan(47_300);
    expect(compoundInterest(1000, 0, 0, 3)[3]!.balance).toBe(1000);
  });

  it("fondo de emergencia: objetivo, lo que falta y los meses para llegar", () => {
    expect(emergencyFund(1500, 6, 3000, 500)).toEqual({ target: 9000, missing: 6000, monthsToGoal: 12 });
    expect(emergencyFund(1500, 6, 10_000, 0)).toEqual({ target: 9000, missing: 0, monthsToGoal: 0 });
    expect(emergencyFund(1500, 6, 0, 0).monthsToGoal).toBeNull();
  });

  it("coste de un aparato: 1.000 W una hora al día, 30 días, a 0,15 €/kWh", () => {
    expect(applianceCost(1000, 1, 30, 0.15)).toEqual({ kwhPerMonth: 30, costPerMonth: 4.5, costPerYear: 54 });
  });
});
