import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { whatsAppUrl } from "@/lib/phone";

export function WhatsAppButton({ phone, name }: { phone: string | null | undefined; name: string }) {
  const href = whatsAppUrl(phone);
  if (!href) return null;
  return (
    <Button
      variant="outline"
      size="xs"
      nativeButton={false}
      render={<a href={href} target="_blank" rel="noopener noreferrer" />}
      aria-label={`Chamar ${name} no WhatsApp`}
    >
      <MessageCircle data-icon="inline-start" />
      WhatsApp
    </Button>
  );
}
