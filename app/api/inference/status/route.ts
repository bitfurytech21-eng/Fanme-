import { NextResponse } from 'next/server';
import { queryPersonaLiveStatus } from '@/lib/inference-client';

export async function GET() {
  const status = await queryPersonaLiveStatus();
  return NextResponse.json(status);
}
