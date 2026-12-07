"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  APP_NAME,
  MAX_WIDGET_HEADER_TEXT_LENGTH,
  MAX_WIDGET_LABEL_LENGTH,
  WIDGET_ANIMATIONS,
  WIDGET_POSITIONS,
  widgetConfigSchema,
  type UpdateWidgetConfigInput,
  type WidgetAnimation,
  type WidgetConfig,
  type WidgetPosition,
} from "@askwell/shared";
import { FormError } from "../knowledge/form-error";
import { TextField } from "../projects/text-field";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Panel } from "../ui/panel";
import { saveWidgetConfig as defaultSave } from "./api";
import { UpgradePrompt } from "./upgrade-prompt";
import { WidgetPreview } from "./widget-preview";

export const POSITION_LABELS: Record<WidgetPosition, string> = {
  "bottom-right": "Bottom right",
  "bottom-left": "Bottom left",
  "top-right": "Top right",
  "top-left": "Top left",
};

export const ANIMATION_LABELS: Record<WidgetAnimation, string> = {
  fade: "Fade",
  slide: "Slide",
  scale: "Scale",
};

export const SAVED_MESSAGE = "Saved. Your widget shows the new look within a minute.";

const KEYS = Object.keys(widgetConfigSchema.shape) as (keyof WidgetConfig)[];

type Errors = Partial<Record<keyof WidgetConfig, string>>;
type Status = { kind: "saved" } | { kind: "error"; message: string } | null;

/** Each setting checked with the shared schema: the parsed config, or the errors. */
export function validate(draft: WidgetConfig): { config: Partial<WidgetConfig>; errors: Errors } {
  const config: Partial<WidgetConfig> = {};
  const errors: Errors = {};
  for (const key of KEYS) {
    const result = widgetConfigSchema.shape[key].safeParse(draft[key]);
    if (result.success) (config as Record<string, unknown>)[key] = result.data;
    else errors[key] = result.error.issues[0]?.message ?? "Invalid value.";
  }
  return { config, errors };
}

/** The settings whose valid value differs from the saved one. */
export function changedSettings(
  config: Partial<WidgetConfig>,
  saved: WidgetConfig,
): UpdateWidgetConfigInput {
  const changes: Record<string, unknown> = {};
  for (const key of KEYS) {
    if (config[key] !== undefined && config[key] !== saved[key]) changes[key] = config[key];
  }
  return changes as UpdateWidgetConfigInput;
}

export type CustomizeFormProps = {
  projectId: string;
  /** The look the widget shows now (the plan already applied). */
  initialConfig: WidgetConfig;
  /** From the owner's plan, read on the server. The server still decides each save. */
  canCustomize: boolean;
  /** Injectable for tests; defaults to PATCH /api/projects/:id/config. */
  save?: typeof defaultSave;
};

