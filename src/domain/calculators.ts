/**
 * Cálculos de las calculadoras públicas (sin cuenta). Funciones puras: lo que se enseña en pantalla sale de aquí y
 * está probado en calculators.test.ts.
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface MortgageResult {
  monthlyPayment: number;
  totalInterest: number;
  totalPaid: number;
  /** Qué parte de los ingresos netos se va en la cuota (0-1), si se dan los ingresos. */
  effortRate?: number;
}

/**
 * Cuota de una hipoteca con el sistema francés (cuota fija), el habitual en España. `annualRate` en % (TIN).
 * `monthlyNetIncome` opcional: los bancos suelen pedir que la cuota no pase del 30-35 % de los ingresos netos.
 */
export function mortgage(principal: number, annualRate: number, years: number, monthlyNetIncome?: number): MortgageResult {
  const months = Math.round(years * 12);
  if (principal <= 0 || months <= 0) return { monthlyPayment: 0, totalInterest: 0, totalPaid: 0 };
  const r = annualRate / 100 / 12;
  const payment = r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months));
  const totalPaid = payment * months;
  return {
    monthlyPayment: round2(payment),
    totalInterest: round2(totalPaid - principal),
    totalPaid: round2(totalPaid),
    ...(monthlyNetIncome && monthlyNetIncome > 0 ? { effortRate: payment / monthlyNetIncome } : {}),
  };
}

export interface CompoundYear {
  year: number;
  contributed: number;
  balance: number;
}

/**
 * Interés compuesto con aportación mensual: el saldo crece con la rentabilidad cada mes y la aportación se suma a final
 * de mes. `annualRate` en % (la rentabilidad anual que se supone; no está garantizada). Devuelve un punto por año.
 */
export function compoundInterest(initial: number, monthly: number, annualRate: number, years: number): CompoundYear[] {
  const r = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
  const result: CompoundYear[] = [{ year: 0, contributed: round2(initial), balance: round2(initial) }];
  let balance = initial;
  let contributed = initial;
  for (let month = 1; month <= Math.round(years * 12); month++) {
    balance = balance * (1 + r) + monthly;
    contributed += monthly;
    if (month % 12 === 0) result.push({ year: month / 12, contributed: round2(contributed), balance: round2(balance) });
  }
  return result;
}

export interface EmergencyFundResult {
  target: number;
  missing: number;
  /** Meses para completarlo ahorrando `monthlySaving` (null si no se ahorra nada y falta). */
  monthsToGoal: number | null;
}

/** Fondo de emergencia: tantos meses de gastos imprescindibles como se elijan (lo habitual, de 3 a 6). */
export function emergencyFund(monthlyEssentials: number, months: number, saved: number, monthlySaving: number): EmergencyFundResult {
  const target = round2(Math.max(0, monthlyEssentials) * Math.max(0, months));
  const missing = round2(Math.max(0, target - Math.max(0, saved)));
  const monthsToGoal = missing === 0 ? 0 : monthlySaving > 0 ? Math.ceil(missing / monthlySaving) : null;
  return { target, missing, monthsToGoal };
}

export interface ApplianceCost {
  kwhPerMonth: number;
  costPerMonth: number;
  costPerYear: number;
}

/**
 * Lo que cuesta un aparato al mes: potencia (W) × horas al día × días al mes, a un precio del kWh. Es una estimación:
 * muchos aparatos no van siempre a toda potencia (la nevera o el aire acondicionado se encienden y apagan solos).
 */
export function applianceCost(watts: number, hoursPerDay: number, daysPerMonth: number, pricePerKwh: number): ApplianceCost {
  const kwhPerMonth = (Math.max(0, watts) / 1000) * Math.max(0, hoursPerDay) * Math.max(0, daysPerMonth);
  const costPerMonth = kwhPerMonth * Math.max(0, pricePerKwh);
  return { kwhPerMonth: round2(kwhPerMonth), costPerMonth: round2(costPerMonth), costPerYear: round2(costPerMonth * 12) };
}

/** Potencias orientativas para rellenar la calculadora (la real viene en la etiqueta o el manual de cada aparato). */
export const APPLIANCE_PRESETS: { name: string; watts: number; hoursPerDay: number }[] = [
  { name: "Lavadora (un lavado al día)", watts: 1000, hoursPerDay: 1 },
  { name: "Secadora (un ciclo al día)", watts: 2500, hoursPerDay: 1 },
  { name: "Horno", watts: 2000, hoursPerDay: 0.5 },
  { name: "Aire acondicionado", watts: 1000, hoursPerDay: 6 },
  { name: "Radiador eléctrico", watts: 1500, hoursPerDay: 4 },
  { name: "Termo eléctrico", watts: 1500, hoursPerDay: 2 },
  { name: "Televisión", watts: 100, hoursPerDay: 4 },
  { name: "Ordenador de sobremesa", watts: 200, hoursPerDay: 6 },
];
