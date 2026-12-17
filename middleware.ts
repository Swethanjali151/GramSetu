import { NextResponse, type NextRequest } from 'next/server';
import {
  getDashboardPathForRole,
  USER_SESSION_COOKIE,
  verifySessionToken,
} from '@/lib/auth/token';

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const sessionToken = request.cookies.get(USER_SESSION_COOKIE)?.value;
  const user = await verifySessionToken(sessionToken);

  if (!user) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith('/officer')) {
    if (user.role === 'citizen') {
      return NextResponse.redirect(new URL(getDashboardPathForRole(user.role), request.url));
    }
  }

  if (pathname.startsWith('/admin')) {
    if (user.role !== 'dept_admin' && user.role !== 'super_admin') {
      return NextResponse.redirect(new URL(getDashboardPathForRole(user.role), request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/report/:path*',
    '/my-complaints/:path*',
    '/officer/:path*',
    '/admin/:path*',
    '/notifications/:path*',
  ],
};
