import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-devflow-path", request.nextUrl.pathname + (request.nextUrl.pathname === "/invitations/accept" ? request.nextUrl.search : ""));
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/dashboard", "/projects/:path*", "/tasks/:path*", "/team", "/notifications", "/settings", "/invitations/:path*"],
};
