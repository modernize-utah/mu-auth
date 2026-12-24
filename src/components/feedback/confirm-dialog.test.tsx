/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";

function renderDialog(onConfirm = jest.fn()) {
  render(
    <ConfirmDialog
      title="Sign out of this session?"
      description="The app will ask this person to sign in again."
      confirmLabel="Sign out"
      destructive
      onConfirm={onConfirm}
      trigger={<Button>Revoke</Button>}
    />,
  );
  return onConfirm;
}

describe("ConfirmDialog", () => {
  it("asks before running the action", async () => {
    const onConfirm = renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Revoke" }));
    const dialog = screen.getByRole("alertdialog", { name: "Sign out of this session?" });
    expect(dialog).toHaveTextContent("The app will ask this person to sign in again.");
    expect(onConfirm).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("does nothing when cancelled", async () => {
    const onConfirm = renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Revoke" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("can be opened by its parent", () => {
    render(<ConfirmDialog open title="Close without saving?" description="x" confirmLabel="Close anyway" onConfirm={jest.fn()} />);
    expect(screen.getByRole("alertdialog", { name: "Close without saving?" })).toBeInTheDocument();
  });
});
