import { getToken } from "next-auth/jwt";
import { backendUrl, backendHeaders } from "@/lib/backend";
import { validateProxyRequest, readProxyBody } from "@/lib/request-security.mjs";

export const dynamic = "force-dynamic";

async function forwardRequest(request, { params }) {
  const publicUrl = process.env.NODE_ENV === "production" ? process.env.NEXTAUTH_URL : undefined;
  const expectedOrigin = new URL(publicUrl || request.url).origin;
  const segments = (await params).path;
  const invalid = validateProxyRequest(request, segments, expectedOrigin);
  if (invalid) return Response.json({ message: 'Solicitud no permitida' }, { status: invalid });
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  if (!token?.email) return Response.json({ message: "Iniciá sesión para continuar" }, { status: 401 });
  const path = segments.map(encodeURIComponent).join("/");
  if (path === "usuarios/sync" || path === "usuarios/login" || path.startsWith("usuarios/permisos/")) {
    return Response.json({ message: "Operación no permitida" }, { status: 403 });
  }
  try {
    const response = await fetch(`${backendUrl()}/${path}${new URL(request.url).search}`, {
      method: request.method,
      headers: backendHeaders(token.email, "session", token.perfil || undefined),
      body: await readProxyBody(request),
      signal: AbortSignal.timeout(60_000),
      cache: "no-store",
      redirect: "error",
    });
    return new Response(response.status === 204 ? null : await response.arrayBuffer(), {
      status: response.status,
      headers: { "Content-Type": response.headers.get("content-type") || "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...(response.headers.get("content-disposition") ? { "Content-Disposition": response.headers.get("content-disposition") } : {}) },
    });
  } catch (error) {
    if (error.status === 413) return Response.json({ message: error.message }, { status: 413 });
    console.error("Backend request failed:", error.message);
    return Response.json({ message: "No se pudo conectar con el servidor" }, { status: 502 });
  }
}

export { forwardRequest as GET, forwardRequest as POST, forwardRequest as PATCH, forwardRequest as PUT, forwardRequest as DELETE };
