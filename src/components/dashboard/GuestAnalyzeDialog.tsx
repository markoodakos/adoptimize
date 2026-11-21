import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { signInPath } from "@/lib/returnTo";

export const GUEST_ANALYZE_RETURN_HERE =
  "It uses a real AI model and is limited per account. You'll return to this page.";
export const GUEST_ANALYZE_GO_TO_OVERVIEW =
  "It uses a real AI model and is limited per account. You'll land on the Overview, where you can run it.";

interface GuestAnalyzeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Page to return to after sign-in.
  next: string;
  description: string;
}

// Shown instead of running AI analysis when nobody is signed in.
const GuestAnalyzeDialog = ({ open, onOpenChange, next, description }: GuestAnalyzeDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Sign in to run AI analysis</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogFooter className="gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button variant="ghost">Keep exploring</Button>
        </DialogClose>
        <Button variant="outline" asChild>
          <Link to={signInPath(next, "/signup")}>Create account</Link>
        </Button>
        <Button asChild>
          <Link to={signInPath(next)}>Sign in</Link>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

export default GuestAnalyzeDialog;
