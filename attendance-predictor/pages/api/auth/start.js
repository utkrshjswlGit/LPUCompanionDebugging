export default async function handler(req, res) {
  res.status(200).json({ 
    status: 'ready',
    hasServerKey: !!process.env.TWOCAPTCHA_API_KEY 
  });
}
