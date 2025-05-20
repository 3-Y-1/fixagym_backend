const AWS = require('aws-sdk');
const multer = require('multer');
const multerS3 = require('multer-s3');

// Configure AWS
AWS.config.update({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION,
  signatureVersion: 'v4'
});

// Create S3 instance
const s3 = new AWS.S3({
  apiVersion: '2006-03-01',
  params: {
    Bucket: process.env.AWS_BUCKET_NAME
  }
});

// Configure multer for S3 upload
const upload = multer({
  storage: multerS3({
    s3: s3,
    bucket: process.env.AWS_BUCKET_NAME,
    contentType: multerS3.AUTO_CONTENT_TYPE,
    metadata: function (req, file, cb, categoryId) {
      cb(null, { fieldName: file.fieldname });
    },
    key: async function (req, file, cb) {
      try {
        let categoryName = 'uncategorized';
        console.log('Request body:', req.body);
        console.log('File information:', file);

        if (req.body.category) {
          const Category = require('../models/Category');
          const category = await Category.findById(req.body.category);
          console.log('Category 11111111111:', category);
          if (category) {
            categoryName = category.name;
          }
        }
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, `${categoryName}/${uniqueSuffix}-${file.originalname}`);
      } catch (error) {
        console.error('Error getting category name:', error);
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, `uncategorized/${uniqueSuffix}-${file.originalname}`);
      }
    }
  }),
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed!'), false);
    }
  },
  limits: {
    fileSize: 20 * 1024 * 1024 // 20MB limit
  }
});

module.exports = { s3, upload }; 