import { NextResponse } from 'next/server';
import { verifyBearerToken } from '@/lib/firebase-admin';
import { DEFAULT_PRICING_PLANS } from '@/lib/plans';

export async function POST(req: Request) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeSecret) {
    return NextResponse.json(
      {
        code: 'BILLING_NOT_CONFIGURED',
        error:
          'Paid transactions cannot be processed because STRIPE_SECRET_KEY is not configured. Never simulate payments.',
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      planId?: string;
      billingCycle?: 'monthly' | 'annual';
    };

    const plan = DEFAULT_PRICING_PLANS.find((p) => p.id === body.planId);
    if (!plan || plan.id === 'free') {
      return NextResponse.json({ error: 'Select a valid paid subscription plan.' }, { status: 400 });
    }

    const cycle = body.billingCycle === 'annual' ? 'annual' : 'monthly';
    const unitAmountCents =
      (cycle === 'annual' ? plan.annualPriceUsd : plan.monthlyPriceUsd) * 100;

    const appUrl = process.env.APP_URL?.trim() || 'http://localhost:3000';
    const params = new URLSearchParams({
      mode: 'subscription',
      'success_url': `${appUrl}/dashboard/billing?checkout=success`,
      'cancel_url': `${appUrl}/dashboard/billing?checkout=cancelled`,
      'customer_email': user.email || '',
      'client_reference_id': user.uid,
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][product_data][name]': `PersonaFlow ${plan.name}`,
      'line_items[0][price_data][unit_amount]': String(unitAmountCents),
      'line_items[0][price_data][recurring][interval]': cycle === 'annual' ? 'year' : 'month',
      'line_items[0][quantity]': '1',
    });

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const session = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !session.url) {
      return NextResponse.json(
        { error: session.error?.message || 'Unable to create Stripe Checkout session.' },
        { status: stripeRes.status || 502 }
      );
    }

    return NextResponse.json({ checkoutUrl: session.url });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Billing checkout failed.' },
      { status: 500 }
    );
  }
}
