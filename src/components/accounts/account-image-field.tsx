"use client";

import { FormField } from "@/components/layout/form-field";
import { Input } from "@/components/ui/input";
import type { ImagePicker, ImageSource } from "@/hooks/use-image-picker";
import { ACCOUNT_IMAGE_ACCEPT } from "@/lib/account-image";

const SOURCES: { value: ImageSource; label: string }[] = [
  { value: "url", label: "From a URL" },
  { value: "upload", label: "Upload a file" },
];

export function AccountImageField({
  idPrefix,
  picker,
  disabled = false,
  previewSrc,
}: {
  idPrefix: string;
  picker: ImagePicker;
  disabled?: boolean;
  previewSrc: string | null;
}) {
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="text-sm font-medium">App image</legend>
      <p className="text-sm text-muted-foreground">Optional. People see this image when they sign in.</p>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {SOURCES.map((source) => (
          <label key={source.value} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
            <input
              type="radio"
              name={`${idPrefix}-image-source`}
              className="size-4 accent-primary"
              checked={picker.source === source.value}
              onChange={() => picker.chooseSource(source.value)}
            />
            {source.label}
          </label>
        ))}
      </div>
      {picker.source === "url" ? (
        <FormField key="url" id={`${idPrefix}-image-url`} label="Image URL" error={picker.error}>
          {(control) => (
            <Input
              {...control}
              type="url"
              inputMode="url"
              placeholder="https://example.org/logo.png"
              value={picker.url}
              onChange={(event) => picker.setUrl(event.target.value)}
            />
          )}
        </FormField>
      ) : (
        <FormField
          key="upload"
          id={`${idPrefix}-image-file`}
          label="Image file"
          hint="PNG, JPEG, WebP, or GIF under 2 MB."
          error={picker.error}
        >
          {(control) => (
            <Input
              {...control}
              type="file"
              accept={ACCOUNT_IMAGE_ACCEPT}
              onChange={(event) => {
                if (!picker.pickFile(event.target.files?.[0] ?? null)) {
                  event.target.value = "";
                }
              }}
            />
          )}
        </FormField>
      )}
      {previewSrc ? (
        // eslint-disable-next-line @next/next/no-img-element -- previews are blob: or arbitrary https URLs
        <img src={previewSrc} alt="" className="size-12 rounded-md border object-cover" />
      ) : null}
    </fieldset>
  );
}
