export default async function handler(req, res) {
  res.status(503).json({ 
    error: 'Service Temporarily Unavailable',
    message: 'LPU Security Update in progress. Automation is paused.' 
  });
}
