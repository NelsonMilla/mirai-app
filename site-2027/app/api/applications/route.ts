import * as schema from '@/lib/application';
import { receive } from '@/lib/server/admissions';

export const runtime = 'nodejs';

export function POST(request: Request) {
  return receive(request, schema);
}
