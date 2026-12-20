import type { APIRoute } from 'astro';
import app from '../../api/index';

export const prerender = false;

/** Semua request /api/* diteruskan ke aplikasi Hono. */
export const ALL: APIRoute = ({ request }) => app.fetch(request);
