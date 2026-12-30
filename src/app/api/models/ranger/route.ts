import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

export async function GET() {
  const modelPath = path.join(process.cwd(), 'public', 'models', 'ranger-field.glb');
  const exists = fs.existsSync(modelPath);
  return NextResponse.json(
    { exists, url: exists ? '/models/ranger-field.glb' : null },
    { status: 200 }
  );
}
