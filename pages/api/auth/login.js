// Thin proxy — forwards login requests to the AWS Puppeteer service.
// No browser or Puppeteer dependency on Vercel.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const serviceUrl    = process.env.AWS_SERVICE_URL;
  const serviceSecret = process.env.AWS_SERVICE_SECRET;

  if (!serviceUrl || !serviceSecret) {
    return res.status(500).json({
      error: "AWS_SERVICE_URL or AWS_SERVICE_SECRET is not configured on Vercel.",
    });
  }

  try {
    const upstream = await fetch(`${serviceUrl}/login`, {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "x-service-key": serviceSecret,
      },
      body: JSON.stringify(req.body),
    });

    const data = await upstream.json();
    return res.status(upstream.status).json(data);

  } catch (err) {
    console.error("[login proxy] Error:", err.message);
    return res.status(502).json({ error: "Could not reach the login service. " + err.message });
  }
}
