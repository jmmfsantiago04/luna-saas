"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function QuotePdfButton({ slug, quoteId }: { slug: string; quoteId: string }) {
  return (
    <Button
      size="sm"
      variant="outline"
      nativeButton={false}
      render={<a href={`/app/${slug}/quotes/${quoteId}/pdf`} download />}
    >
      <Download data-icon="inline-start" />
      Baixar PDF
    </Button>
  );
}
