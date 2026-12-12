"use client";

import { ChevronDown, FolderOpen, RotateCcw, Save, User } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useBracket } from "@/contexts/BracketContext";
import { clearStoredUser } from "@/lib/storage";
import { LoadBracketDialog } from "./dialogs/LoadBracketDialog";
import { SaveBracketDialog } from "./dialogs/SaveBracketDialog";
import { ShareMenu } from "./ShareMenu";

interface BracketControlsProps {
  onResetName?: () => void;
}

export function BracketControls({ onResetName }: BracketControlsProps) {
  const { resetBracket, setUserName } = useBracket();
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);

  const handleResetBracket = () => {
    if (confirm("Are you sure you want to reset your bracket? This cannot be undone.")) {
      resetBracket();
      toast.success("Bracket reset!");
    }
  };

  const handleResetName = () => {
    if (confirm("This will clear your name and reset your bracket. Continue?")) {
      clearStoredUser();
      setUserName("");
      resetBracket();
      onResetName?.();
      toast.success("Name and bracket reset!");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="min-h-11 touch-manipulation px-2 text-zinc-300">
            Reset <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            data-testid="reset-btn"
            onClick={handleResetBracket}
            className="min-h-11"
          >
            <RotateCcw aria-hidden="true" /> Reset Bracket
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleResetName} className="min-h-11">
            <User aria-hidden="true" /> Change Name
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <div data-testid="desktop-controls" className="hidden items-center gap-2 lg:flex">
        <Button
          data-testid="load-bracket-btn"
          variant="outline"
          onClick={() => setLoadDialogOpen(true)}
        >
          <FolderOpen aria-hidden="true" /> Load
        </Button>
        <ShareMenu />
        <Button data-testid="save-bracket-btn" onClick={() => setSaveDialogOpen(true)}>
          <Save aria-hidden="true" /> Save Bracket
        </Button>
      </div>

      <LoadBracketDialog open={loadDialogOpen} onOpenChange={setLoadDialogOpen} />

      <SaveBracketDialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen} />
    </>
  );
}
