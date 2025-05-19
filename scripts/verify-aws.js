require('dotenv').config();
const { S3Client, ListBucketsCommand } = require('@aws-sdk/client-s3');

async function verifyAWSCredentials() {
  console.log('AWS Configuration:');
  console.log('Region:', process.env.AWS_REGION);
  console.log('Access Key ID:', process.env.AWS_ACCESS_KEY_ID ? 'Set' : 'Not Set');
  console.log('Secret Access Key:', process.env.AWS_SECRET_ACCESS_KEY ? 'Set' : 'Not Set');
  console.log('Bucket Name:', process.env.AWS_BUCKET_NAME);

  // Validate environment variables
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    console.error('\nError: AWS credentials are not properly set in .env file');
    console.error('Please check your .env file and ensure all required variables are set:');
    console.error('AWS_ACCESS_KEY_ID=your_access_key');
    console.error('AWS_SECRET_ACCESS_KEY=your_secret_key');
    console.error('AWS_REGION=your_region');
    console.error('AWS_BUCKET_NAME=your_bucket_name');
    return;
  }

  const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    },
    forcePathStyle: true,
    signatureVersion: 'v4',
    endpoint: `https://s3.${process.env.AWS_REGION}.amazonaws.com`,
    s3ForcePathStyle: true
  });

  try {
    console.log('\nAttempting to connect to AWS S3...');
    const command = new ListBucketsCommand({});
    const response = await s3Client.send(command);
    console.log('\nSuccessfully connected to AWS S3!');
    console.log('Available buckets:', response.Buckets.map(b => b.Name).join(', '));
    
    // Verify bucket exists
    const bucketExists = response.Buckets.some(b => b.Name === process.env.AWS_BUCKET_NAME);
    if (!bucketExists) {
      console.error(`\nWarning: Bucket "${process.env.AWS_BUCKET_NAME}" not found in your account!`);
    } else {
      console.log(`\nBucket "${process.env.AWS_BUCKET_NAME}" found and accessible.`);
    }
  } catch (error) {
    console.error('\nError connecting to AWS S3:', error.message);
    if (error.name === 'SignatureDoesNotMatch') {
      console.error('\nPossible solutions:');
      console.error('1. Check if your AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY are correct');
      console.error('2. Verify that the IAM user has the necessary S3 permissions');
      console.error('3. Check if your AWS region is correct');
      console.error('4. Make sure there are no extra spaces or special characters in your credentials');
      console.error('\nTroubleshooting steps:');
      console.error('1. Create new AWS credentials in the AWS Console');
      console.error('2. Double-check the region matches your S3 bucket location');
      console.error('3. Ensure the IAM user has the following permissions:');
      console.error('   - s3:PutObject');
      console.error('   - s3:GetObject');
      console.error('   - s3:DeleteObject');
      console.error('   - s3:ListBucket');
    }
  }
}

verifyAWSCredentials(); 