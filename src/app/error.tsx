"use client";

import { AuthScreen } from "@/components/auth/auth-screen";
import { RouteError } from "@/components/feedback/route-error";
import { Card, CardContent } from "@/components/ui/card";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <AuthScreen>
      <Card className="shadow-card">
        <CardContent className="py-2">
          <RouteError error={error} retry={retry} />
        </CardContent>
      </Card>
    </AuthScreen>
  );
}
