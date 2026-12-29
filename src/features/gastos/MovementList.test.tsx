import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MovementList, MovementRow } from "./MovementList";

describe("MovementRow", () => {
  it("al tocar la fila se marca y con otro toque se desmarca; los botones no la marcan", () => {
    render(
      <MovementList>
        <MovementRow>
          <span>Hipoteca</span>
          <button type="button">Editar</button>
        </MovementRow>
      </MovementList>,
    );
    const row = screen.getByText("Hipoteca").closest("li")!;
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(row).not.toHaveAttribute("data-marked");
    fireEvent.click(screen.getByText("Hipoteca"));
    expect(row).toHaveAttribute("data-marked", "true");
    fireEvent.click(row);
    expect(row).not.toHaveAttribute("data-marked");
  });
});
