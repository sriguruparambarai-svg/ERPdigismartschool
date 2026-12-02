// DigiSmart ERP — 🌐 School Website (Nov 2026)
// A school's own web address (e.g. arkglobalschool.in) points to this same Vercel project.
// For those addresses only, the home page shows the school's website (made by /api/school-site).
// The ERP's own addresses (erp.digismartschool.com, *.vercel.app, localhost) are never touched.
// grow.digismartschool.com (DigiSmart Grow): "/" opens the Grow sign-in page.

export const config = { matcher: ['/', '/robots.txt', '/sitemap.xml', '/facilities', '/notices', '/achievements', '/mandatory-disclosure', '/admissions', '/gallery', '/careers', '/academics', '/downloads'] };

const OWN = /(^|\.)digismartschool\.com$|\.vercel\.app$|^localhost$|^127\.0\.0\.1$/;

export default function middleware(request) {
  const url = new URL(request.url);
  // DigiSmart Grow lives at grow.digismartschool.com — its front door is the Grow sign-in page
  if (/^grow\./.test(url.hostname)) return url.pathname === '/' ? Response.redirect(new URL('/grow.html', url), 302) : undefined;
  if (OWN.test(url.hostname)) return;                       // the ERP itself — carry on as normal
  const api = new URL('/api/school-site', url);
  if (url.pathname === '/robots.txt') api.searchParams.set('robots', '1');
  if (url.pathname === '/sitemap.xml') api.searchParams.set('sitemap', '1');
  const page = url.pathname.slice(1);
  if (page === 'facilities' || page === 'notices' || page === 'achievements' || page === 'mandatory-disclosure' || page === 'admissions' || page === 'gallery' || page === 'careers' || page === 'academics' || page === 'downloads') api.searchParams.set('page', page);
  if (url.searchParams.get('preview')) api.searchParams.set('preview', url.searchParams.get('preview'));
  if (url.searchParams.get('lang') === 'ta') api.searchParams.set('lang', 'ta');
  return fetch(api, { headers: { 'x-site-host': url.hostname } });
}
