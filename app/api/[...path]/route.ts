import { handle } from '../../../server/services/router.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(request: Request) {
    return handle(request);
}

export async function POST(request: Request) {
    return handle(request);
}

export async function PATCH(request: Request) {
    return handle(request);
}

export async function DELETE(request: Request) {
    return handle(request);
}