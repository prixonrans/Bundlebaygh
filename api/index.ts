import '../serverless-env';
import app from '../server';

export const config = {
  api: {
    bodyParser: false
  }
};

export default function handler(req: any, res: any) {
  try {
    const rawUrl = String(req.url || '/');
    const parsed = new URL(rawUrl, 'http://localhost');
    const rewrittenPath = parsed.searchParams.get('__path');
    if (rewrittenPath !== null) {
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      const cleanSubpath = rewrittenPath.replace(/^\/+/, '');
      req.url = cleanSubpath ? `/api/${cleanSubpath}${qs ? `?${qs}` : ''}` : `/api${qs ? `?${qs}` : ''}`;
    } else if (parsed.pathname === '/api/index') {
      const qs = parsed.searchParams.toString();
      req.url = `/api${qs ? `?${qs}` : ''}`;
    }
  } catch {
    // Keep original req.url if parsing fails
  }
  return app(req, res);
}
