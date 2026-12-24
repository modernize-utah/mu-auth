"use client";

import { useEffect, useRef, useState } from "react";
import { ACCOUNT_IMAGE_URL_ERROR, isHttpsImageUrl, validateAccountImageFile } from "@/lib/account-image";

export type ImageSource = "url" | "upload";

export type ImagePicker = ReturnType<typeof useImagePicker>;

export function useImagePicker(initial: { url?: string; source?: ImageSource } = {}) {
  const [source, setSource] = useState<ImageSource>(initial.source ?? "url");
  const [url, setUrlState] = useState(initial.url ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
      }
    };
  }, []);

  function replacePreview(next: File | null) {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
    }
    previewRef.current = next ? URL.createObjectURL(next) : null;
    setPreviewUrl(previewRef.current);
  }

  function chooseSource(next: ImageSource) {
    setSource(next);
    setError(null);
    if (next === "url") {
      setFile(null);
      replacePreview(null);
    }
  }

  function setUrl(next: string) {
    setUrlState(next);
    setError(null);
  }

  /** Returns false and clears the input when the file is rejected. */
  function pickFile(next: File | null): boolean {
    const problem = next ? validateAccountImageFile(next) : null;
    setError(problem);
    const accepted = problem ? null : next;
    setFile(accepted);
    replacePreview(accepted);
    return !problem;
  }

  function validate(): boolean {
    const problem =
      source === "url" && url.trim() && !isHttpsImageUrl(url)
        ? ACCOUNT_IMAGE_URL_ERROR
        : source === "upload" && file
          ? validateAccountImageFile(file)
          : null;
    setError(problem);
    return !problem;
  }

  function reset() {
    setUrlState("");
    setFile(null);
    setError(null);
    replacePreview(null);
  }

  return { source, url, file, error, previewUrl, chooseSource, setUrl, pickFile, validate, reset };
}
