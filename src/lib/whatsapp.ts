export const WHATSAPP_SUPPORT_URL = 'https://wa.me/233598812715';
export const WHATSAPP_GROUP_URL = 'https://chat.whatsapp.com/D9vvrDUU7hp4YBG6Z92TO9?s=sw&p=a&iam=2';

export function buildChatAdminUrl(message?: string): string {
  const trimmed = (message || '').trim();
  if (!trimmed) return WHATSAPP_SUPPORT_URL;
  return `${WHATSAPP_SUPPORT_URL}?text=${encodeURIComponent(trimmed)}`;
}
