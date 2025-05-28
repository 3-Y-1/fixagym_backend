const express = require('express');
const router = express.Router();
const Document = require('../models/Document');

// Get all documents with pagination
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const search = req.query.search || '';
    const sortBy = req.query.sortBy || 'uploadedAt';
    const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;

    const query = {
      $or: [
        { title: { $regex: search, $options: 'i' } },
        { filename: { $regex: search, $options: 'i' } }
      ]
    };

    // Ensure consistent sort order by adding _id as secondary sort
    const sortOptions = {
      [sortBy]: sortOrder,
      _id: 1 // Add secondary sort by _id to ensure consistent ordering
    };

    const total = await Document.countDocuments(query);
    const documents = await Document.find(query)
      .sort(sortOptions)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('categoryId', 'name color')
      .lean();

    // Transform the documents to include id
    const transformedDocuments = documents.map(doc => ({
      ...doc,
      id: doc._id.toString(),
      _id: undefined,
      trainingStatus: doc.trainingStatus || 'untrained', // Ensure trainingStatus has a default value
      category: doc.categoryId ? {
        id: doc.categoryId._id.toString(),
        name: doc.categoryId.name,
        color: doc.categoryId.color
      } : null,
      categoryId: doc.categoryId ? doc.categoryId._id.toString() : undefined
    }));

    // console.log('Raw documents:', documents);
    // console.log('Transformed documents:', transformedDocuments);

    console.log('Total documents:', total);
    console.log('Transformed documents:', transformedDocuments);
    console.log('Page:', page);
    console.log('Limit:', limit);

    res.json({
      documents: transformedDocuments,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalDocuments: total
    });
  } catch (error) {
    console.error('Error in GET /documents:', error);
    res.status(500).json({ message: error.message });
  }
});

// Get a single document
router.get('/:id', async (req, res) => {
  try {
    const document = await Document.findById(req.params.id)
      .populate('categoryId', 'name color')
      .lean();

    if (!document) {
      return res.status(404).json({ message: 'Document not found' });
    }

    // Transform the document to include id
    const transformedDocument = {
      ...document,
      id: document._id.toString(),
      _id: undefined,
      category: document.categoryId ? {
        id: document.categoryId._id.toString(),
        name: document.categoryId.name,
        color: document.categoryId.color
      } : null,
      categoryId: document.categoryId ? document.categoryId._id.toString() : undefined
    };

    res.json(transformedDocument);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create a new document
router.post('/', async (req, res) => {
  const document = new Document(req.body);
  try {
    const newDocument = await document.save();
    const transformedDocument = {
      ...newDocument.toObject(),
      id: newDocument._id.toString(),
      _id: undefined
    };
    res.status(201).json(transformedDocument);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Update a document
router.patch('/:id', async (req, res) => {
  try {
    const document = await Document.findById(req.params.id);
    if (!document) {
      return res.status(404).json({ message: 'Document not found' });
    }
    
    Object.assign(document, req.body);
    const updatedDocument = await document.save();
    const transformedDocument = {
      ...updatedDocument.toObject(),
      id: updatedDocument._id.toString(),
      _id: undefined
    };
    res.json(transformedDocument);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete a document
router.delete('/:id', async (req, res) => {
  try {
    const document = await Document.findById(req.params.id);
    if (!document) {
      return res.status(404).json({ message: 'Document not found' });
    }
    
    await document.deleteOne();
    res.json({ message: 'Document deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;