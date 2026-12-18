import { SignOutButton } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Account suspended" };

export default function SuspendedPage() {
  return (
    <div className="max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-semibold">Your account is suspended</h1>
      <p className="text-muted-foreground">Please contact support if you think this is a mistake.</p>
      <SignOutButton>
        <Button variant="outline">Sign out</Button>
      </SignOutButton>
    </div>
  );
}
