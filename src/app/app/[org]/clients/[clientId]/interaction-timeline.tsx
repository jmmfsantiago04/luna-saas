import { Badge } from "@/components/ui/badge";
import type { InteractionType } from "@/lib/clients/interaction-validation";
import type { InteractionListItem } from "@/lib/clients/interactions";
import { formatBahiaDateTime } from "@/lib/dates";

export const INTERACTION_TYPE_LABEL: Record<InteractionType, string> = {
  note: "Nota",
  call: "Ligação",
  meeting: "Reunião",
  whatsapp: "WhatsApp",
};

export function InteractionTimeline({ items }: { items: InteractionListItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhuma interação registrada.</p>;
  }

  return (
    <ol className="space-y-4">
      {items.map((item) => (
        <li key={item.id} className="space-y-1 border-b pb-4 last:border-b-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{INTERACTION_TYPE_LABEL[item.type]}</Badge>
            <span className="text-xs text-muted-foreground">{formatBahiaDateTime(item.occurredAt)}</span>
          </div>
          <p className="whitespace-pre-wrap break-words text-sm">{item.content}</p>
          <p className="text-xs text-muted-foreground">{item.authorName ?? "Usuário removido"}</p>
        </li>
      ))}
    </ol>
  );
}
