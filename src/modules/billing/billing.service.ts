import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import Stripe from 'stripe';
import { User, UserDocument, UserPlan } from '../users/schemas/user.schema';

type StripeClient = InstanceType<typeof Stripe>;

const PLAN_PRICE_IDS: Record<string, string> = {
  growth: 'price_growth_placeholder',
  business: 'price_business_placeholder',
  enterprise: 'price_enterprise_placeholder',
};

const PLAN_MESSAGE_LIMITS: Record<string, number> = {
  free: 1000,
  growth: 10000,
  business: 50000,
  enterprise: 999999,
};

const PLAN_VALUES = new Set<string>(Object.values(UserPlan));

function toUserPlan(plan: string): UserPlan | null {
  return PLAN_VALUES.has(plan) ? (plan as UserPlan) : null;
}

@Injectable()
export class BillingService {
  private stripe: StripeClient | undefined;

  constructor(
    private configService: ConfigService,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
  ) {}

  private getStripe(): StripeClient {
    if (!this.stripe) {
      const key = this.configService.get<string>('stripe.secretKey');
      if (!key) {
        throw new BadRequestException('Stripe is not configured');
      }
      this.stripe = new Stripe(key);
    }
    return this.stripe;
  }

  async createCheckoutSession(userId: string, plan: string, userEmail: string) {
    if (!PLAN_PRICE_IDS[plan]) {
      throw new BadRequestException('Invalid plan selected');
    }

    const baseUrl =
      this.configService.get<string>('frontendUrl') ?? 'http://localhost:4200';

    const session = await this.getStripe().checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: PLAN_PRICE_IDS[plan], quantity: 1 }],
      customer_email: userEmail,
      metadata: { userId, plan },
      success_url: `${baseUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/billing/cancel`,
    });

    return { url: session.url };
  }

  async createPortalSession(userId: string) {
    const user = await this.userModel.findById(userId);
    if (!user?.stripeCustomerId) {
      throw new BadRequestException('No billing account found');
    }

    const baseUrl =
      this.configService.get<string>('frontendUrl') ?? 'http://localhost:4200';

    const session = await this.getStripe().billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${baseUrl}/billing`,
    });

    return { url: session.url };
  }

  async handleWebhook(rawBody: Buffer, signature: string | undefined) {
    if (!signature) {
      throw new BadRequestException('Missing stripe-signature header');
    }

    const webhookSecret = this.configService.get<string>(
      'stripe.webhookSecret',
    );
    if (!webhookSecret) {
      throw new BadRequestException('Stripe webhook secret is not configured');
    }
    let event: ReturnType<StripeClient['webhooks']['constructEvent']>;

    try {
      event = this.getStripe().webhooks.constructEvent(
        rawBody,
        signature,
        webhookSecret,
      );
    } catch {
      throw new BadRequestException('Invalid webhook signature');
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as {
          metadata?: Record<string, string> | null;
          customer?: string | { id?: string } | null;
          subscription?: string | { id?: string } | null;
        };
        const userId = session.metadata?.userId;
        const planRaw = session.metadata?.plan;
        if (!userId || !planRaw) break;

        const plan = toUserPlan(planRaw);
        if (!plan) break;

        const customerId =
          typeof session.customer === 'string'
            ? session.customer
            : session.customer?.id;
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id;

        await this.userModel.findByIdAndUpdate(userId, {
          plan,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          messagesLimit: PLAN_MESSAGE_LIMITS[planRaw] ?? 1000,
        });
        break;
      }
      case 'customer.subscription.deleted': {
        const sub = event.data.object as { id: string };
        await this.userModel.findOneAndUpdate(
          { stripeSubscriptionId: sub.id },
          {
            plan: UserPlan.FREE,
            stripeSubscriptionId: null,
            messagesLimit: PLAN_MESSAGE_LIMITS.free,
          },
        );
        break;
      }
      default:
        break;
    }

    return { received: true };
  }

  async getPlans() {
    return [
      {
        id: 'free',
        name: 'Starter',
        price: 0,
        messagesLimit: 1000,
        features: [
          '1 WhatsApp number',
          '1,000 messages/month',
          'Basic analytics',
        ],
      },
      {
        id: 'growth',
        name: 'Growth',
        price: 29,
        messagesLimit: 10000,
        features: [
          '1 WhatsApp number',
          '10,000 messages/month',
          'Broadcasts',
          'Chatbot flows',
          'Integrations',
        ],
      },
      {
        id: 'business',
        name: 'Business',
        price: 79,
        messagesLimit: 50000,
        features: [
          '3 WhatsApp numbers',
          '50,000 messages/month',
          'Flow builder',
          'Team inbox',
          'AI chatbot',
          'Priority support',
        ],
      },
      {
        id: 'enterprise',
        name: 'Enterprise',
        price: null,
        messagesLimit: 999999,
        features: [
          'Unlimited numbers',
          'Unlimited messages',
          'Custom integrations',
          'Dedicated support',
        ],
      },
    ];
  }
}
