import { lazy, Suspense, useState } from "react";
import type {
  Account,
  ExpenseItem,
  FinancialProfile,
  NewAccount,
  NewExpenseItem,
  NewIncomeSource,
  NewTransfer,
  Property,
  Transfer,
  NewSavingsTracker,
  SavingsTracker,
} from "../../domain/types";
import {
  accountReserve,
  accountsInDeficit,
  emergencyFundTracker,
  balanceByAccount,
  formatEUR,
  totalMonthlyExpenses,
  totalMonthlyIncome,
} from "../../domain/calculations";
import { Card } from "../../components/Card";
import { Button } from "../../components/Button";
import { DeleteButton, EditButton, MovementList, MovementRow, PropertyTag, YearlyTag } from "./MovementList";
import { IconBadge } from "../../components/IconBadge";
import { IncomeIcon } from "../../components/icons";
import { focusRing } from "../../components/Field";
import { useConfirm } from "../../components/ConfirmProvider";
import { Modal } from "../../components/Modal";
import { AddIncomeForm } from "./AddIncomeForm";
import { AddExpenseForm } from "./AddExpenseForm";
import { AddTransferForm } from "./AddTransferForm";
import { AddAccountForm } from "./AddAccountForm";
import { SetupEmergencyFundForm } from "../ahorro/SetupEmergencyFundForm";
import { EmergencyFundGoal, EmergencyFundTag } from "./AccountEmergencyFund";
import { AccountInvestments } from "./AccountInvestments";
import { UploadIcon } from "../../components/icons";

// xlsx y pdfjs-dist (que solo hacen falta para leer extractos bancarios) pesan ~1MB
// juntos: se cargan aparte, sólo al abrir este modal, para no engordar la carga inicial.
const ImportStatementModal = lazy(() =>
  import("./ImportStatementModal").then((m) => ({ default: m.ImportStatementModal })),
);

interface Props {
  profile: FinancialProfile;
  accounts: Account[];
  properties: Property[];
  trackers: SavingsTracker[];
  onAddTracker: (tracker: NewSavingsTracker) => Promise<void>;
  onAddAccount: (account: NewAccount) => Promise<void>;
  onUpdateAccount: (id: string, account: NewAccount) => Promise<void>;
  onRemoveAccount: (id: string) => Promise<void>;
  onAddIncome: (income: NewIncomeSource) => Promise<void>;
  onUpdateIncome: (id: string, income: NewIncomeSource) => Promise<void>;
  onRemoveIncome: (id: string) => Promise<void>;
  onAddExpense: (expense: NewExpenseItem) => Promise<void>;
  onUpdateExpense: (id: string, expense: NewExpenseItem) => Promise<void>;
  onRemoveExpense: (id: string) => Promise<void>;
  onAddTransfer: (transfer: NewTransfer) => Promise<void>;
  onUpdateTransfer: (id: string, transfer: NewTransfer) => Promise<void>;
  onRemoveTransfer: (id: string) => Promise<void>;
}

