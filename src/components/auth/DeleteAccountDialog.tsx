import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

export const CONFIRM_WORD = "DELETE";

function failureStatus(error: unknown): number {
  if (typeof error !== "object" || error === null || !("context" in error)) return 0;
  return error.context instanceof Response ? error.context.status : 0;
}

function isSuccess(value: unknown): boolean {
  return typeof value === "object" && value !== null && (value as { success?: unknown }).success === true;
}

// Settings > Danger Zone. The edge function takes the user from the access token,
// so nothing about the user is sent in the request.
const DeleteAccountDialog = () => {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const inFlight = useRef(false);
  const navigate = useNavigate();
  const { toast } = useToast();
  const confirmed = confirmText === CONFIRM_WORD;
  const signOutOnUnmount = useRef(false);

  // react-router applies navigate("/") as a React transition, but SIGNED_OUT updates the
  // session at normal priority. Signing out while /settings is still rendered lets
  // ProtectedRoute redirect to /login over the "/" navigation. So sign-out runs here, once
  // "/" has rendered and this page has unmounted. The user no longer exists, so only this
  // browser's session is cleared; local sign-out removes it before sending anything.
  useEffect(
    () => () => {
      if (!signOutOnUnmount.current) return;
      void supabase.auth.signOut({ scope: "local" }).catch(() => {});
    },
    [],
  );

  const handleOpenChange = (next: boolean) => {
    // The dialog stays open while the request runs (Escape and Cancel included).
    if (deleting) return;
    setOpen(next);
    if (!next) setConfirmText("");
  };

  const showFailure = () =>
    toast({ title: "Couldn't delete your account", description: "Please try again.", variant: "destructive" });

  const showSessionExpired = () =>
    toast({
      title: "Session expired",
      description: "Sign in again to delete your account.",
      variant: "destructive",
    });

  const deleteAccount = async (): Promise<boolean> => {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      showSessionExpired();
      return false;
    }

    const { data, error } = await supabase.functions.invoke("delete-account", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (error) {
      if (failureStatus(error) === 401) showSessionExpired();
      else showFailure();
      return false;
    }
    if (!isSuccess(data)) {
      showFailure();
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!confirmed || inFlight.current) return;
    inFlight.current = true;
    setDeleting(true);

    let deleted = false;
    try {
      deleted = await deleteAccount();
    } catch {
      showFailure();
    } finally {
      inFlight.current = false;
    }
    if (!deleted) {
      setDeleting(false);
      return;
    }

    // Sign-out waits for the unmount (see the effect above), so "/" is on screen first.
    signOutOnUnmount.current = true;
    navigate("/", { replace: true });
    toast({ title: "Account deleted", description: "Your account and its data have been deleted." });
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          className="flex-shrink-0 border border-destructive/40 text-destructive rounded-lg px-4 py-2 text-sm hover:bg-destructive/10 transition-colors"
        >
          Delete account
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-xl border-border bg-card">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes your AdOptimize account, your profile and your AI usage
              counts. It can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="flex flex-col gap-2">
            <label htmlFor="delete-account-confirm" className="text-sm text-foreground">
              Type <strong>{CONFIRM_WORD}</strong> to confirm
            </label>
            <Input
              id="delete-account-confirm"
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              disabled={deleting}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </div>

          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel type="button" disabled={deleting}>
              Cancel
            </AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={!confirmed || deleting}>
              {deleting ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  Deleting…
                </>
              ) : (
                "Delete account"
              )}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default DeleteAccountDialog;
