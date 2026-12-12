"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBracket } from "@/contexts/BracketContext";
import { setStoredUser } from "@/lib/storage";

interface WelcomeDialogProps {
  open: boolean;
  onComplete: () => void;
  onSkip?: () => void;
}

export function WelcomeDialog({ open, onComplete, onSkip }: WelcomeDialogProps) {
  const [name, setName] = useState("");
  const { setUserName } = useBracket();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      setStoredUser(name.trim());
      setUserName(name.trim());
      onComplete();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!open) onSkip?.();
      }}
    >
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          if (window.matchMedia("(pointer: coarse)").matches) {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }
        }}
        className="max-h-[90dvh] overflow-y-auto border-zinc-700 bg-zinc-900 text-white sm:max-w-md"
      >
        <DialogHeader className="text-left">
          <DialogTitle className="text-2xl tracking-tight">Your playoff bracket</DialogTitle>
          <DialogDescription className="text-zinc-300">
            Pick each matchup through the Super Bowl. Your name appears on the bracket you share.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 md:space-y-6">
          <div className="space-y-2 md:space-y-3">
            <Label htmlFor="name" className="text-gray-300 md:text-base">
              Your name
            </Label>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex…"
              className="h-11 border-zinc-600 text-base text-white placeholder:text-zinc-400 md:text-base"
            />
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button
              type="submit"
              disabled={!name.trim()}
              className="h-11 w-full touch-manipulation"
            >
              Start building
            </Button>
            {onSkip && (
              <Button
                type="button"
                variant="ghost"
                onClick={onSkip}
                className="h-11 w-full touch-manipulation text-zinc-300 hover:text-white"
              >
                Just viewing
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
