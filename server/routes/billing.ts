import { Router } from 'express';
import Stripe from 'stripe';
import { requireAuth } from '../lib/auth';
import { sqlite } from '../lib/db';

const router = Router();

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY, { apiVersion: '2024-06-20' }) : null;

router.post('/create-subscription', requireAuth, async (req: any, res) => {
  if (!stripe) return res.status(501).json({ error: 'Stripe not configured' });
  const priceId = process.env.STRIPE_PRICE_ID_BASE;
  if (!priceId) return res.status(400).json({ error: 'Missing STRIPE_PRICE_ID_BASE' });

  let user = sqlite.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id) as any;

  let customerId = user.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: user.email });
    customerId = customer.id;
    sqlite.prepare('UPDATE users SET stripeCustomerId = ? WHERE id = ?').run(customerId, user.id);
  }

  // Reuse subscription if exists
  if (user.stripeSubscriptionId) {
    const sub = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);
    return res.json({ subscriptionId: sub.id, clientSecret: sub.latest_invoice && typeof sub.latest_invoice !== 'string' ? sub.latest_invoice.payment_intent && typeof sub.latest_invoice.payment_intent !== 'string' ? sub.latest_invoice.payment_intent.client_secret : null : null });
  }

  const subscription = await stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: priceId }],
    payment_behavior: 'default_incomplete',
    payment_settings: { save_default_payment_method: 'on_subscription' },
    expand: ['latest_invoice.payment_intent']
  });

  sqlite.prepare('UPDATE users SET stripeSubscriptionId = ? WHERE id = ?').run(subscription.id, user.id);

  const latestInvoice: any = subscription.latest_invoice;
  const clientSecret = latestInvoice?.payment_intent?.client_secret || null;

  res.json({ subscriptionId: subscription.id, clientSecret });
});

router.post('/webhook', expressRawJson, async (req, res) => {
  if (!stripe) return res.status(501).json({ error: 'Stripe not configured' });
  let event: Stripe.Event;

  try {
    if (webhookSecret) {
      const sig = req.headers['stripe-signature'] as string;
      event = stripe.webhooks.constructEvent((req as any).rawBody, sig, webhookSecret);
    } else {
      event = req.body as any;
    }
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${(err as any).message}`);
  }

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
      const user = sqlite.prepare('SELECT * FROM users WHERE stripeCustomerId = ?').get(customerId) as any;
      if (user) {
        const status = sub.status;
        const plan = status === 'active' ? 'base' : 'trial';
        const tokenLimit = plan === 'base' ? 200000 : user.tokenLimit || 200000;
        sqlite.prepare('UPDATE users SET plan = ?, tokenLimit = ?, stripeSubscriptionId = ? WHERE id = ?').run(plan, tokenLimit, sub.id, user.id);
      }
      break;
    }
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
      const user = sqlite.prepare('SELECT * FROM users WHERE stripeCustomerId = ?').get(customerId) as any;
      if (user) {
        sqlite.prepare("UPDATE users SET plan = 'trial', stripeSubscriptionId = NULL WHERE id = ?").run(user.id);
      }
      break;
    }
    default:
      break;
  }

  res.json({ received: true });
});

function expressRawJson(req: any, res: any, next: any) {
  // Capture raw body for Stripe signature verification
  let data = '';
  req.setEncoding('utf8');
  req.on('data', (chunk: string) => {
    data += chunk;
  });
  req.on('end', () => {
    (req as any).rawBody = data;
    try {
      req.body = JSON.parse(data);
    } catch {
      req.body = {};
    }
    next();
  });
}

export default router;