import { useState } from 'react';
import { Loader2, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { reauthenticateAdminWithGoogle } from '../../services/adminService';

interface ReauthModalProps {
  open: boolean;
  actionTitle: string;
  actionDescription: string;
  onVerified: () => Promise<void> | void;
  onClose: () => void;
}

export function ReauthModal({
  open,
  actionTitle,
  actionDescription,
  onVerified,
  onClose,
}: ReauthModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await reauthenticateAdminWithGoogle();
      await onVerified();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google re-authentication was cancelled or failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reauth-dialog-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-[24px] border border-[#8B5CF6]/45 bg-[#12121B] p-6 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#5B21B6]/35 text-[#A78BFA]">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 id="reauth-dialog-title" className="font-display text-lg font-bold text-white">
              {actionTitle}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-white/75">{actionDescription}</p>
        <p className="mt-2 text-xs text-[#A78BFA]">
          Fresh Google sign-in verification is required before completing this sensitive action.
        </p>

        {error && (
          <div className="mt-3 rounded-xl border border-red-400/35 bg-red-950/35 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-white/80 hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#9F7AEA] to-[#5B21B6] px-5 text-xs font-semibold text-white disabled:opacity-60"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Verify with Google & continue</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
