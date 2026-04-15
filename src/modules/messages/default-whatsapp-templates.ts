/**
 * Suggested template *names* for your product UI. Each WABA must still create
 * templates with these exact names (or your chosen aliases) in Meta Business
 * Suite and get them approved — this file does not register templates with Meta.
 */
export type DefaultWhatsappTemplate = {
  /** Stable key for your UI / analytics */
  id: string;
  /** Must match an approved template name in WhatsApp Manager for this business */
  templateName: string;
  /** Default language code to offer in the picker */
  languageCode: string;
  description: string;
};

export const DEFAULT_WHATSAPP_TEMPLATES: DefaultWhatsappTemplate[] = [
  {
    id: 'order_confirmation',
    templateName: 'order_confirmation',
    languageCode: 'en',
    description: 'Order placed / confirmed — use body variables for order id, total, etc.',
  },
  {
    id: 'product_restock',
    templateName: 'product_restock',
    languageCode: 'en',
    description: 'Notify subscriber when a product is back in stock.',
  },
  {
    id: 'shipping_update',
    templateName: 'shipping_update',
    languageCode: 'en',
    description: 'Carrier / tracking update for an order.',
  },
  {
    id: 'appointment_reminder',
    templateName: 'appointment_reminder',
    languageCode: 'en',
    description: 'Reminder before a scheduled appointment.',
  },
];
