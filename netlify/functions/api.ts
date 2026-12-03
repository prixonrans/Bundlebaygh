import '../../serverless-env';
import serverless from 'serverless-http';
import app from '../../server';

const expressHandler = serverless(app);

export const handler = async (event: any, context: any) => {
  if (event && typeof event.path === 'string' && event.path.startsWith('/.netlify/functions/api')) {
    const sub = event.path.slice('/.netlify/functions/api'.length);
    event.path = sub ? (sub.startsWith('/api') ? sub : `/api${sub.startsWith('/') ? '' : '/'}${sub}`) : '/api';
  }
  return expressHandler(event, context);
};
