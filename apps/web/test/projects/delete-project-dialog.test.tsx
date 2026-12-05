import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DeleteProjectDialog } from "../../components/projects/delete-project-dialog";

afterEach(cleanup);

function setup(onConfirm = vi.fn(async () => null as string | null)) {
  const onClose = vi.fn();
  render(<DeleteProjectDialog projectName="Acme docs" onConfirm={onConfirm} onClose={onClose} />);
  const input = screen.getByLabelText('Type "Acme docs" to confirm') as HTMLInputElement;
  const button = screen.getByRole("button", { name: "Delete project" }) as HTMLButtonElement;
  const type = (value: string) => fireEvent.change(input, { target: { value } });
  return { onConfirm, onClose, input, button, type };
}

describe("DeleteProjectDialog", () => {
  it("says what is deleted", () => {
    setup();
    const dialog = screen.getByRole("dialog", { name: "Delete project" });
    for (const part of ["widget", "knowledge", "conversations", "can't be undone"]) {
      expect(dialog.textContent).toContain(part);
    }
  });

  it("keeps Delete disabled until the exact name is typed", () => {
    const { button, type } = setup();
    expect(button.disabled).toBe(true);
    for (const wrong of ["Acme", "acme docs", "Acme docs ", " Acme docs", "ACME DOCS"]) {
      type(wrong);
      expect(button.disabled, JSON.stringify(wrong)).toBe(true);
    }
    type("Acme docs");
    expect(button.disabled).toBe(false);
  });

  it("does not delete on submit with the wrong name", async () => {
    const { onConfirm, type, input } = setup();
    type("Acme");
    await act(async () => {
      fireEvent.submit(input.closest("form") as HTMLFormElement);
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("deletes once the name matches", async () => {
    const { onConfirm, button, type } = setup();
    type("Acme docs");
    await act(async () => {
      fireEvent.click(button);
    });
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("shows the server's error and stays open", async () => {
    const { button, type } = setup(vi.fn(async () => "This project no longer exists."));
    type("Acme docs");
    await act(async () => {
      fireEvent.click(button);
    });
    expect(screen.getByRole("alert").textContent).toBe("This project no longer exists.");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes on Escape and Cancel", () => {
    const { onClose } = setup();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
