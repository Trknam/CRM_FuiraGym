import { NextRequest, NextResponse } from "next/server";

function getBackendUrl() {
    return (
        process.env.BACKEND_PUBLIC_URL ??
        process.env.BACKEND_INTERNAL_URL ??
        "http://localhost:4000"
    ).replace(/\/$/, "");
}

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
    const { path } = await context.params;
    const target = `${getBackendUrl()}/api/${path.join("/")}${request.nextUrl.search}`;

    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("content-length");

    const body =
        request.method === "GET" || request.method === "HEAD"
            ? undefined
            : await request.arrayBuffer();

    let response: Response;
    try {
        response = await fetch(target, {
            method: request.method,
            headers,
            body,
            redirect: "manual",
            cache: "no-store",
        });
    } catch (error) {
        console.error("[api-proxy] backend request failed", target, error);
        return NextResponse.json(
            { message: "Không thể kết nối tới máy chủ API.", code: "BACKEND_UNAVAILABLE" },
            { status: 502 },
        );
    }

    const responseHeaders = new Headers(response.headers);
    responseHeaders.delete("content-length");

    // Cloudflare/Fetch can expose multiple Set-Cookie headers separately.
    // Forward them explicitly so the login session reaches the browser.
    const getSetCookie = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
    const setCookies =
        typeof getSetCookie === "function"
            ? getSetCookie.call(response.headers)
            : response.headers.get("set-cookie")
              ? [response.headers.get("set-cookie")!]
              : [];
    responseHeaders.delete("set-cookie");
    for (const cookie of setCookies) responseHeaders.append("set-cookie", cookie);

    // API routes must never leak an HTML error page to client code that calls response.json().
    // If the upstream unexpectedly returns HTML, expose a JSON diagnostic instead.
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/html")) {
        const bodyText = await response.text();
        console.error(
            "[api-proxy] upstream returned HTML",
            target,
            response.status,
            bodyText.slice(0, 500),
        );
        return NextResponse.json(
            {
                message: "Máy chủ API trả về HTML thay vì JSON.",
                code: "UPSTREAM_HTML",
                status: response.status,
            },
            { status: response.status >= 400 ? response.status : 502 },
        );
    }

    return new NextResponse(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
    });
}

export const GET = proxy;
export const HEAD = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const OPTIONS = proxy;