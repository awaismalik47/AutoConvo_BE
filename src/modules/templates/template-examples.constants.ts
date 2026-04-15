import { TemplateCategory } from './schemas/template.schema';

/** Pre-built payloads for Meta message template creation — use with POST /templates. */
export type TemplateExample = {
  id: string;
  label: string;
  category: TemplateCategory;
  suggestedName: string;
  language: string;
  components: Record<string, unknown>[];
};

export const TEMPLATE_EXAMPLES: TemplateExample[] = [
  {
    id: 'order_confirmation',
    label: 'Order confirmation',
    suggestedName: 'order_confirmation',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Order Confirmed!',
      },
      {
        type: 'BODY',
        text: 'Hello {{1}}, your order #{{2}} worth Rs.{{3}} has been confirmed. Expected delivery: {{4}}.',
        example: {
          body_text: [['Ahmed', 'ORD-123', '2500', '2 days']],
        },
      },
      {
        type: 'FOOTER',
        text: 'Thank you for shopping with us',
      },
    ],
  },
  {
    id: 'welcome_message',
    label: 'Welcome message',
    suggestedName: 'welcome_message',
    category: TemplateCategory.MARKETING,
    language: 'en_US',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Welcome to {{1}}!',
        example: {
          header_text: ['AutoConvo'],
        },
      },
      {
        type: 'BODY',
        text: 'Hi {{1}}! Welcome aboard. Reply with any questions.',
        example: {
          body_text: [['Ahmed']],
        },
      },
      {
        type: 'FOOTER',
        text: 'Reply STOP to unsubscribe',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Get started' },
          { type: 'QUICK_REPLY', text: 'Learn more' },
        ],
      },
    ],
  },
  {
    id: 'payment_reminder',
    label: 'Payment reminder',
    suggestedName: 'payment_reminder',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Payment reminder',
      },
      {
        type: 'BODY',
        text: 'Dear {{1}}, your payment of Rs.{{2}} is due on {{3}}.',
        example: {
          body_text: [['Ahmed', '5000', '30 April 2026']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Pay now' },
          { type: 'QUICK_REPLY', text: 'Remind later' },
        ],
      },
    ],
  },
  {
    id: 'appointment_reminder',
    label: 'Appointment reminder',
    suggestedName: 'appointment_reminder',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Appointment reminder',
      },
      {
        type: 'BODY',
        text: 'Hello {{1}}, reminder for your appointment on {{2}} at {{3}}. Please arrive 10 minutes early.',
        example: {
          body_text: [['Ahmed', '15 April 2026', '3:00 PM']],
        },
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Confirm' },
          { type: 'QUICK_REPLY', text: 'Reschedule' },
        ],
      },
    ],
  },
  {
    id: 'otp_verification',
    label: 'OTP verification',
    suggestedName: 'otp_verification',
    category: TemplateCategory.AUTHENTICATION,
    language: 'en_US',
    components: [
      {
        type: 'BODY',
        text: '{{1}} is your verification code. Do not share this code.',
        example: {
          body_text: [['123456']],
        },
      },
      {
        type: 'FOOTER',
        text: 'This code expires in 10 minutes',
      },
    ],
  },
];
