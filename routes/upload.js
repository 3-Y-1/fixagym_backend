const express = require('express');
const router = express.Router();
const { upload, s3 } = require('../config/s3');
const Document = require('../models/Document');
const Category = require('../models/Category');

// Upload single file
router.post('/single', upload.single('file'), async (req, res) => {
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

    // Verify S3 upload was successful
    if (!req.file.location) {
      console.error('S3 upload failed - no location returned');
      return res.status(500).json({ message: 'Failed to upload file to S3' });
    }

    const document = new Document({
      filename: req.file.key,
      originalName: req.file.originalname,
      category: categoryId || 'uncategorized',
      categoryName: categoryName,
      tags: req.body.tags ? req.body.tags.split(',').map(tag => tag.trim()) : [],
      s3Key: req.file.key,
      s3Url: req.file.location,
      size: req.file.size,
      mimeType: req.file.mimetype,
      isProcessed: req.body.processWithAI === 'true',
      isSearchable: req.body.makeSearchable === 'true'
    });

    console.log('Saving document to MongoDB:', document);

    await document.save();
    console.log('Document saved successfully');
    
    res.status(201).json(document);
  } catch (error) {
    console.error('Upload error:', error);
    
    // If there was an error and the file was uploaded to S3, try to delete it
    if (req.file && req.file.key) {
      try {
        await s3.deleteObject({
          Bucket: process.env.AWS_BUCKET_NAME,
          Key: req.file.key
        }).promise();
        console.log('Cleaned up S3 file after error');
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