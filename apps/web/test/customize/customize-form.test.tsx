import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { APP_NAME, DEFAULT_WIDGET_CONFIG, type WidgetConfig } from "@askwell/shared";
import {
  CustomizeForm,
  SAVED_MESSAGE,
  changedSettings,
  validate,
} from "../../components/customize/customize-form";
import type { SaveResult } from "../../components/customize/api";

const ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const DEFAULTS: WidgetConfig = { ...DEFAULT_WIDGET_CONFIG };

afterEach(cleanup);

function renderForm(canCustomize: boolean, save = vi.fn<() => Promise<SaveResult>>()) {
  render(
    <CustomizeForm
      projectId={ID}
      initialConfig={DEFAULTS}
      canCustomize={canCustomize}
      save={save}
    />,
  );
  return save;
}

const previewButton = () => screen.getByTestId("preview-button");
const previewPanel = () => screen.getByTestId("preview-panel");
const saveButton = () => screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement;

describe("Customize on Free", () => {
  it("shows the form locked, with an upgrade prompt linking to Billing", () => {
    renderForm(false);
    expect(screen.getByText("Customize your widget with Pro")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Upgrade to Pro" }).getAttribute("href")).toBe(
      "/dashboard/billing",
    );
    const label = screen.getByLabelText("Button label") as HTMLInputElement;
    expect(label.closest("fieldset")?.disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);
  });

  it("still previews the default look", () => {
    renderForm(false);
    expect(previewButton().textContent).toContain(DEFAULTS.label);
    expect(previewPanel().textContent).toContain(`Powered by ${APP_NAME}`);
  });
});

describe("Customize on Pro", () => {
  it("is unlocked with no upgrade prompt, and Save waits for a change", () => {
    renderForm(true);
    expect(screen.queryByRole("link", { name: "Upgrade to Pro" })).toBeNull();
    expect((screen.getByLabelText("Button label") as HTMLInputElement).disabled).toBe(false);
    expect(saveButton().disabled).toBe(true);
  });

  it("updates the preview live for every setting", () => {
    renderForm(true);
    fireEvent.change(screen.getByLabelText("Button color"), { target: { value: "#1D3557" } });
    expect(previewButton().style.background).toBe("rgb(29, 53, 87)");
    // A dark color gets white text, as on the real button.
    expect(previewButton().style.color).toBe("rgb(255, 255, 255)");

    fireEvent.click(screen.getByLabelText("Top left"));
    expect(screen.getByTestId("widget-preview").getAttribute("data-position")).toBe("top-left");
    expect(previewButton().style.top).toBe("20px");
    expect(previewButton().style.left).toBe("20px");

    fireEvent.change(screen.getByLabelText("Button label"), { target: { value: "Ask us" } });
    expect(previewButton().textContent).toBe("Ask us");

    fireEvent.click(screen.getByLabelText("Scale"));
    expect(previewPanel().getAttribute("data-animation")).toBe("scale");

    fireEvent.change(screen.getByLabelText("Header text"), { target: { value: "Hi there" } });
    expect(within(previewPanel()).getByRole("heading").textContent).toBe("Hi there");

    fireEvent.click(screen.getByLabelText(/Powered by/));
    expect(previewPanel().textContent).not.toContain("Powered by");
  });

  it("shows a field error for a bad color, keeps the preview on the saved color, and blocks Save", () => {
    renderForm(true);
    fireEvent.change(screen.getByLabelText("Button color"), { target: { value: "#12" } });
    expect(screen.getByText("Use a hex color like #1a2b3c")).toBeTruthy();
    expect(previewButton().style.background).toBe("rgb(0, 0, 0)");
    expect(saveButton().disabled).toBe(true);
  });

  it("blocks Save for an empty label", () => {
    renderForm(true);
    fireEvent.change(screen.getByLabelText("Button label"), { target: { value: "  " } });
    expect(saveButton().disabled).toBe(true);
  });

  it("saves only the changed settings, then shows success", async () => {
    const saved = { ...DEFAULTS, buttonColor: "#2e86ab", label: "Ask us" };
    const save = renderForm(true);
    save.mockResolvedValue({ ok: true, data: { config: saved } });
    fireEvent.change(screen.getByLabelText("Button color"), { target: { value: "#2E86AB" } });
    fireEvent.change(screen.getByLabelText("Button label"), { target: { value: "Ask us " } });
    await act(async () => fireEvent.click(saveButton()));

    expect(save).toHaveBeenCalledWith(ID, { buttonColor: "#2e86ab", label: "Ask us" });
    expect(screen.getByRole("status").textContent).toBe(SAVED_MESSAGE);
    // The saved config is the new baseline: nothing left to save.
    expect(saveButton().disabled).toBe(true);
    expect((screen.getByLabelText("Button label") as HTMLInputElement).value).toBe("Ask us");
  });

  it("locks the form and shows the upgrade prompt when the server refuses with 402", async () => {
    const save = renderForm(true);
    save.mockResolvedValue({
      ok: false,
      code: "payment_required",
      message: "Upgrade to Pro to customize your widget.",
    });
    fireEvent.change(screen.getByLabelText("Button label"), { target: { value: "Ask us" } });
    await act(async () => fireEvent.click(saveButton()));

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Customizing needs Pro");
    expect(within(alert).getByRole("link", { name: "Upgrade to Pro" }).getAttribute("href")).toBe(
      "/dashboard/billing",
    );
    expect(
      (screen.getByLabelText("Button label") as HTMLInputElement).closest("fieldset")?.disabled,
    ).toBe(true);
    expect(saveButton().disabled).toBe(true);
  });

  it("shows the server's message for any other error and keeps the changes", async () => {
    const save = renderForm(true);
    save.mockResolvedValue({ ok: false, code: "internal", message: "Something went wrong." });
    fireEvent.change(screen.getByLabelText("Button label"), { target: { value: "Ask us" } });
    await act(async () => fireEvent.click(saveButton()));

    expect(screen.getByRole("alert").textContent).toBe("Something went wrong.");
    expect(screen.queryByText("Customizing needs Pro")).toBeNull();
    expect(saveButton().disabled).toBe(false);
    expect((screen.getByLabelText("Button label") as HTMLInputElement).value).toBe("Ask us");
  });
});

describe("validate and changedSettings", () => {
  it("parses each setting with the shared schema (lowercase color, trimmed text)", () => {
    const { config, errors } = validate({ ...DEFAULTS, buttonColor: "#ABCDEF", label: " Hi " });
    expect(errors).toEqual({});
    expect(config.buttonColor).toBe("#abcdef");
    expect(config.label).toBe("Hi");
  });

  it("reports the invalid settings and leaves them out of the config", () => {
    const { config, errors } = validate({ ...DEFAULTS, buttonColor: "red", headerText: "" });
    expect(Object.keys(errors).sort()).toEqual(["buttonColor", "headerText"]);
    expect(config.buttonColor).toBeUndefined();
  });

  it("returns only the settings that differ from the saved config", () => {
    expect(changedSettings({ ...DEFAULTS, showBadge: false }, DEFAULTS)).toEqual({
      showBadge: false,
    });
    expect(changedSettings({ ...DEFAULTS }, DEFAULTS)).toEqual({});
  });
});
