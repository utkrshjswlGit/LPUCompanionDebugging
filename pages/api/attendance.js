// Thin proxy — forwards attendance requests to the AWS Puppeteer service.
// No browser or Puppeteer dependency on Vercel.
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token =
    req.query.token ||
    (req.headers.authorization || "").replace("Bearer ", "");

  if (!token) {
    return res.status(401).json({ error: "No session token provided" });
  }

  const serviceUrl    = process.env.AWS_SERVICE_URL;
  const serviceSecret = process.env.AWS_SERVICE_SECRET;

  if (!serviceUrl || !serviceSecret) {
    return res.status(500).json({
      error: "AWS_SERVICE_URL or AWS_SERVICE_SECRET is not configured on Vercel.",
    });
  }

  try {
    const upstream = await fetch(`${serviceUrl}/attendance`, {
      headers: {
        "x-service-key":    serviceSecret,
        "x-session-token":  token,
      },
    });

    const data = await upstream.json();
    return res.status(upstream.status).json(data);

  } catch (err) {
    console.error("[attendance proxy] Error:", err.message);
    return res.status(502).json({ error: "Could not reach the attendance service. " + err.message });
  }
}
