import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { ConfirmProvider } from "./components/ConfirmProvider";
import { emptyVault, updateProfile } from "./domain/vault";

const { login, logout, state } = vi.hoisted(() => ({
  login: vi.fn(),
  logout: vi.fn(async () => localStorage.clear()),
  state: { onboarding: false },
}));

vi.mock("./data/account", () => ({ login, logout, register: vi.fn(), recover: vi.fn(), changePassword: vi.fn(), deleteAccount: vi.fn(), MIN_PASSWORD_LENGTH: 10 }));

// Sin cifrado ni peticiones reales: estos tests solo miran qué pantalla sale en cada caso (las pantallas y la bóveda
// tienen sus propios tests).
vi.mock("./data/useFinancialData", () => ({
  useFinancialData: () => {
    const vault = state.onboarding ? emptyVault() : updateProfile(emptyVault(), { name: "Ana", birthDate: "1990-01-01", emergencyFundTargetMonths: 3 });
    return {
      vault,
      profile: { age: 36, incomes: [], expenses: [], transfers: [], debts: [], emergencyFund: { targetMonths: 3 } },
      rawProfile: vault.profile,
      accounts: [],
      trackers: [],
      properties: [],
      flujoPositions: {},
      needsOnboarding: state.onboarding,
      loading: false,
      saving: false,
      error: null,
      updateProfile: vi.fn(),
      importCopy: vi.fn(),
    };
  },
}));

function at(path: string, signedIn = false) {
  window.history.pushState(null, "", path);
  if (signedIn) localStorage.setItem("rumbo_session_token", "token");
  return render(
    <ConfirmProvider>
      <App />
    </ConfirmProvider>,
  );
}

describe("App", () => {
  beforeEach(() => {
    localStorage.clear();
    state.onboarding = false;
    vi.clearAllMocks();
  });

  it("sin sesión, en la portada se ve la página de inicio, sin datos", async () => {
    at("/");
    expect(await screen.findByRole("heading", { level: 1, name: /Tus finanzas claras/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ingresos y Gastos" })).not.toBeInTheDocument();
  });

  it("entrar con la contraseña buena lleva a la app", async () => {
    const user = userEvent.setup();
    login.mockResolvedValue(undefined);
    at("/entrar");
    await user.type(screen.getByLabelText("Email"), "ana@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "una-contraseña-larga");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(login).toHaveBeenCalledWith("ana@example.com", "una-contraseña-larga");
    expect(await screen.findAllByRole("button", { name: "Ingresos y Gastos" })).not.toHaveLength(0);
    expect(window.location.pathname).toBe("/");
  });

  it("con una contraseña mala enseña el error y no entra", async () => {
    const user = userEvent.setup();
    login.mockRejectedValue(new Error("Email o contraseña incorrectos"));
    at("/entrar");
    await user.type(screen.getByLabelText("Email"), "ana@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "mala-contraseña");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("Email o contraseña incorrectos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ingresos y Gastos" })).not.toBeInTheDocument();
  });

  it("con sesión y la cuenta recién creada, pide la puesta en marcha", async () => {
    state.onboarding = true;
    at("/", true);
    expect(await screen.findByRole("heading", { name: "Empecemos por ti" })).toBeInTheDocument();
  });

  it("desde «Tu cuenta» se cierra la sesión y vuelve la página de inicio", async () => {
    const user = userEvent.setup();
    at("/", true);
    // Hay dos botones (navegación de escritorio y de móvil; cuál se ve lo decide el CSS, que aquí no se aplica).
    await user.click(screen.getAllByRole("button", { name: "Tu cuenta" })[0]!);
    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(logout).toHaveBeenCalled();
    expect(await screen.findByRole("heading", { level: 1, name: /Tus finanzas claras/ })).toBeInTheDocument();
  });
});
