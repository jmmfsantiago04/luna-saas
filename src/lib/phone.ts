/** Dígitos de um telefone brasileiro prontos para wa.me, ou null se inválido. */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return digits;
  return null;
}

export function whatsAppUrl(phone: string | null | undefined): string | null {
  const digits = toWhatsAppNumber(phone);
  return digits ? `https://wa.me/${digits}` : null;
}