export function GastosScreen({
  profile,
  accounts,
  properties,
  trackers,
  onAddTracker,
  onAddAccount,
  onUpdateAccount,
  onRemoveAccount,
  onAddIncome,
  onUpdateIncome,
  onRemoveIncome,
  onAddExpense,
  onUpdateExpense,
  onRemoveExpense,
  onAddTransfer,
  onUpdateTransfer,
  onRemoveTransfer,
}: Props) {
  const confirm = useConfirm();
  const [openForm, setOpenForm] = useState<"income" | "account" | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [editingAccount, setEditingAccount] = useState<{ id: string; name: string } | null>(null);
  // null = cerrado. `expense` presente = editar ese gasto; ausente = alta nueva
  // (opcionalmente con `account` precargado, al abrirlo desde la tarjeta de una cuenta).
  const [expenseModal, setExpenseModal] = useState<{ expense?: ExpenseItem; account?: string } | null>(null);
  const [transferModal, setTransferModal] = useState<{ defaultFromAccount?: string; transfer?: Transfer } | null>(null);
  // La cuenta desde la que se pidió marcar el fondo de emergencia; null = cerrado.
  const [fundAccount, setFundAccount] = useState<string | null>(null);
  const fundTracker = emergencyFundTracker(trackers);
  const [importOpen, setImportOpen] = useState(false);
  const totalIncome = totalMonthlyIncome(profile);
  const totalExpenses = totalMonthlyExpenses(profile);
  const accountNames = accounts.map((a) => a.name);
  const accountBalances = balanceByAccount(profile, accountNames);
  // El sobrante de una cuenta es ahorro suyo, no dinero disponible para tapar el
  // descubierto de otra: por eso se lista cada cuenta en negativo por separado,
  // en vez de un único total compensado con el superávit de otra cuenta (ver
  // recomendaciones para la sugerencia de mover dinero entre cuentas).
  const deficitAccounts = accountsInDeficit(accountBalances);

  async function handleRemoveIncome(label: string, id: string) {
    if (await confirm(`¿Eliminar el ingreso "${label}"? Esta acción no se puede deshacer.`)) {
      await onRemoveIncome(id);
    }
  }

  async function handleRemoveExpense(label: string, id: string) {
    if (await confirm(`¿Eliminar el gasto "${label}"? Esta acción no se puede deshacer.`)) {
      await onRemoveExpense(id);
    }
  }

  async function handleRemoveTransfer(id: string) {
    if (await confirm("¿Eliminar esta transferencia? Esta acción no se puede deshacer.")) {
      await onRemoveTransfer(id);
    }
  }

  async function handleRemoveAccount(account: Account) {
    if (!(await confirm(`¿Eliminar la cuenta "${account.name}"? Esta acción no se puede deshacer.`))) return;
    setAccountError(null);
    try {
      await onRemoveAccount(account.id);
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : "No se ha podido eliminar la cuenta");
    }
  }

  async function handleRenameAccount() {
    if (!editingAccount) return;
    setAccountError(null);
    try {
      await onUpdateAccount(editingAccount.id, { name: editingAccount.name });
      setEditingAccount(null);
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : "No se ha podido renombrar la cuenta");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="py-4 sm:py-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          Ingresos y Gastos
        </h1>
        <p className="text-base font-normal text-[var(--text-secondary)]">
          Ingresas <strong className="font-bold text-[var(--text-primary)]">{formatEUR(totalIncome)}</strong>{" "}
          y te queda por pagar{" "}
          <strong className="font-bold text-[var(--text-primary)]">{formatEUR(totalExpenses)}</strong> al mes.
        </p>
        {deficitAccounts.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {deficitAccounts.map((a) => (
              <span
                key={a.account}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold"
                style={{
                  color: "var(--status-critical)",
                  backgroundColor: "color-mix(in srgb, var(--status-critical) 10%, var(--surface-1))",
                }}
              >
                {a.account}: {formatEUR(a.balance)}
              </span>
            ))}
          </div>
        )}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <IconBadge icon={IncomeIcon} tone="income" size="sm" />
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Ingresos</h2>
          </div>
          <p className="text-xl font-bold tabular-nums" style={{ color: "var(--series-income)" }}>
            {formatEUR(totalIncome)}
          </p>
        </div>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Edita, añade o quita cualquier ingreso: el resto de la app (cuentas, ahorro, deudas,
          recomendaciones) se recalcula solo.
        </p>
        <ul className="mt-4 flex flex-col gap-3">
          {profile.incomes.map((income) => (
            <li key={income.id} className="flex items-center justify-between gap-3">
              <div className="text-sm">
                <p className="font-medium text-[var(--text-primary)]">
                  {income.label}
                  <PropertyTag propertyId={income.propertyId} note={income.property} properties={properties} />
                </p>
                <p className="text-[var(--text-muted)]">{income.account}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  aria-label={`Importe mensual de ${income.label}`}
                  value={income.monthlyAmount}
                  onChange={(e) =>
                    onUpdateIncome(income.id, {
                      account: income.account,
                      label: income.label,
                      monthlyAmount: Number(e.target.value),
                      property: income.property,
                      propertyId: income.propertyId,
                    })
                  }
                  className={`w-28 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1.5 text-right text-sm tabular-nums text-[var(--text-primary)] ${focusRing}`}
                />
                <span className="text-sm text-[var(--text-muted)]">€</span>
                <button
                  type="button"
                  onClick={() => handleRemoveIncome(income.label, income.id)}
                  aria-label={`Eliminar ingreso ${income.label}`}
                  className={`ml-1 rounded-lg px-2 py-1.5 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--status-critical)] ${focusRing}`}
                >
                  Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>

        {openForm === "income" ? (
          <AddIncomeForm
            accountNames={accountNames}
            properties={properties}
            onSubmit={onAddIncome}
            onCancel={() => setOpenForm(null)}
          />
        ) : (
          <Button tone="ink" className="mt-4" onClick={() => setOpenForm("income")}>
            + Añadir ingreso
          </Button>
        )}
      </Card>

      <div>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">Por cuenta bancaria</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              tone="savings"
              variant="tint"
              size="sm"
              onClick={() => setOpenForm(openForm === "account" ? null : "account")}
            >
              + Añadir cuenta
            </Button>
            <Button tone="expense" variant="tint" size="sm" onClick={() => setExpenseModal({})}>
              + Añadir gasto
            </Button>
            <Button tone="violet" variant="tint" size="sm" onClick={() => setTransferModal({})}>
              + Añadir transferencia
            </Button>
            <Button tone="neutral" variant="tint" size="sm" onClick={() => setImportOpen(true)}>
              <UploadIcon className="size-4 shrink-0" />
              Importar movimientos
            </Button>
          </div>
        </div>

        {openForm === "account" && (
          <Card className="mb-4">
            <AddAccountForm onSubmit={onAddAccount} onCancel={() => setOpenForm(null)} />
          </Card>
        )}
        {accountError && (
          <p className="mb-4 text-sm" style={{ color: "var(--status-critical)" }}>
            {accountError}
          </p>
        )}

        <div className="flex flex-col gap-4">
          {accountBalances.map(({ account, income, expenses, transfersIn: transfersInAmount, transfersOut: transfersOutAmount, balance }) => {
            const items = profile.expenses.filter((e) => e.account === account);
            const incomeItems = profile.incomes.filter((i) => i.account === account);
            const transfersOut = profile.transfers.filter((t) => t.fromAccount === account);
            const transfersIn = profile.transfers.filter((t) => t.toAccount === account);
            const accountEntity = accounts.find((a) => a.name === account);
            // "Ingresos" de la tarjeta suma también lo recibido por transferencia: es todo
            // el dinero que entra en esta cuenta, no solo sus fuentes de ingreso propias.
            const totalIncomeIntoAccount = income + transfersInAmount;
            const reserve = accountReserve(profile, account);
            const isFund = fundTracker?.account === account;

            // Por el euro que se enseña: «0 €» va en verde aunque falten unos céntimos.
            const balanceColor = Math.round(balance) >= 0 ? "var(--series-savings)" : "var(--series-expense)";

            return (
              <Card key={account}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  {editingAccount?.id === accountEntity?.id ? (
                    <form
                      className="flex items-center gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleRenameAccount();
                      }}
                    >
                      <input
                        type="text"
                        autoFocus
                        aria-label={`Renombrar cuenta ${account}`}
                        value={editingAccount?.name ?? ""}
                        onChange={(e) => setEditingAccount((s) => (s ? { ...s, name: e.target.value } : s))}
                        className={`rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1 text-sm font-semibold text-[var(--text-primary)] ${focusRing}`}
                      />
                      <button
                        type="submit"
                        className={`rounded-lg px-2 py-1 text-xs font-semibold transition-colors hover:bg-[var(--gridline)] ${focusRing}`}
                        style={{ color: "var(--series-savings)" }}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAccount(null)}
                        className={`rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] ${focusRing}`}
                      >
                        Cancelar
                      </button>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-[var(--text-primary)]">{account}</h3>
                      {isFund && <EmergencyFundTag />}
                      {accountEntity && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingAccount({ id: accountEntity.id, name: accountEntity.name })}
                            aria-label={`Editar cuenta ${account}`}
                            className={`rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--text-primary)] ${focusRing}`}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveAccount(accountEntity)}
                            aria-label={`Eliminar cuenta ${account}`}
                            className={`rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--status-critical)] ${focusRing}`}
                          >
                            Eliminar cuenta
                          </button>
                          {!fundTracker && (
                            <button
                              type="button"
                              onClick={() => setFundAccount(account)}
                              className={`rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--series-savings)] ${focusRing}`}
                            >
                              Usar como fondo de emergencia
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  <p className="text-xl font-bold tabular-nums" style={{ color: balanceColor }}>
                    {formatEUR(balance)}
                  </p>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
                    <span>
                      Ingresos:{" "}
                      <strong className="font-bold text-[var(--text-primary)]">
                        {formatEUR(totalIncomeIntoAccount)}
                      </strong>
                    </span>
                    <span>
                      Gastos:{" "}
                      <strong className="font-bold text-[var(--text-primary)]">{formatEUR(expenses)}</strong>
                    </span>
                    {transfersOutAmount > 0 && (
                      <span>
                        Transferencias:{" "}
                        <strong className="font-bold text-[var(--text-primary)]">{formatEUR(transfersOutAmount)}</strong>
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      tone="expense"
                      variant="tint"
                      size="sm"
                      aria-label={`Añadir gasto a ${account}`}
                      onClick={() => setExpenseModal({ account })}
                    >
                      + Gasto
                    </Button>
                    <Button
                      tone="violet"
                      variant="tint"
                      size="sm"
                      aria-label={`Añadir transferencia desde ${account}`}
                      onClick={() => setTransferModal({ defaultFromAccount: account })}
                    >
                      + Transferencia
                    </Button>
                  </div>
                </div>
                {isFund && (
                  <EmergencyFundGoal
                    months={profile.emergencyFund.targetMonths}
                    monthlyExpenses={totalExpenses}
                    reserve={reserve}
                  />
                )}
                <AccountInvestments
                  investments={trackers.filter((t) => t.kind === "investment" && t.account === account)}
                  accountBalances={accountBalances}
                />
                {reserve > 0 && !isFund && (
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    Reserva: <strong className="font-bold text-[var(--series-savings)]">{formatEUR(reserve)}</strong>
                    <span className="block text-xs text-[var(--text-muted)] sm:inline sm:pl-2">
                      lo que debe quedar siempre en la cuenta a final de mes para los pagos anuales
                    </span>
                  </p>
                )}

                {incomeItems.length === 0 &&
                transfersIn.length === 0 &&
                transfersOut.length === 0 &&
                items.length === 0 ? (
                  <p className="mt-4 border-t border-[var(--gridline)] pt-3 text-sm text-[var(--text-muted)]">
                    Sin movimientos todavía.
                  </p>
                ) : null}

                {incomeItems.length > 0 && (
                  <MovementList className="mt-4">
                    {incomeItems.map((i) => (
                      <MovementRow key={i.id}>
                        <span className="text-[var(--text-secondary)]">
                          {i.label}
                          <PropertyTag propertyId={i.propertyId} note={i.property} properties={properties} />
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="tabular-nums font-medium" style={{ color: "var(--series-income)" }}>
                            +{formatEUR(i.monthlyAmount)}
                          </span>
                          <DeleteButton
                            onClick={() => handleRemoveIncome(i.label, i.id)}
                            label={`Eliminar ingreso ${i.label} de ${account}`}
                          />
                        </span>
                      </MovementRow>
                    ))}
                  </MovementList>
                )}

                {transfersIn.length > 0 && (
                  <MovementList>
                    {transfersIn.map((t) => (
                      <MovementRow key={t.id}>
                        <span className="text-[var(--text-secondary)]">← Transferencia de {t.fromAccount}</span>
                        <span className="flex items-center gap-2">
                          <span className="tabular-nums font-medium" style={{ color: "var(--series-violet)" }}>
                            +{formatEUR(t.monthlyAmount)}
                          </span>
                          <EditButton onClick={() => setTransferModal({ transfer: t })} label={`Editar transferencia de ${t.fromAccount} a ${t.toAccount}`} />
                          <DeleteButton onClick={() => handleRemoveTransfer(t.id)} label="Eliminar transferencia" />
                        </span>
                      </MovementRow>
                    ))}
                  </MovementList>
                )}

                {transfersOut.length > 0 && (
                  <MovementList>
                    {transfersOut.map((t) => (
                      <MovementRow key={t.id}>
                        <span className="text-[var(--text-secondary)]">→ Transferencia a {t.toAccount}</span>
                        <span className="flex items-center gap-2">
                          <span className="tabular-nums font-medium" style={{ color: "var(--series-violet)" }}>
                            −{formatEUR(t.monthlyAmount)}
                          </span>
                          <EditButton onClick={() => setTransferModal({ transfer: t })} label={`Editar transferencia de ${t.fromAccount} a ${t.toAccount}`} />
                          <DeleteButton onClick={() => handleRemoveTransfer(t.id)} label="Eliminar transferencia" />
                        </span>
                      </MovementRow>
                    ))}
                  </MovementList>
                )}

                {items.length > 0 && (
                  <MovementList>
                    {items.map((item) => (
                      <MovementRow key={item.id}>
                        <span className="text-[var(--text-primary)]">
                          {item.label}
                          <PropertyTag
                            propertyId={item.propertyId}
                            note={item.property === "General" ? undefined : item.property}
                            properties={properties}
                          />
                          {item.yearly && <YearlyTag />}
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="tabular-nums font-medium text-[var(--text-primary)]">
                            −{formatEUR(item.monthlyAmount)}
                          </span>
                          <EditButton onClick={() => setExpenseModal({ expense: item })} label={`Editar gasto ${item.label}`} />
                          <DeleteButton
                            onClick={() => handleRemoveExpense(item.label, item.id)}
                            label={`Eliminar gasto ${item.label}`}
                          />
                        </span>
                      </MovementRow>
                    ))}
                  </MovementList>
                )}
              </Card>
            );
          })}
        </div>
      </div>

      {expenseModal && (
        <Modal title={expenseModal.expense ? "Editar gasto" : "Añadir gasto"} onClose={() => setExpenseModal(null)}>
          <AddExpenseForm
            accountNames={accountNames}
            properties={properties}
            initial={expenseModal.expense}
            defaultAccount={expenseModal.account}
            onSubmit={
              expenseModal.expense
                ? (expense) => onUpdateExpense(expenseModal.expense!.id, expense)
                : onAddExpense
            }
            onCancel={() => setExpenseModal(null)}
          />
        </Modal>
      )}

      {transferModal && (
        <Modal title={transferModal.transfer ? "Editar transferencia" : "Añadir transferencia"} onClose={() => setTransferModal(null)}>
          <AddTransferForm
            accountNames={accountNames}
            defaultFromAccount={transferModal.defaultFromAccount}
            initial={transferModal.transfer}
            onSubmit={(t) => (transferModal.transfer ? onUpdateTransfer(transferModal.transfer.id, t) : onAddTransfer(t))}
            onCancel={() => setTransferModal(null)}
          />
        </Modal>
      )}

      {fundAccount && (
        <Modal title="Fondo de emergencia" onClose={() => setFundAccount(null)}>
          <SetupEmergencyFundForm
            accountNames={accountNames}
            defaultAccount={fundAccount}
            onSubmit={async (tracker) => {
              await onAddTracker(tracker);
              setFundAccount(null);
            }}
          />
        </Modal>
      )}

      {importOpen && (
        <Suspense fallback={null}>
          <ImportStatementModal
            accountNames={accountNames}
            expenses={profile.expenses}
            onAddExpense={onAddExpense}
            onClose={() => setImportOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
