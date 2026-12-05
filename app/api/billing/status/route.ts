import { NextResponse } from 'next/server';

export async function GET() {
  const configured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  return NextResponse.json({
    configured,
    provider: 'stripe',
    message: configured
      ? 'Stripe billing is connected and ready for live checkout.'
      : 'Payment provider is not configured. Add STRIPE_SECRET_KEY in environment secrets to enable paid subscriptions.',
  });
}
