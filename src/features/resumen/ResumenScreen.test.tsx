import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ResumenScreen } from "./ResumenScreen";

const empty = { age: 30, incomes: [], expenses: [], transfers: [], debts: [], emergencyFund: { targetMonths: 6 } };
const profile = { name: "Pablo", birthDate: "1995-06-01", emergencyFundTargetMonths: 6 };

describe("Resumen", () => {
  it("con la cuenta vacía dice por dónde empezar, sin nota ni recomendaciones", async () => {
    const onStart = vi.fn();
    render(<ResumenScreen profile={empty} accounts={[]} trackers={[]} properties={[]} rawProfile={profile} onUpdateProfile={vi.fn()} onStart={onStart} />);
    expect(screen.getByRole("heading", { name: "Empieza por tus cuentas" })).toBeInTheDocument();
    expect(screen.queryByText("Qué deberías mirar")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Empezar con Ingresos y Gastos" }));
    expect(onStart).toHaveBeenCalled();
  });

  it("con ingresos y gastos enseña la nota y qué mirar", () => {
    const withData = {
      ...empty,
      incomes: [{ id: "i1", account: "Nómina", label: "Sueldo", monthlyAmount: 2000 }],
      expenses: [{ id: "e1", group: "Fijos" as const, account: "Nómina", label: "Alquiler", monthlyAmount: 700 }],
    };
    render(<ResumenScreen profile={withData} accounts={[{ id: "a1", name: "Nómina" }]} trackers={[]} properties={[]} rawProfile={profile} onUpdateProfile={vi.fn()} />);
    expect(screen.queryByRole("heading", { name: "Empieza por tus cuentas" })).not.toBeInTheDocument();
    expect(screen.getByText("Qué deberías mirar")).toBeInTheDocument();
  });
});
