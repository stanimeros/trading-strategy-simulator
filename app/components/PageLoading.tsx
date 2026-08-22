import { Loader2 } from "lucide-react";

// Full-page placeholder for the gate checks each step runs before it can render
// (has data been downloaded? has optimization run?) — replaces a blank screen, which
// otherwise reads as the app being frozen or broken for the ~100-300ms round trip.
export default function PageLoading({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {message}
      </div>
    </div>
  );
}
