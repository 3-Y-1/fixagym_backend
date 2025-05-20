const express = require('express');
const router = express.Router();
const { s3 } = require('../config/s3');
const Document = require('../models/Document');
const Category = require('../models/Category');
const multer = require('multer');
const storage = multer.memoryStorage();
const uploadMiddleware = multer({ storage: storage });

// Upload single file
router.post('/single', uploadMiddleware.single('file'), async (req, res) => {
  let document = null;
  
  try {
    if (!req.file) {
      console.error('No file in request');
      return res.status(400).json({ message: 'No file uploaded' });
    }

    let categoryName = 'uncategorized';
    let categoryId = null;

    if (req.body.category) {
      try {
        const category = await Category.findById(req.body.category);
        if (category) {
          categoryName = category.name;
          categoryId = category._id;
        }
      } catch (error) {
        console.error('Error finding category:', error);
      }
    }

    // Upload to S3 first
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const s3Key = `${categoryName}/${uniqueSuffix}-${req.file.originalname}`;

    const s3Params = {
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: s3Key,
      Body: req.file.buffer,
      ContentType: req.file.mimetype
    };

    const s3Upload = await s3.upload(s3Params).promise();

    // Create document in MongoDB with S3 information
    document = new Document({
      filename: req.file.originalname,
      originalName: req.file.originalname,
      category: categoryId || 'uncategorized',
      categoryName: categoryName,
      tags: req.body.tags ? req.body.tags.split(',').map(tag => tag.trim()) : [],
      size: req.file.size,
      mimeType: req.file.mimetype,
      isProcessed: req.body.processWithAI === 'true',
      isSearchable: req.body.makeSearchable === 'true',
      status: 'completed',
      s3Key: s3Key,
      s3Url: s3Upload.Location
    });

    await document.save();
    console.log('Document created in MongoDB with S3 information');
    res.status(201).json(document);

  } catch (error) {
    console.error('Upload error:', error);
    
    // If S3 upload succeeded but MongoDB save failed, try to clean up S3
    if (error.name === 'ValidationError' && document) {
      try {
        await s3.deleteObject({
          Bucket: process.env.AWS_BUCKET_NAME,
          Key: document.s3Key
        }).promise();
        console.log('Cleaned up S3 file after MongoDB save failure');
      } catch (cleanupError) {
        console.error('Error cleaning up S3 file:', cleanupError);
      }
    }

    // Send appropriate error response
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    
    res.status(500).json({ 
      message: 'Error uploading file',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get all documents
router.get('/', async (req, res) => {
  try {
    const documents = await Document.find().sort({ uploadedAt: -1 });
    res.json(documents);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching documents' });
  }
});

// Get documents by category
router.get('/category/:category', async (req, res) => {
  try {
    const documents = await Document.find({ category: req.params.category })
      .sort({ uploadedAt: -1 });
    res.json(documents);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching documents by category' });
  }
});

// Delete document
router.delete('/:id', async (req, res) => {
  try {
    const document = await Document.findById(req.params.id);
    if (!document) {
      return res.status(404).json({ message: 'Document not found' });
    }

    // Delete from S3
    await s3.deleteObject({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: document.s3Key
    }).promise();

    // Delete from MongoDB
    await document.deleteOne();
    res.json({ message: 'Document deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting document' });
  }
});

module.exports = router; 