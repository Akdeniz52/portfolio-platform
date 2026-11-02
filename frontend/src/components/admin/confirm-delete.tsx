"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/lib/admin-content";
import type { Locale } from "@/lib/i18n";
export function ConfirmDelete({
  locale,
  name,
  pending,
  onConfirm,
}: {
  locale: Locale;
  name: string;
  pending: boolean;
  onConfirm: () => Promise<void>;
}) {
  const t = adminCopy[locale];
  const [open,setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={value=>{if(!pending)setOpen(value);}}>
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline" disabled={pending}>
          {t.remove}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="admin-dialog-overlay" />
        <Dialog.Content className="admin-dialog">
          <Dialog.Title>{t.confirm}</Dialog.Title>
          <Dialog.Description>
            {name} — {t.confirmBody}
          </Dialog.Description>
          <div className="admin-actions">
            <Dialog.Close asChild>
              <Button type="button" variant="outline" disabled={pending}>
                {t.cancel}
              </Button>
            </Dialog.Close>
            <Button type="button" disabled={pending} onClick={async () => {await onConfirm();setOpen(false);}}>
              {pending ? t.loading : t.remove}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
