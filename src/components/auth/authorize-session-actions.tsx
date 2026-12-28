export function AuthorizeSessionActions({ email, signInHref }: { email: string; signInHref: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <p>Signed in as {email}</p>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <form method="post" action="/oauth/leave">
          <input type="hidden" name="next" value={signInHref} />
          <button type="submit" className="font-medium text-foreground underline-offset-4 hover:underline">
            Use a different account
          </button>
        </form>
        <span aria-hidden="true">·</span>
        <form method="post" action="/oauth/leave">
          <input type="hidden" name="next" value="/" />
          <button type="submit" className="font-medium text-foreground underline-offset-4 hover:underline">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
