export const healthCheck = (req, res) => {
  res.status(200).json({ 
    status: "OK", 
    message: "Service is healthy",
    timestamp: new Date().toISOString(),
    aws: {
      region: process.env.AWS_REGION || 'ap-south-1',
      sesFromEmail: process.env.AWS_SES_FROM_EMAIL || 'ourdealsofficial@gmail.com',
      s3Configured: !!process.env.AWS_S3_BUCKET_NAME,
      snsConfigured: !!process.env.AWS_SNS_PLATFORM_APPLICATION_ARN
    },
    database: {
      mongodb: !!process.env.MONGODB_URI
    },
    services: {
      redis: process.env.REDIS_ENABLED === 'true',
      razorpay: !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      zoom: !!(process.env.ZOOM_CLIENT_ID && process.env.ZOOM_CLIENT_SECRET)
    }
  });
}