/** Customize: the widget's look, with a live preview. Locked on Free. */
export function CustomizeForm({
  projectId,
  initialConfig,
  canCustomize,
  save = defaultSave,
}: CustomizeFormProps) {
  const [saved, setSaved] = useState<WidgetConfig>(initialConfig);
  const [draft, setDraft] = useState<WidgetConfig>(initialConfig);
  const [refused, setRefused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const locked = !canCustomize || refused;
  const { config, errors } = validate(draft);
  const changes = changedSettings(config, saved);
  const dirty = Object.keys(changes).length > 0;
  const valid = Object.keys(errors).length === 0;
  // The preview shows the saved value for any setting that isn't valid yet.
  const preview: WidgetConfig = { ...saved, ...config };

  function set<K extends keyof WidgetConfig>(key: K, value: WidgetConfig[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
    setStatus(null);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (locked || saving || !dirty || !valid) return;
    setSaving(true);
    setStatus(null);
    const result = await save(projectId, changes);
    setSaving(false);
    if (result.ok) {
      setSaved(result.data.config);
      setDraft(result.data.config);
      setStatus({ kind: "saved" });
    } else if (result.code === "payment_required") {
      setRefused(true);
    } else {
      setStatus({ kind: "error", message: result.message });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {locked ? <UpgradePrompt refused={refused} /> : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel as="form" onSubmit={onSubmit} noValidate className="flex flex-col gap-6 p-5 sm:p-6">
          <div>
            <h2 className="text-base font-semibold">Widget look</h2>
            <p className="text-sm text-muted">
              {locked
                ? "Free widgets use the default look shown here."
                : "Changes show in the preview as you type. Save to update your widget."}
            </p>
          </div>

          <fieldset disabled={locked} className="flex flex-col gap-6 disabled:opacity-60">
            <FormSection title="Button">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="customize-color" className="text-sm font-medium">
                  Button color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Pick a button color"
                    value={config.buttonColor ?? saved.buttonColor}
                    onChange={(e) => set("buttonColor", e.target.value)}
                    className="h-10 w-12 flex-none cursor-pointer rounded-control border border-border bg-glass p-1 transition-colors hover:border-border-strong disabled:cursor-not-allowed"
                  />
                  <input
                    id="customize-color"
                    value={draft.buttonColor}
                    onChange={(e) => set("buttonColor", e.target.value.trim())}
                    maxLength={7}
                    spellCheck={false}
                    aria-invalid={errors.buttonColor ? true : undefined}
                    aria-describedby={errors.buttonColor ? "customize-color-error" : undefined}
                    className="h-10 w-full rounded-control border border-border bg-glass px-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-ring"
                  />
                </div>
                <FieldError id="customize-color-error" message={errors.buttonColor} />
              </div>

              <ChoiceGroup
                legend="Position"
                name="position"
                options={WIDGET_POSITIONS}
                labels={POSITION_LABELS}
                value={draft.position}
                onChange={(value) => set("position", value)}
              />

              <div className="flex flex-col gap-1.5">
                <TextField
                  id="customize-label"
                  label="Button label"
                  value={draft.label}
                  maxLength={MAX_WIDGET_LABEL_LENGTH}
                  onChange={(e) => set("label", e.target.value)}
                  aria-invalid={errors.label ? true : undefined}
                  aria-describedby={errors.label ? "customize-label-error" : undefined}
                />
                <FieldError id="customize-label-error" message={errors.label} />
              </div>
            </FormSection>

            <FormSection title="Chat panel">
              <ChoiceGroup
                legend="Open animation"
                name="animation"
                options={WIDGET_ANIMATIONS}
                labels={ANIMATION_LABELS}
                value={draft.animation}
                onChange={(value) => set("animation", value)}
              />

              <div className="flex flex-col gap-1.5">
                <TextField
                  id="customize-header"
                  label="Header text"
                  value={draft.headerText}
                  maxLength={MAX_WIDGET_HEADER_TEXT_LENGTH}
                  onChange={(e) => set("headerText", e.target.value)}
                  aria-invalid={errors.headerText ? true : undefined}
                  aria-describedby={errors.headerText ? "customize-header-error" : undefined}
                />
                <FieldError id="customize-header-error" message={errors.headerText} />
              </div>
            </FormSection>

            <FormSection title="Branding">
              {/* A checkbox styled as a switch: same semantics, keyboard and label. */}
              <label className="flex cursor-pointer items-center justify-between gap-4 text-sm font-medium">
                <span>Show the &ldquo;Powered by {APP_NAME}&rdquo; badge</span>
                <input
                  type="checkbox"
                  checked={draft.showBadge}
                  onChange={(e) => set("showBadge", e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative h-6 w-10 shrink-0 rounded-pill border transition-colors",
                    "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
                    "after:absolute after:top-0.5 after:left-0.5 after:size-4.5 after:rounded-pill after:shadow-glass after:motion-safe:transition-transform",
                    draft.showBadge
                      ? "border-transparent bg-primary after:translate-x-4 after:bg-primary-foreground"
                      : "border-border-strong bg-surface after:bg-foreground/70",
                  )}
                />
              </label>
            </FormSection>
          </fieldset>

          <FormError message={status?.kind === "error" ? status.message : null} />
          {status?.kind === "saved" ? (
            <p role="status" className="text-sm text-muted">
              {SAVED_MESSAGE}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-xs text-muted">
              {locked ? "Pro only" : dirty ? "You have unsaved changes." : "All changes saved."}
            </p>
            <Button type="submit" disabled={locked || saving || !dirty || !valid}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </Panel>

        <div className="lg:sticky lg:top-6">
          <WidgetPreview config={preview} />
        </div>
      </div>
    </div>
  );
}

/** A titled group of fields inside the form (a div, so the outer fieldset still disables them). */
function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </div>
  );
}

function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} className="text-xs text-foreground">
      {message}
    </p>
  );
}

function ChoiceGroup<T extends string>({
  legend,
  name,
  options,
  labels,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div
        className={cn(
          "grid gap-2",
          // Four corners as a 2×2 grid, like the corners themselves; three choices in a row.
          options.length === 3 ? "grid-cols-3" : "grid-cols-2",
        )}
      >
        {options.map((option) => (
          <label
            key={option}
            className={cn(
              "flex h-10 cursor-pointer items-center justify-center rounded-control border px-3 text-sm",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
              option === value
                ? "border-border-strong bg-primary text-primary-foreground"
                : "border-border bg-glass hover:bg-surface-hover",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {labels[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
