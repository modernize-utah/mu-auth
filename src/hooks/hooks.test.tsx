/**
 * @jest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import { KEEP_PENDING, useAsyncAction } from "@/hooks/use-async-action";
import { useImagePicker } from "@/hooks/use-image-picker";
import { ACCOUNT_IMAGE_ERROR, ACCOUNT_IMAGE_URL_ERROR } from "@/lib/account-image";

describe("useAsyncAction", () => {
  it("clears pending after the task and shows a thrown message", async () => {
    const { result } = renderHook(() => useAsyncAction("Something went wrong"));
    await act(() => result.current.run(async () => undefined));
    expect(result.current.pending).toBe(false);
    await act(() =>
      result.current.run(async () => {
        throw new Error("Code expired");
      }),
    );
    expect(result.current.error).toBe("Code expired");
    expect(result.current.pending).toBe(false);
  });

  it("uses the fallback for errors without a message", async () => {
    const { result } = renderHook(() => useAsyncAction("Something went wrong"));
    await act(() =>
      result.current.run(async () => {
        throw "nope";
      }),
    );
    expect(result.current.error).toBe("Something went wrong");
  });

  it("stays pending when the task asks it to", async () => {
    const { result } = renderHook(() => useAsyncAction("x"));
    await act(() => result.current.run(async () => KEEP_PENDING));
    expect(result.current.pending).toBe(true);
  });

  it("clears the last error and message when a new run starts", async () => {
    const { result } = renderHook(() => useAsyncAction("x", "Initial problem"));
    expect(result.current.error).toBe("Initial problem");
    act(() => result.current.setMessage("Saved"));
    await act(() => result.current.run(async () => undefined));
    expect(result.current.error).toBeNull();
    expect(result.current.message).toBeNull();
  });
});

describe("useImagePicker", () => {
  beforeAll(() => {
    URL.createObjectURL = jest.fn(() => "blob:preview");
    URL.revokeObjectURL = jest.fn();
  });

  it("rejects a non-https URL on validate", () => {
    const { result } = renderHook(() => useImagePicker());
    act(() => result.current.setUrl("http://example.org/logo.png"));
    let valid = true;
    act(() => {
      valid = result.current.validate();
    });
    expect(valid).toBe(false);
    expect(result.current.error).toBe(ACCOUNT_IMAGE_URL_ERROR);
  });

  it("accepts an empty URL", () => {
    const { result } = renderHook(() => useImagePicker());
    act(() => {
      expect(result.current.validate()).toBe(true);
    });
  });

  it("previews an accepted upload and drops it when switching back to a URL", () => {
    const { result } = renderHook(() => useImagePicker({ source: "upload" }));
    act(() => {
      expect(result.current.pickFile(new File(["x"], "logo.png", { type: "image/png" }))).toBe(true);
    });
    expect(result.current.previewUrl).toBe("blob:preview");
    act(() => result.current.chooseSource("url"));
    expect(result.current.file).toBeNull();
    expect(result.current.previewUrl).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });

  it("refuses an unsupported file type", () => {
    const { result } = renderHook(() => useImagePicker({ source: "upload" }));
    act(() => {
      expect(result.current.pickFile(new File(["x"], "logo.svg", { type: "image/svg+xml" }))).toBe(false);
    });
    expect(result.current.file).toBeNull();
    expect(result.current.error).toBe(ACCOUNT_IMAGE_ERROR);
  });
});
