/** Las calculadoras públicas: su dirección, título y lo que se lee en Google y en la página de inicio. */
export const CALCULATORS = [
  {
    slug: "hipoteca",
    title: "Calculadora de hipoteca",
    summary: "Cuánto pagarás al mes, cuánto se va en intereses y qué parte de tu sueldo se come la cuota.",
    description: "Calcula la cuota mensual de tu hipoteca con el sistema francés, los intereses totales y si cumple el 30-35 % de tus ingresos que piden los bancos.",
  },
  {
    slug: "interes-compuesto",
    title: "Calculadora de interés compuesto",
    summary: "Cuánto puede crecer lo que ahorras cada mes con el tiempo y una rentabilidad.",
    description: "Calcula cuánto puede crecer tu dinero con aportaciones mensuales y interés compuesto, año a año, y cuánto es aportación y cuánto rentabilidad.",
  },
  {
    slug: "fondo-de-emergencia",
    title: "Calculadora de fondo de emergencia",
    summary: "Cuánto colchón necesitas, cuánto te falta y en cuántos meses lo tendrás.",
    description: "Calcula cuánto dinero deberías tener en tu fondo de emergencia según tus gastos imprescindibles, cuánto te falta y en cuántos meses lo completarás.",
  },
  {
    slug: "consumo-electrodomesticos",
    title: "Cuánto gasta cada electrodoméstico",
    summary: "Lo que cuesta al mes la secadora, el aire acondicionado o el radiador.",
    description: "Calcula cuánto te cuesta al mes y al año cada electrodoméstico según su potencia, las horas de uso y el precio del kWh de tu factura.",
  },
] as const;

export type CalculatorSlug = (typeof CALCULATORS)[number]["slug"];
