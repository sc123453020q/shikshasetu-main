export const config = {runtime:'nodejs22.x'};

export default function handler(request, response) {
  response.status(200).json({
    ok:true,
    runtime:'vercel',
    method:request.method,
    node:process.version
  });
}
