"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ContractPdfButton({ slug, contractId }: { slug: string; contractId: string }) {
  return (
    <Button
      size="sm"
      variant="outline"
      nativeButton={false}
      render={<a href={`/app/${slug}/contracts/${contractId}/pdf`} download />}
    >
      <Download data-icon="inline-start" />
      Baixar PDF
    </Button>
  );
}
