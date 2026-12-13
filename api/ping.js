export default function handler(request) {
  return Response.json({
    ok:true,
    runtime:'vercel',
    method:request.method,
    node:process.version
  });
}
